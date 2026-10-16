-- NOT APPLIED YET. Apply by NAME through MCP apply_migration (name: stash_pet_founder),
-- AFTER stash_pet (20261016120000). Never `supabase db push`.
--
-- The founder's set: a jacket, a cap, shades with falling code and a glitching
-- code-rain face, which only the founder has (stash-pet/scene.js draws them; lib/stashPet/catalog.ts marks them
-- `founder`).
--
-- How it stays one person's:
--   * the four catalogue rows are INACTIVE and priced at the ceiling, so
--     stash_pet_buy() refuses them ('unknown_item' — it only sells active rows)
--     and the app's price list (active rows only) never offers them;
--   * stash_pet_set_look() only lets a paid piece through when the user owns it,
--     and clients cannot write stash_pet_items;
--   * so the only way to wear them is the ownership row below, written here for
--     the founder's own accounts. The app lists founder pieces only once owned.
-- No ledger row: nothing was spent.
--
-- Rollback:
--   delete from public.stash_pet_items where item_key in ('top:founderjacket', 'hat:foundercap', 'glasses:foundershades', 'face:matrix');
--   delete from public.stash_pet_catalog where item_key in ('top:founderjacket', 'hat:foundercap', 'glasses:foundershades', 'face:matrix');

insert into public.stash_pet_catalog (item_key, price, min_stage, active) values
  ('top:founderjacket', 100000, 'kid', false),
  ('hat:foundercap', 100000, 'baby', false),
  ('glasses:foundershades', 100000, 'baby', false),
  ('face:matrix', 100000, 'baby', false)
on conflict (item_key) do update set price = excluded.price, min_stage = excluded.min_stage, active = false;

-- The founder's sign-in emails (both are the founder's own accounts).
insert into public.stash_pet_items (user_id, item_key, price_paid)
select u.id, k.item_key, 0
from auth.users u
cross join (values ('top:founderjacket'), ('hat:foundercap'), ('glasses:foundershades'), ('face:matrix')) as k (item_key)
where lower(u.email) in ('muhammad.u@astraai.co.uk', 'matrixm.u123@gmail.com')
on conflict (user_id, item_key) do nothing;
