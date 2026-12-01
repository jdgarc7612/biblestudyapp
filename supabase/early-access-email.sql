-- Calls the early-access-email Edge Function after each new early_access row.
-- Run once, after the function is deployed and its secrets are set.
-- The hook secret lives in Supabase Vault (name: early_access_hook_secret),
-- with the same value as the function's HOOK_SECRET.

create extension if not exists pg_net;

create or replace function public.notify_early_access()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  hook_secret text;
begin
  select decrypted_secret into hook_secret
  from vault.decrypted_secrets where name = 'early_access_hook_secret' limit 1;
  if hook_secret is null then
    return new;
  end if;
  perform net.http_post(
    url := 'https://vhdgzetrzcypkanpqzrz.supabase.co/functions/v1/early-access-email',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', hook_secret),
    body := jsonb_build_object('record', jsonb_build_object('id', new.id, 'email', new.email, 'created_at', new.created_at))
  );
  return new;
end;
$$;

revoke all on function public.notify_early_access() from public, anon, authenticated;

drop trigger if exists early_access_email on public.early_access;
create trigger early_access_email
  after insert on public.early_access
  for each row execute function public.notify_early_access();
