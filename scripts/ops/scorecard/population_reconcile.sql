-- Scorecard 0: who is in the denominator. READ-ONLY. Needs migrations
-- 20261011090000 and 20261011090100 applied (analytics.account_labels).
-- Run with Supabase MCP execute_sql; save the rows as population_reconcile.json.
--
-- Reconciles the data pack's 263 "real candidates" with the audit's 268:
--   population 'registered'            confirmed + uncertain  -> 263 on 10 Oct
--   population 'registered_no_profile' uncertain (5)          -> auth users without a profiles row
--   real_accounts = registered + registered_no_profile        -> 268
--   'anonymous' (26) and 'internal' (18) are not accounts; anonymous sessions still belong in
--   pre-sign-up funnel denominators (see anonymous_sessions.sql).
-- Nobody is excluded for geography: market is a label (analytics.account_labels.market_detail).
select population,
       account_confidence,
       count(*)::int                                          as n,
       count(*) filter (where market_detail = 'uk')::int      as uk,
       count(*) filter (where market_detail = 'ng')::int      as ng,
       count(*) filter (where market_detail = 'other')::int   as other_market,
       count(*) filter (where market_detail = 'unknown')::int as unknown_market,
       string_agg(distinct array_to_string(uncertain_reasons, '+'), ', ')
           filter (where cardinality(uncertain_reasons) > 0)  as uncertain_reasons
from analytics.account_labels
group by rollup (population, account_confidence)
order by population nulls last, account_confidence nulls last;
