-- Profiles people can visit (run after study-together.sql; safe to run again).
--
-- Anyone you can find sees only a name, a username and whether you're friends. Friends see more
-- only when you share your activity: a few journey counts (memory verses, studies finished, days
-- reading in a row; never prayers) and your recent shared highlights and study days. Notes,
-- journal and prayers never leave your device for this.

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
