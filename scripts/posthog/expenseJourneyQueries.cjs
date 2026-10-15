/**
 * HogQL for the two v2 dashboards (final_design §F.6) and the weekly scorecard
 * slices that read the same definitions:
 *   "Stash v2 · Expense journeys"     J1-J9
 *   "Stash v2 · Measurement health"   H1-H3
 *
 * Pure: every function returns a SQL string, so setup.mjs (tiles), the
 * scorecard .hogql files and __tests__ share one text. The plain-JS mirror of
 * every fold lives in expenseMetrics.cjs and is tested on fixture streams.
 *
 * Rules every query keeps (final_design §F.3, metrics.md §0.1):
 *  - canonical events only through `canonicalFilterSql()` (app, real person,
 *    analytics_schema >= 2, production non-emulator build);
 *  - the unit is the journey (`journey_id`); its terminal is the first
 *    `expense_journey_ended`, preferring `reconstructed != true`, then the
 *    earliest timestamp; no terminal = `abandoned_unreported`;
 *  - only matured populations: journeys (and failures) started more than 24 h
 *    ago. A lookup (the outcome of an already-chosen journey) may read up to
 *    now, but only for that population;
 *  - headline rates are user-weighted, with the flow-weighted figure and the
 *    top person's share beside them; every table sets a LIMIT;
 *  - property names come from docs/analytics/catalogue.json or the frozen
 *    legacyPropertyKeys.json (__tests__/posthogPropertyNames.test.ts).
 */

'use strict';

const H = require('./lib.cjs');

// ─── Shared fragments ────────────────────────────────────────────────────────

/** Dashboard window: journeys started 1-29 days ago (28 matured days). */
const WINDOW_DAYS = 28;

const SAVED = "('saved', 'partially_saved')";
const ASSISTED = "('screenshot_scan', 'receipt_scan', 'voice_dictation')";
const NOT_A_FAILURE = "('saved', 'partially_saved', 'duplicates_only')";
/** Final resolutions of a queued row: on the server, or parked/removed on the device. */
const SYNCED = "('synced', 'already_on_server')";
const PARKED = "('parked', 'removed_by_user')";

const prop = (name) => `toString(properties.${name})`;
const propOr = (name, dflt = '') => `coalesce(toString(properties.${name}), ${H.sqlStr(dflt)})`;
const propInt = (name, dflt) => `ifNull(toInt(properties.${name}), ${dflt})`;

/** The terminal `expense_journey_ended`: real before reconstructed, then earliest. */
const TERMINAL_KEY = "tuple(if(toString(properties.reconstructed) = 'true', 1, 0), timestamp)";

/** Final state of a queued row: highest `res_n` (the device's own order), then latest. */
const RESOLUTION_KEY = 'tuple(ifNull(toInt(properties.res_n), 0), timestamp)';

/**
 * Non-resumed `$screen`, or a custom event that is not SDK lifecycle: presence
 * that a person actually opened something (metrics.md C4 activity filter).
 */
const ACTIVITY_SQL =
  "((event = '$screen' AND coalesce(toString(properties.resumed), '') != 'true') OR (NOT startsWith(event, '$') AND NOT startsWith(event, 'Application ')))";

/**
 * A matured population window: [now − (days + closeDays), now − closeDays).
 * The upper bound is what keeps an open period (journeys that may still end,
 * failures that may still recover) out of every rate.
 */
function maturedWindowSql(days = WINDOW_DAYS, closeDays = 1) {
  return `timestamp >= now() - INTERVAL ${days + closeDays} DAY AND timestamp < now() - INTERVAL ${closeDays} DAY`;
}

/**
 * A lookup: outcomes of a population already chosen by a matured window. It
 * may read up to now, but only rows of that population (`populationSql`).
 */
function lookupWindowSql(days, populationSql) {
  return `timestamp >= now() - INTERVAL ${days} DAY AND ${populationSql}`;
}

/**
 * Window shapes. `rolling` = the dashboards (matured 28 days); `week` = one
 * scorecard ISO week ({{FROM}}..{{TO}}), still matured by 24 h.
 */
function windows(win) {
  if (win && win.kind === 'week') {
    const from = "toDateTime('{{FROM}} 00:00:00', 'UTC')";
    const to = "toDateTime('{{TO}} 00:00:00', 'UTC')";
    return {
      start: `timestamp >= ${from} AND timestamp < ${to} AND timestamp < now() - INTERVAL 1 DAY`,
      lookup: (population) => `timestamp >= ${from} - INTERVAL 1 DAY AND ${population}`,
    };
  }
  const days = (win && win.days) || WINDOW_DAYS;
  return {
    start: maturedWindowSql(days),
    lookup: (population) => lookupWindowSql(days + 3, population),
  };
}

// ─── The journey fold (final_design §F.3) ────────────────────────────────────

/** One row per matured journey: who started it, from where, how. */
function startsCte(win, { localTime = false } = {}) {
  const W = windows(win);
  const LT = H.localTimeExpr();
  const cols = [
    `${prop('journey_id')} AS jid`,
    'argMin(person_id, timestamp) AS pid',
    'min(timestamp) AS start_ts',
    `argMin(${propOr('entry_point', 'unknown')}, timestamp) AS entry_point`,
    `argMin(${propOr('start_kind')}, timestamp) AS start_kind`,
    `argMin(${propOr('surface')}, timestamp) AS start_surface`,
    `argMin(${propOr('prev_input_method')}, timestamp) AS prev_input_method`,
    `argMin(${propOr('prev_journey_outcome')}, timestamp) AS prev_journey_outcome`,
    `argMin(${propOr('prev_had_error')}, timestamp) AS prev_had_error`,
    `argMin(${H.osExpr()}, timestamp) AS os`,
  ];
  if (localTime) {
    cols.push(
      `argMin(${LT}, timestamp) AS start_lt`,
      `argMin(if(${H.clockOkSql()}, 1, 0), timestamp) AS clock_ok`,
      `argMin(toDate(coalesce(${LT}, toTimeZone(timestamp, 'UTC'))), timestamp) AS local_day`,
    );
  }
  return `starts AS (
  SELECT
    ${cols.join(',\n    ')}
  FROM events
  WHERE event = 'expense_journey_started'
    AND ${W.start}
    AND ${H.canonicalFilterSql()}
    AND notEmpty(${propOr('journey_id')})
  GROUP BY jid
)`;
}

/** The terminal of each journey in `population` (a CTE with a `jid` column). */
function endsCte(win, population = 'starts') {
  const W = windows(win);
  const term = (expr, alias) => `argMin(${expr}, ${TERMINAL_KEY}) AS ${alias}`;
  const cols = [
    `${prop('journey_id')} AS jid`,
    '1 AS has_end',
    term(propOr('outcome'), 'end_outcome'),
    term(propOr('persistence'), 'end_persistence'),
    term(propOr('surface'), 'end_surface'),
    term(propOr('final_input_method'), 'end_method'),
    term(propOr('methods_path'), 'end_methods_path'),
    term(propOr('last_stage'), 'end_stage'),
    term(propOr('error_code'), 'end_error_code'),
    term(propOr('log_delay'), 'end_log_delay'),
    term(propOr('rows_excluded_band'), 'end_rows_excluded_band'),
    term(propInt('items_queued', 0), 'end_items_queued'),
    term(propInt('error_count', 0), 'end_error_count'),
    term(propInt('active_ms', -1), 'end_active_ms'),
    term(propInt('form_ms', -1), 'end_form_ms'),
  ];
  return `ends AS (
  SELECT
    ${cols.join(',\n    ')}
  FROM events
  WHERE event = 'expense_journey_ended'
    AND ${W.lookup(`${prop('journey_id')} IN (SELECT jid FROM ${population})`)}
    AND ${H.canonicalFilterSql()}
  GROUP BY jid
)`;
}

/** How far an unreported journey got: a save try, a capture, or only the entry. */
function touchCte(win) {
  const W = windows(win);
  return `touch AS (
  SELECT
    ${prop('journey_id')} AS jid,
    max(if(event = 'expense_save_result', 1, 0)) AS has_save,
    max(if(event = 'expense_capture_result', 1, 0)) AS has_capture
  FROM events
  WHERE event IN ('expense_capture_result', 'expense_save_result')
    AND ${W.lookup(`${prop('journey_id')} IN (SELECT jid FROM starts)`)}
    AND ${H.canonicalFilterSql()}
  GROUP BY jid
)`;
}

/**
 * Offline durability inputs: the final state of every queued row (per `qk`),
 * then per journey the rows that reached the server within 7 days of the start
 * and the rows that were parked or removed (except rows the server had already
 * refused at save time, origin scanner_rejected: the end counts those as not saved).
 */
function resolutionCtes(win) {
  const W = windows(win);
  return [
    `res_qk AS (
  SELECT
    ${prop('journey_id')} AS jid,
    ${prop('qk')} AS qk,
    argMax(${propOr('resolution')}, ${RESOLUTION_KEY}) AS final_resolution,
    argMax(${propOr('origin')}, ${RESOLUTION_KEY}) AS origin,
    argMax(timestamp, ${RESOLUTION_KEY}) AS final_ts
  FROM events
  WHERE event = 'offline_record_resolved'
    AND ${W.lookup(`${prop('journey_id')} IN (SELECT jid FROM starts)`)}
    AND ${H.canonicalFilterSql()}
    AND notEmpty(${propOr('qk')})
  GROUP BY jid, qk
)`,
    `res AS (
  SELECT
    r.jid AS jid,
    countIf(r.final_resolution IN ${SYNCED} AND r.final_ts <= s.start_ts + INTERVAL 7 DAY) AS ok_n,
    countIf(r.final_resolution IN ${PARKED} AND r.origin != 'scanner_rejected') AS lost_n
  FROM res_qk AS r
  INNER JOIN starts AS s ON s.jid = r.jid
  GROUP BY r.jid
)`,
  ];
}

/**
 * A journey's durability:
 *   durable     saved/partially_saved AND (server_confirmed, or every queued
 *               row synced within 7 days and at least `items_queued` of them)
 *   pending     queued, nothing lost, unresolved, started < 7 days ago
 *   lost        a row parked/removed, or still unresolved at 7 days
 *   unknown     saved but persistence not reported
 *   not_saved   any other outcome (incl. abandoned_unreported)
 * Every argument is a HogQL expression over the caller's columns, so the full
 * fold and J5's single-scan fold share one ladder.
 */
function durabilityExpr({ ended, outcome, persistence, lostN, okN, itemsQueued, startTs }) {
  return `multiIf(
      NOT (${ended}) OR ${outcome} NOT IN ${SAVED}, 'not_saved',
      ${persistence} = 'server_confirmed', 'durable',
      ${persistence} NOT IN ('local_queued', 'mixed'), 'unknown',
      ${lostN} > 0, 'lost',
      ${okN} >= greatest(${itemsQueued}, 1), 'durable',
      ${startTs} > now() - INTERVAL 7 DAY, 'pending',
      'lost')`;
}

/** One row per matured journey with its folded outcome and durability (`durabilityExpr`). */
function foldedCte() {
  const ended = 'ifNull(e.has_end, 0) = 1';
  return `folded AS (
  SELECT
    s.jid AS jid,
    s.pid AS pid,
    s.start_ts AS start_ts,
    s.entry_point AS entry_point,
    s.start_kind AS start_kind,
    s.os AS os,
    if(${ended}, e.end_outcome, 'abandoned_unreported') AS outcome,
    if(${ended}, e.end_surface, s.start_surface) AS surface,
    if(${ended}, e.end_method, '') AS method,
    if(${ended}, e.end_persistence, 'none') AS persistence,
    if(${ended}, '', multiIf(ifNull(t.has_save, 0) = 1, 'saving', ifNull(t.has_capture, 0) = 1, 'capture', 'entry')) AS furthest_stage,
    ${durabilityExpr({
      ended,
      outcome: 'e.end_outcome',
      persistence: 'e.end_persistence',
      lostN: 'ifNull(r.lost_n, 0)',
      okN: 'ifNull(r.ok_n, 0)',
      itemsQueued: 'ifNull(e.end_items_queued, 0)',
      startTs: 's.start_ts',
    })} AS durability
  FROM starts AS s
  LEFT JOIN ends AS e ON e.jid = s.jid
  LEFT JOIN touch AS t ON t.jid = s.jid
  LEFT JOIN res AS r ON r.jid = s.jid
)`;
}

/** Every CTE of the fold, in dependency order. */
function foldCtes(win, opts = {}) {
  return [startsCte(win, opts), endsCte(win), touchCte(win), ...resolutionCtes(win), foldedCte()];
}

/**
 * The fold J5 needs (jid, pid, outcome, persistence, durability) in ONE scan of
 * events instead of `foldCtes`' five. HogQL inlines a CTE at every reference,
 * so the full fold re-runs `starts` (a scan plus the persons subquery of the
 * canonical filter) for each lookup and join; on 16 Oct 2026 that put J5 at
 * PostHog's ~11 s limit with only 40 journey events in the window.
 *
 * Same definitions as `foldCtes`: starts in the matured window, the terminal by
 * TERMINAL_KEY, each qk's final state by RESOLUTION_KEY, all through the
 * canonical filter. `start_ids` only narrows the lookup scan; the population
 * is the HAVING (a canonical start in the window), as `starts` is in the fold.
 * Stage 1 groups by (jid, qk): started/ended rows share qk '', every queued
 * row its own qk. Stage 2 folds those groups into one row per journey.
 */
function durabilityFoldCtes(win) {
  const W = windows(win);
  const started = `event = 'expense_journey_started' AND ${W.start}`;
  const ended = "event = 'expense_journey_ended'";
  const resolved = "event = 'offline_record_resolved'";
  const term = (expr, alias) => `argMinIf(${expr}, ${TERMINAL_KEY}, ${ended}) AS ${alias}`;
  const fin = (expr, alias) => `argMaxIf(${expr}, ${RESOLUTION_KEY}, ${resolved}) AS ${alias}`;
  const own = (cond) => `qk = '' AND ${cond} > 0`;
  return [
    `start_ids AS (
  SELECT ${prop('journey_id')} AS jid
  FROM events
  WHERE event = 'expense_journey_started'
    AND ${W.start}
    AND notEmpty(${propOr('journey_id')})
)`,
    `jrows AS (
  SELECT
    ${prop('journey_id')} AS jid,
    if(${resolved}, ${prop('qk')}, '') AS qk,
    countIf(${started}) AS starts_n,
    argMinIf(person_id, timestamp, ${started}) AS pid,
    minIf(timestamp, ${started}) AS start_ts,
    countIf(${ended}) AS ends_n,
    ${term(propOr('outcome'), 'end_outcome')},
    ${term(propOr('persistence'), 'end_persistence')},
    ${term(propInt('items_queued', 0), 'end_items_queued')},
    ${fin(propOr('resolution'), 'final_resolution')},
    ${fin(propOr('origin'), 'origin')},
    ${fin('timestamp', 'final_ts')}
  FROM events
  WHERE (event IN ('expense_journey_started', 'expense_journey_ended') OR (${resolved} AND notEmpty(${propOr('qk')})))
    AND ${W.lookup(`${prop('journey_id')} IN (SELECT jid FROM start_ids)`)}
    AND ${H.canonicalFilterSql()}
  GROUP BY jid, qk
)`,
    `journeys AS (
  SELECT
    jid,
    anyIf(pid, ${own('starts_n')}) AS pid,
    anyIf(start_ts, ${own('starts_n')}) AS start_ts,
    max(if(${own('ends_n')}, 1, 0)) AS has_end,
    anyIf(end_outcome, ${own('ends_n')}) AS end_outcome,
    anyIf(end_persistence, ${own('ends_n')}) AS end_persistence,
    anyIf(end_items_queued, ${own('ends_n')}) AS end_items_queued,
    groupArrayIf(final_ts, qk != '' AND final_resolution IN ${SYNCED}) AS synced_ts,
    countIf(qk != '' AND final_resolution IN ${PARKED} AND origin != 'scanner_rejected') AS lost_n
  FROM jrows
  GROUP BY jid
  HAVING max(if(${own('starts_n')}, 1, 0)) = 1
)`,
    `folded AS (
  SELECT
    jid,
    pid,
    if(has_end = 1, end_outcome, 'abandoned_unreported') AS outcome,
    if(has_end = 1, end_persistence, 'none') AS persistence,
    ${durabilityExpr({
      ended: 'has_end = 1',
      outcome: 'end_outcome',
      persistence: 'end_persistence',
      lostN: 'lost_n',
      okN: 'arrayCount(ts -> ts <= start_ts + INTERVAL 7 DAY, synced_ts)',
      itemsQueued: 'end_items_queued',
      startTs: 'start_ts',
    })} AS durability
  FROM journeys
)`,
  ];
}

const withCtes = (ctes) => `WITH\n${ctes.join(',\n')}`;

/**
 * User-weighted completion columns over a per-person CTE (`any_durable`,
 * `any_pending`, `n_journeys`, `n_durable`). Output names never repeat an input
 * column, so ClickHouse cannot resolve `sum(x) AS x` back onto itself.
 */
function completionColumns() {
  const durablePeople = 'countIf(any_durable = 1)';
  return [
    'count() AS people',
    `${durablePeople} AS people_durable`,
    'countIf(any_durable = 0 AND any_pending = 1) AS people_pending',
    `round(${durablePeople} / nullIf(count(), 0), 3) AS completion_user_weighted`,
    'sum(n_journeys) AS journeys',
    'sum(n_durable) AS journeys_durable',
    'round(sum(n_durable) / nullIf(sum(n_journeys), 0), 3) AS completion_flow_weighted',
    'round(max(n_journeys) / nullIf(sum(n_journeys), 0), 3) AS top_person_share',
    `${H.statusExpr(durablePeople, 'count()')} AS status`,
  ];
}

// ─── Dashboard "Stash v2 · Expense journeys" ─────────────────────────────────

/** J1: completion by the journey's first entry point (user_open journeys only), plus an '(all)' row. */
function completionByEntrySql() {
  return `${withCtes([
    ...foldCtes(),
    `per AS (
  SELECT
    arrayJoin([entry_point, '(all)']) AS entry,
    pid,
    count() AS n_journeys,
    countIf(durability = 'durable') AS n_durable,
    max(if(durability = 'durable', 1, 0)) AS any_durable,
    max(if(durability = 'pending', 1, 0)) AS any_pending
  FROM folded
  WHERE start_kind = 'user_open'
  GROUP BY entry, pid
)`,
  ])}
SELECT
  entry AS entry_point,
  ${completionColumns().join(',\n  ')}
FROM per
GROUP BY entry
ORDER BY people DESC
LIMIT 100`;
}

/** J2: every matured journey folded to one outcome, by final surface × final input method and start kind. */
function outcomeFoldSql() {
  return `${withCtes(foldCtes())}
SELECT
  start_kind,
  surface,
  if(method = '', '(none)', method) AS final_input_method,
  outcome,
  furthest_stage,
  count() AS journeys,
  uniq(pid) AS people
FROM folded
GROUP BY start_kind, surface, final_input_method, outcome, furthest_stage
ORDER BY journeys DESC
LIMIT 500`;
}

/** J3: capture and save failures by error code (or block reason), with the journeys that still saved. */
function failuresByErrorCodeSql() {
  const fails = `fails AS (
  SELECT
    ${prop('journey_id')} AS jid,
    person_id AS pid,
    if(event = 'expense_capture_result', 'capture', 'save') AS step,
    ${propOr('input_method')} AS input_method,
    ${propOr('outcome')} AS result,
    multiIf(
      notEmpty(${propOr('error_code')}), ${prop('error_code')},
      notEmpty(${propOr('block_reason')}), concat('blocked:', ${prop('block_reason')}),
      '(none)') AS code
  FROM events
  WHERE event IN ('expense_capture_result', 'expense_save_result')
    AND ${maturedWindowSql()}
    AND ${H.canonicalFilterSql()}
    AND ((event = 'expense_capture_result' AND ${prop('outcome')} IN ('error', 'blocked', 'empty', 'unparseable'))
      OR (event = 'expense_save_result' AND ${prop('outcome')} IN ('failed', 'partial', 'unconfirmed', 'blocked')))
)`;
  return `${withCtes([fails, endsCte(undefined, 'fails')])}
SELECT
  f.step AS step,
  f.input_method AS input_method,
  f.result AS outcome,
  f.code AS code,
  count() AS events,
  uniq(f.jid) AS journeys,
  uniq(f.pid) AS people,
  uniqIf(f.jid, ifNull(e.has_end, 0) = 1 AND e.end_outcome IN ${SAVED}) AS journeys_saved_after,
  if(uniq(f.pid) < 5, '<5 people', 'ok') AS status
FROM fails AS f
LEFT JOIN ends AS e ON e.jid = f.jid
GROUP BY step, input_method, outcome, code
ORDER BY people DESC, events DESC
LIMIT 200`;
}

/**
 * J4: assisted → typed fallback, weighted by people. In-journey: an assisted
 * attempt ended error/empty/unparseable/cancelled (or rows were excluded) and
 * `methods_path` shows a later typed step in a journey that saved. Next
 * journey: the start's `prev_*` fields (set iff a journey ended ≤ 30 min
 * before) name a failed assisted journey, and this journey saved by typing.
 */
function fallbackSql() {
  const caps = `caps AS (
  SELECT
    ${prop('journey_id')} AS jid,
    argMin(${prop('input_method')}, timestamp) AS from_method,
    argMin(${prop('outcome')}, timestamp) AS failure,
    argMin(${propOr('error_code')}, timestamp) AS code
  FROM events
  WHERE event = 'expense_capture_result'
    AND ${windows().lookup(`${prop('journey_id')} IN (SELECT jid FROM starts)`)}
    AND ${H.canonicalFilterSql()}
    AND ${prop('input_method')} IN ${ASSISTED}
    AND ${prop('outcome')} IN ('error', 'empty', 'unparseable', 'cancelled')
  GROUP BY jid
)`;
  const path = 'splitByChar(\'>\', e.end_methods_path)';
  // A typed step anywhere after `from`. Not indexOf(path, 'typed'): that is the FIRST typed step, and a
  // typed save that failed or was blocked can come before the assisted one (typed>receipt_scan>typed).
  const typedLater = (from) =>
    `if(ifNull(e.has_end, 0) = 1 AND e.end_outcome IN ${SAVED} AND indexOf(${path}, ${from}) > 0 AND has(arraySlice(${path}, indexOf(${path}, ${from}) + 1), 'typed'), 1, 0)`;
  // The assisted method whose rows were excluded: the first assisted step, not path[1] (same reason).
  const firstAssisted = `arrayFirst(x -> x IN ${ASSISTED}, ${path})`;
  const inJourney = `in_journey AS (
  SELECT c.from_method AS from_method, c.failure AS failure, c.code AS code, s.pid AS pid,
    ${typedLater('c.from_method')} AS typed_after
  FROM caps AS c
  INNER JOIN starts AS s ON s.jid = c.jid
  LEFT JOIN ends AS e ON e.jid = c.jid
  UNION ALL
  SELECT ${firstAssisted} AS from_method, 'rows_excluded' AS failure, '' AS code, s.pid AS pid,
    ${typedLater(firstAssisted)} AS typed_after
  FROM starts AS s
  INNER JOIN ends AS e ON e.jid = s.jid
  WHERE e.end_rows_excluded_band NOT IN ('', '0') AND ${firstAssisted} IN ${ASSISTED}
)`;
  const nextFailed = `next_failed AS (
  SELECT e.end_method AS from_method, e.end_outcome AS failure, s.pid AS pid
  FROM starts AS s
  INNER JOIN ends AS e ON e.jid = s.jid
  WHERE e.end_method IN ${ASSISTED} AND (e.end_outcome NOT IN ${NOT_A_FAILURE} OR e.end_error_count > 0)
)`;
  const nextTyped = `next_typed AS (
  SELECT s.prev_input_method AS from_method, s.prev_journey_outcome AS failure, s.pid AS pid, 1 AS typed
  FROM starts AS s
  INNER JOIN ends AS e ON e.jid = s.jid
  WHERE s.prev_input_method IN ${ASSISTED}
    AND (s.prev_had_error = 'true' OR s.prev_journey_outcome NOT IN ${NOT_A_FAILURE})
    AND e.end_method = 'typed' AND e.end_outcome IN ${SAVED}
  GROUP BY from_method, failure, pid
)`;
  const nextJoined = `next_journey AS (
  SELECT f.from_method AS from_method, f.failure AS failure, f.pid AS pid, ifNull(t.typed, 0) AS typed_after
  FROM next_failed AS f
  LEFT JOIN next_typed AS t ON t.from_method = f.from_method AND t.failure = f.failure AND t.pid = f.pid
)`;
  const typed = 'uniqIf(pid, typed_after = 1)';
  const rateColumns = [
    'uniq(pid) AS people_failed',
    `${typed} AS people_typed_after`,
    `round(${typed} / nullIf(uniq(pid), 0), 3) AS typed_after_rate`,
    `${H.statusExpr(typed, 'uniq(pid)')} AS status`,
  ].join(',\n    ');
  return `${withCtes([startsCte(), endsCte(), caps, inJourney, nextFailed, nextTyped, nextJoined])}
SELECT *
FROM (
  SELECT
    'in_journey' AS path,
    from_method,
    failure,
    code,
    ${rateColumns}
  FROM in_journey
  GROUP BY from_method, failure, code
  UNION ALL
  SELECT
    'next_journey' AS path,
    from_method,
    failure,
    '' AS code,
    ${rateColumns}
  FROM next_journey
  GROUP BY from_method, failure
)
ORDER BY people_failed DESC
LIMIT 200`;
}

/**
 * J5: offline durability of saved journeys (people and journeys per state),
 * plus queue discards per sign-out (discards are not joined to journeys).
 * Reads the single-scan `durabilityFoldCtes`, not the full fold (see there).
 * The zero literals stay plain `0`: `toInt(0)` is Int64, which has no common
 * type with the discard side's UInt64 counts, and the UNION fails (HTTP 500).
 */
function offlineDurabilitySql() {
  const W = maturedWindowSql();
  return `${withCtes([
    ...durabilityFoldCtes(),
    `disc AS (
  SELECT
    ${propOr('reason')} AS reason,
    count() AS events,
    uniq(person_id) AS people,
    countIf(${propOr('pending_band', '0')} != '0' OR ${propOr('parked_band', '0')} != '0') AS with_rows
  FROM events
  WHERE event = 'offline_queue_discarded'
    AND ${W}
    AND ${H.canonicalFilterSql()}
  GROUP BY reason
)`,
    `so AS (
  SELECT count() AS sign_outs
  FROM events
  WHERE event = 'sign_out'
    AND ${W}
    AND ${H.canonicalFilterSql()}
)`,
  ])}
SELECT *
FROM (
  SELECT
    'saved journeys' AS section,
    if(persistence IN ('local_queued', 'mixed'), 'queued', persistence) AS kind,
    durability AS state,
    uniq(pid) AS people,
    count() AS n,
    0 AS rows_lost_events,
    0 AS sign_outs
  FROM folded
  WHERE outcome IN ${SAVED}
  GROUP BY kind, state
  UNION ALL
  SELECT
    'queue discards' AS section,
    d.reason AS kind,
    'discarded' AS state,
    d.people AS people,
    d.events AS n,
    d.with_rows AS rows_lost_events,
    so.sign_outs AS sign_outs
  FROM disc AS d
  CROSS JOIN so
)
ORDER BY section, kind, state
LIMIT 100`;
}

/** J6: time to log, median of per-person medians, by final input method (saved journeys). */
function timeToLogSql() {
  return `${withCtes([
    startsCte(),
    endsCte(),
    `sv AS (
  SELECT s.pid AS pid, e.end_method AS method, e.end_active_ms AS active_ms, e.end_form_ms AS form_ms
  FROM starts AS s
  INNER JOIN ends AS e ON e.jid = s.jid
  WHERE e.end_outcome IN ${SAVED} AND e.end_active_ms >= 0
)`,
    `pp AS (
  SELECT
    method,
    pid,
    count() AS n_journeys,
    median(active_ms) AS person_active_ms,
    medianIf(form_ms, form_ms >= 0) AS person_form_ms
  FROM sv
  GROUP BY method, pid
)`,
  ])}
SELECT
  if(method = '', '(none)', method) AS final_input_method,
  count() AS people,
  sum(n_journeys) AS journeys,
  round(median(person_active_ms)) AS median_active_ms,
  round(medianIf(person_form_ms, method = 'typed' AND person_form_ms >= 0)) AS median_form_ms_typed,
  if(count() < 20, 'insufficient sample', 'ok') AS status
FROM pp
GROUP BY final_input_method
ORDER BY people DESC
LIMIT 50`;
}

/**
 * J7: when journeys start (user_open), in the person's local time at that
 * moment: day-part × weekday/weekend, user-normalised (every person's starts
 * weigh 1 in total). Reminder-initiated = entry `push_quick_add`, or a
 * `notification_opened` by the same person in the 60 minutes before.
 */
function timingSql() {
  const notif = `notif AS (
  SELECT person_id AS pid, timestamp AS n_ts
  FROM events
  WHERE event = 'notification_opened'
    AND ${windows().lookup('person_id IN (SELECT pid FROM starts)')}
    AND ${H.canonicalFilterSql()}
)`;
  const rem = `rem AS (
  SELECT s.jid AS jid, 1 AS by_notification
  FROM starts AS s
  INNER JOIN notif AS n ON n.pid = s.pid
  WHERE n.n_ts <= s.start_ts AND n.n_ts >= s.start_ts - INTERVAL 60 MINUTE
  GROUP BY s.jid
)`;
  const cells = `cells AS (
  SELECT
    s.pid AS pid,
    if(s.entry_point = 'push_quick_add' OR ifNull(r.by_notification, 0) = 1, 'reminder', 'self') AS initiation,
    if(s.clock_ok = 1, if(toDayOfWeek(s.start_lt) >= 6, 'weekend', 'weekday'), '(time unknown)') AS day_type,
    if(s.clock_ok = 1, multiIf(toHour(s.start_lt) < 6, '00-05', toHour(s.start_lt) < 12, '06-11', toHour(s.start_lt) < 18, '12-17', '18-23'), '(time unknown)') AS day_part
  FROM starts AS s
  LEFT JOIN rem AS r ON r.jid = s.jid
  WHERE s.start_kind = 'user_open'
)`;
  return `${withCtes([
    startsCte(undefined, { localTime: true }),
    notif,
    rem,
    cells,
    'w AS (SELECT pid, count() AS n FROM cells GROUP BY pid)',
    'everyone AS (SELECT count() AS users FROM w)',
  ])}
SELECT
  c.initiation AS initiation,
  c.day_type AS day_type,
  c.day_part AS day_part,
  count() AS journey_starts,
  uniq(c.pid) AS people,
  round(sum(1 / w.n) / nullIf(max(everyone.users), 0), 3) AS user_normalised_share,
  if(uniq(c.pid) < 5, '<5 people', 'ok') AS status
FROM cells AS c
INNER JOIN w ON w.pid = c.pid
CROSS JOIN everyone
GROUP BY initiation, day_type, day_part
ORDER BY initiation, day_type, day_part
LIMIT 100`;
}

/** J8: how late saved journeys are logged (`log_delay` of the newest item), user-normalised per method. */
function loggingDelaySql() {
  return `${withCtes([
    startsCte(),
    endsCte(),
    `sv AS (
  SELECT s.pid AS pid, if(e.end_method = '', '(none)', e.end_method) AS method, if(e.end_log_delay = '', 'unknown', e.end_log_delay) AS delay
  FROM starts AS s
  INNER JOIN ends AS e ON e.jid = s.jid
  WHERE e.end_outcome IN ${SAVED}
)`,
    'w AS (SELECT method, pid, count() AS n FROM sv GROUP BY method, pid)',
    'u AS (SELECT method, count() AS users FROM w GROUP BY method)',
  ])}
SELECT
  sv.method AS final_input_method,
  sv.delay AS log_delay,
  count() AS journeys,
  uniq(sv.pid) AS people,
  round(sum(1 / w.n) / nullIf(max(u.users), 0), 3) AS user_normalised_share,
  if(uniq(sv.pid) < 5, '<5 people', 'ok') AS status
FROM sv
INNER JOIN w ON w.method = sv.method AND w.pid = sv.pid
INNER JOIN u ON u.method = sv.method
GROUP BY final_input_method, log_delay
ORDER BY final_input_method, journeys DESC
LIMIT 200`;
}

/**
 * J9: what brought people back. For each person, the first journey in the
 * window whose previous journey start was ≥ 7 local days earlier; one row per
 * entry point, user-weighted. A first-ever journey is not a reactivation, and
 * history is only what schema-2 bundles sent (120 days).
 */
function reactivationTriggerSql() {
  const LT = H.localTimeExpr();
  const hist = `hist AS (
  SELECT person_id AS pid, timestamp AS ts, toDate(coalesce(${LT}, toTimeZone(timestamp, 'UTC'))) AS local_day
  FROM events
  WHERE event = 'expense_journey_started'
    AND ${maturedWindowSql(119)}
    AND person_id IN (SELECT pid FROM starts)
    AND ${H.canonicalFilterSql()}
)`;
  return `${withCtes([
    startsCte(undefined, { localTime: true }),
    hist,
    `prev AS (
  SELECT s.jid AS jid, max(h.local_day) AS prev_day
  FROM starts AS s
  INNER JOIN hist AS h ON h.pid = s.pid
  WHERE h.ts < s.start_ts
  GROUP BY s.jid
)`,
    `react AS (
  SELECT s.pid AS pid, argMin(s.entry_point, s.start_ts) AS entry_point
  FROM starts AS s
  INNER JOIN prev AS p ON p.jid = s.jid
  WHERE dateDiff('day', p.prev_day, s.local_day) >= 7
  GROUP BY s.pid
)`,
    'everyone AS (SELECT count() AS reactivated FROM react)',
  ])}
SELECT
  r.entry_point AS entry_point,
  count() AS people,
  round(count() / nullIf(max(everyone.reactivated), 0), 3) AS share_of_reactivated,
  if(count() < 5, '<5 people', 'ok') AS status
FROM react AS r
CROSS JOIN everyone
GROUP BY entry_point
ORDER BY people DESC
LIMIT 50`;
}

// ─── Dashboard "Stash v2 · Measurement health" ───────────────────────────────

/**
 * Weekly S8a: signed-in active app persons (production or pre-v2 bundles, no
 * emulators) and how many of them sent schema-2 production events that week.
 * `win` = 'rolling' (last 8 complete UTC weeks) or 'week' ({{FROM}}..{{TO}}).
 */
function coverageCtes(kind) {
  const range = kind === 'week'
    ? "timestamp >= toDateTime('{{FROM}} 00:00:00', 'UTC') AND timestamp < toDateTime('{{TO}} 00:00:00', 'UTC')"
    : 'timestamp >= toStartOfWeek(now(), 1) - INTERVAL 56 DAY AND timestamp < toStartOfWeek(now(), 1)';
  return [
    `act AS (
  SELECT toStartOfWeek(timestamp, 1) AS week, person_id AS pid, argMax(${H.osExpr()}, timestamp) AS os
  FROM events
  WHERE ${range}
    AND ${H.appSql()} AND ${H.realSql()} AND ${H.prodAnySql()} AND ${H.signedInSql()}
    AND ${ACTIVITY_SQL}
  GROUP BY week, pid
)`,
    `v2p AS (
  SELECT toStartOfWeek(timestamp, 1) AS week, person_id AS pid, 1 AS sends_v2,
    argMax(${propOr('ota_update_id', '(none)')}, timestamp) AS ota_update_id
  FROM events
  WHERE ${range}
    AND ${H.canonicalFilterSql()} AND ${H.signedInSql()}
    AND ${ACTIVITY_SQL}
  GROUP BY week, pid
)`,
    `cov AS (
  SELECT a.week AS week, a.pid AS pid, a.os AS person_os, ifNull(v.sends_v2, 0) AS sends_v2,
    if(ifNull(v.sends_v2, 0) = 1, v.ota_update_id, '(pre-v2 bundle)') AS ota_update_id
  FROM act AS a
  LEFT JOIN v2p AS v ON v.week = a.week AND v.pid = a.pid
)`,
  ];
}

/** H1: schema-2 coverage per OS (cutover needs ≥ 80% per OS) and per OTA update. */
function coverageSql() {
  return `${withCtes(coverageCtes('rolling'))}
SELECT *
FROM (
  SELECT
    toString(week) AS week_start,
    arrayJoin([person_os, 'all']) AS os,
    '(all)' AS ota_update_id,
    uniq(pid) AS signed_in_active,
    uniqIf(pid, sends_v2 = 1) AS v2_senders,
    round(uniqIf(pid, sends_v2 = 1) / nullIf(uniq(pid), 0), 3) AS coverage,
    multiIf(uniq(pid) < 20, 'insufficient sample', uniqIf(pid, sends_v2 = 1) / uniq(pid) >= 0.8, 'cutover-ready', 'partial coverage') AS status,
    if(week = toStartOfWeek(now(), 1) - INTERVAL 7 DAY, 'provisional', 'final') AS period
  FROM cov
  GROUP BY week, os
  UNION ALL
  SELECT
    toString(week) AS week_start,
    person_os AS os,
    ota_update_id,
    uniq(pid) AS signed_in_active,
    uniqIf(pid, sends_v2 = 1) AS v2_senders,
    NULL AS coverage,
    'bundle split' AS status,
    if(week = toStartOfWeek(now(), 1) - INTERVAL 7 DAY, 'provisional', 'final') AS period
  FROM cov
  GROUP BY week, os, ota_update_id
)
ORDER BY week_start DESC, os, ota_update_id
LIMIT 500`;
}

/**
 * H2: who and what the data is. Persons and events by population label ×
 * app_environment × emulator (last 7 closed days, all bundles), persons with an
 * analytics delivery issue, and the PostHog side of S8b (people with a durable
 * server-confirmed expense journey).
 */
function populationSql() {
  const W = maturedWindowSql(7);
  return `${withCtes([
    ...foldCtes({ days: 7 }),
    `pop AS (
  SELECT
    ${H.populationExpr()} AS population,
    coalesce(nullIf(toString(properties.app_environment), ''), 'pre_v2') AS app_environment,
    coalesce(nullIf(toString(properties.$is_emulator), ''), 'unknown') AS is_emulator,
    uniq(person_id) AS persons,
    count() AS events
  FROM events
  WHERE ${W}
    AND ${H.appSql()}
    AND ${ACTIVITY_SQL}
  GROUP BY population, app_environment, is_emulator
)`,
    `issues AS (
  SELECT uniq(person_id) AS persons, count() AS events
  FROM events
  WHERE event = 'analytics_delivery_issue'
    AND ${W}
    AND ${H.canonicalFilterSql()}
)`,
  ])}
SELECT *
FROM (
  SELECT 'population' AS section, population AS label, app_environment, is_emulator, persons, events
  FROM pop
  UNION ALL
  SELECT 'delivery issues' AS section, 'analytics_delivery_issue' AS label, 'production' AS app_environment, 'false' AS is_emulator, persons, events
  FROM issues
  UNION ALL
  SELECT 'durable server_confirmed journeys (S8b, PostHog side)' AS section, 'all persons' AS label, 'production' AS app_environment, 'false' AS is_emulator,
    uniqIf(pid, durability = 'durable' AND persistence = 'server_confirmed') AS persons,
    countIf(durability = 'durable' AND persistence = 'server_confirmed') AS events
  FROM folded
)
ORDER BY section, persons DESC
LIMIT 200`;
}

// ─── H3: the privacy guard, generated from the catalogue (final_design §F.4) ─

const UUID_RE = '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';

/** Mirror of MONEY_KEY_RE / MONEY_KEY_SAFE_SUFFIX_RE in lib/analyticsPolicy.ts (the legacy sanitiser). */
const MONEY_KEY_RE = '(^|_)(amount|price|balance|saving|savings|salary|income)(_|$)';
const MONEY_KEY_SAFE_SUFFIX_RE = '(_band|_bucket|_pct|_count)$';

const uniqSorted = (xs) => [...new Set(xs.filter((x) => typeof x === 'string' && x !== ''))].sort();

/**
 * Non-`$` super properties the app registers on every event, which the
 * catalogue does not list: `market_device` (lib/analyticsTraits.ts
 * registerDeviceMarket, a market code string).
 */
const REGISTERED_SUPER_PROPERTIES = Object.freeze(['market_device']);

/** App context that is a number on every event; the occurrence clock is added from the catalogue. */
const NUMERIC_APP_CONTEXT = Object.freeze(['analytics_schema', 'policy_edits']);

/**
 * The allowlists the guard is generated from. Canonical events: exactly their
 * catalogue props plus the context every event carries; numbers only on int
 * props and on the numeric context (analytics_schema, local_hour, local_dow,
 * utc_offset_min, policy_edits). Legacy events: the catalogue has no per-event
 * list of the keys they send (legacyPropertyKeys.json holds the keys the
 * dashboards READ), so they get no unlisted-key check, only removed keys,
 * money-word numbers and long strings.
 */
function privacyGuardModel(catalogue) {
  const canonical = (catalogue && catalogue.canonical_events) || {};
  const names = Object.keys(canonical).sort();
  const occurrence = (catalogue && catalogue.occurrence_properties) || [];
  const context = uniqSorted([
    ...((catalogue && catalogue.app_properties) || []),
    ...occurrence,
    'policy_edits',
    'feature',
    'feature_area',
    ...REGISTERED_SUPER_PROPERTIES,
  ]).filter((k) => !k.startsWith('$'));
  const numericContext = uniqSorted([...NUMERIC_APP_CONTEXT, ...occurrence]);
  const specs = (n) => Object.entries((canonical[n] && canonical[n].props) || {});
  const events = names.map((n) => ({
    name: n,
    allowed: uniqSorted([...specs(n).map(([k]) => k), ...context]),
    ints: uniqSorted([...specs(n).filter(([, s]) => s && s.t === 'int').map(([k]) => k), ...numericContext]),
    // local ids, and codes the catalogue documents as longer than 40 chars (paths).
    longStrings: uniqSorted(specs(n)
      .filter(([, s]) => s && (s.t === 'local_id' || (typeof s.maxLen === 'number' && s.maxLen > 40)))
      .map(([k]) => k)),
  }));
  const dictionary = ((catalogue && catalogue.property_dictionary) || []);
  const changes = [...((catalogue && catalogue.legacy_changed) || []), ...((catalogue && catalogue.changelog) || [])];
  const removed = new Map();
  for (const c of changes) {
    if (!c || !c.event || String(c.event).startsWith('$') || canonical[c.event]) continue;
    // Real removals only: a semantics_fix can drop a key on one branch and keep
    // it on another (onboarding_offer still sends `reason` when skipped).
    if (!String(c.kind || '').includes('removed_prop')) continue;
    const list = (c.removed_props || []).filter((k) => !String(k).startsWith('$'));
    if (list.length) removed.set(c.event, uniqSorted([...(removed.get(c.event) || []), ...list]));
  }
  const legacyLongStrings = uniqSorted([
    ...dictionary.filter((p) => p && p.type === 'local_id').map((p) => p.name),
    ...events.flatMap((e) => e.longStrings),
  ]);
  return { events, removed, legacyLongStrings };
}

/**
 * The guard's verdict on one event's properties in plain JS, from the same
 * model and in the same order as the SQL below: `[{ key, issue }]`, empty when
 * clean. `$` events and `$` keys are out of scope, as there.
 */
function privacyGuardIssues(model, event, properties) {
  const name = String(event || '');
  if (name.startsWith('$')) return [];
  const spec = model.events.find((e) => e.name === name) || null;
  const removed = model.removed.get(name) || [];
  const numberBad = (k) => (spec
    ? !spec.ints.includes(k)
    : new RegExp(MONEY_KEY_RE).test(k) && !new RegExp(MONEY_KEY_SAFE_SUFFIX_RE).test(k));
  const longOk = (k) => (spec ? spec.longStrings : model.legacyLongStrings).includes(k);
  const out = [];
  for (const [k, v] of Object.entries(properties || {})) {
    if (k.startsWith('$')) continue;
    let issue = '';
    if (removed.includes(k)) issue = 'removed_key';
    else if (spec && !spec.allowed.includes(k)) issue = 'unlisted_key';
    else if (typeof v === 'number' && numberBad(k)) issue = 'number_on_untyped_key';
    else if (typeof v === 'string' && v.length > 40 && !new RegExp(UUID_RE).test(v) && !longOk(k)) issue = 'long_string_on_non_id_key';
    if (issue) out.push({ key: k, issue });
  }
  return out;
}

/**
 * H3: properties sent in the last 7 closed days by schema-2 production bundles
 * that the catalogue does not allow: an unlisted key (canonical events only:
 * see privacyGuardModel), a key the changelog removed coming back, a number on
 * a key that is not typed int (canonical) or a money-word key (legacy), and a
 * non-UUID string over 40 chars on a key that is not an id. One row per
 * (event, key, issue) with counts only; values are never selected.
 */
function privacyGuardSql(catalogue) {
  const m = privacyGuardModel(catalogue);
  const arr = (xs) => H.sqlArray(xs);
  const isEvent = (n) => `event = ${H.sqlStr(n)}`;
  const branch = (perEvent, legacy) =>
    `multiIf(${[...m.events.map((e) => `${isEvent(e.name)}, ${perEvent(e)}`), legacy].join(', ')})`;
  const removedBranches = [...m.removed.entries()].map(([ev, keys]) => `${isEvent(ev)}, has(${arr(keys)}, k)`);
  const removedSql = removedBranches.length ? `multiIf(${[...removedBranches, '0'].join(', ')})` : '0';
  const unlisted = branch((e) => `NOT has(${arr(e.allowed)}, k)`, '0');
  const numericBad = branch(
    (e) => `NOT has(${arr(e.ints)}, k)`,
    `match(k, ${H.sqlStr(MONEY_KEY_RE)}) AND NOT match(k, ${H.sqlStr(MONEY_KEY_SAFE_SUFFIX_RE)})`,
  );
  const longOk = branch((e) => `has(${arr(e.longStrings)}, k)`, `has(${arr(m.legacyLongStrings)}, k)`);
  return `SELECT
  event,
  k AS property,
  issue,
  count() AS events,
  uniq(pid) AS persons
FROM (
  SELECT
    event,
    person_id AS pid,
    arrayJoin(JSONExtractKeys(properties)) AS k,
    JSONType(properties, k) AS value_type,
    if(JSONType(properties, k) = 'String', length(JSONExtractString(properties, k)), 0) AS string_length,
    if(JSONType(properties, k) = 'String', match(JSONExtractString(properties, k), ${H.sqlStr(UUID_RE)}), 0) AS is_uuid,
    multiIf(
      ${removedSql}, 'removed_key',
      ${unlisted}, 'unlisted_key',
      value_type IN ('Int64', 'UInt64', 'Double') AND ${numericBad}, 'number_on_untyped_key',
      value_type = 'String' AND string_length > 40 AND is_uuid = 0 AND NOT ${longOk}, 'long_string_on_non_id_key',
      '') AS issue
  FROM events
  WHERE ${maturedWindowSql(7)}
    AND ${H.canonicalFilterSql()}
    AND NOT startsWith(event, '$')
)
WHERE issue != '' AND NOT startsWith(k, '$')
GROUP BY event, property, issue
ORDER BY persons DESC, events DESC
LIMIT 200`;
}

// ─── Weekly scorecard slices (scripts/ops/scorecard/*_v2.hogql) ──────────────

/**
 * The body of expense_journeys_v2.hogql: one UTC ISO week of matured
 * journeys, user-weighted completion and durability per OS (+ 'all'), the top
 * person's share, and the PostHog side of S8b. The week ending less than 7
 * days before the read is `provisional` (re-read it next week as final).
 */
function scorecardExpenseJourneysSql() {
  const win = { kind: 'week' };
  return `${withCtes([
    ...foldCtes(win),
    `per AS (
  SELECT
    arrayJoin([os, 'all']) AS os_split,
    pid,
    countIf(start_kind = 'user_open') AS n_journeys,
    countIf(start_kind = 'user_open' AND durability = 'durable') AS n_durable,
    max(if(start_kind = 'user_open', 1, 0)) AS any_user_open,
    max(if(start_kind = 'user_open' AND durability = 'durable', 1, 0)) AS any_durable,
    max(if(start_kind = 'user_open' AND durability = 'pending', 1, 0)) AS any_pending,
    max(if(start_kind = 'user_open' AND durability = 'lost', 1, 0)) AS any_lost,
    max(if(durability = 'durable' AND persistence = 'server_confirmed', 1, 0)) AS any_server_confirmed
  FROM folded
  GROUP BY os_split, pid
)`,
    `immature AS (
  SELECT count() AS journeys
  FROM events
  WHERE event = 'expense_journey_started'
    AND timestamp >= toDateTime('{{FROM}} 00:00:00', 'UTC') AND timestamp < toDateTime('{{TO}} 00:00:00', 'UTC')
    AND timestamp >= now() - INTERVAL 1 DAY
    AND ${H.canonicalFilterSql()}
)`,
  ])}
SELECT
  '{{FROM}}' AS week_start,
  if(toDateTime('{{TO}} 00:00:00', 'UTC') > now() - INTERVAL 7 DAY, 'provisional', 'final') AS period,
  os_split AS os,
  countIf(any_user_open = 1) AS started_people,
  countIf(any_user_open = 1 AND any_durable = 1) AS durable_people,
  countIf(any_user_open = 1 AND any_durable = 0 AND any_pending = 1) AS pending_people,
  countIf(any_user_open = 1 AND any_lost = 1) AS lost_people,
  sum(n_journeys) AS started_journeys,
  sum(n_durable) AS durable_journeys,
  max(n_journeys) AS top_person_journeys,
  countIf(any_server_confirmed = 1) AS server_confirmed_people,
  max(immature.journeys) AS immature_journeys
FROM per
CROSS JOIN immature
GROUP BY os_split
ORDER BY os
LIMIT 20`;
}

/** The body of measurement_coverage_v2.hogql: S8a for one UTC ISO week, per OS (+ 'all') and per OTA update. */
function scorecardCoverageSql() {
  return `${withCtes(coverageCtes('week'))}
SELECT *
FROM (
  SELECT
    '{{FROM}}' AS week_start,
    arrayJoin([person_os, 'all']) AS os,
    '(all)' AS ota_update_id,
    uniq(pid) AS signed_in_active,
    uniqIf(pid, sends_v2 = 1) AS v2_senders
  FROM cov
  GROUP BY os
  UNION ALL
  SELECT
    '{{FROM}}' AS week_start,
    person_os AS os,
    ota_update_id,
    uniq(pid) AS signed_in_active,
    uniqIf(pid, sends_v2 = 1) AS v2_senders
  FROM cov
  GROUP BY os, ota_update_id
)
ORDER BY os, ota_update_id
LIMIT 500`;
}

/** Every chart function, keyed by tile id (J1-J9, H1-H2; H3 needs the catalogue). */
const CHARTS = Object.freeze({
  J1: completionByEntrySql,
  J2: outcomeFoldSql,
  J3: failuresByErrorCodeSql,
  J4: fallbackSql,
  J5: offlineDurabilitySql,
  J6: timeToLogSql,
  J7: timingSql,
  J8: loggingDelaySql,
  J9: reactivationTriggerSql,
  H1: coverageSql,
  H2: populationSql,
});

module.exports = {
  WINDOW_DAYS,
  ACTIVITY_SQL,
  TERMINAL_KEY,
  RESOLUTION_KEY,
  maturedWindowSql,
  lookupWindowSql,
  foldCtes,
  durabilityFoldCtes,
  completionByEntrySql,
  outcomeFoldSql,
  failuresByErrorCodeSql,
  fallbackSql,
  offlineDurabilitySql,
  timeToLogSql,
  timingSql,
  loggingDelaySql,
  reactivationTriggerSql,
  coverageSql,
  populationSql,
  privacyGuardModel,
  privacyGuardIssues,
  privacyGuardSql,
  scorecardExpenseJourneysSql,
  scorecardCoverageSql,
  CHARTS,
};
