-- Add the deterministic Money Form habit score to the learned money profile.
-- Existing rows intentionally remain NULL until the next nightly or on-demand
-- personality-engine refresh.

ALTER TABLE public.financial_personality
    ADD COLUMN IF NOT EXISTS money_form_score smallint,
    ADD COLUMN IF NOT EXISTS money_form_components jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.financial_personality
    DROP CONSTRAINT IF EXISTS financial_personality_money_form_score_check;

ALTER TABLE public.financial_personality
    ADD CONSTRAINT financial_personality_money_form_score_check
    CHECK (money_form_score IS NULL OR money_form_score BETWEEN 0 AND 100);

COMMENT ON COLUMN public.financial_personality.money_form_score IS
    'Deterministic 0-100 Money Form habit score; NULL while the engine is still learning.';

COMMENT ON COLUMN public.financial_personality.money_form_components IS
    'Transparent Money Form pillar scores: savings, stability, and control.';
