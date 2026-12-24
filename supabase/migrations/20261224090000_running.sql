-- Running plans, weekly distance goals, monthly challenges and shoes.
-- Only what the user chose is stored. Progress, badges and shoe mileage are worked out on the phone from the saved runs.

create table public.shoes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 60),
  start_metres integer not null default 0 check (start_metres between 0 and 10000000),
  limit_metres integer not null check (limit_metres between 1000 and 10000000),
  worn_at timestamptz not null,
  retired_on date,
  unique (id, user_id)
);

-- The pair must belong to the same user. Removing a pair for good leaves its runs in place.
alter table public.training_sessions
  add column shoe_id uuid,
  add foreign key (shoe_id, user_id) references public.shoes (id, user_id) on delete set null (shoe_id);
create index training_sessions_shoe on public.training_sessions (shoe_id, user_id);

create table public.run_plans (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  race text not null check (race in ('5k', '10k', 'half')),
  started_on date not null,
  schedule jsonb not null check (jsonb_typeof(schedule) = 'array' and pg_column_size(schedule) <= 20000),
  ended_on date
);

create table public.distance_goals (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  from_day date not null,
  metres integer not null check (metres between 0 and 1000000)
);

create table public.run_challenges (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  month date not null,
  kind text not null check (kind in ('distance', 'runs', 'longest')),
  target integer not null check (target between 1 and 10000000)
);

do $$
declare
  t text;
begin
  foreach t in array array['shoes', 'run_plans', 'distance_goals', 'run_challenges'] loop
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
