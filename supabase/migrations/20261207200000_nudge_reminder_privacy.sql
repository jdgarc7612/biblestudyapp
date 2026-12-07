-- Nudge reminder privacy and delivery retries. Run this by hand in the Supabase project.
-- Do not apply it from the app. Safe to run again.
--
-- The line is the notification text. Removing a reminder, turning off "show what I wrote",
-- sending the reminder, or deleting the account leaves no stored line. attempts and last_error
-- let a temporary delivery failure try again without sending twice.

alter table public.nudge_reminders add column if not exists attempts smallint not null default 0;
alter table public.nudge_reminders add column if not exists last_error text;

update public.nudge_reminders
   set last_error = left(last_error, 200)
 where last_error is not null
   and char_length(last_error) > 200;

alter table public.nudge_reminders drop constraint if exists nudge_reminders_last_error_len;
alter table public.nudge_reminders
  add constraint nudge_reminders_last_error_len
  check (last_error is null or char_length(last_error) <= 200);

-- A new time starts the delivery count over. Same signature as before.
create or replace function public.schedule_nudge_reminder(
  p_item_id text,
  p_send_at timestamptz,
  p_title text,
  p_line text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  clean_title text;
  clean_line text;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if p_item_id is null or char_length(btrim(p_item_id)) < 1 or char_length(p_item_id) > 80 then
    raise exception 'bad item' using errcode = '22023';
  end if;
  if p_send_at is null then
    raise exception 'bad time' using errcode = '22023';
  end if;
  clean_title := left(btrim(coalesce(p_title, '')), 120);
  if clean_title = '' then
    clean_title := 'A nudge you saved';
  end if;
  clean_line := left(btrim(coalesce(p_line, '')), 120);
  insert into public.nudge_reminders (user_id, item_id, send_at, title, line, sent_at, cancelled_at, created_at)
  values (uid, btrim(p_item_id), p_send_at, clean_title, clean_line, null, null, now())
  on conflict (user_id, item_id) do update
    set send_at = excluded.send_at,
        title = excluded.title,
        line = excluded.line,
        sent_at = null,
        cancelled_at = null,
        created_at = now(),
        attempts = 0,
        last_error = null;
end;
$$;

-- Cancelling also clears the line. Same signature as before.
create or replace function public.cancel_nudge_reminder(p_item_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  update public.nudge_reminders
     set cancelled_at = now(),
         line = ''
   where user_id = uid
     and item_id = p_item_id
     and sent_at is null
     and cancelled_at is null;
end;
$$;

revoke all on function public.schedule_nudge_reminder(text, timestamptz, text, text) from public, anon;
revoke all on function public.cancel_nudge_reminder(text) from public, anon;
grant execute on function public.schedule_nudge_reminder(text, timestamptz, text, text) to authenticated;
grant execute on function public.cancel_nudge_reminder(text) to authenticated;

-- Turning off "show what I wrote" clears lines that have not been sent or cancelled.
create or replace function public.clear_pending_nudge_lines()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.nudge_show_text = false and old.nudge_show_text is distinct from false then
    update public.nudge_reminders
       set line = ''
     where user_id = new.user_id
       and sent_at is null
       and cancelled_at is null;
  end if;
  return new;
end;
$$;

revoke all on function public.clear_pending_nudge_lines() from public, anon, authenticated;

drop trigger if exists reminder_prefs_clear_nudge_lines on public.reminder_prefs;
create trigger reminder_prefs_clear_nudge_lines
  after update of nudge_show_text on public.reminder_prefs
  for each row execute function public.clear_pending_nudge_lines();

-- One-time: a reminder already sent or cancelled keeps no text.
update public.nudge_reminders
   set line = ''
 where sent_at is not null
    or cancelled_at is not null;
