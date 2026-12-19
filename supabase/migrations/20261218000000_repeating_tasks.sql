-- =============================================================================
-- Repeating tasks: a task with a "do" date can come back every so many days.
-- Empty = doesn't repeat. 14 = every 2 weeks.
--
-- HOW TO USE: Supabase → SQL Editor → New query → paste this whole file → Run.
-- Run it BEFORE pushing the matching app update. Safe to run more than once.
-- Nothing is deleted or changed: no existing task repeats until you turn it on.
-- =============================================================================
alter table public.tasks
  add column if not exists repeat_days integer
  check (repeat_days between 1 and 365);

-- Let the API see the new column right away.
notify pgrst, 'reload schema';
