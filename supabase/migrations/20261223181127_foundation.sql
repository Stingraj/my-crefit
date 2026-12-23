-- MOTION foundation: one table per kind of personal record.
--
-- Every row belongs to one user and only that user can read or change it.
-- Rows are made on the phone, so ids and timestamps come from the client.
-- `synced_at` is set here, by the server, and is what other phones ask for:
-- it does not depend on any phone's clock.

create table public.profiles (
  id uuid primary key,
  user_id uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  name text not null default '' check (char_length(name) <= 80),
  goals jsonb not null default '[]',
  experience text not null default 'new' check (experience in ('new', 'some', 'regular')),
  minutes_per_day integer not null default 30 check (minutes_per_day between 5 and 300),
  days_per_week integer not null default 3 check (days_per_week between 1 and 7),
  equipment jsonb not null default '[]',
  diet text not null default 'vegetarian' check (diet in ('vegetarian', 'vegan', 'eggs', 'non_vegetarian')),
  food_budget_inr integer check (food_budget_inr between 1 and 100000),
  pain_areas jsonb not null default '[]',
  medical_flag boolean not null default false,
  water_target_ml integer not null default 2500 check (water_target_ml between 250 and 10000),
  skill_names jsonb not null default '{}',
  onboarded_at timestamptz
);

create table public.body_checks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  day date not null,
  finished_at timestamptz,
  unique (id, user_id)
);

create table public.body_check_results (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  body_check_id uuid not null,
  test text not null check (char_length(test) <= 40),
  value double precision,
  pain boolean not null default false,
  -- The parent must belong to the same user, so nobody can attach rows to someone else's check.
  foreign key (body_check_id, user_id) references public.body_checks (id, user_id) on delete cascade
);

create table public.training_sessions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  day date not null,
  title text not null check (char_length(title) <= 200),
  plan jsonb not null default '[]',
  started_at timestamptz not null,
  finished_at timestamptz,
  feeling text check (char_length(feeling) <= 40),
  unique (id, user_id)
);

create table public.training_sets (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  session_id uuid not null,
  step_id text not null check (char_length(step_id) <= 60),
  position integer not null,
  day date not null,
  reps integer check (reps >= 0),
  seconds integer check (seconds >= 0),
  metres integer check (metres >= 0),
  attempts integer check (attempts >= 0),
  successes integer check (successes >= 0 and successes <= attempts),
  foreign key (session_id, user_id) references public.training_sessions (id, user_id) on delete cascade
);

create table public.water_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  day date not null,
  ml integer not null check (ml between 1 and 5000)
);

create index body_check_results_parent on public.body_check_results (body_check_id, user_id);
create index training_sets_parent on public.training_sets (session_id, user_id);

-- Keep the newest copy when two phones changed the same row, and stamp the server time.
create function public.keep_newest() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null; -- An older copy arrived late. Leave the row alone.
  end if;
  new.synced_at := clock_timestamp();
  return new;
end;
$$;
revoke execute on function public.keep_newest() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'body_checks', 'body_check_results', 'training_sessions', 'training_sets', 'water_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create index %I on public.%I (user_id, synced_at)', t || '_sync', t);
    execute format('create trigger keep_newest before insert or update on public.%I for each row execute function public.keep_newest()', t);
    execute format('create policy "Owners read" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "Owners add" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "Owners change" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "Owners delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;

-- Deleting an account removes the login and, through the foreign keys, every row above.
-- The privileged part lives in a schema the API does not expose and only ever acts on the caller.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create function private.delete_current_user() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  delete from auth.users where id = (select auth.uid());
end;
$$;
revoke execute on function private.delete_current_user() from public, anon;
grant execute on function private.delete_current_user() to authenticated;

create function public.delete_my_account() returns void
language sql security invoker set search_path = '' as $$ select private.delete_current_user(); $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
