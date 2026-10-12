SELECT event,
  person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
  toString(properties.kind) AS kind, toString(properties.action) AS action, toString(properties.cold_start) AS cold_start,
  toString(properties.destination) AS destination, toString(properties.touch_key) AS touch_key,
  count() AS ev, uniq(person_id) AS p
FROM events
WHERE event = 'notification_opened' AND timestamp > now() - INTERVAL 90 DAY
GROUP BY event, is_int, kind, action, cold_start, destination, touch_key ORDER BY ev DESC LIMIT 100
