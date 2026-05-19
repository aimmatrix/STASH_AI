
-- Drop the overly restrictive policy
DROP POLICY IF EXISTS "Service role only" ON public.waitlist;

-- Allow anyone to insert their email (public signup form)
CREATE POLICY "Allow public insert" ON public.waitlist
  FOR INSERT TO anon
  WITH CHECK (true);

-- Block reads for anon (only service role / dashboard can see the list)
CREATE POLICY "Block public reads" ON public.waitlist
  FOR SELECT TO anon
  USING (false);
