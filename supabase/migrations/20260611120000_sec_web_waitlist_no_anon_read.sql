-- SECURITY: web_waitlist email list was world-readable.
-- Policy `web_waitlist_anon_select` granted SELECT TO anon USING (true), and the
-- anon key ships publicly, so anyone could read every marketing-signup email.
-- No app/marketing code READS this table (writes use the anon INSERT policy),
-- so dropping the anon SELECT closes the leak with no functional impact.
DROP POLICY IF EXISTS web_waitlist_anon_select ON public.web_waitlist;
