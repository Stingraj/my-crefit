-- Challenges over several days, tasks ticked by hand, and what Mo wears.
-- Only what the user chose and ticked is stored. Which day someone is on, restarts and achievements are worked out on the phone.

alter table public.profiles
  add column mo_wears jsonb not null default '[]' check (jsonb_typeof(mo_wears) = 'array' and pg_column_size(mo_wears) <= 2000);

create table public.day_challenges (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  title text not null check (char_length(title) between 1 and 60),
  days integer not null check (days between 3 and 365),
  rule text not null check (rule in ('carry', 'restart')),
  tasks jsonb not null check (jsonb_typeof(tasks) = 'array' and pg_column_size(tasks) <= 8000),
  started_on date not null,
  ended_on date,
  unique (id, user_id)
);

create table public.challenge_ticks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  challenge_id uuid not null,
  day date not null,
  task_id text not null check (char_length(task_id) between 1 and 40),
  -- The challenge must belong to the same user.
  foreign key (challenge_id, user_id) references public.day_challenges (id, user_id) on delete cascade
);
create index challenge_ticks_challenge on public.challenge_ticks (challenge_id, user_id);

do $$
declare
  t text;
begin
  foreach t in array array['day_challenges', 'challenge_ticks'] loop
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
