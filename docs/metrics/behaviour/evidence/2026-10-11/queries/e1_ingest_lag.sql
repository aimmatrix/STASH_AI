SELECT
  multiIf(toString(properties.$lib) = 'web', 'web', properties.$lib IS NULL, 'server(no $lib)', event = '$autocapture', 'rn_autocapture', event = '$screen', 'rn_screen', event LIKE 'Application %', 'rn_lifecycle', startsWith(event, '$'), 'rn_other_$', 'rn_custom') AS kind,
  count() AS ev,
  quantile(0.5)(dateDiff('second', timestamp, created_at)) AS p50_s,
  quantile(0.9)(dateDiff('second', timestamp, created_at)) AS p90_s,
  quantile(0.99)(dateDiff('second', timestamp, created_at)) AS p99_s,
  max(dateDiff('second', timestamp, created_at)) AS max_s,
  countIf(dateDiff('second', timestamp, created_at) > 60) AS over_1m,
  countIf(dateDiff('second', timestamp, created_at) > 3600) AS over_1h,
  countIf(dateDiff('second', timestamp, created_at) > 86400) AS over_1d,
  countIf(dateDiff('second', timestamp, created_at) < -60) AS negative_over_1m
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY kind ORDER BY ev DESC LIMIT 20
