-- ============================================================================
-- Migration: split_bill_participants per-participant local currency snapshot
-- ============================================================================
-- The split-bills MVP stored amount_owed / amount_paid in the bill's settlement
-- currency only. Each participant could see a *live* ≈converted amount in the
-- dashboard, but the rate drifted with FX and they were ultimately charged in
-- the bill currency, which is wrong: a Nigerian user joining a £10 bill should
-- be charged the ₦-equivalent at a rate that is locked the moment they accept.
--
-- This migration adds:
--   • currency_code      — participant's display currency, snapshotted at
--                          accept time
--   • amount_owed_local  — amount_owed × fx_rate_locked (what they actually owe
--                          in their own currency)
--   • amount_paid_local  — running total of what they've paid in their own
--                          currency (updated by splitbill-mark-paid and PIS)
--   • fx_rate_locked     — frozen FX rate bill.currency → currency_code, set
--                          once at accept time. Always 1 when participant is
--                          in the same currency as the bill.
--
-- Backfill: existing rows are treated as having been accepted in the bill's
-- own currency (rate 1), which is exactly what the old code displayed.
-- ============================================================================

ALTER TABLE split_bill_participants
    ADD COLUMN IF NOT EXISTS currency_code      TEXT,
    ADD COLUMN IF NOT EXISTS amount_owed_local  NUMERIC,
    ADD COLUMN IF NOT EXISTS amount_paid_local  NUMERIC NOT NULL DEFAULT 0
        CHECK (amount_paid_local >= 0),
    ADD COLUMN IF NOT EXISTS fx_rate_locked     NUMERIC NOT NULL DEFAULT 1
        CHECK (fx_rate_locked > 0);

-- Backfill existing rows from their parent bill's currency.
UPDATE split_bill_participants p
   SET currency_code      = COALESCE(p.currency_code, b.currency),
       amount_owed_local  = COALESCE(p.amount_owed_local, p.amount_owed),
       amount_paid_local  = CASE
                                WHEN p.amount_paid_local IS NULL OR p.amount_paid_local = 0
                                    THEN p.amount_paid
                                ELSE p.amount_paid_local
                            END,
       fx_rate_locked     = COALESCE(NULLIF(p.fx_rate_locked, 0), 1)
  FROM split_bills b
 WHERE b.id = p.split_bill_id
   AND (p.currency_code IS NULL OR p.amount_owed_local IS NULL);

-- Lock the new columns down now that every row has a value.
ALTER TABLE split_bill_participants
    ALTER COLUMN currency_code SET NOT NULL,
    ALTER COLUMN currency_code SET DEFAULT 'GBP',
    ALTER COLUMN amount_owed_local SET NOT NULL;

-- Hint for the planner: most queries filter participants by their (now real)
-- per-participant currency.
CREATE INDEX IF NOT EXISTS idx_split_bill_participants_currency
    ON split_bill_participants (currency_code);

COMMENT ON COLUMN split_bill_participants.currency_code IS
    'Snapshot of the participant''s display currency at the moment they accepted the bill.';
COMMENT ON COLUMN split_bill_participants.amount_owed_local IS
    'amount_owed × fx_rate_locked. What this participant is actually charged, in their own currency.';
COMMENT ON COLUMN split_bill_participants.amount_paid_local IS
    'Running total of what this participant has paid, in their own currency. Mirrors amount_paid for same-currency rows.';
COMMENT ON COLUMN split_bill_participants.fx_rate_locked IS
    'FX rate bill.currency → currency_code, frozen at accept time. Always 1 when same-currency.';
