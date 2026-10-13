SELECT norm, count() AS ev, uniq(raw) AS distinct_raw_values, uniq(person_id) AS p,
  countIf(is_int) AS ev_int, min(timestamp) AS first_ts, max(timestamp) AS last_ts
FROM (
  SELECT person_id, timestamp,
    toString(properties.$screen_name) AS raw,
    person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
    replaceRegexpAll(
      replaceRegexpAll(
        replaceRegexpAll(
          replaceRegexpAll(toString(properties.$screen_name),
            '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}', ':uuid'),
          '[^/?&=]*@[^/?&=]*', ':email'),
        '[0-9]{5,}', ':num'),
      '(^|/)[A-Za-z0-9_.-]*[0-9][A-Za-z0-9_.-]*[A-Za-z][A-Za-z0-9_.-]*|(^|/)[A-Za-z0-9_.-]*[A-Za-z][A-Za-z0-9_.-]*[0-9][A-Za-z0-9_.-]*', '\\1\\2:code') AS norm
  FROM events
  WHERE event = '$screen' AND timestamp > now() - INTERVAL 90 DAY
)
WHERE norm != raw
GROUP BY norm ORDER BY ev DESC LIMIT 200
