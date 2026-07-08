-- Reveal the creditor's payable methods to a debtor on an OPEN bill, gated like
-- get_split_bill_items (invite code is the access token). Returns bank_fields AS
-- CIPHERTEXT; the edge fn decrypts. Two callers:
--   (A) app: an authenticated participant/creator of the bill (auth.uid()).
--   (B) service-role: the Plan B web flow calls this via a service-role edge fn
--       (auth.uid() is NULL), passing an ACCEPTED participant slot id as the
--       access token. Hence the service_role grant; there is no direct anon
--       grant — unauthenticated web callers never reach this function directly.
CREATE OR REPLACE FUNCTION public.get_bill_payment_methods(
    p_code           text,
    p_participant_id uuid DEFAULT NULL
)
RETURNS TABLE (
    id uuid, kind text, label text, handle text,
    bank_country text, bank_fields text, currency_code text, is_default boolean
)
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public
AS $$
DECLARE
    v_bill_id    uuid;
    v_creator_id uuid;
    v_authorised boolean := false;
BEGIN
    SELECT b.id, b.creator_id INTO v_bill_id, v_creator_id
      FROM public.split_bills b
     WHERE b.invite_code = upper(p_code) AND b.status = 'open'
     LIMIT 1;
    IF v_bill_id IS NULL THEN RETURN; END IF;

    IF auth.uid() IS NOT NULL THEN
        IF auth.uid() = v_creator_id THEN
            v_authorised := true;
        ELSIF EXISTS (SELECT 1 FROM public.split_bill_participants p
                       WHERE p.split_bill_id = v_bill_id AND p.user_id = auth.uid()) THEN
            v_authorised := true;
        END IF;
    END IF;

    IF NOT v_authorised AND p_participant_id IS NOT NULL THEN
        -- Reveal only for a CLAIMED (accepted) or already-paid slot. A merely
        -- invited/pending row (even one linked to a user_id) must NOT leak the
        -- creditor's payable details. Authenticated participants are covered by
        -- branch (A) above regardless of status.
        IF EXISTS (SELECT 1 FROM public.split_bill_participants p
                    WHERE p.id = p_participant_id AND p.split_bill_id = v_bill_id
                      AND p.status IN ('accepted', 'paid')) THEN
            v_authorised := true;
        END IF;
    END IF;

    IF NOT v_authorised THEN RETURN; END IF;

    RETURN QUERY
    SELECT h.id, h.kind, h.label, h.handle, h.bank_country,
           h.bank_fields, h.currency_code, h.is_default
      FROM public.payment_handles h
      JOIN public.split_bills b ON b.id = v_bill_id
     WHERE h.user_id = v_creator_id
     ORDER BY h.is_default DESC,
              (h.currency_code IS NOT DISTINCT FROM b.currency) DESC,
              h.created_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_bill_payment_methods(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_bill_payment_methods(text, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_bill_payment_methods(text, uuid) TO service_role;
