SELECT toString(properties.$lib) AS lib, event, count() AS ev, uniq(person_id) AS p
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
  AND toString(properties.$lib) != 'posthog-react-native'
GROUP BY lib, event
ORDER BY ev DESC
LIMIT 300
