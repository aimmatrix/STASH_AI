#!/usr/bin/env node
/**
 * Idempotent PostHog setup for Stash AI feature-usage monitoring.
 *
 *   node scripts/posthog/setup.mjs [--dry-run|--verify|--report]
 *
 * Creates/updates three dashboards and their insights so the founder can see
 * which features users actually use — and which nobody touches. Everything is
 * matched by exact name, so re-running is safe: existing dashboards are reused
 * and existing insights are PATCHed in place.
 *
 * `--verify` and `--report` are READ-ONLY: they never create or PATCH anything,
 * they only POST to the query endpoint.
 *
 * The feature mapping is generated from lib/analyticsFeatures.json at runtime
 * (see lib.cjs `featureExpr`), so the HogQL also resolves HISTORICAL events
 * that were sent before the client started stamping `feature` / `feature_area`.
 *
 * Needs POSTHOG_PERSONAL_API_KEY (env, or .env at the repo root).
 */

import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const H = require('./lib.cjs');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');

// ─── Config ──────────────────────────────────────────────────────────────────

const HOST = (process.env.POSTHOG_HOST || 'https://eu.posthog.com').replace(/\/+$/, '');
const PROJECT_ID = process.env.POSTHOG_PROJECT_ID || '156279';
const API_KEY = H.readEnvValue('POSTHOG_PERSONAL_API_KEY', REPO_ROOT);

const MODE = (() => {
  const args = process.argv.slice(2);
  if (args.includes('--dry-run')) return 'dry-run';
  if (args.includes('--report')) return 'report';
  if (args.includes('--verify')) return 'verify';
  return 'apply';
})();

const registry = H.loadRegistry(REPO_ROOT);
const SOLON_CHARACTERS = H.loadSolonCharacters(REPO_ROOT);
const FEATURE = H.featureExpr(registry);
const AREA_OF_FEATURE = (expr) => H.areaExpr(registry, expr);
const FEATURE_LIST = H.featureListArray(registry);
const NOT_INTERNAL = H.notInternalSql();
const BASE_EVENTS = H.baseEventFilterSql();

// ─── HTTP ────────────────────────────────────────────────────────────────────

const api = (suffix) => `${HOST}/api/projects/${PROJECT_ID}${suffix}`;

async function request(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON body — surfaced verbatim below */
  }
  if (!res.ok) {
    throw new Error(
      `${method} ${url.replace(HOST, '')} → ${res.status} ${res.statusText}\n${text.slice(0, 2000)}`,
    );
  }
  return json;
}

/** Follow `next` links until exhausted. */
async function getAll(url) {
  const results = [];
  let next = url;
  while (next) {
    const page = await request('GET', next);
    if (Array.isArray(page?.results)) results.push(...page.results);
    next = page?.next || null;
  }
  return results;
}

async function runHogQL(query) {
  const out = await request('POST', api('/query/'), {
    query: { kind: 'HogQLQuery', query },
  });
  return {
    columns: out?.columns || [],
    results: out?.results || [],
  };
}

// ─── HogQL builders ──────────────────────────────────────────────────────────

/**
 * Shared body for the feature-reach table: one row per registry feature (even
 * at zero users), current vs previous 30 days.
 */
function featureReachBody() {
  return `
WITH
feature_list AS (
  SELECT arrayJoin(${FEATURE_LIST}) AS feature
),
ev AS (
  SELECT
    person_id AS pid,
    timestamp AS ts,
    ${FEATURE} AS feature
  FROM events
  WHERE timestamp >= now() - INTERVAL 60 DAY
    AND ${BASE_EVENTS}
    AND ${NOT_INTERNAL}
),
cur AS (
  SELECT feature, uniq(pid) AS unique_users, count() AS events
  FROM ev
  WHERE ts >= now() - INTERVAL 30 DAY
  GROUP BY feature
),
prev AS (
  SELECT feature, uniq(pid) AS unique_users
  FROM ev
  WHERE ts >= now() - INTERVAL 60 DAY AND ts < now() - INTERVAL 30 DAY
  GROUP BY feature
),
active AS (
  SELECT uniq(pid) AS active_users
  FROM ev
  WHERE ts >= now() - INTERVAL 30 DAY
)
SELECT
  f.feature AS feature,
  ${AREA_OF_FEATURE('f.feature')} AS area,
  coalesce(c.unique_users, 0) AS unique_users,
  round(100.0 * coalesce(c.unique_users, 0) / nullif(a.active_users, 0), 1) AS pct_of_active_users,
  round(coalesce(c.events, 0) / nullif(coalesce(c.unique_users, 0), 0), 1) AS events_per_user,
  coalesce(p.unique_users, 0) AS unique_users_prev_30d,
  coalesce(c.unique_users, 0) - coalesce(p.unique_users, 0) AS delta
FROM feature_list AS f
LEFT JOIN cur AS c ON c.feature = f.feature
LEFT JOIN prev AS p ON p.feature = f.feature
CROSS JOIN active AS a`.trim();
}

const Q = {
  featureReach: () => `${featureReachBody()}\nORDER BY unique_users DESC`,

  lowReach: () =>
    `SELECT *\nFROM (\n${featureReachBody()}\n)\nWHERE pct_of_active_users < 5 OR pct_of_active_users IS NULL\nORDER BY pct_of_active_users ASC, unique_users ASC`,

  screenReach: () =>
    `
SELECT
  coalesce(toString(properties.$screen_name), '(none)') AS screen,
  uniq(person_id) AS unique_users,
  count() AS views,
  round(count() / nullif(uniq(person_id), 0), 1) AS views_per_user
FROM events
WHERE event = '$screen'
  AND timestamp >= now() - INTERVAL 30 DAY
  AND ${NOT_INTERNAL}
GROUP BY screen
ORDER BY unique_users DESC
LIMIT 100`.trim(),

  areaReach: () =>
    `
WITH ev AS (
  SELECT
    person_id AS pid,
    ${AREA_OF_FEATURE(FEATURE)} AS area
  FROM events
  WHERE timestamp >= now() - INTERVAL 30 DAY
    AND ${BASE_EVENTS}
    AND ${NOT_INTERNAL}
),
active AS (SELECT uniq(pid) AS active_users FROM ev)
SELECT
  ev.area AS area,
  uniq(ev.pid) AS unique_users,
  round(100.0 * uniq(ev.pid) / nullif(max(a.active_users), 0), 1) AS pct_of_active_users
FROM ev
CROSS JOIN active AS a
GROUP BY area
ORDER BY unique_users DESC`.trim(),

  /**
   * One row per Solon character, ALWAYS -- the list comes from
   * lib/solonCharacter.ts via arrayJoin, so a character nobody has ever
   * picked still appears, at zero. That zero row is the point of the tile:
   * `solon_character_set` alone can only show what WAS chosen.
   *
   * `picks` counts people, not events, so one person flipping between three
   * characters cannot look like three converts. `currently_on` is the last
   * character each person set, which is the closest thing to a live install
   * base -- profiles.solon_character cannot answer this, because its
   * 'solon' DEFAULT makes "chose Solon" and "never opened the picker"
   * the same value.
   */
  solonCharacterPicks: () =>
    `
WITH picks AS (
  SELECT
    person_id AS pid,
    coalesce(toString(properties.character), '(unset)') AS character,
    timestamp AS ts
  FROM events
  WHERE event = 'solon_character_set'
    AND timestamp >= now() - INTERVAL 90 DAY
    AND ${NOT_INTERNAL}
),
agg AS (
  SELECT character, uniq(pid) AS picked_by_users, count() AS pick_events
  FROM picks GROUP BY character
),
latest AS (SELECT pid, argMax(character, ts) AS character FROM picks GROUP BY pid),
live AS (SELECT character, uniq(pid) AS currently_on FROM latest GROUP BY character),
openers AS (
  SELECT uniq(person_id) AS users
  FROM events
  WHERE event = 'solon_character_picker_opened'
    AND timestamp >= now() - INTERVAL 90 DAY
    AND ${NOT_INTERNAL}
)
SELECT
  c.character AS character,
  coalesce(a.picked_by_users, 0) AS picked_by_users,
  coalesce(a.pick_events, 0) AS pick_events,
  coalesce(l.currently_on, 0) AS currently_on,
  round(100.0 * coalesce(a.picked_by_users, 0) / nullif((SELECT users FROM openers), 0), 1) AS pct_of_openers
FROM (SELECT arrayJoin(${H.sqlArray(SOLON_CHARACTERS)}) AS character) AS c
LEFT JOIN agg AS a ON a.character = c.character
LEFT JOIN live AS l ON l.character = c.character
ORDER BY picked_by_users DESC, character ASC`.trim(),

  /**
   * The pick rate the old instrumentation could not express: of the people
   * who opened the picker, how many actually changed character, split by
   * where they opened it. A high open / low change row means the roster is
   * being seen and rejected -- a different problem from nobody finding it.
   *
   * Both events are folded into ONE per-person row and counted with
   * conditional aggregates rather than joined: a LEFT JOIN that misses
   * yields a zero-UUID row in ClickHouse, not NULL, which would quietly
   * inflate the "changed" side.
   */
  solonCharacterOpenRate: () =>
    `
WITH per AS (
  SELECT
    person_id AS pid,
    coalesce(toString(properties.source), '(none)') AS source,
    countIf(event = 'solon_character_picker_opened') AS opens,
    countIf(event = 'solon_character_set') AS sets
  FROM events
  WHERE event IN ('solon_character_picker_opened', 'solon_character_set')
    AND timestamp >= now() - INTERVAL 90 DAY
    AND ${NOT_INTERNAL}
  GROUP BY pid, source
)
SELECT
  source,
  uniqIf(pid, opens > 0) AS opened_by_users,
  uniqIf(pid, opens > 0 AND sets > 0) AS changed_after_opening,
  uniqIf(pid, sets > 0) AS changed_by_users,
  round(100.0 * uniqIf(pid, opens > 0 AND sets > 0) / nullif(uniqIf(pid, opens > 0), 0), 1) AS pct_who_changed
FROM per
GROUP BY source
ORDER BY opened_by_users DESC, source ASC`.trim(),

  retentionByFirstFeature: () =>
    `
WITH
ev AS (
  SELECT
    person_id AS pid,
    timestamp AS ts,
    ${FEATURE} AS feature
  FROM events
  WHERE ${BASE_EVENTS}
    AND ${NOT_INTERNAL}
),
firsts AS (
  SELECT pid, min(ts) AS first_ts
  FROM ev
  GROUP BY pid
  HAVING first_ts >= now() - INTERVAL 60 DAY
     AND first_ts <= now() - INTERVAL 14 DAY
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
ORDER BY users DESC`.trim(),

  stickiness: () =>
    `
WITH
ev AS (
  SELECT
    person_id AS pid,
    toDate(timestamp) AS day,
    ${FEATURE} AS feature
  FROM events
  WHERE timestamp >= now() - INTERVAL 30 DAY
    AND ${BASE_EVENTS}
    AND ${NOT_INTERNAL}
),
daily AS (SELECT feature, day, uniq(pid) AS dau FROM ev GROUP BY feature, day),
monthly AS (SELECT feature, uniq(pid) AS mau FROM ev GROUP BY feature)
SELECT
  m.feature AS feature,
  round(sum(d.dau) / 30.0, 2) AS avg_daily_users,
  max(m.mau) AS monthly_users,
  round(100.0 * (sum(d.dau) / 30.0) / nullif(max(m.mau), 0), 1) AS stickiness_pct
FROM monthly AS m
LEFT JOIN daily AS d ON d.feature = m.feature
GROUP BY m.feature
ORDER BY stickiness_pct DESC`.trim(),

  eventsPerActiveUser: () =>
    `
SELECT
  toDate(timestamp) AS day,
  uniq(person_id) AS active_users,
  count() AS events,
  round(count() / nullif(uniq(person_id), 0), 2) AS events_per_user
FROM events
WHERE timestamp >= now() - INTERVAL 30 DAY
  AND ${BASE_EVENTS}
  AND ${NOT_INTERNAL}
GROUP BY day
ORDER BY day DESC`.trim(),

  unmappedEvents: () =>
    `
WITH ev AS (
  SELECT
    event AS event,
    timestamp AS ts,
    person_id AS pid,
    ${FEATURE} AS feature
  FROM events
  WHERE timestamp >= now() - INTERVAL 30 DAY
    AND not startsWith(event, '$')
    AND ${NOT_INTERNAL}
)
SELECT
  event,
  count() AS events,
  uniq(pid) AS unique_users,
  max(ts) AS last_seen
FROM ev
WHERE feature = 'other'
GROUP BY event
ORDER BY events DESC
LIMIT 100`.trim(),

  sellFunnel: () => H.sellFunnelSql(NOT_INTERNAL),

  // Retention plan M3: tells "never tried" from "opened and gave up". A tapped
  // logging reminder carries action 'scan_expenses' (lib/loggingReminder.ts);
  // local notifications cannot report delivery, so the funnel starts at the tap.
  reminderCheckIn: () =>
    `
SELECT
  step,
  uniqIf(person_id, timestamp >= now() - INTERVAL 7 DAY) AS people_7d,
  uniq(person_id) AS people_30d
FROM (
  SELECT person_id, timestamp,
    multiIf(
      event = 'notification_opened' AND properties.action = 'scan_expenses', '1 reminder tapped',
      event = 'balance_checkin_opened' AND properties.source = 'reminder', '2 check-in opened from reminder',
      event = 'balance_checkin_saved' AND properties.source = 'reminder', '3 check-in saved from reminder',
      event = 'balance_checkin_opened', '4 check-in opened (any source)',
      event = 'balance_checkin_saved', '5 check-in saved (any source)',
      '') AS step
  FROM events
  WHERE timestamp >= now() - INTERVAL 30 DAY
    AND event IN ('notification_opened', 'balance_checkin_opened', 'balance_checkin_saved')
    AND ${NOT_INTERNAL}
)
WHERE step != ''
GROUP BY step
ORDER BY step`.trim(),

  // Retention plan M4: which build signed-in people actually run, per week.
  // OTAs only reach runtime 2.3.0, so this gates any "did it work" read.
  versionMixByWeek: () =>
    `
SELECT
  week,
  countIf(v LIKE '2.3.%') AS on_2_3,
  countIf(v = '2.2.6') AS on_2_2_6,
  countIf(v NOT LIKE '2.3.%' AND v != '2.2.6') AS older_or_unknown,
  count() AS signed_in_people
FROM (
  SELECT toStartOfWeek(timestamp, 1) AS week, person_id,
    argMax(toString(properties.$app_version), timestamp) AS v
  FROM events
  WHERE timestamp >= now() - INTERVAL 56 DAY
    AND properties.$lib = 'posthog-react-native'
    AND notEmpty(toString(person.properties.first_seen_at))
    AND ${NOT_INTERNAL}
  GROUP BY week, person_id
)
GROUP BY week
ORDER BY week DESC`.trim(),
};

// ─── Insight query nodes ─────────────────────────────────────────────────────

/**
 * HogQL table. Deliberately no `filters` block: PostHog only applies those when
 * the query carries a `{filters}` placeholder, so leaving them in just makes the
 * dashboard date picker look like it does nothing. Every window is hardcoded in
 * the SQL instead.
 */
const table = (query) => ({
  kind: 'DataTableNode',
  source: { kind: 'HogQLQuery', query },
});

const trends = (source) => ({ kind: 'InsightVizNode', source: { kind: 'TrendsQuery', ...source } });

const funnel = (events, dateFrom = '-30d', breakdown = null) => ({
  kind: 'InsightVizNode',
  source: {
    kind: 'FunnelsQuery',
    series: events.map((event) => ({ kind: 'EventsNode', event, name: event })),
    dateRange: { date_from: dateFrom },
    filterTestAccounts: true,
    ...(breakdown ? { breakdownFilter: breakdown } : {}),
  },
});

// ─── Plan ────────────────────────────────────────────────────────────────────

const DASHBOARDS = [
  {
    key: 'reach',
    name: 'Feature usage — reach',
    description:
      'Who touches what. One row per feature in lib/analyticsFeatures.json, including features nobody used.',
    pinned: true,
    insights: [
      {
        name: 'Unique users by feature (30d)',
        description:
          'Unique users per feature over 30d vs the previous 30d. Every feature in the registry appears, even at zero. Feature is derived from the `feature` property when present, else from the event name / screen route map, so historical events count too.',
        hogql: Q.featureReach(),
        query: table(Q.featureReach()),
      },
      {
        name: 'Feature reach by week',
        description:
          'Weekly unique users broken down by the `feature` event property. NOTE: only events from the next app build onward carry `feature`, so earlier weeks will look empty — use "Unique users by feature (30d)" for historical truth.',
        query: trends({
          series: [{ kind: 'EventsNode', event: null, name: 'All events', math: 'dau' }],
          breakdownFilter: { breakdown: 'feature', breakdown_type: 'event' },
          dateRange: { date_from: '-90d' },
          interval: 'week',
          filterTestAccounts: true,
          trendsFilter: { display: 'ActionsLineGraph' },
        }),
      },
      {
        name: 'Screen reach (30d)',
        description: 'Raw $screen_name reach — the route-level view behind the feature roll-up.',
        hogql: Q.screenReach(),
        query: table(Q.screenReach()),
      },
      {
        name: 'Low-reach features (<5% of active users, 30d)',
        description:
          'Candidates to cut or promote: features reached by fewer than 5% of active users in the last 30 days (zero-usage features included).',
        hogql: Q.lowReach(),
        query: table(Q.lowReach()),
      },
      {
        name: 'Feature area reach (30d)',
        description: 'Same data rolled up to the 15 feature areas.',
        hogql: Q.areaReach(),
        query: table(Q.areaReach()),
      },
      {
        name: 'Solon characters — picks (90d)',
        description:
          'One row per character, including characters nobody has ever picked (they show as zero). picked_by_users counts people; currently_on is the character each person set last. Do NOT read this off profiles.solon_character — that column DEFAULTs to solon, so it cannot tell a deliberate choice from an untouched picker.',
        hogql: Q.solonCharacterPicks(),
        query: table(Q.solonCharacterPicks()),
      },
      {
        name: 'Solon characters — open → change rate (90d)',
        description:
          'Of the people who opened the character picker, how many actually changed character, by entry point. Low pct_who_changed = the roster is seen and rejected; zero opened_by_users = nobody is finding it at all. The Roast Me strip is not here: it renders unconditionally inside the heat sheet, so roast_opened is that surface exposure.',
        hogql: Q.solonCharacterOpenRate(),
        query: table(Q.solonCharacterOpenRate()),
      },
    ],
  },
  {
    key: 'depth',
    name: 'Feature usage — depth & retention',
    description: 'Do the features people touch bring them back, and how deep does usage go.',
    pinned: false,
    insights: [
      {
        name: 'Weekly retention (all users)',
        description: 'First-time weekly retention on $screen, 8 weeks.',
        query: {
          kind: 'InsightVizNode',
          source: {
            kind: 'RetentionQuery',
            retentionFilter: {
              targetEntity: { id: '$screen', type: 'events' },
              returningEntity: { id: '$screen', type: 'events' },
              period: 'Week',
              totalIntervals: 8,
              retentionType: 'retention_first_time',
            },
            filterTestAccounts: true,
          },
        },
      },
      {
        name: 'Retention by first-week feature',
        description:
          'For users whose first ever event was 14-60 days ago: per feature they used in their first 7 days, how many came back in days 8-30. Compare each row against the "ALL" baseline row.',
        hogql: Q.retentionByFirstFeature(),
        query: table(Q.retentionByFirstFeature()),
      },
      {
        name: 'Activation funnel',
        description: 'onboarding_started → onboarding_completed → activated → transaction_logged.',
        query: funnel([
          'onboarding_started',
          'onboarding_completed',
          'activated',
          'transaction_logged',
        ]),
      },
      {
        name: 'Monetisation funnel',
        description: 'paywall_viewed → free_trial_started → subscription_started.',
        query: funnel(['paywall_viewed', 'free_trial_started', 'subscription_started']),
      },
      {
        name: 'AI features funnel',
        description: 'Atlas chat: atlas_chat_opened → atlas_message_sent.',
        query: funnel(['atlas_chat_opened', 'atlas_message_sent']),
      },
      {
        name: 'Solon funnel',
        description:
          'solon_free_call_offered → solon_free_call_taken → solon_call_started.',
        query: funnel([
          'solon_free_call_offered',
          'solon_free_call_taken',
          'solon_call_started',
        ]),
      },
      {
        name: 'Feature stickiness (DAU/MAU by feature, 30d)',
        description:
          'Average daily users / monthly users per feature, as a percentage. High = habitual, low = one-off curiosity.',
        hogql: Q.stickiness(),
        query: table(Q.stickiness()),
      },
    ],
  },
  {
    key: 'health',
    name: 'Product health',
    description: 'Overall activity, plus a staleness check on the feature registry.',
    pinned: false,
    insights: [
      {
        name: 'DAU / WAU / MAU',
        description: 'Active users on all events, daily, last 30 days.',
        query: trends({
          series: [
            { kind: 'EventsNode', event: null, name: 'DAU', math: 'dau' },
            { kind: 'EventsNode', event: null, name: 'WAU', math: 'weekly_active' },
            { kind: 'EventsNode', event: null, name: 'MAU', math: 'monthly_active' },
          ],
          dateRange: { date_from: '-30d' },
          interval: 'day',
          filterTestAccounts: true,
          trendsFilter: { display: 'ActionsLineGraph' },
        }),
      },
      {
        name: 'Reminder → check-in (7d / 30d)',
        description:
          'People per step: logging reminder tapped → check-in opened from it → saved from it, then check-ins from any source. Starts at the tap (local notifications cannot report delivery).',
        hogql: Q.reminderCheckIn(),
        query: table(Q.reminderCheckIn()),
      },
      {
        name: 'App version of signed-in people, by week',
        description:
          'Distinct signed-in, non-internal people per week by the last app version they ran. OTAs only reach 2.3.x; read this before judging any September change.',
        hogql: Q.versionMixByWeek(),
        query: table(Q.versionMixByWeek()),
      },
      {
        name: 'Events per active user per day',
        description: 'Engagement depth: events / active users, by day, last 30 days.',
        hogql: Q.eventsPerActiveUser(),
        query: table(Q.eventsPerActiveUser()),
      },
      {
        name: 'Unmapped events (feature = other)',
        description:
          'Events that resolve to feature "other" — i.e. missing from lib/analyticsFeatures.json. Any row here means the registry is stale; add the event and re-run scripts/posthog/setup.mjs.',
        hogql: Q.unmappedEvents(),
        query: table(Q.unmappedEvents()),
      },
    ],
  },
  {
    key: 'sell',
    name: 'What sells — gates → paywall → paid',
    description:
      'Which features push people to the paywall and which of those actually convert. Read weekly after the free-Pro promo ends on 1 Oct 2026.',
    pinned: true,
    insights: [
      {
        name: 'Pro gate hits by feature (30d)',
        description: 'Unique users who hit a Pro gate, broken down by the gated feature, last 30 days.',
        query: trends({
          series: [{ kind: 'EventsNode', event: 'pro_gate_viewed', name: 'pro_gate_viewed', math: 'dau' }],
          breakdownFilter: { breakdown: 'gated_feature', breakdown_type: 'event' },
          dateRange: { date_from: '-30d' },
          filterTestAccounts: true,
          trendsFilter: { display: 'ActionsBarValue' },
        }),
      },
      {
        name: 'Paywall views by trigger (30d)',
        description: 'Unique users who viewed the paywall, broken down by what triggered it, last 30 days.',
        query: trends({
          series: [{ kind: 'EventsNode', event: 'paywall_viewed', name: 'paywall_viewed', math: 'dau' }],
          breakdownFilter: { breakdown: 'trigger', breakdown_type: 'event' },
          dateRange: { date_from: '-30d' },
          filterTestAccounts: true,
          trendsFilter: { display: 'ActionsBarValue' },
        }),
      },
      {
        name: 'Paywall → trial → paid, by trigger (30d)',
        description: 'paywall_viewed → free_trial_started → subscription_started, broken down by trigger.',
        query: funnel(
          ['paywall_viewed', 'free_trial_started', 'subscription_started'],
          '-30d',
          { breakdown: 'trigger', breakdown_type: 'event' },
        ),
      },
      {
        name: 'Paid conversions by product (90d)',
        description: 'subscription_started count by week, broken down by product_id, last 90 days.',
        query: trends({
          series: [{ kind: 'EventsNode', event: 'subscription_started', name: 'subscription_started', math: 'total' }],
          breakdownFilter: { breakdown: 'product_id', breakdown_type: 'event' },
          dateRange: { date_from: '-90d' },
          interval: 'week',
          filterTestAccounts: true,
          trendsFilter: { display: 'ActionsLineGraph' },
        }),
      },
      {
        name: 'Feature → gate → paywall → paid table (30d)',
        description:
          'One row per gated_feature seen in pro_gate_viewed (30d): gate_users, paywall_users and trial_users/paid_users matched back by the paywall trigger property, plus paid_rate = paid_users / gate_users.',
        hogql: Q.sellFunnel(),
        query: table(Q.sellFunnel()),
      },
      {
        name: 'Promo-expiry banner → Keep Pro → paid (30d)',
        description:
          'promo_expiry_banner_shown → promo_expiry_keep_pro_tapped → paywall_viewed → subscription_started.',
        query: funnel([
          'promo_expiry_banner_shown',
          'promo_expiry_keep_pro_tapped',
          'paywall_viewed',
          'subscription_started',
        ]),
      },
    ],
  },
];

// The project-level internal-account filter (`is_internal` person property) and
// its non-destructive merge live in lib.cjs (INTERNAL_PERSON_FILTER,
// mergeTestAccountFilters) so they are unit tested.

// ─── Output helpers ──────────────────────────────────────────────────────────

function printTable(columns, rows, limit = 200) {
  const head = columns.map(String);
  const body = rows.slice(0, limit).map((r) => (Array.isArray(r) ? r : [r]).map((c) => (c === null || c === undefined ? '' : String(c))));
  const widths = head.map((h, i) => Math.max(h.length, ...body.map((r) => (r[i] || '').length), 3));
  const line = (cells) => cells.map((c, i) => c.padEnd(widths[i])).join('  ');
  console.log(line(head));
  console.log(widths.map((w) => '-'.repeat(w)).join('  '));
  for (const r of body) console.log(line(head.map((_, i) => r[i] || '')));
  if (rows.length > limit) console.log(`… ${rows.length - limit} more rows`);
}

const allHogqlInsights = () =>
  DASHBOARDS.flatMap((d) => d.insights.filter((i) => i.hogql).map((i) => ({ dashboard: d.name, ...i })));

// ─── Modes ───────────────────────────────────────────────────────────────────

async function dryRun() {
  console.log(`PostHog setup plan — ${HOST}/project/${PROJECT_ID}`);
  console.log(`API key: ${API_KEY ? 'present' : 'MISSING (set POSTHOG_PERSONAL_API_KEY)'}`);
  console.log('\nProject settings → merge test_account_filters (exclude persons flagged is_internal), default checked: true');
  console.log(`  filter: ${JSON.stringify(H.INTERNAL_PERSON_FILTER)}`);
  console.log(`  every HogQL query also filters inline: ${NOT_INTERNAL}`);
  for (const d of DASHBOARDS) {
    console.log(`\nDashboard: ${d.name}${d.pinned ? '  [pinned]' : ''}`);
    d.insights.forEach((i, n) => console.log(`  ${n + 1}. ${i.name}`));
  }
  console.log('\n--- HogQL for "Unique users by feature (30d)" ---\n');
  console.log(Q.featureReach());
  console.log('\n(no writes performed)');
}

async function report() {
  requireKey();
  const wanted = [
    ['Unique users by feature (30d)', Q.featureReach()],
    ['Low-reach features (<5% of active users, 30d)', Q.lowReach()],
    ['Unmapped events (feature = other)', Q.unmappedEvents()],
  ];
  for (const [name, query] of wanted) {
    console.log(`\n=== ${name} ===`);
    try {
      const { columns, results } = await runHogQL(query);
      if (!results.length) console.log('(no rows)');
      else printTable(columns, results);
    } catch (err) {
      console.error(`FAILED: ${err.message}`);
    }
  }
}

async function apply() {
  requireKey();
  const summary = [];

  // 1. Project-level internal-account filter, merged onto what's already there.
  const project = await request('GET', api('/'));
  const merged = H.mergeTestAccountFilters(project?.test_account_filters);
  const alreadyThere =
    merged.length === (project?.test_account_filters || []).length &&
    project?.test_account_filters_default_checked === true;
  await request('PATCH', api('/'), {
    test_account_filters: merged,
    test_account_filters_default_checked: true,
  });
  summary.push([
    'project',
    'test_account_filters',
    alreadyThere ? 'unchanged' : 'merged',
    `${HOST}/project/${PROJECT_ID}/settings/project`,
  ]);

  // 2. Dashboards (match by exact name).
  const existingDashboards = await getAll(api('/dashboards/?limit=100'));
  const dashboardIds = {};
  for (const d of DASHBOARDS) {
    const found = existingDashboards.find((x) => x.name === d.name);
    if (found) {
      dashboardIds[d.key] = found.id;
      summary.push(['dashboard', d.name, 'reused', `${HOST}/project/${PROJECT_ID}/dashboard/${found.id}`]);
    } else {
      const created = await request('POST', api('/dashboards/'), {
        name: d.name,
        description: d.description,
        pinned: d.pinned,
      });
      dashboardIds[d.key] = created.id;
      summary.push(['dashboard', d.name, 'created', `${HOST}/project/${PROJECT_ID}/dashboard/${created.id}`]);
    }
  }

  // 3. Insights (match by exact name).
  const existingInsights = await getAll(api('/insights/?limit=500'));
  for (const d of DASHBOARDS) {
    const dashboardId = dashboardIds[d.key];
    for (const insight of d.insights) {
      const found = existingInsights.find((x) => x.name === insight.name);
      if (found) {
        const dashboards = Array.from(new Set([...(found.dashboards || []), dashboardId]));
        await request('PATCH', api(`/insights/${found.id}/`), {
          query: insight.query,
          description: insight.description,
          dashboards,
        });
        summary.push(['insight', insight.name, 'updated', `${HOST}/project/${PROJECT_ID}/insights/${found.short_id || found.id}`]);
      } else {
        const created = await request('POST', api('/insights/'), {
          name: insight.name,
          description: insight.description,
          query: insight.query,
          dashboards: [dashboardId],
          saved: true,
        });
        summary.push(['insight', insight.name, 'created', `${HOST}/project/${PROJECT_ID}/insights/${created.short_id || created.id}`]);
      }
    }
  }

  console.log('\n=== Summary ===');
  printTable(['kind', 'name', 'action', 'url'], summary);
  console.log('\nDashboards:');
  for (const d of DASHBOARDS) {
    console.log(`  ${d.name}: ${HOST}/project/${PROJECT_ID}/dashboard/${dashboardIds[d.key]}`);
  }
}

/** Read-only: runs each generated HogQL once. Never writes. */
async function verify() {
  requireKey();
  // `--only=<substring>` checks a single tile. The full sweep runs every
  // HogQL query in the file and takes minutes; when you are iterating on one
  // insight's SQL that is the difference between a usable loop and a coffee
  // break.
  const onlyArg = process.argv.find((a) => a.startsWith('--only='));
  const only = onlyArg ? onlyArg.slice('--only='.length).toLowerCase() : null;
  console.log(`\n=== Verifying HogQL insights (read-only)${only ? ` — matching "${only}"` : ''} ===`);
  const detailed = new Set([
    'Unique users by feature (30d)',
    'Unmapped events (feature = other)',
    'Solon characters — picks (90d)',
    'Solon characters — open → change rate (90d)',
  ]);
  const selected = allHogqlInsights().filter(
    (i) => !only || i.name.toLowerCase().includes(only),
  );
  if (only && !selected.length) {
    console.error(`no insight name matches "${only}"`);
    process.exitCode = 1;
    return;
  }
  for (const insight of selected) {
    try {
      const { columns, results } = await runHogQL(insight.hogql);
      console.log(`OK   ${insight.name} — ${results.length} row(s)`);
      if (detailed.has(insight.name) && results.length) printTable(columns, results, 10);
    } catch (err) {
      console.error(`FAIL ${insight.name}\n${err.message}`);
      process.exitCode = 1;
    }
  }
}

function requireKey() {
  if (!API_KEY) {
    console.error(
      'POSTHOG_PERSONAL_API_KEY is not set (checked process.env and .env at the repo root).',
    );
    process.exit(1);
  }
}

async function main() {
  if (MODE === 'dry-run') return dryRun();
  if (MODE === 'report') return report();
  if (MODE === 'verify') return verify();
  return apply();
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
