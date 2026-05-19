-- Adds a direction column so a bill can represent either:
--   * 'owed_to_me'   — creator paid the expense; participants owe them. This
--                      is the existing behavior and stays the default.
--   * 'i_owe_them'   — creator owes the participants (e.g. a friend paid for
--                      you and isn't on the app, but you want to track that
--                      you owe them their share). When the creator hits
--                      "Mark paid" against a participant, it means the
--                      creator paid that person back.
--
-- Direction is fixed on create — there's no reason to flip it mid-bill, and
-- doing so would silently invert the dashboard totals.

ALTER TABLE public.split_bills
    ADD COLUMN IF NOT EXISTS direction text NOT NULL DEFAULT 'owed_to_me'
    CHECK (direction IN ('owed_to_me', 'i_owe_them'));
