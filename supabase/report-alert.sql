-- Emails the admin about each new report (Edge Function report-alert).
-- Deploy the function first (verify JWT off, like early-access-email), then run this.

create extension if not exists pg_net;

alter table public.user_reports add column if not exists notified_at timestamptz;

create or replace function public.notify_user_report()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform net.http_post(
    url := 'https://vhdgzetrzcypkanpqzrz.supabase.co/functions/v1/report-alert',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := jsonb_build_object('id', new.id)
  );
  return new;
end;
$$;

revoke all on function public.notify_user_report() from public, anon, authenticated;

drop trigger if exists user_report_alert on public.user_reports;
create trigger user_report_alert
  after insert on public.user_reports
  for each row execute function public.notify_user_report();
