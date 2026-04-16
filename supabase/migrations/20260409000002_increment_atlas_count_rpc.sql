-- Atomic increment for atlas_messages_this_month.
-- Replaces the client-side read-modify-write to eliminate race conditions
-- and make network retries safe (Postgres does the addition server-side).
create or replace function increment_atlas_count(user_id uuid)
returns void
language sql
security definer
as $$
  update profiles
  set atlas_messages_this_month = coalesce(atlas_messages_this_month, 0) + 1
  where id = user_id;
$$;
