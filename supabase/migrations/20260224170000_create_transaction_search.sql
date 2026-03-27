-- ============================================================================
-- Migration: Transaction Full-Text Search Engine
-- Adds instant search across merchant, description, notes, and category with
-- optional filters for amount range and verification status.
-- ============================================================================


-- ============================================================================
-- 1. EXTENSIONS
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;


-- ============================================================================
-- 2. NEW COLUMNS (Step A) — plain text columns that search_text depends on
-- ============================================================================

-- Ensure description exists (may be absent if initial_schema.sql was not applied)
ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS description TEXT;

-- User-editable annotation field and verification flag
ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS notes       TEXT,
    ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE;


-- ============================================================================
-- 3. NEW COLUMNS (Step B) — GENERATED column (must come after its dependencies)
-- ============================================================================

-- search_text: STORED generated column — Postgres maintains it automatically.
-- Added in a separate statement so Postgres has already committed the column
-- definitions for merchant, description, notes, category before resolving
-- the GENERATED AS expression.
ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS search_text TEXT
        GENERATED ALWAYS AS (
            LOWER(
                COALESCE(merchant,    '') || ' ' ||
                COALESCE(description, '') || ' ' ||
                COALESCE(notes,       '') || ' ' ||
                COALESCE(category,    '')
            )
        ) STORED;

COMMENT ON COLUMN transactions.description
    IS 'Optional description or memo for the transaction';
COMMENT ON COLUMN transactions.notes
    IS 'Optional user annotation, e.g. "reimbursed by work"';
COMMENT ON COLUMN transactions.is_verified
    IS 'User has manually reviewed and confirmed this transaction';
COMMENT ON COLUMN transactions.search_text
    IS 'Auto-maintained lowercase concat of merchant+description+notes+category; used by search indexes only';


-- ============================================================================
-- 4. INDEXES
-- ============================================================================

-- [A] Primary scan path: user + recency
CREATE INDEX IF NOT EXISTS idx_transactions_user_date
    ON transactions (user_id, created_at DESC);

-- [B] Trigram GIN: fast LIKE '%substring%'
CREATE INDEX IF NOT EXISTS idx_transactions_search_trgm
    ON transactions USING GIN (search_text gin_trgm_ops);

-- [C] Full-text GIN: fast @@ plainto_tsquery()
CREATE INDEX IF NOT EXISTS idx_transactions_search_fts
    ON transactions USING GIN (to_tsvector('english', search_text));

-- [D] Amount range filter
CREATE INDEX IF NOT EXISTS idx_transactions_user_amount
    ON transactions (user_id, amount);

-- [E] Verified-only partial index
CREATE INDEX IF NOT EXISTS idx_transactions_verified
    ON transactions (user_id, created_at DESC)
    WHERE is_verified = TRUE;


-- ============================================================================
-- 5. search_transactions() FUNCTION
-- ============================================================================

CREATE OR REPLACE FUNCTION search_transactions(
    p_user_id     UUID,
    p_search_term TEXT    DEFAULT NULL,
    p_min_amount  NUMERIC DEFAULT NULL,
    p_max_amount  NUMERIC DEFAULT NULL,
    p_status      TEXT    DEFAULT NULL   -- 'verified' | 'unverified' | NULL
)
RETURNS TABLE (
    id          UUID,
    user_id     UUID,
    amount      NUMERIC,
    merchant    TEXT,
    description TEXT,
    notes       TEXT,
    category    TEXT,
    is_one_off  BOOLEAN,
    is_verified BOOLEAN,
    created_at  TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_term    TEXT;
    v_tsquery TSQUERY;
BEGIN
    v_term := NULLIF(LOWER(TRIM(COALESCE(p_search_term, ''))), '');

    IF v_term IS NOT NULL THEN
        v_tsquery := plainto_tsquery('english', v_term);
    END IF;

    IF p_status IS NOT NULL AND p_status NOT IN ('verified', 'unverified') THEN
        RAISE EXCEPTION
            'Invalid p_status "%" — must be ''verified'', ''unverified'', or NULL',
            p_status;
    END IF;

    RETURN QUERY
    SELECT
        t.id,
        t.user_id,
        t.amount,
        t.merchant,
        t.description,
        t.notes,
        t.category,
        t.is_one_off,
        t.is_verified,
        t.created_at
    FROM transactions t
    WHERE
        t.user_id = p_user_id
        AND (
            v_term IS NULL
            OR (
                v_tsquery IS NOT NULL
                AND to_tsvector('english', t.search_text) @@ v_tsquery
            )
            OR t.search_text LIKE '%' || v_term || '%'
        )
        AND (p_min_amount IS NULL OR ABS(t.amount) >= p_min_amount)
        AND (p_max_amount IS NULL OR ABS(t.amount) <= p_max_amount)
        AND (
            p_status IS NULL
            OR (p_status = 'verified'   AND t.is_verified IS TRUE)
            OR (p_status = 'unverified' AND t.is_verified IS NOT TRUE)
        )
    ORDER BY t.created_at DESC;

END;
$$;

GRANT EXECUTE
    ON FUNCTION search_transactions(UUID, TEXT, NUMERIC, NUMERIC, TEXT)
    TO authenticated;

COMMENT ON FUNCTION search_transactions IS
    'Dual-path full-text + trigram search across merchant, description, notes, '
    'and category. Optional filters: min_amount, max_amount (applied on ABS value), '
    'status (''verified'' | ''unverified''). Always returns results newest-first.';
