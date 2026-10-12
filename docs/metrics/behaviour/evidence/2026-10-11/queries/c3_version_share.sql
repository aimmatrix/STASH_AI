SELECT toString(properties.$app_version) AS ver, toString(properties.$app_build) AS build,
  count() AS ev, uniq(person_id) AS p,
  countIf(event = 'screen_time') AS screen_time_ev,
  countIf(event = 'deep_link_opened') AS deep_link_ev,
  countIf(event = 'attribution_recorded') AS attribution_ev,
  countIf(event = 'transaction_logged') AS txn_logged_ev,
  countIf(event = 'notification_opened') AS notif_opened_ev,
  countIf(event = 'first_home_visit') AS first_home_visit_ev,
  min(timestamp) AS first_ts, max(timestamp) AS last_ts
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY AND toString(properties.$lib) = 'posthog-react-native'
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY ver, build ORDER BY ev DESC LIMIT 100
