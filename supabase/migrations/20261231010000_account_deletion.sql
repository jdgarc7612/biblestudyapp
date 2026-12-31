-- Account deletion safeguards. Goes with supabase/functions/delete-account.
--
-- What deleting an account removes: the sign-in, every row tied to it (user_data, profiles,
-- friends, blocks, groups and circles they belong to, their answers, prayers, check-ins, push
-- devices, reminders, feedback, crash rows, activity, church memberships, staff roles, claims,
-- parental consents for them, Rooted Together slots), their profile photos (by the server
-- function, through the Storage API) and the beta invite for their email (trigger below).
--
-- What is kept, on purpose:
--   * user_reports: a report stays as a moderation record with its reason, the reported text and
--     the username at the time, but the link to the deleted account is cleared (on delete set null).
--   * Groups, circles and churches someone else can still use stay; created_by / invited_by /
--     added_by are cleared. A church logo belongs to the church listing, not to one person.
--   * early_access: the website's launch list, which someone joins separately; it has its own
--     retention purge (purge_early_access) and is not tied to an account.
--
-- After applying, set the function's address once per project (staging and production differ):
--   select vault.create_secret('https://<ref>.supabase.co/functions/v1/delete-account', 'account_cleanup_url');

-- 1. The beta invite goes with the account, whichever way the account is deleted.
create or replace function public.forget_beta_invite_on_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.email is not null then
    delete from public.beta_invites where email = lower(btrim(old.email));
  end if;
  return old;
end;
$$;

revoke execute on function public.forget_beta_invite_on_delete() from public, anon, authenticated;

drop trigger if exists forget_beta_invite_on_delete on auth.users;
create trigger forget_beta_invite_on_delete
  after delete on auth.users
  for each row execute function public.forget_beta_invite_on_delete();

-- 2. Verified manual deletion requests (someone who can't sign in asks by email). Add a row only
-- after checking the request came from the account's own email address:
--   insert into public.account_deletion_requests (user_id, verified_how)
--   select id, 'Replied from the account email, Jan 2' from auth.users where email = '...';
-- The server function deletes the account on its next run; the row goes with the account, so no
-- record of the person is kept. Failed tries are counted and retried (up to 20).
create table if not exists public.account_deletion_requests (
  user_id uuid primary key references auth.users (id) on delete cascade,
  verified_how text not null check (char_length(verified_how) between 3 and 200),
  requested_at timestamptz not null default now(),
  attempts int not null default 0,
  last_error text,
  last_attempt_at timestamptz
);

alter table public.account_deletion_requests enable row level security;
revoke all on public.account_deletion_requests from anon, authenticated;

-- 3. A deleted account's sign-in token keeps working for up to an hour, so photo uploads also
-- check that the account still exists. Otherwise a late upload could leave a public file behind.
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

-- 4. Every 10 minutes: carry out verified requests and empty photo folders whose account is gone
-- (for example one deleted by an older app version that still calls delete_my_account).
create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'account_cleanup_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'account_cleanup_secret');
  end if;
end $$;

create or replace function public.account_cleanup_cron_ok(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_secret <> '' and p_secret = (select decrypted_secret from vault.decrypted_secrets where name = 'account_cleanup_secret'), false)
$$;

revoke execute on function public.account_cleanup_cron_ok(text) from public, anon, authenticated;
grant execute on function public.account_cleanup_cron_ok(text) to service_role;

create or replace function public.run_account_cleanup()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target text := (select decrypted_secret from vault.decrypted_secrets where name = 'account_cleanup_url');
begin
  if target is null then
    return;
  end if;
  perform net.http_post(
    url := target,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'account_cleanup_secret')
    ),
    body := '{"action":"run"}'::jsonb
  );
end;
$$;

revoke all on function public.run_account_cleanup() from public, anon, authenticated;

select cron.unschedule('account-cleanup') where exists (select 1 from cron.job where jobname = 'account-cleanup');
select cron.schedule('account-cleanup', '*/10 * * * *', 'select public.run_account_cleanup()');
