SELECT event, toString(properties.$app_version) AS ver, count() AS ev, max(timestamp) AS last_ts
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY
  AND match(toString(properties.previous_screen), '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}')
GROUP BY event, ver ORDER BY ev DESC LIMIT 50
