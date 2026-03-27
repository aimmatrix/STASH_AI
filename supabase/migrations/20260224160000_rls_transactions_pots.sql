-- ============================================================================
-- Migration: RLS Enforcement — transactions & pots
-- ============================================================================
--
-- Enables Row Level Security on the two core financial tables and adds
-- strict per-user policies so that:
--   • A signed-in user can only ever read/write their OWN rows
--     (enforced by auth.uid() = user_id)
--   • Unauthenticated callers (anon role) are blocked entirely
--   • SECURITY DEFINER triggers (trg_on_transaction_insert, obligations
--     sinking-fund trigger, achievement trigger) bypass RLS safely because
--     they run as the function owner (postgres), not as the calling user.
--
-- Idempotent: DROP POLICY IF EXISTS guards every policy so re-running
-- this migration on an already-patched instance is a no-op.
-- ============================================================================


-- ============================================================================
-- 1. TRANSACTIONS
-- ============================================================================

ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

-- SELECT -----------------------------------------------------------------
DROP POLICY IF EXISTS "transactions_owner_select" ON public.transactions;
CREATE POLICY "transactions_owner_select"
    ON public.transactions
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- INSERT -----------------------------------------------------------------
DROP POLICY IF EXISTS "transactions_owner_insert" ON public.transactions;
CREATE POLICY "transactions_owner_insert"
    ON public.transactions
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

-- UPDATE -----------------------------------------------------------------
DROP POLICY IF EXISTS "transactions_owner_update" ON public.transactions;
CREATE POLICY "transactions_owner_update"
    ON public.transactions
    FOR UPDATE
    TO authenticated
    USING     (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- DELETE -----------------------------------------------------------------
DROP POLICY IF EXISTS "transactions_owner_delete" ON public.transactions;
CREATE POLICY "transactions_owner_delete"
    ON public.transactions
    FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);


-- ============================================================================
-- 2. POTS
-- ============================================================================

ALTER TABLE public.pots ENABLE ROW LEVEL SECURITY;

-- SELECT -----------------------------------------------------------------
DROP POLICY IF EXISTS "pots_owner_select" ON public.pots;
CREATE POLICY "pots_owner_select"
    ON public.pots
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- INSERT -----------------------------------------------------------------
DROP POLICY IF EXISTS "pots_owner_insert" ON public.pots;
CREATE POLICY "pots_owner_insert"
    ON public.pots
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

-- UPDATE -----------------------------------------------------------------
DROP POLICY IF EXISTS "pots_owner_update" ON public.pots;
CREATE POLICY "pots_owner_update"
    ON public.pots
    FOR UPDATE
    TO authenticated
    USING     (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- DELETE -----------------------------------------------------------------
DROP POLICY IF EXISTS "pots_owner_delete" ON public.pots;
CREATE POLICY "pots_owner_delete"
    ON public.pots
    FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);
