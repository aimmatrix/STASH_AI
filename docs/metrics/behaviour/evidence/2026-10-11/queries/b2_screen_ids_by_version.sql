SELECT toString(properties.$app_version) AS ver, toString(properties.$app_build) AS build,
  countIf(match(toString(properties.$screen_name), '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}')) AS raw_uuid_ev,
  countIf(match(toString(properties.$screen_name), ':id|:code')) AS normalised_ev,
  count() AS screen_ev, max(timestamp) AS last_ts
FROM events
WHERE event = '$screen' AND timestamp > now() - INTERVAL 30 DAY
GROUP BY ver, build ORDER BY screen_ev DESC LIMIT 100
