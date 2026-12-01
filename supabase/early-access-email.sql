-- Calls the early-access-email Edge Function after each new early_access row.
-- The function takes only the row id and reads the row itself.

create extension if not exists pg_net;

alter table public.early_access add column if not exists notified_at timestamptz;

create or replace function public.notify_early_access()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform net.http_post(
    url := 'https://vhdgzetrzcypkanpqzrz.supabase.co/functions/v1/early-access-email',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('id', new.id)
  );
  return new;
end;
$$;

revoke all on function public.notify_early_access() from public, anon, authenticated;

drop trigger if exists early_access_email on public.early_access;
create trigger early_access_email
  after insert on public.early_access
  for each row execute function public.notify_early_access();
