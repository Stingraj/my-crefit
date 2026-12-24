-- Combos are exercises made of other exercises. Official records are typed in by the user.
-- Parts can be built-in exercises, which only the app knows, so they are plain ids.

alter table public.exercises
  add column parts jsonb not null default '[]' check (jsonb_typeof(parts) = 'array' and pg_column_size(parts) <= 2000),
  add column style text check (style in ('together', 'row'));

create table public.official_records (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  title text not null check (char_length(title) between 1 and 80),
  scope text not null check (scope in ('national', 'world', 'other')),
  organisation text not null default '' check (char_length(organisation) <= 80),
  status text not null check (status in ('goal', 'held', 'past')),
  step_id text check (char_length(step_id) <= 60),
  unit text not null check (unit in ('count', 'seconds', 'metres', 'kg', 'kmh')),
  value double precision not null check (value > 0 and value <= 1000000000),
  lower_wins boolean not null default false,
  beat double precision check (beat > 0 and beat <= 1000000000),
  day date,
  note text not null default '' check (char_length(note) <= 2000),
  ready jsonb not null default '[]' check (jsonb_typeof(ready) = 'array' and pg_column_size(ready) <= 2000)
);

alter table public.official_records enable row level security;
create index official_records_sync on public.official_records (user_id, synced_at);
create trigger keep_newest before insert or update on public.official_records for each row execute function public.keep_newest();
create policy "Owners read" on public.official_records for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners add" on public.official_records for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owners change" on public.official_records for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners delete" on public.official_records for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.official_records from anon, authenticated;
grant select, insert, update, delete on public.official_records to authenticated;
