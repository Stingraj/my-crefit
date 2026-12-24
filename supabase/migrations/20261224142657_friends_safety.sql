-- Friends: what has to hold when someone means harm.

-- Comments that were deleted, or left behind when a follow ended, kept so a later report still has them.
-- The app can't read this table. Rows go after 90 days, or with either account.
create table private.kept_comments (
  id uuid primary key,
  owner_id uuid not null references auth.users (id) on delete cascade,
  writer_id uuid not null references auth.users (id) on delete cascade,
  body text not null,
  written_at timestamptz not null,
  kept_at timestamptz not null default now()
);
create index kept_comments_pair on private.kept_comments (owner_id, writer_id);
create index kept_comments_writer on private.kept_comments (writer_id);
create index kept_comments_age on private.kept_comments (kept_at);
alter table private.kept_comments enable row level security;
revoke all on private.kept_comments from public, anon, authenticated;

create function private.keep_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.kept_comments k where k.kept_at < now() - interval '90 days';
  -- Nothing is kept when an account is being deleted: its row in auth.users is already gone here.
  insert into private.kept_comments (id, owner_id, writer_id, body, written_at)
    select old.id, a.user_id, old.user_id, old.body, old.created_at
    from public.shared_activities a
    join auth.users owner on owner.id = a.user_id
    join auth.users writer on writer.id = old.user_id
    where a.id = old.activity_id and a.user_id <> old.user_id
    on conflict (id) do nothing;
  return null;
end;
$$;
create trigger keep_comment after delete on public.comments for each row execute function private.keep_comment();

-- One person can't flood someone else's session.
create function private.limit_comments() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.comments c where c.user_id = new.user_id and c.created_at > now() - interval '10 minutes') >= 20 then
    raise exception 'Too many comments' using errcode = 'P0001', hint = 'Wait a few minutes';
  end if;
  return new;
end;
$$;
create trigger limit_comments before insert on public.comments for each row execute function private.limit_comments();
drop index public.comments_writer;
create index comments_writer on public.comments (user_id, created_at);

-- After a no, the same person can ask again in 30 days.
create table private.declined (
  follower_id uuid not null references public.people (user_id) on delete cascade,
  followed_id uuid not null references public.people (user_id) on delete cascade,
  at timestamptz not null default now(),
  primary key (follower_id, followed_id)
);
create index declined_followed on private.declined (followed_id);
alter table private.declined enable row level security;
revoke all on private.declined from public, anon, authenticated;

/* What a follow leaves behind when it ends: a declined request is remembered, and a former follower's words and kudos go. */
create function private.end_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'pending' and (select auth.uid()) = old.followed_id then
    insert into private.declined as d (follower_id, followed_id)
      select f.user_id, t.user_id from public.people f, public.people t where f.user_id = old.follower_id and t.user_id = old.followed_id
      on conflict (follower_id, followed_id) do update set at = now();
  elsif old.status = 'accepted' then
    delete from public.kudos k using public.shared_activities a where a.id = k.activity_id and a.user_id = old.followed_id and k.user_id = old.follower_id;
    delete from public.comments c using public.shared_activities a where a.id = c.activity_id and a.user_id = old.followed_id and c.user_id = old.follower_id;
  end if;
  return null;
end;
$$;
create trigger end_follow after delete on public.follows for each row execute function private.end_follow();

/* A blocked person gets the same answer as for someone who doesn't exist. */
create or replace function private.request_follow(person uuid) returns text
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
  if exists (select 1 from private.declined d where d.follower_id = me and d.followed_id = person and d.at > now() - interval '30 days') then
    return 'wait';
  end if;
  insert into public.follows (follower_id, followed_id) values (me, person) on conflict do nothing;
  select f.status into answer from public.follows f where f.follower_id = me and f.followed_id = person;
  return answer;
end;
$$;

-- A phone with a wrong clock can't keep a session at the top of everyone's feed. One day of room for time zones.
create or replace function private.publish_share() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.deleted_at is null
    and exists (select 1 from public.training_sessions s where s.id = new.id and s.user_id = new.user_id and s.deleted_at is null)
    and exists (select 1 from public.people p where p.user_id = new.user_id)
  then
    insert into public.shared_activities as a (id, user_id, day, title, minutes, results)
      values (new.id, new.user_id, least(new.day, (now() at time zone 'utc')::date + 1), new.title, new.minutes, new.results)
      on conflict (id) do update set day = excluded.day, title = excluded.title, minutes = excluded.minutes, results = excluded.results;
  else
    delete from public.shared_activities a where a.id = new.id; -- Its kudos and comments go with it.
  end if;
  return null;
end;
$$;

/* Saves a report with a copy of what was reported. False when the caller can't see it.
   A report about a person also holds the last comments they left under the caller's sessions, even after a block. */
create or replace function private.save_report(about text, target uuid, why text, extra text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  person uuid;
  what text;
begin
  if about = 'person' then
    select p.user_id, concat_ws(', ', p.username, p.name) into person, what from public.people p
      where p.user_id = target and not exists (select 1 from public.blocks b where b.blocker_id = p.user_id and b.blocked_id = me);
    what := concat_ws(e'\n', what, (
      select string_agg(w.body, e'\n' order by w.written_at) from (
        select u.body, u.written_at from (
          select k.body, k.written_at from private.kept_comments k where k.owner_id = me and k.writer_id = target
          union all
          select c.body, c.created_at from public.comments c join public.shared_activities a on a.id = c.activity_id where a.user_id = me and c.user_id = target
        ) u order by u.written_at desc limit 20
      ) w));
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

-- Leaving Friends: the card goes, and with it follows, what was shared, kudos and comments.
create policy "Owners delete" on public.people for delete to authenticated using ((select auth.uid()) = user_id);
grant delete on public.people to authenticated;

revoke execute on function private.keep_comment() from public, anon, authenticated;
revoke execute on function private.limit_comments() from public, anon, authenticated;
revoke execute on function private.end_follow() from public, anon, authenticated;
