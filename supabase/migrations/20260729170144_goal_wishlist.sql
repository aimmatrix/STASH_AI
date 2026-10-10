-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260729170144; name goal_wishlist; statements array length 1, joined with newlines

-- Wishlist — "I want a £500 watch by September".
--
-- A wishlist item IS a target. It has a name, a price, a deadline and a
-- priority, which is exactly `goals` (name, target_amount, target_date,
-- priority). So this migration adds NO table and NO money rails: it widens the
-- `kind` domain that 20260728150000_goal_events.sql opened, and adds one
-- nullable text column for the thing a savings goal never needed — a note about
-- WHAT the user actually wants ("42mm, leather strap, second-hand fine").
--
-- NO `price` COLUMN. The price is `target_amount`. A wishlist item whose price
-- and target disagreed would immediately raise "which one does the progress bar
-- track?" and give two answers to it — the same trap the events migration
-- avoided by refusing a second date column.
--
-- NO `image_url` COLUMN. v1 has no product catalogue and no image source, so
-- the column would ship empty and become the kind of speculative schema that
-- later blocks a real design. `emoji` already carries the visual identity every
-- other goal uses.
--
-- Why `kind` and not merely "a dated goal": 20260728150000 established that the
-- date UI keys off `target_date` (lib/goalEvents.isDatedGoal), leaving `kind`
-- for genuine user INTENT that a date cannot express. A wishlist item is
-- exactly that — the user is saving for a THING they intend to buy, not topping
-- up an open-ended pot — and that intent is what the reality check, the AI
-- price-band suggestion and the Atlas handoff all key off.

-- ── 1. Widen goals.kind to include 'wishlist' ────────────────────────────────
--
-- 20260728150000 created this constraint inline via ADD COLUMN ... CHECK, so
-- Postgres auto-named it `goals_kind_check`. Dropping by that name and adding
-- an explicitly-named replacement makes the next widening (there will be one) a
-- two-line change rather than another name-archaeology exercise.
--
-- Both DROPs are `if exists` so this migration is safe to run against a database
-- where 20260728150000 has already been applied AND against one where an
-- earlier attempt got part-way.

alter table public.goals
    drop constraint if exists goals_kind_check;

alter table public.goals
    drop constraint if exists goals_kind_allowed;

alter table public.goals
    add constraint goals_kind_allowed
        check (kind in ('goal', 'event', 'wishlist'));

comment on column public.goals.kind is
    '''goal'' (default), ''event'' or ''wishlist''. An event is a dated goal with '
    'event framing (countdown, per-week gap, calendar marker). A wishlist item is '
    'a dated goal for a THING the user intends to buy, and carries item_note. All '
    'three run on identical money rails — contribute, withdraw, share, priority.';

-- The wishlist list query is "my wants, soonest deadline first", mirroring the
-- events index rather than inventing a different access pattern.
create index if not exists goals_user_wishlist_date_idx
    on public.goals (user_id, target_date)
    where kind = 'wishlist' and parent_goal_id is null;

-- ── 2. goals.item_note ───────────────────────────────────────────────────────
--
-- What the user wants, in their words. Feeds the AI price-band prompt and the
-- Atlas handoff seed; never parsed, never used for money math.

alter table public.goals
    add column if not exists item_note text;

comment on column public.goals.item_note is
    'Free-text description of the wanted item on a kind=''wishlist'' goal '
    '("42mm, leather strap, second-hand fine"). Feeds the AI price-band prompt '
    'and the Atlas discussion seed. Never parsed and never used in money math.';

-- Column-level grant per this project's standing rule for client-writable
-- columns. Strictly belt-and-braces here: `goals` already carries a TABLE-level
-- UPDATE grant for `authenticated` (verified when 20260728123000 added
-- `priority`, and relied on again by 20260728150000), which already covers every
-- column including this one. Stated explicitly so the rule is visibly satisfied
-- at review time instead of requiring a reader to go re-derive the table grant.
grant update (item_note) on public.goals to authenticated;
