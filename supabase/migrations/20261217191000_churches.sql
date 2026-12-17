-- Find my church: churches tied to a real place, one church per person, a member list people
-- opt into, staff who claim a page with a church email, and the youth leaders and mentors staff
-- mark (who may lead circles across ages, circles migration).
--
-- Like the rest of the social tables, the app can't touch these directly: every read and write
-- goes through the functions below, which act only for the signed-in person and hide anyone
-- either side has blocked. Members are hidden unless they turn on "Show me on this page".

create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_net;

create table if not exists public.churches (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  address text check (address is null or char_length(address) <= 160),
  lat double precision not null check (lat between -90 and 90),
  lon double precision not null check (lon between -180 and 180),
  website text check (website is null or website ~ '^https?://[^\s/]+\.[^\s/]+'),
  -- OpenStreetMap's id for the place ("node/123"), so a church picked from the map is never added twice.
  osm_id text unique check (osm_id is null or osm_id ~ '^(node|way|relation)/[0-9]{1,15}$'),
  logo_path text check (logo_path is null or logo_path ~ '^[0-9a-f-]{36}/[0-9]{10,16}\.jpg$'),
  verified_at timestamptz,
  merged_into uuid references public.churches (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists churches_name_trgm on public.churches using gin (lower(name) extensions.gin_trgm_ops);
create index if not exists churches_place on public.churches (lat, lon);

create table if not exists public.church_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  church_id uuid not null references public.churches (id) on delete cascade,
  visible boolean not null default false,
  joined_at timestamptz not null default now()
);
create index if not exists church_members_church on public.church_members (church_id, visible);

create table if not exists public.church_staff (
  church_id uuid not null references public.churches (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null,
  verified_at timestamptz not null default now(),
  primary key (church_id, user_id)
);

create table if not exists public.church_leaders (
  church_id uuid not null references public.churches (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('youth_leader', 'mentor')),
  label text check (label is null or char_length(label) between 1 and 40),
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (church_id, user_id)
);

-- A staff claim. 'sent': a code went to a church email; 'review': no church email, the organizer
-- checks by hand (set status to 'approved' in the Table Editor and the person becomes staff).
create table if not exists public.church_claims (
  id bigint generated always as identity primary key,
  church_id uuid not null references public.churches (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null check (char_length(email) <= 120),
  note text check (note is null or char_length(note) <= 500),
  status text not null default 'sent' check (status in ('sent', 'confirmed', 'review', 'approved', 'rejected')),
  -- The code is kept only until the email is sent; after that only its hash.
  code text,
  code_hash text,
  tries smallint not null default 0,
  expires_at timestamptz not null default now() + interval '30 minutes',
  notified_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists church_claims_user on public.church_claims (user_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['churches', 'church_members', 'church_staff', 'church_leaders', 'church_claims']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------------------------

-- Meters between two points.
create or replace function public.ch_distance(lat1 double precision, lon1 double precision,
                                              lat2 double precision, lon2 double precision)
returns double precision
language sql
immutable
set search_path = ''
as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lon2 - lon1) / 2), 2)));
$$;

-- "Grace Fellowship Church" and "grace felowship" compare as close.
create or replace function public.ch_norm(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(regexp_replace(lower(coalesce(p, '')),
    '\m(the|church|of|and|a|ministries|ministry|inc|fellowship)\M', ' ', 'g'), '[^a-z0-9]+', ' ', 'g'));
$$;

-- The website's host without www, e.g. "gracecommunity.org".
create or replace function public.ch_host(p_url text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(regexp_replace(lower(substring(coalesce(p_url, '') from '^https?://([^/:?#]+)')), '^www\.', ''), '');
$$;

create or replace function public.ch_is_staff(c uuid, u uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.church_staff where church_id = c and user_id = u);
$$;

-- A leader or mentor that a verified church's staff marked. Used by circles.
create or replace function public.ch_leader_church(u uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select l.church_id from public.church_leaders l
  join public.churches c on c.id = l.church_id
  where l.user_id = u and c.verified_at is not null and c.merged_into is null
  limit 1;
$$;

create or replace function public.ch_card(c public.churches, me uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'address', c.address, 'lat', c.lat, 'lon', c.lon,
    'website', c.website, 'logo', c.logo_path, 'verified', c.verified_at is not null,
    'members', (select count(*) from public.church_members m where m.church_id = c.id),
    'you_know', (select count(*) from public.church_members m
                 where m.church_id = c.id and m.visible and m.user_id <> me
                   and public.st_friends(me, m.user_id) and not public.st_blocked(me, m.user_id)));
$$;

do $$
declare f text;
begin
  foreach f in array array['ch_distance(double precision, double precision, double precision, double precision)',
    'ch_norm(text)', 'ch_host(text)', 'ch_is_staff(uuid, uuid)', 'ch_leader_church(uuid)',
    'ch_card(public.churches, uuid)']
  loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Finding and joining
-- ---------------------------------------------------------------------------------------------

-- Churches already in Omeora matching a name, nearest first when a place is given.
create or replace function public.search_churches(p_query text, p_lat double precision, p_lon double precision)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
  q text := lower(btrim(coalesce(p_query, '')));
begin
  return coalesce((
    select jsonb_agg(public.ch_card(c, me) || jsonb_build_object('distance',
             case when p_lat is null then null else round(public.ch_distance(p_lat, p_lon, c.lat, c.lon)) end)
           order by case when p_lat is null then 0 else public.ch_distance(p_lat, p_lon, c.lat, c.lon) end,
                    c.verified_at is null, c.name)
    from (
      select * from public.churches c
      where c.merged_into is null
        and (q = '' or lower(c.name) like '%' || q || '%'
             or extensions.similarity(public.ch_norm(c.name), public.ch_norm(q)) > 0.35)
        and (p_lat is null or public.ch_distance(p_lat, p_lon, c.lat, c.lon) < 80000)
      order by case when p_lat is null then 0 else public.ch_distance(p_lat, p_lon, c.lat, c.lon) end
      limit 25) c), '[]'::jsonb);
end;
$$;

-- Adds a church picked from the map, unless it's already here. Returns
-- {status: 'added' | 'exists' | 'similar', church}. 'similar' means one with a close name is
-- within 300 m: the app asks "Did you mean…?" and calls again with p_force only if not.
create or replace function public.add_church(p_name text, p_address text, p_lat double precision,
  p_lon double precision, p_website text, p_osm text, p_force boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
  n text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  site text := nullif(btrim(coalesce(p_website, '')), '');
  hit public.churches%rowtype;
begin
  if char_length(n) < 2 or char_length(n) > 80 or not public.st_text_is_clean(n) then
    raise exception 'Check the church''s name.' using errcode = '22023';
  end if;
  if p_lat is null or p_lon is null then
    raise exception 'Pick the church on the map first.' using errcode = '22023';
  end if;
  if site is not null and site !~ '^https?://' then site := 'https://' || site; end if;
  if site is not null and site !~ '^https?://[^\s/]+\.[^\s/]+' then site := null; end if;

  if p_osm is not null then
    select * into hit from public.churches where osm_id = p_osm;
    if hit.id is not null then
      if hit.merged_into is not null then
        select * into hit from public.churches where id = hit.merged_into;
      end if;
      return jsonb_build_object('status', 'exists', 'church', public.ch_card(hit, me));
    end if;
  end if;

  if not coalesce(p_force, false) then
    select * into hit from public.churches c
    where c.merged_into is null
      and public.ch_distance(p_lat, p_lon, c.lat, c.lon) < 300
      and (extensions.similarity(public.ch_norm(c.name), public.ch_norm(n)) > 0.3
           or public.ch_norm(c.name) = public.ch_norm(n))
    order by c.verified_at is null, public.ch_distance(p_lat, p_lon, c.lat, c.lon)
    limit 1;
    if hit.id is not null then
      return jsonb_build_object('status', 'similar', 'church', public.ch_card(hit, me));
    end if;
  end if;

  if (select count(*) from public.churches where created_by = me and created_at > now() - interval '1 day') >= 5 then
    raise exception 'You''ve added a few churches today. Try again tomorrow.' using errcode = '22023';
  end if;

  insert into public.churches (name, address, lat, lon, website, osm_id, created_by)
  values (n, nullif(btrim(coalesce(p_address, '')), ''), p_lat, p_lon, site, p_osm, me)
  returning * into hit;
  return jsonb_build_object('status', 'added', 'church', public.ch_card(hit, me));
end;
$$;

create or replace function public.join_church(p_church uuid, p_visible boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
  target uuid;
begin
  select coalesce(merged_into, id) into target from public.churches where id = p_church;
  if target is null then
    raise exception 'That church isn''t here anymore.' using errcode = '22023';
  end if;
  insert into public.church_members (user_id, church_id, visible)
  values (me, target, coalesce(p_visible, false))
  on conflict (user_id) do update
    set church_id = excluded.church_id, visible = excluded.visible,
        joined_at = case when public.church_members.church_id = excluded.church_id
                         then public.church_members.joined_at else now() end;
end;
$$;

create or replace function public.leave_church()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  delete from public.church_members where user_id = me;
  delete from public.church_leaders where user_id = me;
end;
$$;

create or replace function public.set_church_visible(p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
begin
  update public.church_members set visible = coalesce(p_on, false) where user_id = me;
end;
$$;

-- Your church, if any, for Profile and Account.
create or replace function public.my_church()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
  m public.church_members%rowtype;
  c public.churches%rowtype;
begin
  select * into m from public.church_members where user_id = me;
  if m.user_id is null then return null; end if;
  select * into c from public.churches where id = m.church_id;
  return public.ch_card(c, me) || jsonb_build_object(
    'visible', m.visible,
    'staff', public.ch_is_staff(c.id, me),
    'leader', (select l.role from public.church_leaders l where l.church_id = c.id and l.user_id = me),
    'can_lead', public.ch_leader_church(me) = c.id);
end;
$$;

-- A church's page: who's showing there, its leaders, and what you can do.
create or replace function public.church_page(p_church uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me();
  c public.churches%rowtype;
  mine uuid;
begin
  select * into c from public.churches where id = p_church;
  if c.id is null then return null; end if;
  if c.merged_into is not null then
    select * into c from public.churches where id = c.merged_into;
  end if;
  select church_id into mine from public.church_members where user_id = me;
  return public.ch_card(c, me) || jsonb_build_object(
    'is_mine', mine = c.id,
    'visible', (select visible from public.church_members where user_id = me and church_id = c.id),
    'staff', public.ch_is_staff(c.id, me),
    'claim', (select status from public.church_claims
              where church_id = c.id and user_id = me and status in ('sent', 'review')
                and (status = 'review' or expires_at > now())
              order by created_at desc limit 1),
    'people', case when mine = c.id then coalesce((
      select jsonb_agg(public.st_person(m.user_id) || jsonb_build_object(
               'relation', case
                 when public.st_friends(me, m.user_id) then 'friend'
                 when exists (select 1 from public.friend_links f where f.requester = me and f.addressee = m.user_id) then 'sent'
                 when exists (select 1 from public.friend_links f where f.requester = m.user_id and f.addressee = me) then 'received'
                 else 'none' end,
               'mutual', (select count(*) from public.friend_links a
                          join public.friend_links b on b.status = 'accepted'
                            and m.user_id in (b.requester, b.addressee)
                            and (case when a.requester = me then a.addressee else a.requester end)
                                in (b.requester, b.addressee)
                          where a.status = 'accepted' and me in (a.requester, a.addressee)))
             order by public.st_friends(me, m.user_id), m.joined_at desc)
      from (select * from public.church_members m
            where m.church_id = c.id and m.visible and m.user_id <> me
              and not public.st_blocked(me, m.user_id)
              and exists (select 1 from public.profiles p where p.user_id = m.user_id)
            order by m.joined_at desc limit 60) m), '[]'::jsonb) else '[]'::jsonb end,
    'leaders', case when c.verified_at is null then '[]'::jsonb else coalesce((
      select jsonb_agg(public.st_person(l.user_id) || jsonb_build_object('role', l.role, 'label', l.label)
             order by l.role desc, l.created_at)
      from public.church_leaders l
      where l.church_id = c.id and not public.st_blocked(me, l.user_id)), '[]'::jsonb) end);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Staff: claiming a page, logo, leaders and duplicates
-- ---------------------------------------------------------------------------------------------

-- Sends a 6-digit code to a church email. The email's domain must match the church's website.
create or replace function public.start_church_claim(p_church uuid, p_email text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
  c public.churches%rowtype;
  addr text := lower(btrim(coalesce(p_email, '')));
  host text;
  mail_host text;
  code text := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::int & 2147483647) % 1000000)::text, 6, '0');
begin
  select * into c from public.churches where id = p_church and merged_into is null;
  if c.id is null then raise exception 'That church isn''t here anymore.' using errcode = '22023'; end if;
  if public.ch_is_staff(c.id, me) then return 'staff'; end if;
  if not exists (select 1 from public.church_members where user_id = me and church_id = c.id) then
    raise exception 'Make it your church first.' using errcode = '22023';
  end if;
  if addr !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Check the email address.' using errcode = '22023';
  end if;
  host := public.ch_host(c.website);
  mail_host := split_part(addr, '@', 2);
  if host is null then
    raise exception 'This church has no website on file, so we can''t match an email to it. Ask us to check by hand instead.' using errcode = '22023';
  end if;
  -- A page on a shared site (Facebook, a site builder) doesn't prove anyone owns an address.
  if host in ('facebook.com', 'instagram.com', 'google.com', 'sites.google.com', 'linktr.ee', 'youtube.com')
     or split_part(host, '.', 2) in ('wixsite', 'squarespace', 'churchcenter', 'subsplash', 'weebly', 'wordpress', 'godaddysites') then
    raise exception 'This church''s website is on a shared site, so we can''t match an email to it. Ask us to check by hand instead.' using errcode = '22023';
  end if;
  if not (mail_host = host or mail_host like '%.' || host) then
    raise exception 'Use an email that ends in @%.', host using errcode = '22023';
  end if;
  if (select count(*) from public.church_claims where user_id = me and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'Too many codes for now. Try again in an hour.' using errcode = '22023';
  end if;
  insert into public.church_claims (church_id, user_id, email, code, code_hash)
  values (c.id, me, addr, code, encode(extensions.digest(code || me::text, 'sha256'), 'hex'));
  return 'sent';
end;
$$;

create or replace function public.confirm_church_claim(p_church uuid, p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
  cl public.church_claims%rowtype;
begin
  select * into cl from public.church_claims
  where church_id = p_church and user_id = me and status = 'sent' and expires_at > now()
  order by created_at desc limit 1;
  if cl.id is null then
    raise exception 'That code has expired. Send a new one.' using errcode = '22023';
  end if;
  if cl.tries >= 5 then
    raise exception 'Too many tries. Send a new code.' using errcode = '22023';
  end if;
  if cl.code_hash <> encode(extensions.digest(btrim(coalesce(p_code, '')) || me::text, 'sha256'), 'hex') then
    update public.church_claims set tries = tries + 1 where id = cl.id;
    return false;
  end if;
  update public.church_claims set status = 'confirmed', code = null where id = cl.id;
  insert into public.church_staff (church_id, user_id, email) values (cl.church_id, me, cl.email)
  on conflict do nothing;
  update public.churches set verified_at = coalesce(verified_at, now()) where id = cl.church_id;
  return true;
end;
$$;

-- No church email: the organizer checks by hand.
create or replace function public.request_church_review(p_church uuid, p_email text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
begin
  if not exists (select 1 from public.church_members where user_id = me and church_id = p_church) then
    raise exception 'Make it your church first.' using errcode = '22023';
  end if;
  if exists (select 1 from public.church_claims where user_id = me and church_id = p_church and status = 'review') then
    return;
  end if;
  insert into public.church_claims (church_id, user_id, email, note, status)
  values (p_church, me, left(btrim(coalesce(p_email, '')), 120), left(nullif(btrim(coalesce(p_note, '')), ''), 500), 'review');
end;
$$;

-- When the organizer sets a review to 'approved', the person becomes staff.
create or replace function public.church_claim_approved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    insert into public.church_staff (church_id, user_id, email) values (new.church_id, new.user_id, new.email)
    on conflict do nothing;
    update public.churches set verified_at = coalesce(verified_at, now()) where id = new.church_id;
  end if;
  return new;
end;
$$;
revoke all on function public.church_claim_approved() from public, anon, authenticated;
drop trigger if exists church_claim_approved on public.church_claims;
create trigger church_claim_approved after update of status on public.church_claims
  for each row execute function public.church_claim_approved();

-- Emails the code (or the review alert) through the church-mail edge function.
create or replace function public.notify_church_claim()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform net.http_post(
    url := 'https://vhdgzetrzcypkanpqzrz.supabase.co/functions/v1/church-mail',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('kind', 'claim', 'id', new.id)
  );
  return new;
end;
$$;
revoke all on function public.notify_church_claim() from public, anon, authenticated;
drop trigger if exists church_claim_mail on public.church_claims;
create trigger church_claim_mail after insert on public.church_claims
  for each row execute function public.notify_church_claim();

create or replace function public.st_my_staff_church(p_church uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
begin
  if not public.ch_is_staff(p_church, me) then
    raise exception 'Only church staff can do that.' using errcode = '42501';
  end if;
  return me;
end;
$$;
revoke all on function public.st_my_staff_church(uuid) from public, anon, authenticated;

create or replace function public.set_church_logo(p_church uuid, p_path text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_my_staff_church(p_church);
begin
  if p_path is not null and split_part(p_path, '/', 1) <> p_church::text then
    raise exception 'not this church''s logo';
  end if;
  update public.churches set logo_path = p_path where id = p_church;
  return p_path;
end;
$$;

-- Staff and leaders: who's here, found by exact username among the church's members.
create or replace function public.church_staff_view(p_church uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_my_staff_church(p_church);
  c public.churches%rowtype;
begin
  select * into c from public.churches where id = p_church;
  return jsonb_build_object(
    'leaders', coalesce((
      select jsonb_agg(public.st_person(l.user_id) || jsonb_build_object('role', l.role, 'label', l.label)
             order by l.created_at)
      from public.church_leaders l where l.church_id = p_church), '[]'::jsonb),
    'staff', coalesce((
      select jsonb_agg(public.st_person(s.user_id) order by s.verified_at)
      from public.church_staff s where s.church_id = p_church), '[]'::jsonb),
    'duplicates', coalesce((
      select jsonb_agg(public.ch_card(d, me) || jsonb_build_object('distance', round(public.ch_distance(c.lat, c.lon, d.lat, d.lon))))
      from public.churches d
      where d.id <> c.id and d.merged_into is null and d.verified_at is null
        and public.ch_distance(c.lat, c.lon, d.lat, d.lon) < 500
        and (extensions.similarity(public.ch_norm(d.name), public.ch_norm(c.name)) > 0.25
             or public.ch_distance(c.lat, c.lon, d.lat, d.lon) < 60)), '[]'::jsonb));
end;
$$;

create or replace function public.set_church_leader(p_church uuid, p_username text, p_role text, p_label text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_my_staff_church(p_church);
  who uuid;
  lbl text := nullif(btrim(coalesce(p_label, '')), '');
begin
  if p_role is not null and p_role not in ('youth_leader', 'mentor') then
    raise exception 'Pick youth leader or mentor.' using errcode = '22023';
  end if;
  select p.user_id into who from public.profiles p
  join public.church_members m on m.user_id = p.user_id and m.church_id = p_church
  where p.username = lower(btrim(regexp_replace(coalesce(p_username, ''), '^@+', '')));
  if who is null then
    raise exception 'No one with that username has this as their church yet.' using errcode = '22023';
  end if;
  if not coalesce(public.st_is_adult(who), false) then
    raise exception 'Leaders and mentors need to be 18 or older, with their birthday saved.' using errcode = '22023';
  end if;
  if p_role is null then
    delete from public.church_leaders where church_id = p_church and user_id = who;
    return;
  end if;
  if lbl is not null and (char_length(lbl) > 40 or not public.st_text_is_clean(lbl)) then
    raise exception 'Keep the group name short.' using errcode = '22023';
  end if;
  insert into public.church_leaders (church_id, user_id, role, label, added_by)
  values (p_church, who, p_role, lbl, me)
  on conflict (church_id, user_id) do update set role = excluded.role, label = excluded.label;
end;
$$;

create or replace function public.remove_church_leader(p_church uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_my_staff_church(p_church);
begin
  delete from public.church_leaders where church_id = p_church and user_id = p_user;
end;
$$;

-- Moves everyone from a duplicate onto this church and hides the duplicate.
create or replace function public.merge_church(p_keep uuid, p_dup uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_my_staff_church(p_keep);
  moved integer;
begin
  if p_keep = p_dup or not exists (
    select 1 from public.churches where id = p_dup and merged_into is null and verified_at is null) then
    raise exception 'That page can''t be merged.' using errcode = '22023';
  end if;
  update public.church_members set church_id = p_keep where church_id = p_dup;
  get diagnostics moved = row_count;
  update public.churches set merged_into = p_keep where id = p_dup;
  update public.churches set merged_into = p_keep where merged_into = p_dup;
  update public.churches k set
    osm_id = coalesce(k.osm_id, d.osm_id), website = coalesce(k.website, d.website), address = coalesce(k.address, d.address)
  from public.churches d where k.id = p_keep and d.id = p_dup and not exists (
    select 1 from public.churches x where x.osm_id = d.osm_id and x.id <> p_dup);
  return moved;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Logos: staff upload to their church's own folder in the public church-logos bucket.
-- ---------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('church-logos', 'church-logos', true, 524288, array['image/jpeg'])
on conflict (id) do update
  set public = true, file_size_limit = 524288, allowed_mime_types = array['image/jpeg'];

drop policy if exists "church logos: staff add" on storage.objects;
create policy "church logos: staff add" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'church-logos'
              and public.ch_is_staff(((storage.foldername(name))[1])::uuid, (select auth.uid())));

drop policy if exists "church logos: staff remove" on storage.objects;
create policy "church logos: staff remove" on storage.objects
  for delete to authenticated
  using (bucket_id = 'church-logos'
         and public.ch_is_staff(((storage.foldername(name))[1])::uuid, (select auth.uid())));

grant execute on function public.ch_is_staff(uuid, uuid) to authenticated;

do $$
declare f text;
begin
  foreach f in array array['search_churches(text, double precision, double precision)',
    'add_church(text, text, double precision, double precision, text, text, boolean)',
    'join_church(uuid, boolean)', 'leave_church()', 'set_church_visible(boolean)', 'my_church()',
    'church_page(uuid)', 'start_church_claim(uuid, text)', 'confirm_church_claim(uuid, text)',
    'request_church_review(uuid, text, text)', 'set_church_logo(uuid, text)', 'church_staff_view(uuid)',
    'set_church_leader(uuid, text, text, text)', 'remove_church_leader(uuid, uuid)', 'merge_church(uuid, uuid)']
  loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
