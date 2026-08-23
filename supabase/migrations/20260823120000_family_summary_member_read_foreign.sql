-- 20260823120000_family_summary_member_read_foreign.sql
--
-- Two product gaps in get_family_spending_summary, no new tables:
--
--  1. MEMBER READ. The monitored member could not call the summary RPC for
--     their own link ('not_authorized'), so the kid's side of the monitor
--     screen could never show "how much of my limit is used" — the first
--     signal they got was the 100% push. The member may now read the SAME
--     aggregate the parent sees (it is their own data). The parent-side Pro
--     re-check is untouched; a member read is NEVER Pro-gated — a lapsed
--     parent must not blind the kid to limits that still exist.
--
--  2. FOREIGN SPEND IS REPORTED, NOT DROPPED. Linked-account rows in another
--     currency were excluded from the totals (correct — €50 is not £50) but
--     silently, so a kid spending abroad looked like a kid not spending.
--     Excluded rows are now aggregated per currency into week.foreign /
--     month.foreign ({"EUR": 45.20}) so the client can say "Also €45.20 in
--     EUR" instead of under-reporting without a footnote. No conversion is
--     attempted; limits stay home-currency-only, as does the alert sweep.
--
-- Payload stays backward-compatible: currency_code/week/month keys are
-- unchanged, 'foreign' is additive and '{}' when nothing was excluded.
-- Old clients ignore it; new clients tolerate its absence (pre-migration
-- backends return 'not_authorized' to member calls, which the client treats
-- as "feature not available yet").
--
-- Live def pulled 2026-08-23 (md5 60cb117e24ab2dfa21e159a3d0063369) and
-- matched the repo copy in 20260816170000_family_monitoring.sql verbatim —
-- this body is that def with only the two changes above. CREATE OR REPLACE
-- preserves existing grants (authenticated EXECUTE; anon revoked).

-- ── 0. Realtime was never actually on ──────────────────────────────────────
-- hooks/useFamily.ts has subscribed to postgres_changes on family_chores
-- since 2026-08-06, but NEITHER family table was ever added to the
-- supabase_realtime publication (live-checked 2026-08-23: only goals/chat/
-- friends/split-bill/transactions tables are in it), so no event has ever
-- been delivered — every "live" family update has really been pull-to-refresh.
-- RLS still gates delivery per subscriber (participant-scoped SELECT
-- policies on both tables), so adding them exposes nothing new.
ALTER PUBLICATION supabase_realtime ADD TABLE public.family_chores;
ALTER PUBLICATION supabase_realtime ADD TABLE public.family_links;

CREATE OR REPLACE FUNCTION public.get_family_spending_summary(p_link_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $fn$
DECLARE
    v_caller      UUID := auth.uid();
    v_link        public.family_links%ROWTYPE;
    v_week_start  TIMESTAMPTZ := date_trunc('week', now());
    v_month_start TIMESTAMPTZ := date_trunc('month', now());
    v_currency    TEXT;
    v_result      JSONB;
BEGIN
    IF v_caller IS NULL THEN
        RETURN jsonb_build_object('error', 'not_authenticated');
    END IF;

    SELECT * INTO v_link FROM public.family_links WHERE id = p_link_id;
    IF NOT FOUND OR v_link.status <> 'active' THEN
        RETURN jsonb_build_object('error', 'link_not_found');
    END IF;
    -- Both sides of the link may read; anyone else may not. The member is
    -- reading their OWN transactions' aggregate — consent gates the parent's
    -- access, not the member's.
    IF v_caller NOT IN (v_link.parent_id, v_link.member_id) THEN
        RETURN jsonb_build_object('error', 'not_authorized');
    END IF;
    IF v_link.monitoring_consented_at IS NULL THEN
        RETURN jsonb_build_object('error', 'not_consented');
    END IF;
    -- Pro is re-checked on the PARENT's read path only: a churned parent must
    -- not keep summaries flowing forever off a one-time gate at request time,
    -- but the member always gets to see what is being measured about them.
    IF v_caller = v_link.parent_id
       AND NOT public._family_parent_is_pro(v_link.parent_id) THEN
        RETURN jsonb_build_object('error', 'pro_required',
                                  'message', 'Family monitoring needs Stash Pro.');
    END IF;

    SELECT COALESCE(currency_code, 'GBP') INTO v_currency
      FROM public.profiles WHERE id = v_link.member_id;
    v_currency := COALESCE(v_currency, 'GBP');

    WITH base AS (
        SELECT COALESCE(NULLIF(TRIM(t.category), ''), 'Other') AS category,
               -t.amount AS spent,
               t.created_at,
               -- lockstep with lib/transactionFilters.ts isForeignLinkedTxn:
               -- a linked-account row in another currency cannot be summed
               -- into a home-currency total (a €50 charge is NOT £50). Manual
               -- rows keep their default currency_code and are trusted as
               -- home-currency.
               (
                   t.bank_account_id IS NOT NULL
                   AND t.currency_code IS NOT NULL
                   AND upper(t.currency_code) <> upper(v_currency)
               ) AS is_foreign,
               upper(COALESCE(t.currency_code, v_currency)) AS row_currency
          FROM public.transactions t
         WHERE t.user_id = v_link.member_id
           AND t.created_at >= LEAST(v_week_start, v_month_start)
           AND t.amount < 0
           -- lockstep with lib/transactionFilters.ts isCountableSpend:
           AND COALESCE(t.category, '') NOT IN ('Manual Stash', 'Goal', 'Adjustment')
           AND NOT (
               t.bank_account_id IS NOT NULL
               AND (COALESCE(t.category, '') || ' ' || COALESCE(t.merchant, '') || ' ' || COALESCE(t.description, ''))
                   ~* '\ycredit[\s-]*card\s+(payment|repayment)\y|\ycard\s+repayment\y|\ypayment\s+to\s+(my\s+)?credit[\s-]*card\y'
           )
    ),
    spend AS (
        SELECT category, spent, created_at FROM base WHERE NOT is_foreign
    ),
    wk AS (
        SELECT category, SUM(spent) AS s FROM spend
         WHERE created_at >= v_week_start GROUP BY category
    ),
    mo AS (
        SELECT category, SUM(spent) AS s FROM spend
         WHERE created_at >= v_month_start GROUP BY category
    ),
    fwk AS (
        SELECT row_currency, SUM(spent) AS s FROM base
         WHERE is_foreign AND created_at >= v_week_start GROUP BY row_currency
    ),
    fmo AS (
        SELECT row_currency, SUM(spent) AS s FROM base
         WHERE is_foreign AND created_at >= v_month_start GROUP BY row_currency
    )
    SELECT jsonb_build_object(
        'currency_code', v_currency,
        'week', jsonb_build_object(
            'start',      to_char(v_week_start, 'YYYY-MM-DD'),
            'total',      COALESCE((SELECT ROUND(SUM(s), 2) FROM wk), 0),
            'categories', COALESCE((SELECT jsonb_object_agg(category, ROUND(s, 2)) FROM wk), '{}'::jsonb),
            'foreign',    COALESCE((SELECT jsonb_object_agg(row_currency, ROUND(s, 2)) FROM fwk), '{}'::jsonb)
        ),
        'month', jsonb_build_object(
            'start',      to_char(v_month_start, 'YYYY-MM-DD'),
            'total',      COALESCE((SELECT ROUND(SUM(s), 2) FROM mo), 0),
            'categories', COALESCE((SELECT jsonb_object_agg(category, ROUND(s, 2)) FROM mo), '{}'::jsonb),
            'foreign',    COALESCE((SELECT jsonb_object_agg(row_currency, ROUND(s, 2)) FROM fmo), '{}'::jsonb)
        )
    ) INTO v_result;

    RETURN v_result;
END;
$fn$;
