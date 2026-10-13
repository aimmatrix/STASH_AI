SELECT toString(properties.$app_namespace) AS ns, toString(properties.$app_name) AS app_name,
  person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
  count() AS ev, uniq(person_id) AS p
FROM events WHERE timestamp > now() - INTERVAL 30 DAY AND toString(properties.$lib) = 'posthog-react-native'
GROUP BY ns, app_name, is_int ORDER BY ev DESC LIMIT 20
