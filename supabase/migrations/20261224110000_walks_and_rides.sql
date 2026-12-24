-- Walks and bike rides are recorded like runs and skates.

alter table public.outings drop constraint outings_kind_check;
alter table public.outings add constraint outings_kind_check check (kind in ('run', 'walk', 'ride', 'skate'));
