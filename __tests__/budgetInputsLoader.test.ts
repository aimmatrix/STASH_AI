/**
 * __tests__/budgetInputsLoader.test.ts
 *
 * lib/budgetInputs loadBudgetBuildInputs against a fake Supabase client: what
 * it reads, what it drops, what fails closed. Review 2026-10-30
 * (docs/reviews/build-from-spending-review-and-proposal-2026-10-30.md).
 */

import { BUDGET_TXN_COLUMNS, loadBudgetBuildInputs } from '../lib/budgetInputs';
import { CommitmentSourcesReadError } from '../lib/commitmentInventory';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

const NOW = new Date(2026, 9, 30, 12, 0, 0);

interface Call { table: string; ops: [string, unknown[]][] }

/** A chainable fake of the client: every table returns `tables[name]` (or an error). */
function fakeClient(tables: Record<string, { data?: unknown; error?: { message: string; code?: string } | null; pages?: unknown[][] }>) {
    const calls: Call[] = [];
    const client = {
        from(table: string) {
            const call: Call = { table, ops: [] };
            calls.push(call);
            const spec = tables[table] ?? { data: [] };
            const result = () => {
                if (spec.pages) {
                    const range = call.ops.find(([op]) => op === 'range')?.[1] as [number, number] | undefined;
                    const page = range ? Math.floor(range[0] / 1000) : 0;
                    return Promise.resolve({ data: spec.pages[page] ?? [], error: null });
                }
                return Promise.resolve({ data: spec.error ? null : spec.data ?? [], error: spec.error ?? null });
            };
            const q: Record<string, unknown> = {};
            for (const op of ['select', 'eq', 'gte', 'lte', 'order', 'range', 'or', 'is']) {
                q[op] = (...args: unknown[]) => { call.ops.push([op, args]); return q; };
            }
            q.maybeSingle = () => result();
            q.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => result().then(resolve, reject);
            return q;
        },
    };
    return { client, calls };
}

const row = (id: string, over: Record<string, unknown> = {}) => ({
    id, amount: -10, category: 'Food', merchant: 'Grocer', description: null, created_at: '2026-09-10T12:00:00.000Z',
    type: 'expense', is_one_off: false, is_verified: true, bank_account_id: null, currency_code: 'GBP', exclude_from_budget: false, is_sample: false, ...over,
});

const baseTables = () => ({
    profiles: { data: { next_payday: '2026-11-25', pay_day: 25, working_days_only: false, pay_frequency: 'monthly', manual_wallet_balance: 420, wallet_balance: 420 } },
    subscriptions: { data: [
        { id: 's1', name: 'Streaming', merchant: 'Streaming', amount: 20, cycle: 'monthly', next_billing_date: '2026-11-08', is_active: true, is_sample: false, currency_code: 'EUR', category: 'Subscriptions' },
    ] },
    bank_accounts: { data: [{ account_type: 'TRANSACTION', balance_minor: 158000, currency: 'GBP' }] },
    recurring_payments: { data: [] },
    obligations: { data: [{ id: 'o1', name: 'Rent', total_amount: 900, currency_code: 'GBP', frequency: 'monthly', next_due_date: '2026-11-01', is_active: true, associated_pot_id: null }] },
    pots: { data: [] },
    planned_cashflows: { data: [] },
    transactions: { data: [
        row('keep'),
        row('sample', { is_sample: true }),
        row('foreign', { bank_account_id: 'b1', currency_code: 'EUR' }),
        row('unreviewed', { bank_account_id: 'b1', is_verified: false }),
        row('imported-before-signup', { created_at: '2026-02-03T12:00:00.000Z' }),
    ] },
});

describe('loadBudgetBuildInputs', () => {
    it('reads every bill table, twelve months of history with no sign-up cutoff, the balance and the payday', async () => {
        const { client, calls } = fakeClient(baseTables());
        const getRate = jest.fn(async () => 0.86);
        const inputs = await loadBudgetBuildInputs(client, 'u1', { now: NOW, homeCurrency: 'gbp', getRate });

        expect(new Set(calls.map(c => c.table))).toEqual(new Set([
            'profiles', 'subscriptions', 'bank_accounts', 'recurring_payments', 'obligations', 'pots', 'planned_cashflows', 'transactions',
        ]));
        const txn = calls.find(c => c.table === 'transactions')!;
        expect(txn.ops).toEqual(expect.arrayContaining([
            ['select', [BUDGET_TXN_COLUMNS]],
            ['eq', ['user_id', 'u1']],
            // 1 Oct 2025: twelve calendar months, whenever the account was created.
            ['gte', ['created_at', '2025-10-01T00:00:00.000Z']],
            // Newest first, so a history too big to read whole loses its oldest rows.
            ['order', ['created_at', { ascending: false }]],
            ['range', [0, 999]],
        ]));
        // Subscriptions read the way safe-to-spend does (active + a BNPL plan just finishing), with their category.
        const subs = calls.find(c => c.table === 'subscriptions')!;
        expect(subs.ops.find(([op]) => op === 'or')).toBeDefined();
        expect(String(subs.ops.find(([op]) => op === 'select')?.[1][0])).toContain('category');

        // Returned oldest first.
        expect(inputs.transactions.map(t => t.id)).toEqual(['imported-before-signup', 'keep']);
        expect(inputs.homeCurrency).toBe('GBP');
        expect(getRate).toHaveBeenCalledWith('EUR', 'GBP');
        expect(inputs.rates.get('EUR')).toBe(0.86);
        expect(inputs.ratesCheckedAt).toBe(NOW.toISOString());
        // £420 wallet (positive, so known) + £1,580 linked current account.
        expect(inputs.cash).toBe(2000);
        expect(inputs.payday).toBe('2026-11-25');
    });

    it('pages through busy histories in a fixed order', async () => {
        const tables = baseTables();
        const first = Array.from({ length: 1000 }, (_, i) => row(`a${i}`));
        (tables as Record<string, unknown>).transactions = { pages: [first, [row('b0')]] };
        const { client, calls } = fakeClient(tables);
        const inputs = await loadBudgetBuildInputs(client, 'u1', { now: NOW, homeCurrency: 'GBP', getRate: async () => 1 });
        expect(inputs.transactions).toHaveLength(1001);
        expect(calls.filter(c => c.table === 'transactions').map(c => c.ops.find(([op]) => op === 'range')?.[1])).toEqual([[0, 999], [1000, 1999]]);
    });

    it('a history too big to read whole keeps its newest rows and starts where the read stopped', async () => {
        const tables = baseTables();
        const page = (n: number) => Array.from({ length: 1000 }, (_, i) => row(`p${n}-${i}`, {
            created_at: new Date(Date.UTC(2026, 9, 29) - (n * 1000 + i) * 60_000).toISOString(),
        }));
        (tables as Record<string, unknown>).transactions = { pages: Array.from({ length: 101 }, (_, n) => page(n)) };
        const { client, calls } = fakeClient(tables);
        const inputs = await loadBudgetBuildInputs(client, 'u1', { now: NOW, homeCurrency: 'GBP', getRate: async () => 1 });
        expect(calls.filter(c => c.table === 'transactions')).toHaveLength(100);
        expect(inputs.transactions).toHaveLength(100_000);
        expect(inputs.transactions[0].id).toBe('p99-999');
        expect(inputs.historyStart).toBe(inputs.transactions[0].created_at);
    });

    it('Rebalance can skip the balance reads', async () => {
        const { client, calls } = fakeClient(baseTables());
        const inputs = await loadBudgetBuildInputs(client, 'u1', { now: NOW, homeCurrency: 'GBP', getRate: async () => 1, cash: false });
        expect(calls.some(c => c.table === 'bank_accounts')).toBe(false);
        expect(inputs.cash).toBeNull();
        expect(inputs.payday).toBe('2026-11-25');
    });

    it('fails closed when a bill table cannot be read', async () => {
        const tables = baseTables();
        (tables as Record<string, unknown>).obligations = { error: { message: 'timeout' } };
        const { client } = fakeClient(tables);
        await expect(loadBudgetBuildInputs(client, 'u1', { now: NOW, homeCurrency: 'GBP', getRate: async () => 1 }))
            .rejects.toBeInstanceOf(CommitmentSourcesReadError);
    });

    it('fails closed when subscriptions cannot be read', async () => {
        const tables = baseTables();
        (tables as Record<string, unknown>).subscriptions = { error: { message: 'timeout' } };
        const { client } = fakeClient(tables);
        await expect(loadBudgetBuildInputs(client, 'u1', { now: NOW, homeCurrency: 'GBP', getRate: async () => 1 }))
            .rejects.toBeInstanceOf(CommitmentSourcesReadError);
    });

    it('a missing rate is simply absent (the planner names the bill), and an unreadable balance or profile is unknown, not £0', async () => {
        const tables = baseTables();
        (tables as Record<string, unknown>).bank_accounts = { error: { message: 'offline' } };
        (tables as Record<string, unknown>).profiles = { error: { message: 'offline' } };
        const { client } = fakeClient(tables);
        const inputs = await loadBudgetBuildInputs(client, 'u1', { now: NOW, homeCurrency: 'GBP', getRate: async () => null });
        expect(inputs.rates.size).toBe(0);
        expect(inputs.cash).toBeNull();
        expect(inputs.payday).toBeNull();
    });
});
