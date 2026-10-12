SELECT
  count() AS autocap_total,
  countIf(elements_chain != '') AS with_chain,
  countIf(match(elements_chain, '[£$€₦]\\s?[0-9]')) AS chain_currency_amount,
  countIf(match(elements_chain, '[0-9]+\\.[0-9]{2}')) AS chain_decimal_amount,
  countIf(match(elements_chain, '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}')) AS chain_email,
  countIf(match(elements_chain, '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}')) AS chain_uuid,
  countIf(match(elements_chain, 'ph-label')) AS chain_ph_label,
  countIf(match(elements_chain, 'text=')) AS chain_has_text_attr,
  uniq(person_id) AS p
FROM events
WHERE event = '$autocapture' AND timestamp > now() - INTERVAL 30 DAY
  AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
