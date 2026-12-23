-- The daily coach: sleep, food, weight and chat.
-- Same rules as the first tables: every row belongs to one user, and only that user can read or change it.

alter table public.profiles
  add column height_cm integer check (height_cm between 80 and 250),
  add column birth_year integer check (birth_year between 1900 and 2100),
  add column sex text check (sex in ('female', 'male')),
  add column food_goal text not null default 'maintain' check (food_goal in ('lose', 'maintain', 'gain')),
  add column coach_name text not null default 'Mo' check (char_length(coach_name) between 1 and 20),
  add column sleep_goal_min integer not null default 480 check (sleep_goal_min between 240 and 720),
  add column wake_time text not null default '07:00' check (wake_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

alter table public.training_sets add column kg double precision check (kg between 0 and 999);

create table public.sleep_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  day date not null,
  bed_time text not null check (bed_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  wake_time text not null check (wake_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  quality integer not null check (quality between 1 and 4)
);

create table public.meal_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  day date not null,
  meal text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  food_id text check (char_length(food_id) <= 60),
  name text not null check (char_length(name) <= 80),
  servings double precision not null default 1 check (servings > 0 and servings <= 20),
  kcal integer not null check (kcal between 0 and 20000),
  protein double precision not null default 0 check (protein between 0 and 2000),
  carbs double precision not null default 0 check (carbs between 0 and 5000),
  fat double precision not null default 0 check (fat between 0 and 2000)
);

create table public.weight_logs (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  day date not null,
  kg double precision not null check (kg between 20 and 400)
);

create table public.chat_messages (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  role text not null check (role in ('user', 'coach')),
  body text not null check (char_length(body) <= 4000),
  card jsonb,
  source text not null default 'rules' check (source in ('rules', 'ai'))
);

-- How many AI answers someone asked for each day. Only the server writes it.
create table private.coach_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  asked integer not null default 0,
  primary key (user_id, day)
);

do $$
declare
  t text;
begin
  foreach t in array array['sleep_logs', 'meal_logs', 'weight_logs', 'chat_messages'] loop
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

-- Counts one question and says whether it is still within the daily limit.
-- It only ever counts for the caller, so nobody can use up someone else's questions.
create function private.count_coach_question(daily_limit integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  used integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  insert into private.coach_usage as u (user_id, asked) values ((select auth.uid()), 1)
    on conflict (user_id, day) do update set asked = u.asked + 1
    returning u.asked into used;
  return used <= daily_limit;
end;
$$;
revoke execute on function private.count_coach_question(integer) from public, anon;
grant execute on function private.count_coach_question(integer) to authenticated;

create function public.ask_coach_allowed() returns boolean
language sql security invoker set search_path = '' as $$ select private.count_coach_question(40); $$;
revoke execute on function public.ask_coach_allowed() from public, anon;
grant execute on function public.ask_coach_allowed() to authenticated;
