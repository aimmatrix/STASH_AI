SELECT
  toString(properties.$lib) AS lib,
  person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
  count() AS ev, uniq(person_id) AS p, uniq(event) AS n_event_names
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY
GROUP BY lib, is_int
ORDER BY ev DESC
LIMIT 100
