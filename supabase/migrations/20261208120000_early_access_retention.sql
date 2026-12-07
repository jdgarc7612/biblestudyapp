-- ============================================================================
-- Omeora early-access waitlist retention: migration.
-- Target: Supabase project "deepword" (vhdgzetrzcypkanpqzrz) ONLY.
--         Do NOT run in the Cornerstone & Ink project.
--
-- Policy this implements:
--   * Delete a waitlist row 30 days after its invitation was sent, OR
--     30 days after the early-access program closes, whichever comes first,
--   * and in any case no later than 12 months after signup (created_at).
--   * Removal requests to hello@omeora.com are handled sooner, by hand
--     (see removal_procedure.md).
--   * Only public.early_access is touched. App accounts (auth.users),
--     public.beta_invites and everything else are left alone.
--
-- Before running: confirm in Table Editor that public.early_access has
-- id, email, source, created_at, notified_at (the table's DDL is not in
-- either repo). "notified_at" = when the "You're on the list" confirmation
-- was sent. It is NOT the invitation, so it is not used here.
-- ============================================================================

-- 1) Columns ------------------------------------------------------------------

-- When an invitation to join was sent to this person. Set by hand (or by a
-- future invite-sending step) with public.mark_early_access_invited().
alter table public.early_access
  add column if not exists invited_at timestamptz;

-- 2) One-row settings table for "the program has closed" ----------------------
-- Kept separate from public.beta_settings, which controls the app's
-- invite-only test gate and has a different meaning.

create table if not exists public.early_access_settings (
  id                integer primary key default 1 check (id = 1),
  program_closed_at timestamptz            -- null = program still open
);

insert into public.early_access_settings (id) values (1) on conflict (id) do nothing;

alter table public.early_access_settings enable row level security;
revoke all on public.early_access_settings from public, anon, authenticated;

-- 3) Helper: record that an invitation was sent -------------------------------
-- Example: select public.mark_early_access_invited('person@example.com');
-- Keeps the first invitation date if called again.

create or replace function public.mark_early_access_invited(p_email text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  update public.early_access
     set invited_at = coalesce(invited_at, now())
   where lower(btrim(email)) = lower(btrim(coalesce(p_email, '')));
  get diagnostics n = row_count;
  return n;  -- number of waitlist rows marked (0 = not on the list)
end;
$$;

revoke all on function public.mark_early_access_invited(text) from public, anon, authenticated;

-- 4) Helper: record that the early-access program has closed ------------------
-- Example: select public.close_early_access_program();
-- Starts the 30-day clock for everyone still on the list who wasn't invited.

create or replace function public.close_early_access_program()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  t timestamptz;
begin
  update public.early_access_settings
     set program_closed_at = coalesce(program_closed_at, now())
   where id = 1
  returning program_closed_at into t;
  return t;
end;
$$;

revoke all on function public.close_early_access_program() from public, anon, authenticated;

-- 5a) Internal helper: rows that are due for deletion, with the reason.
create or replace function public.early_access_due(p_closed_at timestamptz)
returns table (
  id           bigint,
  created_at   timestamptz,
  invited_at   timestamptz,
  delete_after timestamptz,
  reason       text
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id::bigint,
         e.created_at,
         e.invited_at,
         d.delete_after,
         case
           when e.invited_at is not null
                and e.invited_at + interval '30 days' = d.delete_after
                and (p_closed_at is null or e.invited_at <= p_closed_at)
             then '30 days after invitation'
           when p_closed_at is not null
                and p_closed_at + interval '30 days' = d.delete_after
             then '30 days after program closed'
           else '12-month cap from signup'
         end
    from public.early_access e
    cross join lateral (
      select least(
               e.created_at + interval '12 months',
               coalesce(e.invited_at + interval '30 days', 'infinity'::timestamptz),
               coalesce(p_closed_at + interval '30 days', 'infinity'::timestamptz)
             ) as delete_after
    ) d
   where d.delete_after <= now();
$$;

revoke all on function public.early_access_due(timestamptz) from public, anon, authenticated;

-- 5) The purge function --------------------------------------------------------
-- p_dry_run = true (the default): only LISTS what would be deleted.
-- p_dry_run = false: deletes those rows from public.early_access only.
-- Output has no email addresses, only row ids, dates and the reason.
-- delete_after = the earliest of: signup + 12 months, invitation + 30 days,
-- program close + 30 days. A row is due once delete_after has passed.

create or replace function public.purge_early_access(p_dry_run boolean default true)
returns table (
  id           bigint,
  created_at   timestamptz,
  invited_at   timestamptz,
  delete_after timestamptz,
  reason       text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  closed_at timestamptz;
begin
  select s.program_closed_at into closed_at
    from public.early_access_settings s
   where s.id = 1;

  -- Snapshot the due rows first (ids, dates, reason; no email addresses).
  create temp table if not exists _ea_due (
    id bigint, created_at timestamptz, invited_at timestamptz,
    delete_after timestamptz, reason text
  ) on commit drop;
  delete from pg_temp._ea_due;

  insert into pg_temp._ea_due
    select c.id, c.created_at, c.invited_at, c.delete_after, c.reason
      from public.early_access_due(closed_at) c;

  if not p_dry_run then
    delete from public.early_access e
     using pg_temp._ea_due d
     where e.id::bigint = d.id;
  end if;

  return query
    select d.id, d.created_at, d.invited_at, d.delete_after, d.reason
      from pg_temp._ea_due d
     order by d.id;
end;
$$;

revoke all on function public.purge_early_access(boolean) from public, anon, authenticated;

-- Manual use (safe, read-only preview):
--   select * from public.purge_early_access();            -- dry run
--   select * from public.purge_early_access(false);       -- actually deletes

-- ============================================================================
-- 6) Daily schedule: 09:15 UTC (3:15 AM Central standard time).
--    pg_cron is already used in deepword (job "push-reminders").
-- ============================================================================
create extension if not exists pg_cron;

select cron.unschedule('purge-early-access')
  where exists (select 1 from cron.job where jobname = 'purge-early-access');
select cron.schedule(
  'purge-early-access',
  '15 9 * * *',
  'select public.purge_early_access(false)'
);

-- To check:      select jobname, schedule, command, active from cron.job;
-- To turn off:   select cron.unschedule('purge-early-access');
