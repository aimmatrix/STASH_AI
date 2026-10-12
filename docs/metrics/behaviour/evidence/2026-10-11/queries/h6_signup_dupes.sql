SELECT countIf(c > 1) AS persons_with_multiple_sign_up, sum(c) AS events, count() AS persons, max(c) AS max_per_person
FROM (SELECT person_id, count() AS c FROM events WHERE event = 'sign_up' AND timestamp > now() - INTERVAL 90 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') GROUP BY person_id)
