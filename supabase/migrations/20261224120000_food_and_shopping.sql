-- Your own foods and prices, planned meals and shopping ticks.
-- Same rules as the other tables: every row belongs to one user, and only that user can read or change it.

create table public.own_foods (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 80),
  serving text not null default '1 serving' check (char_length(serving) <= 60),
  slots jsonb not null default '[]',
  portions double precision not null default 1 check (portions > 0 and portions <= 50),
  -- Empty for a recipe, because its numbers follow from its ingredients.
  kcal double precision check (kcal between 0 and 20000),
  protein double precision check (protein between 0 and 2000),
  carbs double precision check (carbs between 0 and 5000),
  fat double precision check (fat between 0 and 2000),
  price double precision check (price between 0 and 100000),
  recipe jsonb not null default '[]' check (pg_column_size(recipe) <= 16384)
);

create table public.food_prices (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  ingredient_id text not null check (char_length(ingredient_id) <= 60),
  pack double precision not null check (pack > 0 and pack <= 100000),
  price double precision not null check (price between 0 and 100000)
);

create table public.planned_meals (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  day date not null,
  meal text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  food_id text not null check (char_length(food_id) <= 60),
  servings double precision not null default 1 check (servings > 0 and servings <= 20)
);

create table public.shopping_marks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  ingredient_id text not null check (char_length(ingredient_id) <= 60),
  state text not null check (state in ('have', 'bought'))
);

do $$
declare
  t text;
begin
  foreach t in array array['own_foods', 'food_prices', 'planned_meals', 'shopping_marks'] loop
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
