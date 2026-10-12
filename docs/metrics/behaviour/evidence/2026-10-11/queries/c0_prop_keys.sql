SELECT arrayJoin(JSONExtractKeys(properties)) AS k, count() AS ev, uniq(event) AS n_events
FROM events
WHERE timestamp > now() - INTERVAL 7 DAY AND toString(properties.$lib) = 'posthog-react-native'
GROUP BY k ORDER BY ev DESC LIMIT 300
