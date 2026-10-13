SELECT extract(elements_chain, 'ph-label="?(paywall[.][a-z_.]+)') AS label,
  person_id IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true') AS is_int,
  count() AS taps, uniq(person_id) AS p, max(timestamp) AS last_ts
FROM events
WHERE event = '$autocapture' AND timestamp > now() - INTERVAL 90 DAY AND elements_chain LIKE '%paywall.%'
GROUP BY label, is_int ORDER BY taps DESC LIMIT 30
