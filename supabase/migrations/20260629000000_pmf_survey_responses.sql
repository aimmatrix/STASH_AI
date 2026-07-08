-- PMF (Sean Ellis) survey responses.
-- Write-only from the client (authenticated INSERT, self rows). No client SELECT/UPDATE/DELETE;
-- analysis happens via the service role / PostHog. user_id anonymises (SET NULL) on account deletion.
-- Clone of the exit_surveys pattern (20260602000000_exit_surveys.sql).

CREATE TABLE IF NOT EXISTS public.pmf_survey_responses (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  answer      text NOT NULL CHECK (answer IN ('very', 'somewhat', 'not')),
  reason      jsonb,
  metadata    jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pmf_survey_responses_created_at
  ON public.pmf_survey_responses (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pmf_survey_responses_user_id
  ON public.pmf_survey_responses (user_id);

ALTER TABLE public.pmf_survey_responses ENABLE ROW LEVEL SECURITY;

-- Authenticated users may insert only their own rows.
DROP POLICY IF EXISTS pmf_survey_responses_insert_self ON public.pmf_survey_responses;
CREATE POLICY pmf_survey_responses_insert_self
  ON public.pmf_survey_responses
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

GRANT INSERT ON public.pmf_survey_responses TO authenticated;
