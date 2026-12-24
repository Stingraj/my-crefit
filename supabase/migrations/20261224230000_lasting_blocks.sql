-- A block and a no belong to the account, not to its card in Friends.
-- Before, someone who was blocked could leave Friends, come back with a new card and ask again.

alter table public.blocks
  drop constraint blocks_blocked_id_fkey,
  add constraint blocks_blocked_id_fkey foreign key (blocked_id) references auth.users (id) on delete cascade;

alter table private.declined
  drop constraint declined_follower_id_fkey,
  drop constraint declined_followed_id_fkey,
  add constraint declined_follower_id_fkey foreign key (follower_id) references auth.users (id) on delete cascade,
  add constraint declined_followed_id_fkey foreign key (followed_id) references auth.users (id) on delete cascade;
