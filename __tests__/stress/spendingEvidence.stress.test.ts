/**
 * __tests__/stress/spendingEvidence.stress.test.ts
 *
 * Stress tests for "honest spending and income evidence" in Build from spending
 * (docs/reviews/build-from-spending-review-and-proposal-2026-10-30.md and the
 * implementation handoff next to it):
 *   - lib/spendingAudit.ts auditSpending: coverage (window / observed / unknown
 *     months, last record, stale), incomeBasis, provisional charges, confidence,
 *     partial first month, spikes, commitmentChargeIds;
 *   - lib/budgetPlan.ts planBudgetFromSpending: how those become status, checks
 *     and evidence.
 *
 * Everything is synthetic and deterministic (seeded PRNG, fixed clock, ISO
 * strings with an explicit Z so no test depends on the machine zone). Run it
 * once normally and once as `TZ=Europe/London npx jest <this file>`: the audit
 * buckets by UTC month, so both runs must agree.
 *
 * A test marked `// FINDING n:` is a confirmed bug and is meant to FAIL until
 * the code is fixed. A test marked `// QUESTION:` documents behaviour that may
 * be deliberate; it passes and states what it pins.
 */

import { CATEGORIES } from '../../constants/Categories';
import type { BudgetBuildInputs } from '../../lib/budgetInputs';
import { BUDGET_PLAN_NOTES, planBudgetFromSpending } from '../../lib/budgetPlan';
import { auditSpending, BUILD_FROM_SPENDING_NOTES, fillBuildNote, type AuditTransaction, type SpendingAudit } from '../../lib/spendingAudit';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

// ─── Fixtures ────────────────────────────────────────────────────────────────

/** "Now" for most tests, and the window the editor reads: 12 calendar months back. */
const NOW_ISO = '2026-10-30T12:00:00.000Z';
const START_ISO = '2025-10-01T00:00:00.000Z';
const DAY_MS = 86_400_000;

let seq = 0;
const iso = (date: string): string => (date.includes('T') ? date : `${date}T12:00:00.000Z`);
const spend = (
    date: string,
    category: string | null,
    amount: number | string,
    merchant: string | null = 'Shop',
    extra: Partial<AuditTransaction> = {},
): AuditTransaction => ({
    id: `x${++seq}`,
    amount: typeof amount === 'number' ? -amount : `-${amount}`,
    category,
    merchant,
    created_at: iso(date),
    type: 'expense',
    ...extra,
});
const credit = (date: string, amount: number, merchant = 'Employer', extra: Partial<AuditTransaction> = {}): AuditTransaction => ({
    id: `x${++seq}`, amount, category: 'Income', merchant, created_at: iso(date), type: 'income', ...extra,
});

const pad = (n: number) => String(n).padStart(2, '0');
/** 'YYYY-MM' for `offset` months from October 2026 (0 = Oct 2026, -1 = Sep 2026). */
const ym = (offset: number): string => {
    const d = new Date(Date.UTC(2026, 9 + offset, 1));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
};
/**
 * `n` purchases of `amount` in one month, on distinct days from the 1st (so the
 * month is a full one: tracking began on the 1st). A merchant shared by several
 * entries in one month is variable spending, never a once-a-month payment.
 */
const logMonth = (month: string, n: number, amount: number, category = 'Food', merchant: string | null = 'Grocer'): AuditTransaction[] =>
    Array.from({ length: n }, (_, i) => spend(`${month}-${pad(1 + ((i * 3) % 28))}`, category, amount, merchant));
const logMonths = (months: string[], n = 8, amount = 15, category = 'Food'): AuditTransaction[] =>
    months.flatMap(m => logMonth(m, n, amount, category));

const audit = (rows: AuditTransaction[], extra: Partial<Parameters<typeof auditSpending>[1]> = {}): SpendingAudit =>
    auditSpending(rows, {
        analysisStart: START_ISO, analysisEnd: NOW_ISO, currencyCode: 'GBP', currencySymbol: '£', ...extra,
    });
const avg = (a: SpendingAudit, category: string): number => a.byCategory.find(c => c.category === category)?.monthlyAvg ?? 0;

const closeTo = (actual: number, expected: number, tol = 1e-6) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol);

// ─── Seeded randomness ───────────────────────────────────────────────────────

function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
class Rng {
    private next: () => number;
    constructor(public readonly seed: number) { this.next = mulberry32(seed); }
    float(lo = 0, hi = 1): number { return lo + this.next() * (hi - lo); }
    int(lo: number, hi: number): number { return lo + Math.floor(this.next() * (hi - lo + 1)); }
    chance(p: number): boolean { return this.next() < p; }
    pick<T>(items: readonly T[]): T { return items[Math.floor(this.next() * items.length)]; }
    money(lo: number, hi: number): number { return Math.round(this.float(lo, hi) * 100) / 100; }
    shuffle<T>(items: readonly T[]): T[] {
        const out = [...items];
        for (let i = out.length - 1; i > 0; i--) {
            const j = Math.floor(this.next() * (i + 1));
            [out[i], out[j]] = [out[j], out[i]];
        }
        return out;
    }
}

/** Run `fn` over many seeds; report the first few failing seeds in one error. */
function forSeeds(count: number, fn: (rng: Rng, seed: number) => void): void {
    const failures: string[] = [];
    for (let seed = 1; seed <= count && failures.length < 4; seed++) {
        try {
            fn(new Rng(seed), seed);
        } catch (error) {
            failures.push(`seed ${seed}: ${(error as Error).message.split('\n').slice(0, 6).join(' | ')}`);
        }
    }
    if (failures.length > 0) throw new Error(`${failures.length} failing seed(s) of ${count}:\n${failures.join('\n')}`);
}
function check(condition: unknown, message: string): asserts condition {
    if (!condition) throw new Error(message);
}

/** Every difference between two plain values, numbers compared within `tol`. */
function diff(a: unknown, b: unknown, path = '$', tol = 1e-7, out: string[] = []): string[] {
    if (typeof a === 'number' && typeof b === 'number') {
        if (!(Math.abs(a - b) <= tol) && !(Number.isNaN(a) && Number.isNaN(b))) out.push(`${path}: ${a} vs ${b}`);
    } else if (Array.isArray(a) && Array.isArray(b)) {
        if (a.length !== b.length) out.push(`${path}.length: ${a.length} vs ${b.length}`);
        for (let i = 0; i < Math.min(a.length, b.length); i++) diff(a[i], b[i], `${path}[${i}]`, tol, out);
    } else if (a && b && typeof a === 'object' && typeof b === 'object') {
        for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
            diff((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], `${path}.${key}`, tol, out);
        }
    } else if (a !== b) {
        out.push(`${path}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
    }
    return out;
}
function allFinite(value: unknown, path = '$'): string | null {
    if (typeof value === 'number') return Number.isFinite(value) ? null : `${path} = ${value}`;
    if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i++) { const bad = allFinite(value[i], `${path}[${i}]`); if (bad) return bad; }
    } else if (value && typeof value === 'object') {
        for (const [k, v] of Object.entries(value)) { const bad = allFinite(v, `${path}.${k}`); if (bad) return bad; }
    }
    return null;
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. How much history: coverage, unknown months, confidence
// ═════════════════════════════════════════════════════════════════════════════

describe('coverage by length of history', () => {
    it('0 months: nothing known, low confidence, stale, no income', () => {
        const a = audit([]);
        expect(a.hasData).toBe(false);
        expect(a.confidence).toBe('low');
        expect(a.hasSufficientData).toBe(false);
        expect(a.byCategory).toEqual([]);
        expect(a.coverage).toMatchObject({ observedMonths: 0, lastRecordAt: null, stale: true });
        expect(a.incomeBasis).toMatchObject({ source: 'none', monthsWithIncome: 0 });
        expect(a.income).toBe(0);
    });

    // FINDING 4 (low), accepted and pinned: with no regular records the window is the configured
    // twelve months, because the one-off reserve spreads one-offs over that window (anchoring it to
    // three months of one-offs would quadruple the reserve). The evidence line then reads "0 of 12"
    // or "3 of 12", which is true, and such a history gives no limits anyway.
    it('with nothing logged the window is the configured twelve months, none observed', () => {
        expect(audit([]).coverage).toMatchObject({ windowMonths: 12, observedMonths: 0 });
    });

    it('with only one-offs the window stays twelve months and the one-off months are observed', () => {
        const oneOffsOnly = [-3, -2, -1].map(o => spend(`${ym(o)}-10`, 'Shopping', 40, 'Zara', { is_one_off: true }));
        const a = audit(oneOffsOnly);
        expect(a.coverage).toMatchObject({ windowMonths: 12, observedMonths: 3 });
    });

    it('1 month: known, but one month is never enough for more than low confidence', () => {
        const a = audit(logMonth(ym(-1), 30, 10));
        expect(a.coverage).toMatchObject({ windowMonths: 1, observedMonths: 1, unknownMonths: 0, stale: false });
        expect(avg(a, 'Food')).toBe(300);
        expect(a.confidence).toBe('low');
        expect(a.hasSufficientData).toBe(false);
    });

    it('2 months of enough purchases is medium; 3 months of 8+ a month is high; 6 and 12 months stay high', () => {
        expect(audit(logMonths([ym(-2), ym(-1)])).confidence).toBe('medium');
        expect(audit(logMonths([ym(-3), ym(-2), ym(-1)])).confidence).toBe('high');
        const six = audit(logMonths(Array.from({ length: 6 }, (_, i) => ym(-6 + i))));
        expect(six.coverage).toMatchObject({ windowMonths: 6, observedMonths: 6, unknownMonths: 0 });
        expect(six.confidence).toBe('high');
        const twelve = audit(logMonths(Array.from({ length: 12 }, (_, i) => ym(-12 + i))));
        expect(twelve.coverage).toMatchObject({ windowMonths: 12, observedMonths: 12, unknownMonths: 0 });
        expect(twelve.confidence).toBe('high');
        expect(avg(twelve, 'Food')).toBe(120);
    });

    it('a month with nothing logged between two logged months is unknown, not £0', () => {
        // Jul £200, Aug nothing, Sep £400: the average is the two known months (300),
        // not three months including a zero.
        const rows = [...logMonth(ym(-3), 4, 50), ...logMonth(ym(-1), 4, 100)];
        const a = audit(rows);
        expect(a.coverage).toMatchObject({ windowMonths: 3, observedMonths: 2, unknownMonths: 1 });
        expect(avg(a, 'Food')).toBe(300);
        expect(a.byCategory.find(c => c.category === 'Food')!.sampleMonths).toBe(2);
    });

    it('two unknown months do not drag a median down either', () => {
        const rows = [...logMonth(ym(-4), 6, 50), ...logMonth(ym(-1), 6, 50)]; // Jun and Sep £300, Jul and Aug empty
        const a = audit(rows);
        expect(a.coverage).toMatchObject({ windowMonths: 4, observedMonths: 2, unknownMonths: 2 });
        expect(avg(a, 'Food')).toBe(300); // not 150
        expect(a.confidence).not.toBe('high');
    });

    it('three logged months followed by six silent ones: no high confidence, stale, and never £0 a month', () => {
        const rows = logMonths(['2026-01', '2026-02', '2026-03']);
        const a = audit(rows);
        expect(a.coverage).toMatchObject({ windowMonths: 9, observedMonths: 3, unknownMonths: 6, stale: true });
        expect(a.coverage!.lastRecordAt).toMatch(/^2026-03-/);
        expect(a.confidence).toBe('low');
        expect(a.hasSufficientData).toBe(false);
        expect(avg(a, 'Food')).toBe(120);
        expect(a.totalMonthlySpend).toBe(120);
    });

    it('a real £0 month in a category while other categories were logged IS a known zero', () => {
        // Aug: only Food. Sep: Food and Transport £90. Transport is known to be £0
        // in Aug, so its average over the two logged months is 45 across 2 samples.
        const rows = [...logMonth(ym(-2), 4, 25), ...logMonth(ym(-1), 4, 25), ...logMonth(ym(-1), 3, 30, 'Transport', 'Train')];
        const a = audit(rows);
        const transport = a.byCategory.find(c => c.category === 'Transport')!;
        expect(transport.monthlyAvg).toBe(45);
        expect(transport.sampleMonths).toBe(2);
    });

    it('the same Transport spend, with the other month entirely unlogged, is not halved', () => {
        const rows = [...logMonth(ym(-3), 4, 25), ...logMonth(ym(-1), 4, 25), ...logMonth(ym(-1), 3, 30, 'Transport', 'Train')];
        const a = audit(rows); // Jul and Sep logged, Aug unknown
        expect(a.coverage).toMatchObject({ observedMonths: 2, unknownMonths: 1 });
        // Jul is a logged month with no Transport (known zero), so 45; the unknown Aug adds nothing.
        expect(avg(a, 'Transport')).toBe(45);
    });

    it('a month with only a salary credit is unknown for spending but observed for income', () => {
        const rows = [
            ...logMonth(ym(-3), 4, 50), credit(`${ym(-3)}-28`, 2000),
            credit(`${ym(-2)}-28`, 2000),
            ...logMonth(ym(-1), 4, 50), credit(`${ym(-1)}-28`, 2000),
        ];
        const a = audit(rows);
        expect(a.coverage).toMatchObject({ windowMonths: 3, observedMonths: 2, unknownMonths: 1 });
        expect(a.incomeBasis).toMatchObject({ source: 'history', monthsWithIncome: 3, observedMonths: 3, unknownMonths: 0 });
        expect(avg(a, 'Food')).toBe(200);
    });

    it('months only counted as logged when something countable was logged: excluded, transfer and zero rows do not make a month known', () => {
        const rows = [
            ...logMonth(ym(-3), 4, 50),
            spend(`${ym(-2)}-10`, 'Food', 50, 'Grocer', { exclude_from_budget: true }),
            spend(`${ym(-2)}-11`, 'Goal', 50, 'Pot', { type: 'expense' }),
            { id: 'tr', amount: -80, category: 'Food', merchant: 'Bank', created_at: iso(`${ym(-2)}-12`), type: 'transfer' } as AuditTransaction,
            spend(`${ym(-2)}-13`, 'Food', 0, 'Zero'),
            ...logMonth(ym(-1), 4, 50),
        ];
        const a = audit(rows);
        expect(a.coverage).toMatchObject({ windowMonths: 3, observedMonths: 2, unknownMonths: 1 });
    });

    // FINDING 2: one countable row is enough to make a month "observed", and a matched
    // bill payment is such a row (handoff: matched payments "still show the month was
    // logged"). Three months of everyday logging followed by six months in which only
    // the rent was recorded therefore reads as 9 of 9 months observed, not stale, HIGH
    // confidence and everyday spending of nothing: the review's finding 4 ("high
    // confidence, nine covered months, £0 a month") again, with one bill in each
    // silent month. A month whose only records are bill payments says nothing about
    // food or transport, so it should be unknown for everyday spending (or at least
    // keep the history stale and the confidence below high).
    it('three logged months then six months of only a matched rent payment is not high confidence "£0 a month"', () => {
        const rent = ['2026-04-28', '2026-05-28', '2026-06-28', '2026-07-28', '2026-08-28', '2026-09-28'].map(d => spend(d, 'Housing', 1000, 'Landlord'));
        const a = audit([...logMonths(['2026-01', '2026-02', '2026-03']), ...rent], { commitmentChargeIds: new Set(rent.map(r => r.id!)) });
        expect(a.confidence).not.toBe('high');
        expect(a.coverage!.observedMonths).toBeLessThan(a.coverage!.windowMonths);
    });

    // QUESTION: the same shape without the bill matching (the rent is an ordinary
    // spending row), and a month with a single £5 purchase. Per the spec a month with
    // any record is observed and a category with nothing in it is a known zero, so
    // Food is averaged with a near-empty month. Pinned, not failed: it is the spec's
    // definition, but a month with one tiny row is probably not a month that was logged.
    it('QUESTION: a month with a single £5 purchase is a fully observed month (Food averages 140, medium confidence)', () => {
        const a = audit([...logMonth('2026-08', 11, 25), spend('2026-09-15', 'Food', 5, 'Kiosk')]);
        expect(a.coverage).toMatchObject({ windowMonths: 2, observedMonths: 2, unknownMonths: 0 });
        expect(avg(a, 'Food')).toBe(140);
        expect(a.confidence).toBe('medium');
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. The first month is partial
// ═════════════════════════════════════════════════════════════════════════════

describe('partial first month', () => {
    const firstMonthRows = (day: number, month = ym(-1), total = 100, n = 4) =>
        Array.from({ length: n }, (_, i) => spend(`${month}-${pad(Math.min(30, day + i))}`, 'Food', total / n, `Shop ${i}`));

    it('first record on the 25th is too little of a 30-day month to count at all (6 days)', () => {
        const a = audit(firstMonthRows(25, ym(-1), 100, 4)); // Sep 25-28
        expect(a.hasData).toBe(true);
        expect(a.coverage).toMatchObject({ windowMonths: 0, observedMonths: 0 });
        expect(avg(a, 'Food')).toBe(0); // not the £100 as if it were a full month
        expect(a.confidence).toBe('low');
    });

    it('first record on the 20th (11 observed days of 30) is scaled up, capped at 2.5x, not taken as a full month', () => {
        const a = audit(firstMonthRows(20, ym(-1), 100, 4));
        expect(a.coverage).toMatchObject({ windowMonths: 1, observedMonths: 1 });
        closeTo(avg(a, 'Food'), 250); // 100 x min(2.5, 30/11)
    });

    it('first record on the 18th (13 observed days) scales by 30/13, under the cap', () => {
        const a = audit(firstMonthRows(18, ym(-1), 100, 4));
        closeTo(avg(a, 'Food'), 100 * (30 / 13));
    });

    it('the 10-observed-day boundary: 30-day Sep counts from the 21st, not the 22nd', () => {
        expect(audit(firstMonthRows(21)).coverage!.windowMonths).toBe(1);
        expect(audit(firstMonthRows(22)).coverage!.windowMonths).toBe(0);
    });

    it('the 10-observed-day boundary in a 31-day month: Aug counts from the 22nd, not the 23rd', () => {
        const aug = (day: number) => [...firstMonthRows(day, '2026-08', 100, 4), ...logMonth(ym(-1), 4, 25)];
        expect(audit(aug(22)).coverage).toMatchObject({ windowMonths: 2, observedMonths: 2 });
        expect(audit(aug(23)).coverage).toMatchObject({ windowMonths: 1, observedMonths: 1 });
    });

    it('a payment made once a month is face value in a partial first month, not scaled', () => {
        // Netflix £12 on the 28th of Aug and Sep; everyday food from 15 Aug (17 days of 31).
        const rows = [
            spend('2026-08-28', 'Subscriptions', 12, 'Netflix'), spend('2026-09-28', 'Subscriptions', 12, 'Netflix'),
            ...Array.from({ length: 4 }, (_, i) => spend(`2026-08-${pad(15 + i * 3)}`, 'Food', 25, 'Grocer')),
            ...logMonth('2026-09', 4, 25),
        ];
        const a = audit(rows);
        expect(a.coverage).toMatchObject({ windowMonths: 2 });
        closeTo(avg(a, 'Subscriptions'), 12);
    });

    it('leap year: Feb 2028 has 29 days, so a first record on 11 Feb is 19 observed days scaled by 29/19', () => {
        const rows = Array.from({ length: 4 }, (_, i) => spend(`2028-02-${pad(11 + i * 4)}`, 'Food', 25, `Shop ${i}`));
        const a = auditSpending(rows, { analysisStart: '2027-04-01T00:00:00.000Z', analysisEnd: '2028-04-15T12:00:00.000Z', currencyCode: 'GBP' });
        expect(a.coverage).toMatchObject({ windowMonths: 2, observedMonths: 1, unknownMonths: 1 }); // Feb counted, Mar silent
        closeTo(avg(a, 'Food'), 100 * (29 / 19));
    });

    it('non-leap Feb 2027 has 28 days: the same record is 28/19', () => {
        const rows = Array.from({ length: 4 }, (_, i) => spend(`2027-02-${pad(10 + i * 4)}`, 'Food', 25, `Shop ${i}`));
        const a = auditSpending(rows, { analysisStart: '2026-04-01T00:00:00.000Z', analysisEnd: '2027-04-15T12:00:00.000Z', currencyCode: 'GBP' });
        closeTo(avg(a, 'Food'), 100 * (28 / 19));
    });

    it('29 Feb 2028 as the first record is one observed day: not a month; 20 Feb counts (10 days), 21 Feb does not (9)', () => {
        const run = (first: string, from = 'x') => auditSpending(
            [spend(first, 'Food', 30, from), spend(first, 'Food', 30, `${from}2`), spend(first, 'Food', 30, `${from}3`)],
            { analysisStart: '2027-04-01T00:00:00.000Z', analysisEnd: '2028-04-15T12:00:00.000Z', currencyCode: 'GBP' },
        );
        expect(run('2028-02-29').coverage!.windowMonths).toBe(1); // Feb skipped, Mar window, silent
        expect(run('2028-02-29').coverage!.observedMonths).toBe(0);
        expect(run('2028-02-20').coverage!.observedMonths).toBe(1);
        expect(run('2028-02-21').coverage!.observedMonths).toBe(0);
    });

    it('the current month is only projected from 12+ purchases over 7+ observed days', () => {
        const eleven = audit([...logMonths([ym(-2), ym(-1)]), ...Array.from({ length: 11 }, (_, i) => spend(`${ym(0)}-${pad(1 + i)}`, 'Food', 15, 'Grocer'))]);
        expect(eleven.usedPartialMonth).toBe(false);
        const twelve = audit([...logMonths([ym(-2), ym(-1)]), ...Array.from({ length: 12 }, (_, i) => spend(`${ym(0)}-${pad(1 + i)}`, 'Food', 15, 'Grocer'))]);
        expect(twelve.usedPartialMonth).toBe(true);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. Stale boundary
// ═════════════════════════════════════════════════════════════════════════════

describe('stale boundary (more than 45 days since the last record)', () => {
    const withLast = (date: string) => [...logMonths(['2026-05', '2026-06', '2026-07', '2026-08']), spend(date, 'Food', 15, 'Grocer')];

    it.each([
        ['44 days ago', '2026-09-16', false],
        ['45 days ago', '2026-09-15', false],
        ['46 days ago', '2026-09-14', true],
    ])('last record %s (%s) -> stale %s', (_label, date, stale) => {
        const a = audit(withLast(date));
        expect(a.coverage!.stale).toBe(stale);
        if (stale) expect(a.confidence).toBe('low');
    });

    it('one millisecond past 45 days is stale; exactly 45 days is not', () => {
        const last = new Date(Date.parse(NOW_ISO) - 45 * DAY_MS).toISOString();
        expect(audit(withLast(last)).coverage!.stale).toBe(false);
        const later = new Date(Date.parse(NOW_ISO) - 45 * DAY_MS - 1).toISOString();
        expect(audit(withLast(later)).coverage!.stale).toBe(true);
    });

    it('a stale history is low confidence however busy it was', () => {
        const rows = logMonths(Array.from({ length: 10 }, (_, i) => ym(-12 + i)), 30, 10); // Oct 25 - Jul 26, 300 purchases
        const a = audit(rows);
        expect(a.coverage!.stale).toBe(true);
        expect(a.coverage!.observedMonths / a.coverage!.windowMonths).toBeGreaterThanOrEqual(0.75);
        expect(a.confidence).toBe('low');
        expect(a.hasSufficientData).toBe(false);
    });

    it('nothing recorded at all is stale; lastRecordAt is the latest countable SPENDING record', () => {
        expect(audit([]).coverage).toMatchObject({ stale: true, lastRecordAt: null });
        const a = audit([...logMonths([ym(-3), ym(-2)]), credit(`${ym(0)}-20`, 2000)]);
        // A recent salary is not a spending record.
        expect(a.coverage!.lastRecordAt).toMatch(/^2026-08-/);
        expect(a.coverage!.stale).toBe(true);
    });

    it('a future-dated spend is not the last record and cannot make an old history look fresh', () => {
        const a = audit([...logMonths([ym(-6), ym(-5), ym(-4)]), spend('2026-11-15', 'Food', 15, 'Grocer')]);
        expect(a.coverage!.stale).toBe(true);
        expect(a.coverage!.lastRecordAt).toMatch(/^2026-06-/);
    });

    it('across the year end: last record 20 Dec is stale on 5 Feb (47 days) but not on 3 Feb (45)', () => {
        const rows = [...logMonths(['2026-10', '2026-11']), spend('2026-12-20', 'Food', 15, 'Grocer')];
        const run = (now: string) => auditSpending(rows, { analysisStart: '2026-02-01T00:00:00.000Z', analysisEnd: now, currencyCode: 'GBP' });
        expect(run('2027-02-05T12:00:00.000Z').coverage!.stale).toBe(true);
        expect(run('2027-02-03T12:00:00.000Z').coverage!.stale).toBe(false);
    });

    // QUESTION: the cut-off is 45 x 24h of elapsed time. Across the UK clock change
    // (BST ends 25 Oct 2026) a record "45 calendar days ago at the same local time"
    // is 45 days + 1 hour, so it reads stale. The audit has no zone, so this pins
    // the elapsed-time rule rather than calling it a bug.
    it('QUESTION: 45 London calendar days across the 25 Oct clock change is 45d+1h, which reads stale', () => {
        const rows = [...logMonths(['2026-05', '2026-06', '2026-07', '2026-08']), spend('2026-09-10T11:00:00.000Z', 'Food', 15, 'Grocer')]; // 12:00 BST
        const a = auditSpending(rows, { analysisStart: START_ISO, analysisEnd: '2026-10-25T12:00:00.000Z', currencyCode: 'GBP' }); // 12:00 GMT
        expect(a.coverage!.stale).toBe(true);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 4. Confidence boundaries
// ═════════════════════════════════════════════════════════════════════════════

describe('confidence', () => {
    const monthsOf = (offsets: number[], n = 8) => logMonths(offsets.map(ym), n);

    it('high at exactly 75% coverage: 3 of 4 months', () => {
        // Jun, Jul, Sep logged (Aug silent): window 4, observed 3.
        const a = audit(monthsOf([-4, -3, -1]));
        expect(a.coverage).toMatchObject({ windowMonths: 4, observedMonths: 3 });
        expect(a.confidence).toBe('high');
    });

    it('not high at 60% (3 of 5 months), but medium while recent', () => {
        const a = audit(monthsOf([-5, -3, -1])); // May, Jul, Sep
        expect(a.coverage).toMatchObject({ windowMonths: 5, observedMonths: 3 });
        expect(a.confidence).toBe('medium');
        expect(a.hasSufficientData).toBe(true);
    });

    it('12 months: 9 observed (75%) is high, 8 is not', () => {
        const all = Array.from({ length: 12 }, (_, i) => -12 + i); // Oct 25 .. Sep 26
        const nine = audit(monthsOf(all.filter(o => ![-10, -8, -6].includes(o))));
        expect(nine.coverage).toMatchObject({ windowMonths: 12, observedMonths: 9 });
        expect(nine.confidence).toBe('high');
        const eight = audit(monthsOf(all.filter(o => ![-10, -8, -6, -4].includes(o))));
        expect(eight.coverage).toMatchObject({ windowMonths: 12, observedMonths: 8 });
        expect(eight.confidence).toBe('medium');
    });

    it('high also needs 3 months and 24 purchases: 23 purchases over 3 months is medium', () => {
        const rows = [...logMonth(ym(-3), 8, 15), ...logMonth(ym(-2), 8, 15), ...logMonth(ym(-1), 7, 15)];
        expect(audit(rows).confidence).toBe('medium');
        expect(audit([...rows, spend(`${ym(-1)}-28`, 'Food', 15, 'Grocer')]).confidence).toBe('high');
    });

    it('medium needs 2 months and 12 purchases: 11 purchases over 2 months is low', () => {
        const rows = [...logMonth(ym(-2), 6, 15), ...logMonth(ym(-1), 5, 15)];
        expect(audit(rows).confidence).toBe('low');
        expect(audit([...rows, spend(`${ym(-1)}-28`, 'Food', 15, 'Grocer')]).confidence).toBe('medium');
    });

    it('recent but thin (1 purchase, one month) is low; stale is low whatever the coverage', () => {
        expect(audit([spend(`${ym(-1)}-10`, 'Food', 15)]).confidence).toBe('low');
        const stale = audit(logMonths(['2026-05', '2026-06', '2026-07']));
        expect(stale.coverage).toMatchObject({ stale: true });
        expect(stale.confidence).toBe('low');
    });

    it('medium is never given to a stale history', () => {
        const rows = logMonths(['2026-04', '2026-05'], 8);
        const a = audit(rows);
        expect(a.coverage!.stale).toBe(true);
        expect(a.confidence).toBe('low');
    });

    it('old months do not make a fresh sparse history confident: 11 silent months then one busy month', () => {
        const a = audit(logMonth(ym(-1), 40, 5)); // first record Sep 1
        expect(a.coverage!.windowMonths).toBe(1);
        expect(a.confidence).toBe('low'); // one month
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 5. Income
// ═════════════════════════════════════════════════════════════════════════════

describe('income evidence', () => {
    const withSalary = (months: number[], amount: number | ((m: number) => number) = 3000, spendMonths = months) => [
        ...logMonths(spendMonths.map(ym)),
        ...months.map(m => credit(`${ym(m)}-28`, typeof amount === 'function' ? amount(m) : amount)),
    ];

    it('steady salary in every one of 6 months is history, the typical month', () => {
        const a = audit(withSalary([-6, -5, -4, -3, -2, -1], m => 3000 + (m === -4 ? 400 : 0)));
        expect(a.incomeBasis).toEqual({ source: 'history', monthsWithIncome: 6, observedMonths: 6, unknownMonths: 0 });
        expect(a.income).toBe(3000);
        expect(a.incomeWasEstimated).toBe(true);
    });

    it('a freelancer paid in 3 of 6 months is irregular: the mean over every observed month, not the typical good month', () => {
        const rows = withSalary([-5, -3, -1], m => ({ [-5]: 3000, [-3]: 6000, [-1]: 3000 } as Record<number, number>)[m], [-6, -5, -4, -3, -2, -1]);
        const a = audit(rows);
        expect(a.incomeBasis).toEqual({ source: 'history_irregular', monthsWithIncome: 3, observedMonths: 6, unknownMonths: 0 });
        expect(a.income).toBe(2000); // 12000 / 6, not the 3000 median
    });

    it.each([
        // observed months, months with income, regular?
        [4, 3, true], [4, 2, false], [8, 6, true], [8, 5, false], [5, 4, true], [5, 3, false], [12, 9, true], [12, 8, false], [2, 2, true],
    ])('75%% regularity threshold: %i observed months, income in %i -> regular %s', (observed, paid, regular) => {
        const spendOffsets = Array.from({ length: observed }, (_, i) => -observed + i);
        const rows = withSalary(spendOffsets.slice(0, paid), 2000, spendOffsets);
        const a = audit(rows);
        expect(a.incomeBasis!.observedMonths).toBe(observed);
        expect(a.incomeBasis!.monthsWithIncome).toBe(paid);
        expect(a.incomeBasis!.source).toBe(regular ? 'history' : 'history_irregular');
        expect(a.income).toBe(regular ? 2000 : (2000 * paid) / observed);
    });

    it('months with no records at all are unknown, not unpaid: they stay out of the irregular average', () => {
        // Salary in Jun and Sep, spending logged Jun, Sep only; Jul and Aug silent.
        const rows = withSalary([-4, -1], 2400, [-4, -1]);
        const a = audit(rows);
        expect(a.incomeBasis).toEqual({ source: 'history', monthsWithIncome: 2, observedMonths: 2, unknownMonths: 2 });
        expect(a.income).toBe(2400);
        // Add a logged but unpaid month: now it IS a zero, so 2 of 3 is irregular (2 < 2.25).
        const b = audit(withSalary([-4, -1], 2400, [-4, -2, -1]));
        expect(b.incomeBasis).toMatchObject({ source: 'history_irregular', monthsWithIncome: 2, observedMonths: 3, unknownMonths: 1 });
        expect(b.income).toBe(1600);
    });

    it('one paid month is not enough to estimate income', () => {
        const a = audit(withSalary([-1], 3000, [-3, -2, -1]));
        expect(a.income).toBe(0);
        expect(a.incomeBasis!.source).toBe('none');
        expect(a.incomeWasEstimated).toBe(false);
    });

    it('a profile income wins and is labelled profile; history is not consulted', () => {
        const a = audit(withSalary([-3, -2, -1], 1500), { monthlyIncome: 3200 });
        expect(a.income).toBe(3200);
        expect(a.incomeBasis!.source).toBe('profile');
        expect(a.incomeWasEstimated).toBe(false);
    });

    it('credits that are refunds are not income', () => {
        const rows = [-3, -2, -1].flatMap(m => [
            spend(`${ym(m)}-05`, 'Shopping', 60, 'Zara'),
            ...logMonth(ym(m), 3, 20),
            { id: `rf${m}`, amount: 60, category: 'Shopping', merchant: 'Zara', description: 'Refund', created_at: iso(`${ym(m)}-20`), type: 'income' } as AuditTransaction,
        ]);
        const a = audit(rows);
        expect(a.income).toBe(0);
        expect(a.incomeBasis!.source).toBe('none');
        expect(a.incomeBasis!.monthsWithIncome).toBe(0);
        expect(a.incomeWasEstimated).toBe(false);
    });

    it('a refund-labelled credit with no purchase on record is still not income', () => {
        const rows = [-4, -3, -2, -1].flatMap(m => [
            ...logMonth(ym(m), 3, 20),
            { id: `rf${m}`, amount: 45, category: 'Shopping', merchant: 'Argos', description: 'Refund for order', created_at: iso(`${ym(m)}-20`), type: 'income' } as AuditTransaction,
        ]);
        const a = audit(rows);
        expect(a.income).toBe(0);
    });

    it('future-dated income never counts as money received', () => {
        const rows = [
            ...logMonths([ym(-3), ym(-2), ym(-1)]),
            credit('2026-11-28', 3000), credit('2026-12-28', 3000), credit('2027-01-28', 3000), // scheduled
            credit('2026-10-30T18:00:00.000Z', 3000), // later today, after the clock
        ];
        const a = audit(rows);
        expect(a.income).toBe(0);
        expect(a.incomeBasis).toMatchObject({ source: 'none', monthsWithIncome: 0 });
    });

    it('future-dated income does not turn unknown months into observed ones either', () => {
        const base = audit(logMonths([ym(-3), ym(-1)]));
        const withFuture = audit([...logMonths([ym(-3), ym(-1)]), credit('2026-11-28', 3000), credit('2026-12-28', 3000)]);
        expect(withFuture.incomeBasis).toEqual(base.incomeBasis);
        expect(withFuture.coverage).toEqual(base.coverage);
    });

    it('this month\'s pay (a partial month) is not counted yet, and neither is pay before the window', () => {
        const rows = [...logMonths([ym(-2), ym(-1)]), credit(`${ym(0)}-25`, 3000), credit('2025-08-28', 3000), credit('2025-09-28', 3000)];
        expect(audit(rows).income).toBe(0);
    });

    it('goal / pot returns, adjustments and excluded credits are not income', () => {
        const rows = [-3, -2, -1].flatMap(m => [
            ...logMonth(ym(m), 3, 20),
            credit(`${ym(m)}-10`, 500, 'Pot', { category: 'Goal' }),
            credit(`${ym(m)}-11`, 500, 'Wallet', { category: 'Adjustment' }),
            credit(`${ym(m)}-12`, 500, 'Mate', { exclude_from_budget: true }),
            { id: `t${m}`, amount: 500, category: 'Income', merchant: 'Savings', created_at: iso(`${ym(m)}-13`), type: 'transfer' } as AuditTransaction,
        ]);
        expect(audit(rows).income).toBe(0);
    });

    it('income across a year end: Dec and Jan pay are two consecutive months', () => {
        const rows = [
            ...logMonth('2026-12', 8, 15), ...logMonth('2027-01', 8, 15),
            credit('2026-12-28', 2500), credit('2027-01-28', 2500),
        ];
        const a = auditSpending(rows, { analysisStart: '2026-02-01T00:00:00.000Z', analysisEnd: '2027-02-14T12:00:00.000Z', currencyCode: 'GBP' });
        expect(a.incomeBasis).toEqual({ source: 'history', monthsWithIncome: 2, observedMonths: 2, unknownMonths: 0 });
        expect(a.income).toBe(2500);
    });

    // QUESTION: any positive credit that is not recognisably a refund counts as
    // income. Two £40 friend repayments in a year give an estimated income of
    // about £7 a month (irregular), and the planner then reports the user as over
    // income. Labelled irregular and listed under "Check before saving", and the
    // same estimate existed before this change, so it is pinned here, not failed.
    it('QUESTION: two small stray credits become the income estimate (labelled irregular)', () => {
        const rows = [...logMonths([-6, -5, -4, -3, -2, -1].map(ym)), credit(`${ym(-5)}-12`, 40, 'Sam'), credit(`${ym(-2)}-12`, 40, 'Sam')];
        const a = audit(rows);
        expect(a.incomeBasis!.source).toBe('history_irregular');
        closeTo(a.income, 80 / 6);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 6. Statements imported from before sign-up
// ═════════════════════════════════════════════════════════════════════════════

describe('history from before sign-up', () => {
    it('the audit has no sign-up cutoff: imported statement rows from months before count in full', () => {
        const imported = logMonths(['2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08'], 10, 20).map(t => ({ ...t, bank_account_id: 'acc1' }));
        const manual = logMonth('2026-09', 10, 20);
        const a = audit([...imported, ...manual]);
        expect(a.coverage).toMatchObject({ windowMonths: 7, observedMonths: 7, unknownMonths: 0, stale: false });
        expect(a.confidence).toBe('high');
        expect(avg(a, 'Food')).toBe(200);
    });

    it('import only (nothing since): counted as history, honestly stale', () => {
        const a = audit(logMonths(['2026-03', '2026-04', '2026-05'], 10, 20));
        expect(a.coverage!.stale).toBe(true);
        expect(a.coverage!.windowMonths).toBe(7); // Mar..Sep: nothing logged since May is unknown, not zero
        expect(a.coverage!.observedMonths).toBe(3);
        expect(avg(a, 'Food')).toBe(200);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 7. Spikes: one large payment
// ═════════════════════════════════════════════════════════════════════════════

describe('a lone large payment', () => {
    const shopping = () => [...logMonth(ym(-2), 6, 10, 'Shopping', 'Zara'), ...logMonth(ym(-1), 6, 10, 'Shopping', 'Zara')];

    it('a lone £1,000 Housing payment stays monthly at face value and is listed to confirm', () => {
        const a = audit([...shopping(), spend(`${ym(-1)}-01`, 'Housing', 1000, 'Landlord')]);
        expect(avg(a, 'Housing')).toBe(1000);
        expect(a.oneOffMonthlyReserve).toBe(0);
        expect(a.provisionalCharges).toEqual([{
            category: 'Housing', name: 'Landlord', amount: 1000, date: `${ym(-1)}-01T12:00:00.000Z`, treatment: 'monthly',
        }]);
    });

    it('a lone £1,000 Bills payment is spread over a year (about £83 a month) and listed to confirm', () => {
        const a = audit([...shopping(), spend(`${ym(-1)}-05`, 'Bills', 1000, 'Annual licence')]);
        closeTo(avg(a, 'Bills'), 1000 / 12, 0.01);
        closeTo(a.oneOffMonthlyReserve, 1000 / 12, 0.01);
        expect(a.provisionalCharges).toEqual([expect.objectContaining({ category: 'Bills', name: 'Annual licence', amount: 1000, treatment: 'spread' })]);
    });

    it('the same Housing payment repeated in two months is rent, not a spike: monthly, nothing to confirm', () => {
        const a = audit([...shopping(), spend(`${ym(-2)}-01`, 'Housing', 1000, 'Landlord'), spend(`${ym(-1)}-01`, 'Housing', 1000, 'Landlord')]);
        expect(avg(a, 'Housing')).toBe(1000);
        expect(a.provisionalCharges).toEqual([]);
    });

    it('repeated large Bills payments are a habit: no reserve, no prompt', () => {
        const a = audit([...shopping(), spend(`${ym(-2)}-05`, 'Bills', 600, 'Energy Co'), spend(`${ym(-1)}-05`, 'Bills', 600, 'Energy Co')]);
        expect(avg(a, 'Bills')).toBe(600);
        expect(a.oneOffMonthlyReserve).toBe(0);
        expect(a.provisionalCharges).toEqual([]);
    });

    it('a lone Housing payment the user already marked one-off is not asked about again: reserve only', () => {
        const a = audit([...shopping(), spend(`${ym(-1)}-01`, 'Housing', 1000, 'Deposit', { is_one_off: true })]);
        expect(a.provisionalCharges).toEqual([]);
        closeTo(avg(a, 'Housing'), 1000 / 12, 0.01);
    });

    it('a lone large Wants purchase is left out of the baseline, silently (no reserve, no prompt)', () => {
        const a = audit([...logMonths([ym(-2), ym(-1)], 6, 10), spend(`${ym(-1)}-12`, 'Shopping', 900, 'Laptop shop')]);
        expect(avg(a, 'Shopping')).toBe(0);
        expect(a.oneOffMonthlyReserve).toBe(0);
        expect(a.provisionalCharges).toEqual([]);
    });

    // FINDING 3: a one-off large Wants purchase in a category that is ALSO bought
    // little and often is only moved out of the baseline when the category has
    // under two months of spending. With two logged months the average is the
    // MEAN of [£60, £960], so £60 a month of shopping plus one £900 laptop becomes
    // a £510 a month Shopping limit proposal. (Pre-existing rule SPIKE_MIN_MONTHS,
    // not introduced by this diff, but it feeds the new plan unchanged.)
    // Accepted and pinned (pre-existing rule): with two months the baseline is their mean. A wider
    // spike rule for two-month categories would also catch two months of rent, so it is left to the
    // one-off flag ("mark it one-off"); with three months the median already handles it (next test).
    it('QUESTION: a one-off £900 purchase among £60 a month in a two-month history averages to £510', () => {
        const a = audit([
            ...logMonth(ym(-2), 6, 10, 'Shopping', 'Zara'),
            ...logMonth(ym(-1), 6, 10, 'Shopping', 'Zara'),
            spend(`${ym(-1)}-20`, 'Shopping', 900, 'Laptop shop'),
        ]);
        expect(avg(a, 'Shopping')).toBe(510);
    });

    it('with three logged months the same laptop is handled by the median', () => {
        const a = audit([
            ...logMonth(ym(-3), 6, 10, 'Shopping', 'Zara'), ...logMonth(ym(-2), 6, 10, 'Shopping', 'Zara'),
            ...logMonth(ym(-1), 6, 10, 'Shopping', 'Zara'), spend(`${ym(-1)}-20`, 'Shopping', 900, 'Laptop shop'),
        ]);
        expect(avg(a, 'Shopping')).toBe(60);
    });

    it('a lone big Food shop (a needs category) goes to the yearly reserve, not the monthly baseline', () => {
        const a = audit([...logMonths([ym(-2), ym(-1)], 6, 15), spend(`${ym(-1)}-22`, 'Transport', 800, 'Garage')]);
        closeTo(avg(a, 'Transport'), 800 / 12, 0.01);
    });

    it('a matched bill payment (commitmentChargeIds) never becomes a spike or a prompt', () => {
        const rent = spend(`${ym(-1)}-01`, 'Housing', 1000, 'Landlord');
        const a = audit([...shopping(), rent], { commitmentChargeIds: new Set([rent.id!]) });
        expect(avg(a, 'Housing')).toBe(0);
        expect(a.provisionalCharges).toEqual([]);
        expect(a.coverage!.observedMonths).toBe(2); // still shows the month was logged
    });

    // Decided with FINDING 1: a month of only a bill payment the plan adds itself is UNKNOWN for
    // everyday spending, not a known month of £0 (it read as "high confidence, Food £0").
    it('a month of only a matched rent payment is unknown everyday spending, not £0', () => {
        const rent = spend(`${ym(-2)}-01`, 'Housing', 1000, 'Landlord');
        const a = audit([...logMonth(ym(-3), 6, 20), rent, ...logMonth(ym(-1), 6, 20)], { commitmentChargeIds: new Set([rent.id!]) });
        expect(a.coverage).toMatchObject({ windowMonths: 3, observedMonths: 2, unknownMonths: 1 });
    });

    it('a refund of a matched bill payment is not netted against unrelated spending in that category', () => {
        const rent = spend(`${ym(-1)}-01`, 'Housing', 1000, 'Landlord');
        const other = [spend(`${ym(-2)}-10`, 'Housing', 80, 'Plumber'), spend(`${ym(-1)}-10`, 'Housing', 80, 'Locksmith')];
        const refund = { id: 'rfd', amount: 1000, category: 'Housing', merchant: 'Landlord', description: 'Refund', created_at: iso(`${ym(-1)}-15`), type: 'income' } as AuditTransaction;
        const a = audit([...logMonths([ym(-2), ym(-1)], 6, 15), rent, ...other, refund], { commitmentChargeIds: new Set([rent.id!]) });
        expect(avg(a, 'Housing')).toBe(80);
    });

    it('a fully refunded lone payment disappears: no spike, no prompt', () => {
        const refund = { id: 'rfd', amount: 1000, category: 'Housing', merchant: 'Landlord', description: 'Refund', created_at: iso(`${ym(-1)}-15`), type: 'income' } as AuditTransaction;
        const a = audit([...shopping(), spend(`${ym(-1)}-01`, 'Housing', 1000, 'Landlord'), refund]);
        expect(avg(a, 'Housing')).toBe(0);
        expect(a.provisionalCharges).toEqual([]);
    });

    // QUESTION: the audit builds its baseline from complete months, so a first rent
    // payment made THIS month (1 Oct) is not evidence at all: no Housing line, no
    // prompt (a first payment in September would be kept monthly and listed). The
    // planner then proposes Housing £0 with savings on top unless a bill is also
    // registered. Consistent with "the open month is not a sample", but it is the
    // new-flat case the lone-Housing rule exists for. Pinned, not failed.
    it('QUESTION: a first rent payment in the open month is ignored, with no prompt', () => {
        const rows = [...logMonths([ym(-2), ym(-1)], 6, 10, 'Shopping'), spend(`${ym(0)}-01`, 'Housing', 1000, 'Landlord')];
        const a = audit(rows);
        expect(a.byCategory.map(c => c.category)).toEqual(['Shopping']);
        expect(a.provisionalCharges).toEqual([]);
        expect(a.usedPartialMonth).toBe(false);
    });

    it('with only two large purchases on record nothing is "far larger than typical": both stay in the baseline', () => {
        const a = audit([spend(`${ym(-1)}-01`, 'Housing', 1000, 'Landlord'), spend(`${ym(-1)}-02`, 'Food', 900, 'Caterer')]);
        expect(avg(a, 'Housing')).toBe(1000);
        expect(a.provisionalCharges).toEqual([]);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 8. Dates and zones
// ═════════════════════════════════════════════════════════════════════════════

describe('dates, zones and calendar edges (UTC months; run again with TZ=Europe/London)', () => {
    it('a record at 23:30 UTC on the last day of September is a September record whatever the process zone', () => {
        // 23:30Z on 30 Sep is 00:30 BST on 1 Oct for a London user; the audit buckets by UTC.
        const rows = [...logMonth(ym(-2), 6, 20), spend('2026-09-30T23:30:00.000Z', 'Food', 20, 'Grocer')];
        const a = audit(rows);
        expect(a.coverage).toMatchObject({ windowMonths: 2, observedMonths: 2, unknownMonths: 0 });
        expect(a.coverage!.lastRecordAt).toBe('2026-09-30T23:30:00.000Z');
    });

    it('a record at 23:30 on 31 Oct (the clock-change month, GMT = UTC) is in October, the current month', () => {
        const a = auditSpending(
            [...logMonths(['2026-08', '2026-09']), spend('2026-10-31T23:30:00.000Z', 'Food', 20, 'Grocer')],
            { analysisStart: START_ISO, analysisEnd: '2026-10-31T23:45:00.000Z', currencyCode: 'GBP' },
        );
        expect(a.coverage!.lastRecordAt).toBe('2026-10-31T23:30:00.000Z');
        expect(a.coverage).toMatchObject({ windowMonths: 2, observedMonths: 2 }); // October is the open month
    });

    it('at 00:00:00.000Z on 1 Nov October is a complete month; one millisecond earlier it is still open', () => {
        const rows = logMonths(['2026-08', '2026-09', '2026-10']);
        const at = (now: string) => auditSpending(rows, { analysisStart: START_ISO, analysisEnd: now, currencyCode: 'GBP' });
        expect(at('2026-11-01T00:00:00.000Z').coverage).toMatchObject({ windowMonths: 3, observedMonths: 3 });
        expect(at('2026-10-31T23:59:59.999Z').coverage).toMatchObject({ windowMonths: 2, observedMonths: 2 });
    });

    it('the two 01:30s on 25 Oct 2026 (BST then GMT) are two instants in the same month', () => {
        const a = audit([
            ...logMonths(['2026-08', '2026-09']),
            spend('2026-10-25T00:30:00.000Z', 'Food', 10, 'Cafe'), spend('2026-10-25T01:30:00.000Z', 'Food', 10, 'Cafe'),
        ]);
        expect(a.coverage!.lastRecordAt).toBe('2026-10-25T01:30:00.000Z');
        expect(a.transactionCount).toBe(2 * 8 + 2);
    });

    it('29 Feb 2028 belongs to February: a month of 29 days, the previous record 28 Feb is not "February twice"', () => {
        const rows = [...logMonth('2028-01', 8, 15), spend('2028-02-28', 'Food', 15, 'Grocer'), spend('2028-02-29', 'Food', 15, 'Grocer'), spend('2028-03-01', 'Food', 15, 'Grocer')];
        const a = auditSpending(rows, { analysisStart: '2027-04-01T00:00:00.000Z', analysisEnd: '2028-04-10T12:00:00.000Z', currencyCode: 'GBP' });
        expect(a.coverage).toMatchObject({ windowMonths: 3, observedMonths: 3, unknownMonths: 0 }); // Jan, Feb, Mar
    });

    it('December into January: a four-month history across the year end has no phantom unknown month', () => {
        const rows = logMonths(['2026-10', '2026-11', '2026-12', '2027-01']);
        const a = auditSpending(rows, { analysisStart: '2026-02-01T00:00:00.000Z', analysisEnd: '2027-02-14T12:00:00.000Z', currencyCode: 'GBP' });
        expect(a.coverage).toMatchObject({ windowMonths: 4, observedMonths: 4, unknownMonths: 0, stale: false });
        expect(a.confidence).toBe('high');
    });

    it('December silent between logged November and January is the one unknown month', () => {
        const rows = logMonths(['2026-10', '2026-11', '2027-01']);
        const a = auditSpending(rows, { analysisStart: '2026-02-01T00:00:00.000Z', analysisEnd: '2027-02-14T12:00:00.000Z', currencyCode: 'GBP' });
        expect(a.coverage).toMatchObject({ windowMonths: 4, observedMonths: 3, unknownMonths: 1 });
    });

    it('a window starting mid-year-end: first record on 15 Dec scales by 31/17 and January is complete', () => {
        const rows = [
            ...Array.from({ length: 4 }, (_, i) => spend(`2026-12-${pad(15 + i * 4)}`, 'Food', 25, `Shop ${i}`)),
            ...logMonth('2027-01', 4, 25),
        ];
        const a = auditSpending(rows, { analysisStart: '2026-02-01T00:00:00.000Z', analysisEnd: '2027-02-14T12:00:00.000Z', currencyCode: 'GBP' });
        expect(a.coverage).toMatchObject({ windowMonths: 2, observedMonths: 2 });
        closeTo(avg(a, 'Food'), (100 * (31 / 17) + 100) / 2);
    });

    // FINDING 4: the month a row belongs to is read from the first 7 characters of its
    // created_at string, while the window, the stale test and the last record use the
    // parsed instant. For a UTC string those agree. For the same instant written with
    // an offset (2026-10-01T00:30:00+01:00 is 23:30Z on 30 Sep) the row is bucketed
    // into October but is a September instant, and it can be counted in a month that
    // does not exist yet. The app's own rows come back as +00:00, so this is latent;
    // the fix is to take the month from the parsed instant (UTC).
    it('the same instant written with different offsets lands in the same month', () => {
        // Supabase returns +00:00; some paths pass an explicit offset. 23:30Z on 30 Sep is 00:30+01:00 on 1 Oct.
        const utc = audit([...logMonth(ym(-2), 6, 20), spend('2026-09-30T23:30:00+00:00', 'Food', 20, 'Grocer')]);
        const offset = audit([...logMonth(ym(-2), 6, 20), spend('2026-10-01T00:30:00+01:00', 'Food', 20, 'Grocer')]);
        expect(offset.coverage).toEqual(utc.coverage);
        expect(offset.byCategory).toEqual(utc.byCategory);
    });

    it('results do not depend on the process zone: pinned expected figures', () => {
        // Same fixture, numbers written down: any zone-dependent bucketing would change them.
        const rows = [
            spend('2026-08-31T23:30:00.000Z', 'Food', 50, 'A1'), spend('2026-08-31T23:59:59.999Z', 'Food', 50, 'A2'),
            spend('2026-09-01T00:00:00.000Z', 'Food', 70, 'B1'), spend('2026-09-30T23:30:00.000Z', 'Food', 70, 'B2'),
            spend('2026-10-01T00:30:00.000Z', 'Food', 999, 'C1'),
        ];
        const a = audit(rows);
        // Aug 31 is a one-day first month (excluded); Sep holds 140; October is open.
        expect(a.coverage).toMatchObject({ windowMonths: 1, observedMonths: 1 });
        expect(avg(a, 'Food')).toBe(140);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 9. Robustness
// ═════════════════════════════════════════════════════════════════════════════

describe('hostile and awkward rows', () => {
    const base = () => logMonths([ym(-3), ym(-2), ym(-1)]);

    it('amounts as strings are read as numbers', () => {
        const rows = [...base(), spend(`${ym(-1)}-20`, 'Food', '12.50', 'Cafe'), { ...credit(`${ym(-1)}-28`, 0), amount: '2500.00' } as AuditTransaction];
        const a = audit(rows);
        expect(a.transactionCount).toBe(25);
        expect(allFinite(a)).toBeNull();
    });

    it.each([[NaN], [Infinity], [-Infinity], ['abc'], [undefined], [null]])('amount %p is ignored without breaking the audit', (bad) => {
        const clean = audit(base());
        const dirty = audit([...base(), { id: 'bad', amount: bad as never, category: 'Food', merchant: 'X', created_at: iso(`${ym(-1)}-15`), type: 'expense' }]);
        expect(diff(dirty, clean)).toEqual([]);
    });

    it('a 1e9 purchase stays finite and does not poison the other categories', () => {
        const a = audit([...base(), spend(`${ym(-1)}-15`, 'Shopping', 1e9, 'Yacht')]);
        expect(allFinite(a)).toBeNull();
        expect(avg(a, 'Food')).toBe(120);
        expect(a.totalMonthlySpend).toBeLessThan(1e9);
    });

    it('"expenses" with the wrong sign are ignored, not treated as income or spending', () => {
        const clean = audit(base());
        const wrong = audit([
            ...base(),
            { id: 'p1', amount: 80, category: 'Food', merchant: 'X', created_at: iso(`${ym(-1)}-15`), type: 'expense' } as AuditTransaction,
            { id: 'p2', amount: -80, category: 'Income', merchant: 'X', created_at: iso(`${ym(-1)}-15`), type: 'income' } as AuditTransaction,
        ]);
        expect(diff(wrong, clean)).toEqual([]);
    });

    // FINDING 5: the same transaction id appearing twice is counted twice. The
    // loader pages with offset ranges (budgetInputs.fetchSpendingHistory), so a
    // row inserted while a heavy user's pages load shifts the offsets and the row
    // on a page boundary comes back on both pages. The audit never de-duplicates.
    it('a row delivered twice (same id) counts once', () => {
        const once = audit(base());
        const dup = base();
        const twice = audit([...dup, { ...dup[3] }, { ...dup[10] }]);
        expect(twice.transactionCount).toBe(once.transactionCount);
        expect(avg(twice, 'Food')).toBe(avg(once, 'Food'));
    });

    it('0.1 + 0.2 style sums leave no float dust in what the planner rounds', () => {
        const rows = [-3, -2, -1].flatMap(m => [spend(`${ym(m)}-02`, 'Food', 0.1, 'A'), spend(`${ym(m)}-04`, 'Food', 0.2, 'B')]);
        const a = audit(rows);
        closeTo(avg(a, 'Food'), 0.3, 1e-12);
    });

    it('unknown, empty and odd categories fall into Other without breaking anything', () => {
        const rows = [-3, -2, -1].flatMap(m => [
            spend(`${ym(m)}-02`, 'Pets', 10, 'Vet'), spend(`${ym(m)}-03`, '', 10, 'Mystery'), spend(`${ym(m)}-04`, null, 10, 'Nothing'),
            spend(`${ym(m)}-05`, '   FOOD  ', 10, 'Upper'), spend(`${ym(m)}-06`, 'Cats & Dogs', 10, 'Vet'),
        ]);
        const a = audit(rows);
        expect(allFinite(a)).toBeNull();
        expect(avg(a, 'Other')).toBe(40);
        expect(avg(a, 'Food')).toBe(10);
    });

    // FINDING 6: category names equal to Object.prototype members resolve to inherited
    // functions (lib/budgetCategories.ts looks the lower-cased name up in a plain
    // object), so the "category" becomes a function and spending vanishes from every
    // named category. Needs a user-typed category such as "constructor", so low.
    it.each([['constructor'], ['__proto__']])('a category named %p is just Other', (name) => {
        const rows = [-3, -2, -1].map(m => spend(`${ym(m)}-02`, name, 10, 'Odd'));
        const a = audit(rows);
        expect(a.byCategory.map(c => c.category)).toEqual(['Other']);
        expect(avg(a, 'Other')).toBe(10);
    });

    it('missing merchants and descriptions, punctuation-only merchants and null input do not throw', () => {
        expect(() => audit([spend(`${ym(-1)}-02`, 'Food', 10, null), spend(`${ym(-1)}-03`, 'Food', 10, '!!!'), spend(`${ym(-1)}-04`, 'Food', 10, '')])).not.toThrow();
        expect(() => auditSpending(null as never, { analysisStart: START_ISO, analysisEnd: NOW_ISO })).not.toThrow();
        expect(auditSpending(undefined as never, { analysisStart: START_ISO, analysisEnd: NOW_ISO }).hasData).toBe(false);
    });

    it('unparseable and out-of-window dates are dropped', () => {
        const clean = audit(base());
        const dirty = audit([
            ...base(),
            { id: 'd1', amount: -50, category: 'Food', merchant: 'X', created_at: 'not a date', type: 'expense' } as AuditTransaction,
            spend('2025-09-30T23:59:59.999Z', 'Food', 50, 'Before'), // one ms before the window
            spend('2027-01-01', 'Food', 50, 'After'),
        ]);
        expect(diff(dirty, clean)).toEqual([]);
    });

    it('a record exactly at the window start is in; one exactly at "now" is in; one millisecond later is out', () => {
        const rows = [spend(START_ISO, 'Food', 20, 'First'), ...base()];
        expect(audit(rows).transactionCount).toBe(25);
        const atNow = audit([...base(), spend(NOW_ISO, 'Food', 20, 'Now')]);
        expect(atNow.transactionCount).toBe(25);
        const after = audit([...base(), spend('2026-10-30T12:00:00.001Z', 'Food', 20, 'Later')]);
        expect(after.transactionCount).toBe(24);
    });

    it.each([[NaN], [-5], [null], ['abc'], [0]])('a profile income of %p is unknown, not a figure', (bad) => {
        const a = audit(logMonths([ym(-3), ym(-2), ym(-1)]), { monthlyIncome: bad as never });
        expect(a.income).toBe(0);
        expect(a.incomeBasis!.source).toBe('none');
        expect(allFinite(a)).toBeNull();
    });

    // FINDING 7: Math.min(...) / Math.max(...) over every row throw RangeError once the
    // history passes roughly 100,000 rows in Node (Hermes has a smaller argument limit),
    // so Build fails outright for a very busy account instead of analysing it. Needs an
    // unrealistic consumer history, hence low; a reduce() loop has no such limit.
    it('a very large history (150,000 rows) is analysed, not rejected with a stack overflow', () => {
        const rows: AuditTransaction[] = [];
        for (let i = 0; i < 150_000; i++) {
            rows.push({ id: `h${i}`, amount: -5, category: 'Food', merchant: `M${i % 50}`, created_at: `2026-0${1 + (i % 9)}-${pad(1 + (i % 28))}T12:00:00.000Z`, type: 'expense' });
        }
        expect(() => audit(rows)).not.toThrow();
    });

    it('rows with only commitment charges: nothing crashes, and no month counts as logged everyday spending', () => {
        const rows = base();
        const a = audit(rows, { commitmentChargeIds: new Set(rows.map(r => r.id!)) });
        expect(allFinite(a)).toBeNull();
        expect(a.byCategory).toEqual([]);
        expect(a.coverage!.observedMonths).toBe(0);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 10. Determinism and invariants over seeded random histories
// ═════════════════════════════════════════════════════════════════════════════

const CATS = ['Food', 'Transport', 'Shopping', 'Entertainment', 'Bills', 'Health', 'Housing', 'Subscriptions', 'Other'];
const MERCHANTS = ['Tesco', 'Aldi', 'Shell', 'Zara', 'Netflix', 'Landlord', 'Boots', 'Pret', 'Octopus'];

interface GenOptions { refunds: boolean; oneOffs: boolean; income: boolean; junk: boolean; future: boolean; spikes: boolean }

function genRows(rng: Rng, o: GenOptions): AuditTransaction[] {
    const rows: AuditTransaction[] = [];
    const monthsBack = rng.int(0, 14);
    // Some people stop logging: the last logged month is 2-6 months back.
    const lastMonth = rng.chance(0.3) ? -rng.int(2, 6) : -1;
    // Some histories have one big Housing or Bills payment and nothing else in that category.
    const lone = o.spikes && rng.chance(0.2) ? rng.pick(['Housing', 'Bills']) : null;
    const cats = lone ? CATS.filter(c => c !== lone) : CATS;
    for (let off = -monthsBack; off <= lastMonth; off++) {
        if (rng.chance(0.25)) continue;
        const n = rng.int(1, 12);
        for (let i = 0; i < n; i++) {
            const day = rng.int(1, 28);
            const when = `${ym(off)}-${pad(day)}T${pad(rng.int(0, 23))}:${pad(rng.int(0, 59))}:00.000Z`;
            const category = rng.pick(cats);
            let amount = rng.money(1, 200);
            if (o.spikes && rng.chance(0.06)) amount = rng.money(600, 1500);
            rows.push(spend(when, category, amount, rng.pick(MERCHANTS), o.oneOffs && rng.chance(0.1) ? { is_one_off: true } : {}));
        }
        if (o.income && rng.chance(0.7) && off <= lastMonth) rows.push(credit(`${ym(off)}-${pad(rng.int(25, 28))}`, rng.money(900, 4000)));
        if (o.refunds && rng.chance(0.25)) {
            rows.push({ id: `x${++seq}`, amount: rng.money(5, 80), category: rng.pick(CATS), merchant: `Refund ${rng.pick(MERCHANTS)}`, created_at: iso(`${ym(off)}-${pad(rng.int(1, 28))}`), type: 'income' });
        }
        if (o.junk) {
            if (rng.chance(0.3)) rows.push({ id: `x${++seq}`, amount: -rng.money(10, 300), category: 'Food', merchant: 'Pot', created_at: iso(`${ym(off)}-10`), type: 'transfer' });
            if (rng.chance(0.3)) rows.push(spend(`${ym(off)}-11`, 'Goal', rng.money(10, 300), 'Goal pot'));
            if (rng.chance(0.3)) rows.push(spend(`${ym(off)}-12`, 'Food', rng.money(10, 300), 'Excluded', { exclude_from_budget: true }));
            if (rng.chance(0.2)) rows.push(spend(`${ym(off)}-13`, 'Food', 0, 'Zero'));
        }
    }
    if (lone && lastMonth >= -monthsBack) rows.push(spend(`${ym(rng.int(-monthsBack, lastMonth))}-0${rng.int(1, 9)}`, lone, rng.money(700, 1600), 'Landlord'));
    // The open month: a few rows (never 12 or more, so it is never projected).
    for (let i = 0; i < rng.int(0, 6); i++) rows.push(spend(`${ym(0)}-${pad(rng.int(1, 29))}T${pad(rng.int(0, 11))}:00:00.000Z`, rng.pick(CATS), rng.money(1, 100), rng.pick(MERCHANTS)));
    if (o.future) {
        for (let i = 0; i < rng.int(1, 6); i++) {
            rows.push(spend(`${ym(rng.int(1, 4))}-${pad(rng.int(1, 28))}`, rng.pick(CATS), rng.money(1, 3000), rng.pick(MERCHANTS)));
            rows.push(credit(`${ym(rng.int(1, 4))}-${pad(rng.int(1, 28))}`, rng.money(500, 5000)));
        }
        rows.push(spend('2026-10-30T12:00:00.001Z', 'Food', 25, 'Tesco'));
    }
    return rows;
}
const ALL: GenOptions = { refunds: true, oneOffs: true, income: true, junk: true, future: true, spikes: true };

/**
 * The audit as order-independent data: category rows sorted by name (ties are
 * their own test) and the free-text insights dropped. The insights print money
 * rounded to pence, so float dust from a different summation order can move a
 * figure sitting exactly on a half-penny (seed 70 shows 37.25 vs 37.26); the
 * loader fixes the row order (created_at, id), so that cannot happen in the app.
 */
const orderFree = (a: SpendingAudit) => ({
    ...a, insights: undefined, byCategory: [...a.byCategory].sort((x, y) => x.category.localeCompare(y.category)),
});

describe('the random histories actually reach the interesting states', () => {
    it('stale, unknown months, every income basis, provisional charges, reserves and all three confidences each occur often', () => {
        const seen: Record<string, number> = {};
        const bump = (k: string) => { seen[k] = (seen[k] ?? 0) + 1; };
        for (let seed = 1; seed <= 400; seed++) {
            const a = audit(genRows(new Rng(seed), ALL));
            bump(`income:${a.incomeBasis!.source}`);
            bump(`confidence:${a.confidence}`);
            if (a.coverage!.stale) bump('stale');
            if (a.coverage!.unknownMonths > 0) bump('unknown months');
            if (a.coverage!.windowMonths === 0) bump('empty window');
            if ((a.provisionalCharges ?? []).some(c => c.treatment === 'monthly')) bump('provisional monthly');
            if ((a.provisionalCharges ?? []).some(c => c.treatment === 'spread')) bump('provisional spread');
            if (a.oneOffMonthlyReserve > 0) bump('reserve');
        }
        for (const key of ['income:none', 'income:history', 'income:history_irregular', 'confidence:low', 'confidence:medium', 'confidence:high', 'stale', 'unknown months', 'empty window', 'provisional monthly', 'provisional spread', 'reserve']) {
            expect({ key, count: seen[key] ?? 0 }).toEqual({ key, count: expect.any(Number) });
            expect(seen[key] ?? 0).toBeGreaterThanOrEqual(15);
        }
    });
});

describe('determinism', () => {
    it('shuffled input order gives the same audit (300 seeded histories)', () => {
        forSeeds(300, (rng) => {
            const rows = genRows(rng, ALL);
            const a = orderFree(audit(rows));
            for (let k = 0; k < 2; k++) {
                const b = orderFree(audit(rng.shuffle(rows)));
                const d = diff(a, b);
                check(d.length === 0, `shuffle ${k}: ${d.slice(0, 4).join('; ')}`);
            }
        });
    });

    // FINDING 8: two categories with the same monthly figure come back in the order
    // their rows arrived (Set insertion order + a stable sort on the figure alone),
    // so the same history can say "biggest spend is Food" or "... is Transport" and
    // list its categories differently. Cosmetic (the loader's row order is fixed),
    // but the audit is meant to be deterministic: break ties by category name.
    it('the order of category rows is stable when two categories tie', () => {
        // Two categories with identical monthly figures, listed both ways.
        const rows = [
            ...logMonths([ym(-2), ym(-1)], 4, 25, 'Food'), ...logMonths([ym(-2), ym(-1)], 4, 25, 'Transport'),
        ];
        const a = audit(rows);
        const b = audit([...rows].reverse());
        expect(a.byCategory.map(c => c.category)).toEqual(b.byCategory.map(c => c.category));
    });

    it('same-instant refunds and purchases do not make the outcome order dependent', () => {
        forSeeds(150, (rng) => {
            const day = `${ym(-1)}-10T09:00:00.000Z`;
            const rows: AuditTransaction[] = [
                ...logMonths([ym(-2), ym(-1)], 4, 20),
                spend(day, 'Shopping', 50, 'Zara'), spend(day, 'Shopping', 50, 'Zara'), spend(day, 'Shopping', 30, 'Zara'),
                { id: 'r1', amount: 50, category: 'Shopping', merchant: 'Zara', description: 'Refund', created_at: day, type: 'income' },
                { id: 'r2', amount: 30, category: 'Shopping', merchant: 'Zara', description: 'Refund', created_at: day, type: 'income' },
            ];
            const d = diff(audit(rows), audit(rng.shuffle(rows)));
            check(d.length === 0, d.slice(0, 4).join('; '));
        });
    });
});

describe('invariants (300 seeded histories)', () => {
    it('never produces NaN or Infinity, never a negative average, and coverage always adds up', () => {
        forSeeds(300, (rng) => {
            const rows = genRows(rng, ALL);
            const a = audit(rows);
            const bad = allFinite(a);
            check(!bad, `non-finite ${bad}`);
            for (const c of a.byCategory) check(c.monthlyAvg > 0, `${c.category} avg ${c.monthlyAvg}`);
            const cov = a.coverage!;
            check(cov.observedMonths >= 0 && cov.observedMonths <= cov.windowMonths, `observed ${cov.observedMonths} window ${cov.windowMonths}`);
            check(cov.unknownMonths === cov.windowMonths - cov.observedMonths, 'unknown != window - observed');
            const ib = a.incomeBasis!;
            check(ib.monthsWithIncome <= ib.observedMonths || ib.source === 'profile', `income months ${ib.monthsWithIncome} > observed ${ib.observedMonths}`);
        });
    });

    it('the stale flag, last record and confidence agree with each other', () => {
        forSeeds(300, (rng) => {
            const rows = genRows(rng, ALL);
            const a = audit(rows);
            const cov = a.coverage!;
            const elapsed = cov.lastRecordAt ? Date.parse(NOW_ISO) - Date.parse(cov.lastRecordAt) : Infinity;
            check(cov.stale === (elapsed > 45 * DAY_MS), `stale ${cov.stale} but elapsed ${elapsed / DAY_MS}d`);
            check(!cov.lastRecordAt || Date.parse(cov.lastRecordAt) <= Date.parse(NOW_ISO), 'last record after now');
            if (cov.stale) check(a.confidence === 'low', `stale but ${a.confidence}`);
            if (a.confidence === 'high') {
                check(cov.windowMonths === 0 || cov.observedMonths >= 0.75 * cov.windowMonths, `high with ${cov.observedMonths}/${cov.windowMonths}`);
                check(a.monthsCovered >= 3 && a.transactionCount >= 24, 'high without 3 months / 24 purchases');
            }
            check(a.hasSufficientData === (a.confidence !== 'low'), 'hasSufficientData disagrees with confidence');
        });
    });

    it('future-dated, pre-window and excluded rows change nothing at all', () => {
        forSeeds(200, (rng) => {
            const clean = genRows(rng, { ...ALL, future: false });
            const a = audit(clean);
            const noise: AuditTransaction[] = [
                spend('2026-10-30T12:00:00.001Z', 'Food', 500, 'Future'), spend('2026-11-10', 'Housing', 1200, 'Future'),
                credit('2026-11-28', 4000), credit('2027-01-28', 4000),
                spend('2025-09-30T23:59:59.999Z', 'Food', 500, 'Past'), credit('2025-08-28', 4000),
                spend(`${ym(-1)}-14`, 'Food', 800, 'Hidden', { exclude_from_budget: true }),
                credit(`${ym(-1)}-14`, 4000, 'Hidden', { exclude_from_budget: true }),
            ];
            const b = audit(rng.shuffle([...clean, ...noise]));
            const d = diff(a, b);
            check(d.length === 0, d.slice(0, 5).join('; '));
        });
    });

    it('doubling every amount doubles every money figure and changes no count, coverage or confidence (no refunds)', () => {
        forSeeds(200, (rng) => {
            const rows = genRows(rng, { ...ALL, refunds: false });
            const doubled = rows.map(r => ({ ...r, amount: Number(r.amount) * 2 }));
            const a = audit(rows);
            const b = audit(doubled);
            check(a.confidence === b.confidence && a.hasSufficientData === b.hasSufficientData, `confidence ${a.confidence} -> ${b.confidence}`);
            check(JSON.stringify(a.coverage) === JSON.stringify(b.coverage), 'coverage changed');
            check(JSON.stringify(a.incomeBasis) === JSON.stringify(b.incomeBasis), 'income basis changed');
            check(a.byCategory.length === b.byCategory.length, 'category count changed');
            for (const c of a.byCategory) {
                check(Math.abs((b.byCategory.find(x => x.category === c.category)?.monthlyAvg ?? NaN) - 2 * c.monthlyAvg) < 1e-6, `${c.category} did not double`);
            }
            check(Math.abs(b.income - 2 * a.income) < 1e-6, 'income did not double');
            check((a.provisionalCharges ?? []).length === (b.provisionalCharges ?? []).length, 'provisional charges changed');
        });
    });
});

// ─── Independent oracle for coverage and income ──────────────────────────────
// Written from the spec in the handoff (UTC calendar months), not from the code.

const monthIdx = (isoString: string) => Number(isoString.slice(0, 4)) * 12 + Number(isoString.slice(5, 7)) - 1;
const daysIn = (idx: number) => new Date(Date.UTC(Math.floor(idx / 12), (idx % 12) + 1, 0)).getUTCDate();
const NOT_MONEY = new Set(['Goal', 'Manual Stash', 'Adjustment']);

function oracle(rows: AuditTransaction[]) {
    const startMs = Date.parse(START_ISO);
    const endMs = Date.parse(NOW_ISO);
    const rowsIn = rows.filter(r => {
        const t = Date.parse(r.created_at);
        return Number.isFinite(Number(r.amount)) && !r.exclude_from_budget && t >= startMs && t <= endMs;
    });
    const isSpend = (r: AuditTransaction) => r.type !== 'transfer' && r.type !== 'income' && Number(r.amount) < 0 && !NOT_MONEY.has(r.category ?? '');
    const isCredit = (r: AuditTransaction) => r.type !== 'transfer' && r.type !== 'expense' && Number(r.amount) > 0 && !NOT_MONEY.has(r.category ?? '');
    const spends = rowsIn.filter(isSpend);
    const credits = rowsIn.filter(isCredit);
    const endIdx = monthIdx(NOW_ISO);
    const startIdx = monthIdx(START_ISO);

    const regular = spends.filter(r => !r.is_one_off);
    const firstRegular = regular.length ? Math.min(...regular.map(r => Date.parse(r.created_at))) : null;
    const trackedStartMs = firstRegular !== null && firstRegular > startMs ? firstRegular : startMs;
    const tracked = new Date(trackedStartMs).toISOString();
    const baseline: number[] = [];
    let idx = monthIdx(tracked);
    if (Number(tracked.slice(8, 10)) > 1) {
        const observedDays = daysIn(idx) - Number(tracked.slice(8, 10)) + 1;
        if (idx < endIdx && observedDays >= 10) baseline.push(idx);
        idx += 1;
    }
    for (; idx < endIdx; idx++) baseline.push(idx);
    const spendMonths = new Set(spends.map(r => monthIdx(r.created_at)));
    const observed = baseline.filter(i => spendMonths.has(i));
    const lastMs = spends.length ? Math.max(...spends.map(r => Date.parse(r.created_at))) : null;

    // Income: complete months from the configured start; pay in months with a record.
    const isRefund = (r: AuditTransaction) => /refund/i.test(`${r.merchant ?? ''} ${r.description ?? ''}`);
    const recordMonths = new Set([...spends, ...credits].map(r => monthIdx(r.created_at)));
    const completeIdx: number[] = [];
    for (let i = startIdx; i < endIdx; i++) completeIdx.push(i);
    const paid = new Map<number, number>();
    for (const r of credits.filter(c => !isRefund(c))) {
        const i = monthIdx(r.created_at);
        if (i >= startIdx && i < endIdx) paid.set(i, (paid.get(i) ?? 0) + Number(r.amount));
    }
    const paidMonths = [...paid.values()].filter(n => n > 0);
    const firstRecord = recordMonths.size ? Math.min(...recordMonths) : null;
    const window = completeIdx.filter(i => firstRecord === null || i >= firstRecord);
    const observedIncome = window.filter(i => recordMonths.has(i));
    return {
        windowMonths: baseline.length,
        observedMonths: observed.length,
        lastRecordMs: lastMs,
        stale: lastMs === null || endMs - lastMs > 45 * DAY_MS,
        paidMonths,
        observedIncomeMonths: observedIncome.length,
        unknownIncomeMonths: window.length - observedIncome.length,
        spendMonthIdx: spendMonths,
        baseline,
    };
}

describe('coverage and income against an independent oracle (400 seeded histories)', () => {
    it('window, observed, unknown, last record and stale match', () => {
        forSeeds(400, (rng) => {
            const rows = genRows(rng, ALL);
            const o = oracle(rows);
            const a = audit(rows);
            const cov = a.coverage!;
            check(cov.windowMonths === o.windowMonths, `window ${cov.windowMonths} vs oracle ${o.windowMonths}`);
            check(cov.observedMonths === o.observedMonths, `observed ${cov.observedMonths} vs oracle ${o.observedMonths}`);
            check(cov.unknownMonths === o.windowMonths - o.observedMonths, 'unknown');
            check((cov.lastRecordAt ? Date.parse(cov.lastRecordAt) : null) === o.lastRecordMs, `last ${cov.lastRecordAt}`);
            check(cov.stale === o.stale, `stale ${cov.stale} vs ${o.stale}`);
        });
    });

    it('income source, month counts and amount match: median when regular, mean over observed when irregular', () => {
        forSeeds(400, (rng) => {
            const rows = genRows(rng, ALL);
            const o = oracle(rows);
            const a = audit(rows);
            const ib = a.incomeBasis!;
            if (o.paidMonths.length < 2) {
                check(ib.source === 'none' && a.income === 0, `expected none, got ${ib.source} ${a.income}`);
                return;
            }
            // Regular = paid in at least 75% of observed months AND steady: the typical (median)
            // month at least 80% of the average month (shifts plus three big loan instalments is
            // irregular; its median ignores the instalments). Persona P2, stress review 2026-10-30.
            const sorted = [...o.paidMonths].sort((x, y) => x - y);
            const mid = Math.floor(sorted.length / 2);
            const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
            const average = o.paidMonths.reduce((s, n) => s + n, 0) / Math.max(1, o.observedIncomeMonths);
            const regular = o.paidMonths.length >= o.observedIncomeMonths * 0.75 && median >= average * 0.8;
            check(ib.source === (regular ? 'history' : 'history_irregular'), `source ${ib.source}, oracle regular=${regular} (${o.paidMonths.length}/${o.observedIncomeMonths})`);
            check(ib.monthsWithIncome === o.paidMonths.length, `monthsWithIncome ${ib.monthsWithIncome} vs ${o.paidMonths.length}`);
            check(ib.observedMonths === o.observedIncomeMonths, `observedMonths ${ib.observedMonths} vs ${o.observedIncomeMonths}`);
            check(ib.unknownMonths === o.unknownIncomeMonths, `unknownMonths ${ib.unknownMonths} vs ${o.unknownIncomeMonths}`);
            const expected = regular ? median : average;
            check(Math.abs(a.income - expected) < 1e-6, `income ${a.income} vs ${expected}`);
        });
    });

    it('a simple Food-only history: the baseline equals the mean or median of the logged months, first month scaled', () => {
        forSeeds(300, (rng) => {
            const monthsBack = rng.int(1, 12);
            const rows: AuditTransaction[] = [];
            const perMonth = new Map<number, number>();
            const firstDay = rng.int(1, 28);
            const startOff = -monthsBack;
            for (let off = startOff; off <= -1; off++) {
                if (off !== startOff && rng.chance(0.3)) continue; // gap months
                const n = rng.int(4, 9);
                let sum = 0;
                for (let i = 0; i < n; i++) {
                    const day = off === startOff ? Math.min(28, firstDay + i) : rng.int(1, 28);
                    const amount = rng.money(10, 60);
                    rows.push(spend(`${ym(off)}-${pad(day)}`, 'Food', amount, `Shop ${rows.length}`)); // distinct payees: never once-a-month
                    sum += amount;
                }
                perMonth.set(off, sum);
            }
            const a = audit(rows);
            const o = oracle(rows);
            const firstOff = startOff;
            const samples: number[] = [];
            for (const [off, sum] of [...perMonth.entries()].sort((x, y) => x[0] - y[0])) {
                const idx = monthIdx(ym(off));
                if (!o.baseline.includes(idx)) continue;
                const firstRowDay = off === firstOff ? Math.min(...rows.filter(r => r.created_at.startsWith(ym(off))).map(r => Number(r.created_at.slice(8, 10)))) : 1;
                const observedDays = daysIn(idx) - firstRowDay + 1;
                const scale = off === firstOff && firstRowDay > 1 ? Math.min(2.5, Math.max(1, daysIn(idx) / observedDays)) : 1;
                samples.push(sum * scale);
            }
            if (samples.length === 0) { check(avg(a, 'Food') === 0, `no samples but avg ${avg(a, 'Food')}`); return; }
            const sorted = [...samples].sort((x, y) => x - y);
            const mid = Math.floor(sorted.length / 2);
            const expected = samples.length < 3 ? samples.reduce((s, n) => s + n, 0) / samples.length
                : sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
            check(Math.abs(avg(a, 'Food') - expected) < 1e-6, `Food ${avg(a, 'Food')} vs oracle ${expected} (samples ${samples.map(s => s.toFixed(1)).join(',')})`);
        });
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 11. How the planner turns the evidence into status, checks and text
// ═════════════════════════════════════════════════════════════════════════════

const NOW = new Date(NOW_ISO);
const CATEGORY_NAMES = CATEGORIES.map(c => c.name);

function makeInputs(over: { transactions?: AuditTransaction[]; cash?: number | null; payday?: string | null; subscriptions?: BudgetBuildInputs['subscriptions'] } = {}): BudgetBuildInputs {
    return {
        now: NOW,
        homeCurrency: 'GBP',
        transactions: over.transactions ?? [],
        historyStart: START_ISO,
        subscriptions: over.subscriptions ?? [],
        sources: { recurring: [], obligations: [], pots: [], planned: [] },
        rates: new Map(),
        ratesCheckedAt: null,
        cash: over.cash ?? null,
        payday: over.payday ?? null,
    };
}
function plan(
    transactions: AuditTransaction[],
    opts: { currentBudgets?: Record<string, number>; monthlyIncome?: number; monthlyGoalsNeed?: number; subscriptions?: BudgetBuildInputs['subscriptions'] } = {},
) {
    return planBudgetFromSpending({
        inputs: makeInputs({ transactions, subscriptions: opts.subscriptions }),
        currentBudgets: opts.currentBudgets ?? {},
        monthlyIncome: opts.monthlyIncome ?? 0,
        monthlyGoalsNeed: opts.monthlyGoalsNeed ?? 0,
        currencySymbol: '£',
        categories: CATEGORY_NAMES,
    });
}
const texts = (parts: { text: string }[]) => parts.map(p => p.text);
const SAVED = { Food: 300, Transport: 60, Entertainment: 50 };

describe('planner: status, checks and evidence', () => {
    it('no spending at all, no bills, no saved plan: no_history, no limits', () => {
        const p = plan([]);
        expect(p.status).toBe('no_history');
        expect(p.limits).toBeNull();
        expect(p.provisional).toBe(true);
    });

    it('only old history (nothing for months), no bills, no plan: need_more_history, with the stale check available', () => {
        const p = plan(logMonths(['2026-01', '2026-02', '2026-03']), { monthlyIncome: 2500 });
        expect(p.status).toBe('need_more_history');
        expect(p.limits).toBeNull();
        expect(texts(p.checks)).toContain(BUDGET_PLAN_NOTES.stale);
        expect(fillBuildNote(p.checks)).toContain('Nothing logged since 2026-03-');
    });

    it('the history threshold for planning without a saved plan or bills: 11 purchases over 2 months is need_more_history, 12 is a plan', () => {
        const rows = [...logMonth(ym(-2), 6, 15), ...logMonth(ym(-1), 5, 15)];
        const few = plan(rows, { monthlyIncome: 2500 });
        expect(few.status).toBe('need_more_history');
        expect(fillBuildNote(few.adviceParts)).toContain('You have 11 tracked purchases');
        const enough = plan([...rows, spend(`${ym(-1)}-28`, 'Food', 15, 'Grocer')], { monthlyIncome: 2500 });
        expect(enough.status).toBe('ready');
        expect(plan([spend(`${ym(-1)}-10`, 'Food', 15)], { monthlyIncome: 2500 }).adviceParts[0].text).toBe(BUILD_FROM_SPENDING_NOTES.needMoreHistoryOne);
    });

    it('only future-dated, pre-window or income rows are no history at all', () => {
        expect(plan([spend('2026-11-10', 'Food', 15), spend('2027-01-10', 'Food', 15), spend('2025-05-10', 'Food', 15)]).status).toBe('no_history');
        expect(plan([credit(`${ym(-1)}-28`, 3000), credit(`${ym(-2)}-28`, 3000)]).status).toBe('no_history');
    });

    it('three logged months then six silent ones, with a saved plan: limits kept, never cut to £0, stale and provisional', () => {
        const p = plan(logMonths(['2026-01', '2026-02', '2026-03']), { currentBudgets: SAVED, monthlyIncome: 2500 });
        expect(p.status).toBe('ready');
        expect(p.provisional).toBe(true);
        expect(p.limits!.Food).toBeGreaterThanOrEqual(300);
        expect(texts(p.checks)).toContain(BUDGET_PLAN_NOTES.stale);
        expect(p.audit.confidence).toBe('low');
        const evidence = fillBuildNote(p.evidence);
        expect(evidence).toContain('Spending: 3 of 9 months have records.');
    });

    it('a gap month is reported as "2 of 3 months" and left out of the baseline', () => {
        const rows = [...logMonth(ym(-3), 4, 50), ...logMonth(ym(-1), 4, 100)];
        const p = plan(rows, { currentBudgets: { Food: 100 }, monthlyIncome: 2500 });
        expect(fillBuildNote(p.evidence)).toContain('Spending: 2 of 3 months have records.');
        expect(p.audit.byCategory.find(c => c.category === 'Food')!.monthlyAvg).toBe(300);
    });

    it('recent, covered history with a typical income needs no stale or income check', () => {
        const rows = logMonths([ym(-3), ym(-2), ym(-1)]);
        const p = plan(rows, { currentBudgets: SAVED, monthlyIncome: 2500 });
        expect(p.status).toBe('ready');
        expect(texts(p.checks)).not.toContain(BUDGET_PLAN_NOTES.stale);
        expect(texts(p.checks)).not.toContain(BUDGET_PLAN_NOTES.incomeEstimated);
        expect(texts(p.checks)).not.toContain(BUDGET_PLAN_NOTES.incomeIrregular);
        expect(fillBuildNote(p.evidence)).toContain('Income: 2,500 a month, from your profile.'.replace('2,500', '£2,500'));
        expect(p.provisional).toBe(false);
    });

    it('irregular history income is labelled irregular with the averaged figure, and marks the plan provisional', () => {
        const rows = [...logMonths([-6, -5, -4, -3, -2, -1].map(ym)), credit(`${ym(-5)}-28`, 3000), credit(`${ym(-3)}-28`, 6000), credit(`${ym(-1)}-28`, 3000)];
        const p = plan(rows, { currentBudgets: SAVED });
        expect(p.audit.incomeBasis!.source).toBe('history_irregular');
        expect(texts(p.checks)).toContain(BUDGET_PLAN_NOTES.incomeIrregular);
        expect(texts(p.checks)).not.toContain(BUDGET_PLAN_NOTES.incomeEstimated);
        expect(fillBuildNote(p.checks)).toContain('about £2,000 a month on average');
        expect(p.provisional).toBe(true);
        expect(fillBuildNote(p.evidence)).toContain('Income: about £2,000 a month, estimated from your history.');
    });

    it('steady history income is "estimated", not "irregular"', () => {
        const rows = [...logMonths([-6, -5, -4, -3, -2, -1].map(ym)), ...[-6, -5, -4, -3, -2, -1].map(m => credit(`${ym(m)}-28`, 2800))];
        const p = plan(rows, { currentBudgets: SAVED });
        expect(texts(p.checks)).toContain(BUDGET_PLAN_NOTES.incomeEstimated);
        expect(texts(p.checks)).not.toContain(BUDGET_PLAN_NOTES.incomeIrregular);
    });

    it('future-dated pay is not income: the plan says income is not set', () => {
        const rows = [...logMonths([ym(-3), ym(-2), ym(-1)]), credit('2026-11-28', 3000), credit('2026-12-28', 3000)];
        const p = plan(rows, { currentBudgets: SAVED });
        expect(p.audit.income).toBe(0);
        expect(texts(p.evidence)).toContain(BUDGET_PLAN_NOTES.evidenceIncomeNone);
    });

    it('refunds are not income: the plan says income is not set', () => {
        const rows = [-3, -2, -1].flatMap(m => [
            spend(`${ym(m)}-05`, 'Shopping', 60, 'Zara'), ...logMonth(ym(m), 3, 20),
            { id: `rf${m}`, amount: 60, category: 'Shopping', merchant: 'Zara', description: 'Refund', created_at: iso(`${ym(m)}-20`), type: 'income' } as AuditTransaction,
        ]);
        const p = plan(rows, { currentBudgets: SAVED });
        expect(texts(p.evidence)).toContain(BUDGET_PLAN_NOTES.evidenceIncomeNone);
        expect(texts(p.checks)).not.toContain(BUDGET_PLAN_NOTES.incomeEstimated);
    });

    it('a lone first Housing payment is listed to confirm and counted as monthly; the reason says so', () => {
        const rows = [...logMonth(ym(-2), 6, 10, 'Shopping', 'Zara'), ...logMonth(ym(-1), 6, 10, 'Shopping', 'Zara'), spend(`${ym(-1)}-01`, 'Housing', 1000, 'Landlord')];
        const p = plan(rows, { monthlyIncome: 3000 });
        expect(p.status).toBe('ready');
        expect(texts(p.checks)).toContain(BUDGET_PLAN_NOTES.regularBill);
        expect(fillBuildNote(p.checks)).toContain('Is the £1,000 Housing payment to Landlord a regular bill?');
        expect(p.limits!.Housing).toBe(1000);
        expect(p.reasons.Housing).toMatchObject({ text: BUDGET_PLAN_NOTES.reasonProvisional });
    });

    it('a lone big Bills payment is spread and listed to confirm', () => {
        const rows = [...logMonth(ym(-2), 6, 10, 'Shopping', 'Zara'), ...logMonth(ym(-1), 6, 10, 'Shopping', 'Zara'), spend(`${ym(-1)}-05`, 'Bills', 1200, 'Annual licence')];
        const p = plan(rows, { monthlyIncome: 3000 });
        expect(texts(p.checks)).toContain(BUDGET_PLAN_NOTES.spreadBill);
        expect(fillBuildNote(p.checks)).toContain('The £1,200 Bills payment to Annual licence is spread over a year.');
        expect(p.limits!.Bills).toBeCloseTo(100, 0);
    });

    it('statements imported from before sign-up are planned from, with the real coverage', () => {
        const imported = logMonths(['2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08'], 10, 20).map(t => ({ ...t, bank_account_id: 'acc1' }));
        const p = plan([...imported, ...logMonth('2026-09', 10, 20)], { monthlyIncome: 2500 });
        expect(p.status).toBe('ready');
        expect(p.audit.confidence).toBe('high');
        expect(fillBuildNote(p.evidence)).toContain('Spending: 7 of 7 months have records.');
        expect(p.limits!.Food).toBe(200);
    });

    const MUSIC = [{ id: 's1', name: 'Music', merchant: 'Music', amount: 10, cycle: 'monthly', next_billing_date: '2026-11-05', is_active: true, is_sample: false, currency_code: null, category: 'Subscriptions' }] as never;

    // FINDING 9: with too little history and no saved plan the planner switches to
    // "this plan covers your bills" and drops every everyday category, but it keeps
    // the builder's "Your spending already fits with £375 saved" and "That leaves
    // £2,115 a month spare: keep it as a buffer or move it to a goal". With Food,
    // Transport and the rest at £0 that money is not spare, and "fits" has no
    // evidence behind it. The unresolved-bill path already strips both sentences;
    // the bills-only path should too.
    it('a bills-only plan (too little history, no saved plan, one bill) does not say spending fits or money is spare', () => {
        const p = plan(logMonth(ym(-1), 5, 10), { monthlyIncome: 2500, subscriptions: MUSIC });
        expect(p.status).toBe('ready');
        expect(p.limits!.Subscriptions).toBe(10);
        expect(p.limits!.Food).toBe(0);
        expect(texts(p.adviceParts)[0]).toBe(BUDGET_PLAN_NOTES.billsOnly);
        expect(texts(p.adviceParts)).not.toContain(BUILD_FROM_SPENDING_NOTES.fits);
        expect(texts(p.adviceParts)).not.toContain(BUILD_FROM_SPENDING_NOTES.spare);
    });

    // QUESTION: a long but stale history with no saved plan is also "bills only", and
    // opens with "Too little spending history", while the stale check says the opposite
    // cause (nothing logged since March). Both are shown. Pinned.
    it('QUESTION: a stale (not thin) history without a saved plan is planned as bills only and opens with "too little history"', () => {
        const p = plan(logMonths(['2026-01', '2026-02', '2026-03'], 12, 10), { monthlyIncome: 2500, subscriptions: MUSIC });
        expect(texts(p.adviceParts)[0]).toBe(BUDGET_PLAN_NOTES.billsOnly);
        expect(texts(p.checks)).toContain(BUDGET_PLAN_NOTES.stale);
    });

    // FINDING 10: a lone payment with no payee name falls back to its category for the
    // name, so the prompts read "payment to Housing" and "payment to Bills".
    it('the confirm-this-payment prompts never read "payment to <category>" when the payee is unknown', () => {
        const base = [...logMonth(ym(-2), 6, 10, 'Shopping', 'Zara'), ...logMonth(ym(-1), 6, 10, 'Shopping', 'Zara')];
        const housing = fillBuildNote(plan([...base, spend(`${ym(-1)}-01`, 'Housing', 1000, null)], { monthlyIncome: 3000 }).checks);
        const bills = fillBuildNote(plan([...base, spend(`${ym(-1)}-05`, 'Bills', 1200, null)], { monthlyIncome: 3000 }).checks);
        expect(housing).toContain('£1,000 Housing payment');
        expect(housing).not.toContain('payment to Housing');
        expect(bills).toContain('£1,200 Bills payment');
        expect(bills).not.toContain('payment to Bills');
    });

    it('never throws and never leaks a non-finite number across 300 seeded histories', () => {
        forSeeds(300, (rng) => {
            const rows = genRows(rng, ALL);
            const income = rng.chance(0.5) ? 0 : rng.money(800, 5000);
            const saved: Record<string, number> = rng.chance(0.5) ? { Food: rng.money(100, 400), Transport: rng.money(0, 120), Entertainment: rng.money(0, 100), Savings: rng.money(0, 300) } : {};
            const p = plan(rows, { currentBudgets: saved, monthlyIncome: income, monthlyGoalsNeed: rng.chance(0.3) ? rng.money(50, 600) : 0 });
            const bad = allFinite({ limits: p.limits, window: p.window, essentials: p.essentials, committedMonthly: p.committedMonthly });
            check(!bad, `non-finite ${bad}`);
            check((p.status === 'ready') === (p.limits !== null), `status ${p.status} but limits ${p.limits ? 'set' : 'null'}`);
            if (p.audit.coverage?.stale && p.audit.coverage.lastRecordAt) check(texts(p.checks).includes(BUDGET_PLAN_NOTES.stale), 'stale without a stale check');
            if (p.audit.incomeBasis?.source === 'history_irregular') check(texts(p.checks).includes(BUDGET_PLAN_NOTES.incomeIrregular), 'irregular without a check');
            if (p.audit.incomeBasis?.source === 'history') check(texts(p.checks).includes(BUDGET_PLAN_NOTES.incomeEstimated), 'estimated without a check');
            if (p.audit.incomeBasis?.source === 'profile') check(!texts(p.checks).includes(BUDGET_PLAN_NOTES.incomeEstimated) && !texts(p.checks).includes(BUDGET_PLAN_NOTES.incomeIrregular), 'profile income flagged as estimated');
            const cov = p.audit.coverage!;
            if (cov.windowMonths > 0) {
                const line = fillBuildNote(p.evidence);
                check(line.includes(`Spending: ${cov.observedMonths} of ${cov.windowMonths} months have records.`), 'coverage evidence line disagrees with the audit');
            }
            if (p.status === 'ready' && p.limits) {
                for (const [name, amount] of Object.entries(p.limits)) check(Math.abs(Math.round(amount * 100) - amount * 100) < 1e-6, `${name} ${amount} not in pence`);
                if (income > 0) {
                    const total = Object.values(p.limits).reduce((s, n) => s + n, 0);
                    check(total <= income + 0.011 || Object.keys(saved).length > 0, `limits ${total} exceed income ${income}`);
                }
            }
        });
    });

    it('same rows in a shuffled order plan identically (150 seeded histories)', () => {
        forSeeds(150, (rng) => {
            const rows = genRows(rng, ALL);
            const income = rng.chance(0.5) ? 0 : rng.money(800, 5000);
            const saved: Record<string, number> = rng.chance(0.5) ? { Food: rng.money(100, 400), Entertainment: rng.money(0, 100) } : {};
            const a = plan(rows, { currentBudgets: saved, monthlyIncome: income });
            const b = plan(rng.shuffle(rows), { currentBudgets: saved, monthlyIncome: income });
            check(a.status === b.status, `status ${a.status} vs ${b.status}`);
            const d = diff({ limits: a.limits, checks: a.checks, evidence: a.evidence, reasons: a.reasons, advice: a.adviceParts }, { limits: b.limits, checks: b.checks, evidence: b.evidence, reasons: b.reasons, advice: b.adviceParts }, '$', 1e-9);
            check(d.length === 0, d.slice(0, 4).join('; '));
        });
    });
});


