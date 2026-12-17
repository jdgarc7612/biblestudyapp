-- Circles: 2 to 5 friends who check in honestly once a week and pray for each other by name.
--
-- Age rules, kept here so no client can skip them:
-- - Everyone in a circle has their birthday saved (profiles.birth_date, never shown).
-- - A friends circle is one age group: all 18 or older, or all under 18.
-- - A youth or mentor circle may mix ages, but only a leader or mentor that a verified church's
--   staff marked can start one (churches migration).
-- - Anyone under 18 joins any circle only after a parent or guardian says OK by email.
--
-- Check-ins are shared openly with the circle (no "share yours first"). Everything goes through
-- the functions below, for the signed-in person only, except the two parent-consent calls, which
-- need only the private link a parent was emailed.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_net;

create table if not exists public.circles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  kind text not null check (kind in ('peer', 'led')),
  age_group text not null check (age_group in ('adult', 'youth', 'mixed')),
  church_id uuid references public.churches (id) on delete set null,
  -- 0 = Sunday. The check-in opens that day and stays open for the week.
  checkin_day smallint not null default 0 check (checkin_day between 0 and 6),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.circle_members (
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('leader', 'member')),
  status text not null default 'invited' check (status in ('invited', 'needs_parent', 'joined')),
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  joined_at timestamptz,
  primary key (circle_id, user_id)
);
create index if not exists circle_members_user on public.circle_members (user_id, status);

create table if not exists public.circle_checkins (
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  week date not null,
  mood text check (mood is null or mood in ('close', 'steady', 'dry', 'struggling')),
  seen_god text check (seen_god is null or char_length(seen_god) <= 1500),
  struggle text check (struggle is null or char_length(struggle) <= 1500),
  pray_for text check (pray_for is null or char_length(pray_for) <= 500),
  nudge text check (nudge is null or char_length(nudge) <= 300),
  updated_at timestamptz not null default now(),
  primary key (circle_id, user_id, week)
);

-- "Praying" and "Thanks for sharing" on someone's check-in. Set phrases, no free text.
create table if not exists public.circle_checkin_marks (
  circle_id uuid not null references public.circles (id) on delete cascade,
  week date not null,
  author uuid not null references auth.users (id) on delete cascade,
  from_user uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('praying', 'thanks')),
  created_at timestamptz not null default now(),
  primary key (circle_id, week, author, from_user, kind)
);

create table if not exists public.circle_prayers (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 500),
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create index if not exists circle_prayers_circle on public.circle_prayers (circle_id, created_at desc);

create table if not exists public.circle_prayer_marks (
  prayer_id uuid not null references public.circle_prayers (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (prayer_id, user_id)
);

-- A parent's OK for someone under 18. The link's token is kept only until it's emailed.
create table if not exists public.parent_consents (
  id bigint generated always as identity primary key,
  circle_id uuid not null references public.circles (id) on delete cascade,
  child uuid not null references auth.users (id) on delete cascade,
  parent_email text not null check (char_length(parent_email) <= 120),
  token text,
  token_hash text not null unique,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  decided_at timestamptz,
  notified_at timestamptz
);
create index if not exists parent_consents_child on public.parent_consents (child, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['circles', 'circle_members', 'circle_checkins', 'circle_checkin_marks',
    'circle_prayers', 'circle_prayer_marks', 'parent_consents']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------------------------

-- Signed in, with a username and a birthday.
create or replace function public.c_me()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
begin
  if public.st_is_adult(me) is null then
    raise exception 'Add your birthday in Account first. It keeps circles safe for anyone under 18.' using errcode = '22023';
  end if;
  return me;
end;
$$;

-- The first day of this week's check-in for a circle that opens on day d (Central time).
create or replace function public.c_week(d smallint)
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Chicago')::date
         - ((extract(dow from (now() at time zone 'America/Chicago'))::int - d + 7) % 7);
$$;

create or replace function public.c_joined(c uuid, u uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.circle_members where circle_id = c and user_id = u and status = 'joined');
$$;

create or replace function public.c_size_limit(k text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case when k = 'led' then 13 else 5 end;
$$;

-- Whether this person may be in this circle, by age. Null birthday means "not yet".
create or replace function public.c_age_fits(c public.circles, u uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.st_is_adult(u) is null then false
    when c.kind = 'led' then true
    when c.age_group = 'adult' then public.st_is_adult(u)
    else not public.st_is_adult(u) end;
$$;

do $$
declare f text;
begin
  foreach f in array array['c_me()', 'c_week(smallint)', 'c_joined(uuid, uuid)', 'c_size_limit(text)',
    'c_age_fits(public.circles, uuid)']
  loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Starting, inviting, joining
-- ---------------------------------------------------------------------------------------------

create or replace function public.start_circle(p_name text, p_kind text, p_day smallint)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.c_me();
  n text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  adult boolean := public.st_is_adult(me);
  church uuid;
  cid uuid;
begin
  if char_length(n) < 1 or char_length(n) > 40 or not public.st_text_is_clean(n) then
    raise exception 'Choose a different name.' using errcode = '22023';
  end if;
  if p_kind not in ('peer', 'led') then
    raise exception 'Pick a kind of circle.' using errcode = '22023';
  end if;
  if p_kind = 'led' then
    church := public.ch_leader_church(me);
    if church is null then
      raise exception 'Only leaders and mentors your church''s staff has marked can start this kind of circle.' using errcode = '42501';
    end if;
  end if;
  if (select count(*) from public.circles where created_by = me and created_at > now() - interval '1 day') >= 3 then
    raise exception 'You''ve started a few circles today. Try again tomorrow.' using errcode = '22023';
  end if;
  insert into public.circles (name, kind, age_group, church_id, checkin_day, created_by)
  values (n, p_kind, case when p_kind = 'led' then 'mixed' when adult then 'adult' else 'youth' end,
          church, coalesce(p_day, 0), me)
  returning id into cid;
  insert into public.circle_members (circle_id, user_id, role, status, invited_by, joined_at)
  values (cid, me, case when p_kind = 'led' then 'leader' else 'member' end,
          case when adult then 'joined' else 'needs_parent' end, me,
          case when adult then now() end);
  return cid;
end;
$$;

-- Friends can be invited; in a youth or mentor circle, also anyone whose church is the leader's.
-- Returns how many were invited. People who don't fit the circle's age group are skipped.
create or replace function public.invite_to_circle(p_circle uuid, p_users uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.c_me();
  c public.circles%rowtype;
  u uuid;
  added integer := 0;
begin
  select * into c from public.circles where id = p_circle;
  if c.id is null or not public.c_joined(c.id, me)
     or (c.kind = 'led' and not exists (select 1 from public.circle_members
           where circle_id = c.id and user_id = me and role = 'leader')) then
    raise exception 'You can''t invite people to this circle.' using errcode = '42501';
  end if;
  foreach u in array coalesce(p_users, '{}') loop
    continue when u = me or public.st_blocked(me, u);
    continue when not (public.st_friends(me, u) or (c.kind = 'led' and exists (
      select 1 from public.church_members m where m.user_id = u and m.church_id = c.church_id)));
    continue when public.st_is_adult(u) is not null and not public.c_age_fits(c, u);
    exit when (select count(*) from public.circle_members where circle_id = c.id) >= public.c_size_limit(c.kind);
    insert into public.circle_members (circle_id, user_id, invited_by) values (c.id, u, me)
    on conflict do nothing;
    if found then added := added + 1; end if;
  end loop;
  return added;
end;
$$;

-- Yes: 'joined', or 'needs_parent' for anyone under 18, or 'other_age' when a friends circle is
-- for the other age group. No: 'declined'. Either way a closed invite goes away.
create or replace function public.answer_circle_invite(p_circle uuid, p_accept boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
  c public.circles%rowtype;
begin
  select * into c from public.circles where id = p_circle;
  if c.id is null or not exists (select 1 from public.circle_members
                                 where circle_id = p_circle and user_id = me and status = 'invited') then
    raise exception 'That invite isn''t open anymore.' using errcode = '22023';
  end if;
  if not coalesce(p_accept, false) then
    delete from public.circle_members where circle_id = p_circle and user_id = me;
    return 'declined';
  end if;
  me := public.c_me();
  if not public.c_age_fits(c, me) then
    -- Friends circles stay in one age group. The app explains; the invite goes away.
    delete from public.circle_members where circle_id = p_circle and user_id = me;
    return 'other_age';
  end if;
  if public.st_is_adult(me) then
    update public.circle_members set status = 'joined', joined_at = now() where circle_id = p_circle and user_id = me;
    return 'joined';
  end if;
  update public.circle_members set status = 'needs_parent' where circle_id = p_circle and user_id = me;
  return 'needs_parent';
end;
$$;

-- Emails a parent or guardian a private link to say OK.
create or replace function public.request_parent_ok(p_circle uuid, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.c_me();
  addr text := lower(btrim(coalesce(p_email, '')));
  tok text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not exists (select 1 from public.circle_members where circle_id = p_circle and user_id = me and status = 'needs_parent') then
    raise exception 'This circle doesn''t need a parent''s OK.' using errcode = '22023';
  end if;
  if addr !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(addr) > 120 then
    raise exception 'Check the email address.' using errcode = '22023';
  end if;
  if (select count(*) from public.parent_consents where child = me and created_at > now() - interval '1 day') >= 3 then
    raise exception 'We''ve sent a few emails today. Try again tomorrow.' using errcode = '22023';
  end if;
  update public.parent_consents set status = 'declined', decided_at = now()
  where child = me and circle_id = p_circle and status = 'pending';
  insert into public.parent_consents (circle_id, child, parent_email, token, token_hash)
  values (p_circle, me, addr, tok, encode(extensions.digest(tok, 'sha256'), 'hex'));
end;
$$;

-- For the parent's page (no sign-in): what they're saying OK to.
create or replace function public.parent_consent_info(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pc public.parent_consents%rowtype;
  c public.circles%rowtype;
begin
  select * into pc from public.parent_consents
  where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
  if pc.id is null then return null; end if;
  select * into c from public.circles where id = pc.circle_id;
  return jsonb_build_object(
    'status', case when pc.status = 'pending' and pc.expires_at < now() then 'expired' else pc.status end,
    'child', (select coalesce(display_name, username) from public.profiles where user_id = pc.child),
    'circle', c.name,
    'kind', c.kind,
    'church', (select name from public.churches where id = c.church_id),
    'leader', (select coalesce(p.display_name, p.username) from public.circle_members m
               join public.profiles p on p.user_id = m.user_id
               where m.circle_id = c.id and m.role = 'leader' limit 1),
    'people', (select jsonb_agg(coalesce(p.display_name, p.username) order by m.joined_at)
               from public.circle_members m join public.profiles p on p.user_id = m.user_id
               where m.circle_id = c.id and m.status = 'joined'),
    'checkin_day', c.checkin_day);
end;
$$;

create or replace function public.answer_parent_consent(p_token text, p_ok boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  pc public.parent_consents%rowtype;
begin
  select * into pc from public.parent_consents
  where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
  if pc.id is null or pc.status <> 'pending' or pc.expires_at < now() then
    return 'closed';
  end if;
  update public.parent_consents set status = case when p_ok then 'approved' else 'declined' end,
         decided_at = now(), token = null
  where id = pc.id;
  if p_ok then
    update public.circle_members set status = 'joined', joined_at = now()
    where circle_id = pc.circle_id and user_id = pc.child and status = 'needs_parent';
    return 'approved';
  end if;
  delete from public.circle_members where circle_id = pc.circle_id and user_id = pc.child and status = 'needs_parent';
  return 'declined';
end;
$$;

create or replace function public.notify_parent_consent()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform net.http_post(
    url := 'https://vhdgzetrzcypkanpqzrz.supabase.co/functions/v1/church-mail',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('kind', 'parent', 'id', new.id)
  );
  return new;
end;
$$;
revoke all on function public.notify_parent_consent() from public, anon, authenticated;
drop trigger if exists parent_consent_mail on public.parent_consents;
create trigger parent_consent_mail after insert on public.parent_consents
  for each row execute function public.notify_parent_consent();

-- Leaving ends a youth or mentor circle when the leader leaves, and any circle that's left empty.
create or replace function public.leave_circle(p_circle uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  if exists (select 1 from public.circle_members m join public.circles c on c.id = m.circle_id
             where m.circle_id = p_circle and m.user_id = me and m.role = 'leader' and c.kind = 'led') then
    delete from public.circles where id = p_circle;
    return;
  end if;
  delete from public.circle_members where circle_id = p_circle and user_id = me;
  -- What you shared leaves with you.
  delete from public.circle_checkins where circle_id = p_circle and user_id = me;
  delete from public.circle_prayers where circle_id = p_circle and user_id = me;
  delete from public.circles c where c.id = p_circle
    and not exists (select 1 from public.circle_members m where m.circle_id = c.id and m.status = 'joined');
end;
$$;

create or replace function public.set_circle_day(p_circle uuid, p_day smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.c_me();
begin
  if not public.c_joined(p_circle, me) or p_day not between 0 and 6 then
    raise exception 'You can''t change that.' using errcode = '42501';
  end if;
  update public.circles set checkin_day = p_day where id = p_circle;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Reading
-- ---------------------------------------------------------------------------------------------

-- Your circles and invites, with where this week's check-in stands.
create or replace function public.my_circles()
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
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'kind', c.kind, 'checkin_day', c.checkin_day,
      'church', (select name from public.churches where id = c.church_id),
      'status', m.status, 'role', m.role,
      'invited_by', case when m.status = 'invited' then public.st_person(m.invited_by) end,
      'week', public.c_week(c.checkin_day),
      'members', (select jsonb_agg(public.st_person(x.user_id) || jsonb_build_object(
                    'status', x.status, 'role', x.role, 'is_me', x.user_id = me,
                    'checked_in', exists (select 1 from public.circle_checkins k
                      where k.circle_id = c.id and k.user_id = x.user_id and k.week = public.c_week(c.checkin_day)))
                  order by x.user_id <> me, x.joined_at nulls last)
                  from public.circle_members x
                  where x.circle_id = c.id and (x.user_id = me or not public.st_blocked(me, x.user_id))),
      'parent_pending', (select pc.created_at from public.parent_consents pc
                         where pc.circle_id = c.id and pc.child = me and pc.status = 'pending' and pc.expires_at > now()
                         order by pc.created_at desc limit 1))
      order by m.status = 'joined' desc, c.created_at)
    from public.circle_members m join public.circles c on c.id = m.circle_id
    where m.user_id = me
      and (m.status <> 'invited' or m.invited_by is null or not public.st_blocked(me, m.invited_by))), '[]'::jsonb);
end;
$$;

create or replace function public.circle_detail(p_circle uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
  c public.circles%rowtype;
  wk date;
begin
  select * into c from public.circles where id = p_circle;
  if c.id is null or not public.c_joined(c.id, me) then return null; end if;
  wk := public.c_week(c.checkin_day);
  return jsonb_build_object(
    'id', c.id, 'name', c.name, 'kind', c.kind, 'age_group', c.age_group, 'checkin_day', c.checkin_day,
    'church', (select name from public.churches where id = c.church_id), 'week', wk,
    'members', (select jsonb_agg(public.st_person(x.user_id) || jsonb_build_object(
                  'status', x.status, 'role', x.role, 'is_me', x.user_id = me,
                  'is_friend', public.st_friends(me, x.user_id))
                order by x.user_id <> me, x.joined_at nulls last)
                from public.circle_members x
                where x.circle_id = c.id and (x.user_id = me or not public.st_blocked(me, x.user_id))),
    'checkins', coalesce((
      select jsonb_agg(jsonb_build_object(
               'user_id', k.user_id, 'mood', k.mood, 'seen_god', k.seen_god, 'struggle', k.struggle,
               'pray_for', k.pray_for, 'nudge', k.nudge, 'updated_at', k.updated_at,
               'marks', coalesce((select jsonb_object_agg(kind, n) from (
                   select mk.kind, count(*) as n from public.circle_checkin_marks mk
                   where mk.circle_id = c.id and mk.week = wk and mk.author = k.user_id group by mk.kind) z), '{}'::jsonb),
               'my_marks', coalesce((select jsonb_agg(mk.kind) from public.circle_checkin_marks mk
                   where mk.circle_id = c.id and mk.week = wk and mk.author = k.user_id and mk.from_user = me), '[]'::jsonb))
             order by k.user_id <> me, k.updated_at)
      from public.circle_checkins k
      where k.circle_id = c.id and k.week = wk and public.c_joined(c.id, k.user_id)
        and (k.user_id = me or not public.st_blocked(me, k.user_id))), '[]'::jsonb),
    'prayers', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'user_id', p.user_id, 'text', p.text,
               'created_at', p.created_at, 'answered_at', p.answered_at,
               'prayed', (select count(*) from public.circle_prayer_marks pm where pm.prayer_id = p.id),
               'i_prayed', exists (select 1 from public.circle_prayer_marks pm where pm.prayer_id = p.id and pm.user_id = me))
             order by p.answered_at is not null, p.created_at desc)
      from (select * from public.circle_prayers p
            where p.circle_id = c.id and (p.answered_at is null or p.answered_at > now() - interval '30 days')
              and (p.user_id = me or not public.st_blocked(me, p.user_id))
            order by p.created_at desc limit 30) p), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Check-ins and prayer
-- ---------------------------------------------------------------------------------------------

create or replace function public.save_checkin(p_circle uuid, p_mood text, p_seen text, p_struggle text,
  p_pray text, p_nudge text, p_add_prayer boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.c_me();
  c public.circles%rowtype;
  wk date;
  pray text := nullif(btrim(coalesce(p_pray, '')), '');
begin
  select * into c from public.circles where id = p_circle;
  if c.id is null or not public.c_joined(c.id, me) then
    raise exception 'You''re not in this circle.' using errcode = '42501';
  end if;
  wk := public.c_week(c.checkin_day);
  insert into public.circle_checkins (circle_id, user_id, week, mood, seen_god, struggle, pray_for, nudge)
  values (c.id, me, wk, p_mood, nullif(btrim(coalesce(p_seen, '')), ''), nullif(btrim(coalesce(p_struggle, '')), ''),
          pray, nullif(btrim(coalesce(p_nudge, '')), ''))
  on conflict (circle_id, user_id, week) do update set
    mood = excluded.mood, seen_god = excluded.seen_god, struggle = excluded.struggle,
    pray_for = excluded.pray_for, nudge = excluded.nudge, updated_at = now();
  if coalesce(p_add_prayer, false) and pray is not null and not exists (
      select 1 from public.circle_prayers where circle_id = c.id and user_id = me and text = left(pray, 500)) then
    insert into public.circle_prayers (circle_id, user_id, text) values (c.id, me, left(pray, 500));
  end if;
end;
$$;

create or replace function public.mark_checkin(p_circle uuid, p_author uuid, p_kind text, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
  wk date;
begin
  if not public.c_joined(p_circle, me) or not public.c_joined(p_circle, p_author) or p_author = me
     or p_kind not in ('praying', 'thanks') then
    raise exception 'You can''t do that.' using errcode = '42501';
  end if;
  select public.c_week(checkin_day) into wk from public.circles where id = p_circle;
  if p_on then
    insert into public.circle_checkin_marks (circle_id, week, author, from_user, kind)
    values (p_circle, wk, p_author, me, p_kind) on conflict do nothing;
  else
    delete from public.circle_checkin_marks
    where circle_id = p_circle and week = wk and author = p_author and from_user = me and kind = p_kind;
  end if;
end;
$$;

create or replace function public.add_circle_prayer(p_circle uuid, p_text text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
  t text := btrim(coalesce(p_text, ''));
  pid uuid;
begin
  if not public.c_joined(p_circle, me) then
    raise exception 'You''re not in this circle.' using errcode = '42501';
  end if;
  if char_length(t) < 1 or char_length(t) > 500 then
    raise exception 'Keep it under 500 characters.' using errcode = '22023';
  end if;
  insert into public.circle_prayers (circle_id, user_id, text) values (p_circle, me, t) returning id into pid;
  return pid;
end;
$$;

-- Your own request: 'answered', 'open' or 'delete'.
create or replace function public.update_circle_prayer(p_id uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  if p_action = 'delete' then
    delete from public.circle_prayers where id = p_id and user_id = me;
  elsif p_action in ('answered', 'open') then
    update public.circle_prayers set answered_at = case when p_action = 'answered' then now() end
    where id = p_id and user_id = me;
  else
    raise exception 'Unknown action.' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.pray_for_circle_prayer(p_id uuid, p_prayed boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  if not exists (select 1 from public.circle_prayers p where p.id = p_id and public.c_joined(p.circle_id, me)) then
    raise exception 'You''re not in this circle.' using errcode = '42501';
  end if;
  if p_prayed then
    insert into public.circle_prayer_marks (prayer_id, user_id) values (p_id, me) on conflict do nothing;
  else
    delete from public.circle_prayer_marks where prayer_id = p_id and user_id = me;
  end if;
end;
$$;

-- Reports can now be about a check-in too.
alter table public.user_reports drop constraint if exists user_reports_context_check;
alter table public.user_reports add constraint user_reports_context_check
  check (context in ('profile', 'answer', 'prayer', 'checkin'));

do $$
declare f text;
begin
  foreach f in array array['start_circle(text, text, smallint)', 'invite_to_circle(uuid, uuid[])',
    'answer_circle_invite(uuid, boolean)', 'request_parent_ok(uuid, text)', 'leave_circle(uuid)',
    'set_circle_day(uuid, smallint)', 'my_circles()', 'circle_detail(uuid)',
    'save_checkin(uuid, text, text, text, text, text, boolean)', 'mark_checkin(uuid, uuid, text, boolean)',
    'add_circle_prayer(uuid, text)', 'update_circle_prayer(uuid, text)', 'pray_for_circle_prayer(uuid, boolean)']
  loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['parent_consent_info(text)', 'answer_parent_consent(text, boolean)']
  loop
    execute format('revoke execute on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;
