-- ============================================================================
-- Migration: Split-bill PARTIAL PAYMENTS
-- ============================================================================
-- Turns `split_bill_participants.amount_paid` from a full-settle-only flag
-- (0 → amount_owed in one shot) into an ACCUMULATING running total, backed by
-- an immutable `split_payments` ledger — one row per payment event.
--
-- Design constraints preserved from the existing split stack:
--
--  * The settle path stays SERVER-SIDE. A debtor (non-creator) has no UPDATE
--    RLS on split_bill_participants — the creditor's own row is the only one a
--    creator may write. So the accumulation happens inside a SECURITY DEFINER
--    RPC that is granted to `service_role` ONLY (edge functions), never to
--    `authenticated`. Clients keep going through splitbill-* edge functions.
--
--  * NOT NULL currency columns. split_bill_participants already carries the
--    (currency_code, amount_owed_local, amount_paid_local, fx_rate_locked)
--    quartet; split_payments mirrors it. Omitting NOT NULL currency columns on
--    insert has produced 23502s in this repo before (see splitbill-create v15),
--    so every currency column here has a DEFAULT as well as NOT NULL.
--
--  * Amount clamping copies the pay_debt_from_source pattern
--    (20260521000000_pay_debt_rpc.sql): LEAST(p_amount, outstanding) under a
--    FOR UPDATE row lock, so concurrent payments can never over-settle.
-- ============================================================================


-- ── 1. SPLIT_PAYMENTS — immutable per-payment ledger ───────────────────────

CREATE TABLE IF NOT EXISTS public.split_payments (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    participant_id      UUID NOT NULL
                        REFERENCES public.split_bill_participants(id) ON DELETE CASCADE,

    -- Denormalised so a payment row is readable without a join, and so the
    -- bill-level history query stays a single-table scan.
    split_bill_id       UUID NOT NULL
                        REFERENCES public.split_bills(id) ON DELETE CASCADE,

    -- Amount in the BILL's settlement currency (matches amount_owed).
    amount              NUMERIC NOT NULL CHECK (amount > 0),
    currency            TEXT    NOT NULL DEFAULT 'GBP',

    -- Amount in the PAYER's display currency (matches amount_owed_local),
    -- frozen at the participant's accept-time FX rate.
    amount_local        NUMERIC NOT NULL DEFAULT 0 CHECK (amount_local >= 0),
    currency_local      TEXT    NOT NULL DEFAULT 'GBP',
    fx_rate_locked      NUMERIC NOT NULL DEFAULT 1 CHECK (fx_rate_locked > 0),

    -- Rail / method used for THIS payment (mirrors the participant columns).
    payment_method      TEXT CHECK (payment_method IS NULL OR payment_method IN
                            ('pis','cash','paypal','monzo','revolut','wise','cashapp','bank')),
    settle_rail         TEXT CHECK (settle_rail IS NULL OR settle_rail IN
                            ('paypal','monzo','revolut','wise','cashapp','bank','cash')),
    payment_reference   TEXT,
    note                TEXT,

    -- Optional dedup token supplied by the caller. When present, a retry of the
    -- same logical payment is a no-op instead of a double-charge (the previous
    -- full-settle path relied on `status = 'paid'` for this, which no longer
    -- short-circuits a partially-paid participant).
    idempotency_key     TEXT,

    created_by          UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_split_payments_participant
    ON public.split_payments (participant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_split_payments_bill
    ON public.split_payments (split_bill_id, created_at DESC);

-- Partial unique index: only rows that actually carry a token are deduped.
CREATE UNIQUE INDEX IF NOT EXISTS uq_split_payments_idempotency
    ON public.split_payments (participant_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

COMMENT ON TABLE public.split_payments IS
    'Immutable ledger of individual payments against a split_bill_participants row. '
    'Sum(amount) per participant == split_bill_participants.amount_paid. '
    'Written ONLY by apply_split_payment (SECURITY DEFINER, service_role).';
COMMENT ON COLUMN public.split_payments.amount IS
    'Payment amount in the BILL currency (same denomination as split_bill_participants.amount_owed).';
COMMENT ON COLUMN public.split_payments.amount_local IS
    'Same payment expressed in the payer''s currency_local, at fx_rate_locked.';
COMMENT ON COLUMN public.split_payments.idempotency_key IS
    'Optional caller-supplied dedup token. Unique per participant when non-NULL.';


-- ── 1b. DECLARED-BUT-UNCONFIRMED AMOUNT ────────────────────────────────────
-- The no-screenshot settle path is a two-step handshake: the debtor declares
-- "I've paid X", then the creditor confirms it landed. Before partial payments
-- there was nothing to carry between the two steps — confirmation always meant
-- "the whole share". Now the debtor can declare a partial amount, so it has to
-- survive until the creditor presses Confirm.
--
-- NULLABLE on purpose: NULL means "no outstanding declaration" and the confirm
-- step falls back to the full remainder, i.e. byte-identical legacy behaviour.
-- apply_split_payment clears both columns whenever a payment lands.
ALTER TABLE public.split_bill_participants
    ADD COLUMN IF NOT EXISTS pending_amount       NUMERIC
        CHECK (pending_amount IS NULL OR pending_amount > 0),
    ADD COLUMN IF NOT EXISTS pending_amount_local NUMERIC
        CHECK (pending_amount_local IS NULL OR pending_amount_local > 0);

COMMENT ON COLUMN public.split_bill_participants.pending_amount IS
    'Amount (BILL currency) the debtor declared they paid, awaiting creditor confirmation. '
    'NULL = no declaration; the confirm step then settles the full remainder.';
COMMENT ON COLUMN public.split_bill_participants.pending_amount_local IS
    'Same declaration in the payer''s currency_code. Display only — pending_amount is authoritative.';


-- ── 2. ROW-LEVEL SECURITY ──────────────────────────────────────────────────
-- Mirrors split_bill_participants: the bill creator sees every payment on the
-- bill; a participant sees the payments on their own row. NO client INSERT /
-- UPDATE / DELETE policies exist — all writes go through apply_split_payment,
-- which runs as SECURITY DEFINER from the edge functions. This is deliberate:
-- the no-screenshot settle path is executed SERVER-SIDE precisely because the
-- debtor has no RLS grant to move money on the creditor's row.

ALTER TABLE public.split_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "split_payments_creator_select" ON public.split_payments;
CREATE POLICY "split_payments_creator_select"
    ON public.split_payments FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.split_bills b
        WHERE b.id = split_payments.split_bill_id
          AND b.creator_id = auth.uid()
    ));

DROP POLICY IF EXISTS "split_payments_participant_select" ON public.split_payments;
CREATE POLICY "split_payments_participant_select"
    ON public.split_payments FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.split_bill_participants p
        WHERE p.id = split_payments.participant_id
          AND p.user_id = auth.uid()
    ));


-- ── 3. BACKFILL — existing full settles become one ledger row each ─────────
-- Every already-paid participant gets a synthetic payment row so that
-- SUM(split_payments.amount) === amount_paid holds for historical bills too
-- (the payment-history UI would otherwise show "paid" with an empty list).

INSERT INTO public.split_payments (
    participant_id, split_bill_id, amount, currency,
    amount_local, currency_local, fx_rate_locked,
    payment_method, settle_rail, payment_reference,
    idempotency_key, created_by, created_at
)
SELECT
    p.id,
    p.split_bill_id,
    p.amount_paid,
    COALESCE(b.currency, 'GBP'),
    COALESCE(NULLIF(p.amount_paid_local, 0), p.amount_paid),
    COALESCE(NULLIF(p.currency_code, ''), b.currency, 'GBP'),
    COALESCE(NULLIF(p.fx_rate_locked, 0), 1),
    p.payment_method,
    p.settle_rail,
    p.payment_reference,
    'backfill:' || p.id::text,
    p.user_id,
    COALESCE(p.paid_at, p.updated_at, p.created_at)
FROM public.split_bill_participants p
JOIN public.split_bills b ON b.id = p.split_bill_id
WHERE p.amount_paid > 0
  AND NOT EXISTS (
      SELECT 1 FROM public.split_payments sp WHERE sp.participant_id = p.id
  );


-- ── 4. apply_split_payment — the ONLY writer of amount_paid ────────────────
-- Clamps to what is still outstanding (LEAST, exactly like
-- pay_debt_from_source), appends a split_payments row, accumulates
-- amount_paid / amount_paid_local, and only flips status to 'paid' when the
-- share is fully covered.
--
-- p_amount NULL  → pay the whole remaining balance (the legacy full-settle
--                  behaviour, so existing call sites keep working unchanged).

CREATE OR REPLACE FUNCTION public.apply_split_payment(
    p_participant_id    uuid,
    p_amount            numeric DEFAULT NULL,
    p_method            text    DEFAULT NULL,
    p_settle_rail       text    DEFAULT NULL,
    p_payment_reference text    DEFAULT NULL,
    p_note              text    DEFAULT NULL,
    p_created_by        uuid    DEFAULT NULL,
    p_idempotency_key   text    DEFAULT NULL,
    OUT payment_id            uuid,
    OUT duplicate             boolean,
    OUT applied_amount        numeric,
    OUT applied_amount_local  numeric,
    OUT new_amount_paid       numeric,
    OUT new_amount_paid_local numeric,
    OUT remaining_amount      numeric,
    OUT fully_paid            boolean,
    OUT bill_id               uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_owed        numeric;
    v_paid        numeric;
    v_owed_local  numeric;
    v_paid_local  numeric;
    v_fx          numeric;
    v_curr_local  text;
    v_bill_curr   text;
    v_bill_status text;
    v_status      text;
    v_existing    public.split_payments%ROWTYPE;
BEGIN
    -- Lock the debtor row for the duration of the transaction so two
    -- concurrent payments cannot both read the same outstanding balance.
    SELECT p.split_bill_id,
           p.amount_owed,
           COALESCE(p.amount_paid, 0),
           COALESCE(NULLIF(p.amount_owed_local, 0), p.amount_owed),
           COALESCE(p.amount_paid_local, 0),
           COALESCE(NULLIF(p.fx_rate_locked, 0), 1),
           COALESCE(NULLIF(p.currency_code, ''), b.currency, 'GBP'),
           COALESCE(b.currency, 'GBP'),
           b.status,
           p.status
      INTO bill_id, v_owed, v_paid, v_owed_local, v_paid_local,
           v_fx, v_curr_local, v_bill_curr, v_bill_status, v_status
      FROM public.split_bill_participants p
      JOIN public.split_bills b ON b.id = p.split_bill_id
     WHERE p.id = p_participant_id
     FOR UPDATE OF p;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'participant_not_found';
    END IF;

    IF v_bill_status <> 'open' THEN
        RAISE EXCEPTION 'bill_not_open:%', v_bill_status;
    END IF;

    -- Idempotent retry: return the already-recorded payment untouched.
    IF p_idempotency_key IS NOT NULL THEN
        SELECT * INTO v_existing
          FROM public.split_payments
         WHERE participant_id = p_participant_id
           AND idempotency_key = p_idempotency_key;
        IF FOUND THEN
            payment_id            := v_existing.id;
            duplicate             := true;
            applied_amount        := 0;
            applied_amount_local  := 0;
            new_amount_paid       := v_paid;
            new_amount_paid_local := v_paid_local;
            remaining_amount      := GREATEST(0, v_owed - v_paid);
            fully_paid            := (v_status = 'paid');
            RETURN;
        END IF;
    END IF;

    remaining_amount := GREATEST(0, v_owed - v_paid);

    IF remaining_amount <= 0 THEN
        RAISE EXCEPTION 'already_settled';
    END IF;

    IF p_amount IS NOT NULL AND p_amount <= 0 THEN
        RAISE EXCEPTION 'amount_required';
    END IF;

    -- Clamp: never let a payment exceed what is still owed.
    applied_amount := LEAST(COALESCE(p_amount, remaining_amount), remaining_amount);

    new_amount_paid  := v_paid + applied_amount;
    fully_paid       := new_amount_paid >= v_owed - 0.005;
    remaining_amount := GREATEST(0, v_owed - new_amount_paid);

    -- Local (payer-currency) leg. On the FINAL payment we snap to the exact
    -- owed_local so repeated fx multiplications can never leave a residue.
    IF fully_paid THEN
        applied_amount_local  := GREATEST(0, v_owed_local - v_paid_local);
        new_amount_paid_local := v_owed_local;
        new_amount_paid       := v_owed;
        -- Snap the BILL-currency applied amount too, not just the running
        -- total: the row inserted into split_payments below must be the
        -- snapped figure or SUM(split_payments.amount) drifts from
        -- amount_paid by the sub-cent the snap absorbed.
        applied_amount        := GREATEST(0, v_owed - v_paid);
        remaining_amount      := 0;
    ELSE
        applied_amount_local  := LEAST(applied_amount * v_fx,
                                       GREATEST(0, v_owed_local - v_paid_local));
        new_amount_paid_local := v_paid_local + applied_amount_local;
    END IF;

    INSERT INTO public.split_payments (
        participant_id, split_bill_id, amount, currency,
        amount_local, currency_local, fx_rate_locked,
        payment_method, settle_rail, payment_reference, note,
        idempotency_key, created_by
    ) VALUES (
        p_participant_id, bill_id, applied_amount, v_bill_curr,
        applied_amount_local, v_curr_local, v_fx,
        p_method, p_settle_rail, p_payment_reference, p_note,
        p_idempotency_key, p_created_by
    )
    RETURNING id INTO payment_id;

    UPDATE public.split_bill_participants
       SET amount_paid       = new_amount_paid,
           amount_paid_local = new_amount_paid_local,
           payment_method    = COALESCE(p_method, payment_method),
           settle_rail       = COALESCE(p_settle_rail, settle_rail),
           payment_reference = COALESCE(p_payment_reference, payment_reference),
           -- A landed payment supersedes any outstanding declaration.
           pending_amount       = NULL,
           pending_amount_local = NULL,
           -- Only a FULLY covered share flips to 'paid'. A partially paid
           -- pending slot is promoted to 'accepted' so the bill-completion
           -- count (which excludes only paid/declined) still blocks.
           status            = CASE
                                   WHEN fully_paid THEN 'paid'
                                   WHEN status = 'pending' THEN 'accepted'
                                   ELSE status
                               END,
           paid_at           = CASE WHEN fully_paid THEN NOW() ELSE paid_at END
     WHERE id = p_participant_id;

    duplicate := false;
END;
$$;

COMMENT ON FUNCTION public.apply_split_payment(uuid, numeric, text, text, text, text, uuid, text) IS
    'Append a (possibly partial) payment to a split-bill participant. Clamps to the '
    'outstanding balance under a row lock, writes a split_payments row, accumulates '
    'amount_paid/amount_paid_local, and flips status to paid only when fully covered. '
    'p_amount NULL = pay the whole remainder. service_role only — the debtor has no '
    'RLS grant on the creditor''s row, which is why settling runs server-side.';

-- Lock this down to the edge functions. `REVOKE FROM anon` would be a no-op
-- because anon inherits EXECUTE via PUBLIC — revoke from PUBLIC instead.
REVOKE ALL ON FUNCTION public.apply_split_payment(uuid, numeric, text, text, text, text, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.apply_split_payment(uuid, numeric, text, text, text, text, uuid, text) FROM anon;
REVOKE ALL ON FUNCTION public.apply_split_payment(uuid, numeric, text, text, text, text, uuid, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.apply_split_payment(uuid, numeric, text, text, text, text, uuid, text) TO service_role;


-- ── 5. reverse_split_payments — used by the creator's "mark as unpaid" ─────
-- The existing un-settle path sets amount_paid = 0 directly; with a ledger in
-- play that would orphan the payment rows. This helper wipes both sides
-- together so the invariant SUM(split_payments.amount) == amount_paid holds.

CREATE OR REPLACE FUNCTION public.reverse_split_payments(
    p_participant_id uuid
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_creator uuid;
BEGIN
    SELECT b.creator_id INTO v_creator
      FROM public.split_bill_participants p
      JOIN public.split_bills b ON b.id = p.split_bill_id
     WHERE p.id = p_participant_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'participant_not_found';
    END IF;

    -- SECURITY DEFINER bypasses RLS, so the ownership check has to be explicit.
    -- auth.uid() is NULL for the service_role edge-function callers, which is
    -- how they stay allowed; an authenticated caller must be the bill creator.
    IF auth.uid() IS NOT NULL AND auth.uid() <> v_creator THEN
        RAISE EXCEPTION 'not_bill_creator';
    END IF;

    DELETE FROM public.split_payments WHERE participant_id = p_participant_id;

    UPDATE public.split_bill_participants
       SET amount_paid          = 0,
           amount_paid_local    = 0,
           pending_amount       = NULL,
           pending_amount_local = NULL,
           paid_at              = NULL,
           status            = CASE WHEN status = 'paid' THEN 'accepted' ELSE status END
     WHERE id = p_participant_id;
END;
$$;

COMMENT ON FUNCTION public.reverse_split_payments(uuid) IS
    'Clear every payment on a participant and reset amount_paid/amount_paid_local to 0. '
    'Backs the creator-facing "mark as unpaid" action; callers other than service_role '
    'must be the bill creator (checked in-body, since SECURITY DEFINER bypasses RLS).';

-- anon inherits EXECUTE through PUBLIC, so revoking from anon alone is a no-op —
-- strip PUBLIC first, then re-grant only the roles that should have it.
REVOKE ALL ON FUNCTION public.reverse_split_payments(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reverse_split_payments(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.reverse_split_payments(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reverse_split_payments(uuid) TO service_role;


-- ── 6. get_split_payments — history for the bill detail screen ────────────
-- A plain PostgREST select on split_payments already works under the RLS
-- policies above; this RPC exists only so the client can fetch a whole bill's
-- history (creator view) and its own rows (participant view) in one call with
-- a stable shape.

CREATE OR REPLACE FUNCTION public.get_split_payments(p_bill_id uuid)
RETURNS TABLE (
    id                uuid,
    participant_id    uuid,
    amount            numeric,
    currency          text,
    amount_local      numeric,
    currency_local    text,
    settle_rail       text,
    payment_method    text,
    payment_reference text,
    note              text,
    created_at        timestamptz
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
    SELECT sp.id, sp.participant_id, sp.amount, sp.currency,
           sp.amount_local, sp.currency_local, sp.settle_rail,
           sp.payment_method, sp.payment_reference, sp.note, sp.created_at
      FROM public.split_payments sp
     WHERE sp.split_bill_id = p_bill_id
     ORDER BY sp.created_at DESC;
$$;

COMMENT ON FUNCTION public.get_split_payments(uuid) IS
    'Payment history for a bill. SECURITY INVOKER — the split_payments RLS policies '
    'decide whether the caller sees the whole bill (creator) or only their own row.';

REVOKE ALL ON FUNCTION public.get_split_payments(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_split_payments(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_split_payments(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_split_payments(uuid) TO service_role;
