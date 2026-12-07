-- Omeora accounts: run this once in your Supabase project (SQL Editor -> New query -> Run).
-- Safe to run again; it only adds what's missing and updates the functions.

-- ---------------------------------------------------------------------------------------------
-- Invite-only test gate (see docs/accounts-setup.md, "Invite-only test").
-- While the gate is on, only invited emails can make an account, and only they (plus the
-- organizer in admin_email) can read or save synced progress or use AI questions.
-- ---------------------------------------------------------------------------------------------

-- Who is invited. Emails are always stored lowercased and trimmed.
create table if not exists public.beta_invites (
  email text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  created_at timestamptz not null default now()
);

create or replace function public.beta_normalize_invite()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.email := lower(btrim(new.email));
  return new;
end;
$$;

drop trigger if exists beta_invites_normalize on public.beta_invites;
create trigger beta_invites_normalize
  before insert or update on public.beta_invites
  for each row execute function public.beta_normalize_invite();

-- One row of settings. ends_on is the last day of the test, in time_zone.
create table if not exists public.beta_settings (
  id integer primary key default 1 check (id = 1),
  enabled boolean not null default true,
  ends_on date not null default date '2026-12-20',
  time_zone text not null default 'America/Chicago',
  admin_email text
);

insert into public.beta_settings (id) values (1) on conflict (id) do nothing;

-- Only the functions below read these tables; the app can't read or change them directly.
alter table public.beta_invites enable row level security;
alter table public.beta_settings enable row level security;
revoke all on public.beta_invites from anon, authenticated;
revoke all on public.beta_settings from anon, authenticated;

-- The moment the test ends: the end of ends_on in the test's time zone.
create or replace function public.beta_ends_at()
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select ((s.ends_on + 1)::timestamp at time zone s.time_zone)
  from public.beta_settings s where s.id = 1;
$$;

-- True when this email may use Omeora right now.
create or replace function public.beta_allows(p_email text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.beta_settings;
  e text := lower(btrim(coalesce(p_email, '')));
begin
  select * into s from public.beta_settings where id = 1;
  if not found or not s.enabled then
    return true;
  end if;
  -- The organizer always gets in, so they can extend the test or turn the gate off.
  if s.admin_email is not null and e = lower(btrim(s.admin_email)) then
    return true;
  end if;
  if now() >= public.beta_ends_at() then
    return false;
  end if;
  return exists (select 1 from public.beta_invites i where i.email = e);
end;
$$;

-- The same check for whoever is signed in.
create or replace function public.beta_allows_me()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.beta_allows(auth.jwt() ->> 'email');
$$;

create or replace function public.beta_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select s.admin_email is not null
        and lower(btrim(s.admin_email)) = lower(btrim(coalesce(auth.jwt() ->> 'email', '')))
     from public.beta_settings s where s.id = 1),
    false);
$$;

-- What the app needs to show the right screen. Anyone may ask; it says nothing about
-- other people.
create or replace function public.beta_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.beta_settings;
  e text := lower(btrim(coalesce(auth.jwt() ->> 'email', '')));
begin
  select * into s from public.beta_settings where id = 1;
  if not found then
    return jsonb_build_object('enabled', false);
  end if;
  return jsonb_build_object(
    'enabled', s.enabled,
    'ends_on', s.ends_on,
    'ends_at', public.beta_ends_at(),
    'ended', now() >= public.beta_ends_at(),
    'invited', e <> '' and exists (select 1 from public.beta_invites i where i.email = e),
    'is_admin', public.beta_is_admin()
  );
end;
$$;

-- Organizer tools (the Invite testers screen in Profile). Only admin_email may call them.
create or replace function public.beta_require_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.beta_is_admin() then
    raise exception 'Only the test organizer can do that.' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.list_beta_invites()
returns table (email text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.beta_require_admin();
  return query select i.email, i.created_at from public.beta_invites i order by i.created_at desc;
end;
$$;

create or replace function public.add_beta_invite(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e text := lower(btrim(coalesce(p_email, '')));
begin
  perform public.beta_require_admin();
  if e !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'That email address doesn''t look right.' using errcode = '22023';
  end if;
  insert into public.beta_invites (email) values (e) on conflict (email) do nothing;
end;
$$;

create or replace function public.remove_beta_invite(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.beta_require_admin();
  delete from public.beta_invites where email = lower(btrim(coalesce(p_email, '')));
end;
$$;

-- Turn the gate on or off, or move the last day of the test.
create or replace function public.set_beta_settings(p_enabled boolean, p_ends_on date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.beta_require_admin();
  update public.beta_settings
  set enabled = coalesce(p_enabled, enabled), ends_on = coalesce(p_ends_on, ends_on)
  where id = 1;
end;
$$;

-- Supabase Auth calls this before it makes any new account (email code, Google or Apple).
-- Switch it on in Authentication -> Auth Hooks -> "Before User Created".
create or replace function public.beta_before_user_created(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  e text := event -> 'user' ->> 'email';
begin
  if public.beta_allows(e) then
    return '{}'::jsonb;
  end if;
  if exists (select 1 from public.beta_settings s where s.id = 1 and s.enabled)
     and now() >= public.beta_ends_at() then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403,
      'message', 'Thanks for trying Omeora. This private test has ended.'));
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'This test is invite-only. If you were invited, use that email, or ask Josh to add you.'));
end;
$$;

revoke execute on function public.beta_normalize_invite() from public, anon, authenticated;
revoke execute on function public.beta_ends_at() from public, anon, authenticated;
revoke execute on function public.beta_allows(text) from public, anon, authenticated;
revoke execute on function public.beta_require_admin() from public, anon, authenticated;
revoke execute on function public.beta_before_user_created(jsonb) from public, anon, authenticated;
revoke execute on function public.beta_allows_me() from public, anon;
revoke execute on function public.beta_is_admin() from public, anon;
revoke execute on function public.beta_status() from public;
revoke execute on function public.list_beta_invites() from public, anon;
revoke execute on function public.add_beta_invite(text) from public, anon;
revoke execute on function public.remove_beta_invite(text) from public, anon;
revoke execute on function public.set_beta_settings(boolean, date) from public, anon;
grant execute on function public.beta_allows_me() to authenticated;
grant execute on function public.beta_is_admin() to authenticated;
grant execute on function public.beta_status() to anon, authenticated;
grant execute on function public.list_beta_invites() to authenticated;
grant execute on function public.add_beta_invite(text) to authenticated;
grant execute on function public.remove_beta_invite(text) to authenticated;
grant execute on function public.set_beta_settings(boolean, date) to authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.beta_before_user_created(jsonb) to supabase_auth_admin;

-- Each account's synced progress: one small JSON copy of what the app saves on the device.
-- While the invite gate is on, only allowed people can read or save it. Deleting stays open,
-- and deleting an account removes it anyway.
create table if not exists public.user_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_data enable row level security;

drop policy if exists "Read own data" on public.user_data;
create policy "Read own data" on public.user_data
  for select to authenticated
  using ((select auth.uid()) = user_id and (select public.beta_allows_me()));

drop policy if exists "Add own data" on public.user_data;
create policy "Add own data" on public.user_data
  for insert to authenticated
  with check ((select auth.uid()) = user_id and (select public.beta_allows_me()));

drop policy if exists "Update own data" on public.user_data;
create policy "Update own data" on public.user_data
  for update to authenticated
  using ((select auth.uid()) = user_id and (select public.beta_allows_me()))
  with check ((select auth.uid()) = user_id and (select public.beta_allows_me()));

drop policy if exists "Delete own data" on public.user_data;
create policy "Delete own data" on public.user_data
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Free AI questions asked per account per day. Nobody can read or change this table directly;
-- only the two functions below touch it, and only for the signed-in person.
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  questions integer not null default 0,
  -- Extra questions earned that day (finishing a study: supabase/study-bonus.sql).
  bonus integer not null default 0,
  -- An extra question bought in the Rewards Shop that day, 0 or 1 (supabase/shop-question.sql).
  shop_bonus integer not null default 0,
  -- Hints, reflections and verse suggestions that day; the AI Worker caps these (ai-guards.sql).
  extras integer not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage add column if not exists bonus integer not null default 0;
alter table public.ai_usage add column if not exists shop_bonus integer not null default 0;
alter table public.ai_usage add column if not exists extras integer not null default 0;

alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- How many free questions the signed-in person has asked on a given day.
create or replace function public.ai_questions_used(p_day date)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  utc_today date := (now() at time zone 'utc')::date;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if not public.beta_allows_me() then
    raise exception 'This test is invite-only.' using errcode = '42501';
  end if;
  -- Read the same day record_ai_question counts: never more than a day from UTC today.
  if p_day is null or abs(p_day - utc_today) > 1 then
    p_day := utc_today;
  end if;
  return coalesce(
    (select questions - bonus - shop_bonus from public.ai_usage where user_id = uid and day = p_day), 0);
end;
$$;

-- Adds one question to today's count and returns the new count.
create or replace function public.record_ai_question(p_day date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  utc_today date := (now() at time zone 'utc')::date;
  n integer;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if not public.beta_allows_me() then
    raise exception 'This test is invite-only.' using errcode = '42501';
  end if;
  -- "Today" can differ from UTC by at most a day, whatever the time zone.
  if p_day is null or abs(p_day - utc_today) > 1 then
    p_day := utc_today;
  end if;
  insert into public.ai_usage (user_id, day, questions)
  values (uid, p_day, 1)
  on conflict (user_id, day) do update set questions = public.ai_usage.questions + 1
  returning questions - bonus - shop_bonus into n;
  -- Old days are no longer needed.
  delete from public.ai_usage where user_id = uid and day < utc_today - 7;
  return n;
end;
$$;

-- Counts one hint, reflection or verse suggestion today, but only while today's count is under
-- p_cap (the AI Worker passes its daily limit). Returns the count including this request: at most
-- p_cap when it was allowed and counted, p_cap + 1 when the day was already full (nothing counted).
drop function if exists public.record_ai_extra(date);
create or replace function public.record_ai_extra(p_day date, p_cap integer default 40)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  utc_today date := (now() at time zone 'utc')::date;
  cap integer := least(greatest(coalesce(p_cap, 40), 1), 1000);
  n integer;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if not public.beta_allows_me() then
    raise exception 'This test is invite-only.' using errcode = '42501';
  end if;
  if p_day is null or abs(p_day - utc_today) > 1 then
    p_day := utc_today;
  end if;
  -- One statement, so two requests at once can't both take the last slot.
  insert into public.ai_usage (user_id, day, extras)
  values (uid, p_day, 1)
  on conflict (user_id, day) do update set extras = public.ai_usage.extras + 1
    where public.ai_usage.extras < cap
  returning extras into n;
  if n is null then
    return cap + 1; -- Already full: refused, and not counted.
  end if;
  return n;
end;
$$;

revoke execute on function public.record_ai_extra(date, integer) from public, anon;
grant execute on function public.record_ai_extra(date, integer) to authenticated;

-- Records that the signed-in person finished a study today: one bonus question, at most one a day.
-- Returns the day's count (questions minus bonus), like the functions above.
create or replace function public.claim_study_bonus(p_day date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  utc_today date := (now() at time zone 'utc')::date;
  n integer;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if not public.beta_allows_me() then
    raise exception 'This test is invite-only.' using errcode = '42501';
  end if;
  if p_day is null or abs(p_day - utc_today) > 1 then
    p_day := utc_today;
  end if;
  insert into public.ai_usage (user_id, day, questions, bonus)
  values (uid, p_day, 0, 1)
  on conflict (user_id, day) do update set bonus = 1
  returning questions - bonus - shop_bonus into n;
  return n;
end;
$$;

revoke execute on function public.claim_study_bonus(date) from public, anon;
grant execute on function public.claim_study_bonus(date) to authenticated;

-- Gives the signed-in person today's extra question from the Rewards Shop.
-- Returns true if it was granted now, false if one was already bought that day.
create or replace function public.claim_shop_question(p_day date)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  utc_today date := (now() at time zone 'utc')::date;
  granted integer;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if not public.beta_allows_me() then
    raise exception 'This test is invite-only.' using errcode = '42501';
  end if;
  if p_day is null or abs(p_day - utc_today) > 1 then
    p_day := utc_today;
  end if;
  -- One statement, so two devices buying at once can't both get it.
  insert into public.ai_usage (user_id, day, questions, shop_bonus)
  values (uid, p_day, 0, 1)
  on conflict (user_id, day) do update set shop_bonus = 1
    where public.ai_usage.shop_bonus = 0
  returning shop_bonus into granted;
  return granted is not null;
end;
$$;

revoke execute on function public.claim_shop_question(date) from public, anon;
grant execute on function public.claim_shop_question(date) to authenticated;

-- Deletes the signed-in person's account. Their synced data and AI counts go with it
-- (the "on delete cascade" above).
create or replace function public.delete_my_account()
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
  delete from auth.users where id = uid;
end;
$$;

revoke execute on function public.ai_questions_used(date) from public, anon;
revoke execute on function public.record_ai_question(date) from public, anon;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.ai_questions_used(date) to authenticated;
grant execute on function public.record_ai_question(date) to authenticated;
grant execute on function public.delete_my_account() to authenticated;

-- Feedback from testers and readers (Profile -> Send feedback). Anyone can send one, signed in
-- or not; nobody can read them back through the app. Read them in the dashboard
-- (Table Editor -> feedback). Feedback linked to an account is deleted with the account.
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'other'
    check (kind in ('confusing', 'broken', 'idea', 'love', 'other')),
  message text not null check (char_length(message) between 1 and 4000),
  reply_email text check (char_length(reply_email) <= 200),
  screen text check (char_length(screen) <= 200),
  app_version text check (char_length(app_version) <= 40),
  platform text check (char_length(platform) <= 40)
);

alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
-- The app may only add rows, and only these columns; user_id always comes from the sign-in.
grant insert (kind, message, reply_email, screen, app_version, platform)
  on public.feedback to anon, authenticated;

drop policy if exists "Send feedback" on public.feedback;
create policy "Send feedback" on public.feedback
  for insert to anon, authenticated
  with check (user_id is not distinct from (select auth.uid()));

-- At most 30 messages an hour from everyone together, so nobody can flood the table.
create index if not exists feedback_created_at_idx on public.feedback (created_at);

create or replace function public.feedback_rate_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.feedback where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'feedback_rate_limited' using errcode = 'P0001',
      hint = 'Too much feedback in the last hour. Try again later.';
  end if;
  return new;
end;
$$;

revoke execute on function public.feedback_rate_guard() from public, anon, authenticated;

drop trigger if exists feedback_rate_guard on public.feedback;
create trigger feedback_rate_guard
  before insert on public.feedback
  for each row execute function public.feedback_rate_guard();

-- Crash log (supabase/client-errors.sql): one short row when a screen crashes. The error's name
-- and message, the screen, the app version and device type only; never anything someone wrote.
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

-- ---------------------------------------------------------------------------------------------
-- Tester activity (Profile -> Testers, organizer only). The app records which screens and
-- features signed-in people use: an event name, the screen, and a short detail the app builds
-- itself (a book and chapter, a plan id, a study tab). Never note text, Ask AI questions or
-- answers, or study answers. People can only add their own rows; only the organizer can read
-- them, through the two functions below. Rows are deleted with the account.
-- ---------------------------------------------------------------------------------------------
create table if not exists public.activity_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  event text not null check (event ~ '^[a-z][a-z0-9_]{0,39}$'),
  screen text check (char_length(screen) <= 120),
  detail text check (char_length(detail) <= 80),
  platform text check (char_length(platform) <= 40),
  app_version text check (char_length(app_version) <= 40)
);

create index if not exists activity_events_user_time on public.activity_events (user_id, created_at desc);
create index if not exists activity_events_time on public.activity_events (created_at desc);

alter table public.activity_events enable row level security;
revoke all on public.activity_events from anon, authenticated;
-- The app may only add rows, and only these columns; user_id and the time come from the server.
grant insert (event, screen, detail, platform, app_version) on public.activity_events to authenticated;

drop policy if exists "Record own activity" on public.activity_events;
create policy "Record own activity" on public.activity_events
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.beta_allows_me()));

-- One row per account: when they joined, when they were last around, how many days they've
-- used Omeora, Ask AI use, and what they use most. Days and "last active" also count sign-ins,
-- synced saves and AI questions from before activity was recorded.
create or replace function public.tester_overview()
returns table (
  user_id uuid,
  email text,
  signed_up_at timestamptz,
  last_sign_in_at timestamptz,
  last_active_at timestamptz,
  days_active integer,
  ai_questions_week integer,
  ai_questions_logged integer,
  events integer,
  first_event_at timestamptz,
  top_features jsonb,
  top_screens jsonb,
  invited boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  z text;
begin
  perform public.beta_require_admin();
  select coalesce(s.time_zone, 'America/Chicago') into z from public.beta_settings s where s.id = 1;
  z := coalesce(z, 'America/Chicago');
  return query
  with days as (
    select e.user_id as uid, (e.created_at at time zone z)::date as d from public.activity_events e
    union select a.user_id, a.day from public.ai_usage a where a.questions > 0
    union select d.user_id, (d.updated_at at time zone z)::date from public.user_data d
    union select u.id, (u.created_at at time zone z)::date from auth.users u
    union select u.id, (u.last_sign_in_at at time zone z)::date from auth.users u where u.last_sign_in_at is not null
  ),
  feats as (
    select e.user_id as uid, e.event, count(*) as n from public.activity_events e
    where e.event not in ('screen', 'app_open') group by 1, 2
  ),
  scrs as (
    select e.user_id as uid, e.screen, count(*) as n from public.activity_events e
    where e.event in ('screen', 'chapter_open') and e.screen is not null group by 1, 2
  )
  select
    u.id,
    u.email::text,
    u.created_at,
    u.last_sign_in_at,
    greatest(u.last_sign_in_at,
      (select max(e.created_at) from public.activity_events e where e.user_id = u.id),
      (select d.updated_at from public.user_data d where d.user_id = u.id)),
    (select count(distinct x.d)::integer from days x where x.uid = u.id),
    (select coalesce(sum(a.questions), 0)::integer from public.ai_usage a
      where a.user_id = u.id and a.day > (now() at time zone z)::date - 7),
    (select count(*)::integer from public.activity_events e where e.user_id = u.id and e.event = 'ask_ai'),
    (select count(*)::integer from public.activity_events e where e.user_id = u.id),
    (select min(e.created_at) from public.activity_events e where e.user_id = u.id),
    coalesce((select jsonb_agg(jsonb_build_object('event', f.event, 'n', f.n) order by f.n desc)
      from (select * from feats f2 where f2.uid = u.id order by f2.n desc limit 5) f), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('screen', s.screen, 'n', s.n) order by s.n desc)
      from (select * from scrs s2 where s2.uid = u.id order by s2.n desc limit 5) s), '[]'::jsonb),
    exists (select 1 from public.beta_invites i where i.email = lower(btrim(u.email)))
  from auth.users u
  order by 5 desc nulls last;
end;
$$;

-- The newest activity, for everyone or one account. At most 500 rows per call.
create or replace function public.tester_activity(p_user uuid default null, p_limit integer default 100)
returns table (created_at timestamptz, user_id uuid, email text, event text, screen text, detail text, platform text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.beta_require_admin();
  return query
  select e.created_at, e.user_id, u.email::text, e.event, e.screen, e.detail, e.platform
  from public.activity_events e
  join auth.users u on u.id = e.user_id
  where p_user is null or e.user_id = p_user
  order by e.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 500);
end;
$$;

revoke execute on function public.tester_overview() from public, anon;
revoke execute on function public.tester_activity(uuid, integer) from public, anon;
grant execute on function public.tester_overview() to authenticated;
grant execute on function public.tester_activity(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Study together: friends, study groups and friends' activity (same as supabase/study-together.sql).
-- ---------------------------------------------------------------------------------------------

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------

create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text check (display_name is null or char_length(display_name) between 1 and 40),
  share_activity boolean not null default false,
  journey jsonb,
  -- The profile photo's path in the public avatars bucket, under the person's own folder.
  avatar_path text check (avatar_path is null or avatar_path ~ '^[0-9a-f-]{36}/[0-9]{10,16}\.jpg$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A friend request (pending) or a friendship (accepted). One row per pair, whoever asked.
create table if not exists public.friend_links (
  requester uuid not null references auth.users (id) on delete cascade,
  addressee uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (requester, addressee),
  check (requester <> addressee)
);
create unique index if not exists friend_links_pair
  on public.friend_links (least(requester, addressee), greatest(requester, addressee));
create index if not exists friend_links_addressee on public.friend_links (addressee, status);

create table if not exists public.user_blocks (
  blocker uuid not null references auth.users (id) on delete cascade,
  blocked uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index if not exists user_blocks_blocked on public.user_blocks (blocked);

-- Reports go to the organizer (Table Editor -> user_reports). Apple asks that they're acted on
-- within a day: remove the content or the account, then set status to 'reviewed'.
create table if not exists public.user_reports (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  reporter uuid references auth.users (id) on delete set null,
  reported uuid references auth.users (id) on delete set null,
  reported_username text,
  reason text not null check (reason in ('username', 'harassment', 'spam', 'inappropriate', 'other')),
  -- What was reported: 'profile', 'answer', 'prayer'.
  context text not null default 'profile' check (context in ('profile', 'answer', 'prayer')),
  -- A copy of the reported answer or prayer, so it can be reviewed even if it's deleted.
  content text check (char_length(content) <= 2000),
  note text check (char_length(note) <= 1000),
  status text not null default 'open' check (status in ('open', 'reviewed'))
);

create table if not exists public.study_groups (
  id uuid primary key default gen_random_uuid(),
  plan_id text not null check (plan_id ~ '^[a-z0-9-]{1,60}$'),
  created_by uuid references auth.users (id) on delete set null,
  invite_code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.study_group_members (
  group_id uuid not null references public.study_groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'invited' check (status in ('invited', 'joined')),
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  joined_at timestamptz,
  done_days smallint[] not null default '{}',
  total_days smallint,
  progress_at timestamptz,
  primary key (group_id, user_id)
);
create index if not exists study_group_members_user on public.study_group_members (user_id, status);

-- Answers someone chose to share with their group. Their own copy stays in their notes.
create table if not exists public.group_answers (
  group_id uuid not null references public.study_groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  day smallint not null check (day between 1 and 400),
  question smallint not null check (question between 1 and 20),
  text text not null check (char_length(text) between 1 and 2000),
  updated_at timestamptz not null default now(),
  primary key (group_id, user_id, day, question)
);

-- Nudges are set phrases (no free text), at most one per person per day per group.
create table if not exists public.group_nudges (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.study_groups (id) on delete cascade,
  from_user uuid not null references auth.users (id) on delete cascade,
  to_user uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('praying', 'keep_going', 'loved_answer', 'caught_up')),
  created_at timestamptz not null default now(),
  seen_at timestamptz
);
create index if not exists group_nudges_to on public.group_nudges (to_user, seen_at);

create table if not exists public.group_prayers (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 500),
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create index if not exists group_prayers_group on public.group_prayers (group_id, created_at desc);

create table if not exists public.group_prayer_marks (
  prayer_id uuid not null references public.group_prayers (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (prayer_id, user_id)
);

-- Friends' activity. Only references the app builds itself, never note or journal text.
create table if not exists public.friend_activity (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('highlight', 'plan_day', 'plan_done', 'memory_verse')),
  ref text not null check (ref ~ '^[a-z0-9/-]{1,80}$'),
  color text check (color is null or color ~ '^[a-z]{1,12}$'),
  created_at timestamptz not null default now(),
  unique (user_id, kind, ref)
);
create index if not exists friend_activity_user_time on public.friend_activity (user_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['profiles', 'friend_links', 'user_blocks', 'user_reports', 'study_groups',
    'study_group_members', 'group_answers', 'group_nudges', 'group_prayers', 'group_prayer_marks',
    'friend_activity']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Word checks (the same lists as lib/username.ts; tests/username.test.ts keeps them in step)
-- ---------------------------------------------------------------------------------------------

-- Usernames and names: nothing rude hidden anywhere, after number-for-letter swaps.
create or replace function public.st_name_is_clean(p text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  anywhere text[] := array['fuck', 'shit', 'cunt', 'nigger', 'nigga', 'faggot', 'bitch', 'whore', 'slut', 'porn', 'pussy', 'penis', 'vagina', 'dildo', 'bastard', 'asshole', 'motherf', 'jizz', 'wank', 'piss', 'retard', 'kike', 'hitler', 'kkk', 'sexy', 'boobs', 'twat', 'blowjob'];
  words text[] := array['ass', 'arse', 'cum', 'sex', 'tit', 'tits', 'dick', 'cock', 'hoe', 'hoes', 'fag', 'spic', 'chink', 'nazi', 'rape', 'rapist', 'damn', 'nude', 'nudes', 'xxx', 'anal'];
  lower_p text := lower(coalesce(p, ''));
  swapped text := regexp_replace(translate(lower_p, '01345789', 'oieastbg'), '[^a-z]', '', 'g');
  w text;
begin
  foreach w in array anywhere loop
    if position(w in swapped) > 0 then return false; end if;
  end loop;
  foreach w in array regexp_split_to_array(lower_p, '[^a-z]+') loop
    if w <> '' and w = any (words) then return false; end if;
  end loop;
  return true;
end;
$$;

-- Longer writing (shared answers, prayers): word by word, so "this hit" isn't misread.
create or replace function public.st_text_is_clean(p text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  -- Shorter lists than for usernames: answers quote the Bible, and older translations say
  -- things like "ass", "whore", "bastard", "shittim wood" and "the cock crew". Slurs and
  -- crude swearing only.
  anywhere text[] := array['fuck', 'cunt', 'nigger', 'nigga', 'faggot', 'motherf', 'dildo', 'blowjob', 'jizz'];
  words text[] := array['shit', 'shits', 'shitty', 'bullshit', 'fag', 'fags', 'kike', 'kikes', 'spic', 'spics', 'chink', 'chinks', 'retard', 'retarded', 'slut', 'sluts', 'twat', 'pussy'];
  w text;
  a text;
begin
  foreach w in array regexp_split_to_array(lower(coalesce(p, '')), '[^a-z0-9]+') loop
    continue when w = '';
    w := translate(w, '01345789', 'oieastbg');
    if w = any (words) then return false; end if;
    foreach a in array anywhere loop
      if left(w, length(a)) = a then return false; end if;
    end loop;
  end loop;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------------------------

-- The signed-in person, if they may use Omeora; otherwise an error.
create or replace function public.st_me()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;
  if not public.beta_allows_me() then
    raise exception 'This test is invite-only.' using errcode = '42501';
  end if;
  return uid;
end;
$$;

-- The same, and they've chosen a username (people only ever see each other by username).
create or replace function public.st_me_named()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := public.st_me();
begin
  if not exists (select 1 from public.profiles where user_id = uid) then
    raise exception 'Choose a username first.' using errcode = '22023';
  end if;
  return uid;
end;
$$;

create or replace function public.st_blocked(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_blocks
    where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;

create or replace function public.st_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friend_links
    where status = 'accepted'
      and ((requester = a and addressee = b) or (requester = b and addressee = a)));
$$;

create or replace function public.st_joined(g uuid, u uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.study_group_members where group_id = g and user_id = u and status = 'joined');
$$;

-- For later features' row rules: is this person my friend, and is either of us blocking?
create or replace function public.is_my_friend(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.st_friends(auth.uid(), other) and not public.st_blocked(auth.uid(), other);
$$;

create or replace function public.st_person(u uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('user_id', p.user_id, 'username', p.username, 'display_name', p.display_name,
                            'avatar', p.avatar_path)
  from public.profiles p where p.user_id = u;
$$;

-- ---------------------------------------------------------------------------------------------
-- 1. Friends
-- ---------------------------------------------------------------------------------------------

-- Everything the Friends screen needs in one call.
create or replace function public.my_social()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  return jsonb_build_object(
    'profile', (select jsonb_build_object('username', username, 'display_name', display_name,
                  'share_activity', share_activity, 'avatar', avatar_path)
                from public.profiles where user_id = me),
    'friends', coalesce((
      select jsonb_agg(public.st_person(other) || jsonb_build_object('since', f.accepted_at)
                       order by lower(coalesce(p.display_name, p.username)))
      from public.friend_links f
      cross join lateral (select case when f.requester = me then f.addressee else f.requester end as other) o
      join public.profiles p on p.user_id = o.other
      where f.status = 'accepted' and me in (f.requester, f.addressee)
        and not public.st_blocked(me, o.other)), '[]'::jsonb),
    'incoming', coalesce((
      select jsonb_agg(public.st_person(f.requester) || jsonb_build_object('sent_at', f.created_at)
                       order by f.created_at desc)
      from public.friend_links f
      join public.profiles p on p.user_id = f.requester
      where f.addressee = me and f.status = 'pending' and not public.st_blocked(me, f.requester)), '[]'::jsonb),
    'outgoing', coalesce((
      select jsonb_agg(public.st_person(f.addressee) || jsonb_build_object('sent_at', f.created_at)
                       order by f.created_at desc)
      from public.friend_links f
      join public.profiles p on p.user_id = f.addressee
      where f.requester = me and f.status = 'pending' and not public.st_blocked(me, f.addressee)), '[]'::jsonb),
    'blocked', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', b.blocked, 'username', coalesce(p.username, 'deleted'))
                       order by b.created_at desc)
      from public.user_blocks b
      left join public.profiles p on p.user_id = b.blocked
      where b.blocker = me), '[]'::jsonb),
    'group_invites', coalesce((
      select jsonb_agg(jsonb_build_object('group_id', m.group_id, 'plan_id', g.plan_id, 'sent_at', m.created_at,
                         'from', public.st_person(m.invited_by))
                       order by m.created_at desc)
      from public.study_group_members m
      join public.study_groups g on g.id = m.group_id
      where m.user_id = me and m.status = 'invited'
        and m.invited_by is not null and not public.st_blocked(me, m.invited_by)), '[]'::jsonb),
    'nudges', coalesce((
      select jsonb_agg(jsonb_build_object('id', n.id, 'group_id', n.group_id, 'plan_id', g.plan_id,
                         'kind', n.kind, 'created_at', n.created_at, 'from', public.st_person(n.from_user))
                       order by n.created_at desc)
      from public.group_nudges n
      join public.study_groups g on g.id = n.group_id
      where n.to_user = me and n.seen_at is null and n.created_at > now() - interval '7 days'
        and not public.st_blocked(me, n.from_user)), '[]'::jsonb)
  );
end;
$$;

create or replace function public.set_username(p_username text, p_display_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
  name text := lower(btrim(regexp_replace(coalesce(p_username, ''), '^@+', '')));
  shown text := nullif(btrim(coalesce(p_display_name, '')), '');
  reserved text[] := array['omeora', 'omeoraapp', 'admin', 'administrator', 'support', 'help', 'helpdesk', 'staff', 'official', 'moderator', 'mod', 'mods', 'team', 'system', 'root', 'null', 'undefined', 'me', 'you', 'jesus', 'christ', 'jesuschrist', 'god', 'lord', 'holyspirit'];
begin
  if name !~ '^[a-z0-9_]{3,20}$' or name !~ '[a-z]' then
    raise exception 'Use 3 to 20 letters, numbers or underscores.' using errcode = '22023';
  end if;
  if replace(name, '_', '') = any (reserved) or not public.st_name_is_clean(name) then
    raise exception 'Please choose a different username.' using errcode = '22023';
  end if;
  if shown is not null and (char_length(shown) > 40 or shown !~ '^[[:alpha:]'' .-]+$'
                            or not public.st_name_is_clean(shown)) then
    raise exception 'Please choose a different name.' using errcode = '22023';
  end if;
  begin
    insert into public.profiles (user_id, username, display_name)
    values (me, name, shown)
    on conflict (user_id) do update
      set username = excluded.username, display_name = excluded.display_name, updated_at = now();
  exception when unique_violation then
    raise exception 'That username is taken. Try another.' using errcode = '22023';
  end;
  return jsonb_build_object('username', name, 'display_name', shown);
end;
$$;

-- Which of these usernames someone else already has (your own doesn't count). At most 12 at once,
-- for the "available" check and free-name ideas while choosing a username.
create or replace function public.usernames_taken(p_names text[])
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  if coalesce(array_length(p_names, 1), 0) > 12 then
    raise exception 'Check up to 12 usernames at a time.' using errcode = '22023';
  end if;
  return coalesce((
    select array_agg(p.username)
    from public.profiles p
    where p.username = any (select lower(btrim(n)) from unnest(p_names) n)
      and p.user_id <> me), '{}');
end;
$$;

-- Search by username only. Short searches match exactly; 3+ characters also match the start.
-- People who blocked you, or whom you blocked, never show up.
create or replace function public.find_people(p_query text)
returns table (user_id uuid, username text, relation text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
  q text := lower(btrim(regexp_replace(coalesce(p_query, ''), '^@+', '')));
begin
  if q !~ '^[a-z0-9_]{1,20}$' then
    return;
  end if;
  return query
  select p.user_id, p.username,
    coalesce((
      select case
        when f.status = 'accepted' then 'friend'
        when f.requester = me then 'sent'
        else 'received' end
      from public.friend_links f
      where (f.requester = me and f.addressee = p.user_id) or (f.requester = p.user_id and f.addressee = me)
    ), 'none')
  from public.profiles p
  where p.user_id <> me
    and (p.username = q or (length(q) >= 3 and p.username like q || '%'))
    and not public.st_blocked(me, p.user_id)
  order by (p.username = q) desc, length(p.username), p.username
  limit 10;
end;
$$;

-- Returns 'sent', or 'friends' when they had already asked you.
create or replace function public.send_friend_request(p_user uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
  link public.friend_links;
begin
  if p_user is null or p_user = me or public.st_blocked(me, p_user)
     or not exists (select 1 from public.profiles where user_id = p_user) then
    raise exception 'That request couldn''t be sent.' using errcode = '22023';
  end if;
  select * into link from public.friend_links
  where (requester = me and addressee = p_user) or (requester = p_user and addressee = me);
  if found then
    if link.status = 'accepted' then return 'friends'; end if;
    if link.requester = me then return 'sent'; end if;
    update public.friend_links set status = 'accepted', accepted_at = now()
    where requester = p_user and addressee = me;
    return 'friends';
  end if;
  if (select count(*) from public.friend_links where requester = me and status = 'pending') >= 50 then
    raise exception 'You have a lot of requests waiting. Try again once some are answered.' using errcode = '22023';
  end if;
  insert into public.friend_links (requester, addressee) values (me, p_user);
  return 'sent';
end;
$$;

create or replace function public.answer_friend_request(p_user uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
begin
  if p_accept then
    update public.friend_links set status = 'accepted', accepted_at = now()
    where requester = p_user and addressee = me and status = 'pending';
  else
    delete from public.friend_links where requester = p_user and addressee = me and status = 'pending';
  end if;
end;
$$;

-- Unfriend, or take back a request you sent.
create or replace function public.remove_friend(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  delete from public.friend_links
  where (requester = me and addressee = p_user) or (requester = p_user and addressee = me);
end;
$$;

-- Blocking also ends the friendship and any requests, and takes back study invites between you.
create or replace function public.block_user(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  if p_user is null or p_user = me then return; end if;
  insert into public.user_blocks (blocker, blocked) values (me, p_user) on conflict do nothing;
  delete from public.friend_links
  where (requester = me and addressee = p_user) or (requester = p_user and addressee = me);
  delete from public.study_group_members
  where status = 'invited'
    and ((user_id = me and invited_by = p_user) or (user_id = p_user and invited_by = me));
end;
$$;

create or replace function public.unblock_user(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  delete from public.user_blocks where blocker = me and blocked = p_user;
end;
$$;

-- p_context: 'profile', or 'answer' / 'prayer' with p_content the reported words.
create or replace function public.report_user(p_user uuid, p_reason text, p_context text, p_content text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  if p_user is null or p_user = me then return; end if;
  if (select count(*) from public.user_reports where reporter = me and created_at > now() - interval '1 day') >= 20 then
    raise exception 'You''ve sent a lot of reports today. Email hello@omeora.com if something is urgent.'
      using errcode = '22023';
  end if;
  insert into public.user_reports (reporter, reported, reported_username, reason, context, content, note)
  values (me, p_user, (select username from public.profiles where user_id = p_user),
          p_reason, coalesce(p_context, 'profile'), left(p_content, 2000), nullif(left(btrim(coalesce(p_note, '')), 1000), ''));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 2. Study groups: do a guided study together
-- ---------------------------------------------------------------------------------------------

-- Your group for this study, made if you don't have one yet. Returns its id and link code.
create or replace function public.start_study_group(p_plan text, p_total smallint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
  g public.study_groups;
begin
  select gr.* into g from public.study_groups gr
  join public.study_group_members m on m.group_id = gr.id
  where gr.plan_id = p_plan and m.user_id = me and m.status = 'joined'
  order by m.joined_at desc limit 1;
  if not found then
    if (select count(*) from public.study_groups where created_by = me and created_at > now() - interval '1 day') >= 20 then
      raise exception 'Try again tomorrow.' using errcode = '22023';
    end if;
    insert into public.study_groups (plan_id, created_by, invite_code)
    values (p_plan, me, upper(left(md5(gen_random_uuid()::text), 10)))
    returning * into g;
    insert into public.study_group_members (group_id, user_id, status, joined_at, total_days)
    values (g.id, me, 'joined', now(), p_total);
  end if;
  return jsonb_build_object('id', g.id, 'plan_id', g.plan_id, 'invite_code', g.invite_code);
end;
$$;

-- Invite friends (only friends) into a group you're in. Groups hold up to 12 people.
create or replace function public.invite_to_group(p_group uuid, p_users uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
  u uuid;
  added integer := 0;
begin
  if not public.st_joined(p_group, me) then
    raise exception 'You''re not in this study group.' using errcode = '42501';
  end if;
  foreach u in array coalesce(p_users, '{}') loop
    continue when not public.st_friends(me, u) or public.st_blocked(me, u);
    exit when (select count(*) from public.study_group_members where group_id = p_group) >= 12;
    insert into public.study_group_members (group_id, user_id, status, invited_by)
    values (p_group, u, 'invited', me) on conflict do nothing;
    if found then added := added + 1; end if;
  end loop;
  return added;
end;
$$;

create or replace function public.answer_group_invite(p_group uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
begin
  if p_accept then
    update public.study_group_members set status = 'joined', joined_at = now()
    where group_id = p_group and user_id = me and status = 'invited';
  else
    delete from public.study_group_members where group_id = p_group and user_id = me and status = 'invited';
  end if;
end;
$$;

-- Join from a text link. Anyone with the link can join while there's room, unless they've
-- blocked, or been blocked by, someone in the group.
create or replace function public.join_group_by_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
  g public.study_groups;
begin
  select * into g from public.study_groups where invite_code = upper(btrim(coalesce(p_code, '')));
  if not found then
    raise exception 'That link doesn''t work anymore.' using errcode = '22023';
  end if;
  if exists (select 1 from public.study_group_members m
             where m.group_id = g.id and m.status = 'joined' and public.st_blocked(me, m.user_id)) then
    raise exception 'That link doesn''t work anymore.' using errcode = '22023';
  end if;
  if not public.st_joined(g.id, me) then
    if (select count(*) from public.study_group_members where group_id = g.id and status = 'joined') >= 12 then
      raise exception 'This study group is full.' using errcode = '22023';
    end if;
    insert into public.study_group_members (group_id, user_id, status, joined_at)
    values (g.id, me, 'joined', now())
    on conflict (group_id, user_id) do update set status = 'joined', joined_at = now();
  end if;
  return jsonb_build_object('id', g.id, 'plan_id', g.plan_id);
end;
$$;

-- Leaving takes your shared answers and prayers out of the group too.
create or replace function public.leave_group(p_group uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  delete from public.group_answers where group_id = p_group and user_id = me;
  delete from public.group_prayers where group_id = p_group and user_id = me;
  delete from public.study_group_members where group_id = p_group and user_id = me;
  delete from public.study_groups g
  where g.id = p_group and not exists (select 1 from public.study_group_members m where m.group_id = g.id);
end;
$$;

-- The groups you're in, by study, with who's in each (for the study pages).
create or replace function public.my_groups()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', g.id, 'plan_id', g.plan_id, 'invite_code', g.invite_code))
    from public.study_groups g
    join public.study_group_members m on m.group_id = g.id
    where m.user_id = me and m.status = 'joined'), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 3. Inside a group: progress, shared answers, nudges, prayers
-- ---------------------------------------------------------------------------------------------

create or replace function public.group_detail(p_group uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
  g public.study_groups;
begin
  if not public.st_joined(p_group, me) then
    raise exception 'You''re not in this study group.' using errcode = '42501';
  end if;
  select * into g from public.study_groups where id = p_group;
  return jsonb_build_object(
    'id', g.id, 'plan_id', g.plan_id, 'invite_code', g.invite_code,
    'members', coalesce((
      select jsonb_agg(public.st_person(m.user_id) || jsonb_build_object(
               'status', m.status, 'done_days', to_jsonb(m.done_days), 'total_days', m.total_days,
               'progress_at', m.progress_at, 'is_me', m.user_id = me, 'is_friend', public.st_friends(me, m.user_id))
             order by m.user_id <> me, m.joined_at nulls last)
      from public.study_group_members m
      where m.group_id = p_group and (m.user_id = me or not public.st_blocked(me, m.user_id))), '[]'::jsonb),
    'answers', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', a.user_id, 'day', a.day, 'question', a.question,
               'text', a.text, 'updated_at', a.updated_at) order by a.updated_at)
      from public.group_answers a
      where a.group_id = p_group and (a.user_id = me or not public.st_blocked(me, a.user_id))), '[]'::jsonb),
    'prayers', coalesce((
      select jsonb_agg(jsonb_build_object('id', pr.id, 'user_id', pr.user_id, 'text', pr.text,
               'created_at', pr.created_at, 'answered_at', pr.answered_at,
               'prayed', (select count(*) from public.group_prayer_marks k where k.prayer_id = pr.id),
               'i_prayed', exists (select 1 from public.group_prayer_marks k where k.prayer_id = pr.id and k.user_id = me))
             order by pr.answered_at is not null, pr.created_at desc)
      from public.group_prayers pr
      where pr.group_id = p_group and (pr.user_id = me or not public.st_blocked(me, pr.user_id))), '[]'::jsonb),
    'nudges_sent_today', coalesce((
      select jsonb_agg(distinct n.to_user)
      from public.group_nudges n
      where n.group_id = p_group and n.from_user = me and n.created_at > now() - interval '20 hours'), '[]'::jsonb)
  );
end;
$$;

create or replace function public.set_group_progress(p_group uuid, p_days smallint[], p_total smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  update public.study_group_members
  set done_days = (select coalesce(array_agg(distinct d order by d), '{}') from unnest(p_days) d
                   where d between 1 and least(greatest(p_total, 1), 400)),
      total_days = least(greatest(p_total, 1), 400), progress_at = now()
  where group_id = p_group and user_id = me and status = 'joined';
end;
$$;

-- Share (or, with empty text, stop sharing) one of your answers with the group.
create or replace function public.share_group_answer(p_group uuid, p_day smallint, p_question smallint, p_text text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
  t text := btrim(coalesce(p_text, ''));
begin
  if not public.st_joined(p_group, me) then
    raise exception 'You''re not in this study group.' using errcode = '42501';
  end if;
  if t = '' then
    delete from public.group_answers where group_id = p_group and user_id = me and day = p_day and question = p_question;
    return;
  end if;
  if not public.st_text_is_clean(t) then
    raise exception 'Some words in this answer can''t be shared. It''s still saved in your notes.' using errcode = '22023';
  end if;
  insert into public.group_answers (group_id, user_id, day, question, text)
  values (p_group, me, p_day, p_question, left(t, 2000))
  on conflict (group_id, user_id, day, question) do update set text = excluded.text, updated_at = now();
end;
$$;

-- Returns false when you already nudged them today.
create or replace function public.send_nudge(p_group uuid, p_to uuid, p_kind text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
begin
  if p_to = me or not public.st_joined(p_group, me) or not public.st_joined(p_group, p_to)
     or public.st_blocked(me, p_to) then
    raise exception 'That nudge couldn''t be sent.' using errcode = '22023';
  end if;
  if exists (select 1 from public.group_nudges
             where group_id = p_group and from_user = me and to_user = p_to and created_at > now() - interval '20 hours') then
    return false;
  end if;
  insert into public.group_nudges (group_id, from_user, to_user, kind) values (p_group, me, p_to, p_kind);
  return true;
end;
$$;

create or replace function public.mark_nudges_seen(p_ids bigint[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  update public.group_nudges set seen_at = now() where to_user = me and id = any (p_ids) and seen_at is null;
end;
$$;

create or replace function public.add_group_prayer(p_group uuid, p_text text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
  t text := btrim(coalesce(p_text, ''));
  new_id uuid;
begin
  if not public.st_joined(p_group, me) then
    raise exception 'You''re not in this study group.' using errcode = '42501';
  end if;
  if t = '' or char_length(t) > 500 then
    raise exception 'Write up to 500 characters.' using errcode = '22023';
  end if;
  if not public.st_text_is_clean(t) then
    raise exception 'Some words in this prayer request can''t be shared.' using errcode = '22023';
  end if;
  if (select count(*) from public.group_prayers where user_id = me and created_at > now() - interval '1 day') >= 10 then
    raise exception 'You''ve shared a lot of prayer requests today. Try again tomorrow.' using errcode = '22023';
  end if;
  insert into public.group_prayers (group_id, user_id, text) values (p_group, me, t) returning id into new_id;
  return new_id;
end;
$$;

-- Your own prayer request: mark it answered (or not), or delete it (p_action 'answered',
-- 'unanswered', 'delete').
create or replace function public.update_group_prayer(p_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  if p_action = 'delete' then
    delete from public.group_prayers where id = p_id and user_id = me;
  else
    update public.group_prayers set answered_at = case when p_action = 'answered' then now() end
    where id = p_id and user_id = me;
  end if;
end;
$$;

-- "I prayed" (or take it back) on someone's prayer request in your group.
create or replace function public.pray_for(p_id uuid, p_prayed boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
  g uuid := (select group_id from public.group_prayers where id = p_id);
begin
  if g is null or not public.st_joined(g, me) then return; end if;
  if p_prayed then
    insert into public.group_prayer_marks (prayer_id, user_id) values (p_id, me) on conflict do nothing;
  else
    delete from public.group_prayer_marks where prayer_id = p_id and user_id = me;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 4. Friends' activity
-- ---------------------------------------------------------------------------------------------

-- Turning sharing off also deletes everything you'd shared.
create or replace function public.set_share_activity(p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
begin
  update public.profiles set share_activity = coalesce(p_on, false), updated_at = now() where user_id = me;
  if not coalesce(p_on, false) then
    delete from public.friend_activity where user_id = me;
    -- profile-view.sql adds journey counts; they go too.
    update public.profiles set journey = null where user_id = me;
  end if;
end;
$$;

-- Records one item, only when sharing is on (otherwise does nothing).
create or replace function public.post_activity(p_kind text, p_ref text, p_color text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  if not exists (select 1 from public.profiles where user_id = me and share_activity) then
    return;
  end if;
  if (select count(*) from public.friend_activity where user_id = me and created_at > now() - interval '1 day') >= 200 then
    return;
  end if;
  insert into public.friend_activity (user_id, kind, ref, color)
  values (me, p_kind, p_ref, p_color)
  on conflict (user_id, kind, ref) do update set color = excluded.color, created_at = now();
end;
$$;

create or replace function public.delete_activity(p_kind text, p_ref text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  delete from public.friend_activity where user_id = me and kind = p_kind and ref = p_ref;
end;
$$;

-- Friends' recent activity (last 30 days), newest first, 40 at a time.
drop function if exists public.friend_feed(timestamptz);
create or replace function public.friend_feed(p_before timestamptz default null)
returns table (id bigint, user_id uuid, username text, display_name text, avatar text, kind text, ref text,
               color text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  return query
  select a.id, a.user_id, p.username, p.display_name, p.avatar_path, a.kind, a.ref, a.color, a.created_at
  from public.friend_activity a
  join public.profiles p on p.user_id = a.user_id and p.share_activity
  where public.st_friends(me, a.user_id) and not public.st_blocked(me, a.user_id)
    and a.created_at > now() - interval '30 days'
    and (p_before is null or a.created_at < p_before)
  order by a.created_at desc
  limit 40;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Who may call what: the helpers are internal; the rest is for signed-in people.
-- ---------------------------------------------------------------------------------------------

revoke execute on function public.st_name_is_clean(text) from public, anon, authenticated;
revoke execute on function public.st_text_is_clean(text) from public, anon, authenticated;
revoke execute on function public.st_me() from public, anon, authenticated;
revoke execute on function public.st_me_named() from public, anon, authenticated;
revoke execute on function public.st_blocked(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.st_friends(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.st_joined(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.st_person(uuid) from public, anon, authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'is_my_friend(uuid)', 'my_social()', 'set_username(text, text)', 'usernames_taken(text[])', 'find_people(text)',
    'send_friend_request(uuid)', 'answer_friend_request(uuid, boolean)', 'remove_friend(uuid)',
    'block_user(uuid)', 'unblock_user(uuid)', 'report_user(uuid, text, text, text, text)',
    'start_study_group(text, smallint)', 'invite_to_group(uuid, uuid[])', 'answer_group_invite(uuid, boolean)',
    'join_group_by_code(text)', 'leave_group(uuid)', 'my_groups()', 'group_detail(uuid)',
    'set_group_progress(uuid, smallint[], smallint)', 'share_group_answer(uuid, smallint, smallint, text)',
    'send_nudge(uuid, uuid, text)', 'mark_nudges_seen(bigint[])', 'add_group_prayer(uuid, text)',
    'update_group_prayer(uuid, text)', 'pray_for(uuid, boolean)', 'set_share_activity(boolean)',
    'post_activity(text, text, text)', 'delete_activity(text, text)', 'friend_feed(timestamptz)']
  loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Push reminders (also in supabase/push-reminders.sql)
-- ---------------------------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------------------------
-- Profiles people can visit (same as supabase/profile-view.sql).
-- ---------------------------------------------------------------------------------------------
alter table public.profiles add column if not exists journey jsonb;

-- Your journey counts, kept only while you share your activity.
create or replace function public.set_journey(p_verses integer, p_studies integer, p_streak integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  update public.profiles
  set journey = case when share_activity then jsonb_build_object(
        'verses', least(greatest(coalesce(p_verses, 0), 0), 100000),
        'studies', least(greatest(coalesce(p_studies, 0), 0), 100000),
        'readStreak', least(greatest(coalesce(p_streak, 0), 0), 100000),
        'at', now())
      else null end
  where user_id = me;
end;
$$;

-- Turning sharing off also clears your journey counts.
create or replace function public.set_share_activity(p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
begin
  update public.profiles set share_activity = coalesce(p_on, false), updated_at = now() where user_id = me;
  if not coalesce(p_on, false) then
    delete from public.friend_activity where user_id = me;
    update public.profiles set journey = null where user_id = me;
  end if;
end;
$$;

-- One person's profile, as you're allowed to see it. Null when they don't exist or either of you
-- blocked the other.
create or replace function public.person_profile(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
  p public.profiles%rowtype;
  rel text;
  result jsonb;
begin
  select * into p from public.profiles where user_id = p_user;
  if not found or (p_user <> me and public.st_blocked(me, p_user)) then
    return null;
  end if;
  if p_user = me then
    rel := 'self';
  else
    select case when f.status = 'accepted' then 'friend' when f.requester = me then 'sent' else 'received' end
    into rel
    from public.friend_links f
    where (f.requester = me and f.addressee = p_user) or (f.requester = p_user and f.addressee = me);
    rel := coalesce(rel, 'none');
  end if;

  result := jsonb_build_object('user_id', p.user_id, 'username', p.username, 'display_name', p.display_name,
                               'avatar', p.avatar_path, 'relation', rel);
  if rel in ('friend', 'self') then
    result := result || jsonb_build_object('sharing', p.share_activity);
    if p.share_activity then
      result := result || jsonb_build_object(
        'journey', p.journey,
        'activity', coalesce((
          select jsonb_agg(jsonb_build_object('kind', a.kind, 'ref', a.ref, 'color', a.color,
                                              'created_at', a.created_at) order by a.created_at desc)
          from (select * from public.friend_activity
                where user_id = p_user and created_at > now() - interval '30 days'
                order by created_at desc limit 8) a), '[]'::jsonb));
    end if;
  end if;
  return result;
end;
$$;

revoke execute on function public.set_journey(integer, integer, integer) from public, anon;
grant execute on function public.set_journey(integer, integer, integer) to authenticated;
revoke execute on function public.person_profile(uuid) from public, anon;
grant execute on function public.person_profile(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- avatars.sql
-- ---------------------------------------------------------------------------------------------

-- Profile photos. Run after study-together.sql and profile-view.sql.
--
-- Each photo is a small square JPEG the app makes (384 px, under 512 KB) at
-- avatars/<user id>/<time>.jpg. The bucket is public so a photo loads wherever the name shows;
-- only its owner can list, add or remove files in their own folder (removing needs listing). profiles.avatar_path says which
-- file is current, and st_person, my_social, person_profile and friend_feed return it as "avatar".

alter table public.profiles add column if not exists avatar_path text
  check (avatar_path is null or avatar_path ~ '^[0-9a-f-]{36}/[0-9]{10,16}\.jpg$');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/jpeg'])
on conflict (id) do update
  set public = true, file_size_limit = 524288, allowed_mime_types = array['image/jpeg'];

drop policy if exists "avatars: see your own folder" on storage.objects;
create policy "avatars: see your own folder" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "avatars: add to your own folder" on storage.objects;
create policy "avatars: add to your own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "avatars: remove from your own folder" on storage.objects;
create policy "avatars: remove from your own folder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Sets (or, with null, removes) your photo. The path has to be in your own folder.
create or replace function public.set_avatar(p_path text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  if p_path is not null and split_part(p_path, '/', 1) <> me::text then
    raise exception 'not your photo';
  end if;
  update public.profiles set avatar_path = p_path, updated_at = now() where user_id = me;
  return p_path;
end;
$$;

revoke execute on function public.set_avatar(text) from public, anon;
grant execute on function public.set_avatar(text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Nudge push reminders (also in supabase/migrations/20261207180000_nudge_reminders.sql)
-- ---------------------------------------------------------------------------------------------

alter table public.reminder_prefs add column if not exists nudges boolean not null default true;
alter table public.reminder_prefs add column if not exists nudge_show_text boolean not null default true;

create table if not exists public.nudge_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id text not null check (char_length(item_id) between 1 and 80),
  send_at timestamptz not null,
  title text not null check (char_length(title) between 1 and 120),
  line text not null check (char_length(line) <= 120),
  sent_at timestamptz,
  cancelled_at timestamptz,
  attempts smallint not null default 0,
  last_error text check (last_error is null or char_length(last_error) <= 200),
  created_at timestamptz not null default now(),
  unique (user_id, item_id)
);

alter table public.nudge_reminders add column if not exists attempts smallint not null default 0;
alter table public.nudge_reminders add column if not exists last_error text;

update public.nudge_reminders
   set last_error = left(last_error, 200)
 where last_error is not null
   and char_length(last_error) > 200;

alter table public.nudge_reminders drop constraint if exists nudge_reminders_last_error_len;
alter table public.nudge_reminders
  add constraint nudge_reminders_last_error_len
  check (last_error is null or char_length(last_error) <= 200);

alter table public.nudge_reminders enable row level security;

drop policy if exists "own nudge reminders read" on public.nudge_reminders;
create policy "own nudge reminders read" on public.nudge_reminders
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on table public.nudge_reminders from public, anon, authenticated;
grant select on table public.nudge_reminders to authenticated;

create index if not exists nudge_reminders_due
  on public.nudge_reminders (send_at)
  where sent_at is null and cancelled_at is null;

create or replace function public.schedule_nudge_reminder(
  p_item_id text,
  p_send_at timestamptz,
  p_title text,
  p_line text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  clean_title text;
  clean_line text;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if p_item_id is null or char_length(btrim(p_item_id)) < 1 or char_length(p_item_id) > 80 then
    raise exception 'bad item' using errcode = '22023';
  end if;
  if p_send_at is null then
    raise exception 'bad time' using errcode = '22023';
  end if;
  clean_title := left(btrim(coalesce(p_title, '')), 120);
  if clean_title = '' then
    clean_title := 'A nudge you saved';
  end if;
  clean_line := left(btrim(coalesce(p_line, '')), 120);
  insert into public.nudge_reminders (user_id, item_id, send_at, title, line, sent_at, cancelled_at, created_at)
  values (uid, btrim(p_item_id), p_send_at, clean_title, clean_line, null, null, now())
  on conflict (user_id, item_id) do update
    set send_at = excluded.send_at,
        title = excluded.title,
        line = excluded.line,
        sent_at = null,
        cancelled_at = null,
        created_at = now(),
        attempts = 0,
        last_error = null;
end;
$$;

create or replace function public.cancel_nudge_reminder(p_item_id text)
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
  update public.nudge_reminders
     set cancelled_at = now(),
         line = ''
   where user_id = uid
     and item_id = p_item_id
     and sent_at is null
     and cancelled_at is null;
end;
$$;

revoke all on function public.schedule_nudge_reminder(text, timestamptz, text, text) from public, anon;
revoke all on function public.cancel_nudge_reminder(text) from public, anon;
grant execute on function public.schedule_nudge_reminder(text, timestamptz, text, text) to authenticated;
grant execute on function public.cancel_nudge_reminder(text) to authenticated;

create or replace function public.clear_pending_nudge_lines()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.nudge_show_text = false and old.nudge_show_text is distinct from false then
    update public.nudge_reminders
       set line = ''
     where user_id = new.user_id
       and sent_at is null
       and cancelled_at is null;
  end if;
  return new;
end;
$$;

revoke all on function public.clear_pending_nudge_lines() from public, anon, authenticated;

drop trigger if exists reminder_prefs_clear_nudge_lines on public.reminder_prefs;
create trigger reminder_prefs_clear_nudge_lines
  after update of nudge_show_text on public.reminder_prefs
  for each row execute function public.clear_pending_nudge_lines();

update public.nudge_reminders
   set line = ''
 where sent_at is not null
    or cancelled_at is not null;
