-- ============================================================================
-- Migration: Transaction Rules Engine
-- Adds automatic categorisation + pot-tagging via user-defined wildcard rules.
-- Every new transaction (manual entry or CSV import) is matched against the
-- user's active rules at INSERT time; the highest-priority match wins.
--
-- Run this entire script in the Supabase SQL Editor.
-- ============================================================================


-- ============================================================================
-- 1. CATEGORIES lookup table
--    Canonical category names so rules reference stable UUIDs rather than
--    raw strings.  The trigger resolves UUID → name and writes it to the
--    existing transactions.category TEXT column — no schema break.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.categories (
    id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    name       TEXT        NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_categories_name UNIQUE (name)
);

COMMENT ON TABLE  public.categories      IS 'Canonical transaction categories. Seeded with defaults; admin-managed.';
COMMENT ON COLUMN public.categories.name IS 'Human-readable label written to transactions.category on rule match.';

-- Seed with defaults that mirror the category values already used in the app.
-- ON CONFLICT DO NOTHING makes this re-runnable.
INSERT INTO public.categories (name) VALUES
    ('Groceries'),
    ('Transport'),
    ('Dining'),
    ('Shopping'),
    ('Entertainment'),
    ('Health'),
    ('Utilities'),
    ('Subscriptions'),
    ('Income'),
    ('Savings'),
    ('Other')
ON CONFLICT (name) DO NOTHING;

-- Read-only for all authenticated users (needed to populate the rule-creation UI).
-- Writes are service-role only (admin task).
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "categories_readable_by_all"
    ON public.categories FOR SELECT USING (true);

GRANT SELECT ON public.categories TO authenticated;


-- ============================================================================
-- 2. TRANSACTION RULES table
-- ============================================================================

CREATE TABLE public.transaction_rules (
    id                 UUID        PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Owner
    user_id            UUID        NOT NULL
                                   REFERENCES auth.users(id) ON DELETE CASCADE,

    -- Pattern to match against merchant / description.
    -- Supports:  '*'   glob wildcard   → converted to '%' at match time
    --            '%'   SQL LIKE        → used as-is
    --            '_'   single-char     → used as-is
    -- Example:  'Uber *'   'TESCO*'   'AMZN%'   'Netflix'
    match_pattern      TEXT        NOT NULL
                                   CHECK (TRIM(match_pattern) <> ''),

    -- Category to apply (resolves to categories.name at trigger time)
    target_category_id UUID        NOT NULL
                                   REFERENCES public.categories(id) ON DELETE RESTRICT,

    -- Optional: also tag the transaction with a pot (requires pot_id column below)
    target_pot_id      UUID
                                   REFERENCES public.pots(id) ON DELETE SET NULL,

    -- Higher number = higher priority.  Range 0–1000 is convention; not enforced.
    priority           INTEGER     NOT NULL DEFAULT 0 CHECK (priority >= 0),

    is_active          BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  public.transaction_rules                IS 'User-defined auto-categorisation rules evaluated on every INSERT to transactions.';
COMMENT ON COLUMN public.transaction_rules.match_pattern  IS 'Case-insensitive ILIKE pattern. Use * or % as wildcards. Matched against COALESCE(merchant, description).';
COMMENT ON COLUMN public.transaction_rules.priority       IS 'Highest number wins when multiple rules match the same transaction. Tiebreaker: oldest rule (created_at ASC).';
COMMENT ON COLUMN public.transaction_rules.target_pot_id  IS 'Optional pot to tag on match. Written to transactions.pot_id (added below).';

-- Prevent duplicate patterns per user — use priority for intentional overrides.
CREATE UNIQUE INDEX uq_txn_rules_user_pattern
    ON public.transaction_rules (user_id, LOWER(match_pattern));

-- Hot-path index used by the trigger: active rules for a user, priority-ordered.
-- Partial index (WHERE is_active) keeps it small and fast.
CREATE INDEX idx_txn_rules_user_active_priority
    ON public.transaction_rules (user_id, priority DESC, created_at ASC)
    WHERE is_active = TRUE;

-- Auto-bump updated_at on every UPDATE
CREATE OR REPLACE FUNCTION public._set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_txn_rules_updated_at
    BEFORE UPDATE ON public.transaction_rules
    FOR EACH ROW EXECUTE FUNCTION public._set_updated_at();

-- RLS: full ownership — each user can only see and edit their own rules.
ALTER TABLE public.transaction_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "txn_rules_owner_all"
    ON public.transaction_rules FOR ALL
    USING     (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.transaction_rules TO authenticated;


-- ============================================================================
-- 3. ADD pot_id column to transactions
--    Enables rules with a target_pot_id to tag the transaction at INSERT time.
--    IF NOT EXISTS makes this safe to re-run.
-- ============================================================================

ALTER TABLE public.transactions
    ADD COLUMN IF NOT EXISTS pot_id UUID
        REFERENCES public.pots(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.transactions.pot_id
    IS 'Pot this transaction is tagged to. Populated automatically by the rules engine trigger or set manually.';


-- ============================================================================
-- 4. TRIGGER FUNCTION: apply_transaction_rules()
--
-- Lifecycle: BEFORE INSERT on transactions — fires before Postgres computes
-- the GENERATED ALWAYS AS search_text column, so the final category value
-- (set here) is captured correctly in the search index. ✓
--
-- Matching logic:
--   1. Build v_subject = LOWER(TRIM(COALESCE(merchant, description, '')))
--   2. Convert rule patterns:  '*' → '%'  (glob to SQL LIKE)
--   3. Match with ILIKE (case-insensitive; covers '%' and '*' wildcards)
--   4. Winner = highest priority; tiebreaker = oldest rule (created_at ASC)
--   5. Apply winner: set NEW.category and NEW.pot_id
--
-- Security:
--   SECURITY DEFINER — runs as the function owner, bypassing RLS on the
--   transaction_rules table.  The explicit WHERE r.user_id = NEW.user_id
--   predicate is the real guard.  SET search_path = public prevents
--   search_path injection attacks.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.apply_transaction_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_subject  TEXT;    -- normalised match subject (lowercased)
    v_rule     RECORD;  -- winning rule row
BEGIN
    -- ── 1. Build the match subject ─────────────────────────────────────────
    -- Prefer the structured merchant field; fall back to free-text description.
    -- TRIM removes accidental leading/trailing whitespace from import pipelines.
    v_subject := LOWER(TRIM(COALESCE(NEW.merchant, NEW.description, '')));

    -- Nothing to match against (e.g. a pure amount-only entry) — pass through.
    IF v_subject = '' THEN
        RETURN NEW;
    END IF;

    -- ── 2. Find the winning rule ───────────────────────────────────────────
    --
    -- Pattern normalisation inside the WHERE clause:
    --   REPLACE(..., '*', '%')  converts glob wildcards to SQL LIKE wildcards.
    --   '%' patterns already work as-is.
    --   '_' single-char wildcards pass through unchanged.
    --
    -- ILIKE ensures 'Tesco *' matches 'tesco express' and 'TESCO METRO'.
    --
    -- ORDER BY priority DESC, created_at ASC:
    --   • Highest priority wins.
    --   • Ties broken by the oldest rule (most established wins).
    --
    SELECT
        r.target_category_id,
        r.target_pot_id,
        c.name   AS category_name
    INTO v_rule
    FROM   public.transaction_rules r
    JOIN   public.categories        c ON c.id = r.target_category_id
    WHERE  r.user_id   = NEW.user_id
      AND  r.is_active = TRUE
      AND  v_subject   ILIKE REPLACE(LOWER(r.match_pattern), '*', '%')
    ORDER BY r.priority DESC,
             r.created_at ASC
    LIMIT 1;

    -- ── 3. Apply the winning rule ──────────────────────────────────────────
    IF FOUND THEN
        -- Write the category name to the existing TEXT column.
        -- The GENERATED ALWAYS AS search_text column will then be computed
        -- from this final value by Postgres after all BEFORE triggers complete.
        NEW.category := v_rule.category_name;

        -- Tag with pot if the rule specifies one (pot_id column added above).
        -- Only override if the caller didn't already supply a pot_id.
        IF NEW.pot_id IS NULL THEN
            NEW.pot_id := v_rule.target_pot_id;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.apply_transaction_rules IS
    'BEFORE INSERT trigger on transactions. Matches the incoming merchant/description '
    'against the user''s active transaction_rules (ILIKE, wildcard * → %). '
    'Highest priority match sets category and optionally pot_id before the row is saved.';


-- ============================================================================
-- 5. ATTACH TRIGGER
--    DROP IF EXISTS makes the script idempotent (safe to re-run).
-- ============================================================================

DROP TRIGGER IF EXISTS trg_apply_transaction_rules ON public.transactions;

CREATE TRIGGER trg_apply_transaction_rules
    BEFORE INSERT ON public.transactions
    FOR EACH ROW
    EXECUTE FUNCTION public.apply_transaction_rules();


-- ============================================================================
-- 6. GRANTS
-- ============================================================================

-- RPC access (supabase.rpc() from mobile client is not needed here since this
-- fires automatically, but grant is included for future manual invocation).
GRANT EXECUTE ON FUNCTION public.apply_transaction_rules() TO authenticated;
