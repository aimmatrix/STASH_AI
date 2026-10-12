SELECT uniq(person_id) AS active_base_all,
  uniqIf(person_id, toString(properties.$lib) = 'posthog-react-native') AS active_base_app_only,
  uniqIf(person_id, toString(properties.$lib) = 'web') AS active_base_web,
  uniqIf(person_id, toString(properties.$lib) = 'posthog-react-native' AND toString(properties.$geoip_country_code) = 'US' AND toString(properties.$is_identified) != 'true') AS app_us_anon_event_persons
FROM events
WHERE timestamp >= now() - INTERVAL 30 DAY
  AND (not startsWith(event, '$') or event = '$screen')
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
