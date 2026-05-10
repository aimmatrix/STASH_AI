-- Solon (impulse-purchase guard) flag tracking on the transactions table.
--
-- Solon's reactive mode evaluates outflow transactions against a set of
-- heuristics ('amount > 30% of safe-to-spend', 'category overrun', etc.)
-- after they're inserted. If any rule trips, the txn row gets:
--   solon_status      = 'flagged_pending'
--   solon_reason      = human-readable explanation for the user
--   solon_flagged_at  = ISO timestamp of when the rule fired
--
-- We store this on the transactions row itself (rather than a side table)
-- because:
--   1. Cleaner RLS — flags inherit the txn's user_id policies for free.
--   2. No JOINs for dashboard queries that surface "today's flagged spends".
--   3. No orphan rows if the user deletes the underlying transaction.
--
-- Status lifecycle: unflagged → flagged_pending → discussed | dismissed | undone

ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS solon_status TEXT NOT NULL DEFAULT 'unflagged'
    CHECK (solon_status IN ('unflagged', 'flagged_pending', 'discussed', 'dismissed', 'undone'));

ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS solon_reason TEXT;

ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS solon_flagged_at TIMESTAMPTZ;

-- Hot path: dashboard surfaces the user's pending flags ordered by recency.
CREATE INDEX IF NOT EXISTS idx_transactions_solon_pending
    ON transactions (user_id, solon_flagged_at DESC)
    WHERE solon_status = 'flagged_pending';

COMMENT ON COLUMN transactions.solon_status IS
    'Solon impulse-guard verdict. Unflagged by default; reactive heuristic flips to flagged_pending on insert; user actions in chat resolve to discussed / dismissed / undone.';
COMMENT ON COLUMN transactions.solon_reason IS
    'Human-readable explanation of why Solon flagged this transaction (which rule(s) tripped).';
COMMENT ON COLUMN transactions.solon_flagged_at IS
    'When the flag was raised. Null when solon_status = unflagged.';

-- ── solon_flags: pattern rows (reactive scan + dashboard) ──────────────────
-- Complements per-transaction columns on `transactions`. Used for dismissible
-- dashboard rows, optional SQL-side scans, and RLS-isolated listing.
CREATE TABLE IF NOT EXISTS solon_flags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
    transaction_id UUID REFERENCES transactions (id) ON DELETE SET NULL,
    rule_code TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('caution', 'warn', 'critical')),
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'dismissed')),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    dismissed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_solon_flags_user_active_created
    ON solon_flags (user_id, created_at DESC)
    WHERE status = 'active';

CREATE UNIQUE INDEX IF NOT EXISTS idx_solon_flags_active_txn_rule
    ON solon_flags (user_id, transaction_id, rule_code)
    WHERE status = 'active' AND transaction_id IS NOT NULL;

ALTER TABLE solon_flags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS solon_flags_select_own ON solon_flags;
CREATE POLICY solon_flags_select_own
    ON solon_flags FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS solon_flags_insert_own ON solon_flags;
CREATE POLICY solon_flags_insert_own
    ON solon_flags FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS solon_flags_update_own ON solon_flags;
CREATE POLICY solon_flags_update_own
    ON solon_flags FOR UPDATE
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS solon_flags_delete_own ON solon_flags;
CREATE POLICY solon_flags_delete_own
    ON solon_flags FOR DELETE
    USING (auth.uid() = user_id);

-- Optional scheduled / RPC entrypoint (pg_cron): scans last 7 days of outflows
-- and inserts active flags for the 24h velocity pattern (3+ same category).
-- Heavier rules (e.g. safe-to-spend %) stay in app code: lib/solon/reactiveScan.ts
CREATE OR REPLACE FUNCTION public.solon_run_reactive_velocity_scan_sql()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    inserted_count INTEGER := 0;
BEGIN
    INSERT INTO solon_flags (user_id, transaction_id, rule_code, severity, reason, status)
    SELECT
        t.user_id,
        t.id,
        'velocity_24h',
        'warn',
        format(
            'Three or more %s purchases within 24 hours — pattern looks impulsive. Worth a pause.',
            COALESCE(t.category, 'Other')
        ),
        'active'
    FROM transactions t
    WHERE t.amount < 0
      AND t.created_at >= now() - interval '7 days'
      AND NOT EXISTS (
          SELECT 1 FROM solon_flags f
          WHERE f.user_id = t.user_id
            AND f.transaction_id = t.id
            AND f.rule_code = 'velocity_24h'
            AND f.status = 'active'
      )
      AND (
          SELECT COUNT(*)::INTEGER
          FROM transactions t2
          WHERE t2.user_id = t.user_id
            AND COALESCE(t2.category, 'Other') = COALESCE(t.category, 'Other')
            AND t2.amount < 0
            AND t2.created_at <= t.created_at
            AND t2.created_at >= t.created_at - interval '24 hours'
      ) >= 3;

    GET DIAGNOSTICS inserted_count = ROW_COUNT;
    RETURN inserted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.solon_run_reactive_velocity_scan_sql() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.solon_run_reactive_velocity_scan_sql() TO service_role;

COMMENT ON FUNCTION public.solon_run_reactive_velocity_scan_sql IS
    'Solon reactive scan (velocity only). Schedule via pg_cron or invoke from an Edge Function. Returns rows inserted.';
