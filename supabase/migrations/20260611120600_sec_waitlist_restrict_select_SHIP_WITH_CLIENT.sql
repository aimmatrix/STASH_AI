-- ⚠️ DO NOT APPLY TO PROD AHEAD OF THE pro-tier CLIENT RELEASE.
-- This tightens waitlist SELECT to own-rows-only, which closes the PII leak (any
-- authenticated user could read every waitlisted email + auth user_id via
-- `waitlist_select_authenticated` USING (true)) but also breaks the live app's
-- "X people waiting" COUNT query. The pro-tier client switches that count to the
-- waitlist_feature_count() RPC (migration 20260611120400, already applied), so this
-- policy change must land together with that client binary.
DROP POLICY IF EXISTS waitlist_select_authenticated ON public.waitlist;
DROP POLICY IF EXISTS waitlist_select_own ON public.waitlist;

CREATE POLICY waitlist_select_own
    ON public.waitlist
    FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);
