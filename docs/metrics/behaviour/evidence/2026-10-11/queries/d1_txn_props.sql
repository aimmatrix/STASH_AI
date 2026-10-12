SELECT
  person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
  ifNull(toString(properties.surface), '(none)') AS surface, ifNull(toString(properties.entry), '(none)') AS entry,
  ifNull(toString(properties.named), '(none)') AS named, ifNull(toString(properties.backdated), '(none)') AS backdated,
  JSONHas(properties, 'currency') AND toString(properties.currency) != '' AS has_currency,
  count() AS ev, uniq(person_id) AS p
FROM events
WHERE event = 'transaction_logged' AND timestamp > now() - INTERVAL 30 DAY
GROUP BY is_int, surface, entry, named, backdated, has_currency
ORDER BY is_int, ev DESC LIMIT 100
