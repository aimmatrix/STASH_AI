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
  parseEnvFile,
  readEnvValue,
  loadRegistry,
  loadSolonCharacters,
};
