-- =============================================================================
-- Task Tracker — complete database setup
--
-- HOW TO USE: open your Supabase project → SQL Editor → "New query",
-- paste this WHOLE file, and press "Run". It is safe to run more than once.
--
-- What it creates:
--   • folders         nested folders inside the two fixed categories
--   • tasks           your tasks (your own priority pick is stored here)
--   • task_files      the files attached to tasks
--   • focus_entries   focus-timer history (one row per continuous stretch)
--   • task_focus_totals  a view that adds up focus time per task
--   • delete_folder_move_up()  deletes a folder and moves its contents up
--   • the private "task-files" storage bucket (50 MB per file)
--   • Row Level Security everywhere, so each user only sees their own data
--
-- The two categories ("personal" and "work" = Work/School) are fixed: they are
-- not rows that can be deleted, they are the only two values allowed below.
-- Needs Postgres 15 or newer (every current Supabase project is).
-- =============================================================================


-- -----------------------------------------------------------------------------
-- Helper: keep updated_at current on every change
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;


-- -----------------------------------------------------------------------------
-- Folders (nested as deep as you like)
-- -----------------------------------------------------------------------------
create table if not exists public.folders (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category    text not null check (category in ('personal', 'work')),
  parent_id   uuid,
  name        text not null check (char_length(btrim(name)) between 1 and 100),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint folders_id_user_category_key unique (id, user_id, category),
  constraint folders_not_own_parent check (parent_id is null or parent_id <> id),
  -- A parent folder must belong to the same user AND the same category.
  -- "on update cascade": moving a folder to the other category carries its
  -- whole subtree (and the tasks inside) along with it.
  constraint folders_parent_fkey foreign key (parent_id, user_id, category)
    references public.folders (id, user_id, category)
    on update cascade
);

create index if not exists folders_user_id_idx on public.folders (user_id);
create index if not exists folders_parent_idx on public.folders (parent_id, user_id, category);

drop trigger if exists folders_set_updated_at on public.folders;
create trigger folders_set_updated_at
  before update on public.folders
  for each row execute function public.set_updated_at();

-- Stop a folder from being moved inside itself or one of its own subfolders.
create or replace function public.folders_prevent_cycle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is null then
    return new;
  end if;
  if new.parent_id = new.id then
    raise exception 'A folder cannot be inside itself';
  end if;
  if exists (
    with recursive ancestors as (
      select f.id, f.parent_id from public.folders f where f.id = new.parent_id
      union
      select f.id, f.parent_id from public.folders f join ancestors a on f.id = a.parent_id
    )
    select 1 from ancestors where ancestors.id = new.id
  ) then
    raise exception 'A folder cannot be moved inside one of its own subfolders';
  end if;
  return new;
end;
$$;

drop trigger if exists folders_prevent_cycle on public.folders;
create trigger folders_prevent_cycle
  before insert or update of parent_id on public.folders
  for each row execute function public.folders_prevent_cycle();


-- -----------------------------------------------------------------------------
-- Tasks
-- -----------------------------------------------------------------------------
create table if not exists public.tasks (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category          text not null check (category in ('personal', 'work')),
  folder_id         uuid,
  name              text not null check (char_length(btrim(name)) between 1 and 300),
  notes             text not null default '' check (char_length(notes) <= 20000),
  due_date          date,
  due_time          time,
  estimate_minutes  integer check (estimate_minutes is null or estimate_minutes between 0 and 100000),
  -- The priority YOU picked. The app shows a task as High when it is due
  -- today/tomorrow/overdue ("effective priority"), but this column keeps your
  -- own pick so it comes back if the due date moves later.
  priority          text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  -- Web links: a JSON list like [{"url": "https://…", "label": "Slides"}]
  links             jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array'),
  completed_at      timestamptz,   -- empty = not done yet
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  constraint tasks_time_needs_date check (due_time is null or due_date is not null),
  constraint tasks_id_user_key unique (id, user_id),
  -- The folder must belong to the same user and the same category.
  -- If a folder disappears, the task simply moves to the category itself.
  constraint tasks_folder_fkey foreign key (folder_id, user_id, category)
    references public.folders (id, user_id, category)
    on update cascade
    on delete set null (folder_id)
);

create index if not exists tasks_user_id_idx on public.tasks (user_id);
create index if not exists tasks_folder_idx on public.tasks (folder_id, user_id, category);
create index if not exists tasks_user_due_idx on public.tasks (user_id, due_date) where completed_at is null;

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();


-- -----------------------------------------------------------------------------
-- Files attached to tasks (the files themselves live in Storage, see below)
-- -----------------------------------------------------------------------------
create table if not exists public.task_files (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id       uuid not null,
  storage_path  text not null unique,
  file_name     text not null check (char_length(file_name) between 1 and 300),
  size_bytes    bigint not null check (size_bytes between 0 and 52428800),
  mime_type     text,
  created_at    timestamptz not null default now(),

  constraint task_files_task_fkey foreign key (task_id, user_id)
    references public.tasks (id, user_id)
    on delete cascade,
  -- Files must live in the folder named after the owner's user ID.
  constraint task_files_path_owner check (split_part(storage_path, '/', 1) = user_id::text)
);

create index if not exists task_files_task_idx on public.task_files (task_id, user_id);
create index if not exists task_files_user_idx on public.task_files (user_id);


-- -----------------------------------------------------------------------------
-- Focus history: one row per continuous stretch of focus.
-- Pauses and breaks are never stored; stretches under 1 minute are skipped.
-- The id is created on the device, so a retried save can never create a
-- duplicate row. History is kept when a task is deleted (task_id becomes
-- empty, task_name keeps a copy of the name).
-- -----------------------------------------------------------------------------
create table if not exists public.focus_entries (
  id           uuid primary key,
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id   uuid not null,
  task_id      uuid,
  task_name    text,
  mode         text not null check (mode in ('timer', 'pomodoro')),
  round        integer check (round is null or round between 1 and 12),
  started_at   timestamptz not null,
  ended_at     timestamptz not null,
  seconds      integer not null check (seconds >= 60),
  ended_early  boolean not null default false,
  created_at   timestamptz not null default now(),

  constraint focus_entries_time_order check (ended_at > started_at),
  constraint focus_entries_task_fkey foreign key (task_id, user_id)
    references public.tasks (id, user_id)
    on delete set null (task_id)
);

create index if not exists focus_entries_user_started_idx on public.focus_entries (user_id, started_at);
create index if not exists focus_entries_task_idx on public.focus_entries (task_id, user_id);
create index if not exists focus_entries_session_idx on public.focus_entries (session_id);

-- Total focused seconds per task. security_invoker makes the view obey the
-- Row Level Security of focus_entries, so you only ever see your own totals.
create or replace view public.task_focus_totals
with (security_invoker = true)
as
select task_id, sum(seconds)::bigint as seconds
from public.focus_entries
where task_id is not null
group by task_id;


-- -----------------------------------------------------------------------------
-- Delete a folder and move everything inside it up one level, in one step.
-- Runs with YOUR permissions (security invoker), so Row Level Security applies.
-- -----------------------------------------------------------------------------
create or replace function public.delete_folder_move_up(p_folder_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target public.folders%rowtype;
begin
  select * into target
  from public.folders
  where id = p_folder_id and user_id = (select auth.uid());

  if not found then
    raise exception 'Folder not found';
  end if;

  update public.folders set parent_id = target.parent_id where parent_id = target.id;
  update public.tasks set folder_id = target.parent_id where folder_id = target.id;
  delete from public.folders where id = target.id;
end;
$$;


-- -----------------------------------------------------------------------------
-- Row Level Security: every row belongs to one user, and only that user can
-- read or change it.
-- -----------------------------------------------------------------------------
alter table public.folders enable row level security;
alter table public.tasks enable row level security;
alter table public.task_files enable row level security;
alter table public.focus_entries enable row level security;

-- folders
drop policy if exists "Folders: read own" on public.folders;
drop policy if exists "Folders: add own" on public.folders;
drop policy if exists "Folders: change own" on public.folders;
drop policy if exists "Folders: delete own" on public.folders;
create policy "Folders: read own" on public.folders
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Folders: add own" on public.folders
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Folders: change own" on public.folders
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Folders: delete own" on public.folders
  for delete to authenticated using ((select auth.uid()) = user_id);

-- tasks
drop policy if exists "Tasks: read own" on public.tasks;
drop policy if exists "Tasks: add own" on public.tasks;
drop policy if exists "Tasks: change own" on public.tasks;
drop policy if exists "Tasks: delete own" on public.tasks;
create policy "Tasks: read own" on public.tasks
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Tasks: add own" on public.tasks
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Tasks: change own" on public.tasks
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Tasks: delete own" on public.tasks
  for delete to authenticated using ((select auth.uid()) = user_id);

-- task_files
drop policy if exists "Task files: read own" on public.task_files;
drop policy if exists "Task files: add own" on public.task_files;
drop policy if exists "Task files: change own" on public.task_files;
drop policy if exists "Task files: delete own" on public.task_files;
create policy "Task files: read own" on public.task_files
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Task files: add own" on public.task_files
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Task files: change own" on public.task_files
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Task files: delete own" on public.task_files
  for delete to authenticated using ((select auth.uid()) = user_id);

-- focus_entries
drop policy if exists "Focus entries: read own" on public.focus_entries;
drop policy if exists "Focus entries: add own" on public.focus_entries;
drop policy if exists "Focus entries: change own" on public.focus_entries;
drop policy if exists "Focus entries: delete own" on public.focus_entries;
create policy "Focus entries: read own" on public.focus_entries
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Focus entries: add own" on public.focus_entries
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Focus entries: change own" on public.focus_entries
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Focus entries: delete own" on public.focus_entries
  for delete to authenticated using ((select auth.uid()) = user_id);


-- -----------------------------------------------------------------------------
-- Permissions: signed-in users may use these tables (still limited to their
-- own rows by the policies above). Signed-out visitors get nothing.
-- -----------------------------------------------------------------------------
grant select, insert, update, delete on public.folders, public.tasks, public.task_files, public.focus_entries to authenticated;
revoke all on public.folders, public.tasks, public.task_files, public.focus_entries from anon;
grant select on public.task_focus_totals to authenticated;
revoke all on public.task_focus_totals from anon;
revoke execute on function public.delete_folder_move_up(uuid) from public, anon;
grant execute on function public.delete_folder_move_up(uuid) to authenticated;


-- -----------------------------------------------------------------------------
-- File storage: a PRIVATE bucket. Each user's files go in a folder named with
-- their user ID, e.g.  <user-id>/<task-id>/<file>.  Max 50 MB per file
-- (the Supabase free-plan maximum). Files are opened with short-lived signed links.
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('task-files', 'task-files', false, 52428800)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit;

drop policy if exists "Task files bucket: read own" on storage.objects;
drop policy if exists "Task files bucket: upload own" on storage.objects;
drop policy if exists "Task files bucket: change own" on storage.objects;
drop policy if exists "Task files bucket: delete own" on storage.objects;
create policy "Task files bucket: read own" on storage.objects
  for select to authenticated
  using (bucket_id = 'task-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Task files bucket: upload own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'task-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Task files bucket: change own" on storage.objects
  for update to authenticated
  using (bucket_id = 'task-files' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'task-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Task files bucket: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'task-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
