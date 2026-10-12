SELECT
  multiIf(event = '$autocapture', 'autocapture', event = '$screen', 'screen',
          event LIKE 'Application %' OR startsWith(event, '$app_'), 'lifecycle',
          startsWith(event, '$'), 'other_$', startsWith(event, 'lab_'), 'custom_web_lab', 'custom') AS cat,
  person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
  count() AS ev, uniq(person_id) AS p, uniq(event) AS names
FROM events
WHERE timestamp > now() - INTERVAL 90 DAY
GROUP BY cat, is_int
ORDER BY is_int, ev DESC
LIMIT 50
