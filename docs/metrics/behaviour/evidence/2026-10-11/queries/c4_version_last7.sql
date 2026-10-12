SELECT toString(properties.$app_version) AS ver, toString(properties.$app_build) AS build,
  count() AS ev, uniq(person_id) AS p
FROM events
WHERE timestamp > now() - INTERVAL 7 DAY AND toString(properties.$lib) = 'posthog-react-native'
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY ver, build ORDER BY p DESC LIMIT 100
