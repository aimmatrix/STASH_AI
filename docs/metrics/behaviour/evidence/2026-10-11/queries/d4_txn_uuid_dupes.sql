SELECT count() AS ev, uniq(uuid) AS distinct_uuids, uniq(person_id, timestamp, toString(properties)) AS distinct_person_ts_props
FROM events WHERE event = 'transaction_logged' AND timestamp > now() - INTERVAL 90 DAY
