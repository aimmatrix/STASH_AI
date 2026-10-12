SELECT ver, countIf(event='$screen') AS screens, countIf(event='screen_time') AS screen_times, uniqIf(person_id, event='$screen') AS p_screen, uniqIf(person_id, event='screen_time') AS p_screen_time
FROM (SELECT event, person_id, toString(properties.$app_version) AS ver FROM events
  WHERE event IN ('$screen','screen_time') AND timestamp > now() - INTERVAL 30 DAY AND toString(properties.$lib)='posthog-react-native'
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true'))
GROUP BY ver ORDER BY screens DESC LIMIT 20
