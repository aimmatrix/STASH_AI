-- The headline Money Form score is exposed through personality-engine's
-- authenticated score_preview mode. Detailed personality fields and spending
-- baselines remain available only through the Pro-gated
-- get_financial_personality() SECURITY DEFINER RPC.
--
-- Remove the original direct-read policies so a free client cannot bypass the
-- UI gate by selecting the underlying component scores or baseline rows.

DROP POLICY IF EXISTS "financial_personality_select_own"
    ON public.financial_personality;
DROP POLICY IF EXISTS "spending_baselines_select_own"
    ON public.spending_baselines;

REVOKE SELECT ON TABLE public.financial_personality FROM authenticated;
REVOKE SELECT ON TABLE public.spending_baselines FROM authenticated;

COMMENT ON TABLE public.financial_personality IS
    'Server-written financial personality. Headline score is available through the authenticated score preview; detailed reads are Pro-gated through get_financial_personality().';

COMMENT ON TABLE public.spending_baselines IS
    'Server-written spending baselines. Client reads are Pro-gated through get_financial_personality().';
