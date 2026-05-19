
CREATE TABLE IF NOT EXISTS public.waitlist (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  email text NOT NULL UNIQUE,
  source text DEFAULT 'landing_page',
  created_at timestamptz DEFAULT now() NOT NULL
);

ALTER TABLE public.waitlist ENABLE ROW LEVEL SECURITY;

-- Only the service role can read/write (API route uses service role key)
CREATE POLICY "Service role only" ON public.waitlist
  USING (false)
  WITH CHECK (false);
