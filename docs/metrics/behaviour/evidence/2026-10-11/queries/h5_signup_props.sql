SELECT toString(properties.method) AS method, toString(properties.new_account) AS new_account, toString(properties.$is_identified) AS ident,
  count() AS ev, uniq(person_id) AS p, uniq(distinct_id) AS distinct_ids
FROM events WHERE event = 'sign_up' AND timestamp > now() - INTERVAL 90 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY method, new_account, ident ORDER BY ev DESC LIMIT 30
