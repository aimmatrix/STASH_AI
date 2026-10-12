/**
 * Reference reducers for the expense-journey metrics (final_design §F.3/§F.4).
 *
 * Plain JS over arrays of PostHog-shaped events
 *   { event, distinct_id, timestamp, properties, person_properties? }
 * mirroring the HogQL in expenseJourneyQueries.cjs one definition at a time,
 * so the folds (terminal choice, durability, user weighting, closed windows)
 * are pinned by __tests__/expenseMetrics.test.ts on fixture streams without a
 * network. The caller passes events that already passed the canonical filter
 * (app, real, schema 2, production), except `coverage`, which applies its own.
 *
 * No I/O, no dependencies, never mutates its input.
 */

'use strict';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const SAVED = new Set(['saved', 'partially_saved']);
const ASSISTED = new Set(['screenshot_scan', 'receipt_scan', 'voice_dictation']);
const NOT_A_FAILURE = new Set(['saved', 'partially_saved', 'duplicates_only']);
const CAPTURE_FALLBACK_OUTCOMES = new Set(['error', 'empty', 'unparseable', 'cancelled']);
const RESOLVED_OK = new Set(['synced', 'already_on_server']);
const RESOLVED_LOST = new Set(['parked', 'removed_by_user']);

// ─── Small helpers ───────────────────────────────────────────────────────────

/** Timestamp -> epoch ms (Date, number or ISO string); NaN when unreadable. */
function ms(ts) {
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'number') return ts;
  const t = Date.parse(String(ts ?? ''));
  return Number.isFinite(t) ? t : NaN;
}

const props = (e) => (e && e.properties && typeof e.properties === 'object' ? e.properties : {});
const str = (v) => (v === null || v === undefined ? '' : String(v));
const isTrue = (v) => v === true || v === 'true';

/** Integer property or `dflt` (HogQL `ifNull(toInt(x), dflt)`). */
function int(v, dflt) {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return dflt;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : dflt;
}

/** Median with linear interpolation (ClickHouse `median` on small sets). */
function median(values) {
  const xs = values.filter((v) => Number.isFinite(v)).slice().sort((a, b) => a - b);
  if (!xs.length) return null;
  const mid = Math.floor(xs.length / 2);
  return xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2;
}

/** §0.3 status of a rate: d < 20 insufficient sample, n = 0 zero (measured), else ok. */
function rateStatus(n, d, available = true) {
  if (!available) return 'unavailable';
  if (d < 20) return 'insufficient sample';
  if (n === 0) return 'zero (measured)';
  return 'ok';
}

const ratio = (n, d) => (d > 0 ? n / d : null);

/** YYYY-MM-DD of the occurrence in the device's local time (UTC when the offset is missing). */
function localDay(e) {
  const offset = int(props(e).utc_offset_min, null);
  const t = ms(e.timestamp) + (offset === null ? 0 : offset * 60 * 1000);
  return new Date(t).toISOString().slice(0, 10);
}

const dayIndex = (key) => Math.floor(Date.parse(`${key}T00:00:00Z`) / DAY_MS);

function addTo(map, key, value) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

// ─── The fold ────────────────────────────────────────────────────────────────

/**
 * The terminal end of one journey: real before reconstructed, then the
 * earliest timestamp (HogQL argMin over (reconstructed, timestamp)).
 */
function terminalOf(endEvents) {
  let best = null;
  for (const e of endEvents) {
    const key = [isTrue(props(e).reconstructed) ? 1 : 0, ms(e.timestamp)];
    if (!best || key[0] < best.key[0] || (key[0] === best.key[0] && key[1] < best.key[1])) best = { key, e };
  }
  return best ? best.e : null;
}

/** Earliest `expense_journey_started` per journey_id. */
function startsByJourney(events) {
  const starts = new Map();
  for (const e of events) {
    if (e.event !== 'expense_journey_started') continue;
    const jid = str(props(e).journey_id);
    if (!jid) continue;
    const prev = starts.get(jid);
    if (!prev || ms(e.timestamp) < ms(prev.timestamp)) starts.set(jid, e);
  }
  return starts;
}

function eventsByJourney(events, name) {
  const out = new Map();
  for (const e of events) {
    if (e.event !== name) continue;
    const jid = str(props(e).journey_id);
    if (jid) addTo(out, jid, e);
  }
  return out;
}

/**
 * One folded record per journey started at least 24 h before `now`.
 * outcome = the terminal's outcome, or 'abandoned_unreported' (with the
 * furthest stage its capture / save events reached) when it never ended.
 */
function foldJourneys(events, now) {
  const nowMs = ms(now);
  const list = Array.isArray(events) ? events : [];
  const starts = startsByJourney(list);
  const ends = eventsByJourney(list, 'expense_journey_ended');
  const captures = eventsByJourney(list, 'expense_capture_result');
  const saves = eventsByJourney(list, 'expense_save_result');
  const out = [];
  for (const [jid, s] of starts) {
    const startTs = ms(s.timestamp);
    if (!(startTs < nowMs - DAY_MS)) continue; // not matured: may still end
    const sp = props(s);
    const terminal = terminalOf(ends.get(jid) || []);
    const tp = props(terminal);
    const ended = terminal !== null;
    out.push({
      jid,
      pid: str(s.distinct_id),
      startTs,
      entryPoint: str(sp.entry_point) || 'unknown',
      startKind: str(sp.start_kind),
      prevInputMethod: str(sp.prev_input_method),
      prevJourneyOutcome: str(sp.prev_journey_outcome),
      prevHadError: isTrue(sp.prev_had_error),
      terminal,
      outcome: ended ? str(tp.outcome) : 'abandoned_unreported',
      surface: ended ? str(tp.surface) : str(sp.surface),
      method: ended ? str(tp.final_input_method) : '',
      persistence: ended ? str(tp.persistence) : 'none',
      furthestStage: ended ? '' : saves.has(jid) ? 'saving' : captures.has(jid) ? 'capture' : 'entry',
      methodsPath: str(tp.methods_path),
      rowsExcludedBand: str(tp.rows_excluded_band),
      logDelay: str(tp.log_delay),
      itemsQueued: int(tp.items_queued, 0),
      errorCount: int(tp.error_count, 0),
      activeMs: int(tp.active_ms, -1),
      formMs: int(tp.form_ms, -1),
    });
  }
  return out.sort((a, b) => a.startTs - b.startTs || a.jid.localeCompare(b.jid));
}

/**
 * durable | pending | lost | unknown | not_saved for one folded journey.
 * Queued rows: the final state per `qk` is the resolution with the highest
 * `res_n` (then the latest timestamp); durable needs at least
 * max(items_queued, 1) rows synced / already on the server within 7 days of
 * the start and none parked or removed (rows the server refused at save time,
 * origin scanner_rejected, are already not-saved and never count as lost);
 * unresolved under 7 days is pending.
 */
function journeyDurability(journey, events, now) {
  if (!journey || !SAVED.has(journey.outcome)) return 'not_saved';
  if (journey.persistence === 'server_confirmed') return 'durable';
  if (journey.persistence !== 'local_queued' && journey.persistence !== 'mixed') return 'unknown';
  const finals = new Map();
  for (const e of Array.isArray(events) ? events : []) {
    if (e.event !== 'offline_record_resolved') continue;
    const p = props(e);
    if (str(p.journey_id) !== journey.jid || !str(p.qk)) continue;
    const key = [int(p.res_n, 0), ms(e.timestamp)];
    const prev = finals.get(str(p.qk));
    if (!prev || key[0] > prev.key[0] || (key[0] === prev.key[0] && key[1] > prev.key[1])) {
      finals.set(str(p.qk), { key, resolution: str(p.resolution), origin: str(p.origin), ts: ms(e.timestamp) });
    }
  }
  let ok = 0;
  let lost = 0;
  for (const f of finals.values()) {
    if (RESOLVED_OK.has(f.resolution) && f.ts <= journey.startTs + 7 * DAY_MS) ok += 1;
    // A row the server refused at save time is already "not saved" on the end.
    if (RESOLVED_LOST.has(f.resolution) && f.origin !== 'scanner_rejected') lost += 1;
  }
  if (lost > 0) return 'lost';
  if (ok >= Math.max(journey.itemsQueued, 1)) return 'durable';
  return ms(now) - journey.startTs < 7 * DAY_MS ? 'pending' : 'lost';
}

// ─── J1: completion by entry point ───────────────────────────────────────────

/**
 * user_open journeys only, one row per first entry point plus '(all)':
 * user-weighted completion (people with ≥ 1 durable journey ÷ people), pending
 * people (no durable journey yet, ≥ 1 pending), the flow-weighted figure and
 * the share of journeys that came from the heaviest person.
 */
function completionByEntry(events, now) {
  const journeys = foldJourneys(events, now).filter((j) => j.startKind === 'user_open');
  const groups = new Map();
  for (const j of journeys) {
    const state = journeyDurability(j, events, now);
    for (const key of [j.entryPoint, '(all)']) {
      if (!groups.has(key)) groups.set(key, new Map());
      const people = groups.get(key);
      const p = people.get(j.pid) || { journeys: 0, durable: 0, anyDurable: false, anyPending: false };
      p.journeys += 1;
      if (state === 'durable') {
        p.durable += 1;
        p.anyDurable = true;
      }
      if (state === 'pending') p.anyPending = true;
      people.set(j.pid, p);
    }
  }
  const rows = [];
  for (const [entryPoint, people] of groups) {
    const list = [...people.values()];
    const n = list.filter((p) => p.anyDurable).length;
    const flows = list.reduce((a, p) => a + p.journeys, 0);
    const durableFlows = list.reduce((a, p) => a + p.durable, 0);
    rows.push({
      entryPoint,
      people: list.length,
      peopleDurable: n,
      peoplePending: list.filter((p) => !p.anyDurable && p.anyPending).length,
      completionUserWeighted: ratio(n, list.length),
      journeys: flows,
      journeysDurable: durableFlows,
      completionFlowWeighted: ratio(durableFlows, flows),
      topPersonShare: ratio(Math.max(0, ...list.map((p) => p.journeys)), flows),
      status: rateStatus(n, list.length),
    });
  }
  return rows.sort((a, b) => b.people - a.people || a.entryPoint.localeCompare(b.entryPoint));
}

// ─── J4: assisted → typed fallback ───────────────────────────────────────────

function typedLater(journey, from) {
  if (!journey.terminal || !SAVED.has(journey.outcome)) return false;
  const path = journey.methodsPath ? journey.methodsPath.split('>') : [];
  const iFrom = path.indexOf(from);
  // Any typed step after `from`: the first typed step can come before it (typed>receipt_scan>typed).
  return iFrom >= 0 && path.slice(iFrom + 1).includes('typed');
}

function rowsFrom(groups, keys) {
  const rows = [];
  for (const g of groups.values()) {
    const failed = g.failed.size;
    const typed = [...g.typed].filter((pid) => g.failed.has(pid)).length;
    rows.push({
      ...Object.fromEntries(keys.map((k) => [k, g[k]])),
      peopleFailed: failed,
      peopleTypedAfter: typed,
      typedAfterRate: ratio(typed, failed),
      status: rateStatus(typed, failed),
    });
  }
  return rows.sort((a, b) => b.peopleFailed - a.peopleFailed);
}

/**
 * People whose assisted attempt (screenshot, receipt, voice) failed or was
 * cancelled, or who excluded scanned rows, and who then saved by typing:
 * in the same journey (`methods_path` shows typed after the assisted method)
 * or in the next journey within 30 minutes (its `prev_*` fields).
 */
function fallbackPeople(events, now) {
  const journeys = foldJourneys(events, now);
  const byJid = new Map(journeys.map((j) => [j.jid, j]));
  const inJourney = new Map();
  const touch = (key, from, failure, code) => {
    if (!inJourney.has(key)) inJourney.set(key, { fromMethod: from, failure, code, failed: new Set(), typed: new Set() });
    return inJourney.get(key);
  };
  const firstFailedCapture = new Map();
  for (const e of Array.isArray(events) ? events : []) {
    if (e.event !== 'expense_capture_result') continue;
    const p = props(e);
    const jid = str(p.journey_id);
    if (!byJid.has(jid) || !ASSISTED.has(str(p.input_method)) || !CAPTURE_FALLBACK_OUTCOMES.has(str(p.outcome))) continue;
    const prev = firstFailedCapture.get(jid);
    if (!prev || ms(e.timestamp) < ms(prev.timestamp)) firstFailedCapture.set(jid, e);
  }
  for (const [jid, e] of firstFailedCapture) {
    const j = byJid.get(jid);
    const p = props(e);
    const from = str(p.input_method);
    const g = touch(`${from}|${str(p.outcome)}|${str(p.error_code)}`, from, str(p.outcome), str(p.error_code));
    g.failed.add(j.pid);
    if (typedLater(j, from)) g.typed.add(j.pid);
  }
  for (const j of journeys) {
    if (!j.terminal || ['', '0'].includes(j.rowsExcludedBand)) continue;
    // The first assisted step, not path[0]: a failed or blocked typed save can come first.
    const from = j.methodsPath.split('>').find((m) => ASSISTED.has(m));
    if (!ASSISTED.has(from)) continue;
    const g = touch(`${from}|rows_excluded|`, from, 'rows_excluded', '');
    g.failed.add(j.pid);
    if (typedLater(j, from)) g.typed.add(j.pid);
  }

  const next = new Map();
  const nextGroup = (from, failure) => {
    const key = `${from}|${failure}`;
    if (!next.has(key)) next.set(key, { fromMethod: from, failure, failed: new Set(), typed: new Set() });
    return next.get(key);
  };
  for (const j of journeys) {
    if (j.terminal && ASSISTED.has(j.method) && (!NOT_A_FAILURE.has(j.outcome) || j.errorCount > 0)) {
      nextGroup(j.method, j.outcome).failed.add(j.pid);
    }
  }
  for (const j of journeys) {
    const failedBefore = ASSISTED.has(j.prevInputMethod) && (j.prevHadError || !NOT_A_FAILURE.has(j.prevJourneyOutcome));
    if (failedBefore && j.terminal && j.method === 'typed' && SAVED.has(j.outcome)) {
      nextGroup(j.prevInputMethod, j.prevJourneyOutcome).typed.add(j.pid);
    }
  }
  return {
    inJourney: rowsFrom(inJourney, ['fromMethod', 'failure', 'code']),
    nextJourney: rowsFrom(next, ['fromMethod', 'failure']),
  };
}

// ─── J6: time to log ─────────────────────────────────────────────────────────

/**
 * Saved journeys by final input method: median over people of each person's
 * median `active_ms`, and of `form_ms` for typed journeys. Same population as
 * the J6 HogQL: journeys in the fold (a start ≥ 24 h before `now`), so an end
 * without a start, or a journey still inside its first 24 h, is not counted.
 */
function timeToLog(events, now) {
  const byMethod = new Map();
  for (const j of foldJourneys(events, now)) {
    if (!SAVED.has(j.outcome) || j.activeMs < 0) continue;
    const method = j.method || '(none)';
    if (!byMethod.has(method)) byMethod.set(method, new Map());
    const people = byMethod.get(method);
    const person = people.get(j.pid) || { active: [], form: [] };
    person.active.push(j.activeMs);
    if (j.formMs >= 0) person.form.push(j.formMs);
    people.set(j.pid, person);
  }
  const rows = [];
  for (const [method, people] of byMethod) {
    const list = [...people.values()];
    rows.push({
      finalInputMethod: method,
      people: list.length,
      journeys: list.reduce((a, p) => a + p.active.length, 0),
      medianActiveMs: median(list.map((p) => median(p.active))),
      medianFormMsTyped: method === 'typed' ? median(list.map((p) => median(p.form)).filter((v) => v !== null)) : null,
      status: list.length < 20 ? 'insufficient sample' : 'ok',
    });
  }
  return rows.sort((a, b) => b.people - a.people || a.finalInputMethod.localeCompare(b.finalInputMethod));
}

// ─── J7: when, self vs reminder ──────────────────────────────────────────────

function dayPart(hour) {
  if (hour < 6) return '00-05';
  if (hour < 12) return '06-11';
  if (hour < 18) return '12-17';
  return '18-23';
}

/**
 * user_open journey starts by local day-part × weekday/weekend, user-normalised
 * (each person's starts weigh 1 in total), split into reminder-initiated
 * (`push_quick_add`, or a `notification_opened` by the same person in the 60
 * minutes before) and self-initiated. A start without a trustworthy local
 * clock lands in '(time unknown)'. Same population as the J7 HogQL: journeys
 * in the fold (started ≥ 24 h before `now`).
 */
function timingSplit(events, now) {
  const list = Array.isArray(events) ? events : [];
  const notifications = new Map();
  for (const e of list) if (e.event === 'notification_opened') addTo(notifications, str(e.distinct_id), ms(e.timestamp));
  const matured = new Set(foldJourneys(list, now).map((j) => j.jid));
  const starts = [...startsByJourney(list).entries()]
    .filter(([jid, e]) => matured.has(jid) && str(props(e).start_kind) === 'user_open')
    .map(([, e]) => e);
  const perPerson = new Map();
  for (const s of starts) perPerson.set(str(s.distinct_id), (perPerson.get(str(s.distinct_id)) || 0) + 1);
  const users = perPerson.size;
  const cells = new Map();
  for (const s of starts) {
    const p = props(s);
    const pid = str(s.distinct_id);
    const t = ms(s.timestamp);
    const opened = (notifications.get(pid) || []).some((n) => n <= t && n >= t - HOUR_MS);
    const initiation = str(p.entry_point) === 'push_quick_add' || opened ? 'reminder' : 'self';
    const offset = int(p.utc_offset_min, null);
    const wall = int(p.local_hour, null);
    let dayType = '(time unknown)';
    let part = '(time unknown)';
    if (offset !== null && wall !== null) {
      const local = new Date(t + offset * 60 * 1000);
      const hour = local.getUTCHours();
      if ([0, 1, 23].includes((hour - wall + 24) % 24)) {
        const iso = local.getUTCDay() === 0 ? 7 : local.getUTCDay();
        dayType = iso >= 6 ? 'weekend' : 'weekday';
        part = dayPart(hour);
      }
    }
    const key = `${initiation}|${dayType}|${part}`;
    const c = cells.get(key) || { initiation, dayType, dayPart: part, starts: 0, people: new Set(), weight: 0 };
    c.starts += 1;
    c.people.add(pid);
    c.weight += 1 / perPerson.get(pid);
    cells.set(key, c);
  }
  return [...cells.values()]
    .map((c) => ({
      initiation: c.initiation,
      dayType: c.dayType,
      dayPart: c.dayPart,
      starts: c.starts,
      people: c.people.size,
      userNormalisedShare: ratio(c.weight, users),
      status: c.people.size < 5 ? '<5 people' : 'ok',
    }))
    .sort((a, b) => `${a.initiation}|${a.dayType}|${a.dayPart}`.localeCompare(`${b.initiation}|${b.dayType}|${b.dayPart}`));
}

// ─── J9: reactivation trigger ────────────────────────────────────────────────

/**
 * Per person, the first journey start whose previous start was ≥ 7 local
 * days earlier; one row per entry point, user-weighted. A first-ever start is
 * not a reactivation.
 */
function reactivationTriggers(events) {
  const byPerson = new Map();
  for (const s of startsByJourney(Array.isArray(events) ? events : []).values()) addTo(byPerson, str(s.distinct_id), s);
  const firstReactivation = new Map();
  for (const [pid, list] of byPerson) {
    const sorted = list.slice().sort((a, b) => ms(a.timestamp) - ms(b.timestamp));
    let maxPrev = null;
    for (const s of sorted) {
      const day = dayIndex(localDay(s));
      if (maxPrev !== null && day - maxPrev >= 7) {
        firstReactivation.set(pid, str(props(s).entry_point) || 'unknown');
        break;
      }
      maxPrev = maxPrev === null ? day : Math.max(maxPrev, day);
    }
  }
  const total = firstReactivation.size;
  const counts = new Map();
  for (const entry of firstReactivation.values()) counts.set(entry, (counts.get(entry) || 0) + 1);
  return [...counts.entries()]
    .map(([entryPoint, people]) => ({ entryPoint, people, shareOfReactivated: ratio(people, total), status: people < 5 ? '<5 people' : 'ok' }))
    .sort((a, b) => b.people - a.people || a.entryPoint.localeCompare(b.entryPoint));
}

// ─── H1: schema-2 coverage (S8a) ─────────────────────────────────────────────

/** Platform: `$os_name`, else the native build (iOS from 100), else 'unknown' (lib.cjs osExpr). */
function osOf(e) {
  const p = props(e);
  if (str(p.$os_name)) return str(p.$os_name);
  const build = int(p.$app_build, null);
  if (build === null) return 'unknown';
  return build >= 100 ? 'iOS' : 'Android';
}

/** Monday (UTC) of the ISO week, YYYY-MM-DD. */
function isoWeekStart(t) {
  const d = new Date(t);
  const dow = d.getUTCDay() === 0 ? 7 : d.getUTCDay();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - (dow - 1))).toISOString().slice(0, 10);
}

/**
 * Weekly signed-in active app persons (non-internal, production or pre-v2
 * bundle, not an emulator) and how many of them sent schema-2 production
 * events, per OS (the person's latest that week) and 'all'.
 */
function coverage(events) {
  const people = new Map();
  for (const e of Array.isArray(events) ? events : []) {
    const p = props(e);
    const person = (e && e.person_properties) || {};
    const name = str(e.event);
    const activity = (name === '$screen' && !isTrue(p.resumed)) || (!name.startsWith('$') && !name.startsWith('Application '));
    const env = str(p.app_environment);
    const emulator = isTrue(p.$is_emulator);
    if (!activity || str(p.$lib) !== 'posthog-react-native' || isTrue(person.is_internal) || !str(person.first_seen_at)) continue;
    if (emulator || (env !== '' && env !== 'production')) continue;
    const t = ms(e.timestamp);
    const key = `${isoWeekStart(t)}|${str(e.distinct_id)}`;
    const cur = people.get(key) || { week: isoWeekStart(t), osTs: -Infinity, os: 'unknown', v2: false };
    if (t >= cur.osTs) {
      cur.osTs = t;
      cur.os = osOf(e);
    }
    if (int(p.analytics_schema, 0) >= 2 && env === 'production') cur.v2 = true;
    people.set(key, cur);
  }
  const rows = new Map();
  for (const person of people.values()) {
    for (const os of [person.os, 'all']) {
      const key = `${person.week}|${os}`;
      const r = rows.get(key) || { weekStart: person.week, os, signedInActive: 0, v2Senders: 0 };
      r.signedInActive += 1;
      if (person.v2) r.v2Senders += 1;
      rows.set(key, r);
    }
  }
  return [...rows.values()]
    .map((r) => ({
      ...r,
      coverage: ratio(r.v2Senders, r.signedInActive),
      status: r.signedInActive < 20 ? 'insufficient sample' : r.v2Senders / r.signedInActive >= 0.8 ? 'cutover-ready' : 'partial coverage',
    }))
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart) || a.os.localeCompare(b.os));
}

module.exports = {
  DAY_MS,
  median,
  rateStatus,
  terminalOf,
  foldJourneys,
  journeyDurability,
  completionByEntry,
  fallbackPeople,
  timeToLog,
  timingSplit,
  reactivationTriggers,
  coverage,
};
