-- Adds the "named payee" and "self debtor" model that lets a user track:
--   * who paid the bill up-front (the creditor), and
--   * which participant row represents the user's own share, separate from
--     the other debtors in the group.
--
-- Used by direction='i_owe_them' bills. For direction='owed_to_me' bills,
-- payee_contact_name stays NULL (the creator is the implicit payee) and
-- is_self stays FALSE on all rows.

ALTER TABLE public.split_bills
    ADD COLUMN IF NOT EXISTS payee_contact_name TEXT;

ALTER TABLE public.split_bill_participants
    ADD COLUMN IF NOT EXISTS is_self BOOLEAN NOT NULL DEFAULT FALSE;
