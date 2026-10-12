SELECT
  count() AS ev,
  countIf(properties.$sent_at IS NOT NULL) AS with_sent_at,
  quantile(0.5)(dateDiff('second', timestamp, properties.$sent_at)) AS p50_queue_s,
  quantile(0.9)(dateDiff('second', timestamp, properties.$sent_at)) AS p90_queue_s,
  quantile(0.99)(dateDiff('second', timestamp, properties.$sent_at)) AS p99_queue_s,
  countIf(dateDiff('second', timestamp, properties.$sent_at) > 3600) AS queued_over_1h,
  countIf(dateDiff('second', timestamp, created_at) > 86400) AS ingested_over_1d_late,
  countIf(dateDiff('second', timestamp, created_at) > 86400 AND timestamp > now() - INTERVAL 7 DAY) AS late_1d_in_last7d
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY AND toString(properties.$lib) = 'posthog-react-native'
  AND NOT startsWith(event, '$') AND event NOT LIKE 'Application %'
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
