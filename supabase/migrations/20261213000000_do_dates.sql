-- =============================================================================
-- "Do" dates: a task's date can be a DUE date (a deadline) or a DO date (the
-- day you plan to do it).
--
-- HOW TO USE: Supabase → SQL Editor → New query → paste this whole file → Run.
-- Run it BEFORE pushing the matching app update. Safe to run more than once.
-- Nothing is deleted: every existing task simply counts as a "due" date.
-- =============================================================================
alter table public.tasks
  add column if not exists date_type text not null default 'due'
  check (date_type in ('due', 'do'));

-- Let the API see the new column right away.
notify pgrst, 'reload schema';
