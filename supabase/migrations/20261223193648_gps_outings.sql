-- Phase 3: what a GPS run or skate session adds up to.
--
-- There is no table for routes on purpose. Where someone was stays on their phone.
-- A row has the same id as its set in training_sets.

create table public.outings (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  session_id uuid not null,
  kind text not null check (kind in ('run', 'skate')),
  metres integer not null check (metres >= 0),
  seconds integer not null check (seconds >= 0),
  climb integer check (climb >= 0),
  top_speed double precision check (top_speed between 0 and 100),
  splits jsonb not null default '[]' check (pg_column_size(splits) <= 20000),
  efforts jsonb not null default '{}' check (pg_column_size(efforts) <= 2000),
  lost_seconds integer not null default 0 check (lost_seconds >= 0),
  foreign key (session_id, user_id) references public.training_sessions (id, user_id) on delete cascade
);

create index outings_parent on public.outings (session_id, user_id);
create index outings_sync on public.outings (user_id, synced_at);
alter table public.outings enable row level security;
create trigger keep_newest before insert or update on public.outings for each row execute function public.keep_newest();
create policy "Owners read" on public.outings for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners add" on public.outings for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owners change" on public.outings for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners delete" on public.outings for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.outings from anon, authenticated;
grant select, insert, update, delete on public.outings to authenticated;
