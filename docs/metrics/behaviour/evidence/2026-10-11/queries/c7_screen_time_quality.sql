SELECT toString(properties.ended_by) AS ended_by,
  count() AS ev, uniq(person_id) AS p,
  quantile(0.5)(toFloat(properties.duration_ms)) AS p50_ms,
  quantile(0.9)(toFloat(properties.duration_ms)) AS p90_ms,
  max(toFloat(properties.duration_ms)) AS max_ms,
  countIf(toFloat(properties.duration_ms) > 3600000) AS over_1h,
  countIf(toFloat(properties.duration_ms) <= 0) AS non_positive,
  countIf(toString(properties.screen) LIKE '%:id%') AS normalised_id_screens,
  countIf(properties.screen_feature IS NULL OR toString(properties.screen_feature) = '') AS no_feature
FROM events
WHERE event = 'screen_time' AND timestamp > now() - INTERVAL 30 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY ended_by LIMIT 10
