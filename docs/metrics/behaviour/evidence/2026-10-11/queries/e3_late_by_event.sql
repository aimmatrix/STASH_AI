SELECT event, count() AS late_ev, uniq(person_id) AS p, toString(properties.$app_version) AS ver
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY AND dateDiff('second', timestamp, created_at) > 3600
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY event, ver ORDER BY late_ev DESC LIMIT 25
