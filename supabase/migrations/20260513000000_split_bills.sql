-- ============================================================================
-- Migration: Split Bills (M5)
-- ============================================================================
-- Schema for splitting a single bill across multiple participants. Creator
-- nominates a payee bank account (their own, from M1 bank_accounts); each
-- participant either marks paid in cash or initiates a TrueLayer PIS payment
-- (M5 PIS PR) to that account.
--
-- Tables:
--   split_bills              — one row per bill, owned by creator_id
--   split_bill_participants  — one row per person owing money
--
-- RLS:
--   • Creator: full CRUD on their own bills + participants
--   • Participant: SELECT bill metadata they're invited to + their own row
--   • All UPDATE on participants goes through SECURITY DEFINER RPCs
-- ============================================================================


-- ── 1. SPLIT_BILLS ─────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS split_bills (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id             UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

    title                  TEXT NOT NULL,
    total_amount           NUMERIC NOT NULL CHECK (total_amount > 0),
    currency               TEXT NOT NULL DEFAULT 'GBP',

    status                 TEXT NOT NULL DEFAULT 'open'
                           CHECK (status IN ('open', 'completed', 'cancelled')),
    invite_code            TEXT NOT NULL UNIQUE,

    -- Creator's selected payee bank account (from M1 bank_accounts).
    -- NULL means cash-only — no PIS payment option for participants.
    payee_bank_account_id  UUID REFERENCES bank_accounts(id) ON DELETE SET NULL,

    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at           TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_split_bills_creator
    ON split_bills (creator_id, status);
CREATE INDEX IF NOT EXISTS idx_split_bills_invite_code
    ON split_bills (invite_code);

COMMENT ON TABLE split_bills IS
    'A bill being split across multiple participants. Creator nominates one bank account for receiving payments.';


-- ── 2. SPLIT_BILL_PARTICIPANTS ─────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS split_bill_participants (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    split_bill_id       UUID NOT NULL REFERENCES split_bills(id) ON DELETE CASCADE,

    -- Filled in when an invitee accepts. NULL while the slot is unclaimed.
    user_id             UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    contact_name        TEXT NOT NULL,             -- displayed before/until accept

    amount_owed         NUMERIC NOT NULL CHECK (amount_owed > 0),
    amount_paid         NUMERIC NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),

    status              TEXT NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending', 'accepted', 'declined', 'paid')),

    -- Tracking the payment method the participant chose for their share.
    payment_method      TEXT CHECK (payment_method IN ('pis', 'cash')),
    payment_reference   TEXT,                      -- TrueLayer payment_id when via PIS
    paid_at             TIMESTAMPTZ NULL,

    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT split_bill_participants_unique_slot
        UNIQUE (split_bill_id, contact_name)
);

CREATE INDEX IF NOT EXISTS idx_split_bill_participants_bill
    ON split_bill_participants (split_bill_id);
CREATE INDEX IF NOT EXISTS idx_split_bill_participants_user
    ON split_bill_participants (user_id)
    WHERE user_id IS NOT NULL;

COMMENT ON TABLE split_bill_participants IS
    'One row per person owing money on a split bill. user_id is NULL until that slot is claimed via splitbill-respond.';


-- ── 3. ROW-LEVEL SECURITY ──────────────────────────────────────────────────

ALTER TABLE split_bills ENABLE ROW LEVEL SECURITY;

-- Creator sees everything they created
DROP POLICY IF EXISTS "split_bills_creator_select" ON split_bills;
CREATE POLICY "split_bills_creator_select"
    ON split_bills FOR SELECT TO authenticated
    USING (auth.uid() = creator_id);

-- Participants see bills they're a member of
DROP POLICY IF EXISTS "split_bills_participant_select" ON split_bills;
CREATE POLICY "split_bills_participant_select"
    ON split_bills FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM split_bill_participants p
        WHERE p.split_bill_id = split_bills.id
          AND p.user_id = auth.uid()
    ));

-- Creator can update/cancel their own
DROP POLICY IF EXISTS "split_bills_creator_update" ON split_bills;
CREATE POLICY "split_bills_creator_update"
    ON split_bills FOR UPDATE TO authenticated
    USING (auth.uid() = creator_id)
    WITH CHECK (auth.uid() = creator_id);

DROP POLICY IF EXISTS "split_bills_creator_delete" ON split_bills;
CREATE POLICY "split_bills_creator_delete"
    ON split_bills FOR DELETE TO authenticated
    USING (auth.uid() = creator_id);

-- INSERT only via SECURITY DEFINER splitbill-create RPC. No client-direct INSERT.


ALTER TABLE split_bill_participants ENABLE ROW LEVEL SECURITY;

-- Creator of the bill sees all participants on it
DROP POLICY IF EXISTS "split_bill_participants_creator_select" ON split_bill_participants;
CREATE POLICY "split_bill_participants_creator_select"
    ON split_bill_participants FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM split_bills b
        WHERE b.id = split_bill_participants.split_bill_id
          AND b.creator_id = auth.uid()
    ));

-- Participant sees their own row
DROP POLICY IF EXISTS "split_bill_participants_self_select" ON split_bill_participants;
CREATE POLICY "split_bill_participants_self_select"
    ON split_bill_participants FOR SELECT TO authenticated
    USING (user_id = auth.uid());

-- All mutations go through SECURITY DEFINER edge functions / RPCs


-- ── 4. UPDATED_AT TRIGGERS (reuse helper from M1 migration) ────────────────

DROP TRIGGER IF EXISTS trg_split_bills_updated_at ON split_bills;
CREATE TRIGGER trg_split_bills_updated_at
    BEFORE UPDATE ON split_bills
    FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();

DROP TRIGGER IF EXISTS trg_split_bill_participants_updated_at ON split_bill_participants;
CREATE TRIGGER trg_split_bill_participants_updated_at
    BEFORE UPDATE ON split_bill_participants
    FOR EACH ROW EXECUTE FUNCTION set_updated_at_timestamp();


-- ── 5. HELPER: invite code generation ──────────────────────────────────────
-- 6-char alphanumeric. Uppercase only, omit O/0/I/1 to avoid confusion.

CREATE OR REPLACE FUNCTION generate_split_bill_invite_code() RETURNS TEXT
LANGUAGE plpgsql AS $$
DECLARE
    chars  TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    code   TEXT;
    i      INT;
    exists_already BOOLEAN;
BEGIN
    LOOP
        code := '';
        FOR i IN 1..6 LOOP
            code := code || substr(chars, 1 + floor(random() * length(chars))::int, 1);
        END LOOP;
        SELECT EXISTS(SELECT 1 FROM split_bills WHERE invite_code = code) INTO exists_already;
        EXIT WHEN NOT exists_already;
    END LOOP;
    RETURN code;
END;
$$;
