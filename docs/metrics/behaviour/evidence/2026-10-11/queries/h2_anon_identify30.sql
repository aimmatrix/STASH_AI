SELECT lib_kind,
  count() AS persons,
  countIf(first_ident_ts IS NULL AND n_identify = 0) AS never_identified,
  countIf(first_ident_ts IS NOT NULL AND first_ident_ts <= first_ts) AS identified_from_first_event,
  countIf(first_ident_ts IS NOT NULL AND first_ident_ts > first_ts) AS identified_later,
  countIf(first_ident_ts IS NULL AND n_identify > 0) AS identify_event_but_no_flag,
  countIf(has_installed) AS with_install_event,
  countIf(has_installed AND first_ident_ts IS NULL AND n_identify = 0) AS installed_never_identified
FROM (
  SELECT person_id,
    if(countIf(toString(properties.$lib) = 'web') > 0, 'web', 'app') AS lib_kind,
    min(timestamp) AS first_ts,
    minIf(timestamp, toString(properties.$is_identified) = 'true') AS first_ident_ts_raw,
    if(countIf(toString(properties.$is_identified) = 'true') > 0, first_ident_ts_raw, NULL) AS first_ident_ts,
    countIf(event = '$identify') AS n_identify,
    countIf(event = 'Application Installed') > 0 AS has_installed
  FROM events
  WHERE timestamp > now() - INTERVAL 30 DAY
    AND person_id NOT IN (SELECT id FROM persons WHERE toString(properties.is_internal) = 'true')
    AND toString(properties.$lib) IN ('posthog-react-native', 'web')
  GROUP BY person_id
)
GROUP BY lib_kind
LIMIT 10
