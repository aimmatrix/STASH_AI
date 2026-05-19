-- Fix RLS infinite recursion on split_bills <-> split_bill_participants.
--
-- The original policies referenced each other across tables:
--   * split_bills.split_bills_participant_select        EXISTS (SELECT FROM split_bill_participants ...)
--   * split_bill_participants.split_bill_participants_creator_select  EXISTS (SELECT FROM split_bills ...)
-- When the user queries either table, Postgres applies RLS on the joined
-- table too, which re-enters the original table's RLS, looping until it
-- aborts with `42P17 infinite recursion detected in policy for relation`.
--
-- The fix: route the cross-table check through a SECURITY DEFINER helper
-- that runs with the function owner's privileges (postgres), so the RLS on
-- the *other* table doesn't fire. The helpers stay STABLE so the planner
-- can cache them per-statement.

-- ── Helpers ────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public._split_bill_is_creator(bill_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.split_bills
        WHERE id = bill_id AND creator_id = auth.uid()
    );
$$;

CREATE OR REPLACE FUNCTION public._split_bill_has_participant(bill_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.split_bill_participants
        WHERE split_bill_id = bill_id AND user_id = auth.uid()
    );
$$;

REVOKE ALL ON FUNCTION public._split_bill_is_creator(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public._split_bill_has_participant(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public._split_bill_is_creator(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public._split_bill_has_participant(uuid) TO authenticated;

-- ── Repoint policies through the helpers ───────────────────────────────────

DROP POLICY IF EXISTS "split_bills_participant_select" ON public.split_bills;
CREATE POLICY "split_bills_participant_select"
    ON public.split_bills FOR SELECT TO authenticated
    USING (public._split_bill_has_participant(id));

DROP POLICY IF EXISTS "split_bill_participants_creator_select" ON public.split_bill_participants;
CREATE POLICY "split_bill_participants_creator_select"
    ON public.split_bill_participants FOR SELECT TO authenticated
    USING (public._split_bill_is_creator(split_bill_id));
