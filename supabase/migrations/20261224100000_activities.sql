-- Recorded runs, walks, rides and skate sessions: the totals only. The route never leaves the phone.
-- Same rules as the other tables: every row belongs to one user, and only that user can read or change it.

create table public.activities (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  synced_at timestamptz not null default now(),
  day date not null,
  sport text not null check (sport in ('run', 'walk', 'ride', 'skate')),
  auto_pause boolean not null default true,
  started_at timestamptz not null,
  finished_at timestamptz,
  metres integer not null default 0 check (metres between 0 and 5000000),
  moving_seconds integer not null default 0 check (moving_seconds between 0 and 1000000),
  lost_seconds integer not null default 0 check (lost_seconds between 0 and 10000000)
);

alter table public.activities enable row level security;
create index activities_sync on public.activities (user_id, synced_at);
create trigger keep_newest before insert or update on public.activities for each row execute function public.keep_newest();
create policy "Owners read" on public.activities for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners add" on public.activities for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owners change" on public.activities for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owners delete" on public.activities for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.activities from anon, authenticated;
grant select, insert, update, delete on public.activities to authenticated;
