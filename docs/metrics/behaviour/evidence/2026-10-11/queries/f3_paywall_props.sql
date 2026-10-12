SELECT toString(properties.$app_version) AS ver,
  count() AS ev, uniq(person_id) AS p,
  countIf(JSONHas(properties, 'trigger') AND toString(properties.trigger) != '') AS with_trigger,
  countIf(JSONHas(properties, 'arm') OR JSONHas(properties, 'offering')) AS with_arm_or_offering,
  countIf(JSONHas(properties, 'has_intro_price')) AS with_intro_flag
FROM events
WHERE event = 'paywall_viewed' AND timestamp > now() - INTERVAL 90 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY ver ORDER BY ev DESC LIMIT 30
