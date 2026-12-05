-- AI guards: a server-side daily cap on hints, reflections and verse suggestions, a fixed
-- "today" when counting free questions, and a cap on how much feedback can arrive per hour.
-- Run this once in the Supabase SQL editor (project deepword). Safe to run more than once.
-- Already included in schema.sql for new projects.
--
-- The AI Worker can be deployed before or after this runs: until record_ai_extra exists, the
-- Worker only checks that the reader is signed in, as before.

-- 1. Hints, reflections and verse suggestions, counted per account per day ("extras").
alter table public.ai_usage add column if not exists extras integer not null default 0;

-- Adds one to today's extras and returns the new count. The Worker refuses past its daily cap.
create or replace function public.record_ai_extra(p_day date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  utc_today date := (now() at time zone 'utc')::date;
  n integer;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if not public.beta_allows_me() then
    raise exception 'This test is invite-only.' using errcode = '42501';
  end if;
  -- "Today" can differ from UTC by at most a day, whatever the time zone.
  if p_day is null or abs(p_day - utc_today) > 1 then
    p_day := utc_today;
  end if;
  insert into public.ai_usage (user_id, day, extras)
  values (uid, p_day, 1)
  on conflict (user_id, day) do update set extras = public.ai_usage.extras + 1
  returning extras into n;
  return n;
end;
$$;

revoke execute on function public.record_ai_extra(date) from public, anon;
grant execute on function public.record_ai_extra(date) to authenticated;

-- 2. Free questions: a day far from today now reads as today, the same way record_ai_question
-- counts it. Before, asking about a day a week away always read as 0 used.
create or replace function public.ai_questions_used(p_day date)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  utc_today date := (now() at time zone 'utc')::date;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  if not public.beta_allows_me() then
    raise exception 'This test is invite-only.' using errcode = '42501';
  end if;
  if p_day is null or abs(p_day - utc_today) > 1 then
    p_day := utc_today;
  end if;
  return coalesce(
    (select questions - bonus - shop_bonus from public.ai_usage where user_id = uid and day = p_day), 0);
end;
$$;

revoke execute on function public.ai_questions_used(date) from public, anon;
grant execute on function public.ai_questions_used(date) to authenticated;

-- 3. Feedback: at most 30 messages an hour from everyone together, so nobody can flood the
-- table. The app shows "Lots of feedback is coming in right now" when this says no.
create index if not exists feedback_created_at_idx on public.feedback (created_at);

create or replace function public.feedback_rate_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.feedback where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'feedback_rate_limited' using errcode = 'P0001',
      hint = 'Too much feedback in the last hour. Try again later.';
  end if;
  return new;
end;
$$;

revoke execute on function public.feedback_rate_guard() from public, anon, authenticated;

drop trigger if exists feedback_rate_guard on public.feedback;
create trigger feedback_rate_guard
  before insert on public.feedback
  for each row execute function public.feedback_rate_guard();
