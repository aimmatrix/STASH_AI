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
    num,
    rate,
    renderScorecard,
    table,
    toRows,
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
