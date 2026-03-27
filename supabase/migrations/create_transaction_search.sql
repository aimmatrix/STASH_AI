-- ============================================================================
-- Migration: Transaction Full-Text Search Engine
-- Adds instant search across merchant, description, notes, and category with
-- optional filters for amount range and verification status.
-- Run this entire script in the Supabase SQL Editor.
-- ============================================================================


-- ============================================================================
-- 1. EXTENSIONS
-- ============================================================================

-- pg_trgm: enables trigram similarity for partial/substring matching
-- e.g.  "amazo" matches "Amazon", "Star" matches "Starbucks"
CREATE EXTENSION IF NOT EXISTS pg_trgm;


-- ============================================================================
-- 2. NEW COLUMNS
-- ============================================================================

-- User-editable annotation field (e.g. "reimbursed by work")
ALTER TABLE transactions
    ADD COLUMN IF NOT EXISTS notes       TEXT,
    ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE;

-- search_text: a STORED generated column that Postgres automatically maintains.
-- It is a lowercased concatenation of every searchable field.
-- Storing it means indexes are built once on the column, not re-computed per query.
--
-- NOTE: ADD this in a separate statement so Postgres resolves the column
-- references to notes/description (which must exist before the generated column).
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

COMMENT ON COLUMN transactions.notes
    IS 'Optional user annotation, e.g. "reimbursed by work"';
COMMENT ON COLUMN transactions.is_verified
    IS 'User has manually reviewed and confirmed this transaction';
COMMENT ON COLUMN transactions.search_text
    IS 'Auto-maintained lowercase concat of merchant+description+notes+category; used by search indexes only';


-- ============================================================================
-- 3. INDEXES
-- ============================================================================
-- Strategy overview:
--   [A] B-tree (user_id, created_at DESC) — scopes every query to the user
--       and satisfies the ORDER BY in one index scan.
--   [B] GIN trigram on search_text       — powers LIKE '%term%' substring
--       matching; handles partial input and misspellings within ~2 chars.
--   [C] GIN tsvector on search_text      — powers full-text search; handles
--       stemming so "groceries" matches "grocery".
--   [D] B-tree (user_id, amount)         — satisfies amount-range filters.
--   [E] Partial B-tree on is_verified    — tiny, fast index for the common
--       "show me verified only" filter; partial so unverified rows cost nothing.
-- ============================================================================

-- [A] Primary scan path: user + recency
CREATE INDEX IF NOT EXISTS idx_transactions_user_date
    ON transactions (user_id, created_at DESC);

-- [B] Trigram GIN: fast LIKE '%substring%' on the pre-lowercased column
--     search_text is already LOWER(), so plain LIKE (not ILIKE) works here
--     and avoids a second lower() call at match time.
CREATE INDEX IF NOT EXISTS idx_transactions_search_trgm
    ON transactions USING GIN (search_text gin_trgm_ops);

-- [C] Full-text GIN: fast @@ plainto_tsquery() whole-word / stemmed search
CREATE INDEX IF NOT EXISTS idx_transactions_search_fts
    ON transactions USING GIN (to_tsvector('english', search_text));

-- [D] Amount range: used when p_min_amount / p_max_amount are supplied
CREATE INDEX IF NOT EXISTS idx_transactions_user_amount
    ON transactions (user_id, amount);

-- [E] Verified-only partial index: zero overhead for unverified rows
CREATE INDEX IF NOT EXISTS idx_transactions_verified
    ON transactions (user_id, created_at DESC)
    WHERE is_verified = TRUE;


-- ============================================================================
-- 4. search_transactions() FUNCTION
--
-- Parameters:
--   p_user_id     UUID     required   The authenticated user's ID
--   p_search_term TEXT     optional   Free-text query across all text fields
--   p_min_amount  NUMERIC  optional   Lower bound (inclusive) on ABS(amount)
--   p_max_amount  NUMERIC  optional   Upper bound (inclusive) on ABS(amount)
--   p_status      TEXT     optional   'verified' | 'unverified' | NULL (all)
--
-- Search strategy (dual path):
--   1. FTS  path — uses GIN tsvector index [C] for whole-word / stemmed hits
--   2. LIKE path — uses GIN trigram index  [B] for partial / substring hits
--   Both paths are OR-joined so a query like "amazo" returns "Amazon" via [B]
--   even though it would miss via the tsvector index.
--
-- Security: SECURITY INVOKER — Postgres applies RLS policies from the caller's
-- session.  The explicit user_id = p_user_id predicate is a belt-and-suspenders
-- guard and also allows the planner to push the condition into the index scan.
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
STABLE          -- no side-effects; result can be cached within a transaction
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_term    TEXT;
    v_tsquery TSQUERY;
BEGIN
    -- ── Normalise inputs ──────────────────────────────────────────────────

    -- Trim whitespace and lowercase to match search_text which is already LOWER()ed.
    -- NULLIF converts an empty string to NULL so "no filter" logic is uniform.
    v_term := NULLIF(LOWER(TRIM(COALESCE(p_search_term, ''))), '');

    -- plainto_tsquery never throws on arbitrary user input (unlike to_tsquery).
    -- It strips punctuation and applies the 'english' dictionary (stemming).
    IF v_term IS NOT NULL THEN
        v_tsquery := plainto_tsquery('english', v_term);
    END IF;

    -- Reject invalid status values early with a clear error message
    IF p_status IS NOT NULL AND p_status NOT IN ('verified', 'unverified') THEN
        RAISE EXCEPTION
            'Invalid p_status "%" — must be ''verified'', ''unverified'', or NULL',
            p_status;
    END IF;

    -- ── Main query ────────────────────────────────────────────────────────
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
        -- Scope to this user (index [A] / [D] / [E] all include user_id)
        t.user_id = p_user_id

        -- ── Text search ───────────────────────────────────────────────────
        -- NULL search_term = no text filter (show everything)
        AND (
            v_term IS NULL

            -- FTS path: GIN tsvector index [C]
            -- Best for whole words: "netflix", "groceries", "amazon"
            OR (
                v_tsquery IS NOT NULL
                AND to_tsvector('english', t.search_text) @@ v_tsquery
            )

            -- Trigram LIKE path: GIN trigram index [B]
            -- Best for partials: "netfl", "amaz", "gro"
            -- search_text is pre-LOWER()ed; v_term is also lowercased above,
            -- so a plain LIKE (not ILIKE) is correct and faster.
            OR t.search_text LIKE '%' || v_term || '%'
        )

        -- ── Amount range ──────────────────────────────────────────────────
        -- ABS() normalises sign so callers don't need to know the app's
        -- sign convention (negative = spend, positive = income).
        -- When both bounds are NULL the conditions are vacuously TRUE.
        AND (p_min_amount IS NULL OR ABS(t.amount) >= p_min_amount)
        AND (p_max_amount IS NULL OR ABS(t.amount) <= p_max_amount)

        -- ── Verification status ───────────────────────────────────────────
        -- NULL = return all; partial index [E] is used for the 'verified' path.
        AND (
            p_status IS NULL
            OR (p_status = 'verified'   AND t.is_verified IS TRUE)
            OR (p_status = 'unverified' AND t.is_verified IS NOT TRUE)
        )

    ORDER BY t.created_at DESC;

END;
$$;

-- Grant RPC access so the mobile client can call via supabase.rpc()
GRANT EXECUTE
    ON FUNCTION search_transactions(UUID, TEXT, NUMERIC, NUMERIC, TEXT)
    TO authenticated;

COMMENT ON FUNCTION search_transactions IS
    'Dual-path full-text + trigram search across merchant, description, notes, '
    'and category. Optional filters: min_amount, max_amount (applied on ABS value), '
    'status (''verified'' | ''unverified''). Always returns results newest-first.';
