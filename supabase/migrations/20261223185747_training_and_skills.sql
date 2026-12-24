-- Phase 2: weights and rest on sets, the user's own exercises and tricks,
-- their own targets for skills, saved workouts and practice notes.
--
-- The same rules as the first migration: one owner per row, enforced here.
-- Practice videos have no table on purpose. They stay on the phone.

alter table public.training_sets
  add column weight_kg double precision check (weight_kg between 0 and 1000),
  add column rest_seconds integer check (rest_seconds between 0 and 86400);

create table public.exercises (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  title text not null check (char_length(title) between 1 and 60),
  category text not null check (char_length(category) <= 30),
  measure text not null check (measure in ('reps', 'hold', 'attempts', 'distance')),
  level integer not null default 0 check (level between 0 and 4),
  rule jsonb not null check (pg_column_size(rule) <= 2000),
  is_skill boolean not null default false,
  per_side boolean not null default false,
  weighted boolean not null default false,
  loads jsonb not null default '[]' check (pg_column_size(loads) <= 2000),
  how text not null default '' check (char_length(how) <= 2000)
);

create table public.skill_goals (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  step_id text not null check (char_length(step_id) <= 60),
  rule jsonb not null check (pg_column_size(rule) <= 2000)
);

create table public.workouts (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  title text not null check (char_length(title) between 1 and 60),
  plan jsonb not null default '[]' check (pg_column_size(plan) <= 20000)
);

create table public.notes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  step_id text not null check (char_length(step_id) <= 60),
  day date not null,
  body text not null check (char_length(body) between 1 and 2000)
);

do $$
declare
  t text;
begin
  foreach t in array array['exercises', 'skill_goals', 'workouts', 'notes'] loop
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
