/**
 * scripts/ops/scorecard/render.ts on synthetic fixtures (__tests__/fixtures/scorecard).
 * The numbers are invented; what is pinned is the reading rules: every rate carries its
 * numerator and denominator, immature is never a failure, pending is never zero,
 * anonymous and registered funnels are separate, and market / internal / US-geo are labels.
 */

// The UK clock changes on 25 Oct 2026. The date maths in render.ts is UTC day numbers, so it must
// not care; setting the zone here makes a local-midnight implementation visibly wrong.
process.env.TZ = 'Europe/London';

import { join } from 'node:path';
import {
    addDays,
    loadScorecardFolder,
    marketOfCountry,
    noiseOrSignal,
    num,
    rate,
    renderScorecard,
    table,
    toRows,
    v2Rate,
    wilson,
    type Row,
    type ScorecardInput,
} from '../scripts/ops/scorecard/render';

const FIXTURES = join(__dirname, 'fixtures', 'scorecard');
const AS_OF = '2026-10-12';

function fixtureInput(overrides: Partial<ScorecardInput> = {}): ScorecardInput {
    return { ...loadScorecardFolder(FIXTURES, AS_OF), ...overrides };
}

/** The markdown table that follows `heading`, as arrays of cells (header first). */
function tableAfter(md: string, heading: string): string[][] {
    const start = md.indexOf(heading);
    expect(start).toBeGreaterThanOrEqual(0);
    const lines = md.slice(start + heading.length).split('\n');
    const out: string[][] = [];
    let inTable = false;
    for (const line of lines) {
        if (line.startsWith('|')) {
            inTable = true;
            if (/^\|( --- \|)+$/.test(line)) continue;
            out.push(line.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim()));
        } else if (inTable) break;
    }
    return out;
}

describe('input shapes', () => {
    it('reads a plain array, {rows}, {data} and the PostHog {columns, results} shape', () => {
        expect(toRows([{ a: 1 }])).toEqual([{ a: 1 }]);
        expect(toRows({ rows: [{ a: 1 }] })).toEqual([{ a: 1 }]);
        expect(toRows({ data: [{ a: 1 }] })).toEqual([{ a: 1 }]);
        expect(toRows({ columns: ['a', 'b'], results: [[1, 'x'], [2, 'y']] })).toEqual([{ a: 1, b: 'x' }, { a: 2, b: 'y' }]);
        expect(toRows('nonsense')).toEqual([]);
        expect(toRows(null)).toEqual([]);
    });

    it('concatenates weekly slices under the query name and keeps owner files apart', () => {
        const input = loadScorecardFolder(FIXTURES, AS_OF);
        expect(Object.keys(input.tables)).toContain('acquisition_first_opens');
        expect(input.tables.acquisition_first_opens).toHaveLength(6); // 5 PostHog-shape rows + 1 plain row
        expect(input.tables.store_downloads).toBeUndefined();
        expect(input.storeDownloads).toHaveLength(2);
        expect(input.revenue?.paying_subscriptions).toBe(4);
        expect(input.healthManual?.cash_spend_gbp).toBe(260);
    });

    it('coerces the strings Postgres returns for bigint', () => {
        expect(num('12')).toBe(12);
        expect(num(null)).toBe(0);
        expect(num('x')).toBe(0);
    });
});

describe('rates', () => {
    it('always shows numerator and denominator, and never divides by zero', () => {
        expect(rate(3, 12)).toBe('3/12 (25%)');
        expect(rate(1, 14)).toBe('1/14 (7.1%)');
        expect(rate(0, 0)).toBe('n/a (0/0)');
    });

    it('does day arithmetic in UTC, so the UK clock change cannot shift a day', () => {
        expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
        expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
        expect(addDays('2026-10-26', -1)).toBe('2026-10-25');
        expect(addDays('2026-09-14', 6)).toBe('2026-09-20');
        // A local-midnight implementation is wrong in this zone: 25 Oct is a 25-hour day.
        const a = new Date(2026, 9, 25);
        const b = new Date(2026, 9, 26);
        expect((b.getTime() - a.getTime()) / 86_400_000).not.toBe(1);
    });

    it('labels markets from geo-IP without dropping anyone', () => {
        expect(marketOfCountry('GB')).toBe('uk');
        expect(marketOfCountry('ng')).toBe('ng');
        expect(marketOfCountry('US')).toBe('other');
        expect(marketOfCountry('')).toBe('unknown');
    });

    it('escapes pipes so a value cannot break a table', () => {
        const md = table(['a'], [['x|y']]);
        expect(md).toContain('x\\|y');
    });
});

describe('renderScorecard', () => {
    const md = renderScorecard(fixtureInput());

    it('has every section and the primary measure up front', () => {
        for (const heading of ['## 0. Who is counted', '## 1. Acquisition', '## 2. Funnels', '## 3. First-week repetition',
            '## 4. Repeat value', '## 5. Revenue', '## 6. Operating health', '### 4a. Returning weekly value users']) {
            expect(md).toContain(heading);
        }
        expect(md).toContain('Primary measure: **returning weekly value users**');
        expect(md.startsWith('# Stash scorecard — read 2026-10-12')).toBe(true);
    });

    it('every markdown table row has as many cells as its header', () => {
        const blocks = md.split('\n\n').filter((b) => b.startsWith('|'));
        expect(blocks.length).toBeGreaterThan(10);
        for (const block of blocks) {
            const rows = block.split('\n').filter((l) => l !== '').map((l) => l.split(/(?<!\\)\|/).length);
            expect(new Set(rows).size).toBe(1);
        }
    });

    it('keeps the anonymous and registered funnels apart, each with numerator and denominator', () => {
        expect(md.indexOf('### 2a. Anonymous / pre-sign-up')).toBeGreaterThan(0);
        expect(md.indexOf('### 2b. Registered')).toBeGreaterThan(md.indexOf('### 2a. Anonymous / pre-sign-up'));

        const pre = tableAfter(md, '### 2a. Anonymous / pre-sign-up: first open → account');
        const ukRow = pre.find((r) => r[1] === 'uk' && r[2] === 'v6_uk_spend');
        // 12 first opens; the internal-flagged persons (2) are not in the denominator.
        expect(ukRow?.slice(4, 9)).toEqual(['12', '9/12 (75%)', '4/12 (33.3%)', '5/12 (41.7%)', '3/12 (25%)']);
        expect(ukRow?.[0]).toBe('2026-09-14 → 09-20');
        // Week of 14 Sep + 14 days <= 12 Oct is false (28 Sep < 12 Oct is true): complete.
        expect(ukRow?.[9]).toBe('complete');
        // US-geo first opens stay in as their own labelled row, with no onboarding flow.
        const usRow = pre.find((r) => r[1] === 'other' && r[2] === 'no onboarding');
        expect(usRow?.[4]).toBe('5');

        const reg = tableAfter(md, '### 2b. Registered: sign-up → first value within 7 days');
        const ukReg = reg.find((r) => r[0].startsWith('2026-09-14') && r[1] === 'uk');
        expect(ukReg?.slice(3, 7)).toEqual(['10', '3/10 (30%)', '5/10 (50%)', 'days 0–6']);
        expect(ukReg?.[2]).toBe('ios / 2.3.1');
        expect(ukReg?.[7]).toBe('complete');
    });

    it('marks a cohort with accounts still inside the window as immature, never as a failure', () => {
        const reg = tableAfter(md, '### 2b. Registered: sign-up → first value within 7 days');
        const open = reg.find((r) => r[0].startsWith('2026-10-05'));
        expect(open?.[4]).toBe('n/a (0/0)');
        expect(open?.[7]).toMatch(/^immature \(3 still inside the window\)/);

        const w4 = tableAfter(md, '### 4b. Week-4 value retention (days 22–28)');
        const partial = w4.find((r) => r[0].startsWith('2026-09-07'));
        expect(partial?.[4]).toBe('1/2 (50%)');
        expect(partial?.[7]).toMatch(/^immature \(4 still inside the window\)/);
        const done = w4.find((r) => r[0].startsWith('2026-08-03'));
        expect(done?.[4]).toBe('1/5 (20%)');
        expect(done?.[6]).toBe('days 22–28');
        expect(done?.[7]).toBe('complete');
    });

    it('rolls first-week repetition up by market and in total, with the sample size beside it', () => {
        const rep = tableAfter(md, '## 3. First-week repetition (≥ 2 local-calendar days in days 0–6)');
        const all = rep.find((r) => r[0] === 'all');
        expect(all?.[3]).toBe('1/14 (7.1%)');
        expect(all?.[4]).toBe('2/14 (14.3%)');
        expect(all?.[5]).toBe('n=14 of 50 needed: directional only');
        expect(all?.[6]).toMatch(/^immature: 3 account/);
        const uk = rep.find((r) => r[0] === 'uk');
        expect(uk?.[3]).toBe('1/10 (10%)');
    });

    it('shows the in-progress week as incomplete, not as a drop', () => {
        const rows = tableAfter(md, '### 4a. Returning weekly value users');
        const current = rows.find((r) => r[0].startsWith('2026-10-05'));
        expect(current?.[8]).toMatch(/week in progress/);
        const week = rows.filter((r) => r[0].startsWith('2026-09-21'));
        const all = week.find((r) => r[1] === 'all');
        expect(all?.slice(2, 5)).toEqual(['7', '3', '4']);
        // A market with no value users that week is not printed as a row of zeros.
        expect(week.find((r) => r[1] === 'other')).toBeUndefined();
    });

    it('reads acquisition by week and market with US-geo and internal shown, and downloads when supplied', () => {
        const rows = tableAfter(md, '### 1a. Store downloads vs first opens');
        const uk = rows.find((r) => r[0].startsWith('2026-09-14') && r[1] === 'uk');
        // 7 + 3 + 2 internal = 12 all; 2 internal-flagged; downloads 12 + 8 = 20; (12 - 2) / 20.
        expect(uk?.slice(2, 8)).toEqual(['12', '2', '0', '20', '10/20 (50%)', 'complete']);
        const other = rows.find((r) => r[0].startsWith('2026-09-14') && r[1] === 'other');
        // NG is its own market; the US row is in 'other' with its US-geo count.
        expect(other?.[4]).toBe('5');
        const ng = rows.find((r) => r[0].startsWith('2026-09-14') && r[1] === 'ng');
        expect(ng?.[2]).toBe('10');
        // An export that has no row for this market is "not in export", not zero downloads.
        expect(ng?.[5]).toBe('not in export');
        expect(ng?.[6]).toBe('');
        // The week of 5 Oct is over on Monday 12 Oct ...
        expect(rows.find((r) => r[0].startsWith('2026-10-05'))?.[7]).toBe('complete');
        // ... and still open on Thursday 8 Oct.
        const midWeek = tableAfter(renderScorecard(fixtureInput({ asOf: '2026-10-08' })), '### 1a. Store downloads vs first opens');
        expect(midWeek.find((r) => r[0].startsWith('2026-10-05'))?.[7]).toBe('week in progress');
    });

    it('keeps unknown as a category in the source table and says how we know', () => {
        const rows = tableAfter(md, '#### First opens by recorded source');
        expect(rows.some((r) => r[1] === 'unknown' && r[3] === 'unknown')).toBe(true);
        expect(rows.some((r) => r[1] === 'tiktok' && r[2] === 'uk_student_oct26' && r[3] === 'deep_link' && r[4] === 'medium')).toBe(true);
        expect(rows.some((r) => r[3] === 'none (before capture)')).toBe(true);
        expect(md).toContain('iOS App Store campaign links are invisible to the app');
    });

    it('prints revenue from the S1 report, labelled, and says when it is not reconciled', () => {
        expect(md).toContain('Source: S1 payer report (RevenueCat) · read 2026-10-12 · **not reconciled with store reports**');
        const rev = tableAfter(md, '## 5. Revenue');
        expect(rev).toContainEqual(['Paying subscriptions', '4']);
        expect(rev).toContainEqual(['Normalised MRR (£)', '25']);
    });

    it('is pending, not zero, for revenue and owner health numbers that were not supplied', () => {
        const pending = renderScorecard(fixtureInput({ revenue: null, healthManual: null, storeDownloads: null }));
        expect(pending).toContain('_Pending: the S1 payer report (revenue.json) has not been provided.');
        expect(pending).not.toContain('Paying subscriptions');
        const health = tableAfter(pending, '### 6d. Supplied by the owner');
        expect(health.slice(1).every((r) => r[1] === 'pending')).toBe(true);
        const acq = tableAfter(pending, '### 1a. Store downloads vs first opens');
        expect(acq.find((r) => r[1] === 'uk')?.[5]).toBe('pending');
        expect(acq.find((r) => r[1] === 'uk')?.[6]).toBe('');
    });

    it('says what the failure query cannot see, so a flat line is not read as no failures', () => {
        expect(md).toContain('A flat line here is NOT "no failures"');
        const manual = tableAfter(md, '### 6d. Supplied by the owner');
        expect(manual).toContainEqual(['Crash-free sessions (Sentry)', '99.1%', 'Sentry, 7 days']);
        expect(manual).toContainEqual(['Total cash spend this month (£)', '260', '']);
        expect(manual.find((r) => r[0].startsWith('Failed money writes'))?.[1]).toBe('pending');
    });

    it('drops internal-flagged people from release reach and consulted-plan counts', () => {
        const reach = tableAfter(md, '### 6b. Release reach (builds the app was opened on)');
        expect(reach).toContainEqual(['2.3.2', '30/40 (75%)']);
        expect(md).toContain('(40 people;');
        const consult = tableAfter(md, '### 4c. Consulted an existing plan');
        const plan = consult.find((r) => r[1] === '/money-plan');
        expect(plan?.slice(2, 5)).toEqual(['signed-in proxy', '3', '9']);
    });

    it('renders a folder with nothing in it as all-pending, without throwing', () => {
        const empty = renderScorecard({ asOf: AS_OF, tables: {} });
        expect(empty).toContain('_Pending: run population_reconcile.sql');
        expect(empty).toContain('_Pending: run funnel_registered.sql');
        expect(empty.match(/_Pending/g)!.length).toBeGreaterThan(8);
    });

    it('prints the reconciliation with its uncertain labels', () => {
        const rows = tableAfter(md, '## 0. Who is counted');
        expect(rows).toContainEqual(['registered_no_profile', 'uncertain', '5', '0', '0', '0', '5', 'no_profile_row']);
        expect(rows.find((r) => r[0] === '**all auth users**')?.[2]).toBe('312');
    });
});

// ─── Section 7: the founder weekly page (classification v2, analytics_schema 2) ──────────────

/** Synthetic outputs of the four *_v2.sql files and the two *_v2.hogql slices (numbers invented). */
function v2Tables(overrides: Record<string, Row[]> = {}): Record<string, Row[]> {
    const week = (w: string, complete: boolean, market: string, v: number[]) => ({
        week_start: w, week_end: addDays(w, 6), week_complete: complete, market,
        wmtu: v[0], new_users: v[1], retained_users: v[2], reactivated_users: v[3], churned_users: complete ? v[4] : null,
        returning_wmtu: v[2] + v[3], wmtu_prev: 0, wmtu_lenient: v[0] + 1, uncertain_users: 0,
        expense_family_users: v[5], expense_typed_users: v[6], expense_typed_2plus_days: v[7], expense_import_users: v[8],
    });
    const cohort = (kind: string, start: string, end: string, v: number[]) => ({
        cohort_kind: kind, cohort_start: start, cohort_end: end, market: 'uk',
        signups: v[0], uncertain_signups: 0, eligible_7d: v[1], immature_7d: v[2], first_task_7d: v[3], first_task_7d_lenient: v[4],
    });
    const ret = (metric: string, start: string, v: Array<number | null>) => ({
        metric, period_start: start, period_end: addDays(start, 27), market: 'uk',
        members: v[0], eligible: v[1], immature: v[2], achieved: v[3], achieved_lenient: v[4],
    });
    const journeys = (w: string, os: string, period: string, v: number[]) => ({
        week_start: w, period, os, started_people: v[0], durable_people: v[1], pending_people: v[2], lost_people: v[3],
        started_journeys: v[4], durable_journeys: v[5], top_person_journeys: v[6], server_confirmed_people: v[7], immature_journeys: v[8],
    });
    const cov = (w: string, os: string, active: number, v2: number, ota = '(all)') => ({ week_start: w, os, ota_update_id: ota, signed_in_active: active, v2_senders: v2 });
    return {
        weekly_money_task_users_v2: [
            //                             wmtu new ret react churn family typed 2+ import
            week('2026-09-28', true, 'uk', [16, 6, 7, 3, 1, 15, 12, 5, 3]),
            week('2026-09-28', true, 'ng', [0, 0, 0, 0, 0, 0, 0, 0, 0]),
            week('2026-10-05', true, 'uk', [18, 5, 10, 3, 6, 16, 14, 6, 2]),
            week('2026-10-12', false, 'uk', [2, 1, 1, 0, 0, 2, 2, 0, 0]),
        ],
        activation_v2: [
            //                                                signups eligible immature first lenient
            cohort('month', '2026-08-01', '2026-08-31', [30, 30, 0, 9, 12]),
            cohort('month', '2026-09-01', '2026-09-30', [12, 12, 0, 3, 4]),
            cohort('month', '2026-10-01', '2026-10-31', [5, 2, 3, 1, 1]),
            cohort('week', '2026-09-28', '2026-10-04', [3, 3, 0, 1, 1]),
            cohort('week', '2026-10-05', '2026-10-11', [2, 0, 2, 0, 0]),
        ],
        value_retention_v2: [
            ret('w4', '2026-08-01', [30, 30, 0, 6, 7]),
            ret('w4', '2026-09-01', [12, 4, 8, 1, 1]),
            ret('l28', '2026-09-14', [60, 60, 0, 14, 15]),
            ret('s5b', '2026-08-17', [60, 15, 0, 9, null]),
        ],
        timing_v2: [
            { view: 'expense', reminder_split: 'within 60 min of own reminder', day_type: 'weekday', day_part: '18-23', tasks: 10, users: 6, user_normalised_share: 0.31, window_users: 12 },
            { view: 'expense', reminder_split: 'other times', day_type: 'weekday', day_part: '12-17', tasks: 8, users: 4, user_normalised_share: 0.2, window_users: 12 },
            { view: 'all_tasks', reminder_split: 'other times', day_type: 'weekend', day_part: '06-11', tasks: 3, users: 3, user_normalised_share: 0.1, window_users: 15 },
        ],
        expense_journeys_v2: [
            //                                                 started durable pending lost journeys durableJ top sc immature
            journeys('2026-09-28', 'all', 'final', [25, 15, 2, 1, 60, 40, 20, 14, 0]),
            journeys('2026-09-28', 'iOS', 'final', [18, 12, 1, 1, 45, 32, 20, 11, 0]),
            journeys('2026-10-05', 'all', 'provisional', [12, 7, 3, 0, 20, 12, 6, 6, 4]),
        ],
        measurement_coverage_v2: [
            cov('2026-09-28', 'iOS', 30, 27), cov('2026-09-28', 'Android', 22, 11), cov('2026-09-28', 'all', 52, 38),
            cov('2026-09-28', 'iOS', 27, 27, '7f0e2c1a-0000-4000-8000-000000000001'),
            cov('2026-10-05', 'iOS', 28, 28), cov('2026-10-05', 'Android', 20, 12), cov('2026-10-05', 'all', 48, 40),
        ],
        ...overrides,
    };
}

function v2Input(overrides: Record<string, Row[]> = {}, input: Partial<ScorecardInput> = {}): ScorecardInput {
    const base = fixtureInput(input);
    return { ...base, tables: { ...base.tables, ...v2Tables(overrides) } };
}

describe('v2 rate helpers', () => {
    it('gives a Wilson 95% interval', () => {
        const [lo, hi] = wilson(10, 20) as [number, number];
        expect(lo).toBeCloseTo(0.2993, 3);
        expect(hi).toBeCloseTo(0.7007, 3);
        expect(wilson(0, 0)).toBeNull();
        const [zlo, zhi] = wilson(0, 25) as [number, number];
        expect(zlo).toBe(0);
        expect(zhi).toBeGreaterThan(0.1);
    });

    it('prints counts only below 20 (insufficient sample), and an interval from 20', () => {
        expect(v2Rate(3, 12)).toEqual({ text: '3/12', status: 'insufficient sample' });
        expect(v2Rate(10, 20)).toEqual({ text: '10/20 (50%, 95% CI 29.9%–70.1%)', status: 'ok' });
        expect(v2Rate(0, 25).status).toBe('zero (measured)');
        expect(v2Rate(0, 0)).toEqual({ text: '0/0', status: 'n/a' });
    });

    it('applies the Poisson noise rule to week-over-week counts', () => {
        expect(noiseOrSignal(14, 8)).toBe('noise'); // 6 < 2·√22
        expect(noiseOrSignal(30, 10)).toBe('signal');
        expect(noiseOrSignal(0, 0)).toBe('no change (both 0)');
    });
});

describe('section 7: founder weekly page', () => {
    it('is pending, never zero, when no v2 file was supplied', () => {
        const md = renderScorecard(fixtureInput({ revenue: null }));
        expect(md).toContain('## 7. Founder weekly page (classification v2, analytics_schema 2)');
        for (const pending of [
            '_Pending: run weekly_money_task_users_v2.sql._', '_Pending: run activation_v2.sql._', '_Pending: run value_retention_v2.sql._',
            '_Pending: run expense_journeys_v2.hogql for each ISO week._', '_Pending: run timing_v2.sql._',
            '_Pending: run measurement_coverage_v2.hogql for each ISO week._',
        ]) {
            expect(md).toContain(pending);
        }
        expect(md).toContain('**Money:** RevenueCat pending (revenue.json not supplied');
        expect(md).toContain('measurement health: amber: coverage pending');
        // Every v1 section is still there, unchanged in order.
        expect(md.indexOf('## 6. Operating health')).toBeLessThan(md.indexOf('## 7. Founder weekly page'));
    });

    const md = renderScorecard(v2Input());

    it('fills the page from the latest complete week, with the noise rule beside returning WMTU', () => {
        expect(md).toContain('**Week:** 2026-10-05 → 10-11 (latest complete local week) · data as of 2026-10-12');
        expect(md).toContain('**Headline:** 18 money-task users (5 new, 10 retained, 3 back), 6 stopped.');
        expect(md).toContain('Returning WMTU 13 (last week 10; change: noise). L28 money-task users 14.');
        expect(md).toContain('**Money:** RevenueCat 4 paying subscriptions, MRR £25');
        expect(md).toContain('**When:** most expense tasks weekday 18-23 (user-normalised share 31%, 12 accounts).');
    });

    it('pools the last closed sign-up months for A2.v2 with an interval, and marks small and open cohorts', () => {
        expect(md).toContain('A2.v2, last 2 closed sign-up month(s) pooled (2026-08-01 → 2026-09-01): 12/42 (28.6%, 95% CI');
        const rows = tableAfter(md, '### 7c. Activation A2.v2');
        expect(rows.find((r) => r[0] === '2026-08')?.[4]).toBe('ok');
        expect(rows.find((r) => r[0] === '2026-09')).toEqual(['2026-09', '12', '3/12', '4', 'insufficient sample']);
        expect(rows.find((r) => r[0] === '2026-10')?.[4]).toBe('immature (3 still inside the window)');
        expect(rows.find((r) => r[0] === '2026-10')?.[2]).toBe('1/2 so far');
    });

    it('prints churn only for complete weeks and keeps the all-market row', () => {
        const rows = tableAfter(md, '### 7b. Weekly money-task users (classification v2)');
        const open = rows.find((r) => r[0].startsWith('2026-10-12') && r[1] === 'all');
        expect(open?.[6]).toBe('pending (week in progress)');
        expect(open?.[9]).toBe('immature (week in progress, not a drop)');
        expect(rows.find((r) => r[0].startsWith('2026-09-28') && r[1] === 'ng')).toBeUndefined();
        expect(rows.find((r) => r[0].startsWith('2026-09-28') && r[1] === 'all')?.slice(2, 7)).toEqual(['16', '6', '7', '3', '1']);
    });

    it('marks the latest PostHog week provisional and a low-coverage week partial coverage', () => {
        const rows = tableAfter(md, '### 7e. Expense journeys (PostHog, analytics_schema 2)');
        const w2 = rows.find((r) => r[0].startsWith('2026-09-28') && r[1] === 'all');
        // 38 of 52 active people sent schema 2 that week: under 80%.
        expect(w2?.[3]).toBe('15/25 (60%, 95% CI 40.7%–76.6%)');
        expect(w2?.[9]).toBe('partial coverage');
        const w1 = rows.find((r) => r[0].startsWith('2026-10-05') && r[1] === 'all');
        expect(w1?.[3]).toBe('7/12');
        expect(w1?.[9]).toBe('insufficient sample, provisional');
        expect(md).toContain('journey completion 7/12 [insufficient sample, provisional], offline losses 0 people.');
    });

    it('reports cutover per OS and holds back S8b until every platform has cut over', () => {
        expect(md).toContain('- iOS: cutover in the week of 2026-09-28');
        expect(md).toContain('- Android: legacy-only population so far (latest 12/20 in the week of 2026-10-05)');
        expect(md).toContain('measurement health: amber: Android below 80% coverage');
        expect(md).toContain('_S8b reconciliation (PostHog vs DB) is not reported before cutover on every platform._');
        const cov = tableAfter(md, '### 7g. Measurement health');
        expect(cov.find((r) => r[0].startsWith('2026-10-05') && r[1] === 'iOS')?.[4]).toBe('cutover-ready, provisional');
        // The per-update rows are a bundle split, not a coverage row.
        expect(cov.filter((r) => r[0].startsWith('2026-09-28') && r[1] === 'iOS')).toHaveLength(1);

        const after = renderScorecard(v2Input({
            measurement_coverage_v2: [
                { week_start: '2026-09-28', os: 'iOS', ota_update_id: '(all)', signed_in_active: 30, v2_senders: 27 },
                { week_start: '2026-09-28', os: 'Android', ota_update_id: '(all)', signed_in_active: 22, v2_senders: 20 },
            ],
        }));
        expect(after).toContain('measurement health: green');
        // Side by side for the latest final PostHog week: 14 PostHog people vs 15 DB accounts.
        const s8b = tableAfter(after, '- Android: cutover in the week of 2026-09-28');
        expect(s8b[0][1]).toBe('PostHog people with a durable server-confirmed expense journey');
        expect(s8b[1]).toEqual(['2026-09-28 → 10-04', '14', '15', '0.93', 'ok']);
    });

    it('prints small timing cells as <5 and value retention with its own statuses', () => {
        const timing = tableAfter(md, '### 7f. When money tasks happen');
        expect(timing.find((r) => r[3] === '12-17')?.slice(5)).toEqual(['<5', '<5 accounts', 'insufficient sample']);
        const w4 = tableAfter(md, '### 7d. Value retention (classification v2)');
        expect(w4.find((r) => r[0] === '2026-08')?.[2]).toBe('6/30 (20%, 95% CI 9.5%–37.3%)');
        expect(w4.find((r) => r[0] === '2026-09')?.[4]).toBe('immature (8 still inside the window)');
        expect(md).toContain('of accounts with a task 29–56 local days ago, 9/15 also had one in the last 28 [insufficient sample]');
    });

    it('never reads a cohort month as closed before its own window is over, even with no account inside it', () => {
        // Read on Mon 9 Nov. November's only sign-ups so far were on 1-2 Nov, so none is inside its own
        // 7 days (immature_7d 0), but November still takes sign-ups: its window closes on 7 Dec. October's
        // sign-ups were all on 1-2 Oct, so every one is past day 28, but October's W4 window closes 29 Nov.
        const month = (start: string, end: string, v: number[]) => ({
            cohort_kind: 'month', cohort_start: start, cohort_end: end, market: 'uk',
            signups: v[0], uncertain_signups: 0, eligible_7d: v[1], immature_7d: v[2], first_task_7d: v[3], first_task_7d_lenient: v[4],
        });
        const w4 = (start: string, end: string, v: number[]) => ({
            metric: 'w4', period_start: start, period_end: end, market: 'uk',
            members: v[0], eligible: v[1], immature: v[2], achieved: v[3], achieved_lenient: v[4],
        });
        const nov = renderScorecard(v2Input({
            activation_v2: [
                month('2026-09-01', '2026-09-30', [12, 12, 0, 3, 4]),
                month('2026-10-01', '2026-10-31', [10, 10, 0, 2, 2]),
                month('2026-11-01', '2026-11-30', [2, 2, 0, 2, 2]),
            ],
            value_retention_v2: [
                w4('2026-09-01', '2026-09-30', [12, 12, 0, 3, 3]),
                w4('2026-10-01', '2026-10-31', [2, 2, 0, 2, 2]),
            ],
        }, { asOf: '2026-11-09' }));
        expect(nov).toContain('A2.v2, last 2 closed sign-up month(s) pooled (2026-09-01 → 2026-10-01): 5/22 (22.7%');
        expect(nov).toContain('1 cohort month(s) still immature (0 accounts inside their window)');
        const act = tableAfter(nov, '### 7c. Activation A2.v2');
        expect(act.find((r) => r[0] === '2026-11')).toEqual(['2026-11', '2', '2/2 so far', '2', 'immature (cohort window closes 2026-12-07)']);
        expect(act.find((r) => r[0] === '2026-10')?.[4]).toBe('insufficient sample');
        expect(nov).toContain('**Keeping going:** W4 value retention for mature cohorts 3/12 [insufficient sample]');
        const ret = tableAfter(nov, '### 7d. Value retention (classification v2)');
        expect(ret.find((r) => r[0] === '2026-10')).toEqual(['2026-10', '2', '2/2 so far', '2', 'immature (cohort window closes 2026-11-29)']);
        // Once the window is over (and nobody is inside it) the same months are read.
        const dec = renderScorecard(v2Input({
            activation_v2: [month('2026-11-01', '2026-11-30', [2, 2, 0, 2, 2])],
            value_retention_v2: [w4('2026-10-01', '2026-10-31', [2, 2, 0, 2, 2])],
        }, { asOf: '2026-12-07' }));
        expect(dec).toContain('A2.v2, last 1 closed sign-up month(s) pooled (2026-11-01 → 2026-11-01): 2/2 reached');
        expect(dec).toContain('0 cohort month(s) still immature');
        expect(dec).toContain('W4 value retention for mature cohorts 2/2 [insufficient sample]');
    });

    it('keeps every table rectangular', () => {
        for (const doc of [md, renderScorecard(v2Input({}, { revenue: null }))]) {
            const blocks = doc.split('\n\n').filter((b) => b.startsWith('|'));
            for (const block of blocks) {
                const widths = block.split('\n').filter((l) => l !== '').map((l) => l.split(/(?<!\\)\|/).length);
                expect(new Set(widths).size).toBe(1);
            }
        }
    });
});
