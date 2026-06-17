-- Add the source row id to the user_activity_feed view.
--
-- The view UNION-ed transactions/pots/goals but exposed no `id`, so every
-- feed row built from it had `id = undefined`. That (a) produced a React
-- "each child needs a unique key" warning in the activity feed and (b) made
-- it impossible to edit/delete a feed transaction by id. The id is appended
-- LAST so CREATE OR REPLACE stays valid (existing columns keep their order).
CREATE OR REPLACE VIEW public.user_activity_feed AS
 SELECT transactions.user_id,
    transactions.amount,
    transactions.merchant AS description,
    transactions.category,
    transactions.created_at,
    'transaction'::text AS type,
    transactions.id
   FROM transactions
UNION ALL
 SELECT pots.user_id,
    pots.amount_locked AS amount,
    'Moved to Pot: '::text || pots.name AS description,
    'Savings'::text AS category,
    pots.created_at,
    'pot'::text AS type,
    pots.id
   FROM pots
UNION ALL
 SELECT goals.user_id,
    goals.current_amount AS amount,
    'Saved for Goal: '::text || goals.name AS description,
    'Goal'::text AS category,
    goals.created_at,
    'goal'::text AS type,
    goals.id
   FROM goals;
