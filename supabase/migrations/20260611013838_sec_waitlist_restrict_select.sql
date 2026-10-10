-- recovered from production schema_migrations on 2026-10-10 UTC
-- project inilmwnucqhxdnznlidt; version 20260611013838; name sec_waitlist_restrict_select; statements array length 1, joined with newlines

DROP POLICY IF EXISTS waitlist_select_authenticated ON public.waitlist;

CREATE POLICY waitlist_select_own
    ON public.waitlist
    FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = user_id);
