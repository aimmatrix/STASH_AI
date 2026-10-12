SELECT toString(properties.$device_type) AS device_type, toString(properties.$os) AS os, toString(properties.market_device) AS market_device,
  count() AS ev, uniq(person_id) AS p
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY AND toString(properties.$lib) = 'posthog-react-native'
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY device_type, os, market_device ORDER BY ev DESC LIMIT 50
