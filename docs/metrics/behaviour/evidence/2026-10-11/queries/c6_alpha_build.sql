SELECT toString(properties.$app_version) AS ver, toString(properties.$app_build) AS build,
  uniq(person_id) AS p,
  uniqIf(person_id, toString(properties.$is_identified) = 'true') AS p_identified,
  groupUniqArray(toString(properties.$geoip_country_code)) AS countries
FROM events WHERE timestamp > now() - INTERVAL 30 DAY AND toString(properties.$lib) = 'posthog-react-native'
  AND toIntOrZero(toString(properties.$app_build)) < 100
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY ver, build ORDER BY ver, build LIMIT 30
