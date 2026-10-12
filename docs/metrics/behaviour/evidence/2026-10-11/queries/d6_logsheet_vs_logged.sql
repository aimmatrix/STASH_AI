SELECT toString(properties.entry) AS entry, countIf(event='log_sheet_opened') AS opened, countIf(event='transaction_logged') AS logged,
  uniqIf(person_id, event='log_sheet_opened') AS p_opened, uniqIf(person_id, event='transaction_logged') AS p_logged
FROM events
WHERE event IN ('log_sheet_opened','transaction_logged') AND timestamp > now() - INTERVAL 30 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
GROUP BY entry ORDER BY opened DESC LIMIT 30
