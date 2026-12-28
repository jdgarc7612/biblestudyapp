-- DRAFT: Rooted Together two-account study. Do not deploy until local and staging QA.
-- Separate from generic Study Together groups and personal sync state.
-- Expose only public SECURITY INVOKER wrappers; keep rooted_private outside the Data API
-- exposed schemas. Every privileged implementation independently authenticates its caller.
begin;

create schema rooted_private;
revoke all on schema rooted_private from public, anon, authenticated;
grant usage on schema rooted_private to authenticated;

create table rooted_private.pairs (
  id uuid primary key default gen_random_uuid(),
  -- A named profile is required throughout the lifetime of a link. Profile or
  -- auth-account deletion cascades, including concurrent invitation attempts.
  inviter uuid not null references public.profiles(user_id) on delete cascade,
  invitee uuid not null references public.profiles(user_id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'linked')),
  created_at timestamptz not null default now(),
  linked_at timestamptz,
  check (inviter <> invitee),
  check ((status = 'linked') = (linked_at is not null))
);
create index rooted_pairs_inviter_idx on rooted_private.pairs(inviter);
create index rooted_pairs_invitee_idx on rooted_private.pairs(invitee);

-- A pending invitation reserves both participants. Either may cancel; only the invitee
-- can accept. The unique slot is a database-level backstop against overlapping links.
create table rooted_private.slots (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pair_id uuid not null references rooted_private.pairs(id) on delete cascade
);
create index rooted_slots_pair_idx on rooted_private.slots(pair_id);

-- A canonical row per week; separate revisions avoid a completion overwriting a
-- commitment. Retain rows after undo/clear so an old offline revision never becomes valid.
create table rooted_private.weeks (
  pair_id uuid not null references rooted_private.pairs(id) on delete cascade,
  week integer not null check (week between 1 and 52),
  done boolean not null default false,
  done_revision integer not null default 0 check (done_revision >= 0),
  done_at timestamptz,
  commitment text check (commitment is null or char_length(commitment) between 1 and 500),
  commitment_revision integer not null default 0 check (commitment_revision >= 0),
  primary key(pair_id, week),
  check (done = (done_at is not null))
);

alter table rooted_private.pairs enable row level security;
alter table rooted_private.slots enable row level security;
alter table rooted_private.weeks enable row level security;
-- No direct client policies. Deny access regardless of future API schema configuration.
revoke all on all tables in schema rooted_private from public, anon, authenticated;

-- Serialize changes to the membership of an identity. Consistent UUID ordering
-- avoids A->B and B->A lock cycles; the slot constraint remains authoritative.
create function rooted_private.lock_identities(a uuid, b uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('rooted-together:' || least(a,b)::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('rooted-together:' || greatest(a,b)::text, 0));
end;
$$;

create function rooted_private.me() returns uuid
language plpgsql stable set search_path = '' as $$
declare u uuid := public.st_me_named();
begin
  -- st_me_named checks auth.uid(), beta access and the named profile.
  if not exists (select 1 from auth.users where id = u) then
    raise exception 'Sign in first.' using errcode = '28000';
  end if;
  return u;
end;
$$;

create function rooted_private.eligible(a uuid, b uuid) returns boolean
language sql stable set search_path = '' as $$
  select a is not null and b is not null and a <> b
    and public.st_friends(a,b) and not public.st_blocked(a,b)
    and exists (select 1 from public.profiles p where p.user_id = a)
    and exists (select 1 from public.profiles p where p.user_id = b);
$$;

-- Internal serializer. Never granted to clients. Both pending and linked state
-- are visible only to the two participants; pending invitations expose no content.
create function rooted_private.snapshot(u uuid, p_pair uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'status', p.status, 'is_inviter', p.inviter = u,
    'partner', public.st_person(case when p.inviter = u then p.invitee else p.inviter end),
    'weeks', case when p.status = 'linked' then
      coalesce((select jsonb_agg(jsonb_build_object(
          'week', w.week, 'done', w.done, 'done_revision', w.done_revision,
          'done_at', w.done_at, 'commitment', w.commitment,
          'commitment_revision', w.commitment_revision) order by w.week)
        from rooted_private.weeks w where w.pair_id = p.id), '[]'::jsonb)
      else '[]'::jsonb end)
  from rooted_private.pairs p
  where p.id = p_pair and u in (p.inviter, p.invitee)
    and rooted_private.eligible(p.inviter, p.invitee);
$$;

-- Use row locks for bounded per-pair transactions. Each function must obtain
-- the real caller via me(); never trust a passed user ID for an authorization decision.
create function rooted_private.lock_member(u uuid, p_pair uuid)
returns rooted_private.pairs
language plpgsql set search_path = '' as $$
declare p rooted_private.pairs;
begin
  select * into p from rooted_private.pairs
  where id = p_pair and u in (inviter, invitee) for update;
  if not found or not rooted_private.eligible(p.inviter,p.invitee) then
    raise exception 'This shared study is unavailable.' using errcode = '42501';
  end if;
  return p;
end;
$$;

create function rooted_private.get_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := rooted_private.me(); p_pair uuid;
begin
  select pair_id into p_pair from rooted_private.slots where user_id = u;
  return rooted_private.snapshot(u,p_pair);
end;
$$;

create function rooted_private.invite(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := rooted_private.me(); p_id uuid; existing jsonb;
begin
  if p_user is null or p_user = u then
    raise exception 'Choose a different friend.' using errcode = '22023';
  end if;
  perform rooted_private.lock_identities(u,p_user);
  if not rooted_private.eligible(u,p_user) then
    raise exception 'A shared study requires an accepted, unblocked friend.' using errcode = '42501';
  end if;
  select p.id into p_id from rooted_private.pairs p
    where (p.inviter = u and p.invitee = p_user) or (p.inviter = p_user and p.invitee = u);
  if found then
    -- Retry or reciprocal request: do NOT silently accept on invitee's behalf.
    existing := rooted_private.snapshot(u,p_id);
    return existing;
  end if;
  if exists (select 1 from rooted_private.slots where user_id in (u,p_user)) then
    raise exception 'A shared study invitation cannot be created right now.' using errcode = '22023';
  end if;
  insert into rooted_private.pairs(inviter,invitee) values (u,p_user) returning id into p_id;
  insert into rooted_private.slots(user_id,pair_id) values (least(u,p_user),p_id),(greatest(u,p_user),p_id);
  return rooted_private.snapshot(u,p_id);
end;
$$;

create function rooted_private.respond(p_pair uuid,p_accept boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := rooted_private.me(); p rooted_private.pairs;
begin
  p := rooted_private.lock_member(u,p_pair);
  if p.invitee <> u or p_accept is null then
    raise exception 'Only the invited person can respond.' using errcode = '42501';
  end if;
  if p.status = 'linked' then
    if p_accept then return rooted_private.snapshot(u,p_pair); end if;
    raise exception 'Use leave to end a linked study.' using errcode = '22023';
  end if;
  if p_accept then
    update rooted_private.pairs set status = 'linked', linked_at = now() where id = p_pair;
    return rooted_private.snapshot(u,p_pair);
  end if;
  delete from rooted_private.pairs where id = p_pair;
  return null;
end;
$$;

create function rooted_private.leave(p_pair uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := rooted_private.me();
begin
  -- Repeated leave is safe. An unrelated pair ID never succeeds in deleting a row.
  delete from rooted_private.pairs where id = p_pair and u in (inviter,invitee);
  return null;
end;
$$;

create function rooted_private.change_done(
  p_pair uuid,p_week integer,p_done boolean,p_expected_revision integer
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := rooted_private.me(); p rooted_private.pairs; w rooted_private.weeks;
begin
  p := rooted_private.lock_member(u,p_pair);
  if p.status <> 'linked' then
    raise exception 'Both people must choose to link first.' using errcode = '42501';
  end if;
  if p_week is null or p_week not between 1 and 52 or p_done is null
     or p_expected_revision is null or p_expected_revision < 0 then
    raise exception 'Invalid week update.' using errcode = '22023';
  end if;
  insert into rooted_private.weeks(pair_id,week) values(p_pair,p_week) on conflict do nothing;
  select * into w from rooted_private.weeks where pair_id=p_pair and week=p_week;
  if w.done is distinct from p_done then
    if w.done_revision <> p_expected_revision then
      return jsonb_build_object('status','conflict','state',rooted_private.snapshot(u,p_pair));
    end if;
    update rooted_private.weeks set
      done=p_done, done_revision=done_revision+1,
      done_at=case when p_done then now() else null end
    where pair_id=p_pair and week=p_week;
  end if;
  -- Same value is a no-op, including harmless retry after a lost response.
  return jsonb_build_object('status','ok','state',rooted_private.snapshot(u,p_pair));
end;
$$;

create function rooted_private.change_commitment(
  p_pair uuid,p_week integer,p_commitment text,p_expected_revision integer
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := rooted_private.me(); p rooted_private.pairs; w rooted_private.weeks;
        new_text text := nullif(btrim(p_commitment),'');
begin
  p := rooted_private.lock_member(u,p_pair);
  if p.status <> 'linked' then
    raise exception 'Both people must choose to link first.' using errcode = '42501';
  end if;
  if p_week is null or p_week not between 1 and 52
     or p_expected_revision is null or p_expected_revision < 0
     or char_length(new_text)>500 then
    raise exception 'Invalid shared commitment.' using errcode = '22023';
  end if;
  if new_text is not null and not public.st_text_is_clean(new_text) then
    raise exception 'Some words in this commitment cannot be shared.' using errcode = '22023';
  end if;
  insert into rooted_private.weeks(pair_id,week) values(p_pair,p_week) on conflict do nothing;
  select * into w from rooted_private.weeks where pair_id=p_pair and week=p_week;
  if w.commitment is distinct from new_text then
    if w.commitment_revision <> p_expected_revision then
      return jsonb_build_object('status','conflict','state',rooted_private.snapshot(u,p_pair));
    end if;
    update rooted_private.weeks set
      commitment=new_text, commitment_revision=commitment_revision+1
    where pair_id=p_pair and week=p_week;
  end if;
  return jsonb_build_object('status','ok','state',rooted_private.snapshot(u,p_pair));
end;
$$;

-- Revoking a relationship invalidates prior consent. Deletion cascades remove
-- shared commitment text and completion rows. Unblock/refriend never restores a
-- session; a new invitation creates a new UUID and empty revisions.
create function rooted_private.close_on_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform rooted_private.lock_identities(new.blocker,new.blocked);
  delete from rooted_private.pairs
    where (inviter=new.blocker and invitee=new.blocked) or (inviter=new.blocked and invitee=new.blocker);
  return new;
end;
$$;
create trigger rooted_close_on_block after insert on public.user_blocks
for each row execute function rooted_private.close_on_block();

create function rooted_private.close_on_unfriend() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status='accepted' then
    perform rooted_private.lock_identities(old.requester,old.addressee);
    delete from rooted_private.pairs
      where (inviter=old.requester and invitee=old.addressee) or (inviter=old.addressee and invitee=old.requester);
  end if;
  return old;
end;
$$;
create trigger rooted_close_on_unfriend after delete on public.friend_links
for each row execute function rooted_private.close_on_unfriend();
create trigger rooted_close_on_friend_status after update of status on public.friend_links
for each row when (old.status = 'accepted' and new.status <> 'accepted')
execute function rooted_private.close_on_unfriend();

-- The preexisting generic groups cannot access any of these tables or functions.
-- Reserve this study ID so an old generic client cannot accidentally invite
-- a group for the same private-couple study. All other plan IDs are unchanged.
create function rooted_private.reject_generic_group() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.plan_id='rooted-together' then
    raise exception 'Use the private two-account study for Rooted Together.' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger rooted_reject_generic_group before insert or update of plan_id on public.study_groups
for each row execute function rooted_private.reject_generic_group();

-- Narrow private-function grants: all other helpers/trigger functions remain
-- inaccessible to clients even if accidentally exposed in future API settings.
revoke all on all functions in schema rooted_private from public, anon, authenticated;
grant execute on function rooted_private.get_state(),
  rooted_private.invite(uuid), rooted_private.respond(uuid,boolean),
  rooted_private.leave(uuid), rooted_private.change_done(uuid,integer,boolean,integer),
  rooted_private.change_commitment(uuid,integer,text,integer) to authenticated;

create function public.rooted_pair_state() returns jsonb
language sql security invoker set search_path = '' as $$
  select rooted_private.get_state();
$$;
create function public.rooted_pair_invite(p_user uuid) returns jsonb
language sql security invoker set search_path = '' as $$
  select rooted_private.invite(p_user);
$$;
create function public.rooted_pair_respond(p_pair uuid,p_accept boolean) returns jsonb
language sql security invoker set search_path = '' as $$
  select rooted_private.respond(p_pair,p_accept);
$$;
create function public.rooted_pair_leave(p_pair uuid) returns jsonb
language sql security invoker set search_path = '' as $$
  select rooted_private.leave(p_pair);
$$;
create function public.rooted_pair_set_done(p_pair uuid,p_week integer,p_done boolean,p_expected_revision integer)
returns jsonb language sql security invoker set search_path = '' as $$
  select rooted_private.change_done(p_pair,p_week,p_done,p_expected_revision);
$$;
create function public.rooted_pair_set_commitment(p_pair uuid,p_week integer,p_commitment text,p_expected_revision integer)
returns jsonb language sql security invoker set search_path = '' as $$
  select rooted_private.change_commitment(p_pair,p_week,p_commitment,p_expected_revision);
$$;

revoke all on function public.rooted_pair_state(), public.rooted_pair_invite(uuid),
  public.rooted_pair_respond(uuid,boolean), public.rooted_pair_leave(uuid),
  public.rooted_pair_set_done(uuid,integer,boolean,integer),
  public.rooted_pair_set_commitment(uuid,integer,text,integer) from public, anon, authenticated;
grant execute on function public.rooted_pair_state(), public.rooted_pair_invite(uuid),
  public.rooted_pair_respond(uuid,boolean), public.rooted_pair_leave(uuid),
  public.rooted_pair_set_done(uuid,integer,boolean,integer),
  public.rooted_pair_set_commitment(uuid,integer,text,integer) to authenticated;

commit;
