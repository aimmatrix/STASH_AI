/**
 * scripts/posthog/expenseMetrics.cjs: the plain-JS reference folds behind the
 * "Stash v2 · Expense journeys" tiles (final_design §F.3), on hand-made event
 * streams. Pinned: which end is the terminal, abandoned_unreported, offline
 * durability through res_n, pending vs lost at 7 days, concurrent saves, user
 * vs flow weighting, typed fallback, the self/reminder timing split.
 *
 * Every canonical fixture event is also run through the catalogue validator,
 * so the fixtures cannot drift away from what the app is allowed to send.
 */

// Local-time maths in the reducers must not depend on the machine's zone: run in
// a zone with a clock change (25 Oct 2026) so an implementation using local
// Date getters would visibly break.
process.env.TZ = 'Europe/London';

import { validateCanonical, isCanonicalEvent } from '../lib/analyticsCatalogue';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';

/* eslint-disable @typescript-eslint/no-var-requires */
type Ev = { event: string; distinct_id: string; timestamp: string; properties: Record<string, unknown>; person_properties?: Record<string, unknown> };
type Journey = { jid: string; pid: string; outcome: string; furthestStage: string; persistence: string; startTs: number; itemsQueued: number };
const M = require('../scripts/posthog/expenseMetrics.cjs') as {
  DAY_MS: number;
  median: (xs: number[]) => number | null;
  foldJourneys: (events: Ev[], now: number | string | Date) => Journey[];
  journeyDurability: (j: Journey, events: Ev[], now: number | string | Date) => string;
  completionByEntry: (events: Ev[], now: number | string | Date) => Array<Record<string, unknown>>;
  fallbackPeople: (events: Ev[], now: number | string | Date) => { inJourney: Array<Record<string, unknown>>; nextJourney: Array<Record<string, unknown>> };
  timeToLog: (events: Ev[], now: number | string | Date) => Array<Record<string, unknown>>;
  timingSplit: (events: Ev[], now: number | string | Date) => Array<Record<string, unknown>>;
  reactivationTriggers: (events: Ev[]) => Array<Record<string, unknown>>;
  coverage: (events: Ev[]) => Array<Record<string, unknown>>;
};

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const NOW = Date.parse('2026-10-12T12:00:00Z');
const jid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const qk = (n: number) => `11111111-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** Context the SDK and before_send add; never part of the caller's canonical props. */
const CONTEXT = { local_hour: 13, utc_offset_min: 60, local_dow: 1 };

function ev(event: string, pid: string, ts: number, props: Record<string, unknown>, context: Record<string, unknown> = CONTEXT): Ev {
  return { event, distinct_id: pid, timestamp: new Date(ts).toISOString(), properties: { ...props, ...context } };
}

function started(id: string, pid: string, ts: number, o: { entry?: string; kind?: string; surface?: string; props?: Record<string, unknown>; context?: Record<string, unknown> } = {}): Ev {
  return ev('expense_journey_started', pid, ts, {
    journey_id: id, surface: o.surface ?? 'quick_expense', entry_point: o.entry ?? 'home_fab', start_kind: o.kind ?? 'user_open', net: 'online', ...o.props,
  }, o.context);
}

function ended(id: string, pid: string, ts: number, o: {
  outcome: string; persistence?: string; method?: string; path?: string; stage?: string; errors?: number;
  active?: number; form?: number; entry?: string; surface?: string; props?: Record<string, unknown>;
}): Ev {
  const saved = ['saved', 'partially_saved', 'duplicates_only'].includes(o.outcome);
  return ev('expense_journey_ended', pid, ts, {
    journey_id: id, surface: o.surface ?? 'quick_expense', surfaces_path: o.surface ?? 'quick_expense', entry_point: o.entry ?? 'home_fab',
    start_kind: 'user_open', outcome: o.outcome, persistence: o.persistence ?? (saved ? 'server_confirmed' : 'none'),
    last_stage: o.stage ?? (saved ? 'done' : 'form'), attempt_count: 1, save_try_count: saved ? 1 : 0, error_count: o.errors ?? 0,
    active_ms: o.active ?? 30_000, background_count: 0, net: 'online',
    ...(saved ? {} : { exit_via: 'close_button' }),
    ...(o.method ? { final_input_method: o.method } : {}),
    ...(o.path ? { methods_path: o.path } : {}),
    ...(o.form !== undefined ? { form_ms: o.form } : {}),
    ...o.props,
  });
}

function resolved(id: string, pid: string, ts: number, key: string, resolution: string, resN: number): Ev {
  return ev('offline_record_resolved', pid, ts, {
    origin: 'qe_offline', record_kind: 'expense', resolution, res_n: resN, attempts: resN, queue_age: '1_6h', trigger: 'netinfo', qk: key, journey_id: id,
    ...(resolution === 'parked' ? { park_reason: 'max_attempts', error_code: 'server' } : {}),
  });
}

function capture(id: string, pid: string, ts: number, method: string, outcome: string, code?: string): Ev {
  return ev('expense_capture_result', pid, ts, {
    journey_id: id, attempt_index: 1, surface: method === 'voice_dictation' ? 'voice' : 'scanner', input_method: method, outcome, net: 'online',
    ...(code ? { error_code: code } : {}), ...(outcome === 'cancelled' ? { cancel_point: 'picker' } : {}),
  });
}

/** Canonical props as the caller sent them: without the context the SDK / before_send added. */
function callerProps(e: Ev): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(e.properties)) {
    if (k.startsWith('$') || k in CONTEXT || ['feature', 'feature_area', 'policy_edits', 'analytics_schema', 'app_environment', 'ota_update_id'].includes(k)) continue;
    out[k] = v;
  }
  return out;
}

/** Every canonical fixture event must validate with zero edits against the P0 catalogue. */
function expectValidFixtures(events: Ev[]): void {
  for (const e of events.filter((x) => isCanonicalEvent(x.event))) {
    expect({ event: e.event, edits: validateCanonical(e.event, callerProps(e)).edits }).toEqual({ event: e.event, edits: 0 });
  }
  expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_'))).toEqual([]);
}

beforeEach(() => resetPolicyViolations());

describe('foldJourneys: the terminal and abandoned_unreported', () => {
  const t0 = NOW - 3 * DAY;
  const events = [
    started(jid(1), 'p1', t0),
    // The real end arrives first in the stream but carries the later timestamp ...
    ended(jid(1), 'p1', t0 + 60_000, { outcome: 'saved', method: 'typed' }),
    // ... a reconstructed end from a later launch has an EARLIER timestamp (last activity).
    ended(jid(1), 'p1', t0 + 30_000, { outcome: 'unconfirmed', stage: 'saving_server', props: { reconstructed: true, exit_via: 'process_ended_background' } }),
    // Only reconstructed ends: the earliest of them wins.
    started(jid(2), 'p2', t0),
    ended(jid(2), 'p2', t0 + 50_000, { outcome: 'abandoned', props: { reconstructed: true } }),
    ended(jid(2), 'p2', t0 + 40_000, { outcome: 'blocked', stage: 'gate_offline', props: { reconstructed: true } }),
    // Started 25 h ago, never ended, reached a capture: abandoned_unreported at 'capture'.
    started(jid(3), 'p3', NOW - 25 * HOUR, { surface: 'scanner', entry: 'home_daily_scan' }),
    capture(jid(3), 'p3', NOW - 25 * HOUR + MIN, 'screenshot_scan', 'rows'),
    // Started 23 h ago and never ended: not matured, so not folded at all.
    started(jid(4), 'p4', NOW - 23 * HOUR),
    // Started 30 h ago, no end, nothing after the entry.
    started(jid(5), 'p5', NOW - 30 * HOUR),
  ];

  it('uses fixtures the catalogue accepts', () => expectValidFixtures(events));

  const folded = M.foldJourneys(events, NOW);
  const byId = Object.fromEntries(folded.map((j) => [j.jid, j]));

  it('prefers a real end over a reconstructed one, even when the reconstructed end is earlier', () => {
    expect(byId[jid(1)].outcome).toBe('saved');
  });

  it('takes the earliest end when every end is reconstructed', () => {
    expect(byId[jid(2)].outcome).toBe('blocked');
  });

  it('folds a journey with no end after 24 h to abandoned_unreported with its furthest stage', () => {
    expect(byId[jid(3)]).toMatchObject({ outcome: 'abandoned_unreported', furthestStage: 'capture', persistence: 'none' });
    expect(byId[jid(5)]).toMatchObject({ outcome: 'abandoned_unreported', furthestStage: 'entry' });
  });

  it('leaves a journey started less than 24 h ago out of the fold (it may still end)', () => {
    expect(byId[jid(4)]).toBeUndefined();
    expect(folded).toHaveLength(4);
  });
});

describe('journeyDurability: offline rows through res_n', () => {
  const t0 = NOW - 3 * DAY;
  const queued = (id: string, items = 1) => [started(id, 'p', t0), ended(id, 'p', t0 + MIN, { outcome: 'saved', persistence: 'local_queued', method: 'typed', props: { items_queued: items } })];
  const state = (events: Ev[], id: string, now = NOW) => {
    const j = M.foldJourneys(events, now).find((x) => x.jid === id) as Journey;
    return M.journeyDurability(j, events, now);
  };

  it('parked (res_n 1) then synced (res_n 2) is durable', () => {
    const events = [...queued(jid(10)), resolved(jid(10), 'p', t0 + HOUR, qk(1), 'parked', 1), resolved(jid(10), 'p', t0 + 2 * HOUR, qk(1), 'synced', 2)];
    expectValidFixtures(events);
    expect(state(events, jid(10))).toBe('durable');
  });

  it('orders a row by res_n, so a device clock set back cannot make the parked state final', () => {
    const events = [...queued(jid(11)), resolved(jid(11), 'p', t0 + 2 * HOUR, qk(1), 'parked', 1), resolved(jid(11), 'p', t0 + HOUR, qk(1), 'synced', 2)];
    expect(state(events, jid(11))).toBe('durable');
  });

  it('parked only is lost', () => {
    const events = [...queued(jid(12)), resolved(jid(12), 'p', t0 + HOUR, qk(1), 'parked', 1)];
    expect(state(events, jid(12))).toBe('lost');
  });

  it('local_queued and unresolved is pending under 7 days and lost at 7 days', () => {
    const events = queued(jid(13));
    expect(state(events, jid(13))).toBe('pending');
    expect(state(events, jid(13), t0 + 7 * DAY + MIN)).toBe('lost');
  });

  it('a sync later than 7 days after the start does not make it durable', () => {
    const events = [...queued(jid(14)), resolved(jid(14), 'p', t0 + 8 * DAY, qk(1), 'synced', 1)];
    expect(state(events, jid(14), t0 + 9 * DAY)).toBe('lost');
  });

  it('needs at least items_queued rows on the server', () => {
    const events = [...queued(jid(15), 2), resolved(jid(15), 'p', t0 + HOUR, qk(1), 'synced', 1)];
    expect(state(events, jid(15))).toBe('pending');
    const both = [...events, resolved(jid(15), 'p', t0 + HOUR, qk(2), 'already_on_server', 1)];
    expect(state(both, jid(15))).toBe('durable');
  });

  it('a mixed scanner save: a row the server refused at save time and later parked is not a loss', () => {
    const id = jid(18);
    const scan = (key: string, resolution: string, origin: string) => ({
      ...resolved(id, 'p', t0 + HOUR, key, resolution, 1),
      properties: { ...resolved(id, 'p', t0 + HOUR, key, resolution, 1).properties, origin },
    });
    const events = [started(id, 'p', t0), ended(id, 'p', t0 + MIN, {
      outcome: 'partially_saved', persistence: 'mixed', method: 'screenshot_scan', props: { items_queued: 1 },
    }), scan(qk(1), 'synced', 'scanner_retry'), scan(qk(2), 'parked', 'scanner_rejected')];
    expectValidFixtures(events);
    expect(state(events, id)).toBe('durable');
    // A transient (retry) row that ends parked is still a loss.
    const retryLost = [...events.slice(0, 2), scan(qk(1), 'parked', 'scanner_retry')];
    expect(state(retryLost, id)).toBe('lost');
  });

  it('server_confirmed is durable without any resolution; a failed journey is not saved', () => {
    const events = [started(jid(16), 'p', t0), ended(jid(16), 'p', t0 + MIN, { outcome: 'saved', method: 'typed' }),
      started(jid(17), 'p', t0), ended(jid(17), 'p', t0 + MIN, { outcome: 'failed', props: { error_code: 'network' } })];
    expectValidFixtures(events);
    expect(state(events, jid(16))).toBe('durable');
    expect(state(events, jid(17))).toBe('not_saved');
  });
});

describe('completionByEntry: user-weighted headline, flow-weighted beside it', () => {
  const t0 = NOW - 5 * DAY;
  const events: Ev[] = [];
  // One heavy logger: 20 journeys, all durable.
  for (let i = 0; i < 20; i += 1) {
    events.push(started(jid(100 + i), 'heavy', t0 + i * HOUR), ended(jid(100 + i), 'heavy', t0 + i * HOUR + MIN, { outcome: 'saved', method: 'typed' }));
  }
  // Four light users: one journey each, none durable (one still pending offline).
  for (let i = 0; i < 3; i += 1) {
    events.push(started(jid(200 + i), `light${i}`, t0), ended(jid(200 + i), `light${i}`, t0 + MIN, { outcome: 'failed', props: { error_code: 'network' } }));
  }
  events.push(started(jid(203), 'light3', NOW - 2 * DAY),
    ended(jid(203), 'light3', NOW - 2 * DAY + MIN, { outcome: 'saved', persistence: 'local_queued', method: 'typed', props: { items_queued: 1 } }));
  // A concurrent double tap on save: two save results for ONE journey, still one journey.
  events.push(started(jid(300), 'light0', t0 + DAY),
    ev('expense_save_result', 'light0', t0 + DAY + MIN, { journey_id: jid(300), attempt_index: 1, save_try: 1, surface: 'quick_expense', input_method: 'typed', outcome: 'server_confirmed', net: 'online', concurrent: true }),
    ev('expense_save_result', 'light0', t0 + DAY + MIN, { journey_id: jid(300), attempt_index: 1, save_try: 2, surface: 'quick_expense', input_method: 'typed', outcome: 'server_confirmed', net: 'online', concurrent: true }),
    ended(jid(300), 'light0', t0 + DAY + 2 * MIN, { outcome: 'saved', method: 'typed', entry: 'home_fab' }));
  // A system redirect never enters a completion comparison.
  events.push(started(jid(400), 'redirected', t0, { entry: 'check_in_redirect', kind: 'system_redirect' }));

  it('uses fixtures the catalogue accepts', () => expectValidFixtures(events));

  const rows = M.completionByEntry(events, NOW);
  const all = rows.find((r) => r.entryPoint === '(all)') as Record<string, number>;

  it('counts people, not journeys, in the headline, and reports the flow-weighted rate and the top share beside it', () => {
    // heavy + light0 (via its concurrent-save journey) are durable: 2 of 5 people.
    expect(all.people).toBe(5);
    expect(all.peopleDurable).toBe(2);
    expect(all.completionUserWeighted).toBeCloseTo(2 / 5);
    // 25 user_open journeys: 20 heavy + 4 light + 1 concurrent-save journey; 21 durable.
    expect(all.journeys).toBe(25);
    expect(all.journeysDurable).toBe(21);
    expect(all.completionFlowWeighted).toBeCloseTo(21 / 25);
    expect(all.completionFlowWeighted).not.toBeCloseTo(all.completionUserWeighted as number);
    expect(all.topPersonShare).toBeCloseTo(20 / 25);
  });

  it('a concurrent second save try does not double count the journey or the person', () => {
    const light0Journeys = M.foldJourneys(events, NOW).filter((j) => j.pid === 'light0');
    expect(light0Journeys).toHaveLength(2);
  });

  it('reports pending people in their own column, not as failures', () => {
    expect(all.peoplePending).toBe(1);
  });

  it('marks a denominator under 20 people as insufficient sample', () => {
    expect(all.status).toBe('insufficient sample');
  });

  it('leaves system redirects out of every completion row', () => {
    expect(rows.find((r) => r.entryPoint === 'check_in_redirect')).toBeUndefined();
  });
});

describe('fallbackPeople: assisted → typed', () => {
  const t0 = NOW - 4 * DAY;
  const events = [
    // In-journey: a screenshot found nothing, the person typed it in the same journey.
    started(jid(500), 'a', t0, { surface: 'scanner', entry: 'home_daily_scan' }),
    capture(jid(500), 'a', t0 + MIN, 'screenshot_scan', 'empty'),
    ended(jid(500), 'a', t0 + 3 * MIN, { outcome: 'saved', method: 'typed', path: 'screenshot_scan>typed', surface: 'quick_expense', entry: 'home_daily_scan' }),
    // In-journey: a timeout and the person gave up.
    started(jid(501), 'b', t0, { surface: 'scanner', entry: 'home_daily_scan' }),
    capture(jid(501), 'b', t0 + MIN, 'screenshot_scan', 'error', 'timeout'),
    ended(jid(501), 'b', t0 + 2 * MIN, { outcome: 'abandoned', method: 'screenshot_scan', path: 'screenshot_scan', surface: 'scanner', entry: 'home_daily_scan', errors: 1, stage: 'extracting' }),
    // Next journey: a receipt scan failed, a typed journey 10 minutes later saved it.
    started(jid(502), 'c', t0, { surface: 'scanner', entry: 'scan_again' }),
    ended(jid(502), 'c', t0 + MIN, { outcome: 'failed', method: 'receipt_scan', path: 'receipt_scan', surface: 'scanner', entry: 'scan_again', errors: 1, stage: 'saving_server', props: { error_code: 'server' } }),
    started(jid(503), 'c', t0 + 11 * MIN, { props: { prev_journey_outcome: 'failed', prev_had_error: true, prev_input_method: 'receipt_scan' } }),
    ended(jid(503), 'c', t0 + 12 * MIN, { outcome: 'saved', method: 'typed', path: 'typed' }),
    // In-journey, after a typed save that did not go through: typed, then a receipt scan that errored,
    // then typed again and saved. The FIRST 'typed' is before the scan; the recovery still counts.
    started(jid(504), 'd', t0),
    capture(jid(504), 'd', t0 + 2 * MIN, 'receipt_scan', 'error', 'timeout'),
    ended(jid(504), 'd', t0 + 4 * MIN, { outcome: 'saved', method: 'typed', path: 'typed>receipt_scan>typed' }),
    // Rows excluded from a screenshot scan that came after a typed attempt: the assisted method is the
    // screenshot, not the first step of the path.
    started(jid(505), 'e', t0),
    ended(jid(505), 'e', t0 + 4 * MIN, { outcome: 'saved', method: 'typed', path: 'typed>screenshot_scan>typed', props: { rows_excluded_band: '1' } }),
  ];

  it('uses fixtures the catalogue accepts', () => expectValidFixtures(events));

  const out = M.fallbackPeople(events, NOW);

  it('finds the in-journey typed fallback through methods_path, split by capture outcome and error code', () => {
    expect(out.inJourney.find((r) => r.failure === 'empty')).toMatchObject({ fromMethod: 'screenshot_scan', peopleFailed: 1, peopleTypedAfter: 1 });
    expect(out.inJourney.find((r) => r.failure === 'error' && r.fromMethod === 'screenshot_scan')).toMatchObject({ code: 'timeout', peopleFailed: 1, peopleTypedAfter: 0 });
  });

  it('counts a typed step after the assisted one even when the path already starts with typed', () => {
    expect(out.inJourney.find((r) => r.failure === 'error' && r.fromMethod === 'receipt_scan')).toMatchObject({
      code: 'timeout', peopleFailed: 1, peopleTypedAfter: 1,
    });
    expect(out.inJourney.find((r) => r.failure === 'rows_excluded')).toMatchObject({
      fromMethod: 'screenshot_scan', peopleFailed: 1, peopleTypedAfter: 1,
    });
  });

  it('finds the next-journey typed fallback through the prev_* fields', () => {
    expect(out.nextJourney.find((r) => r.fromMethod === 'receipt_scan')).toMatchObject({
      failure: 'failed', peopleFailed: 1, peopleTypedAfter: 1, status: 'insufficient sample',
    });
    // The abandoned screenshot journey had no follow-up journey: failed, not typed after.
    expect(out.nextJourney.find((r) => r.fromMethod === 'screenshot_scan')).toMatchObject({
      failure: 'abandoned', peopleFailed: 1, peopleTypedAfter: 0,
    });
    expect(out.nextJourney).toHaveLength(2);
  });
});

describe('timingSplit: local time, self vs reminder', () => {
  // Saturday 10 Oct 2026, 19:10 UTC = 20:10 BST (offset +60).
  const sat = Date.parse('2026-10-10T19:10:00Z');
  const bst = { utc_offset_min: 60, local_hour: 20, local_dow: 6 };
  const events = [
    started(jid(600), 'r1', sat, { entry: 'push_quick_add', context: bst }),
    started(jid(601), 'r2', sat, { context: bst }),
    ev('notification_opened', 'r2', sat - 30 * MIN, { action: 'scan_expenses' }, bst),
    started(jid(602), 's1', sat, { context: bst }),
    ev('notification_opened', 's1', sat - 90 * MIN, { action: 'scan_expenses' }, bst),
    // A device clock that disagrees with its own offset: time unknown, never a heatmap cell.
    started(jid(603), 's2', sat, { context: { utc_offset_min: 60, local_hour: 9, local_dow: 6 } }),
    // Monday 12 Oct 07:30 UTC = 08:30 BST.
    started(jid(604), 's1', Date.parse('2026-10-12T07:30:00Z'), { context: { utc_offset_min: 60, local_hour: 8, local_dow: 1 } }),
    // Started 23 h before the read: not matured, so outside the J7 population.
    started(jid(605), 's3', Date.parse('2026-10-12T13:00:00Z'), { context: { utc_offset_min: 60, local_hour: 14, local_dow: 1 } }),
  ];

  it('uses fixtures the catalogue accepts', () => expectValidFixtures(events));

  // Read on Tue 13 Oct 12:00 UTC: jid 604 is 28.5 h old (in), jid 605 23 h old (out).
  const AT = Date.parse('2026-10-13T12:00:00Z');
  const rows = M.timingSplit(events, AT);
  const cell = (initiation: string, dayType: string, dayPart: string) =>
    rows.find((r) => r.initiation === initiation && r.dayType === dayType && r.dayPart === dayPart);

  it('counts push_quick_add and a notification ≤ 60 min before as reminder-initiated', () => {
    expect(cell('reminder', 'weekend', '18-23')).toMatchObject({ starts: 2, people: 2 });
  });

  it('counts a notification 90 minutes before as self-initiated', () => {
    expect(cell('self', 'weekend', '18-23')).toMatchObject({ starts: 1, people: 1 });
    expect(cell('self', 'weekday', '06-11')).toMatchObject({ starts: 1, people: 1 });
  });

  it('puts a suspect device clock in time unknown', () => {
    expect(cell('self', '(time unknown)', '(time unknown)')).toMatchObject({ starts: 1 });
  });

  it('only counts starts whose journey has matured (≥ 24 h), like the J7 HogQL', () => {
    expect(rows.reduce((a, r) => a + (r.starts as number), 0)).toBe(5);
    expect(rows.some((r) => r.dayType === 'weekday' && r.dayPart === '12-17')).toBe(false);
  });

  it('is user-normalised: every person weighs 1 in total', () => {
    const total = rows.reduce((a, r) => a + (r.userNormalisedShare as number), 0);
    expect(total).toBeCloseTo(1);
    // s1 has two starts, so each of them weighs 1/2 of 1/4.
    expect(cell('self', 'weekday', '06-11')?.userNormalisedShare).toBeCloseTo(0.5 / 4);
  });
});

describe('timeToLog, reactivationTriggers and coverage', () => {
  it('takes the median of per-person medians, so a heavy user cannot set the figure', () => {
    const t0 = NOW - 2 * DAY;
    const events: Ev[] = [];
    const journey = (n: number, pid: string, at: number, o: Parameters<typeof ended>[3]) =>
      events.push(started(jid(n), pid, at - MIN), ended(jid(n), pid, at, o));
    for (let i = 0; i < 9; i += 1) journey(700 + i, 'heavy', t0, { outcome: 'saved', method: 'typed', active: 5_000, form: 4_000 });
    journey(710, 'x', t0, { outcome: 'saved', method: 'typed', active: 60_000, form: 50_000 });
    journey(711, 'y', t0, { outcome: 'saved', method: 'typed', active: 80_000, form: 70_000 });
    journey(712, 'z', t0, { outcome: 'failed', method: 'typed', active: 1_000, props: { error_code: 'network' } });
    expectValidFixtures(events);
    const typed = M.timeToLog(events, NOW).find((r) => r.finalInputMethod === 'typed');
    expect(typed).toMatchObject({ people: 3, journeys: 11, medianActiveMs: 60_000, medianFormMsTyped: 50_000 });
    expect(M.median([1, 2, 3, 4])).toBe(2.5);
  });

  it('times the J6 population only: no end without a start, no journey younger than 24 h', () => {
    const t0 = NOW - 2 * DAY;
    const events: Ev[] = [
      started(jid(730), 'x', t0 - MIN), ended(jid(730), 'x', t0, { outcome: 'saved', method: 'typed', active: 60_000, form: 50_000 }),
      // An end whose start never arrived (or fell outside the window).
      ended(jid(731), 'x', t0, { outcome: 'saved', method: 'typed', active: 1_000, form: 900 }),
      // Started 23 h before the read: still inside its first day.
      started(jid(732), 'w', NOW - 23 * HOUR), ended(jid(732), 'w', NOW - 23 * HOUR + MIN, { outcome: 'saved', method: 'typed', active: 2_000, form: 1_500 }),
    ];
    expectValidFixtures(events);
    expect(M.timeToLog(events, NOW)).toEqual([
      expect.objectContaining({ finalInputMethod: 'typed', people: 1, journeys: 1, medianActiveMs: 60_000, medianFormMsTyped: 50_000 }),
    ]);
  });

  it('names the entry point of the first journey after a gap of ≥ 7 local days, once per person', () => {
    const lagos = { utc_offset_min: 60, local_hour: 0, local_dow: 1 };
    const events = [
      started(jid(800), 'p', Date.parse('2026-09-01T10:00:00Z')),
      started(jid(801), 'p', Date.parse('2026-09-10T10:00:00Z'), { entry: 'push_quick_add' }),
      started(jid(802), 'p', Date.parse('2026-09-30T10:00:00Z'), { entry: 'whats_new' }),
      // 6 UTC calendar days (1 → 7 Sep), but 7 local days: 23:30 UTC is 00:30 on 8 Sep at UTC+1.
      started(jid(803), 'q', Date.parse('2026-09-01T10:00:00Z')),
      started(jid(804), 'q', Date.parse('2026-09-07T23:30:00Z'), { entry: 'weekly_recap', context: lagos }),
      // First-ever journey: not a reactivation.
      started(jid(805), 'r', Date.parse('2026-09-20T10:00:00Z'), { entry: 'shake' }),
    ];
    expectValidFixtures(events);
    expect(M.reactivationTriggers(events)).toEqual([
      expect.objectContaining({ entryPoint: 'push_quick_add', people: 1, shareOfReactivated: 0.5 }),
      expect.objectContaining({ entryPoint: 'weekly_recap', people: 1, shareOfReactivated: 0.5 }),
    ]);
  });

  it('measures schema-2 coverage of signed-in active people per OS, without internal, emulator or dev builds', () => {
    const at = Date.parse('2026-10-06T10:00:00Z');
    const person = { first_seen_at: '2026-09-01' };
    const app = (pid: string, props: Record<string, unknown>, pp: Record<string, unknown> = person): Ev => ({
      event: 'transaction_logged', distinct_id: pid, timestamp: new Date(at).toISOString(),
      properties: { $lib: 'posthog-react-native', ...props }, person_properties: pp,
    });
    const events = [
      app('a', { $os_name: 'iOS', analytics_schema: 2, app_environment: 'production' }),
      app('b', { $app_build: 150 }),                                               // pre-v2 iOS build
      app('c', { $app_build: 21 }),                                                // pre-v2 Android build
      app('d', { $os_name: 'Android', analytics_schema: 2, app_environment: 'production' }),
      app('e', { $os_name: 'iOS', analytics_schema: 2, app_environment: 'development' }), // dev build: out
      app('f', { $os_name: 'iOS', analytics_schema: 2, app_environment: 'production', $is_emulator: true }), // simulator: out
      app('g', { $os_name: 'iOS', analytics_schema: 2, app_environment: 'production' }, { ...person, is_internal: true }), // internal: out
      app('h', { $os_name: 'iOS', analytics_schema: 2, app_environment: 'production' }, {}),  // never signed in: out
      { ...app('i', { $os_name: 'iOS' }), event: 'Application Opened' },          // lifecycle is not activity
    ];
    const rows = M.coverage(events);
    const at2 = (os: string) => rows.find((r) => r.os === os);
    expect(at2('iOS')).toMatchObject({ weekStart: '2026-10-05', signedInActive: 2, v2Senders: 1 });
    expect(at2('Android')).toMatchObject({ signedInActive: 2, v2Senders: 1 });
    expect(at2('all')).toMatchObject({ signedInActive: 4, v2Senders: 2, coverage: 0.5, status: 'insufficient sample' });
  });
});
