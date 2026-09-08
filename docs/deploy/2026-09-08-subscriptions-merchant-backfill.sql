-- STAGED 2026-09-08 — run in the Supabase SQL editor after review. Data fix, not schema.
--
-- Bills & Subscriptions showed blank rows: three live subscriptions had `name`
-- set but `merchant` NULL (Rent £520, giffgaff £10, Amazon Prime Student £4.49).
-- The client now falls back merchant → name at read time, so this is belt and
-- braces: it makes the identity column consistent for the places that key on
-- merchant (audit card, billing idempotency, carousel edit).
--
-- Preview first:
--   select id, name, merchant from subscriptions
--    where coalesce(trim(merchant),'') = '' and coalesce(trim(name),'') <> '';
-- Expected: 3 rows (as of 2026-09-08).

update public.subscriptions
   set merchant = trim(name)
 where coalesce(trim(merchant), '') = ''
   and coalesce(trim(name), '') <> '';
