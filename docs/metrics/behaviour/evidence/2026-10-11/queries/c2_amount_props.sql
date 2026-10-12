SELECT event,
  countIf(JSONHas(properties, 'required_per_day')) AS has_rpd,
  countIf(JSONHas(properties, 'reserved_per_day')) AS has_respd,
  countIf(JSONHas(properties, 'filled_amount')) AS has_filled,
  countIf(JSONHas(properties, 'capacity')) AS has_capacity,
  countIf(JSONHas(properties, 'merchant_hash')) AS has_mhash,
  countIf(JSONHas(properties, 'amount_bucket')) AS has_abucket,
  countIf(JSONType(properties, 'required_per_day') = 'Double' OR JSONType(properties, 'reserved_per_day') = 'Double' OR JSONType(properties, 'filled_amount') = 'Double' OR JSONType(properties, 'capacity') = 'Double') AS non_integer_numeric,
  countIf(JSONType(properties, 'required_per_day') IN ('Int64','UInt64','Double') OR JSONType(properties, 'reserved_per_day') IN ('Int64','UInt64','Double') OR JSONType(properties, 'filled_amount') IN ('Int64','UInt64','Double') OR JSONType(properties, 'capacity') IN ('Int64','UInt64','Double')) AS numeric_any
FROM events
WHERE timestamp > now() - INTERVAL 30 DAY
  AND (JSONHas(properties, 'required_per_day') OR JSONHas(properties, 'reserved_per_day') OR JSONHas(properties, 'filled_amount') OR JSONHas(properties, 'capacity') OR JSONHas(properties, 'merchant_hash') OR JSONHas(properties, 'amount_bucket'))
GROUP BY event ORDER BY event LIMIT 50
