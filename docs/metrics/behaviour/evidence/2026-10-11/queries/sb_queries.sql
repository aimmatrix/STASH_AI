-- All run via Supabase MCP execute_sql, project inilmwnucqhxdnznlidt, SELECT-only, 2026-10-11.
-- Account class used everywhere:
--   internal  = profiles.is_internal = true
--   anonymous = auth.users.is_anonymous = true (and not internal)
--   real      = everything else

-- D-SB1: transactions recorded in last 30d / 90d by source x type, account class
WITH acct AS (
  SELECT u.id,
    CASE WHEN coalesce(p.is_internal,false) THEN 'internal'
         WHEN coalesce(u.is_anonymous,false) THEN 'anonymous'
         ELSE 'real' END AS cls
  FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id
)
SELECT w.win, a.cls, coalesce(t.source,'(null)') AS source, coalesce(t.type,'(null)') AS type,
  coalesce(t.is_sample,false) AS is_sample,
  count(*) AS rows, count(DISTINCT t.user_id) AS accounts
FROM public.transactions t
JOIN acct a ON a.id = t.user_id
CROSS JOIN (VALUES ('30d', interval '30 days'), ('90d', interval '90 days')) AS w(win, iv)
WHERE t.recorded_at > now() - w.iv
GROUP BY w.win, a.cls, t.source, t.type, coalesce(t.is_sample,false)
ORDER BY w.win, a.cls, rows DESC;

-- D-SB2: distinct real accounts with expenses; recorded_at nulls; backdating; class totals; minute dupes
-- (same acct CTE)
SELECT 'real_expense_accounts_30d_any_source', count(DISTINCT t.user_id) ... WHERE a.cls='real' AND t.type='expense' AND t.recorded_at > now() - interval '30 days'
UNION ALL 'real_manual_expense_accounts_30d' (coalesce(source,'manual')='manual')
UNION ALL 'real_any_txn_accounts_30d'
UNION ALL 'rows_recorded_at_null_created_30d'  (recorded_at IS NULL AND created_at > now()-30d)
UNION ALL 'real_rows_30d_created_more_than_1d_before_recorded' (created_at < recorded_at - 1 day)
UNION ALL 'real_rows_30d_total'
UNION ALL 'accounts_'||cls  (count per class, all time)
UNION ALL 'anonymous_accounts_created_30d'
UNION ALL 'real_manual_expense_rows_30d_by_distinct_user_minute_dupes' (groups of user,category,amount,minute with >1 row)

-- D-SB3: real manual expense rows 30d: timing vs signup, near-dups within 3s, concentration
WITH acct AS (... plus u.created_at AS u_created ...),
r AS (
  SELECT t.user_id, t.recorded_at, t.category, t.amount, a.u_created,
    lag(t.recorded_at) OVER (PARTITION BY t.user_id, t.category, t.amount ORDER BY t.recorded_at) AS prev_same
  FROM public.transactions t JOIN acct a ON a.id=t.user_id
  WHERE a.cls='real' AND t.type='expense' AND coalesce(t.source,'manual')='manual' AND t.recorded_at > now() - interval '30 days'
), per AS (SELECT user_id, count(*) c FROM r GROUP BY user_id)
SELECT (SELECT count(*) FROM r) AS manual_expense_rows,
  (SELECT count(*) FROM r WHERE recorded_at < u_created + interval '1 hour') AS rows_within_1h_of_signup,
  (SELECT count(DISTINCT user_id) FROM r WHERE recorded_at < u_created + interval '1 hour'),
  (SELECT count(DISTINCT user_id) FROM r WHERE recorded_at >= u_created + interval '1 hour'),
  (SELECT count(*) FROM r WHERE prev_same IS NOT NULL AND recorded_at - prev_same <= interval '3 seconds') AS near_dup_rows_3s,
  (SELECT max(c) FROM per), (SELECT count(*) FROM per WHERE c = 1),
  (SELECT percentile_disc(0.5) WITHIN GROUP (ORDER BY c) FROM per);

-- D-SB4: real manual expense rows 30d split by bucket
SELECT CASE WHEN t.pot_id IS NOT NULL THEN 'pot_linked'
       WHEN t.category ILIKE '%saving%' OR t.category ILIKE '%goal%' THEN 'savings_or_goal_category'
       WHEN t.category ILIKE '%debt%' OR t.category ILIKE '%loan%' THEN 'debt_category'
       WHEN t.external_id IS NOT NULL THEN 'has_external_id'
       ELSE 'plain_expense' END AS bucket, count(*), count(DISTINCT t.user_id)
FROM public.transactions t JOIN acct a ON a.id=t.user_id
WHERE a.cls='real' AND t.type='expense' AND coalesce(t.source,'manual')='manual' AND t.recorded_at > now() - interval '30 days'
GROUP BY 1;

-- D-SB5: "logged spend" = manual expense excluding pot-linked and savings/goal/debt/loan categories, 30d/90d by class
SELECT w.win, a.cls, count(*) AS rows, count(DISTINCT t.user_id) AS accounts
FROM public.transactions t JOIN acct a ON a.id=t.user_id
CROSS JOIN (VALUES ('30d', interval '30 days'), ('90d', interval '90 days')) AS w(win, iv)
WHERE t.type='expense' AND coalesce(t.source,'manual')='manual' AND t.recorded_at > now() - w.iv
  AND t.pot_id IS NULL AND NOT (t.category ILIKE '%saving%' OR t.category ILIKE '%goal%' OR t.category ILIKE '%debt%' OR t.category ILIKE '%loan%')
GROUP BY w.win, a.cls;

-- F-SB1: revenuecat_webhook_events last 90d
SELECT e.event_type, coalesce(e.environment,'(null)'), coalesce(a.cls, CASE WHEN e.user_id IS NULL THEN 'no_user_id' ELSE 'user_not_in_auth' END),
  coalesce(e.app_user_id_kind,'(null)'), count(*), count(DISTINCT e.user_id), count(*) FILTER (WHERE e.processed_at IS NOT NULL),
  max(e.attempts), min(coalesce(e.event_at, e.received_at))::date, max(coalesce(e.event_at, e.received_at))::date
FROM public.revenuecat_webhook_events e LEFT JOIN acct a ON a.id = e.user_id
WHERE coalesce(e.event_at, e.received_at) > now() - interval '90 days'
GROUP BY 1,2,3,4;
SELECT count(*), min(received_at), max(received_at) FROM public.revenuecat_webhook_events;

-- F-SB2: other billing evidence (creator_subscription_events 90d by event_type; store_subscription_evidence all;
--        recurring_payments where source='stash_pro' all-time and created in last 90d), counts + first/last day only.

-- H-SB1: accounts created in last 30d / 90d by class
SELECT w.win, a.cls, count(*) FROM acct a CROSS JOIN (VALUES ('30d', interval '30 days'), ('90d', interval '90 days')) AS w(win, iv)
WHERE a.created_at > now() - w.iv GROUP BY 1,2;

-- H-SB2: real accounts created in 30d by provider
SELECT coalesce(u.raw_app_meta_data->>'provider','(none)'), count(*),
  count(*) FILTER (WHERE u.email_confirmed_at IS NOT NULL OR u.raw_app_meta_data->>'provider' <> 'email')
FROM auth.users u LEFT JOIN public.profiles p ON p.id=u.id
WHERE u.created_at > now() - interval '30 days' AND NOT coalesce(p.is_internal,false) AND NOT coalesce(u.is_anonymous,false)
GROUP BY 1;

-- G-SB1: push_tickets 30d by source_fn (+ all-time span); push_tokens distinct non-internal users by platform.
-- Also: list_edge_functions (read-only) for revenuecat-webhook / sync-entitlement deploy times; pg_class table discovery.
