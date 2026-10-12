SELECT is_int, count() AS events, countIf(dt <= 3) AS dup_within_3s, uniqIf(person_id, dt <= 3) AS persons_with_dups
FROM (
  SELECT person_id, is_int,
    dateDiff('second', lagInFrame(timestamp) OVER (PARTITION BY person_id, props_key ORDER BY timestamp ROWS BETWEEN 1 PRECEDING AND CURRENT ROW), timestamp) AS dt0,
    if(row_number() OVER (PARTITION BY person_id, props_key ORDER BY timestamp) = 1, 999999, dt0) AS dt
  FROM (
    SELECT person_id, timestamp,
      person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
      concat(toString(properties.category), '|', toString(properties.amount_band), '|', toString(properties.currency), '|', ifNull(toString(properties.surface),''), '|', ifNull(toString(properties.entry),''), '|', ifNull(toString(properties.named),'')) AS props_key
    FROM events
    WHERE event = 'transaction_logged' AND timestamp > now() - INTERVAL 90 DAY
  )
)
GROUP BY is_int LIMIT 10
