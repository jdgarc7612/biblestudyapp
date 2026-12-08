-- Keep Scripture responses out of older clients' whole-JSON progress writes.
-- The column inherits user_data's existing owner/beta access and account deletion.
alter table public.user_data
  add column if not exists live_it_steps jsonb not null default '{}'::jsonb
  check (jsonb_typeof(live_it_steps) = 'object');
