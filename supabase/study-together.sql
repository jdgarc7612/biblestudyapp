-- Study together: friends, studying a guided study with friends, and friends' activity.
-- Run once in Supabase (SQL Editor -> New query -> Run). Safe to run again. Already included in
-- schema.sql for new projects.
--
-- How privacy works here: the app can't read or change any of these tables directly. Every read
-- and write goes through the functions below, which only ever act for the signed-in person,
-- respect the invite gate, never return an email address, and hide everything between two people
-- when either has blocked the other. Everything is deleted with the account, except reports,
-- which keep the reported username so they can still be reviewed.
--
--  1. Friends: usernames, search by username (never email), requests, friends, block, report.
--  2. Study groups: invite friends to a guided study in the app, or anyone by a link.
--  3. Inside a group: each person's progress, answers they choose to share, nudges, prayers.
--  4. Friends' activity: highlights, study days and memory verses, only when someone turns on
--     "Share my activity with friends" (off by default). Notes and journal never appear.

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
