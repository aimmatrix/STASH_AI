-- STAGED 2026-08-24 — NOT YET APPLIED. Apply before (or with) the EAS build
-- that ships the exclude-from-budget toggle; the client degrades gracefully
-- until then (missing-column writes retry without the flag, reads treat the
-- absent column as false).
--
-- "Exclude a transaction from budgets while keeping it visible" is one of the
-- three switching blockers named unprompted in r/UKPersonalFinance
-- (docs/STUDENT_RESEARCH_AND_STRATEGY_2026-08-24.md §5.2 / §8.3): the row
-- stays in the feed and exports, but leaves every spend/income aggregate.
-- Client chokepoint: lib/transactionFilters.ts (isCountableSpend /
-- isCountableIncome). Server-side aggregators (cashflow-summary, drift,
-- familyLimits, challengeEval, runwayMath, personality) carry duplicated
-- predicates and need the same skip in a follow-up sweep — tracked in
-- OVERNIGHT_REPORT.md.

ALTER TABLE public.transactions
    ADD COLUMN IF NOT EXISTS exclude_from_budget boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.transactions.exclude_from_budget IS
    'User keeps this row visible but out of budget/spend/income math (lib/transactionFilters).';

-- transactions has table-level grants for authenticated (no column-level
-- grants — unlike profiles), so no GRANT is needed for the client to read or
-- write the new column.

-- user_activity_feed selects an explicit column list, so the view must be
-- replaced to expose the flag. New column appended LAST — client readers
-- rely on the existing order (see 20260617000000 / 20260818130000, which
-- state the same constraint). Pots/goals branches have no such concept →
-- constant false.
--
-- NOTE before applying: repo migrations drift from live — diff this SELECT
-- against the live definition (supabase db pull or the dashboard) and fold in
-- any live-only columns rather than clobbering them.
CREATE OR REPLACE VIEW public.user_activity_feed AS
 SELECT transactions.user_id,
    transactions.amount,
    transactions.merchant AS description,
    transactions.category,
    transactions.created_at,
    'transaction'::text AS type,
    transactions.id,
    transactions.recorded_at,
    transactions.exclude_from_budget
   FROM public.transactions
UNION ALL
 SELECT pots.user_id,
    pots.amount_locked AS amount,
    'Moved to Pot: '::text || pots.name AS description,
    'Savings'::text AS category,
    pots.created_at,
    'pot'::text AS type,
    pots.id,
    pots.created_at AS recorded_at,
    false AS exclude_from_budget
   FROM public.pots
UNION ALL
 SELECT goals.user_id,
    goals.current_amount AS amount,
    'Saved for Goal: '::text || goals.name AS description,
    'Goal'::text AS category,
    goals.created_at,
    'goal'::text AS type,
    goals.id,
    goals.created_at AS recorded_at,
    false AS exclude_from_budget
   FROM public.goals;

-- CREATE OR REPLACE resets view options. Restore the RLS boundary in the same
-- migration (see 20260706090000_restore_activity_feed_security_invoker.sql —
-- this regression has bitten before).
ALTER VIEW public.user_activity_feed SET (security_invoker = true);
REVOKE ALL ON public.user_activity_feed FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
    ON public.user_activity_feed FROM authenticated;
