-- Nudge push reminders. Run this by hand in the Supabase project. Do not apply it from the app.
-- Safe to run again.
--
-- One row per person per nudge (the walk step id). Rescheduling replaces that row, so there is
-- no history. The line is the notification text, kept only so it can be sent. No notes, no
-- outcomes. The app writes only through the two functions below. Deleting the account deletes
-- the rows (user_id references auth.users on delete cascade).
--
-- nudges: the Reminders switch for these. On until they turn it off.
-- nudge_show_text: when off, the notification does not include what they wrote.

alter table public.reminder_prefs add column if not exists nudges boolean not null default true;
alter table public.reminder_prefs add column if not exists nudge_show_text boolean not null default true;

create table if not exists public.nudge_reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id text not null check (char_length(item_id) between 1 and 80),
  send_at timestamptz not null,
  title text not null check (char_length(title) between 1 and 120),
  line text not null check (char_length(line) <= 120),
  sent_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, item_id)
);

alter table public.nudge_reminders enable row level security;

drop policy if exists "own nudge reminders read" on public.nudge_reminders;
create policy "own nudge reminders read" on public.nudge_reminders
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on table public.nudge_reminders from public, anon, authenticated;
grant select on table public.nudge_reminders to authenticated;

create index if not exists nudge_reminders_due
  on public.nudge_reminders (send_at)
  where sent_at is null and cancelled_at is null;

-- Upsert: one reminder per person and nudge. A new time replaces the old one.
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
        created_at = now();
end;
$$;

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
     set cancelled_at = now()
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
