-- Push reminders (Profile > Reminders). Edge Function: supabase/functions/push (verify JWT off).
-- Deploy the function first, then run this. Also appended to schema.sql.
--
-- reminder_prefs: one row per person who has opened Reminders. Off until they turn it on. Each
--   type has its own switch and local time and goes out at most once a day. The app keeps a few
--   facts current (verses due, last read, current study) so the server sends a type only when
--   there's something to do, without reading anyone's synced data.
-- push_devices: where to deliver, one row per browser or phone (Web Push subscription or Expo
--   push token). Registered through register_push_device so a shared device follows whoever
--   signed in last.
-- push_keys: the server's Web Push key pair, made by the function on first use. No policies, so
--   only the server can read it; the public half is handed out by push_public_key().

create table if not exists public.reminder_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default false,
  time_zone text not null default 'America/Chicago' check (char_length(time_zone) <= 64),
  memory boolean not null default true,
  memory_at time not null default '12:00',
  study boolean not null default true,
  study_at time not null default '19:00',
  reading boolean not null default true,
  reading_at time not null default '08:00',
  encouragement boolean not null default false,
  encouragement_at time not null default '07:00',
  memory_sent_on date,
  study_sent_on date,
  reading_sent_on date,
  encouragement_sent_on date,
  memory_due_on date,
  memory_done_on date,
  last_read_on date,
  read_streak int,
  study_plan_id text check (char_length(study_plan_id) <= 80),
  study_title text check (char_length(study_title) <= 80),
  study_next_day int,
  study_done_on date,
  translation text check (char_length(translation) <= 8),
  memory_cards int,
  memory_new int,
  last_study_on date,
  memory_nudged_on date,
  study_nudged_on date,
  nudges boolean not null default true,
  nudge_show_text boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.reminder_prefs enable row level security;

drop policy if exists "own reminder prefs read" on public.reminder_prefs;
create policy "own reminder prefs read" on public.reminder_prefs
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own reminder prefs insert" on public.reminder_prefs;
create policy "own reminder prefs insert" on public.reminder_prefs
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "own reminder prefs update" on public.reminder_prefs;
create policy "own reminder prefs update" on public.reminder_prefs
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create index if not exists reminder_prefs_enabled on public.reminder_prefs (enabled) where enabled;

create table if not exists public.push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('web', 'expo')),
  endpoint text not null unique check (char_length(endpoint) <= 1000),
  p256dh text check (char_length(p256dh) <= 200),
  auth text check (char_length(auth) <= 100),
  platform text check (char_length(platform) <= 40),
  failures int not null default 0,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

alter table public.push_devices enable row level security;

drop policy if exists "own push devices read" on public.push_devices;
create policy "own push devices read" on public.push_devices
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "own push devices delete" on public.push_devices;
create policy "own push devices delete" on public.push_devices
  for delete to authenticated using (user_id = (select auth.uid()));

create index if not exists push_devices_user on public.push_devices (user_id);

create table if not exists public.push_keys (
  id int primary key check (id = 1),
  public_key text not null,
  private_jwk jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.push_keys enable row level security;

create or replace function public.push_public_key()
returns text
language sql
stable
security definer
set search_path = ''
as $$ select public_key from public.push_keys where id = 1 $$;

create or replace function public.register_push_device(
  p_kind text, p_endpoint text, p_p256dh text default null, p_auth text default null, p_platform text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  -- A person can keep up to 10 devices; the oldest goes first.
  delete from public.push_devices
   where user_id = uid and endpoint <> p_endpoint
     and id in (select id from public.push_devices where user_id = uid order by last_seen_at desc offset 9);
  insert into public.push_devices (user_id, kind, endpoint, p256dh, auth, platform)
  values (uid, p_kind, p_endpoint, p_p256dh, p_auth, p_platform)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, kind = excluded.kind, p256dh = excluded.p256dh, auth = excluded.auth,
        platform = excluded.platform, failures = 0, last_seen_at = now();
end;
$$;

create or replace function public.remove_push_device(p_endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$ delete from public.push_devices where endpoint = p_endpoint and user_id = auth.uid() $$;

revoke all on function public.push_public_key() from public, anon;
revoke all on function public.register_push_device(text, text, text, text, text) from public, anon;
revoke all on function public.remove_push_device(text) from public, anon;
grant execute on function public.push_public_key() to authenticated;
grant execute on function public.register_push_device(text, text, text, text, text) to authenticated;
grant execute on function public.remove_push_device(text) to authenticated;

-- The schedule: every 15 minutes, pg_cron asks the function to send whatever is due. The secret
-- is made here, kept in Vault and checked by push_cron_ok(), so nobody else can start a run.
create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'push_cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'push_cron_secret');
  end if;
end $$;

create or replace function public.push_cron_ok(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_secret <> '' and p_secret = (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret'), false)
$$;
revoke all on function public.push_cron_ok(text) from public, anon, authenticated;
grant execute on function public.push_cron_ok(text) to service_role;

create or replace function public.run_push_reminders()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform net.http_post(
    url := 'https://vhdgzetrzcypkanpqzrz.supabase.co/functions/v1/push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret')
    ),
    body := '{"action":"run"}'::jsonb
  );
end;
$$;
revoke all on function public.run_push_reminders() from public, anon, authenticated;

select cron.unschedule('push-reminders') where exists (select 1 from cron.job where jobname = 'push-reminders');
select cron.schedule('push-reminders', '*/15 * * * *', 'select public.run_push_reminders()');
