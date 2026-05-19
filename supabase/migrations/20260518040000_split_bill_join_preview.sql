-- RLS-bypassing previews for the join-by-code flow.
--
-- Problem: split_bills SELECT is gated to (creator) OR (already-joined
-- participant), so an invitee who hasn't accepted yet can't read the bill
-- they're being asked to join — the join screen renders "Bill not found".
--
-- Fix: two SECURITY DEFINER helpers that return only the minimum info a
-- joiner needs to make an informed choice (bill title, total, currency,
-- direction, payee, and the list of unclaimed pending slots).
--
-- These bypass RLS but only expose data that a person holding the invite
-- code is meant to see anyway — the code itself is the access token.

CREATE OR REPLACE FUNCTION public.get_split_bill_preview(p_code text)
RETURNS TABLE(
    id uuid,
    creator_id uuid,
    title text,
    total_amount numeric,
    currency text,
    status text,
    direction text,
    payee_contact_name text,
    invite_code text,
    payee_bank_account_id uuid,
    created_at timestamptz,
    completed_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT b.id, b.creator_id, b.title, b.total_amount, b.currency,
           b.status, b.direction, b.payee_contact_name, b.invite_code,
           b.payee_bank_account_id, b.created_at, b.completed_at
    FROM public.split_bills b
    WHERE b.invite_code = upper(p_code)
    LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_split_bill_open_slots(p_code text)
RETURNS TABLE(
    id uuid,
    split_bill_id uuid,
    user_id uuid,
    contact_name text,
    amount_owed numeric,
    amount_paid numeric,
    status text,
    payment_method text,
    payment_reference text,
    paid_at timestamptz,
    is_self boolean,
    created_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT p.id, p.split_bill_id, p.user_id, p.contact_name, p.amount_owed,
           p.amount_paid, p.status, p.payment_method, p.payment_reference,
           p.paid_at, p.is_self, p.created_at
    FROM public.split_bill_participants p
    INNER JOIN public.split_bills b ON b.id = p.split_bill_id
    WHERE b.invite_code = upper(p_code)
      AND b.status = 'open'
      AND p.user_id IS NULL
      AND p.status = 'pending'
      AND p.is_self = false
    ORDER BY p.created_at ASC;
$$;

REVOKE ALL ON FUNCTION public.get_split_bill_preview(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_split_bill_open_slots(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_split_bill_preview(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_split_bill_open_slots(text) TO authenticated;
