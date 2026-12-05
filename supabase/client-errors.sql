-- Crash log: when a screen in the app crashes, the app adds one short row here so it can be
-- fixed (lib/client-errors.ts). Only the error's name and message, the screen, the app version
-- and the device type, plus a link to the account if someone is signed in. Never note, journal,
-- prayer or AI text. Nobody can read rows back through the app; read them in the dashboard
-- (Table Editor -> client_errors). Rows are deleted with the account.
--
-- Run this once in the Supabase SQL editor (project deepword). Safe to run more than once.
-- Already included in schema.sql for new projects. Until it runs, the app logs nothing.

create table if not exists public.client_errors (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid() references auth.users (id) on delete cascade,
  name text check (char_length(name) <= 120),
  message text check (char_length(message) <= 500),
  screen text check (char_length(screen) <= 200),
  app_version text check (char_length(app_version) <= 40),
  platform text check (char_length(platform) <= 40)
);

create index if not exists client_errors_created_at_idx on public.client_errors (created_at);

alter table public.client_errors enable row level security;
revoke all on public.client_errors from anon, authenticated;
-- The app may only add rows, and only these columns; user_id always comes from the sign-in.
grant insert (name, message, screen, app_version, platform)
  on public.client_errors to anon, authenticated;

drop policy if exists "Log a crash" on public.client_errors;
create policy "Log a crash" on public.client_errors
  for insert to anon, authenticated
  with check (user_id is not distinct from (select auth.uid()));

-- At most 100 rows an hour from everyone together, so nobody can flood the table.
create or replace function public.client_errors_rate_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.client_errors where created_at > now() - interval '1 hour') >= 100 then
    raise exception 'client_errors_rate_limited' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.client_errors_rate_guard() from public, anon, authenticated;

drop trigger if exists client_errors_rate_guard on public.client_errors;
create trigger client_errors_rate_guard
  before insert on public.client_errors
  for each row execute function public.client_errors_rate_guard();
