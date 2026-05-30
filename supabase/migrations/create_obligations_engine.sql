-- ============================================================================
-- Migration: Obligations Engine
-- Handles irregular recurring bills and auto-creates Sinking Fund Pots.
-- Run this entire script in the Supabase SQL Editor.
-- ============================================================================


-- ============================================================================
-- 1. OBLIGATIONS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS obligations (
    id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    name              TEXT        NOT NULL,
    total_amount      NUMERIC     NOT NULL CHECK (total_amount > 0),
    currency_code     TEXT        NOT NULL DEFAULT 'GBP',
    frequency         TEXT        NOT NULL
                                  CHECK (frequency IN ('weekly','monthly','quarterly','semi_annual','yearly')),
    next_due_date     DATE        NOT NULL,
    is_active         BOOLEAN     NOT NULL DEFAULT TRUE,
    reminders_enabled BOOLEAN     NOT NULL DEFAULT TRUE,
    reminder_lead_days INTEGER[]  NOT NULL DEFAULT ARRAY[7, 3, 1, 0]
                                  CHECK (
                                      COALESCE(array_length(reminder_lead_days, 1), 0) BETWEEN 1 AND 5
                                      AND array_position(reminder_lead_days, NULL) IS NULL
                                      AND reminder_lead_days <@ ARRAY[
                                          0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
                                          10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
                                          20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30
                                      ]::INTEGER[]
                                  ),
    -- Nullable FK: the Sinking Fund pot auto-created (or manually linked) for this bill.
    -- ON DELETE SET NULL ensures the obligation survives pot deletion.
    associated_pot_id UUID        REFERENCES pots(id) ON DELETE SET NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  obligations                    IS 'Recurring bills / irregular obligations tracked against Sinking Fund pots';
COMMENT ON COLUMN obligations.total_amount       IS 'The full amount due on next_due_date (e.g. £600 for annual car insurance)';
COMMENT ON COLUMN obligations.currency_code      IS 'ISO 4217 currency code, e.g. GBP, USD, EUR';
COMMENT ON COLUMN obligations.frequency          IS 'Billing cadence: weekly | monthly | quarterly | semi_annual | yearly';
COMMENT ON COLUMN obligations.associated_pot_id  IS 'Sinking Fund pot where monthly contributions are stashed ahead of the due date';

-- ── Indexes ──────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_obligations_user_id
    ON obligations(user_id);

CREATE INDEX IF NOT EXISTS idx_obligations_next_due_date
    ON obligations(next_due_date);

-- Partial index: fast lookup of only active obligations (the hot path)
CREATE INDEX IF NOT EXISTS idx_obligations_active
    ON obligations(user_id, next_due_date)
    WHERE is_active = TRUE;


-- ============================================================================
-- 2. ROW-LEVEL SECURITY
-- ============================================================================

ALTER TABLE obligations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own obligations"
    ON obligations FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own obligations"
    ON obligations FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own obligations"
    ON obligations FOR UPDATE
    USING  (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own obligations"
    ON obligations FOR DELETE
    USING (auth.uid() = user_id);


-- ============================================================================
-- 3. SINKING FUND CALCULATION FUNCTION
--
-- calculate_monthly_obligation_need(p_user_id)
--
-- For every active obligation, answers: "How much must the user stash THIS
-- month to be fully funded by the due date?"
--
-- Core formula (see obligation_monthly_needed):
--   • weekly / monthly / quarterly / semi_annual → per-cycle amount as a monthly budget
--   • yearly → sinking fund: total_amount / months_until_due
--   • short runway uses GREATEST(per-cycle monthly, sinking) for recurring cycles
--
-- Security: SECURITY INVOKER → runs as the calling user, so RLS on obligations
-- filters rows to p_user_id automatically. A caller cannot query another user's
-- data even if they supply a foreign user_id.
-- ============================================================================

CREATE OR REPLACE FUNCTION obligation_monthly_needed(
    p_total_amount  NUMERIC,
    p_frequency     TEXT,
    p_next_due_date DATE
)
RETURNS NUMERIC
LANGUAGE sql
STABLE
SET search_path = public
AS $$
    WITH months AS (
        SELECT GREATEST(
            0,
            (
                EXTRACT(YEAR  FROM AGE(p_next_due_date, CURRENT_DATE))::INTEGER * 12
              + EXTRACT(MONTH FROM AGE(p_next_due_date, CURRENT_DATE))::INTEGER
            )
        )::NUMERIC AS m
    ),
    sinking AS (
        SELECT ROUND(
            p_total_amount / GREATEST(1, (SELECT m FROM months)),
            2
        ) AS v
    ),
    freq AS (
        SELECT ROUND(
            CASE p_frequency
                WHEN 'weekly'      THEN p_total_amount * 52.0 / 12.0
                WHEN 'monthly'     THEN p_total_amount
                WHEN 'quarterly'   THEN p_total_amount / 3.0
                WHEN 'semi_annual' THEN p_total_amount / 6.0
                ELSE NULL
            END,
            2
        ) AS v
    )
    SELECT CASE
        WHEN p_frequency = 'yearly' THEN (SELECT v FROM sinking)
        WHEN (SELECT v FROM freq) IS NULL THEN (SELECT v FROM sinking)
        ELSE GREATEST((SELECT v FROM freq), (SELECT v FROM sinking))
    END;
$$;

CREATE OR REPLACE FUNCTION calculate_monthly_obligation_need(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE   -- no side-effects; result can be cached within a transaction
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
    v_obligations   JSONB;
    v_total_monthly NUMERIC;
    v_currency      TEXT;
BEGIN
    -- ── Per-obligation breakdown + running total ──────────────────────────
    SELECT
        -- Array of per-obligation objects
        COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'id',                o.id,
                    'name',              o.name,
                    'total_amount',      o.total_amount,
                    'currency_code',     o.currency_code,
                    'frequency',         o.frequency,
                    'next_due_date',     o.next_due_date,
                    'associated_pot_id', o.associated_pot_id,

                    -- Full months remaining (0 if overdue or due today)
                    'months_until_due',
                        GREATEST(0,
                            (
                                EXTRACT(YEAR  FROM AGE(o.next_due_date, CURRENT_DATE))::INTEGER * 12
                              + EXTRACT(MONTH FROM AGE(o.next_due_date, CURRENT_DATE))::INTEGER
                            )
                        ),

                    -- The amount to stash this month toward this obligation
                    'monthly_needed',
                        obligation_monthly_needed(o.total_amount, o.frequency, o.next_due_date),

                    -- Flag anything due within the next 30 days as urgent
                    'is_urgent',
                        o.next_due_date <= (CURRENT_DATE + INTERVAL '30 days')
                )
                ORDER BY o.next_due_date ASC
            ),
            '[]'::jsonb
        ),

        -- Sum of all individual monthly_needed values
        COALESCE(
            SUM(obligation_monthly_needed(o.total_amount, o.frequency, o.next_due_date)),
            0
        ),

        -- Dominant currency (most common among active obligations)
        (
            SELECT currency_code
            FROM   obligations
            WHERE  user_id   = p_user_id
              AND  is_active  = TRUE
            GROUP  BY currency_code
            ORDER  BY COUNT(*) DESC
            LIMIT  1
        )

    INTO v_obligations, v_total_monthly, v_currency
    FROM obligations o
    WHERE o.user_id  = p_user_id
      AND o.is_active = TRUE;

    -- ── Return envelope ───────────────────────────────────────────────────
    RETURN jsonb_build_object(
        'total_monthly_needed', ROUND(v_total_monthly, 2),
        'currency_code',        COALESCE(v_currency, 'GBP'),
        'calculated_at',        NOW(),
        'obligations',          v_obligations
    );
END;
$$;

-- Grant RPC access to authenticated app users
GRANT EXECUTE ON FUNCTION obligation_monthly_needed(NUMERIC, TEXT, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION calculate_monthly_obligation_need(UUID) TO authenticated;

COMMENT ON FUNCTION calculate_monthly_obligation_need(UUID) IS
    'Returns a JSON summary of how much a user must set aside this month across all active obligations, using the formula: monthly_needed = total_amount / months_until_due.';


-- ============================================================================
-- 4. SINKING FUND AUTO-LINKER
--
-- Trigger: trg_auto_create_sinking_fund (AFTER INSERT on obligations)
--
-- Logic: If a new obligation has a long billing cycle (quarterly / semi_annual
-- / yearly) AND no pot is already linked, automatically:
--   a. INSERT a new pot named "{Obligation Name} Fund" with £0 balance.
--   b. UPDATE obligations.associated_pot_id to point at the new pot.
--
-- SECURITY DEFINER: the trigger must bypass RLS to write to `pots` on behalf
-- of any user. The pot is always created for NEW.user_id, so data isolation
-- is preserved by construction.
--
-- Note: the UPDATE on obligations (step b) will NOT re-fire this trigger
-- because the trigger fires on INSERT only.
-- ============================================================================

CREATE OR REPLACE FUNCTION auto_create_sinking_fund()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER          -- must write to pots bypassing RLS
SET search_path = public  -- hardened against search_path injection
AS $$
DECLARE
    v_pot_id UUID;
BEGIN
    -- Only auto-create for long-cycle obligations without an existing pot link
    IF NEW.frequency IN ('quarterly', 'semi_annual', 'yearly')
       AND NEW.associated_pot_id IS NULL
    THEN
        -- ── a. Create the Sinking Fund pot ────────────────────────────────
        INSERT INTO pots (user_id, name, amount_locked, created_at)
        VALUES (
            NEW.user_id,
            NEW.name || ' Fund',   -- e.g. 'Car Insurance Fund'
            0,
            NOW()
        )
        RETURNING id INTO v_pot_id;

        -- ── b. Link the pot back to this obligation ───────────────────────
        -- This UPDATE fires no further triggers (trigger is INSERT-only).
        UPDATE obligations
        SET    associated_pot_id = v_pot_id
        WHERE  id = NEW.id;

    END IF;

    RETURN NEW;
END;
$$;

-- ── Attach trigger ────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS trg_auto_create_sinking_fund ON obligations;

CREATE TRIGGER trg_auto_create_sinking_fund
    AFTER INSERT ON obligations
    FOR EACH ROW
    EXECUTE FUNCTION auto_create_sinking_fund();

COMMENT ON FUNCTION auto_create_sinking_fund() IS
    'After a quarterly/semi_annual/yearly obligation is inserted, auto-creates a Sinking Fund pot and links it back via associated_pot_id.';
