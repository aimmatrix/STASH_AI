SELECT is_int, surface, ver, count() AS events, countIf(dt <= 3) AS dup_within_3s, countIf(dt_any <= 3) AS within_3s_of_any_txn_event, uniq(person_id) AS p
FROM (
  SELECT person_id, is_int, surface, ver,
    if(row_number() OVER (PARTITION BY person_id, props_key ORDER BY timestamp) = 1, 999999,
       dateDiff('second', lagInFrame(timestamp) OVER (PARTITION BY person_id, props_key ORDER BY timestamp ROWS BETWEEN 1 PRECEDING AND CURRENT ROW), timestamp)) AS dt,
    if(row_number() OVER (PARTITION BY person_id ORDER BY timestamp) = 1, 999999,
       dateDiff('second', lagInFrame(timestamp) OVER (PARTITION BY person_id ORDER BY timestamp ROWS BETWEEN 1 PRECEDING AND CURRENT ROW), timestamp)) AS dt_any
  FROM (
    SELECT person_id, timestamp,
      person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
      ifNull(toString(properties.surface), '(none)') AS surface,
      toString(properties.$app_version) AS ver,
      concat(toString(properties.category), '|', toString(properties.amount_band), '|', toString(properties.currency), '|', ifNull(toString(properties.surface),''), '|', ifNull(toString(properties.entry),''), '|', ifNull(toString(properties.named),'')) AS props_key
    FROM events
    WHERE event = 'transaction_logged' AND timestamp > now() - INTERVAL 90 DAY
  )
)
GROUP BY is_int, surface, ver ORDER BY is_int, events DESC LIMIT 100
