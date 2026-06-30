-- Settle-up fields on each debtor row + widen payment_method for the new rails.
-- Additive: settle_rail/proof_url/proof_status default to NULL/'none'. The
-- amount_owed_local NOT NULL / currency columns are untouched (no 23502 risk).
-- payment_reference ALREADY EXISTS (was the dormant TrueLayer payment_id) — only
-- re-purposed here as the OCR/human match ref; no new column.
ALTER TABLE public.split_bill_participants
    ADD COLUMN IF NOT EXISTS settle_rail TEXT
        CHECK (settle_rail IS NULL OR settle_rail IN
            ('paypal','monzo','revolut','wise','cashapp','bank','cash')),
    ADD COLUMN IF NOT EXISTS proof_url TEXT,
    ADD COLUMN IF NOT EXISTS proof_status TEXT NOT NULL DEFAULT 'none'
        CHECK (proof_status IN ('none','submitted','verified','rejected'));

-- Widen the auto-named payment_method CHECK (was ('pis','cash') only).
ALTER TABLE public.split_bill_participants
    DROP CONSTRAINT IF EXISTS split_bill_participants_payment_method_check;
ALTER TABLE public.split_bill_participants
    ADD CONSTRAINT split_bill_participants_payment_method_check
    CHECK (payment_method IS NULL OR payment_method IN
        ('pis','cash','paypal','monzo','revolut','wise','cashapp','bank'));

COMMENT ON COLUMN public.split_bill_participants.settle_rail IS
    'Rail the debtor used to settle (payment_handles.kind | cash). NULL until chosen.';
COMMENT ON COLUMN public.split_bill_participants.payment_reference IS
    'Short unique settle reference (STASH-XXXX) shown to the payer and matched by OCR.';
