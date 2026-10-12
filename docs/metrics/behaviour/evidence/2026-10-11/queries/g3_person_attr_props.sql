SELECT
  countIf(JSONHas(properties, 'acquisition_source')) AS has_acq_source,
  countIf(JSONHas(properties, 'install_source')) AS has_install_source,
  countIf(JSONHas(properties, 'attribution_source')) AS has_attr_source,
  countIf(JSONHas(properties, 'is_internal')) AS has_is_internal_any,
  countIf(toString(properties.is_internal) = 'true') AS internal_true,
  countIf(JSONHas(properties, 'market')) AS has_market,
  count() AS persons_total
FROM persons
