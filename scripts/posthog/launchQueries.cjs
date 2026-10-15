/**
 * HogQL builders for the "Launch — what students do (start here)" dashboard
 * and for scripts/posthog/digest.mjs.
 *
 * Pure: every function takes the registry / internal-user predicate it needs
 * and returns a SQL string, so setup.mjs (dashboard tiles) and digest.mjs (the
 * weekly markdown) run byte-identical queries, and __tests__ can check the SQL
 * text without a network.
 *
 * Conventions (same as lib.cjs):
 *  - every query excludes internal persons via `notInternal`;
 *  - windows are hard-coded in the SQL (no dashboard date picker);
 *  - screen names are normalised so `/goals/<uuid>` is one row, `/goals/:id`;
 *  - taps are `$autocapture`; the "element" is a ph-label when the client sends
 *    one (`tab.home`, `paywall.purchase`), else the first meaningful component
 *    name in the element chain.
 */

'use strict';

const H = require('./lib.cjs');

// ─── Screen path normalisation ───────────────────────────────────────────────

const UUID_PATTERN = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';

/**
 * Routes whose second segment is a person's handle or an invite code. Mirror of
 * HANDLE_PARENTS in lib/screenTimer.ts (a jest test keeps the two in step).
 */
const HANDLE_PARENTS = ['add-friend', 'join', 'join-challenge', 'join-goal', 'join-split'];

/** A route word: letters, digits, '_', '-' and the (group) parentheses. */
const ROUTE_WORD_RE = '^[A-Za-z0-9_()-]+$';

/**
 * HogQL that turns a raw pathname into a stable screen key. Mirror of
 * normalizeScreenPath in lib/screenTimer.ts, applied to HISTORICAL `$screen_name`
 * rows that carry raw paths (`/add-friend/alice.smith`, `/join/AB12CD`):
 *  - query / hash dropped;
 *  - the segment after add-friend / join / join-* becomes `:code`;
 *  - any segment with '@' or '%', a character outside plain route words (so
 *    '.'), a uuid, all digits, a digit run of 4+, 8+ hex chars, or 6+ chars
 *    containing a digit becomes `:id`.
 * Only plain route words are ever emitted.
 */
function normalizeScreenSql(expr) {
  const raw = `replaceRegexpOne(coalesce(toString(${expr}), ''), '[?#].*$', '')`;
  const segs = `arrayFilter(x -> x != '', splitByChar('/', ${raw}))`;
  const prev = `arrayPushFront(arrayPopBack(${segs}), '')`;
  const idLike = [
    `position(s, '@') > 0`,
    `position(s, '%') > 0`,
    `NOT match(s, ${H.sqlStr(ROUTE_WORD_RE)})`,
    `match(s, ${H.sqlStr('^' + UUID_PATTERN + '$')})`,
    `match(s, '^[0-9]+$')`,
    `match(s, '[0-9]{4}')`,
    `match(s, '^[0-9a-fA-F]{8,}$')`,
    `(length(s) >= 6 AND match(s, '[0-9]'))`,
  ].join(' OR ');
  const mapped = `arrayMap((s, p, i) -> multiIf(i = 2 AND has(${H.sqlArray(HANDLE_PARENTS)}, lower(decodeURLComponent(p))), ':code', ${idLike}, ':id', s), ${segs}, ${prev}, arrayEnumerate(${segs}))`;
  return `multiIf(${raw} = '', '(none)', length(${segs}) = 0, '/', concat('/', arrayStringConcat(${mapped}, '/')))`;
}

/** JS mirror of normalizeScreenSql, so the rule is testable on fixtures. */
function normalizeScreen(raw) {
  const clean = String(raw ?? '').replace(/[?#].*$/, '');
  if (clean === '') return '(none)';
  const segs = clean.split('/').filter((x) => x !== '');
  if (segs.length === 0) return '/';
  const uuid = new RegExp('^' + UUID_PATTERN + '$');
  const decode = (x) => {
    try {
      return decodeURIComponent(x);
    } catch {
      return x;
    }
  };
  const out = segs.map((s, idx) => {
    if (idx === 1 && HANDLE_PARENTS.includes(decode(segs[0]).toLowerCase())) return ':code';
    if (
      s.includes('@') ||
      s.includes('%') ||
      !new RegExp(ROUTE_WORD_RE).test(s) ||
      uuid.test(s) ||
      /^[0-9]+$/.test(s) ||
      /[0-9]{4}/.test(s) ||
      /^[0-9a-fA-F]{8,}$/.test(s) ||
      (s.length >= 6 && /[0-9]/.test(s))
    ) {
      return ':id';
    }
    return s;
  });
  return `/${out.join('/')}`;
}

// ─── Tap element label ───────────────────────────────────────────────────────

/** A ph-label the client sends, e.g. `tab.home`, `home.add-expense`. */
const PH_LABEL_RE = '^[a-z0-9]+([._-][a-z0-9]+)*$';

/**
 * Components that say nothing about WHAT was tapped: layout primitives,
 * navigation plumbing, animation / style wrappers, context providers, and
 * anything ending in `Screen` (the screen is already its own column).
 */
const GENERIC_COMPONENT_RE =
  '^(View|Text|Pressable|ScrollView|Svg|Path|G|Rect|Circle|Defs|TouchableWithoutFeedback|TouchableOpacity|TouchableHighlight|PlatformPressable|Route|BaseRoute|StaticContainer|EnsureSingleNavigator|SceneView|KeyboardAvoidingView|FlatList|VirtualizedList|CellRenderer|Wrap|Background|DebugContainer|ScreenContentWrapper|Fragment)$|^(CssInterop-|Animated|AnimatedComponent-|Virtualized)|(Provider|Context|Resetter|Shim|Env|Wrapper|Screen)$';

/**
 * PostHog serialises a captured prop as `attr__<key>="<value>"` straight after
 * the tag (no separator between attrs), e.g.
 * `View:attr__ph-label="home.add-expense"nth-child="0"nth-of-type="0"`.
 * The chain is innermost-first, so the first occurrence is the tapped target's
 * nearest label. The SDK also rewrites tag_name to that (sanitised) label, so
 * the tag token is only a fallback for chains missing the attr.
 */
const PH_LABEL_ATTR_RE = 'attr__ph-label="([^"]*)"';

/**
 * Label for a tap: 1) first attr__ph-label value, 2) a tag token that looks like
 * a ph-label and contains a dot, 3) first non-generic component name, else
 * '(unlabelled)'. 'PostHogProvider' is generic (Provider$) and is not a valid
 * ph-label (uppercase), so it can never win.
 */
function elementLabelFromChain(chain) {
  const text = String(chain ?? '');
  const ph = new RegExp(PH_LABEL_RE);
  const attr = (text.match(new RegExp(PH_LABEL_ATTR_RE)) || ['', ''])[1];
  if (attr && ph.test(attr)) return attr;
  const toks = text.split(';').map((el) => (el.match(/^([^:]+)/) || ['', ''])[1]);
  const generic = new RegExp(GENERIC_COMPONENT_RE);
  const label = toks.find((t) => ph.test(t) && t.includes('.'));
  if (label) return label;
  const component = toks.find((t) => t !== '' && !generic.test(t));
  return component || '(unlabelled)';
}

/** HogQL twin of elementLabelFromChain over `chainExpr`. */
function elementLabelSql(chainExpr = 'elements_chain') {
  const toks = `arrayMap(x -> extract(x, '^([^:]+)'), splitByChar(';', ${chainExpr}))`;
  const attr = `extract(${chainExpr}, ${H.sqlStr(PH_LABEL_ATTR_RE)})`;
  return `coalesce(
    nullIf(if(match(${attr}, ${H.sqlStr(PH_LABEL_RE)}), ${attr}, ''), ''),
    nullIf(arrayFilter(t -> match(t, ${H.sqlStr(PH_LABEL_RE)}) AND position(t, '.') > 0, ${toks})[1], ''),
    nullIf(arrayFilter(t -> t != '' AND NOT match(t, ${H.sqlStr(GENERIC_COMPONENT_RE)}), ${toks})[1], ''),
    '(unlabelled)'
  )`;
}

// ─── Registry helpers ────────────────────────────────────────────────────────

/**
 * Registry route rules written the way runtime pathnames are normalised:
 * `[id]` style segments become `:id`, so `/shopping-lists/[id]` matches the
 * normalised `/shopping-lists/:id`. Longest first, like SCREEN_RULES.
 */
function routeRules(registry) {
  return H.sortedScreenRules(registry)
    .map(([prefix, feature]) => [prefix.replace(/\[[^\]]+\]/g, ':id'), feature])
    .sort((a, b) => b[0].length - a[0].length);
}

/**
 * The registered route a (normalised) screen name falls under (longest wins,
 * same order as screenExpr) or '' when no rule matches. Lets "routes nobody
 * opened" assign each seen screen to exactly one route.
 */
function screenPrefixExpr(registry, snExpr) {
  const parts = [];
  for (const [prefix] of routeRules(registry)) {
    parts.push(`${H.screenRuleCondition(prefix, snExpr)}, ${H.sqlStr(prefix)}`);
  }
  parts.push(H.sqlStr(''));
  return `multiIf(\n    ${parts.join(',\n    ')}\n  )`;
}

/** Registered routes minus the ones the registry marks as ignored (dev / +html). */
function registeredRoutes(registry) {
  const ignored = new Set(registry.screensIgnored || []);
  return routeRules(registry).filter(([prefix]) => !ignored.has(prefix));
}

// ─── Shared fragments ────────────────────────────────────────────────────────

const SESSION_ID = 'toString(properties.$session_id)';

/** Events that carry no user intent, so they must not stretch a session. */
const NON_ACTIVITY_EVENTS = [
  '$set',
  '$identify',
  '$create_alias',
  '$feature_flag_called',
  '$groupidentify',
  'Application Installed',
  'Application Updated',
];

/** Custom app events only: no `$`-events, no SDK `Application …` lifecycle. */
const CUSTOM_EVENT_SQL = "(not startsWith(event, '$') AND not startsWith(event, 'Application '))";

const SCREEN_NAME = 'properties.$screen_name';

const win = (days) => `timestamp >= now() - INTERVAL ${days} DAY`;

// ─── A. Where they spend time ────────────────────────────────────────────────

/**
 * Per-screen time. Duration of a `$screen` row = time to the NEXT `$screen` or
 * `Application Backgrounded` in the same `$session_id`, capped at 10 minutes.
 * The last row of a session has no successor and is dropped rather than
 * guessed. Sessions that carry client `screen_time` events use those instead
 * (measured beats derived), so nothing is counted twice once the OTA lands.
 */
function timeOnScreenSql({ notInternal, days = 14 }) {
  const norm = normalizeScreenSql(SCREEN_NAME);
  const normShown = normalizeScreenSql('properties.screen');
  return `
WITH
measured_sessions AS (
  SELECT DISTINCT ${SESSION_ID} AS sid
  FROM events
  WHERE event = 'screen_time' AND ${win(days)} AND ${SESSION_ID} != ''
),
seq AS (
  SELECT
    person_id AS pid,
    ${SESSION_ID} AS sid,
    timestamp AS ts,
    event AS ev,
    ${norm} AS screen
  FROM events
  WHERE ${win(days)}
    AND event IN ('$screen', 'Application Backgrounded')
    AND ${SESSION_ID} != ''
    AND ${notInternal}
),
nxt AS (
  SELECT
    pid, sid, ts, ev, screen,
    leadInFrame(ts) OVER (PARTITION BY sid ORDER BY ts ROWS BETWEEN CURRENT ROW AND UNBOUNDED FOLLOWING) AS next_ts
  FROM seq
),
derived AS (
  SELECT
    pid,
    screen,
    least((toUnixTimestamp64Milli(next_ts) - toUnixTimestamp64Milli(ts)) / 1000.0, 600) AS secs
  FROM nxt
  WHERE ev = '$screen'
    AND next_ts > ts
    AND sid NOT IN (SELECT sid FROM measured_sessions)
),
measured AS (
  SELECT
    person_id AS pid,
    ${normShown} AS screen,
    least(toFloat(properties.duration_ms) / 1000.0, 600) AS secs
  FROM events
  WHERE event = 'screen_time' AND ${win(days)} AND ${notInternal}
),
rows AS (
  SELECT pid, screen, secs FROM derived
  UNION ALL
  SELECT pid, screen, secs FROM measured WHERE secs > 0
)
SELECT
  screen,
  uniq(pid) AS users,
  count() AS views,
  round(sum(secs) / 60.0, 1) AS total_minutes,
  round(median(secs), 1) AS median_seconds_per_view,
  round(100.0 * sum(secs) / nullif((SELECT sum(secs) FROM rows), 0), 1) AS pct_of_total_time
FROM rows
GROUP BY screen
ORDER BY total_minutes DESC
LIMIT 40`.trim();
}

/**
 * Sessions in four rolling 7-day windows (row 0 = last 7 days). A session is a
 * `$session_id` with at least two real events; its length is last minus first
 * event. Rolling windows rather than calendar weeks, so week-over-week is
 * always seven days against seven days.
 */
function sessionsByWeekSql({ notInternal }) {
  const skip = H.sqlArray(NON_ACTIVITY_EVENTS);
  return `
WITH sess AS (
  SELECT
    ${SESSION_ID} AS sid,
    argMin(person_id, timestamp) AS pid,
    min(timestamp) AS s,
    max(timestamp) AS e,
    count() AS n
  FROM events
  WHERE ${win(28)}
    AND ${SESSION_ID} != ''
    AND event NOT IN ${skip}
    AND ${notInternal}
  GROUP BY sid
  HAVING n >= 2
),
bucketed AS (
  SELECT
    pid,
    intDiv(dateDiff('second', s, now()), 7 * 86400) AS weeks_ago,
    dateDiff('second', s, e) AS secs
  FROM sess
)
SELECT
  weeks_ago,
  multiIf(weeks_ago = 0, 'last 7 days', weeks_ago = 1, '7-14 days ago', weeks_ago = 2, '14-21 days ago', '21-28 days ago') AS period,
  uniq(pid) AS active_users,
  count() AS sessions,
  round(count() / nullif(uniq(pid), 0), 2) AS sessions_per_user,
  round(median(secs) / 60.0, 2) AS median_session_minutes
FROM bucketed
WHERE weeks_ago < 4
GROUP BY weeks_ago
ORDER BY weeks_ago ASC`.trim();
}

/**
 * Active users (custom event or `$screen`): last 7 days, the 7 before, and the
 * last 30 days (the base the reach percentages use).
 */
function headlineSql({ notInternal }) {
  return `
SELECT
  uniqIf(person_id, timestamp >= now() - INTERVAL 7 DAY) AS active_users_7d,
  uniqIf(person_id, timestamp >= now() - INTERVAL 14 DAY AND timestamp < now() - INTERVAL 7 DAY) AS active_users_prev_7d,
  uniq(person_id) AS active_users_30d
FROM events
WHERE ${win(30)}
  AND ${H.baseEventFilterSql()}
  AND event NOT IN ${H.sqlArray(NON_ACTIVITY_EVENTS)}
  AND ${notInternal}`.trim();
}

/**
 * Active people per region (GB / NG / US / other) in four rolling 7-day
 * windows (row 0 = last 7 days). A person counts once per window, in the
 * country most of their events came from that week.
 */
function regionByWeekSql({ notInternal }) {
  return `
WITH pw AS (
  SELECT
    person_id AS pid,
    intDiv(dateDiff('second', timestamp, now()), 7 * 86400) AS weeks_ago,
    topK(1)(${H.regionExpr()})[1] AS region
  FROM events
  WHERE ${win(28)}
    AND ${H.baseEventFilterSql()}
    AND event NOT IN ${H.sqlArray(NON_ACTIVITY_EVENTS)}
    AND ${notInternal}
  GROUP BY pid, weeks_ago
)
SELECT weeks_ago, region, uniq(pid) AS people
FROM pw
WHERE weeks_ago < 4
GROUP BY weeks_ago, region
ORDER BY weeks_ago ASC, region ASC`.trim();
}

/**
 * How many store test devices (H.storeTestDeviceSql) the digest left out:
 * last 7 days and the 7 before, among app persons that are not internal.
 */
function storeTestDevicesSql() {
  return `
SELECT
  uniqIf(person_id, timestamp >= now() - INTERVAL 7 DAY) AS test_devices_7d,
  uniqIf(person_id, timestamp >= now() - INTERVAL 14 DAY AND timestamp < now() - INTERVAL 7 DAY) AS test_devices_prev_7d
FROM events
WHERE ${win(14)}
  AND ${H.appSql()}
  AND ${H.notInternalSql()}
  AND ${H.storeTestDeviceSql()}`.trim();
}

// ─── B. What they do ─────────────────────────────────────────────────────────

/** Top screens by unique users, last 14 days vs the 14 before, one pass. */
function topScreensSql({ notInternal }) {
  const norm = normalizeScreenSql(SCREEN_NAME);
  return `
WITH v AS (
  SELECT person_id AS pid, timestamp AS ts, ${norm} AS screen
  FROM events
  WHERE event = '$screen' AND ${win(28)} AND ${notInternal}
)
SELECT
  screen,
  uniqIf(pid, ts >= now() - INTERVAL 14 DAY) AS users,
  countIf(ts >= now() - INTERVAL 14 DAY) AS views,
  uniqIf(pid, ts < now() - INTERVAL 14 DAY) AS users_prev_14d,
  uniqIf(pid, ts >= now() - INTERVAL 14 DAY) - uniqIf(pid, ts < now() - INTERVAL 14 DAY) AS delta,
  round(100.0 * (uniqIf(pid, ts >= now() - INTERVAL 14 DAY) - uniqIf(pid, ts < now() - INTERVAL 14 DAY)) / nullif(uniqIf(pid, ts < now() - INTERVAL 14 DAY), 0), 0) AS delta_pct
FROM v
GROUP BY screen
HAVING users > 0
ORDER BY users DESC, views DESC
LIMIT 40`.trim();
}

/** Top custom events by unique users (14d vs prior 14d) with their feature and area. */
function topEventsSql({ registry, notInternal }) {
  const feature = H.featureExpr(registry);
  return `
WITH ev AS (
  SELECT
    person_id AS pid,
    timestamp AS ts,
    event AS name,
    ${feature} AS feature
  FROM events
  WHERE ${win(28)} AND ${CUSTOM_EVENT_SQL} AND ${notInternal}
),
agg AS (
  SELECT
    name AS event,
    argMax(feature, ts) AS feature,
    uniqIf(pid, ts >= now() - INTERVAL 14 DAY) AS users,
    countIf(ts >= now() - INTERVAL 14 DAY) AS events,
    uniqIf(pid, ts < now() - INTERVAL 14 DAY) AS users_prev_14d
  FROM ev
  GROUP BY name
)
SELECT
  event,
  feature,
  ${H.areaExpr(registry, 'feature')} AS area,
  users,
  events,
  round(events / nullif(users, 0), 1) AS events_per_user,
  users_prev_14d
FROM agg
WHERE users > 0
ORDER BY users DESC, events DESC
LIMIT 50`.trim();
}

// ─── C. What they click ──────────────────────────────────────────────────────

function tapsCte(notInternal, days = 14) {
  return `taps AS (
  SELECT
    person_id AS pid,
    timestamp AS ts,
    ${normalizeScreenSql(SCREEN_NAME)} AS screen,
    ${elementLabelSql('elements_chain')} AS label
  FROM events
  WHERE event = '$autocapture' AND ${win(days)} AND ${notInternal}
)`;
}

/** Tap hotspots: screen x element -> taps and people. */
function tapHotspotsSql({ notInternal }) {
  return `
WITH ${tapsCte(notInternal)}
SELECT
  screen,
  label AS element,
  count() AS taps,
  uniq(pid) AS users,
  round(count() / nullif(uniq(pid), 0), 1) AS taps_per_user
FROM taps
GROUP BY screen, label
ORDER BY taps DESC
LIMIT 60`.trim();
}

/**
 * Rage taps: three or more taps by one person on the same screen + element
 * within two seconds. A tap is "in a burst" when the tap two places earlier in
 * that person's run of taps was <= 2s ago; a burst is counted once, at the tap
 * where the run starts, so five rapid taps are one burst, not three.
 */
function rageTapsSql({ notInternal }) {
  const part = 'PARTITION BY pid, screen, label ORDER BY ts';
  return `
WITH ${tapsCte(notInternal)},
lagged AS (
  SELECT
    pid, screen, label, ts,
    lagInFrame(ts, 2) OVER (${part} ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS ts_two_back
  FROM taps
),
flagged AS (
  SELECT
    pid, screen, label, ts,
    if(toUnixTimestamp64Milli(ts) - toUnixTimestamp64Milli(ts_two_back) <= 2000, 1, 0) AS in_burst
  FROM lagged
),
marked AS (
  SELECT
    pid, screen, label, ts, in_burst,
    lagInFrame(in_burst, 1) OVER (${part} ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS prev_in_burst
  FROM flagged
)
SELECT
  screen,
  label AS element,
  countIf(in_burst = 1 AND prev_in_burst = 0) AS bursts,
  uniqIf(pid, in_burst = 1) AS people
FROM marked
GROUP BY screen, label
HAVING bursts > 0
ORDER BY people DESC, bursts DESC
LIMIT 40`.trim();
}

/** Taps per screen view: where people tap most / least each visit. */
function tapsPerViewSql({ notInternal }) {
  const norm = normalizeScreenSql(SCREEN_NAME);
  return `
SELECT
  screen,
  uniqIf(pid, event = '$screen') AS users,
  countIf(event = '$screen') AS views,
  countIf(event = '$autocapture') AS taps,
  round(countIf(event = '$autocapture') / nullif(countIf(event = '$screen'), 0), 1) AS taps_per_view
FROM (
  SELECT person_id AS pid, event, ${norm} AS screen
  FROM events
  WHERE event IN ('$screen', '$autocapture') AND ${win(14)} AND ${notInternal}
)
GROUP BY screen
HAVING views >= 3
ORDER BY taps_per_view DESC
LIMIT 40`.trim();
}

// ─── D. What they don't do ───────────────────────────────────────────────────

/**
 * Registry features under 5% of active users (zero included): the shared
 * feature-reach SQL, filtered. Same numbers as the reach dashboard.
 */
function unusedFeaturesSql({ registry, notInternal, days = 30 }) {
  return `
SELECT *
FROM (
${H.featureReachSql(registry, notInternal, days)}
)
WHERE pct_of_active_users < 5 OR pct_of_active_users IS NULL
ORDER BY pct_of_active_users ASC, unique_users ASC`.trim();
}

/**
 * When each feature was first seen (any real person, last year), so a low
 * reach can be told from "shipped last week". Kept separate from the reach SQL
 * because joining the two overruns PostHog's query time limit. Groups by
 * (event, screen) first, then maps to features, so it stays cheap.
 */
function firstSeenByFeatureSql({ registry, notInternal }) {
  return `
SELECT
  feature,
  dateDiff('day', min(first_ts), now()) AS days_since_first_seen
FROM (
  SELECT
    coalesce(
      nullIf(${H.eventExpr(registry)}, ''),
      nullIf(if(event = '$screen', ${H.screenExpr(registry, 'sn')}, ''), ''),
      'other'
    ) AS feature,
    first_ts
  FROM (
    SELECT
      event,
      if(event = '$screen', coalesce(toString(properties.$screen_name), ''), '') AS sn,
      min(timestamp) AS first_ts
    FROM events
    WHERE ${win(365)} AND ${H.baseEventFilterSql()} AND ${notInternal}
    GROUP BY event, sn
  )
)
GROUP BY feature
ORDER BY days_since_first_seen DESC`.trim();
}

/**
 * Onboarding step drop-off. Step order differs by flow_version (the same step
 * has a different `index` in v5 and v6), so rows are per flow_version, ordered
 * by average index. pct is of the people who saw ANY step of that flow.
 * `onboarding_completed` carries no flow_version, so it is one all-flows row.
 */
function onboardingStepsSql({ notInternal }) {
  return `
WITH firsts AS (
  SELECT
    person_id AS pid,
    coalesce(nullIf(toString(properties.flow_version), ''), '(unknown)') AS flow,
    coalesce(toString(properties.step), '(unknown)') AS step,
    min(timestamp) AS first_ts
  FROM events
  WHERE event = 'onboarding_step_viewed' AND ${win(30)} AND ${notInternal}
  GROUP BY pid, flow, step
),
ranked AS (
  SELECT
    pid, flow, step,
    row_number() OVER (PARTITION BY pid, flow ORDER BY first_ts ASC) AS pos
  FROM firsts
),
entrants AS (
  SELECT flow, uniq(pid) AS n FROM firsts GROUP BY flow
),
by_step AS (
  SELECT
    r.flow AS flow_version,
    r.step AS step,
    round(avg(r.pos), 1) AS typical_position,
    uniq(r.pid) AS users,
    round(100.0 * uniq(r.pid) / nullif(any(e.n), 0), 0) AS pct_of_flow_entrants
  FROM ranked AS r
  LEFT JOIN entrants AS e ON e.flow = r.flow
  GROUP BY r.flow, r.step
)
SELECT flow_version, step, typical_position, users, pct_of_flow_entrants
FROM (
  SELECT * FROM by_step
  UNION ALL
  SELECT
    '(all flows)' AS flow_version,
    'onboarding_completed' AS step,
    999.0 AS typical_position,
    uniq(person_id) AS users,
    round(100.0 * uniq(person_id) / nullif((SELECT uniq(pid) FROM firsts), 0), 0) AS pct_of_flow_entrants
  FROM events
  WHERE event = 'onboarding_completed' AND ${win(30)} AND ${notInternal}
)
ORDER BY flow_version ASC, typical_position ASC`.trim();
}

/** Registered routes with no real view in 30 days. */
function unusedRoutesSql({ registry, notInternal }) {
  const routes = registeredRoutes(registry);
  const tuples = routes.map(([p, f]) => `(${H.sqlStr(p)}, ${H.sqlStr(f)})`).join(', ');
  return `
WITH
screens AS (
  SELECT person_id AS pid, ${normalizeScreenSql(SCREEN_NAME)} AS sn
  FROM events
  WHERE event = '$screen' AND ${win(30)} AND ${notInternal}
),
seen AS (
  SELECT
    ${screenPrefixExpr(registry, 'sn')} AS route,
    uniq(pid) AS users,
    count() AS views
  FROM screens
  GROUP BY route
),
routes AS (
  SELECT tupleElement(t, 1) AS route, tupleElement(t, 2) AS feature
  FROM (SELECT arrayJoin([${tuples}]) AS t)
)
SELECT
  r.route AS route,
  r.feature AS feature,
  ${H.areaExpr(registry, 'r.feature')} AS area,
  coalesce(s.views, 0) AS views_30d
FROM routes AS r
LEFT JOIN seen AS s ON s.route = r.route
WHERE coalesce(s.views, 0) = 0
ORDER BY area ASC, route ASC
LIMIT 150`.trim();
}

// ─── E. What helps ───────────────────────────────────────────────────────────

/**
 * Week-1 feature use vs coming back, against the everyone baseline. Reuses the
 * existing "Retention by first-week feature" SQL (passed in) and adds
 * vs_baseline = returned_pct / baseline returned_pct.
 */
function firstWeekLiftSql({ retentionSql }) {
  return `
SELECT
  feature,
  users,
  returned_pct,
  round(returned_pct / nullif(max(if(feature = 'ALL', returned_pct, 0)) OVER (), 0), 2) AS vs_baseline
FROM (
${retentionSql}
)
ORDER BY users DESC`.trim();
}

/**
 * Push / email / link -> app. Empty until the attribution events ship in an
 * OTA. `followed` = people who did any custom event within 30 minutes of the
 * open. The open events themselves (and screen_time) are not "an action".
 */
function touchpointsSql({ notInternal }) {
  const opens = ['notification_opened', 'deep_link_opened'];
  const notAction = H.sqlArray([...opens, 'screen_time']);
  return `
WITH
opens AS (
  SELECT
    person_id AS pid,
    timestamp AS ts,
    if(event = 'notification_opened', 'push', 'link') AS channel,
    coalesce(
      nullIf(toString(properties.touch_key), ''),
      nullIf(toString(properties.utm_campaign), ''),
      nullIf(toString(properties.kind), ''),
      '(no key)'
    ) AS touch
  FROM events
  WHERE event IN ${H.sqlArray(opens)} AND ${win(28)} AND ${notInternal}
),
acts AS (
  SELECT person_id AS pid, groupArray(toUnixTimestamp(timestamp)) AS tss
  FROM events
  WHERE ${win(28)} AND ${CUSTOM_EVENT_SQL} AND event NOT IN ${notAction} AND ${notInternal}
  GROUP BY person_id
)
SELECT
  o.channel AS channel,
  o.touch AS touch,
  count() AS opens,
  uniq(o.pid) AS people,
  uniqIf(o.pid, arrayExists(t -> t > toUnixTimestamp(o.ts) AND t <= toUnixTimestamp(o.ts) + 1800, a.tss)) AS did_something_within_30m,
  round(100.0 * uniqIf(o.pid, arrayExists(t -> t > toUnixTimestamp(o.ts) AND t <= toUnixTimestamp(o.ts) + 1800, a.tss)) / nullif(uniq(o.pid), 0), 0) AS pct_followed
FROM opens AS o
LEFT JOIN acts AS a ON a.pid = o.pid
GROUP BY o.channel, o.touch
ORDER BY opens DESC
LIMIT 40`.trim();
}

// ─── F. What's not helping ───────────────────────────────────────────────────

/**
 * Exit screens: of sessions that saw a screen, what share ENDED on X versus
 * X's share of all views. ratio >= 2 means people leave from here twice as
 * often as their traffic would predict.
 */
function exitScreensSql({ notInternal }) {
  const norm = normalizeScreenSql(SCREEN_NAME);
  return `
WITH s AS (
  SELECT ${SESSION_ID} AS sid, person_id AS pid, timestamp AS ts, ${norm} AS screen
  FROM events
  WHERE event = '$screen' AND ${win(14)} AND ${SESSION_ID} != '' AND ${notInternal}
),
last_screen AS (
  SELECT sid, argMax(screen, ts) AS screen FROM s GROUP BY sid
),
exits AS (
  SELECT screen, count() AS sessions_ended FROM last_screen GROUP BY screen
),
views AS (
  SELECT screen, count() AS views, uniq(pid) AS users FROM s GROUP BY screen
),
tot AS (
  SELECT count() AS all_views, uniq(sid) AS all_sessions FROM s
)
SELECT
  v.screen AS screen,
  v.users AS users,
  v.views AS views,
  coalesce(x.sessions_ended, 0) AS sessions_ended_here,
  round(100.0 * coalesce(x.sessions_ended, 0) / nullif(t.all_sessions, 0), 1) AS pct_of_exits,
  round(100.0 * v.views / nullif(t.all_views, 0), 1) AS pct_of_views,
  round((coalesce(x.sessions_ended, 0) / nullif(t.all_sessions, 0)) / nullif(v.views / t.all_views, 0), 2) AS exit_ratio
FROM views AS v
LEFT JOIN exits AS x ON x.screen = v.screen
CROSS JOIN tot AS t
ORDER BY sessions_ended_here DESC, views DESC
LIMIT 30`.trim();
}

/** Per feature: people who used it on exactly one day in 30d vs two or more. */
function oneAndDoneSql({ registry, notInternal }) {
  return `
WITH
ev AS (
  SELECT
    person_id AS pid,
    toDate(timestamp) AS d,
    ${H.featureExpr(registry)} AS feature
  FROM events
  WHERE ${win(30)}
    AND (${CUSTOM_EVENT_SQL} OR event = '$screen')
    AND ${notInternal}
),
per AS (
  SELECT feature, pid, uniq(d) AS days FROM ev GROUP BY feature, pid
),
active AS (SELECT uniq(pid) AS n FROM ev)
SELECT
  feature,
  ${H.areaExpr(registry, 'feature')} AS area,
  count() AS users,
  countIf(days = 1) AS one_day_users,
  countIf(days >= 2) AS repeat_users,
  round(100.0 * countIf(days = 1) / nullif(count(), 0), 0) AS pct_one_and_done,
  round(100.0 * count() / nullif((SELECT n FROM active), 0), 1) AS pct_of_active_users
FROM per
WHERE feature != 'other'
GROUP BY feature
ORDER BY users DESC`.trim();
}


// ─── The dashboard plan ──────────────────────────────────────────────────────

/** PostHog rejects insight descriptions over 400 characters. */
const MAX_DESCRIPTION = 400;

const LAUNCH_DASHBOARD_NAME = 'Launch — what students do (start here)';

/**
 * Ordered tiles for the launch dashboard: a markdown text tile heading each of
 * the owner's six questions, then that question's insights. `hogql` insights
 * are wrapped as table tiles by setup.mjs. Text tiles are matched on re-run by
 * their first line, so keep those stable.
 */
function launchDashboardPlan({ registry, notInternal }) {
  const p = { registry, notInternal };
  return {
    key: 'launch',
    name: LAUNCH_DASHBOARD_NAME,
    description:
      'Six questions about what students do in the app: where they spend time, what they do, what they tap, what they skip, what helps, what is not helping. Read top to bottom. Real people in the app only: internal accounts, store test devices, development builds and the web Lab excluded.',
    pinned: true,
    items: [
      {
        text:
          '## A. Where do they spend their time?\nMinutes per screen, and how long sessions last. Screen time is measured by the app once the next release ships; until then it is worked out from the gap between screen views (capped at 10 minutes).',
      },
      {
        name: 'Launch · Time on screen (14d)',
        description:
          'Per screen, last 14 days: people, views, total minutes, median seconds per view, share of all time. A view lasts until the next screen or the app going to background (cap 10 min; a session\'s last view is dropped). Ids in paths show as :id. Uses the app\'s own screen_time event when present.',
        hogql: timeOnScreenSql(p),
      },
      {
        name: 'Launch · Sessions per week (last 4 weeks)',
        description:
          'Four rolling 7-day windows, newest first: active people, sessions, sessions per person, median session minutes. A session is one app session with at least two real events; its length is first to last event. Row 0 is the last 7 days.',
        hogql: sessionsByWeekSql(p),
      },
      {
        text:
          '## B. What do they do?\nThe screens and actions people actually reach, this fortnight against the one before.',
      },
      {
        name: 'Launch · Top screens by people (14d vs prior 14d)',
        description:
          'Screens ranked by unique people, last 14 days against the 14 before, with the change. Ids in paths show as :id. Small counts swing a lot: a drop of 3 people is not a trend.',
        hogql: topScreensSql(p),
      },
      {
        name: 'Launch · Top events by people (14d)',
        description:
          'Custom app events ranked by unique people in the last 14 days, with the feature and area each maps to and the previous 14 days for comparison. Excludes system events (screen views, taps, app open / close).',
        hogql: topEventsSql(p),
      },
      {
        text:
          '## C. What do they tap?\nTap hotspots, frustrated tapping, and how busy each screen is. Taps are named by a label the app sets (like tab.home) once the next release ships; until then by the component that was tapped.',
      },
      {
        name: 'Launch · Tap hotspots (14d)',
        description:
          'Screen by element: taps, people, taps per person, last 14 days. The element is the app\'s tap label (tab.home, paywall.purchase) when present, else the nearest meaningful component name; (unlabelled) means only layout components were in the chain.',
        hogql: tapHotspotsSql(p),
      },
      {
        name: 'Launch · Rage taps (14d)',
        description:
          'Bursts of 3 or more taps by one person on the same screen and element within 2 seconds, last 14 days: burst count and people. Five fast taps count as one burst. People is the number to watch; one person can make many bursts.',
        hogql: rageTapsSql(p),
      },
      {
        name: 'Launch · Taps per screen view (14d)',
        description:
          'Per screen with at least 3 views, last 14 days: taps divided by views. High = busy or confusing screen; low = people look and leave. Onboarding and forms naturally run high, so compare like with like.',
        hogql: tapsPerViewSql(p),
      },
      {
        text:
          '## D. What do they not do?\nFeatures nobody reaches, where onboarding loses people, and screens nobody opens.',
      },
      {
        name: 'Launch · Features under 5% of active users (30d)',
        description:
          'Registry features reached by fewer than 5% of active people in 30 days, zero included, with the previous 30 days. Same numbers as the reach dashboard. A feature shipped this month has not had time to be found: check its age before cutting.',
        hogql: unusedFeaturesSql(p),
      },
      {
        name: 'Launch · Onboarding step drop-off (30d)',
        description:
          'People who saw each onboarding step, per flow version, in the order people meet them, as a share of everyone who saw any step of that flow. The last row counts onboarding_completed across all flows. Steps branch, so a step below 100% is not automatically a drop.',
        hogql: onboardingStepsSql(p),
      },
      {
        name: 'Launch · Registered screens nobody opened (30d)',
        description:
          'Routes in the feature registry with zero real screen views in 30 days (internal accounts, store test devices and dev builds excluded). Each seen screen counts toward its longest matching route. Some are deep links or flows reached only from a push or email.',
        hogql: unusedRoutesSql(p),
      },
      {
        text:
          '## E. What helps?\nWhat people did early that came back, and whether messages bring people into the app.',
      },
      {
        name: 'Launch · Week-1 feature use vs coming back',
        description:
          'People first seen 14-60 days ago: per feature used in their first 7 days, how many came back in days 8-30, against the everyone baseline (ALL). vs_baseline 2 = twice as likely to return. Not cause and effect, and small groups mislead.',
        hogql: firstWeekLiftSql({ retentionSql: H.retentionByFirstFeatureSql(registry, notInternal) }),
      },
      {
        name: 'Launch · Push, email and links to app (28d)',
        description:
          'Notification taps and link opens by touch key / campaign, with how many people did anything within 30 minutes. Nearly empty until the release with notification_opened / deep_link_opened attribution ships to phones; that is expected, not broken.',
        hogql: touchpointsSql(p),
      },
      {
        text:
          '## F. What is not helping?\nWhere sessions end, and features people try once and drop.',
      },
      {
        name: 'Launch · Exit screens (14d)',
        description:
          'Per screen: share of sessions that END here vs its share of all views. exit_ratio 2 = people leave from here twice as often as its traffic predicts. A last screen is not always a problem (a finished task), and small counts are noisy.',
        hogql: exitScreensSql(p),
      },
      {
        name: 'Launch · One-and-done features (30d)',
        description:
          'Per feature, last 30 days: people who used it on exactly one day vs on two or more, and reach. High reach with a high one-and-done share means people find it, try it, and do not return. Onboarding and sign-in are one-and-done by design.',
        hogql: oneAndDoneSql(p),
      },
    ],
  };
}

module.exports = {
  MAX_DESCRIPTION,
  LAUNCH_DASHBOARD_NAME,
  launchDashboardPlan,
  UUID_PATTERN,
  PH_LABEL_RE,
  GENERIC_COMPONENT_RE,
  NON_ACTIVITY_EVENTS,
  normalizeScreenSql,
  normalizeScreen,
  elementLabelFromChain,
  elementLabelSql,
  routeRules,
  screenPrefixExpr,
  registeredRoutes,
  timeOnScreenSql,
  sessionsByWeekSql,
  headlineSql,
  regionByWeekSql,
  storeTestDevicesSql,
  topScreensSql,
  topEventsSql,
  tapHotspotsSql,
  rageTapsSql,
  tapsPerViewSql,
  unusedFeaturesSql,
  firstSeenByFeatureSql,
  onboardingStepsSql,
  unusedRoutesSql,
  firstWeekLiftSql,
  touchpointsSql,
  exitScreensSql,
  oneAndDoneSql,
};
