SELECT event, toDate(timestamp) AS day, toString(properties.source) AS source, toString(properties.environment) AS environment,
  JSONHas(properties, 'rc_event_id') AS has_rc_event_id, JSONHas(properties, 'plan') AS has_plan, JSONHas(properties, 'price') AS has_price,
  toString(properties.store) AS store, toString(properties.$is_identified) AS is_ident,
  person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
  dateDiff('second', timestamp, created_at) AS ingest_lag_s
FROM events
WHERE event IN ('subscription_renewed','subscription_expired','subscription_billing_issue','subscription_cancelled','subscription_started','trial_started')
  AND properties.$lib IS NULL AND timestamp > toDateTime('2026-07-01 00:00:00')
ORDER BY timestamp LIMIT 50
