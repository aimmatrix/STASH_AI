SELECT event,
  countIf(NOT is_int) AS ev_ext, uniqIf(person_id, NOT is_int) AS p_ext,
  countIf(is_int) AS ev_int, uniqIf(person_id, is_int) AS p_int,
  min(timestamp) AS first_any, max(timestamp) AS last_any
FROM (
  SELECT event, person_id, timestamp,
    person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int
  FROM events WHERE timestamp > now() - INTERVAL 90 DAY
)
GROUP BY event ORDER BY ev_ext DESC LIMIT 1000
