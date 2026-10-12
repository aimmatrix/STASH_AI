SELECT ver, count() AS persons_double, min(first_ts) AS earliest, max(first_ts) AS latest
FROM (
  SELECT person_id, any(toString(properties.$app_version)) AS ver, min(timestamp) AS first_ts
  FROM events WHERE event = 'sign_up' AND timestamp > now() - INTERVAL 90 DAY
    AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
    AND toString(properties.method) = 'email'
  GROUP BY person_id HAVING count() > 1 AND dateDiff('second', min(timestamp), max(timestamp)) <= 3
) GROUP BY ver ORDER BY persons_double DESC LIMIT 20
