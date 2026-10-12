SELECT multiIf(gap_s <= 3, '<=3s', gap_s <= 60, '3-60s', gap_s <= 3600, '1-60min', gap_s <= 86400, '1-24h', '>1d') AS gap_band, count() AS persons,
  groupUniqArray(methods) AS method_sets
FROM (
  SELECT person_id, dateDiff('second', min(timestamp), max(timestamp)) AS gap_s, arrayStringConcat(arraySort(groupArray(concat(toString(properties.method), ':', toString(properties.$is_identified)))), ',') AS methods
  FROM events WHERE event = 'sign_up' AND timestamp > now() - INTERVAL 90 DAY
    AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
  GROUP BY person_id HAVING count() > 1
) GROUP BY gap_band ORDER BY persons DESC LIMIT 10
