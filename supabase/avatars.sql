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

-- A deleted account's sign-in token works for up to an hour, so uploads also check the account
-- still exists (same as supabase/migrations/20261231010000_account_deletion.sql).
create or replace function public.account_still_exists()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from auth.users u where u.id = auth.uid())
$$;

revoke execute on function public.account_still_exists() from public, anon;
grant execute on function public.account_still_exists() to authenticated;

drop policy if exists "avatars: add to your own folder" on storage.objects;
create policy "avatars: add to your own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.account_still_exists())
  );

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
