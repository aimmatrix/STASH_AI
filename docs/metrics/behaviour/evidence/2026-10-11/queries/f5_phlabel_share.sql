SELECT
  countIf(elements_chain LIKE '%ph-label%') AS labelled, count() AS total, uniq(extract(elements_chain, 'ph-label="?([A-Za-z0-9_.-]+)')) AS distinct_labels
FROM events
WHERE event = '$autocapture' AND timestamp > now() - INTERVAL 30 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
