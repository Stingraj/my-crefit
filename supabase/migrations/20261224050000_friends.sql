-- Friends: follow requests, shared activities, kudos, comments, a weekly leaderboard, blocking and reports.
--
-- Training records keep their owner-only rules. What followers read is a separate copy
-- with a fixed list of fields: title, day, minutes and results. There is no field for a
-- location, a clock time, a note or a feeling, and the results refuse anything extra.
--
-- Every rule about who sees an activity goes through private.can_see().

-- How friends know you. Only someone who types the exact username can find it.
create table public.people (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now()
);

create table public.follows (
  follower_id uuid not null references public.people (user_id) on delete cascade,
  followed_id uuid not null references public.people (user_id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);
create index follows_followed on public.follows (followed_id, status);

create table public.blocks (
  blocker_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  blocked_id uuid not null references public.people (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked on public.blocks (blocked_id);

-- These run with full rights so the rules below can use them, and only ever answer about the caller.
create function private.blocked_with(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = other) or (b.blocker_id = other and b.blocked_id = (select auth.uid()))
  );
$$;

/* Whether the caller may see what `owner` shared: their own, or as an approved follower with no block either way. */
create function private.can_see(owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select owner = (select auth.uid()) or (
    exists (select 1 from public.follows f where f.follower_id = (select auth.uid()) and f.followed_id = owner and f.status = 'accepted')
    and not private.blocked_with(owner)
  );
$$;

/* Results may hold a title, a short text and whether it was a new best. Anything else, such as a position, is refused. */
create function private.valid_results(results jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(results) <> 'array' then false
    when jsonb_array_length(results) > 40 then false
    else not exists (
      select 1 from jsonb_array_elements(results) r
      where case
        when jsonb_typeof(r) <> 'object' then true
        else (r - array['title', 'detail', 'best']) <> '{}'::jsonb
          or jsonb_typeof(r -> 'title') is distinct from 'string' or char_length(r ->> 'title') > 80
          or jsonb_typeof(r -> 'detail') is distinct from 'string' or char_length(r ->> 'detail') > 120
          or jsonb_typeof(r -> 'best') is distinct from 'boolean'
      end
    )
  end;
$$;

-- The owner's decision to share one session. Private and synced like every other record; the id is the session's id.
create table public.activity_shares (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  day date not null,
  title text not null check (char_length(title) <= 200),
  minutes integer not null check (minutes between 1 and 10080),
  results jsonb not null check (private.valid_results(results)),
  foreign key (id, user_id) references public.training_sessions (id, user_id) on delete cascade
);

-- The copy that followers read. Only the trigger below writes it. `seq` keeps the order without telling the time.
create table public.shared_activities (
  id uuid primary key references public.activity_shares (id) on delete cascade,
  user_id uuid not null references public.people (user_id) on delete cascade,
  day date not null,
  title text not null,
  minutes integer not null,
  results jsonb not null,
  seq bigint not null generated always as identity
);
create index shared_activities_owner on public.shared_activities (user_id, day);

create table public.kudos (
  activity_id uuid not null references public.shared_activities (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.people (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (activity_id, user_id)
);
create index kudos_giver on public.kudos (user_id);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.shared_activities (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.people (user_id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500 and char_length(body) <= 500),
  created_at timestamptz not null default now()
);
create index comments_activity on public.comments (activity_id, created_at);
create index comments_writer on public.comments (user_id);

-- Read these in the Supabase dashboard: Table Editor, schema "private". The app can't.
create table private.reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  reporter_id uuid references auth.users (id) on delete set null,
  person_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('person', 'activity', 'comment')),
  target_id uuid not null,
  reason text not null check (reason in ('spam', 'harassment', 'inappropriate', 'impersonation', 'other')),
  note text not null default '' check (char_length(note) <= 1000),
  copy text not null, -- What was reported, as it was then.
  unique (reporter_id, kind, target_id)
);
alter table private.reports enable row level security;
revoke all on private.reports from public, anon, authenticated;

-- Publishing -----------------------------------------------------------------

create function private.publish_share() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is null
    and exists (select 1 from public.training_sessions s where s.id = new.id and s.user_id = new.user_id and s.deleted_at is null)
    and exists (select 1 from public.people p where p.user_id = new.user_id)
  then
    insert into public.shared_activities as a (id, user_id, day, title, minutes, results)
      values (new.id, new.user_id, new.day, new.title, new.minutes, new.results)
      on conflict (id) do update set day = excluded.day, title = excluded.title, minutes = excluded.minutes, results = excluded.results;
  else
    delete from public.shared_activities a where a.id = new.id; -- Its kudos and comments go with it.
  end if;
  return null;
end;
$$;

/* A phone that doesn't know about the share can delete the session. The share has to end then too. */
create function private.end_share() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.activity_shares s set deleted_at = new.deleted_at, updated_at = greatest(s.updated_at, new.updated_at)
    where s.id = new.id and s.deleted_at is null;
  return null;
end;
$$;

create trigger keep_newest before insert or update on public.activity_shares for each row execute function public.keep_newest();
create trigger publish_share after insert or update on public.activity_shares for each row execute function private.publish_share();
create trigger end_share after update on public.training_sessions for each row when (new.deleted_at is not null) execute function private.end_share();
create index activity_shares_sync on public.activity_shares (user_id, synced_at);

-- Who may do what --------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['people', 'follows', 'blocks', 'activity_shares', 'shared_activities', 'kudos', 'comments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end;
$$;

create policy "Owners read" on public.activity_shares for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners add" on public.activity_shares for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owners change" on public.activity_shares for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners delete" on public.activity_shares for delete to authenticated using ((select auth.uid()) = user_id);
grant insert, update, delete on public.activity_shares to authenticated;

create policy "Owners and approved followers read" on public.shared_activities for select to authenticated using (private.can_see(user_id));

create policy "Both sides read" on public.follows for select to authenticated using ((select auth.uid()) in (follower_id, followed_id));
-- Asking goes through request_follow(). Only the person who was asked can approve, and only the status can change.
create policy "The person asked approves" on public.follows for update to authenticated
  using ((select auth.uid()) = followed_id) with check ((select auth.uid()) = followed_id and status = 'accepted');
create policy "Both sides end it" on public.follows for delete to authenticated using ((select auth.uid()) in (follower_id, followed_id));
grant update (status), delete on public.follows to authenticated;

-- Blocking goes through block_person(). The blocked person can't see that it happened.
create policy "Blockers read" on public.blocks for select to authenticated using ((select auth.uid()) = blocker_id);
create policy "Blockers undo" on public.blocks for delete to authenticated using ((select auth.uid()) = blocker_id);
grant delete on public.blocks to authenticated;

-- The subqueries below run with the caller's own rules, so "exists" means "you can see it".
create policy "Read under a visible activity" on public.kudos for select to authenticated
  using (exists (select 1 from public.shared_activities a where a.id = activity_id) and not private.blocked_with(user_id));
create policy "Give for a visible activity" on public.kudos for insert to authenticated
  with check ((select auth.uid()) = user_id and exists (select 1 from public.shared_activities a where a.id = activity_id and a.user_id <> (select auth.uid())));
create policy "Take back" on public.kudos for delete to authenticated using ((select auth.uid()) = user_id);
grant insert (activity_id, user_id), delete on public.kudos to authenticated;

create policy "Read under a visible activity" on public.comments for select to authenticated
  using (exists (select 1 from public.shared_activities a where a.id = activity_id) and not private.blocked_with(user_id));
create policy "Write under a visible activity" on public.comments for insert to authenticated
  with check ((select auth.uid()) = user_id and exists (select 1 from public.shared_activities a where a.id = activity_id));
create policy "Writer or activity owner deletes" on public.comments for delete to authenticated
  using ((select auth.uid()) = user_id or exists (select 1 from public.shared_activities a where a.id = activity_id and a.user_id = (select auth.uid())));
grant insert (activity_id, user_id, body), delete on public.comments to authenticated;

create policy "Read cards of people you deal with" on public.people for select to authenticated using (
  (select auth.uid()) = user_id
  or exists (select 1 from public.blocks b where b.blocked_id = people.user_id) -- To undo a block.
  or (not private.blocked_with(user_id) and (
    exists (select 1 from public.follows f where people.user_id in (f.follower_id, f.followed_id))
    or exists (select 1 from public.comments c where c.user_id = people.user_id)
  ))
);
create policy "Owners add" on public.people for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owners change" on public.people for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant insert (user_id, username, name), update (username, name) on public.people to authenticated;

-- Functions --------------------------------------------------------------------
-- The privileged half is in the private schema, which the API doesn't expose, and only acts for the caller.

create function private.find_person(wanted text) returns table (user_id uuid, username text, name text)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.username, p.name from public.people p
  where p.username = lower(wanted) and (select auth.uid()) is not null and not private.blocked_with(p.user_id);
$$;

/* A blocked person gets the same answer as for someone who doesn't exist. */
create function private.request_follow(person uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  answer text;
begin
  if not exists (select 1 from public.people p where p.user_id = me) then
    raise exception 'Choose a username first' using errcode = '42501';
  end if;
  if person = me or private.blocked_with(person) or not exists (select 1 from public.people p where p.user_id = person) then
    return 'not_found';
  end if;
  insert into public.follows (follower_id, followed_id) values (me, person) on conflict do nothing;
  select f.status into answer from public.follows f where f.follower_id = me and f.followed_id = person;
  return answer;
end;
$$;

create function private.block_person(person uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, person) on conflict do nothing;
  delete from public.follows f where (f.follower_id = me and f.followed_id = person) or (f.follower_id = person and f.followed_id = me);
  delete from public.kudos k using public.shared_activities a
    where a.id = k.activity_id and ((a.user_id = me and k.user_id = person) or (a.user_id = person and k.user_id = me));
  delete from public.comments c using public.shared_activities a
    where a.id = c.activity_id and ((a.user_id = me and c.user_id = person) or (a.user_id = person and c.user_id = me));
end;
$$;

/* Saves a report with a copy of what was reported. False when the caller can't see it. */
create function private.save_report(about text, target uuid, why text, extra text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  person uuid;
  what text;
begin
  if about = 'person' then
    select p.user_id, concat_ws(', ', p.username, p.name) into person, what from public.people p
      where p.user_id = target and not exists (select 1 from public.blocks b where b.blocker_id = p.user_id and b.blocked_id = me);
  elsif about = 'activity' then
    select a.user_id, concat_ws(', ', a.day, a.title, a.results) into person, what from public.shared_activities a
      where a.id = target and private.can_see(a.user_id);
  elsif about = 'comment' then
    select c.user_id, c.body into person, what from public.comments c join public.shared_activities a on a.id = c.activity_id
      where c.id = target and private.can_see(a.user_id) and not private.blocked_with(c.user_id);
  end if;
  if me is null or person is null or person = me then
    return false;
  end if;
  insert into private.reports (reporter_id, person_id, kind, target_id, reason, note, copy) values (me, person, about, target, why, extra, what)
    on conflict (reporter_id, kind, target_id) do update set reason = excluded.reason, note = excluded.note, copy = excluded.copy, created_at = now();
  return true;
end;
$$;

create function public.find_person(wanted text) returns table (user_id uuid, username text, name text)
language sql stable security invoker set search_path = '' as $$ select * from private.find_person(wanted); $$;
create function public.request_follow(person uuid) returns text
language sql security invoker set search_path = '' as $$ select private.request_follow(person); $$;
create function public.block_person(person uuid) returns void
language sql security invoker set search_path = '' as $$ select private.block_person(person); $$;
create function public.send_report(kind text, target uuid, reason text, note text) returns boolean
language sql security invoker set search_path = '' as $$ select private.save_report(kind, target, reason, note); $$;

/* You and the people you follow, for the Monday to Sunday around a day. It runs with the caller's own rules, so it can only count what they can see. */
create function public.weekly_leaderboard(on_day date) returns table (user_id uuid, username text, name text, days integer, minutes integer, place integer)
language sql stable security invoker set search_path = '' as $$
  with week as (select date_trunc('week', on_day::timestamp)::date as monday),
  circle as (
    select (select auth.uid()) as id
    union select f.followed_id from public.follows f where f.follower_id = (select auth.uid()) and f.status = 'accepted'
  ),
  score as (
    select p.user_id, p.username, p.name, count(distinct a.day)::integer as days, coalesce(sum(a.minutes), 0)::integer as minutes
    from circle c
    join public.people p on p.user_id = c.id
    cross join week w
    left join public.shared_activities a on a.user_id = c.id and a.day between w.monday and w.monday + 6
    group by p.user_id, p.username, p.name
  )
  select s.user_id, s.username, s.name, s.days, s.minutes, rank() over (order by s.days desc, s.minutes desc)::integer
  from score s order by s.days desc, s.minutes desc, s.name;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'private.blocked_with(uuid)', 'private.can_see(uuid)', 'private.valid_results(jsonb)', 'private.find_person(text)', 'private.request_follow(uuid)',
    'private.block_person(uuid)', 'private.save_report(text, uuid, text, text)',
    'public.find_person(text)', 'public.request_follow(uuid)', 'public.block_person(uuid)', 'public.send_report(text, uuid, text, text)', 'public.weekly_leaderboard(date)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
revoke execute on function private.publish_share() from public, anon, authenticated;
revoke execute on function private.end_share() from public, anon, authenticated;
