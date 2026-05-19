-- Allow the bill's creator to add / rename / remove participants directly via
-- RLS so the edit screen doesn't need a dedicated edge function. INSERT here
-- is safe — the bill itself can only be created via the SECURITY DEFINER
-- splitbill-create edge function, so a client cannot mint participants out of
-- thin air without first owning a parent bill. Uses the existing recursion-
-- safe helper from 20260518000000_split_bills_rls_recursion_fix.sql.

CREATE POLICY "split_bill_participants_creator_insert"
    ON public.split_bill_participants FOR INSERT TO authenticated
    WITH CHECK (public._split_bill_is_creator(split_bill_id));

CREATE POLICY "split_bill_participants_creator_update"
    ON public.split_bill_participants FOR UPDATE TO authenticated
    USING (public._split_bill_is_creator(split_bill_id))
    WITH CHECK (public._split_bill_is_creator(split_bill_id));

CREATE POLICY "split_bill_participants_creator_delete"
    ON public.split_bill_participants FOR DELETE TO authenticated
    USING (public._split_bill_is_creator(split_bill_id));
