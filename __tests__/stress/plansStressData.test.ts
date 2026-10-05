// Stress E+/H-side: the data the plan state is built from.
//   * normalizeSpendPlanRow / loadActiveSpendPlans: PostgREST hands numerics back as
//     strings and a database can hand back anything; a row is either usable or dropped,
//     never half-read, and a missing table is told apart from every other failure.
//   * cleanPlanLabel: whatever it returns fits the table's CHECK (<= 60 code points),
//     is one clean line, and is idempotent.
//   * easiestCut against an independent integer-cents oracle.
//   * discretionarySpendByDay(today) == the engine's own todaySpending, tracked
//     subscription charges included (the spec: "can never disagree with todaySpending").

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { deriveSafeToSpend, type SafeToSpendSubscription, type SafeToSpendTxn } from '../../lib/safeToSpend';
import { isMissingTableError, loadActiveSpendPlans } from '../../lib/spendPlansLoader';
import {
    cleanPlanLabel, discretionarySpendByDay, easiestCut, normalizeSpendPlanRow, plannedDaysFromRows, SPEND_PLAN_LABEL_MAX, type SpendPlanRow,
} from '../../lib/spendPlans';
import { RANGE_END, RANGE_START, baseInputs, check, expense, keyFromNumber, localAt, localNumber, runProperty, type Rng } from './plansStressKit';

const stats: Record<string, number> = {};
const bump = (k: string): void => { stats[k] = (stats[k] ?? 0) + 1; };

const JUNK: unknown[] = [null, undefined, '', 'abc', NaN, Infinity, -1, [], {}, true, '1e999', '0x10', ' 12 '];

describe('rows from the database', () => {
    it('normalizeSpendPlanRow: usable or null, numerics coerced once, never a NaN in a kept row', () => {
        runProperty('rowNormalize', 150_000_000, 4000, ({ rng, repro }) => {
            const good = {
                id: 'r1', kind: rng.pick(['big_day', 'comeback']), day: rng.pick(['2026-10-10', '2026-10-10T00:00:00+00:00', '2026-02-30', 'x', null]),
                ends_on: rng.pick(['2026-10-20', null, '2026-13-01']), amount: rng.pick(['30.000', 30, '0.001', '100000000.000', ...JUNK]),
                daily_amount: rng.pick(['8.846', 8.846, null, ...JUNK]), normal_daily: rng.pick(['10.000', null, ...JUNK]),
                label: rng.pick(['Night out', '  ', null, 5, '🎉']), currency_code: rng.pick(['GBP', 'gbp', null, 5]), source: rng.pick(['manual', 'atlas', 'bogus', null]),
                status: rng.pick(['active', 'done', 'cancelled', 'bogus', null]),
            };
            repro(good);
            const row = normalizeSpendPlanRow(good);
            if (!row) { bump('row.dropped'); return; }
            check(typeof row.id === 'string' && (row.kind === 'big_day' || row.kind === 'comeback'), 'kept row has a bad kind/id', { row });
            check(/^\d{4}-\d{2}-\d{2}$/.test(row.day), 'kept row has an unreadable day', { row });
            check(Number.isFinite(row.amount), 'kept row has a non-finite amount', { row });
            for (const k of ['daily_amount', 'normal_daily'] as const) check(row[k] === null || Number.isFinite(row[k] as number), `${k} must be a finite number or null`, { row });
            check(['active', 'done', 'cancelled'].includes(row.status) && ['manual', 'atlas', 'toast', 'hero'].includes(row.source), 'status/source must be one of the allowed values', { row });
            check(row.label === null || (row.label.length > 0 && row.label === row.label.trim()), 'label must be null or a trimmed non-empty string', { row });
            check(row.ends_on === null || /^\d{4}-\d{2}-\d{2}$/.test(row.ends_on), 'ends_on must be a real date or null', { row });
            bump('row.kept');
        });
    });

    it('plannedDaysFromRows: active big days in the home currency only (case-insensitive; an unknown home keeps all)', () => {
        runProperty('rowsToPlans', 151_000_000, 3000, ({ rng, repro }) => {
            const rows: SpendPlanRow[] = Array.from({ length: rng.int(0, 8) }, (_, i) => ({
                id: `r${i}`, kind: rng.pick(['big_day', 'comeback']), day: keyFromNumber(RANGE_START + i), ends_on: null, amount: rng.money(1, 90), daily_amount: null, normal_daily: null,
                label: null, currency_code: rng.pick(['GBP', 'gbp', 'EUR', '']), source: 'manual', status: rng.pick(['active', 'active', 'done', 'cancelled']),
            }));
            const home = rng.pick(['GBP', 'gbp', 'EUR', null, undefined, '']);
            repro({ rows, home });
            const plans = plannedDaysFromRows(rows, home);
            const want = rows.filter(r => r.kind === 'big_day' && r.status === 'active'
                && (!home || !r.currency_code || r.currency_code.toUpperCase() === String(home).toUpperCase()));
            check(plans.map(p => p.id).join() === want.map(r => r.id).join(), 'wrong rows became plans', { got: plans.map(p => p.id), want: want.map(r => r.id) });
            bump('toPlans.checked');
        });
    });

    it('loadActiveSpendPlans: a missing table = no plans; any other failure throws; junk rows are dropped', async () => {
        const make = (res: unknown) => ({ from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ gte: () => ({ order: () => Promise.resolve(res) }) }) }) }) }) });
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        const now = localAt(RANGE_START, 12);
        const missing: unknown[] = [
            { code: '42P01', message: 'relation "spend_plans" does not exist' }, { code: 'PGRST205', message: 'Could not find the table' },
            { message: 'relation "public.spend_plans" does not exist' }, { message: 'Could not find the table public.spend_plans in the schema cache' }, { message: 'schema cache' },
        ];
        for (const error of missing) {
            check(isMissingTableError(error as never) && (await loadActiveSpendPlans(make({ data: null, error }), 'u', now)).length === 0, 'a missing table must read as no plans', { error });
        }
        const real: unknown[] = [
            { code: '42501', message: 'permission denied for table spend_plans' }, { code: '57014', message: 'canceling statement due to statement timeout' },
            { code: '42703', message: 'column "x" of relation "spend_plans" does not exist' }, { code: 'PGRST204', message: 'schema cache' }, { code: 'PGRST301', message: 'JWT expired' }, { message: 'Failed to fetch' },
        ];
        for (const error of real) {
            check(!isMissingTableError(error as never), 'a real failure was classified as a missing table', { error });
            let threw = false;
            try { await loadActiveSpendPlans(make({ data: null, error }), 'u', now); } catch { threw = true; }
            check(threw, 'a real failure must throw (fail closed)', { error });
        }
        const rows = await loadActiveSpendPlans(make({ data: [null, 5, {}, { id: 'a', kind: 'big_day', day: '2026-10-10', amount: '12.500', currency_code: 'GBP' }, { id: 'b', kind: 'weird', day: '2026-10-10', amount: 1 }], error: null }), 'u', now);
        check(rows.length === 1 && rows[0].id === 'a' && rows[0].amount === 12.5, 'junk rows must be dropped, the good one kept', { rows });
        warn.mockRestore();
    });
});

describe('cleanPlanLabel', () => {
    it('always fits the table CHECK (<= 60 code points), one clean line, idempotent', () => {
        const pieces = ['a', 'b ', ' ', '\n', '\t', ' ', '‏', '‎', '​', '🎉', '👩‍👩‍👧‍👦', 'é', 'é', 'ملاحظة', '{label}', '$&', 'x'.repeat(30)];
        runProperty('cleanLabel', 152_000_000, 4000, ({ rng, repro }) => {
            const input = Array.from({ length: rng.int(0, 40) }, () => rng.pick(pieces)).join('');
            repro({ input });
            const out = cleanPlanLabel(input);
            if (out === null) { check(input.replace(/\s+/g, ' ').trim() === '' || Array.from(input.replace(/\s+/g, ' ').trim()).slice(0, SPEND_PLAN_LABEL_MAX).join('').trim() === '', 'a non-blank label became null', { input }); return; }
            check(Array.from(out).length <= SPEND_PLAN_LABEL_MAX, 'label longer than the table\'s 60-character CHECK', { len: Array.from(out).length });
            check(out === out.trim() && !/\s{2}/.test(out) && !/[\n\t\r]/.test(out), 'label is not one clean line', { out });
            check(cleanPlanLabel(out) === out, 'cleanPlanLabel is not idempotent', { out, again: cleanPlanLabel(out) });
            bump('label.checked');
        });
    });
});

// ── easiestCut vs an independent integer-cents oracle ─────────────────────────

const CUT_CATEGORIES = ['Food', 'Shopping', 'Entertainment', 'Transport', 'Bills', 'Health', 'Other'] as const;

function genCutTxns(rng: Rng, todayNum: number): { txns: SafeToSpendTxn[]; kept: Map<string, number[]> } {
    const txns: SafeToSpendTxn[] = [];
    const kept = new Map<string, number[]>();
    for (let i = 0, count = rng.int(0, 30); i < count; i++) {
        const dayNum = todayNum - rng.int(-1, 34);                                      // some in the future and older than 30 days
        const cents = rng.int(1, 6000);
        const category = rng.pick(CUT_CATEGORIES);
        const flavour = rng.int(0, 11);
        const at = localAt(dayNum, rng.int(0, 23), rng.int(0, 59));
        let counts = true;
        const extra: Partial<SafeToSpendTxn & { exclude_from_budget: boolean }> = { category, merchant: 'Cafe', description: 'x' };
        let amount = -cents / 100;
        if (flavour === 0) { amount = cents / 100; counts = false; }                      // income
        else if (flavour === 1) { extra.category = 'Adjustment'; counts = false; }
        else if (flavour === 2) { extra.category = 'Goal'; counts = false; }
        else if (flavour === 3) { extra.exclude_from_budget = true; counts = false; }
        else if (flavour === 4) { extra.description = 'Auto-billed subscription'; counts = false; }
        else if (flavour === 5) { extra.bank_account_id = 'b'; extra.currency_code = 'EUR'; counts = false; }
        else if (flavour === 6 && category === 'Food') { extra.merchant = 'Tesco'; counts = false; }   // a supermarket shop is not a takeaway
        txns.push({ ...expense(at, 1, extra), amount } as SafeToSpendTxn);
        const inWindow = dayNum >= todayNum - 30 && dayNum <= todayNum;
        if (counts && inWindow && (category === 'Food' || category === 'Shopping' || category === 'Entertainment')) {
            const list = kept.get(category) ?? []; list.push(cents); kept.set(category, list);
        }
    }
    return { txns, kept };
}

describe('easiestCut', () => {
    it('picks the biggest discretionary category with >= 2 purchases; count = ceil(over / median) <= 3 (exact integer maths)', () => {
        runProperty('easiestCut', 153_000_000, 4000, ({ rng, repro }) => {
            const todayNum = rng.int(RANGE_START, RANGE_END);
            const now = localAt(todayNum, rng.pick([0, 12, 23]), rng.int(0, 59));
            const { txns, kept } = genCutTxns(rng, todayNum);
            const overCents = rng.int(1, 9000);
            repro({ now: now.toString(), overCents, n: txns.length });
            const got = easiestCut(txns, overCents / 100, now, 'GBP');

            const candidates = [...kept.entries()].filter(([, v]) => v.length >= 2).map(([category, v]) => ({ category, total: v.reduce((t, c) => t + c, 0), sorted: [...v].sort((a, b) => a - b) }));
            if (candidates.length === 0) { check(got === null, 'no category has two purchases: no tip', { got }); bump('cut.none'); return; }
            const top = Math.max(...candidates.map(c => c.total));
            const tied = candidates.filter(c => c.total === top);
            const pickedOracle = tied.find(c => got && c.category === got.category);
            const oracleFor = pickedOracle ?? tied[0];
            // typical = median; 2*median in cents is an integer (a + b for an even count).
            const m = oracleFor.sorted.length;
            const twiceMedian = m % 2 ? 2 * oracleFor.sorted[(m - 1) / 2] : oracleFor.sorted[m / 2 - 1] + oracleFor.sorted[m / 2];
            const count = Math.max(1, Math.ceil((2 * overCents) / twiceMedian));
            if (count > 3) { check(got === null, 'more than 3 fewer purchases: no tip', { got, count }); bump('cut.tooMany'); return; }
            check(got !== null, 'a tip was expected', { want: oracleFor.category, count });
            check(tied.some(c => c.category === got.category), 'wrong category', { got, tied: tied.map(c => c.category) });
            check(got.count === count, 'wrong count', { got, count, twiceMedian, overCents });
            check(Math.abs(got.typical * 200 - twiceMedian) < 1e-6, 'typical is not the median purchase', { got, twiceMedian });
            bump('cut.tip');
        });
    });
});

// ── discretionarySpendByDay vs the engine's todaySpending ─────────────────────

describe('discretionarySpendByDay and the engine agree about today', () => {
    it('with tracked subscription charges, manual and linked rows, the same figure to the penny', () => {
        runProperty('discretionaryToday', 154_000_000, 4000, ({ rng, repro }) => {
            const todayNum = rng.int(RANGE_START, RANGE_END);
            const now = localAt(todayNum, rng.int(8, 23), rng.int(0, 59));
            const profile = { monthly_budget: rng.money(300, 3000), monthly_income: 2000, pay_frequency: 'monthly', pay_day: rng.int(1, 28), working_days_only: false };
            const subs: SafeToSpendSubscription[] = Array.from({ length: rng.int(0, 3) }, (_, i) => ({
                amount: rng.money(2, 40), merchant: `Sub${i}`, cycle: 'monthly', next_billing_date: keyFromNumber(todayNum + rng.pick([0, 0, 1, 7])), is_active: true,
            }));
            const txns: SafeToSpendTxn[] = [];
            for (let i = 0, k = rng.int(0, 10); i < k; i++) {
                txns.push(expense(localAt(todayNum, rng.int(0, now.getHours()), rng.int(0, 59)), rng.money(0.5, 60), { category: rng.pick(['Food', 'Shopping', 'Goal']), bank_account_id: rng.chance(0.3) ? 'b' : null, currency_code: rng.chance(0.1) ? 'EUR' : 'GBP' }));
            }
            for (const [i, s] of subs.entries()) {
                if (rng.chance(0.7)) txns.push(expense(localAt(todayNum, rng.int(0, now.getHours()), rng.int(0, 59)), Number(s.amount) + rng.pick([0, 0, 0.01]), { category: 'Subscriptions', merchant: `Sub${i}`, description: rng.pick(['Auto-billed subscription', 'card payment']), bank_account_id: rng.chance(0.5) ? 'b' : null, currency_code: 'GBP' }));
            }
            repro({ now: now.toString(), subs, txns: txns.length });
            const engine = deriveSafeToSpend(baseInputs(profile, now, { transactions: txns, subscriptions: subs }));
            const midnight = localAt(todayNum, 0, 0);
            const byDay = discretionarySpendByDay(txns, subs, 'GBP', midnight, now);
            const today = byDay[keyFromNumber(localNumber(now))] ?? 0;
            check(Math.abs(today - engine.todaySpending) < 1e-9, 'discretionarySpendByDay(today) != the engine\'s todaySpending', { today, engine: engine.todaySpending, byDay });
            if (engine.todaySubscriptionCharges > 0) bump('discretionary.withTrackedCharge');
            bump('discretionary.checked');
        });
    });
});

it('data stress reaches the states it claims to (coverage floor)', () => {
    const floor: Record<string, number> = {
        'row.kept': 300, 'row.dropped': 1000, 'toPlans.checked': 2999, 'label.checked': 3000, 'cut.none': 200, 'cut.tooMany': 100, 'cut.tip': 500,
        'discretionary.checked': 3999, 'discretionary.withTrackedCharge': 500,
    };
    const short = Object.entries(floor).filter(([k, v]) => (stats[k] ?? 0) < v).map(([k, v]) => `${k}: ${stats[k] ?? 0} < ${v}`);
    console.log('plansStressData', JSON.stringify(stats));
    expect(short).toEqual([]);
});
