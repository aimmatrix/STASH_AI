SELECT w, has_surface, count() AS ev, uniq(person_id) AS p, uniqIf(person_id, ident) AS p_identified
FROM (
  SELECT person_id, JSONHas(properties, 'surface') AS has_surface, toString(properties.$is_identified) = 'true' AS ident,
    arrayJoin(if(timestamp > now() - INTERVAL 30 DAY, ['30d','90d'], ['90d'])) AS w
  FROM events
  WHERE event = 'transaction_logged' AND timestamp > now() - INTERVAL 90 DAY
    AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
)
GROUP BY w, has_surface ORDER BY w, has_surface LIMIT 10
