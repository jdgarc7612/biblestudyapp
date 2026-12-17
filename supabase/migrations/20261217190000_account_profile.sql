-- Account and privacy: an About line friends can see, and a private birthday.
--
-- The birthday is never returned to anyone, the person included: the app only learns whether one
-- is saved and whether they're 18 or older. It keeps Circles to one age group and lets anyone
-- under 18 join only with a parent's OK (circles migration). It can be set once; a mistake is
-- fixed by the organizer, so nobody can change their age to get around those rules.

alter table public.profiles add column if not exists bio text
  check (bio is null or char_length(bio) between 1 and 120);
alter table public.profiles add column if not exists birth_date date
  check (birth_date is null or (birth_date >= date '1900-01-01' and birth_date <= current_date));

-- 18 or older on today's date in Central time; null when no birthday is saved.
create or replace function public.st_is_adult(u uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p.birth_date <= ((now() at time zone 'America/Chicago')::date - interval '18 years')::date
  from public.profiles p where p.user_id = u;
$$;
revoke all on function public.st_is_adult(uuid) from public, anon, authenticated;

-- What the Account page needs beyond my_social().
create or replace function public.my_account()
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
    select jsonb_build_object('bio', p.bio, 'has_birthday', p.birth_date is not null,
                              'is_adult', public.st_is_adult(me))
    from public.profiles p where p.user_id = me),
    jsonb_build_object('bio', null, 'has_birthday', false, 'is_adult', null));
end;
$$;

create or replace function public.set_bio(p_text text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
  t text := nullif(btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')), '');
begin
  if t is not null and (char_length(t) > 120 or not public.st_text_is_clean(t)) then
    raise exception 'Please keep it under 120 characters and kind.' using errcode = '22023';
  end if;
  update public.profiles set bio = t, updated_at = now() where user_id = me;
  return t;
end;
$$;

-- Saves the birthday once. Returns whether they're 18 or older.
create or replace function public.set_birthday(p_date date)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.st_me_named();
  today date := (now() at time zone 'America/Chicago')::date;
begin
  if p_date is null or p_date > today - interval '5 years' or p_date < date '1900-01-01' then
    raise exception 'Check the date and try again.' using errcode = '22023';
  end if;
  if exists (select 1 from public.profiles where user_id = me and birth_date is not null) then
    raise exception 'Your birthday is already saved. To fix it, send us feedback.' using errcode = '22023';
  end if;
  update public.profiles set birth_date = p_date, updated_at = now() where user_id = me;
  return public.st_is_adult(me);
end;
$$;

-- Friends (and you) now also see the About line.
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
    result := result || jsonb_build_object('sharing', p.share_activity, 'bio', p.bio);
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

revoke execute on function public.my_account() from public, anon;
grant execute on function public.my_account() to authenticated;
revoke execute on function public.set_bio(text) from public, anon;
grant execute on function public.set_bio(text) to authenticated;
revoke execute on function public.set_birthday(date) from public, anon;
grant execute on function public.set_birthday(date) to authenticated;
revoke execute on function public.person_profile(uuid) from public, anon;
grant execute on function public.person_profile(uuid) to authenticated;
