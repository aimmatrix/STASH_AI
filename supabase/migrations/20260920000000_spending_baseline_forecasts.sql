-- Optional next-month forecast metadata. Historical baseline columns retain
-- their existing meanings for personality summaries and drift comparisons.
ALTER TABLE public.spending_baselines
    ADD COLUMN IF NOT EXISTS forecast jsonb;

COMMENT ON COLUMN public.spending_baselines.forecast IS
    'Forecast target YYYY-MM, expected/lower/upper amounts, selected level/trend/seasonal model, confidence, sample months and rolling-origin backtest MAE. Null until recomputed.';

-- get_financial_personality already serializes each complete row with
-- to_jsonb(sb.*), so the existing Pro-gated RPC carries forecast automatically.
-- Existing row-level policies continue to prohibit client writes.
