// Audit 2026-09-29 B1/B2: every non-dashboard consumer of deriveSafeToSpend now
// fetches through lib/safeToSpendInputs.ts. These tests pin what that loader
// must deliver, against a mocked supabase client:
//   - the transactions select carries every column the engine's filters read,
//     so exclude_from_budget rows and linked card repayments are NOT spend;
//   - liquidCash is always derived, so the cash cap applies;
//   - subscriptions carry `merchant`, so charge-day smoothing works;
//   - critical read failures throw (fail closed, like the dashboard).

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

// The goals loader uses the app's singleton supabase client, not the injected
// one — mock it (it fails OPEN to an empty bundle in production).
jest.mock('../lib/goalReserveLoader', () => ({
    loadGoalReserveInputs: jest.fn(async () => ({ goals: [], prefs: new Map() })),
}));

import { engineSubscriptionsFilter } from '../lib/safeToSpend';
import { getPayCycle } from '../utils/payCycle';
import {
    STS_PROFILE_COLUMNS,
    STS_SUBSCRIPTION_COLUMNS,
    STS_TXN_COLUMNS,
    STS_TXN_COLUMNS_LEGACY,
    buildSafeToSpendInputs,
    computeSafeToSpend,
    loadSafeToSpend,
    loadSafeToSpendInputs,
} from '../lib/safeToSpendInputs';

// June 22 2026, local noon. Profile below: pay_day 25 → cycle 25 May → 25 Jun.
const NOW = new Date(2026, 5, 22, 12, 0, 0);
const todayAt = (h: number) => new Date(2026, 5, 22, h, 0, 0).toISOString();
const daysAgoAt = (d: number, h: number) => new Date(2026, 5, 22 - d, h, 0, 0).toISOString();

type Result = { data?: unknown; error?: { message: string; code?: string } | null };

interface Mock {
    client: { from: jest.Mock };
    selects: Record<string, string[]>;
    calls: Record<string, jest.Mock[]>;
}

/** A chainable, awaitable supabase query stub. Every builder method returns the
 *  chain; awaiting it (or .single()) yields the queued result for that table. */
function makeClient(
    results: Record<string, Result | Result[]>,
    /** .maybeSingle() results by table: profiles.last_credited_payday's own read. */
    maybeSingleResults: Record<string, Result> = {},
): Mock {
    const selects: Record<string, string[]> = {};
    const calls: Record<string, jest.Mock[]> = {};
    const queues: Record<string, Result[]> = {};
    for (const [t, r] of Object.entries(results)) queues[t] = Array.isArray(r) ? [...r] : [r];

    const from = jest.fn((table: string) => {
        const next = (): Result => {
            const q = queues[table] ?? [{ data: [], error: null }];
            return q.length > 1 ? (q.shift() as Result) : q[0];
        };
        const chain: any = {};
        const record = (name: string) => {
            const fn = jest.fn((...args: unknown[]) => {
                if (name === 'select') (selects[table] ??= []).push(String(args[0]));
                return chain;
            });
            (calls[`${table}.${name}`] ??= []).push(fn);
            return fn;
        };
        for (const m of ['select', 'eq', 'gte', 'lt', 'order', 'neq', 'is', 'or']) chain[m] = record(m);
        chain.single = jest.fn(() => Promise.resolve(next()));
        chain.maybeSingle = jest.fn(() => Promise.resolve(maybeSingleResults[table] ?? { data: null, error: null }));
        chain.then = (res: any, rej: any) => Promise.resolve(next()).then(res, rej);
        return chain;
    });
    return { client: { from }, selects, calls };
}

const profile = {
    monthly_income: 2000,
    monthly_budget: 900,
    currency_code: 'GBP',
    pay_frequency: 'monthly',
    pay_day: 25,
    next_payday: null,
    working_days_only: false,
    stretch_horizon_days: 30,
    manual_wallet_balance: 5000,
    wallet_balance: 5000,
};

const okResults = (over: Record<string, Result | Result[]> = {}) => ({
    profiles: { data: profile, error: null },
    subscriptions: { data: [], error: null },
    bank_accounts: { data: [], error: null },
    transactions: { data: [], error: null },
    ...over,
});

async function stsFor(over: Record<string, Result | Result[]>) {
    const m = makeClient(okResults(over));
    const inputs = await loadSafeToSpendInputs(m.client as any, 'user-1', { now: NOW });
    return { m, inputs, result: computeSafeToSpend(inputs, NOW) };
}

describe('STS_TXN_COLUMNS', () => {
    it('lists every column the engine and its filters read', () => {
        const cols = STS_TXN_COLUMNS.split(',').map(c => c.trim()).sort();
        expect(cols).toEqual([
            'amount', 'bank_account_id', 'category', 'created_at', 'currency_code',
            'description', 'exclude_from_budget', 'is_sample', 'merchant',
        ]);
    });

    it('the legacy list is the same minus the optional migration column', () => {
        expect(STS_TXN_COLUMNS_LEGACY.split(',').map(c => c.trim()))
            .toEqual(STS_TXN_COLUMNS.split(',').map(c => c.trim()).filter(c => c !== 'exclude_from_budget'));
    });
});

describe('loadSafeToSpendInputs — what it fetches', () => {
    it('selects the full transaction column list, from the earlier of month start / cycle start', async () => {
        const { m } = await stsFor({});
        expect(m.selects.transactions).toEqual([STS_TXN_COLUMNS]);
        expect(m.selects.subscriptions).toEqual([STS_SUBSCRIPTION_COLUMNS]);
        // cycle started 25 May (before the 1 Jun month start).
        const gte = m.calls['transactions.gte'][0].mock.calls[0];
        expect(gte[0]).toBe('created_at');
        expect(gte[1]).toBe(new Date(2026, 4, 25).toISOString());
        // Visible bank accounts only, like the dashboard.
        expect(m.calls['bank_accounts.eq'][0].mock.calls.some(c => c[0] === 'is_hidden' && c[1] === false)).toBe(true);
    });

    it('subscriptions: active rows OR a just-finished BNPL plan (audit B5), never a bare is_active filter', async () => {
        const { m } = await stsFor({});
        // NOW = 22 Jun 2026 → grace cutoff 20 Jun (2 days back).
        const expected = 'is_active.eq.true,and(is_bnpl.eq.true,is_active.eq.false,next_billing_date.gte.2026-06-20)';
        expect(m.calls['subscriptions.or'].map(f => f.mock.calls[0])).toEqual([[expected]]);
        expect(engineSubscriptionsFilter(NOW)).toBe(expected);
        expect(m.calls['subscriptions.eq'][0].mock.calls.map(c => c[0])).toEqual(['user_id']);
        // Month/year boundaries roll the cutoff through real calendar days.
        expect(engineSubscriptionsFilter(new Date(2026, 2, 1, 9))).toContain('next_billing_date.gte.2026-02-27');
        expect(engineSubscriptionsFilter(new Date(2027, 0, 1, 23, 59))).toContain('next_billing_date.gte.2026-12-30');
    });

    it('a finished BNPL plan the loader now returns absorbs its final charge end to end', async () => {
        const klarna = {
            merchant: 'Klarna', amount: 50, cycle: 'monthly', billing_day: 22, next_billing_date: '2026-06-22',
            is_active: false, is_sample: false, currency_code: null,
            is_bnpl: true, bnpl_installment_count: 3, bnpl_installments_paid: 3,
        };
        const charge = { amount: -50, category: 'Shopping', created_at: todayAt(9), currency_code: 'GBP', bank_account_id: 'acc', merchant: 'Klarna', description: null, exclude_from_budget: false };
        const { result } = await stsFor({ subscriptions: { data: [klarna], error: null }, transactions: { data: [charge], error: null } });
        expect(result.todaySubscriptionCharges).toBeCloseTo(50, 2);
        expect(result.todaySpending).toBe(0);
    });

    it('subscriptions include merchant (charge-day smoothing matches on it)', () => {
        expect(STS_SUBSCRIPTION_COLUMNS).toMatch(/\bmerchant\b/);
    });

    it('returns homeCurrency, wallet, subscriptions and a derived liquidCash', async () => {
        const { inputs } = await stsFor({
            bank_accounts: { data: [{ id: 'a1', account_type: 'TRANSACTION', balance_minor: 25000, currency: 'GBP', is_hidden: false }], error: null },
        });
        expect(inputs.homeCurrency).toBe('GBP');
        expect(inputs.walletBalance).toBe(5000);
        expect(inputs.liquidCash).toBe(5250);
        expect(inputs.goals).toEqual([]);
        expect(inputs.subscriptions).toEqual([]);
    });
});

describe('B1 — filters that need the full columns now apply', () => {
    it('an exclude_from_budget row is not spend', async () => {
        const { result } = await stsFor({
            transactions: {
                data: [
                    { amount: -12, category: 'Food', created_at: todayAt(9), currency_code: 'GBP', bank_account_id: null, merchant: 'Lunch', description: null, exclude_from_budget: false },
                    { amount: -300, category: 'Shopping', created_at: todayAt(10), currency_code: 'GBP', bank_account_id: null, merchant: 'Laptop', description: 'reimbursed by work', exclude_from_budget: true },
                ],
                error: null,
            },
        });
        expect(result.todaySpending).toBeCloseTo(12, 2);
        expect(result.cycleSpent).toBeCloseTo(12, 2);
    });

    it('a linked credit-card repayment is not spend', async () => {
        const { result } = await stsFor({
            transactions: {
                data: [
                    { amount: -12, category: 'Food', created_at: todayAt(9), currency_code: 'GBP', bank_account_id: 'acc-1', merchant: 'Pret', description: null, exclude_from_budget: false },
                    { amount: -500, category: 'Transfer', created_at: todayAt(10), currency_code: 'GBP', bank_account_id: 'acc-1', merchant: 'Barclaycard', description: 'Credit card payment', exclude_from_budget: false },
                ],
                error: null,
            },
        });
        expect(result.todaySpending).toBeCloseTo(12, 2);
        expect(result.cycleSpent).toBeCloseTo(12, 2);
    });

    it('a foreign-currency linked row is not summed into a home-currency budget', async () => {
        const { result } = await stsFor({
            transactions: {
                data: [
                    { amount: -50, category: 'Travel', created_at: todayAt(9), currency_code: 'EUR', bank_account_id: 'acc-1', merchant: 'Cafe', description: null, exclude_from_budget: false },
                ],
                error: null,
            },
        });
        expect(result.todaySpending).toBe(0);
    });

    it('charge-day smoothing works through the loader: a tracked bill posting today does not drain today', async () => {
        const subscriptions = [{
            merchant: 'Netflix', amount: 10, cycle: 'monthly', billing_day: 22,
            next_billing_date: '2026-06-22', is_active: true, is_sample: false,
            currency_code: null, is_bnpl: false, bnpl_installment_count: null, bnpl_installments_paid: null,
        }];
        const charge = { amount: -10, category: 'Subscriptions', created_at: todayAt(9), currency_code: 'GBP', bank_account_id: null, merchant: 'Netflix', description: 'Netflix – auto-billed subscription', exclude_from_budget: false };
        const lunch = { amount: -6, category: 'Food', created_at: todayAt(11), currency_code: 'GBP', bank_account_id: null, merchant: 'Pret', description: null, exclude_from_budget: false };

        const smoothed = await stsFor({ subscriptions: { data: subscriptions, error: null }, transactions: { data: [charge, lunch], error: null } });
        expect(smoothed.result.todaySubscriptionCharges).toBeCloseTo(10, 2);
        expect(smoothed.result.todaySpending).toBeCloseTo(6, 2);   // only the lunch drains the day
        expect(smoothed.result.todayTotalSpending).toBeCloseTo(16, 2);

        // Control: without the merchant on the row (the old slim select) the
        // bill is read as impulse spend and the whole £16 drains today.
        const slim = { ...charge, merchant: undefined, description: undefined };
        const unsmoothed = await stsFor({ subscriptions: { data: subscriptions, error: null }, transactions: { data: [slim, lunch], error: null } });
        expect(unsmoothed.result.todaySpending).toBeCloseTo(16, 2);
    });
});

describe('B2 — the liquid-cash cap is always applied', () => {
    it('caps the headline by cash when the budget pace outruns the wallet', async () => {
        // One logged purchase: with nothing logged the steady pace (a flat
        // budget ÷ whole cycle) is the uncapped figure and this contrast shrinks.
        const lunch = { amount: -6, category: 'Food', created_at: new Date(2026, 5, 21, 11), currency_code: 'GBP', bank_account_id: null, merchant: 'Pret', description: null, exclude_from_budget: false };
        const logged = { transactions: { data: [lunch], error: null } };
        const rich = await stsFor({ ...logged });
        const poorProfile = { ...profile, manual_wallet_balance: 60, wallet_balance: 60 };
        const poor = await stsFor({ ...logged, profiles: { data: poorProfile, error: null } });

        expect(poor.inputs.liquidCash).toBe(60);
        expect(poor.result.limitingConstraint).toBe('cash');
        // No linked account: the wallet is the manual wallet alone, so it is STALE
        // for the 27 days before the lunch — those are assumed spent at the cash
        // pace ((60 + 6) ÷ 31 days) and come off the wallet too. Cash is the
        // constraint, but it is no longer "60 ÷ days left".
        expect(poor.inputs.hasLinkedCashAccount).toBe(false);
        const cashPace = 66 / 31;
        expect(poor.result.cashAssumedUnlogged).toBeCloseTo(cashPace * 27, 6);
        expect(poor.result.dailyAllowance).toBeCloseTo((60 - cashPace * 27) / poor.result.payCycle.daysRemaining, 6);
        expect(poor.result.dailyAllowance).toBeLessThan(60 / poor.result.payCycle.daysRemaining);
        // Without the cap (liquidCash omitted, as the old Solon/pulse loaders did)
        // the same user is quoted the budget pace instead (the lunch was logged
        // part-way through the cycle, so the days before it are assumed at the
        // steady pace and the figure is ~£37 rather than the raw pool ÷ days).
        const uncapped = computeSafeToSpend({ ...poor.inputs, liquidCash: null }, NOW);
        expect(uncapped.dailyAllowance).toBeGreaterThan(poor.result.dailyAllowance * 1.5);
        expect(rich.result.limitingConstraint).toBe('budget');
    });

    it('a linked TRANSACTION account counts toward cash; a SAVINGS one does not', () => {
        const inputs = buildSafeToSpendInputs({
            profile: { ...profile, manual_wallet_balance: 10, wallet_balance: 10 },
            transactions: [],
            subscriptions: [],
            bankAccounts: [
                { account_type: 'TRANSACTION', balance_minor: 4000, currency: 'GBP', is_hidden: false },
                { account_type: 'SAVINGS', balance_minor: 900000, currency: 'GBP', is_hidden: false },
                { account_type: 'TRANSACTION', balance_minor: 700000, currency: 'GBP', is_hidden: true },
            ],
        });
        expect(inputs.liquidCash).toBe(50);
    });

    it('hasLinkedCashAccount: true only for a visible home-currency TRANSACTION account (cash is live)', () => {
        const build = (bankAccounts: any[]) => buildSafeToSpendInputs({
            profile: { ...profile, manual_wallet_balance: 10, wallet_balance: 10 }, transactions: [], subscriptions: [], bankAccounts,
        }).hasLinkedCashAccount;
        expect(build([])).toBe(false);
        expect(build([{ account_type: 'SAVINGS', balance_minor: 900000, currency: 'GBP', is_hidden: false }])).toBe(false);
        expect(build([{ account_type: 'TRANSACTION', balance_minor: 100, currency: 'GBP', is_hidden: true }])).toBe(false);
        expect(build([{ account_type: 'TRANSACTION', balance_minor: 100, currency: 'EUR', is_hidden: false }])).toBe(false);
        expect(build([{ account_type: 'TRANSACTION', balance_minor: 100, currency: 'GBP', is_hidden: false }])).toBe(true);
    });

    it('the dashboard passes the same flag (source pin: it builds the engine inputs itself)', () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'hooks', 'useDashboardData.ts'), 'utf8') as string;
        expect(src).toContain('hasLinkedCashAccount: hasLiveLinkedCash(bankRows, homeCurrency)');
    });

    it('a first-run SAMPLE row is not proof a £0 wallet is real (audit 2026-09-29: is_sample was never selected)', () => {
        const zero = { ...profile, manual_wallet_balance: 0, wallet_balance: 0 };
        const sample = { amount: -4, category: 'Food', created_at: todayAt(9), bank_account_id: null, is_sample: true };
        const real = { ...sample, is_sample: false };
        const build = (transactions: any[]) => buildSafeToSpendInputs({
            profile: zero, transactions, subscriptions: [], bankAccounts: [],
        });
        expect(build([sample]).liquidCash).toBeNull();
        expect(build([real]).liquidCash).toBe(0);
    });

    it('loads is_sample in the transactions select so the sample flag survives to the wallet proof', async () => {
        const zero = { ...profile, manual_wallet_balance: 0, wallet_balance: 0 };
        const { m, inputs } = await stsFor({
            profiles: { data: zero, error: null },
            transactions: { data: [{ amount: -4, category: 'Food', created_at: todayAt(9), bank_account_id: null, is_sample: true }], error: null },
        });
        expect(m.selects.transactions[0]).toContain('is_sample');
        expect(inputs.liquidCash).toBeNull();
    });

    it('no cash signal at all stays uncapped (null), never a fake £0', () => {
        const inputs = buildSafeToSpendInputs({
            profile: { ...profile, manual_wallet_balance: 0, wallet_balance: 0 },
            transactions: [], subscriptions: [], bankAccounts: [],
        });
        expect(inputs.liquidCash).toBeNull();
    });
});

describe('failure policy — mirrors the dashboard (fail closed, goals fail open)', () => {
    it('throws when the transactions read fails', async () => {
        const m = makeClient(okResults({ transactions: { data: null, error: { message: 'boom' } } }));
        await expect(loadSafeToSpendInputs(m.client as any, 'u', { now: NOW })).rejects.toThrow(/transactions/);
    });

    it('throws when the subscriptions read fails (no bills would overstate what is safe)', async () => {
        const m = makeClient(okResults({ subscriptions: { data: null, error: { message: 'boom' } } }));
        await expect(loadSafeToSpendInputs(m.client as any, 'u', { now: NOW })).rejects.toThrow(/subscriptions/);
    });

    it('throws when the bank_accounts read fails', async () => {
        const m = makeClient(okResults({ bank_accounts: { data: null, error: { message: 'boom' } } }));
        await expect(loadSafeToSpendInputs(m.client as any, 'u', { now: NOW })).rejects.toThrow(/bank_accounts/);
    });

    it('throws when neither profile select works', async () => {
        const m = makeClient(okResults({ profiles: { data: null, error: { message: 'nope' } } }));
        await expect(loadSafeToSpendInputs(m.client as any, 'u', { now: NOW })).rejects.toThrow(/profile/);
    });

    it('falls back to the narrower profile select when the full one errors (dashboard parity)', async () => {
        const m = makeClient(okResults({
            profiles: [
                { data: null, error: { message: 'column missing', code: '42703' } },
                { data: { monthly_income: 2000, monthly_budget: 900, currency_code: 'GBP', manual_wallet_balance: 5000, wallet_balance: 5000, pay_frequency: 'monthly' }, error: null },
            ],
        }));
        const inputs = await loadSafeToSpendInputs(m.client as any, 'u', { now: NOW });
        // The credited-payday marker's own tiny select is not one of the two
        // profile reads under test.
        expect(m.selects.profiles.filter(c => c !== 'last_credited_payday' && c !== 'kept_aside_amount')).toHaveLength(2);
        expect(inputs.homeCurrency).toBe('GBP');
    });

    it('retries without exclude_from_budget on a DB that predates its migration', async () => {
        const m = makeClient(okResults({
            transactions: [
                { data: null, error: { message: 'column does not exist', code: '42703' } },
                { data: [{ amount: -5, category: 'Food', created_at: todayAt(9) }], error: null },
            ],
        }));
        const inputs = await loadSafeToSpendInputs(m.client as any, 'u', { now: NOW });
        expect(m.selects.transactions).toEqual([STS_TXN_COLUMNS, STS_TXN_COLUMNS_LEGACY]);
        expect(inputs.transactions).toHaveLength(1);
    });

    it('loadSafeToSpend returns the engine result for the loaded inputs', async () => {
        const m = makeClient(okResults({
            transactions: { data: [{ amount: -20, category: 'Food', created_at: daysAgoAt(2, 9), currency_code: 'GBP', bank_account_id: null }], error: null },
        }));
        const result = await loadSafeToSpend(m.client as any, 'u', NOW);
        expect(result.cycleSpent).toBeCloseTo(20, 2);
    });
});


// Review 2026-10-28 finding 4: the standard engine reserved subscriptions only.
describe('commitment inventory — every bill table reaches the engine', () => {
    it('reserves an obligation and a planned expense due before payday', async () => {
        const { m, result } = await stsFor({
            obligations: { data: [{ id: 'o1', name: 'Phone', total_amount: 20, currency_code: 'GBP', frequency: 'monthly',
                next_due_date: '2026-06-23', is_active: true }], error: null },
            planned_cashflows: { data: [{ id: 'p1', label: 'Deposit', direction: 'expense', source: 'other', amount: 50,
                currency_code: 'GBP', due_date: '2026-06-24', status: 'planned' }], error: null },
        });
        expect(m.selects.recurring_payments).toBeDefined();
        expect(m.selects.pots).toBeDefined();
        expect(result.upcomingBillsReserve).toBe(70);
    });

    it('does not reserve a subscription twice through its legacy companion row', async () => {
        const { result } = await stsFor({
            subscriptions: { data: [{ id: 's1', name: 'Netflix', merchant: 'Netflix', amount: 10, cycle: 'monthly', billing_day: 24,
                next_billing_date: '2026-06-24', is_active: true }], error: null },
            recurring_payments: { data: [{ id: 'r1', name: 'Netflix', amount: 10, frequency: 'monthly', next_due_date: '2026-06-24',
                source: 'ai_detected' }], error: null },
        });
        expect(result.upcomingBillsReserve).toBe(10);
    });

    it('fails closed when a bill table cannot be read, and treats a missing table as empty', async () => {
        const failed = makeClient(okResults({ obligations: { data: null, error: { message: 'boom' } } }));
        await expect(loadSafeToSpendInputs(failed.client as any, 'u', { now: NOW })).rejects.toThrow(/obligations/);
        const missing = makeClient(okResults({ obligations: { data: null, error: { message: 'relation "obligations" does not exist', code: '42P01' } } }));
        await expect(loadSafeToSpendInputs(missing.client as any, 'u', { now: NOW })).resolves.toBeDefined();
    });
});

describe('profiles.last_credited_payday (separate, error-tolerant read)', () => {
    // pay_day 1, credited Fri 30 Oct 2026 (nominal Sun 1 Nov), working days then
    // turned OFF; now = Sat 31 Oct. The schedule alone says Sun 1 Nov; the
    // processor already paid it, so the real next payday is 1 Dec.
    const NOW_OCT31 = new Date(2026, 9, 31, 12, 0, 0);
    const profileOff = { ...profile, pay_day: 1, next_payday: '2026-12-01', working_days_only: false };

    const load = (maybe: Record<string, Result>, over: Record<string, Result | Result[]> = {}) => {
        const m = makeClient(okResults({ profiles: { data: profileOff, error: null }, ...over }), maybe);
        return loadSafeToSpendInputs(m.client as any, 'u', { now: NOW_OCT31 }).then(inputs => ({ m, inputs }));
    };

    it('never adds the column to the primary profile select list', () => {
        expect(STS_PROFILE_COLUMNS).not.toMatch(/last_credited_payday/);
    });

    it('PRE-MIGRATION (42703 on the marker read): the main select still succeeds and the cycle is exactly as before', async () => {
        const { m, inputs } = await load({ profiles: { data: null, error: { message: 'column does not exist', code: '42703' } } });
        // ONE full profile select (no fallback) plus the marker's own probe.
        expect([...m.selects.profiles].sort()).toEqual([STS_PROFILE_COLUMNS, 'last_credited_payday', 'kept_aside_amount'].sort());
        expect((inputs.profile as any).last_credited_payday).toBeUndefined();
        const cycle = getPayCycle(inputs.profile, NOW_OCT31);
        const before = getPayCycle(profileOff, NOW_OCT31);
        expect(cycle).toEqual(before);
        expect(cycle.nextPayday).toEqual(new Date(2026, 10, 1));
        // The full profile columns survived (no degraded fallback): pay_day still drives the cycle.
        expect((inputs.profile as any).pay_day).toBe(1);
    });

    it.each(['PGRST204', '42501'])('%s and a thrown read also mean "no marker"', async (code) => {
        const { inputs } = await load({ profiles: { data: null, error: { message: 'x', code } } });
        expect((inputs.profile as any).last_credited_payday).toBeUndefined();
        expect(getPayCycle(inputs.profile, NOW_OCT31).nextPayday).toEqual(new Date(2026, 10, 1));
    });

    it('POST-MIGRATION: the marker is merged into the profile and the cycle skips the credited payday (next payday 1 Dec, not Sun 1 Nov)', async () => {
        const { inputs } = await load({ profiles: { data: { last_credited_payday: '2026-11-01' }, error: null } });
        expect((inputs.profile as any).last_credited_payday).toBe('2026-11-01');
        const cycle = getPayCycle(inputs.profile, NOW_OCT31);
        expect(cycle.nextPayday).toEqual(new Date(2026, 11, 1));
        // The cycle began on the Friday it was actually paid.
        expect(cycle.cycleStart).toEqual(new Date(2026, 9, 30));
    });

    it('the engine result follows the same cycle (next payday 1 Dec, 31 days)', async () => {
        const { inputs } = await load({ profiles: { data: { last_credited_payday: '2026-11-01' }, error: null } });
        const skipped = computeSafeToSpend(inputs, NOW_OCT31);
        const { inputs: bare } = await load({});
        const unskipped = computeSafeToSpend(bare, NOW_OCT31);
        expect(unskipped.payCycle.nextPayday).toEqual(new Date(2026, 10, 1));
        expect(skipped.payCycle.nextPayday).toEqual(new Date(2026, 11, 1));
        expect(skipped.payCycle.daysRemaining).toBe(31);
    });

    it('a failed main profile select still falls back without the marker (degraded row has no pay_day to judge it against)', async () => {
        const m = makeClient(okResults({
            profiles: [
                { data: null, error: { message: 'column missing', code: '42703' } },
                { data: { monthly_income: 2000, monthly_budget: 900, currency_code: 'GBP', manual_wallet_balance: 5000, wallet_balance: 5000, pay_frequency: 'monthly' }, error: null },
            ],
        }), { profiles: { data: { last_credited_payday: '2026-11-01' }, error: null } });
        const inputs = await loadSafeToSpendInputs(m.client as any, 'u', { now: NOW_OCT31 });
        expect((inputs.profile as any).last_credited_payday).toBeUndefined();
    });
});
