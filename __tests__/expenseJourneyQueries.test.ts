/**
 * scripts/posthog/expenseJourneyQueries.cjs: the HogQL behind "Stash v2 ·
 * Expense journeys" (J1-J9) and "Stash v2 · Measurement health" (H1-H3).
 * The SQL cannot run here (no PostHog), so what is pinned is its shape: every
 * chart reads canonical events through the one shared filter, sets a LIMIT,
 * never counts a population whose window is still open (final_design §F.3),
 * and the privacy guard is generated from the catalogue, not hand-written.
 */

import fs from 'node:fs';
import path from 'node:path';
import { validateCanonical } from '../lib/analyticsCatalogue';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';

/* eslint-disable @typescript-eslint/no-var-requires */
const H = require('../scripts/posthog/lib.cjs') as {
  canonicalFilterSql: () => string;
  osExpr: () => string;
  localTimeExpr: () => string;
  clockOkSql: () => string;
};
const EJ = require('../scripts/posthog/expenseJourneyQueries.cjs') as {
  WINDOW_DAYS: number;
  TERMINAL_KEY: string;
  RESOLUTION_KEY: string;
  maturedWindowSql: (days?: number, closeDays?: number) => string;
  lookupWindowSql: (days: number, population: string) => string;
  CHARTS: Record<string, () => string>;
  privacyGuardSql: (catalogue: unknown) => string;
  privacyGuardModel: (catalogue: unknown) => GuardModel;
  privacyGuardIssues: (model: GuardModel, event: string, properties: Record<string, unknown>) => Array<{ key: string; issue: string }>;
};
type GuardModel = {
  events: Array<{ name: string; allowed: string[]; ints: string[]; longStrings: string[] }>;
  removed: Map<string, string[]>;
  legacyLongStrings: string[];
};
type Catalogue = {
  canonical_events: Record<string, { props: Record<string, { t: string }> }>;
  changelog?: Array<Record<string, unknown>>;
  [key: string]: unknown;
};
const SAMPLE = require('./fixtures/catalogue.sample.json') as Catalogue;
const REAL_CATALOGUE = path.join(__dirname, '..', 'docs', 'analytics', 'catalogue.json');

const charts = (): Array<[string, string]> => [
  ...Object.entries(EJ.CHARTS).map(([id, fn]) => [id, fn()] as [string, string]),
  ['H3', EJ.privacyGuardSql(SAMPLE)],
];

/**
 * Every `timestamp >= now() - …` lower bound must be closed (an upper bound at
 * least a day before now) or a lookup restricted to an already-chosen
 * population (`… IN (SELECT …)`): an open period can never enter a rate.
 */
function openWindows(sql: string): string[] {
  const bad: string[] = [];
  for (const m of sql.matchAll(/timestamp >= now\(\) - INTERVAL (\d+) DAY( AND [^\n]*)?/g)) {
    const rest = m[2] ?? '';
    const closed = /^ AND timestamp < now\(\) - INTERVAL ([1-9]\d*) DAY/.exec(rest);
    const lookup = /^ AND [^\n]* IN \(SELECT /.test(rest);
    if (!closed && !lookup) bad.push(m[0]);
  }
  return bad;
}

describe('every v2 chart', () => {
  it('has twelve tiles: J1-J9 and H1-H3', () => {
    expect(charts().map(([id]) => id)).toEqual(['J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J7', 'J8', 'J9', 'H1', 'H2', 'H3']);
  });

  it.each(charts())('%s reads canonical events through the shared filter and sets a LIMIT', (_id, sql) => {
    expect(sql).toContain(H.canonicalFilterSql());
    expect(sql).toMatch(/\nLIMIT \d+\s*$/);
  });

  it.each(charts())('%s never counts an open window', (_id, sql) => {
    expect(openWindows(sql)).toEqual([]);
    // At least one population closed a day or more before now (or a complete week).
    expect(sql).toMatch(/timestamp < now\(\) - INTERVAL [1-9]\d* DAY|timestamp < toStartOfWeek\(now\(\), 1\)/);
    // No "up to now" population windows of any other shape.
    expect(sql).not.toMatch(/timestamp <=? now\(\)(?! -)/);
    expect(sql).not.toMatch(/timestamp > now\(\)/);
  });

  it('the open-window check itself catches an open population', () => {
    expect(openWindows('WHERE timestamp >= now() - INTERVAL 30 DAY\n  AND x')).toHaveLength(1);
    expect(openWindows('WHERE timestamp >= now() - INTERVAL 30 DAY AND timestamp < now() - INTERVAL 0 DAY')).toHaveLength(1);
    expect(openWindows(EJ.maturedWindowSql())).toEqual([]);
    expect(openWindows(EJ.lookupWindowSql(31, 'person_id IN (SELECT pid FROM starts)'))).toEqual([]);
  });
});

describe('the journey fold', () => {
  it('matures journeys for 24 h: started 1-29 days ago', () => {
    expect(EJ.WINDOW_DAYS).toBe(28);
    expect(EJ.maturedWindowSql()).toBe('timestamp >= now() - INTERVAL 29 DAY AND timestamp < now() - INTERVAL 1 DAY');
  });

  it('takes the first real end, then the earliest reconstructed one, as the terminal', () => {
    expect(EJ.TERMINAL_KEY).toBe("tuple(if(toString(properties.reconstructed) = 'true', 1, 0), timestamp)");
    const j2 = EJ.CHARTS.J2();
    expect(j2).toContain(`argMin(coalesce(toString(properties.outcome), ''), ${EJ.TERMINAL_KEY}) AS end_outcome`);
    expect(j2).toContain("if(ifNull(e.has_end, 0) = 1, e.end_outcome, 'abandoned_unreported') AS outcome");
    expect(j2).toContain("multiIf(ifNull(t.has_save, 0) = 1, 'saving', ifNull(t.has_capture, 0) = 1, 'capture', 'entry')");
  });

  it('decides offline durability from the final state per qk (res_n, then time) and items_queued', () => {
    // The full fold (J1-J4 and the scorecard).
    const j2 = EJ.CHARTS.J2();
    expect(EJ.RESOLUTION_KEY).toBe('tuple(ifNull(toInt(properties.res_n), 0), timestamp)');
    expect(j2).toContain(`argMax(coalesce(toString(properties.resolution), ''), ${EJ.RESOLUTION_KEY}) AS final_resolution`);
    expect(j2).toContain("r.final_ts <= s.start_ts + INTERVAL 7 DAY");
    expect(j2).toContain("ifNull(r.ok_n, 0) >= greatest(ifNull(e.end_items_queued, 0), 1), 'durable'");
    expect(j2).toContain("s.start_ts > now() - INTERVAL 7 DAY, 'pending'");
  });

  it('J5 folds durability in one scan with the same terminal, final state and ladder', () => {
    const j5 = EJ.CHARTS.J5();
    // One canonical events scan for the journeys (the full fold makes five).
    expect(j5).not.toContain('FROM starts');
    expect(j5.split('FROM events')).toHaveLength(5); // start_ids, jrows, disc, so
    expect(j5).toContain(`argMinIf(coalesce(toString(properties.outcome), ''), ${EJ.TERMINAL_KEY}, event = 'expense_journey_ended') AS end_outcome`);
    expect(j5).toContain(`argMaxIf(coalesce(toString(properties.resolution), ''), ${EJ.RESOLUTION_KEY}, event = 'offline_record_resolved') AS final_resolution`);
    expect(j5).toContain('argMinIf(person_id, timestamp, event = \'expense_journey_started\' AND timestamp >= now() - INTERVAL 29 DAY AND timestamp < now() - INTERVAL 1 DAY) AS pid');
    expect(j5).toContain("arrayCount(ts -> ts <= start_ts + INTERVAL 7 DAY, synced_ts) >= greatest(end_items_queued, 1), 'durable'");
    expect(j5).toContain("start_ts > now() - INTERVAL 7 DAY, 'pending'");
    // The population is a canonical start in the matured window, as in the full fold.
    expect(j5).toContain("HAVING max(if(qk = '' AND starts_n > 0, 1, 0)) = 1");
    // UNION ALL needs one type per column: Int64 `toInt(0)` against UInt64 counts fails (HTTP 500).
    expect(j5).not.toContain('toInt(0)');
    // Discards are per sign-out, never joined to journeys.
    expect(j5).toContain("event = 'offline_queue_discarded'");
    expect(j5).toContain("event = 'sign_out'");
  });
});

describe('the charts', () => {
  it('J1 compares completion on user_open journeys only, user-weighted, with the flow-weighted figure and top share', () => {
    const sql = EJ.CHARTS.J1();
    expect(sql).toContain("WHERE start_kind = 'user_open'");
    for (const column of ['people_durable', 'people_pending', 'completion_user_weighted', 'completion_flow_weighted', 'top_person_share', 'status']) {
      expect(sql).toContain(`AS ${column}`);
    }
    expect(sql).toContain("arrayJoin([entry_point, '(all)'])");
    expect(sql).toContain("count() < 20, 'insufficient sample'");
  });

  it('J3 only counts failures and keeps the journeys that still saved beside them', () => {
    const sql = EJ.CHARTS.J3();
    expect(sql).toContain("('error', 'blocked', 'empty', 'unparseable')");
    expect(sql).toContain("('failed', 'partial', 'unconfirmed', 'blocked')");
    expect(sql).toContain('AS journeys_saved_after');
  });

  it('J4 finds typed fallback in the journey (methods_path) and in the next one (prev_* fields)', () => {
    const sql = EJ.CHARTS.J4();
    const path = "splitByChar('>', e.end_methods_path)";
    expect(sql).toContain(path);
    // Any typed step AFTER the assisted one: indexOf(path, 'typed') is the first typed step, which can
    // come before it (typed>receipt_scan>typed), so it must not decide the fallback.
    expect(sql).toContain(`has(arraySlice(${path}, indexOf(${path}, c.from_method) + 1), 'typed')`);
    expect(sql).not.toContain(`indexOf(${path}, 'typed')`);
    // Rows excluded belong to the first assisted step, not to whatever step came first.
    const firstAssisted = `arrayFirst(x -> x IN ('screenshot_scan', 'receipt_scan', 'voice_dictation'), ${path})`;
    expect(sql).toContain(`${firstAssisted} AS from_method, 'rows_excluded' AS failure`);
    expect(sql).toContain(`has(arraySlice(${path}, indexOf(${path}, ${firstAssisted}) + 1), 'typed')`);
    expect(sql).not.toContain(`${path}[1]`);
    expect(sql).toContain('s.prev_input_method AS from_method');
    expect(sql).toContain("'rows_excluded' AS failure");
    expect(sql).not.toMatch(/IN \(SELECT [^)]*WHERE t\./); // no correlated subquery (ClickHouse has none)
  });

  it('J7 uses the event\'s own local time and splits reminder from self-initiated starts', () => {
    const sql = EJ.CHARTS.J7();
    expect(sql).toContain(H.localTimeExpr());
    expect(sql).toContain(H.clockOkSql());
    expect(sql).toContain("s.entry_point = 'push_quick_add'");
    expect(sql).toContain("event = 'notification_opened'");
    expect(sql).toContain('n.n_ts >= s.start_ts - INTERVAL 60 MINUTE');
    expect(sql).toContain('user_normalised_share');
  });

  it('J9 reads a gap of ≥ 7 local days, user-weighted', () => {
    const sql = EJ.CHARTS.J9();
    expect(sql).toContain("dateDiff('day', p.prev_day, s.local_day) >= 7");
    expect(sql).toContain('argMin(s.entry_point, s.start_ts) AS entry_point');
  });

  it('H1 measures coverage per OS (never guessed) and per OTA update, against all signed-in active persons', () => {
    const sql = EJ.CHARTS.H1();
    expect(sql).toContain(H.osExpr());
    expect(H.osExpr()).toContain("'unknown'");
    expect(sql).toContain('ota_update_id');
    expect(sql).toContain('>= 0.8');
    expect(sql).toContain("'provisional', 'final'");
  });

  it('H2 labels populations instead of filtering them', () => {
    const sql = EJ.CHARTS.H2();
    expect(sql).toContain("'anonymous_unlabelled'");
    expect(sql).toContain("event = 'analytics_delivery_issue'");
    expect(sql).toContain("durability = 'durable' AND persistence = 'server_confirmed'");
  });
});

describe('H3: the privacy guard is generated from the catalogue', () => {
  const sql = EJ.privacyGuardSql(SAMPLE);

  it('allows exactly each canonical event\'s own props', () => {
    for (const [name, spec] of Object.entries(SAMPLE.canonical_events)) {
      expect(sql).toContain(`event = '${name}'`);
      for (const prop of Object.keys(spec.props)) expect(sql).toContain(`'${prop}'`);
    }
  });

  it('changes when the catalogue changes', () => {
    const changed = JSON.parse(JSON.stringify(SAMPLE));
    changed.canonical_events.expense_journey_ended.props.zz_new_prop = { t: 'int', min: 0, max: 9 };
    const next = EJ.privacyGuardSql(changed);
    expect(sql).not.toContain('zz_new_prop');
    expect(next).toContain("'zz_new_prop'");
    expect(EJ.privacyGuardModel(changed).events.find((e) => e.name === 'expense_journey_ended')?.ints).toContain('zz_new_prop');
  });

  it('flags removed keys coming back, and checks unlisted keys on canonical events only', () => {
    const model = EJ.privacyGuardModel(SAMPLE);
    expect(model.removed.get('goal_invite_shared')).toEqual(['invite_code']);
    // Legacy events have no per-event key list in the catalogue: their unlisted branch is 0.
    expect(sql).toMatch(/, 0\), 'unlisted_key'/);
    expect(sql).toContain("event = 'goal_invite_shared', has(['invite_code'], k)");
    expect(sql).toContain("'removed_key'");
  });

  it('flags numbers on untyped keys, long non-id strings and unlisted keys, and never selects a value', () => {
    for (const issue of ['unlisted_key', 'number_on_untyped_key', 'long_string_on_non_id_key']) expect(sql).toContain(`'${issue}'`);
    const ended = EJ.privacyGuardModel(SAMPLE).events.find((e) => e.name === 'expense_journey_ended');
    expect(ended?.ints).toEqual(expect.arrayContaining(['active_ms', 'items_queued', 'form_ms']));
    expect(ended?.longStrings).toEqual(expect.arrayContaining(['journey_id', 'surfaces_path']));
    const outer = sql.slice(0, sql.indexOf('FROM ('));
    expect(outer).toMatch(/^SELECT\s+event,\s+k AS property,\s+issue,\s+count\(\) AS events,\s+uniq\(pid\) AS persons\s+$/);
    expect(sql).toContain('NOT startsWith(k, \'$\')');
  });
});

/**
 * The guard's verdict on realistic events, against the sample and (when it has
 * been generated) the real catalogue: what the app legitimately sends must
 * never become a row in a tile that says "any row is a bug".
 */
const catalogues: Array<[string, Catalogue]> = [
  ['the sample catalogue', SAMPLE],
  ...(fs.existsSync(REAL_CATALOGUE)
    ? [['docs/analytics/catalogue.json', JSON.parse(fs.readFileSync(REAL_CATALOGUE, 'utf8')) as Catalogue] as [string, Catalogue]]
    : []),
];

/** onboarding_offer's changelog entry: `reason` dropped on action 'failed' only (still sent when skipped). */
const OFFER_SEMANTICS_FIX = {
  added_props: [], event: 'onboarding_offer', kind: 'semantics_fix', removed_props: ['reason'], schema: 2,
  detail: "when action:'failed': error_code from purchaseErrorCode, no raw reason",
};

describe.each(catalogues)('H3 verdicts against %s', (_label, catalogue) => {
  const withOfferFix: Catalogue = {
    ...catalogue,
    changelog: [...(catalogue.changelog ?? []).filter((c) => c.event !== 'onboarding_offer'), OFFER_SEMANTICS_FIX],
  };
  const model = EJ.privacyGuardModel(withOfferFix);
  const UUID = '0b6f3c2e-8f1a-4c7d-9e2b-5a4d3c2b1a09';
  const caller = {
    journey_id: UUID, surface: 'quick_expense', entry_point: 'home_fab', start_kind: 'user_open', net: 'online',
    host: 'route', prefill_kind: 'none', scan_access: 'pro', legacy_entry: 'home',
    prev_input_method: 'typed', prev_journey_outcome: 'saved', prev_had_error: false,
  };
  const context = {
    analytics_schema: 2, local_hour: 13, local_dow: 1, utc_offset_min: 60, policy_edits: 1,
    app_environment: 'production', ota_update_id: UUID, ota_embedded: false, ota_emergency: false,
    feature: 'expenses', feature_area: 'money', market_device: 'uk',
    $os_name: 'iOS', $lib: 'posthog-react-native', $app_build: '150', $screen_name: 'quick-expense',
  };

  beforeEach(() => resetPolicyViolations());

  it('a realistic expense_journey_started (canonical props + every context key) is clean', () => {
    expect(validateCanonical('expense_journey_started', caller).edits).toBe(0);
    expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_'))).toEqual([]);
    const spec = model.events.find((e) => e.name === 'expense_journey_started');
    const sent: Record<string, unknown> = { ...caller, ...context };
    const plain = Object.keys(sent).filter((k) => !k.startsWith('$'));
    expect(plain.filter((k) => !spec?.allowed.includes(k))).toEqual([]);
    expect(plain.filter((k) => typeof sent[k] === 'number' && !spec?.ints.includes(k))).toEqual([]);
    expect(spec?.ints).toEqual(expect.arrayContaining(['analytics_schema', 'local_dow', 'local_hour', 'policy_edits', 'utc_offset_min']));
    expect(EJ.privacyGuardIssues(model, 'expense_journey_started', sent)).toEqual([]);
  });

  it('still flags an unlisted key, a number on a non-int key and a long non-id string on a canonical event', () => {
    expect(EJ.privacyGuardIssues(model, 'expense_journey_started', { ...caller, merchant: 'x' })).toEqual([{ key: 'merchant', issue: 'unlisted_key' }]);
    expect(EJ.privacyGuardIssues(model, 'expense_journey_started', { ...caller, surface: 12 })).toEqual([{ key: 'surface', issue: 'number_on_untyped_key' }]);
    expect(EJ.privacyGuardIssues(model, 'expense_journey_started', { ...caller, feature: 'y'.repeat(41) }))
      .toEqual([{ key: 'feature', issue: 'long_string_on_non_id_key' }]);
  });

  it('a legacy onboarding_offer with the keys it really sends is clean (no unlisted check, semantics_fix is not a removal)', () => {
    expect(model.removed.get('onboarding_offer')).toBeUndefined();
    const offer = { action: 'skipped', reason: 'no_offering', kind: 'trial', trial_days: 7, flow_variant: 'b', flow_version: 3, ...context };
    expect(EJ.privacyGuardIssues(model, 'onboarding_offer', offer)).toEqual([]);
    expect(EJ.privacyGuardIssues(model, 'goal_reserve_notice', { days_left: 4, reserved_per_day_band: '5_10', currency_iso: 'GBP', ...context })).toEqual([]);
  });

  it('flags a removed key coming back and a raw money number on a legacy event', () => {
    expect(model.removed.get('goal_invite_shared')).toEqual(['invite_code']);
    expect(EJ.privacyGuardIssues(model, 'goal_invite_shared', { invite_code: 'ABC123', ...context })).toEqual([{ key: 'invite_code', issue: 'removed_key' }]);
    expect(EJ.privacyGuardIssues(model, 'goal_created', { target_amount: 500, target_amount_band: '100_500', ...context }))
      .toEqual([{ key: 'target_amount', issue: 'number_on_untyped_key' }]);
  });
});
