-- ============================================================================
-- Migration: Fix RLS Gaps
-- Identified by full audit of all prior migrations on 2026-03-07.
--
-- Changes made:
--   1. security_logs  — Table existed via Dashboard with a different schema.
--                       Normalise to canonical schema (rename action→event_type,
--                       add metadata/ip_address, enforce NOT NULL + FK on user_id),
--                       then enable RLS with INSERT-only policy for users.
--   2. recurring_payments — Recreate UPDATE policy WITH CHECK so a user
--                           cannot change user_id on update.
--   3. category_budgets   — Same: add WITH CHECK to UPDATE policy.
--   4. goals              — Already has RLS + ALL policy via Dashboard; add
--                           granular named policies as defence-in-depth (guarded
--                           IF NOT EXISTS so the ALL policy is never disturbed).
--
-- Safe to re-run: all CREATE/ALTER statements are idempotent (IF NOT EXISTS,
-- IF EXISTS guards, or ADD COLUMN IF NOT EXISTS).
-- Does NOT drop or modify any correct policies.
-- ============================================================================


-- ============================================================================
-- 1. security_logs
--    Table was created manually via Dashboard with a minimal schema.
--    We normalise it to the canonical design and apply RLS.
-- ============================================================================

-- 1a. Rename the existing `action` column to `event_type` to match our schema.
--     Guarded: only rename if `action` still exists (idempotent re-runs).
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name   = 'security_logs'
          AND column_name  = 'action'
    ) THEN
        ALTER TABLE security_logs RENAME COLUMN action TO event_type;
        RAISE NOTICE 'security_logs: renamed column action → event_type';
    ELSE
        RAISE NOTICE 'security_logs: column action not found (already renamed or new table) — skipping rename';
    END IF;
END;
$$;

-- 1b. Enforce NOT NULL on user_id (safe — table was empty).
ALTER TABLE security_logs
    ALTER COLUMN user_id SET NOT NULL;

-- 1c. Add FK to profiles if it doesn't already exist.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM   information_schema.table_constraints tc
        JOIN   information_schema.key_column_usage  kcu
               ON tc.constraint_name = kcu.constraint_name
              AND tc.table_schema    = kcu.table_schema
        WHERE  tc.table_schema   = 'public'
          AND  tc.table_name     = 'security_logs'
          AND  tc.constraint_type = 'FOREIGN KEY'
          AND  kcu.column_name   = 'user_id'
    ) THEN
        ALTER TABLE security_logs
            ADD CONSTRAINT security_logs_user_id_fkey
            FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
        RAISE NOTICE 'security_logs: FK to profiles added';
    ELSE
        RAISE NOTICE 'security_logs: FK to profiles already exists — skipping';
    END IF;
END;
$$;

-- 1d. Add missing columns (idempotent via IF NOT EXISTS).
ALTER TABLE security_logs
    ADD COLUMN IF NOT EXISTS metadata   JSONB       NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS ip_address TEXT;

-- 1e. Table + column comments.
COMMENT ON TABLE  security_logs             IS 'Append-only audit log of security-relevant events. Users can INSERT; SELECT is restricted to service_role / admin.';
COMMENT ON COLUMN security_logs.event_type  IS 'Short identifier for the event, e.g. login_success, login_failure, pin_locked.';
COMMENT ON COLUMN security_logs.metadata    IS 'Arbitrary structured context for the event (device, OS, etc.).';

-- 1f. Indexes.
CREATE INDEX IF NOT EXISTS idx_security_logs_user_id    ON security_logs (user_id);
CREATE INDEX IF NOT EXISTS idx_security_logs_created_at ON security_logs (created_at DESC);

-- 1g. Enable RLS.
ALTER TABLE security_logs ENABLE ROW LEVEL SECURITY;

-- 1h. INSERT policy: authenticated users can append their own log entries.
DROP POLICY IF EXISTS "security_logs_owner_insert" ON security_logs;
CREATE POLICY "security_logs_owner_insert"
    ON security_logs
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

-- SELECT: intentionally no policy for users.
-- RLS enabled + no SELECT policy = table invisible to every non-service-role
-- caller. Admins query via service_role key which bypasses RLS.

-- UPDATE / DELETE: intentionally no policies — logs are append-only by design.


-- ============================================================================
-- 2. recurring_payments — Fix UPDATE policy
--
-- The existing policy has USING but no WITH CHECK, meaning a user could
-- UPDATE a row they own and silently change user_id to another user's ID.
-- ============================================================================

-- Drop the original under-specified policy (name as it exists in production).
DROP POLICY IF EXISTS "Users can update their own recurring payments" ON recurring_payments;

-- Recreate with both USING (which rows can be updated) and
-- WITH CHECK (what the row must look like after the update).
DROP POLICY IF EXISTS "recurring_payments_owner_update" ON recurring_payments;
CREATE POLICY "recurring_payments_owner_update"
    ON recurring_payments
    FOR UPDATE
    TO authenticated
    USING     (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);


-- ============================================================================
-- 3. category_budgets — Fix UPDATE policy
--
-- Same WITH CHECK gap as recurring_payments.
-- ============================================================================

DROP POLICY IF EXISTS "Users can update their own category budgets" ON category_budgets;

DROP POLICY IF EXISTS "category_budgets_owner_update" ON category_budgets;
CREATE POLICY "category_budgets_owner_update"
    ON category_budgets
    FOR UPDATE
    TO authenticated
    USING     (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);


-- ============================================================================
-- 4. goals — Add granular named policies as defence-in-depth
--
-- goals already has RLS enabled and an ALL policy ("Users manage own goals")
-- via the Dashboard, which is correctly scoped to auth.uid() = user_id.
-- We add the four named CRUD policies here as defence-in-depth so the table
-- has explicit per-operation coverage. Each is guarded by IF NOT EXISTS so
-- the existing ALL policy is never touched.
-- ============================================================================

-- SELECT
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'goals' AND policyname = 'goals_owner_select'
    ) THEN
        EXECUTE $p$
            CREATE POLICY "goals_owner_select"
                ON goals
                FOR SELECT
                TO authenticated
                USING (auth.uid() = user_id)
        $p$;
        RAISE NOTICE 'goals: SELECT policy created';
    END IF;
END;
$$;

-- INSERT
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'goals' AND policyname = 'goals_owner_insert'
    ) THEN
        EXECUTE $p$
            CREATE POLICY "goals_owner_insert"
                ON goals
                FOR INSERT
                TO authenticated
                WITH CHECK (auth.uid() = user_id)
        $p$;
        RAISE NOTICE 'goals: INSERT policy created';
    END IF;
END;
$$;

-- UPDATE (USING + WITH CHECK)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'goals' AND policyname = 'goals_owner_update'
    ) THEN
        EXECUTE $p$
            CREATE POLICY "goals_owner_update"
                ON goals
                FOR UPDATE
                TO authenticated
                USING     (auth.uid() = user_id)
                WITH CHECK (auth.uid() = user_id)
        $p$;
        RAISE NOTICE 'goals: UPDATE policy created';
    END IF;
END;
$$;

-- DELETE
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'goals' AND policyname = 'goals_owner_delete'
    ) THEN
        EXECUTE $p$
            CREATE POLICY "goals_owner_delete"
                ON goals
                FOR DELETE
                TO authenticated
                USING (auth.uid() = user_id)
        $p$;
        RAISE NOTICE 'goals: DELETE policy created';
    END IF;
END;
$$;
