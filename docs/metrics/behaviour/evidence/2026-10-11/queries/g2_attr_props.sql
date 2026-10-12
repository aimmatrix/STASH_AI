SELECT toString(properties.source) AS source, toString(properties.medium) AS medium,
  JSONHas(properties, 'campaign') AND toString(properties.campaign) != '' AS has_campaign,
  toString(properties.method) AS method, toString(properties.confidence) AS confidence,
  toString(properties.replaced_method) AS replaced_method, toString(properties.anonymous) AS anonymous,
  multiIf(JSONType(properties, 'capture_lag_days') IN ('Int64','UInt64','Double'), multiIf(toFloat(properties.capture_lag_days) < 1, '<1d', toFloat(properties.capture_lag_days) < 7, '1-7d', '7d+'), 'null') AS lag_band,
  toString(properties.$app_version) AS ver,
  count() AS ev, uniq(person_id) AS p
FROM events
WHERE event = 'attribution_recorded' AND timestamp > now() - INTERVAL 30 DAY
GROUP BY source, medium, has_campaign, method, confidence, replaced_method, anonymous, lag_band, ver ORDER BY ev DESC LIMIT 50
