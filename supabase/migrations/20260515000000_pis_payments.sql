-- ============================================================================
-- Migration: TrueLayer PIS payment attempts for Split Bill
-- ============================================================================
-- `split_bill_participants` is owned by the parallel Split Bill PR. This table
-- stores participant_id as UUID with an index for now. Add the FK once both PRs
-- merge:
--
--   ALTER TABLE public.pis_payments
--     ADD CONSTRAINT pis_payments_participant_id_fkey
--     FOREIGN KEY (participant_id)
--     REFERENCES public.split_bill_participants(id)
--     DEFERRABLE INITIALLY DEFERRED;
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.pis_payments (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_id     TEXT NOT NULL UNIQUE,
    participant_id UUID NOT NULL,
    state          TEXT NOT NULL DEFAULT 'pending'
                   CHECK (state IN (
                       'pending',
                       'authorization_required',
                       'authorizing',
                       'authorized',
                       'executed',
                       'settled',
                       'creditable',
                       'failed',
                       'canceled',
                       'unknown'
                   )),
    amount_minor   BIGINT NOT NULL CHECK (amount_minor > 0),
    currency       TEXT NOT NULL DEFAULT 'GBP' CHECK (char_length(currency) = 3),
    hpp_url        TEXT NOT NULL,
    executed_at    TIMESTAMPTZ,
    raw_event      JSONB,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pis_payments_participant_id
    ON public.pis_payments (participant_id);

CREATE INDEX IF NOT EXISTS idx_pis_payments_state
    ON public.pis_payments (state);

COMMENT ON TABLE public.pis_payments IS
    'TrueLayer Payments v3 payment attempts for Split Bill participants. FK to split_bill_participants is deferred until the Split Bill PR lands.';
COMMENT ON COLUMN public.pis_payments.payment_id IS
    'TrueLayer Payments v3 id.';
COMMENT ON COLUMN public.pis_payments.hpp_url IS
    'Hosted Payment Page URL returned to the app for bank authorisation.';

CREATE OR REPLACE FUNCTION public.set_pis_payments_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_pis_payments_updated_at ON public.pis_payments;
CREATE TRIGGER trg_pis_payments_updated_at
    BEFORE UPDATE ON public.pis_payments
    FOR EACH ROW EXECUTE FUNCTION public.set_pis_payments_updated_at();

-- Dynamic helper so this migration can apply before split_bill_participants
-- and split_bills exist. Once the Split Bill migration lands, this starts
-- enforcing participant/creator ownership without needing to rewrite policy SQL.
CREATE OR REPLACE FUNCTION public.can_select_pis_payment(payment_participant_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    allowed BOOLEAN := FALSE;
    current_user_id UUID := auth.uid();
    participant_checks TEXT[] := ARRAY[]::TEXT[];
    bill_checks TEXT[] := ARRAY[]::TEXT[];
    ownership_sql TEXT;
BEGIN
    IF current_user_id IS NULL THEN
        RETURN FALSE;
    END IF;

    IF to_regclass('public.split_bill_participants') IS NULL
        OR to_regclass('public.split_bills') IS NULL THEN
        RETURN FALSE;
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'split_bill_participants'
          AND column_name = 'user_id'
    ) THEN
        participant_checks := participant_checks || 'p.user_id = $2';
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'split_bill_participants'
          AND column_name = 'participant_user_id'
    ) THEN
        participant_checks := participant_checks || 'p.participant_user_id = $2';
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'split_bill_participants'
          AND column_name = 'payer_user_id'
    ) THEN
        participant_checks := participant_checks || 'p.payer_user_id = $2';
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'split_bills'
          AND column_name = 'creator_id'
    ) THEN
        bill_checks := bill_checks || 'b.creator_id = $2';
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'split_bills'
          AND column_name = 'user_id'
    ) THEN
        bill_checks := bill_checks || 'b.user_id = $2';
    END IF;

    IF array_length(participant_checks || bill_checks, 1) IS NULL THEN
        RETURN FALSE;
    END IF;

    ownership_sql := array_to_string(participant_checks || bill_checks, ' OR ');

    EXECUTE format($sql$
        SELECT EXISTS (
            SELECT 1
            FROM public.split_bill_participants p
            JOIN public.split_bills b ON b.id = p.split_bill_id
            WHERE p.id = $1
              AND (%s)
        )
    $sql$, ownership_sql)
    INTO allowed
    USING payment_participant_id, current_user_id;

    RETURN COALESCE(allowed, FALSE);
EXCEPTION
    WHEN undefined_column OR undefined_table THEN
        RETURN FALSE;
END;
$$;

REVOKE ALL ON FUNCTION public.can_select_pis_payment(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_select_pis_payment(UUID) TO authenticated;

ALTER TABLE public.pis_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "pis_payments_participant_select" ON public.pis_payments;
CREATE POLICY "pis_payments_participant_select"
    ON public.pis_payments FOR SELECT TO authenticated
    USING (public.can_select_pis_payment(participant_id));

-- No authenticated INSERT/UPDATE/DELETE policies. Edge functions use the
-- service-role client, which bypasses RLS; clients can only read rows they own.
