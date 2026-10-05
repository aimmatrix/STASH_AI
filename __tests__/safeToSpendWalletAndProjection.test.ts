// Final fix batch (2026-09-29):
//  6. Wallet never set + an auto-billed subscription: the manual wallet defaults to
//     0, the biller debits it to -£30, and deriveLiquidCash treated -£30 as a KNOWN
//     balance — the hero read £0 forever. Auto-billed rows are our own biller's, so
//     they are no proof the user ever set the wallet; a user who DID set it and then
//     went negative is still known (the cap applies).
//  7. Tomorrow's projection reused TODAY's cash hold, but tomorrow's cash-cap basis
//     folds today's linked spend back in, so the projection overshot what tomorrow's
//     own derivation gives.

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('../lib/goals', () => ({ fetchGoalPriorityPrefs: jest.fn(async () => new Map()) }));

import {
    deriveLiquidCash,
    deriveSafeToSpend,
    walletKnownFromTransactions,
    type SafeToSpendProfile,
    type SafeToSpendSubscription,
    type SafeToSpendTxn,
} from '../lib/safeToSpend';
import { buildSafeToSpendInputs, computeSafeToSpend, resolveWalletKnown } from '../lib/safeToSpendInputs';
import type { ReservableGoal } from '../lib/goalReserve';

const NOW = new Date(2026, 8, 10, 12);

const profileRow = {
    monthly_income: 2000, monthly_budget: 900, currency_code: 'GBP', pay_frequency: 'monthly',
    pay_day: 1, next_payday: '2026-10-01', working_days_only: false,
};
const gym: SafeToSpendSubscription = {
    merchant: 'Gym', amount: 30, cycle: 'monthly', billing_day: 5, next_billing_date: '2026-10-05', is_active: true,
} as SafeToSpendSubscription;
const gymRow = (over: Partial<SafeToSpendTxn> = {}): SafeToSpendTxn => ({
    amount: -30, category: 'Subscriptions', merchant: 'Gym', description: 'Gym – auto-billed subscription',
    created_at: new Date(2026, 8, 5, 6), ...over,
});

/** A minimal chainable supabase stub for the ledger probe. */
const probeClient = (rows: { id: string; description?: string | null }[]) => ({
    from: jest.fn(() => {
        const c: any = {};
        for (const m of ['select', 'eq', 'is', 'limit', 'order']) c[m] = () => c;
        c.then = (res: any, rej: any) => Promise.resolve({ data: rows, error: null }).then(res, rej);
        return c;
    }),
});

describe('deriveLiquidCash — walletKnown === false', () => {
    const p = (w: number) => ({ manual_wallet_balance: w });
    it('a never-set wallet the biller took negative is UNKNOWN (no cash cap), whatever the value', () => {
        expect(deriveLiquidCash({ profile: p(-30), homeCurrency: 'GBP', walletKnown: false })).toBeNull();
        expect(deriveLiquidCash({ profile: p(0), homeCurrency: 'GBP', walletKnown: false })).toBeNull();
    });
    it('a known wallet keeps its value, negative included (the cap applies)', () => {
        expect(deriveLiquidCash({ profile: p(-30), homeCurrency: 'GBP', walletKnown: true })).toBe(-30);
        expect(deriveLiquidCash({ profile: p(0), homeCurrency: 'GBP', walletKnown: true })).toBe(0);
    });
    it('legacy callers (walletKnown undefined) keep the old behaviour', () => {
        expect(deriveLiquidCash({ profile: p(-30), homeCurrency: 'GBP' })).toBe(-30);
        expect(deriveLiquidCash({ profile: p(0), homeCurrency: 'GBP' })).toBeNull();
    });
    it('a home-currency linked account is a real cash signal: the wallet is summed regardless', () => {
        const acc = [{ account_type: 'TRANSACTION', balance_minor: 50_000, currency: 'GBP' }];
        expect(deriveLiquidCash({ profile: p(-30), cashAccounts: acc, homeCurrency: 'GBP', walletKnown: false })).toBe(470);
    });
    it('a positive wallet is never discarded', () => {
        expect(deriveLiquidCash({ profile: p(40), homeCurrency: 'GBP', walletKnown: false })).toBe(40);
    });
});

describe('walletKnownFromTransactions ignores the biller and samples', () => {
    it('auto-billed rows (hyphen, en dash, any case) and sample rows are no proof', () => {
        expect(walletKnownFromTransactions([gymRow()])).toBe(false);
        expect(walletKnownFromTransactions([gymRow({ description: 'Netflix - Auto-Billed Subscription' })])).toBe(false);
        expect(walletKnownFromTransactions([gymRow({ description: null, merchant: 'x' })])).toBe(true);
        expect(walletKnownFromTransactions([{ ...gymRow({ description: 'Coffee' }), is_sample: true }])).toBe(false);
    });
    it('a manual row alongside auto-billed ones still proves it', () => {
        expect(walletKnownFromTransactions([gymRow(), { amount: 100, category: 'Initial Setup', created_at: new Date(2026, 8, 1) }])).toBe(true);
    });
});

describe('resolveWalletKnown — the ledger probe skips auto-billed rows', () => {
    it('only auto-billed manual rows -> false (also for a negative wallet)', async () => {
        const c = probeClient([{ id: 'a', description: 'Gym – auto-billed subscription' }, { id: 'b', description: 'Netflix – auto-billed subscription' }]);
        expect(await resolveWalletKnown(c, 'u', { walletBalance: -30, transactions: [] })).toBe(false);
        expect(c.from).toHaveBeenCalledWith('transactions');
    });
    it('any other manual row (or a null description) -> true', async () => {
        expect(await resolveWalletKnown(probeClient([{ id: 'a', description: 'Gym – auto-billed subscription' }, { id: 'c', description: 'Coffee' }]), 'u', { walletBalance: 0, transactions: [] })).toBe(true);
        expect(await resolveWalletKnown(probeClient([{ id: 'n', description: null }]), 'u', { walletBalance: -30, transactions: [] })).toBe(true);
    });
    it('a positive wallet needs no query', async () => {
        const c = probeClient([]);
        expect(await resolveWalletKnown(c, 'u', { walletBalance: 12, transactions: [] })).toBe(false);
        expect(c.from).not.toHaveBeenCalled();
    });
    it('the in-hand window rows count first, and skip auto-billed ones too', async () => {
        const c = probeClient([]);
        expect(await resolveWalletKnown(c, 'u', { walletBalance: -30, transactions: [gymRow()] })).toBe(false);
        expect(await resolveWalletKnown(c, 'u', { walletBalance: -30, transactions: [gymRow(), { amount: -4, created_at: new Date(2026, 8, 6) }] })).toBe(true);
    });
});

describe('end to end: budget user, wallet never set, £30 gym auto-billed', () => {
    const rows = (over: object = {}) => ({
        profile: { ...profileRow, manual_wallet_balance: -30, wallet_balance: -30 },
        transactions: [gymRow()], subscriptions: [gym], bankAccounts: [], ...over,
    });

    it('the hero stays at the budget pace (no cash cap from the phantom -£30)', async () => {
        const walletKnown = await resolveWalletKnown(probeClient([{ id: 'a', description: 'Gym – auto-billed subscription' }]), 'u', {
            walletBalance: -30, transactions: rows().transactions,
        });
        expect(walletKnown).toBe(false);
        const withBiller = computeSafeToSpend(buildSafeToSpendInputs({ ...rows(), walletKnown }), NOW);
        const control = computeSafeToSpend(buildSafeToSpendInputs({
            ...rows({ profile: { ...profileRow, manual_wallet_balance: 0, wallet_balance: 0 }, transactions: [], subscriptions: [] }),
        }), NOW);
        expect(withBiller.limitingConstraint).not.toBe('cash');
        expect(withBiller.dailyAllowance).toBeGreaterThan(20);
        expect(withBiller.safeToSpend).toBeGreaterThan(20);
        // the £30 bill is reserved from the budget like any bill: a little below the control
        expect(withBiller.dailyAllowance).toBeLessThan(control.dailyAllowance);
        expect(withBiller.dailyAllowance).toBeGreaterThan(control.dailyAllowance - 3);
    });

    it('a user who SET the wallet and then let the biller take it negative is known: the cash cap applies', () => {
        const setRow: SafeToSpendTxn = { amount: 0.01, category: 'Initial Setup', created_at: new Date(2026, 8, 1), description: 'Wallet balance' };
        const inputs = buildSafeToSpendInputs({ ...rows({ transactions: [setRow, gymRow()] }) });
        expect(inputs.liquidCash).toBe(-30);
        const r = computeSafeToSpend(inputs, NOW);
        expect(r.limitingConstraint).toBe('cash');
        expect(r.safeToSpend).toBe(0);
    });
});

describe('7 — tomorrow projection recomputes the cash hold from tomorrow\'s basis', () => {
    const profile: SafeToSpendProfile = {
        monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1, next_payday: '2026-10-01', working_days_only: false,
    };
    const goal: ReservableGoal = {
        id: 'g1', name: 'Trip', target_amount: 3650, current_amount: 0, target_date: '2027-09-01', priority: 'high', is_shared: false,
    };
    const day = (k: number, h = 12) => new Date(2026, 8, 1 + k, h);

    it.each([0, 20, 60, 150])('linked account, £%i spent today: the projection equals tomorrow\'s own derivation', (linkedToday) => {
        const txns: SafeToSpendTxn[] = [
            { amount: -25, category: 'Food', created_at: day(3), bank_account_id: 'acc' },
            ...(linkedToday > 0 ? [{ amount: -linkedToday, category: 'Food', created_at: day(10, 10), bank_account_id: 'acc' } as SafeToSpendTxn] : []),
        ];
        const common = {
            profile, transactions: txns, totalLocked: 0, walletBalance: 0, homeCurrency: 'GBP',
            goals: [goal], goalContributions: [], liquidCash: 400, hasLinkedCashAccount: true,
        };
        const today = deriveSafeToSpend({ ...common, now: day(10, 18) });
        expect(today.cashGoalHold).toBeGreaterThan(0);
        const tomorrow = deriveSafeToSpend({ ...common, now: day(11, 9) });
        expect(today.projectedTomorrowAllowance).not.toBeNull();
        expect(today.projectedTomorrowAllowance as number).toBeCloseTo(tomorrow.dailyAllowance, 6);
    });
});
