---
phase: 02
plan: 02
type: execute
wave: 1
depends_on: []
files_modified:
  - supabase/migrations/20260516000001_goal_contribution_earmarks.sql
autonomous: true
requirements: [D-05, D-06]
tags: [supabase, postgres, rls, goal-contributions, earmarks]
must_haves:
  truths:
    - "goal_contributions.sub_goal_id column exists, nullable, ON DELETE SET NULL"
    - "A helper view or RPC exposes sub-goal current_amount as sum of contributions where sub_goal_id matches"
    - "Existing goal_contributions RLS continues to apply unchanged (parent-goal-based)"
  artifacts:
    - path: "supabase/migrations/20260516000001_goal_contribution_earmarks.sql"
      provides: "sub_goal_id column on goal_contributions, idx, helper RPC for derived sub-goal totals"
      contains: "ADD COLUMN IF NOT EXISTS sub_goal_id"
  key_links:
    - from: "goal_contributions.sub_goal_id"
      to: "goals.id"
      via: "FK ON DELETE SET NULL (preserves history if sub-goal deleted)"
      pattern: "REFERENCES goals.id.*ON DELETE SET NULL"
---

<objective>
Add a nullable `sub_goal_id` column to `goal_contributions` so each contribution can optionally be earmarked to a sub-goal (D-05). Provide a SECURITY DEFINER RPC `get_sub_goal_progress(p_parent_goal_id)` that returns derived `current_amount` per sub-goal (D-06) — no triggers, no materialised columns, just SQL-on-read.

Purpose: Cheapest schema change preserving full contribution history. Sub-goal deletion does NOT lose contribution amounts (the row stays, sub_goal_id flips to NULL, money rolls back into "unallocated parent contribution").
Output: One migration file with column, index, and one helper RPC.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-CONTEXT.md
@supabase/migrations/20260409000000_shared_goals.sql

<interfaces>
Existing `goal_contributions` table (from 20260409000000_shared_goals.sql):
- `id uuid pk`, `goal_id uuid not null references goals(id) on delete cascade`
- `contributor_id uuid not null references profiles(id) on delete cascade`
- `amount numeric not null check (amount > 0)`, `note text`, `created_at timestamptz`
- Plus later additions: `notification_sent_at timestamptz` (from notification-claim migration), `source_amount`, `source_currency`, `exchange_rate` (from 20260503000000 multi-currency).

Existing RLS on `goal_contributions`: SELECT for own rows OR goal owner OR co-contributor; INSERT for contributor_id = auth.uid(). No UPDATE/DELETE policies. **No changes needed in this migration** — the new `sub_goal_id` column is gated by the existing parent-goal-based policies (a row's parent goal IS its `goal_id`, not the sub-goal).
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Create earmark schema + derived progress RPC</name>
  <files>supabase/migrations/20260516000001_goal_contribution_earmarks.sql</files>
  <action>
Create migration `supabase/migrations/20260516000001_goal_contribution_earmarks.sql` with the EXACT content below.

```sql
-- ============================================================================
-- Migration: Goal-contribution earmarks (Phase 02 D-05, D-06)
-- ============================================================================
--
-- Adds `sub_goal_id` to `goal_contributions` so each contribution can be
-- optionally earmarked to a sub-goal. `null` = unallocated parent contribution.
--
-- Sub-goal `current_amount` is DERIVED — never materialised. The RPC
-- `get_sub_goal_progress(p_parent_goal_id)` returns one row per sub-goal with
-- the summed earmarked amount.
--
-- Safe to re-run.
-- ============================================================================

ALTER TABLE goal_contributions
    ADD COLUMN IF NOT EXISTS sub_goal_id UUID
        REFERENCES goals(id) ON DELETE SET NULL;

COMMENT ON COLUMN goal_contributions.sub_goal_id IS
    'Optional earmark — when non-null, points to a sub-goal (goals row with '
    'parent_goal_id = this contribution''s goal_id). When the sub-goal is '
    'deleted, sub_goal_id is set to NULL and the contribution rolls back into '
    '"unallocated parent contribution". Phase 02 D-05.';

-- Fast lookup: "sum amounts earmarked to sub-goal X".
CREATE INDEX IF NOT EXISTS idx_goal_contributions_sub_goal_id
    ON goal_contributions (sub_goal_id)
    WHERE sub_goal_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- get_sub_goal_progress(p_parent_goal_id)
--
-- Returns one row per sub-goal of the given parent, with:
--   sub_goal_id            uuid
--   name                   text
--   target_amount          numeric  (advisory; may be null)
--   current_amount         numeric  (sum of goal_contributions.amount where
--                                    sub_goal_id = this sub-goal)
--
-- SECURITY DEFINER so the function can SELECT past RLS — callers who do not
-- have access to the parent goal will get an empty result because we filter
-- by parent ownership/membership inside the function.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION get_sub_goal_progress(p_parent_goal_id UUID)
RETURNS TABLE (
    sub_goal_id    UUID,
    name           TEXT,
    target_amount  NUMERIC,
    current_amount NUMERIC
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID := auth.uid();
    v_can_read BOOLEAN;
BEGIN
    -- Authorise: caller must be owner OR contributor of the parent goal.
    SELECT EXISTS (
        SELECT 1 FROM goals
        WHERE id = p_parent_goal_id
          AND (
              user_id = v_caller
              OR id IN (
                  SELECT goal_id FROM goal_contributors WHERE user_id = v_caller
              )
          )
    ) INTO v_can_read;

    IF NOT v_can_read THEN
        RETURN;  -- empty result; do not leak whether the goal exists
    END IF;

    RETURN QUERY
    SELECT
        g.id            AS sub_goal_id,
        g.name          AS name,
        g.target_amount AS target_amount,
        COALESCE(
            (SELECT SUM(gc.amount)
             FROM goal_contributions gc
             WHERE gc.sub_goal_id = g.id),
            0
        )::NUMERIC      AS current_amount
    FROM goals g
    WHERE g.parent_goal_id = p_parent_goal_id
    ORDER BY g.created_at ASC NULLS LAST, g.id ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION get_sub_goal_progress(UUID) TO authenticated;

COMMENT ON FUNCTION get_sub_goal_progress IS
    'Returns derived current_amount per sub-goal for a parent goal. Phase 02 D-06. '
    'SECURITY DEFINER + internal authorisation check (owner or contributor of '
    'parent). Empty result for callers without access.';
```
  </action>
  <verify>
    <automated>grep -q "ADD COLUMN IF NOT EXISTS sub_goal_id" supabase/migrations/20260516000001_goal_contribution_earmarks.sql &amp;&amp; grep -q "CREATE OR REPLACE FUNCTION get_sub_goal_progress" supabase/migrations/20260516000001_goal_contribution_earmarks.sql &amp;&amp; grep -q "GRANT EXECUTE ON FUNCTION get_sub_goal_progress" supabase/migrations/20260516000001_goal_contribution_earmarks.sql</automated>
  </verify>
  <done>Migration file exists with sub_goal_id column, idx_goal_contributions_sub_goal_id index, get_sub_goal_progress RPC (STABLE, SECURITY DEFINER, with internal authorisation check), and GRANT EXECUTE to authenticated.</done>
</task>

</tasks>

<verification>
- File exists at exact path.
- Migration contains: column, index, function, GRANT.
- RPC has internal `EXISTS` authorisation gate (defence-in-depth despite SECURITY DEFINER).
</verification>

<success_criteria>
- `grep -c "sub_goal_id\|get_sub_goal_progress" supabase/migrations/20260516000001_goal_contribution_earmarks.sql` returns ≥ 5.
- Migration applies cleanly after 02-01 (no ordering surprises — both touch different tables/columns).
</success_criteria>

<output>
After completion, create `.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-02-SUMMARY.md`.
</output>
