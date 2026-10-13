SELECT country, count() AS persons, countIf(identified) AS identified
FROM (
  SELECT person_id, any(toString(properties.$geoip_country_code)) AS country,
    countIf(toString(properties.$is_identified) = 'true') > 0 AS identified
  FROM events
  WHERE timestamp > now() - INTERVAL 30 DAY AND toString(properties.$lib) = 'posthog-react-native'
    AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
  GROUP BY person_id
) GROUP BY country ORDER BY persons DESC LIMIT 20
