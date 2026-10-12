SELECT
  countIf(match(toString(properties.previous_screen), '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}')) AS prev_uuid,
  countIf(match(toString(properties.previous_screen), '@')) AS prev_at,
  countIf(match(toString(properties.screen), '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}')) AS screen_prop_uuid,
  countIf(match(toString(properties.$screen_name), '@')) AS screen_at,
  countIf(match(toString(properties.$screen_name), '\\?')) AS screen_query,
  countIf(event='$autocapture' AND match(toString(properties.$el_text), '@')) AS autocap_text_at,
  countIf(event='$autocapture' AND match(toString(properties.$el_text), '[£$€₦][ ]?[0-9]')) AS autocap_text_money,
  countIf(event='$autocapture') AS autocap_total,
  countIf(event='$autocapture' AND toString(properties.$el_text) != '') AS autocap_with_text
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY
