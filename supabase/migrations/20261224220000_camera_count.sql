-- What the camera counted in a set: reps, or seconds of a hold. Null for sets typed in by hand.
-- Only this number leaves the phone. Pictures and joints never do. The rules of training_sets already keep it private.
alter table public.training_sets
  add column camera_count integer check (camera_count between 0 and 100000);
