---
phase: 02
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - supabase/migrations/20260516000000_sub_goals_schema.sql
autonomous: true
requirements: [D-01, D-03, D-04]
tags: [supabase, postgres, rls, goals, sub-goals]
must_haves:
  truths:
    - "goals.parent_goal_id column exists and self-references goals(id) on delete cascade"
    - "A check constraint prevents sub-goals from having their own sub-goals (single-level nesting)"
    - "Existing goals SELECT/UPDATE/DELETE RLS policies cover sub-goal rows transparently via parent_goal_id"
  artifacts:
    - path: "supabase/migrations/20260516000000_sub_goals_schema.sql"
      provides: "parent_goal_id column, index, single-level nesting check, helper comments"
      contains: "ADD COLUMN IF NOT EXISTS parent_goal_id"
  key_links:
    - from: "goals.parent_goal_id"
      to: "goals.id"
      via: "self-referencing FK with ON DELETE CASCADE"
      pattern: "REFERENCES goals.id.*ON DELETE CASCADE"
---

<objective>
Add a self-referencing `parent_goal_id` column to the existing `goals` table so sub-goals can live as rows on the same table. Sub-goals inherit ALL existing RLS, contribution, withdrawal, payout, invite, and realtime machinery via the parent. Enforce single-level nesting (no sub-sub-goals) with a check constraint.

Purpose: Cheapest schema change that reuses every existing goal subsystem (D-01). Avoids duplicating tables, policies, and RPCs.
Output: One migration file. No data migration required — `parent_goal_id` is nullable; all existing rows remain valid parents.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-CONTEXT.md
@supabase/migrations/20260409000000_shared_goals.sql

<interfaces>
Existing `goals` table (from prior migrations) — assumed columns relevant here:
- `id uuid primary key`
- `user_id uuid references profiles(id)` — owner
- `is_shared boolean not null default false`
- `name text`, `emoji text`, `target_amount numeric`, `current_amount numeric`, `currency_code text`
- `invite_code text unique`, `share_history_start_at timestamptz`

Existing goals RLS policies (already in place from 20260417000000_fix_goals_rls_recursion.sql and predecessors): SELECT for owner OR contributor; INSERT/UPDATE/DELETE for owner. These policies make NO assumption about parent_goal_id — sub-goal rows are automatically gated by the same `user_id = auth.uid()` plus shared-membership clauses. **No RLS changes needed in this migration.**
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Create sub-goals schema migration</name>
  <files>supabase/migrations/20260516000000_sub_goals_schema.sql</files>
  <action>
Create a new migration file `supabase/migrations/20260516000000_sub_goals_schema.sql` with the EXACT content below.

```sql
-- ============================================================================
-- Migration: Sub-goals schema (Phase 02 D-01, D-03, D-04)
-- ============================================================================
--
-- Adds a self-referencing `parent_goal_id` column to `goals` so sub-goals can
-- live on the same table. Sub-goals inherit all RLS, contribution, withdrawal,
-- payout, invite, and realtime machinery from the parent.
--
-- Constraints enforced here:
--   1. parent_goal_id references goals(id) ON DELETE CASCADE — deleting a
--      parent removes all sub-goals.
--   2. Single-level nesting only (no sub-sub-goals) via the
--      `chk_goals_no_grand_children` check constraint.
--
-- Safe to re-run: all DDL uses IF NOT EXISTS / IF EXISTS guards.
-- ============================================================================

ALTER TABLE goals
    ADD COLUMN IF NOT EXISTS parent_goal_id UUID
        REFERENCES goals(id) ON DELETE CASCADE;

COMMENT ON COLUMN goals.parent_goal_id IS
    'When non-null, this row is a SUB-GOAL whose parent is the referenced goal. '
    'Sub-goals are flexible earmarks — their target_amount is advisory and does '
    'not have to sum to the parent target (Phase 02 D-02). Sub-goals inherit '
    'access from the parent via the existing goals RLS policies (owner or '
    'contributor of the parent can see/edit). Sub-goals MUST NOT have their own '
    'sub-goals (enforced by chk_goals_no_grand_children).';

-- Fast lookup: "list the sub-goals of parent X".
CREATE INDEX IF NOT EXISTS idx_goals_parent_goal_id
    ON goals (parent_goal_id)
    WHERE parent_goal_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- Single-level nesting check.
--
-- A row may only set parent_goal_id to a goal that is ITSELF a top-level goal
-- (i.e. whose parent_goal_id is NULL). Enforced via a trigger because CHECK
-- constraints cannot reference other rows.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION enforce_single_level_sub_goals()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_parent_parent_id UUID;
BEGIN
    -- Nothing to check if this row is a top-level goal.
    IF NEW.parent_goal_id IS NULL THEN
        RETURN NEW;
    END IF;

    -- Disallow self-reference.
    IF NEW.parent_goal_id = NEW.id THEN
        RAISE EXCEPTION 'A goal cannot be its own parent (id=%).', NEW.id
            USING ERRCODE = 'check_violation';
    END IF;

    -- Look up the parent row's parent_goal_id.
    SELECT parent_goal_id INTO v_parent_parent_id
    FROM goals
    WHERE id = NEW.parent_goal_id;

    IF v_parent_parent_id IS NOT NULL THEN
        RAISE EXCEPTION
            'Sub-goals cannot have their own sub-goals. Parent goal % is itself a sub-goal.',
            NEW.parent_goal_id
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_goals_single_level_sub_goals ON goals;

CREATE TRIGGER trg_goals_single_level_sub_goals
    BEFORE INSERT OR UPDATE OF parent_goal_id ON goals
    FOR EACH ROW
    EXECUTE FUNCTION enforce_single_level_sub_goals();

COMMENT ON FUNCTION enforce_single_level_sub_goals IS
    'Enforces Phase 02 D-04: a sub-goal (parent_goal_id IS NOT NULL) cannot '
    'itself have sub-goals. Raises check_violation on attempt to nest two levels.';
```
  </action>
  <verify>
    <automated>grep -q "ADD COLUMN IF NOT EXISTS parent_goal_id" supabase/migrations/20260516000000_sub_goals_schema.sql &amp;&amp; grep -q "enforce_single_level_sub_goals" supabase/migrations/20260516000000_sub_goals_schema.sql &amp;&amp; grep -q "trg_goals_single_level_sub_goals" supabase/migrations/20260516000000_sub_goals_schema.sql</automated>
  </verify>
  <done>Migration file exists with parent_goal_id column, idx_goals_parent_goal_id index, enforce_single_level_sub_goals function, and trg_goals_single_level_sub_goals trigger. No RLS changes (sub-goals inherit existing goals policies).</done>
</task>

</tasks>

<verification>
- Migration file exists at the exact path.
- All four guards present: column, index, function, trigger.
- No changes to existing RLS policies (verified by grep — no `CREATE POLICY` or `DROP POLICY` in this file).
</verification>

<success_criteria>
- `grep -c "parent_goal_id" supabase/migrations/20260516000000_sub_goals_schema.sql` returns ≥ 4.
- File can be applied with `supabase db push` (manual confirmation in execute phase).
</success_criteria>

<output>
After completion, create `.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-01-SUMMARY.md` summarising the schema change.
</output>
