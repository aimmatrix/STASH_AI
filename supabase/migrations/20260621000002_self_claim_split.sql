-- Self-claim split bills: organizer shares a scanned receipt; friends tap the
-- items THEY ordered and the per-person shares are computed live (client-side)
-- and frozen authoritatively when the organizer finalizes.
--
-- This migration is ADDITIVE and backward-compatible:
--   * `claim_mode` defaults to 'creator' → every existing bill behaves exactly
--     as before (organizer assigns items).
--   * The new participant RLS policies are defence-in-depth: all edge-fn writes
--     go through the service-role client (which bypasses RLS), but if a client
--     ever writes split_item_claims directly, it may only touch its OWN claims.
--   * The existing creator-mutate-only policies on split_item_claims are KEPT.
--   * `_split_bill_is_creator` / `_split_bill_has_participant` are UNCHANGED.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1) Claim mode on the bill
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.split_bills
  ADD COLUMN IF NOT EXISTS claim_mode text NOT NULL DEFAULT 'creator'
  CHECK (claim_mode IN ('creator','self'));

-- ─────────────────────────────────────────────────────────────────────────────
-- 2) Participant self-claim RLS on split_item_claims (KEEP existing creator
--    policies). An ACCEPTED participant may write claims ONLY for their own
--    participant_id. Policies are additive — Postgres OR-combines permissive
--    policies, so the creator policies and these participant policies coexist.
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS split_item_claims_participant_insert ON public.split_item_claims;
CREATE POLICY split_item_claims_participant_insert ON public.split_item_claims FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.split_bill_participants p
    WHERE p.id = participant_id AND p.user_id = auth.uid() AND p.status = 'accepted'));

DROP POLICY IF EXISTS split_item_claims_participant_update ON public.split_item_claims;
CREATE POLICY split_item_claims_participant_update ON public.split_item_claims FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.split_bill_participants p
    WHERE p.id = participant_id AND p.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.split_bill_participants p
    WHERE p.id = participant_id AND p.user_id = auth.uid() AND p.status = 'accepted'));

DROP POLICY IF EXISTS split_item_claims_participant_delete ON public.split_item_claims;
CREATE POLICY split_item_claims_participant_delete ON public.split_item_claims FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.split_bill_participants p
    WHERE p.id = participant_id AND p.user_id = auth.uid()));

-- ─────────────────────────────────────────────────────────────────────────────
-- 3) RPC to fetch line items + aggregate claimed qty by invite code
--    (RLS-bypassing, gate on code) so a joiner who is NOT yet a participant can
--    see the receipt to claim. SECURITY DEFINER; only OPEN bills; only the
--    receipt shape (no amount_owed / participant PII leaks). The invite code IS
--    the access token, mirroring get_split_bill_preview / _open_slots.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_split_bill_items(p_code text)
RETURNS TABLE (id uuid, name text, quantity numeric, unit_price numeric, line_total numeric, kind text, claimed_qty numeric)
LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT li.id, li.name, li.quantity, li.unit_price, li.line_total, li.kind,
         COALESCE((SELECT SUM(c.claimed_qty) FROM public.split_item_claims c WHERE c.line_item_id = li.id),0)
  FROM public.split_line_items li
  JOIN public.split_bills b ON b.id = li.split_bill_id
  WHERE b.invite_code = upper(p_code) AND b.status = 'open';
$$;
REVOKE ALL ON FUNCTION public.get_split_bill_items(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_split_bill_items(text) TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4) Surface `claim_mode` on the join-by-code preview so the join screen knows
--    whether to render the self-claim picker. RLS-bypassing, gated on the
--    invite code (same access model as the existing preview). Appended as the
--    LAST column to keep the existing positional/named contract stable for any
--    caller selecting the original columns.
-- ─────────────────────────────────────────────────────────────────────────────
-- Postgres cannot change a function's RETURNS TABLE columns via CREATE OR REPLACE
-- (adding claim_mode changes the return type), so DROP first. No DB object depends
-- on it (called only via RPC); the GRANT is re-applied below. Live def verified to
-- be the same 12 columns this migration preserves before appending claim_mode.
DROP FUNCTION IF EXISTS public.get_split_bill_preview(text);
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
    completed_at timestamptz,
    claim_mode text
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT b.id, b.creator_id, b.title, b.total_amount, b.currency,
           b.status, b.direction, b.payee_contact_name, b.invite_code,
           b.payee_bank_account_id, b.created_at, b.completed_at, b.claim_mode
    FROM public.split_bills b
    WHERE b.invite_code = upper(p_code)
    LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.get_split_bill_preview(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_split_bill_preview(text) TO authenticated;
