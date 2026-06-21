-- Self-claim split bills create participants with amount_owed = 0 (the organizer's
-- own slot, pre-added friend slots, and self-added joiners) — the real owed amount
-- is only known once they claim items and the organizer finalizes. The original
-- CHECK (amount_owed > 0) blocked that at INSERT (splitbill-create self mode +
-- splitbill-self-claim self-add). Relax to >= 0.
--
-- Backward compatible: every existing row has amount_owed > 0; the creator-assign
-- flow still validates amountOwed > 0 in splitbill-create before insert.
ALTER TABLE public.split_bill_participants
  DROP CONSTRAINT IF EXISTS split_bill_participants_amount_owed_check;
ALTER TABLE public.split_bill_participants
  ADD CONSTRAINT split_bill_participants_amount_owed_check CHECK (amount_owed >= 0);
