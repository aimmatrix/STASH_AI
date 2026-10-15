/**
 * Pure helpers for scripts/posthog/setup.mjs.
 *
 * CommonJS on purpose: jest (babel-jest, CJS output) can `require()` this
 * directly from __tests__/posthogSetupLib.test.ts, and setup.mjs pulls it in
 * with createRequire. No dependencies, no side effects, no I/O except the
 * explicit registry loader at the bottom.
 */

'use strict';

const fs = require('fs');
const path = require('path');

/**
 * The legacy internal/test-account email rule. No query filters on it any more
 * (see notInternalSql); it is kept because migration
 * 20260923100200_profiles_is_internal.sql seeds `profiles.is_internal` from
 * exactly this pattern (guarded by __tests__/isInternalMigration.test.ts), and
 * because the project's old `email` test-account filter still carries it.
 */
const INTERNAL_EMAIL_REGEX =
  '(ammadatu|matrixm\\.u123|greenlanter|ammad04|ammadmt|^testing@|@example\\.com)';

/**
 * The PostHog person property that marks an owner / QA / demo account. Set
 * from `profiles.is_internal` by lib/analyticsTraits.ts on every launch, and
 * backfilled for historical persons by scripts/posthog/mark-internal.mjs.
 */
const INTERNAL_FLAG_KEY = 'is_internal';

/** The project-level test-account filter that excludes flagged persons. */
const INTERNAL_PERSON_FILTER = Object.freeze({
  key: INTERNAL_FLAG_KEY,
  type: 'person',
  operator: 'is_not',
  value: Object.freeze(['true']),
});

// ─── SQL literals ────────────────────────────────────────────────────────────

/** Quote a JS string as a ClickHouse/HogQL string literal. */
function sqlStr(value) {
  return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

/** `['a', 'b']` as a HogQL array literal. */
function sqlArray(values) {
  return `[${values.map(sqlStr).join(', ')}]`;
}

// ─── Feature registry → HogQL ────────────────────────────────────────────────

/** Every feature id in the registry, in registry order. */
function featureIds(registry) {
  return Object.keys(registry.features);
}

/** Every area id in the registry, in registry order. */
function areaIds(registry) {
  return Object.keys(registry.areas);
}

/**
 * Literal array of every feature id — used to LEFT JOIN so features with zero
 * usage still show up as a row.
 */
function featureListArray(registry) {
  return sqlArray(featureIds(registry));
}

/**
 * Screen rules sorted longest-prefix-first, mirroring SCREEN_RULES in
 * lib/analyticsFeatures.ts (longest wins, so `/join-goal` beats `/join`).
 */
function sortedScreenRules(registry) {
  return [...registry.screens].sort((a, b) => b[0].length - a[0].length);
}

/**
 * One HogQL condition per screen rule, reproducing featureForScreen():
 *  - `/`            → exact match only
 *  - ends in `-`/`/` → open prefix (startsWith)
 *  - anything else  → whole path, or followed by `/`
 */
function screenRuleCondition(prefix, snExpr) {
  if (prefix === '/') return `${snExpr} = ${sqlStr('/')}`;
  const open = prefix.endsWith('-') || prefix.endsWith('/');
  if (open) return `startsWith(${snExpr}, ${sqlStr(prefix)})`;
  return `(${snExpr} = ${sqlStr(prefix)} or startsWith(${snExpr}, ${sqlStr(prefix + '/')}))`;
}

/**
 * multiIf over $screen_name → feature, longest prefix first. Returns '' when
 * nothing matches so the caller can coalesce past it.
 */
function screenExpr(registry, snExpr = "coalesce(toString(properties.$screen_name), '')") {
  const parts = [];
  for (const [prefix, feature] of sortedScreenRules(registry)) {
    parts.push(`${screenRuleCondition(prefix, snExpr)}, ${sqlStr(feature)}`);
  }
  parts.push(sqlStr(''));
  return `multiIf(\n    ${parts.join(',\n    ')}\n  )`;
}

/** transform(event, [names], [features], '') — compact event-name → feature map. */
function eventExpr(registry) {
  const names = Object.keys(registry.events);
  const features = names.map((n) => registry.events[n]);
  return `transform(event, ${sqlArray(names)}, ${sqlArray(features)}, ${sqlStr('')})`;
}

/**
 * `properties.feature` gated through the registry.
 *
 * Historical rows carry free text there (e.g. `pro_gate_viewed` sent
 * 'Solon call'), so the value is only trusted when it is an id the registry
 * knows: transform maps each known feature id to itself and everything else to
 * '', which nullIf turns into NULL so the caller's coalesce falls through to
 * the event-name / screen maps.
 */
function propertyFeatureExpr(registry) {
  const ids = featureIds(registry);
  const list = sqlArray(ids);
  return `nullIf(transform(coalesce(toString(properties.feature), ''), ${list}, ${list}, ${sqlStr('')}), ${sqlStr('')})`;
}

/**
 * Every query works off custom events plus `$screen` only. PostHog's other
 * autocapture/system events ($app_opened, $identify, $feature_flag_called, …)
 * would otherwise inflate reach and pollute the unmapped-events table.
 */
function baseEventFilterSql() {
  return "(not startsWith(event, '$') or event = '$screen')";
}

/** JS mirror of baseEventFilterSql(), so the SQL semantics stay testable. */
function matchesBaseEventFilter(event) {
  const name = String(event ?? '');
  return !name.startsWith('$') || name === '$screen';
}

/**
 * The feature of an event row.
 *
 * Post-build events carry `feature` as a property, so prefer it. Historical
 * events don't, hence the event-name map, then the $screen_name prefix map,
 * then 'other'.
 */
function featureExpr(registry) {
  return [
    'coalesce(',
    `  ${propertyFeatureExpr(registry)},`,
    `  nullIf(${eventExpr(registry)}, ''),`,
    `  nullIf(if(event = '$screen', ${screenExpr(registry)}, ''), ''),`,
    `  ${sqlStr('other')}`,
    ')',
  ].join('\n');
}

/** feature → area, given a HogQL expression that yields a feature id. */
function areaExpr(registry, featureExpression) {
  const ids = featureIds(registry);
  const areas = ids.map((id) => registry.features[id]);
  return `transform(${featureExpression}, ${sqlArray(ids)}, ${sqlArray(areas)}, ${sqlStr('other')})`;
}

/**
 * HogQL predicate that drops internal/test accounts.
 *
 * Keyed on the person's CURRENT `is_internal` flag rather than a property
 * stamped on each event, so events sent before the flag existed are dropped
 * too. It never reads `email`: email is not a signal we want in PostHog.
 */
function notInternalSql() {
  return `person_id NOT IN (SELECT id FROM persons WHERE toString(properties.${INTERNAL_FLAG_KEY}) = 'true')`;
}

/** Dedupe key for a project test-account filter: key, type, operator, value. */
function filterKey(f) {
  const value = f?.value;
  const values = Array.isArray(value) ? value.map(String) : value === undefined ? [] : [String(value)];
  return [f?.key, f?.type, f?.operator, JSON.stringify(values)].join('\u0000');
}

/**
 * Merge the `is_internal` person filter onto whatever the project already has
 * rather than replacing it: someone may have added filters in the UI, and the
 * old `email` not-regex filter stays until someone removes it by hand. Re-runs
 * are no-ops. Never mutates its input.
 */
function mergeTestAccountFilters(existing) {
  const current = Array.isArray(existing) ? existing.slice() : [];
  const seen = new Set(current.map(filterKey));
  if (seen.has(filterKey(INTERNAL_PERSON_FILTER))) return current;
  return [...current, { ...INTERNAL_PERSON_FILTER, value: [...INTERNAL_PERSON_FILTER.value] }];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Parse an ids file for mark-internal.mjs: UUIDs separated by newlines, commas
 * or whitespace, `#` comments allowed. Lower-cased and deduped, in file order.
 * Anything that is not a UUID is returned in `rejected` so the caller can stop.
 */
function parseIdList(text) {
  const ids = [];
  const rejected = [];
  const seen = new Set();
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '');
    for (const token of line.split(/[\s,]+/)) {
      const t = token.trim().replace(/^['"]|['"]$/g, '');
      if (!t) continue;
      if (!UUID_RE.test(t)) { rejected.push(t); continue; }
      const id = t.toLowerCase();
      if (seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
    }
  }
  return { ids, rejected };
}

/**
 * `$set` events that flag each distinct id as internal, for POST /batch/.
 * The app identifies people by their Supabase user id, so a profiles id is the
 * PostHog distinct_id. Deduped; blank ids dropped.
 */
function internalSetBatch(ids) {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(ids) ? ids : []) {
    const id = String(raw ?? '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ event: '$set', distinct_id: id, properties: { $set: { [INTERNAL_FLAG_KEY]: true } } });
  }
  return out;
}

/**
 * Feature → gate → paywall → paid, one row per `gated_feature` value seen on
 * `pro_gate_viewed` in the last 30 days. `paywall_viewed` / `free_trial_started`
 * / `subscription_started` are matched back to that feature via their
 * `trigger` property (set to the gated feature id at the point the paywall
 * was shown) rather than via person, since one person can hit multiple gates.
 */
function sellFunnelSql(notInternal = notInternalSql()) {
  return `
WITH
gates AS (
  SELECT
    coalesce(toString(properties.gated_feature), '') AS feature,
    person_id AS pid
  FROM events
  WHERE event = 'pro_gate_viewed'
    AND timestamp >= now() - INTERVAL 30 DAY
    AND ${notInternal}
),
feature_list AS (
  SELECT DISTINCT feature FROM gates WHERE feature != ''
),
paywall AS (
  SELECT
    coalesce(toString(properties.trigger), '') AS feature,
    person_id AS pid
  FROM events
  WHERE event = 'paywall_viewed'
    AND timestamp >= now() - INTERVAL 30 DAY
    AND ${notInternal}
),
trial AS (
  SELECT
    coalesce(toString(properties.trigger), '') AS feature,
    person_id AS pid
  FROM events
  WHERE event = 'free_trial_started'
    AND timestamp >= now() - INTERVAL 30 DAY
    AND ${notInternal}
),
paid AS (
  SELECT
    coalesce(toString(properties.trigger), '') AS feature,
    person_id AS pid
  FROM events
  WHERE event = 'subscription_started'
    AND timestamp >= now() - INTERVAL 30 DAY
    AND ${notInternal}
)
SELECT
  f.feature AS feature,
  uniq(g.pid) AS gate_users,
  uniq(w.pid) AS paywall_users,
  uniq(t.pid) AS trial_users,
  uniq(s.pid) AS paid_users,
  round(uniq(s.pid) / nullif(uniq(g.pid), 0), 3) AS paid_rate
FROM feature_list AS f
LEFT JOIN gates AS g ON g.feature = f.feature
LEFT JOIN paywall AS w ON w.feature = f.feature
LEFT JOIN trial AS t ON t.feature = f.feature
LEFT JOIN paid AS s ON s.feature = f.feature
GROUP BY f.feature
ORDER BY gate_users DESC`.trim();
}

/**
 * Feature-reach body: one row per registry feature (even at zero users),
 * current vs previous `days` days. Shared by setup.mjs (the reach dashboard)
 * and the launch dashboard / digest, so "reach" means one thing everywhere.
 * No ORDER BY: callers wrap or order it.
 */
function featureReachSql(registry, notInternal = notInternalSql(), days = 30) {
  const feature = featureExpr(registry);
  const area = areaExpr(registry, 'f.feature');
  const base = baseEventFilterSql();
  return `
WITH
feature_list AS (
  SELECT arrayJoin(${featureListArray(registry)}) AS feature
),
ev AS (
  SELECT
    person_id AS pid,
    timestamp AS ts,
    ${feature} AS feature
  FROM events
  WHERE timestamp >= now() - INTERVAL ${days * 2} DAY
    AND ${base}
    AND ${notInternal}
),
cur AS (
  SELECT feature, uniq(pid) AS unique_users, count() AS events
  FROM ev
  WHERE ts >= now() - INTERVAL ${days} DAY
  GROUP BY feature
),
prev AS (
  SELECT feature, uniq(pid) AS unique_users
  FROM ev
  WHERE ts >= now() - INTERVAL ${days * 2} DAY AND ts < now() - INTERVAL ${days} DAY
  GROUP BY feature
),
active AS (
  SELECT uniq(pid) AS active_users
  FROM ev
  WHERE ts >= now() - INTERVAL ${days} DAY
)
SELECT
  f.feature AS feature,
  ${area} AS area,
  coalesce(c.unique_users, 0) AS unique_users,
  round(100.0 * coalesce(c.unique_users, 0) / nullif(a.active_users, 0), 1) AS pct_of_active_users,
  round(coalesce(c.events, 0) / nullif(coalesce(c.unique_users, 0), 0), 1) AS events_per_user,
  coalesce(p.unique_users, 0) AS unique_users_prev_${days}d,
  coalesce(c.unique_users, 0) - coalesce(p.unique_users, 0) AS delta
FROM feature_list AS f
LEFT JOIN cur AS c ON c.feature = f.feature
LEFT JOIN prev AS p ON p.feature = f.feature
CROSS JOIN active AS a`.trim();
}

/**
 * Retention by first-week feature: for people first seen 14-60 days ago, per
 * feature they used in their first 7 days, how many came back in days 8-30,
 * plus an `ALL` baseline row. Shared by setup.mjs and the launch digest.
 */
function retentionByFirstFeatureSql(registry, notInternal = notInternalSql()) {
  const feature = featureExpr(registry);
  const base = baseEventFilterSql();
  // Two scans, deliberately: a cheap per-person first-seen over the last year
  // (no feature mapping), then the expensive feature mapping ONLY over the
  // 14-60 day cohort. Mapping every event first is what pushed the original
  // version past PostHog's query time limit.
  return `
WITH
firsts AS (
  SELECT person_id AS pid, min(timestamp) AS first_ts
  FROM events
  WHERE timestamp >= now() - INTERVAL 365 DAY
    AND ${base}
    AND ${notInternal}
  GROUP BY person_id
  HAVING first_ts >= now() - INTERVAL 60 DAY
     AND first_ts <= now() - INTERVAL 14 DAY
),
ev AS (
  SELECT
    person_id AS pid,
    timestamp AS ts,
    ${feature} AS feature
  FROM events
  WHERE timestamp >= now() - INTERVAL 60 DAY
    AND ${base}
    AND person_id IN (SELECT pid FROM firsts)
),
week1 AS (
  SELECT f.pid AS pid, e.feature AS feature
  FROM firsts AS f
  INNER JOIN ev AS e ON e.pid = f.pid
  WHERE e.ts < f.first_ts + INTERVAL 7 DAY
  GROUP BY f.pid, e.feature
),
ret AS (
  SELECT
    f.pid AS pid,
    max(if(e.ts >= f.first_ts + INTERVAL 7 DAY AND e.ts < f.first_ts + INTERVAL 30 DAY, 1, 0)) AS returned
  FROM firsts AS f
  INNER JOIN ev AS e ON e.pid = f.pid
  GROUP BY f.pid
)
SELECT *
FROM (
  SELECT
    w.feature AS feature,
    count() AS users,
    round(100.0 * sum(r.returned) / nullif(count(), 0), 1) AS returned_pct
  FROM week1 AS w
  INNER JOIN ret AS r ON r.pid = w.pid
  GROUP BY w.feature
  UNION ALL
  SELECT
    'ALL' AS feature,
    count() AS users,
    round(100.0 * sum(returned) / nullif(count(), 0), 1) AS returned_pct
  FROM ret
)
ORDER BY users DESC`.trim();
}

// ─── v2 HogQL predicates (analytics_schema 2; final_design §F.2) ─────────────
//
// One builder per macro so every v2 tile, the scorecard slices and the tests
// share the exact text. Canonical charts read only `canonicalFilterSql()`:
// app events, real persons, schema-2 bundles, production non-emulator builds.

/** APP: events sent by the React Native SDK (no server, no web Lab). */
function appSql() {
  return "properties.$lib = 'posthog-react-native'";
}

/** REAL: the hard internal filter (the person's current `is_internal` flag). */
function realSql() {
  return notInternalSql();
}

/** SIGNED_IN: the person was identified (`first_seen_at` is `$set_once` at identify). */
function signedInSql() {
  return 'person_id IN (SELECT id FROM persons WHERE notEmpty(toString(properties.first_seen_at)))';
}

/** POP: a label, never a silent filter. internal / signed_in / anonymous_unlabelled. */
function populationExpr() {
  return [
    'multiIf(',
    `person_id IN (SELECT id FROM persons WHERE toString(properties.${INTERNAL_FLAG_KEY}) = 'true'), 'internal', `,
    "person_id IN (SELECT id FROM persons WHERE notEmpty(toString(properties.first_seen_at))), 'signed_in', ",
    "'anonymous_unlabelled')",
  ].join('');
}

/** V2: the event came from a bundle that sends analytics_schema >= 2 (older bundles = 1). */
function v2Sql() {
  return 'ifNull(toInt(properties.analytics_schema), 0) >= 2';
}

/** PROD_V2: a production build on a real device (schema-2 context only). */
function prodV2Sql() {
  return "toString(properties.app_environment) = 'production' AND coalesce(toString(properties.$is_emulator), 'false') != 'true'";
}

/** PROD_ANY (legacy tiles): production, or a pre-v2 bundle that cannot say. */
function prodAnySql() {
  return "coalesce(nullIf(toString(properties.app_environment), ''), 'pre_v2') IN ('production', 'pre_v2') AND coalesce(toString(properties.$is_emulator), 'false') != 'true'";
}

/**
 * Persons that look like App Store review or Google Play pre-launch devices:
 * app events only from US IP addresses, active on a single day, and never
 * signed in (no `$identify`, no `$set` from the signed-in traits stamp).
 * `is_internal` cannot catch them because they never have an account.
 *
 * Found 15 Oct 2026 (docs/insights/behaviour-report-2026-10-15.md §0): 88 such
 * persons in 180 days, in bursts on store-submission days, and they made a
 * release week read as a 39% drop in active people. Conservative on purpose:
 * a US person who signs in or comes back on a second day always counts. Reads
 * event GeoIP, so it stops matching if GeoIP is dropped at ingestion.
 */
function storeTestDeviceIdsSql(lookbackDays = 180) {
  const cc = "coalesce(toString(properties.$geoip_country_code), '')";
  return [
    'SELECT person_id FROM events',
    `WHERE timestamp >= now() - INTERVAL ${lookbackDays} DAY AND ${appSql()}`,
    'GROUP BY person_id',
    `HAVING countIf(event IN ('$identify', '$set')) = 0 AND min(${cc}) = 'US' AND max(${cc}) = 'US' AND uniq(toDate(timestamp)) = 1`,
  ].join(' ');
}

/** NOT_STORE_TEST: drop the persons `storeTestDeviceIdsSql` finds. */
function notStoreTestDeviceSql() {
  return `person_id NOT IN (${storeTestDeviceIdsSql()})`;
}

/** STORE_TEST: only those persons (to report how many were dropped). */
function storeTestDeviceSql() {
  return `person_id IN (${storeTestDeviceIdsSql()})`;
}

/**
 * The digest's people: app events (no web Lab), production or pre-v2 builds
 * (no development or emulator events), not internal, not a store test device.
 */
function digestPopulationSql() {
  return [appSql(), prodAnySql(), notInternalSql(), notStoreTestDeviceSql()].join(' AND ');
}

/** REGION: GB / NG / US / other, from the event's GeoIP country. */
function regionExpr() {
  const cc = "coalesce(toString(properties.$geoip_country_code), '')";
  return `multiIf(${cc} = 'GB', 'GB', ${cc} = 'NG', 'NG', ${cc} = 'US', 'US', 'other')`;
}

/** LT: canonical local time of the occurrence (UTC timestamp + the device offset then). */
function localTimeExpr() {
  return "addMinutes(toTimeZone(timestamp, 'UTC'), toInt(properties.utc_offset_min))";
}

/** CLOCK_OK: the canonical local hour agrees with the device wall clock (±1 h for DST edges). */
function clockOkSql() {
  return `((toHour(${localTimeExpr()}) - toInt(properties.local_hour) + 24) % 24) IN (0, 1, 23)`;
}

/** RC_PROD: server billing truth (RevenueCat webhook, production store). */
function rcProdSql() {
  return "toString(properties.source) = 'revenuecat_webhook' AND toString(properties.environment) = 'production'";
}

/**
 * STATUS(n, d, avail): the §0.3 status word for a rate cell. `n`, `d` and
 * `avail` are HogQL expressions; `avail` defaults to 1 (available).
 */
function statusExpr(n, d, avail = '1') {
  return `multiIf(${avail} = 0, 'unavailable', ${d} < 20, 'insufficient sample', ${n} = 0, 'zero (measured)', 'ok')`;
}

/** Canonical charts: APP AND REAL AND V2 AND PROD_V2. */
function canonicalFilterSql() {
  return `(${appSql()} AND ${realSql()} AND ${v2Sql()} AND ${prodV2Sql()})`;
}

/**
 * Platform of an event: the schema-2 `$os_name` app property, else the native
 * build number (iOS builds are numbered from 100, Android version codes are
 * small), else 'unknown' (never guessed).
 */
function osExpr() {
  return [
    'multiIf(',
    "notEmpty(coalesce(toString(properties.$os_name), '')), toString(properties.$os_name), ",
    "isNull(toInt(properties.$app_build)), 'unknown', ",
    "toInt(properties.$app_build) >= 100, 'iOS', ",
    "'Android')",
  ].join('');
}

// ─── setup.mjs argument parsing (C1: no flag ever falls through to a write) ──

const SETUP_MODES = Object.freeze(['--dry-run', '--report', '--verify', '--apply']);

/**
 * Pure argv parser for setup.mjs. Exactly one mode is required; an unknown or
 * misspelt flag is an error (it used to fall through to `apply`, a write).
 * -> { mode: 'help' } | { error } | { mode, only, projectFilters }
 */
function parseSetupArgs(argv) {
  const args = Array.isArray(argv) ? argv.map(String) : [];
  const only = args.filter((a) => a.startsWith('--only='));
  const flags = args.filter((a) => !a.startsWith('--only='));
  if (flags.includes('--help') || flags.includes('-h')) return { mode: 'help' };
  const unknown = flags.filter((a) => !SETUP_MODES.includes(a) && a !== '--project-filters');
  if (unknown.length) return { error: `unknown argument(s): ${unknown.join(' ')}` };
  const modes = flags.filter((a) => SETUP_MODES.includes(a));
  if (modes.length !== 1) return { error: 'choose exactly one of --dry-run | --report | --verify | --apply' };
  const mode = modes[0].slice(2);
  if (only.length && mode !== 'verify') return { error: '--only=<name> works with --verify only' };
  if (flags.includes('--project-filters') && mode !== 'apply') return { error: '--project-filters needs --apply' };
  return {
    mode,
    only: only.length ? only[0].slice('--only='.length).toLowerCase() : null,
    projectFilters: flags.includes('--project-filters'),
  };
}

// ─── Managed insights (C3: never overwrite an insight someone made by hand) ──

/** Every insight setup.mjs creates or updates ends its description with this. */
const MANAGED_MARKER = ' [managed: scripts/posthog]';

/**
 * True when setup.mjs may PATCH this insight: it sits on one of the plan's
 * dashboards, or its description carries the managed marker. A same-named
 * insight anywhere else in the project is somebody's own and is left alone.
 */
function isManagedInsight(insight, managedDashboardIds) {
  const ids = managedDashboardIds instanceof Set
    ? managedDashboardIds
    : new Set(Array.isArray(managedDashboardIds) ? managedDashboardIds : []);
  const dashboards = Array.isArray(insight?.dashboards) ? insight.dashboards : [];
  if (dashboards.some((d) => ids.has(d) || (d !== null && typeof d === 'object' && ids.has(d.id)))) return true;
  return String(insight?.description ?? '').endsWith(MANAGED_MARKER);
}

/** The description as written to PostHog: the text plus the managed marker (idempotent). */
function managedDescription(description) {
  const text = String(description ?? '');
  return text.endsWith(MANAGED_MARKER) ? text : `${text}${MANAGED_MARKER}`;
}

/**
 * `LEGACY (pre analytics_schema 2 semantics): <reason>. See "<see>". <old text>`
 * The prefix is never cut; the old description is shortened at a word boundary
 * (with an ellipsis) so prefix + text + managed marker fit in `max` chars.
 */
function legacyDescription({ reason, see, description, max = 400 }) {
  const prefix = `LEGACY (pre analytics_schema 2 semantics): ${String(reason).replace(/[.\s]+$/, '')}. See "${see}".`;
  const room = max - MANAGED_MARKER.length - prefix.length - 1;
  const old = String(description ?? '').trim();
  if (!old || room < 2) return prefix;
  if (old.length <= room) return `${prefix} ${old}`;
  const cut = old.slice(0, room - 1);
  const space = cut.lastIndexOf(' ');
  const atWord = space > room / 2 ? cut.slice(0, space) : cut;
  return `${prefix} ${atWord.replace(/[\s,.;:—-]+$/, '')}…`;
}

// ─── C6: feature → gate → paywall → paid, person-joined ─────────────────────

/**
 * One row per `gated_feature`: people who hit the gate 7-37 days ago (so every
 * gate's 7-day purchase window has closed), then the paywall for that feature
 * within a day, then a RevenueCat production trial or paid start within 7 days.
 * Joined by person: a missed LEFT JOIN yields epoch timestamps (every
 * condition false) and `g.pid` always comes from the left table, so there are
 * no zero-UUID artefacts. Trials and paid starts are separate columns.
 * `paid_rate` is NULL below 20 gate people (counts only).
 */
function sellFunnelSqlV2(notInternal = notInternalSql()) {
  const APP = appSql();
  const paid = 'uniqIf(g.pid, s.paid_ts >= g.gate_ts AND s.paid_ts <= g.gate_ts + INTERVAL 7 DAY)';
  return `
WITH
g AS (
  SELECT person_id AS pid, toString(properties.gated_feature) AS feature, min(timestamp) AS gate_ts
  FROM events
  WHERE event = 'pro_gate_viewed'
    AND notEmpty(coalesce(toString(properties.gated_feature), ''))
    AND timestamp >= now() - INTERVAL 37 DAY AND timestamp < now() - INTERVAL 7 DAY
    AND ${APP} AND ${notInternal}
  GROUP BY pid, feature
),
p AS (
  SELECT person_id AS pid, toString(properties.trigger) AS feature, min(timestamp) AS pw_ts
  FROM events
  WHERE event = 'paywall_viewed'
    AND timestamp >= now() - INTERVAL 37 DAY AND person_id IN (SELECT pid FROM g)
    AND ${APP} AND ${notInternal}
  GROUP BY pid, feature
),
s AS (
  SELECT person_id AS pid,
    minIf(timestamp, toString(properties.period_type) = 'TRIAL') AS trial_ts,
    minIf(timestamp, toString(properties.period_type) IN ('NORMAL', 'INTRO')) AS paid_ts
  FROM events
  WHERE event = 'subscription_started' AND ${rcProdSql()}
    AND timestamp >= now() - INTERVAL 37 DAY AND person_id IN (SELECT pid FROM g)
  GROUP BY pid
)
SELECT
  g.feature AS feature,
  uniq(g.pid) AS gate_people,
  uniqIf(g.pid, p.pw_ts >= g.gate_ts AND p.pw_ts <= g.gate_ts + INTERVAL 1 DAY) AS paywall_people_after_gate,
  uniqIf(g.pid, s.trial_ts >= g.gate_ts AND s.trial_ts <= g.gate_ts + INTERVAL 7 DAY) AS trial_people,
  ${paid} AS paid_people,
  if(uniq(g.pid) >= 20, round(${paid} / uniq(g.pid), 3), NULL) AS paid_rate,
  ${statusExpr(paid, 'uniq(g.pid)')} AS status
FROM g
LEFT JOIN p ON p.pid = g.pid AND p.feature = g.feature
LEFT JOIN s ON s.pid = g.pid
GROUP BY g.feature
ORDER BY gate_people DESC
LIMIT 200`.trim();
}

// ─── .env parsing ────────────────────────────────────────────────────────────

/**
 * Minimal KEY=VALUE .env parser: skips blanks and `#` comments, tolerates
 * `export `, strips matching single/double quotes, strips trailing comments on
 * unquoted values.
 */
function parseEnvFile(text) {
  const out = {};
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    let key = line.slice(0, eq).trim();
    if (key.startsWith('export ')) key = key.slice(7).trim();
    if (!key) continue;
    let value = line.slice(eq + 1).trim();
    const quote = value.charAt(0);
    if (quote === '"' || quote === "'") {
      const close = value.indexOf(quote, 1);
      value = close === -1 ? value.slice(1) : value.slice(1, close);
    } else {
      const hash = value.indexOf(' #');
      if (hash !== -1) value = value.slice(0, hash).trim();
    }
    out[key] = value;
  }
  return out;
}

/** process.env first, then .env at repoRoot. Never logs the value. */
function readEnvValue(name, repoRoot) {
  if (process.env[name]) return process.env[name];
  try {
    const text = fs.readFileSync(path.join(repoRoot, '.env'), 'utf8');
    return parseEnvFile(text)[name] || '';
  } catch {
    return '';
  }
}

function loadRegistry(repoRoot) {
  const file = path.join(repoRoot, 'lib', 'analyticsFeatures.json');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/**
 * The Solon character ids, read out of lib/solonCharacter.ts so the dashboard
 * cannot drift from the app. The character tile lists every id even at zero
 * picks -- that zero row IS the answer to "which ones is nobody choosing?" --
 * so a hardcoded copy here would silently hide any character added later.
 * Throws rather than falling back: a short list would read as a real zero.
 */
function loadSolonCharacters(repoRoot) {
  const file = path.join(repoRoot, 'lib', 'solonCharacter.ts');
  const src = fs.readFileSync(file, 'utf8');
  const block = src.match(/SOLON_CHARACTER_ORDER[^=]*=\s*\[([^\]]*)\]/);
  if (!block) throw new Error(`could not find SOLON_CHARACTER_ORDER in ${file}`);
  const ids = [...block[1].matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]);
  if (!ids.length) throw new Error(`SOLON_CHARACTER_ORDER in ${file} parsed empty`);
  return ids;
}

module.exports = {
  INTERNAL_EMAIL_REGEX,
  INTERNAL_FLAG_KEY,
  INTERNAL_PERSON_FILTER,
  mergeTestAccountFilters,
  parseIdList,
  internalSetBatch,
  sqlStr,
  sqlArray,
  featureIds,
  areaIds,
  featureListArray,
  sortedScreenRules,
  screenRuleCondition,
  screenExpr,
  eventExpr,
  propertyFeatureExpr,
  featureExpr,
  areaExpr,
  baseEventFilterSql,
  matchesBaseEventFilter,
  notInternalSql,
  sellFunnelSql,
  sellFunnelSqlV2,
  appSql,
  realSql,
  signedInSql,
  populationExpr,
  v2Sql,
  prodV2Sql,
  prodAnySql,
  notStoreTestDeviceSql,
  storeTestDeviceSql,
  digestPopulationSql,
  regionExpr,
  localTimeExpr,
  clockOkSql,
  rcProdSql,
  statusExpr,
  canonicalFilterSql,
  osExpr,
  SETUP_MODES,
  parseSetupArgs,
  MANAGED_MARKER,
  isManagedInsight,
  managedDescription,
  legacyDescription,
  featureReachSql,
  retentionByFirstFeatureSql,
  parseEnvFile,
  readEnvValue,
  loadRegistry,
  loadSolonCharacters,
};
