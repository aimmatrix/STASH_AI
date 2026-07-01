-- Self-claim bills: organizer finalization timestamp (server-written only).
ALTER TABLE public.split_bills
    ADD COLUMN IF NOT EXISTS finalized_at TIMESTAMPTZ;

COMMENT ON COLUMN public.split_bills.finalized_at IS
    'When the organizer finalized owed amounts on a self-claim bill. Set by splitbill-finalize only.';
