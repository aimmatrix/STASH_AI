SELECT toString(properties.$process_person_profile) AS ppp, toString(properties.$is_identified) AS is_ident, toString(properties.$lib) AS lib, count() AS ev, uniq(person_id) AS p, uniq(event) AS names
FROM events WHERE timestamp > now() - INTERVAL 30 DAY
GROUP BY ppp, is_ident, lib ORDER BY ev DESC LIMIT 30
