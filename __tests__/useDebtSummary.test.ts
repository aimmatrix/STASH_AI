/**
 * __tests__/useDebtSummary.test.ts
 *
 * The /debts screen builds its own DebtSummary rather than mounting the
 * ~1,700-line dashboard hook. That means two pieces of code now compute the
 * same money figures, so the numbers a user reads on the pushed screen have to
 * match the dashboard tile exactly. These pin the parts that would diverge
 * silently: the weighted APR, the paid-off history (payments are stored
 * NEGATIVE), the overdraft account filter, and the fail-closed error paths —
 * a half-loaded summary is worse than a spinner, because it reads as fact.
 */

const mockPots: { rows: Record<string, unknown>[]; error: Error | null } = { rows: [], error: null };
const mockTx: { rows: Record<string, unknown>[]; error: Error | null } = { rows: [], error: null };
const mockBanks: { rows: Record<string, unknown>[]; error: Error | null } = { rows: [], error: null };
const mockSelects: Record<string, string> = {};

jest.mock('../lib/supabase', () => ({
    supabase: {
        from: (table: string) => {
            const source = table === 'pots' ? mockPots : table === 'transactions' ? mockTx : mockBanks;
            const builder: Record<string, unknown> = {
                select: (columns: string) => {
                    mockSelects[table] = columns;
                    return builder;
                },
                // The hook chains .eq() twice on pots/bank_accounts and once on
                // transactions, so every .eq() must be both chainable and awaitable.
                eq: () => Object.assign(
                    Promise.resolve({ data: source.rows, error: source.error }),
                    builder,
                ),
            };
            return builder;
        },
    },
}));

const mockUser: { value: { id: string } | null } = { value: { id: 'user-1' } };
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser.value }) }));

import { renderHook, waitFor } from '@testing-library/react-native';
import { useDebtSummary } from '../hooks/useDebtSummary';

const pot = (over: Record<string, unknown> = {}) => ({
    id: 'p1',
    name: 'Barclaycard',
    amount_locked: 1000,
    interest_rate: 20,
    minimum_payment: 25,
    strategy: 'avalanche',
    ...over,
});

beforeEach(() => {
    mockPots.rows = [];
    mockPots.error = null;
    mockTx.rows = [];
    mockTx.error = null;
    mockBanks.rows = [];
    mockBanks.error = null;
    mockUser.value = { id: 'user-1' };
});

async function load() {
    const hook = renderHook(() => useDebtSummary('GBP'));
    await waitFor(() => expect(hook.result.current.loading).toBe(false));
    return hook;
}

describe('useDebtSummary totals', () => {
    it('weights the average APR by balance, not by debt count', async () => {
        mockPots.rows = [
            pot({ id: 'a', amount_locked: 9000, interest_rate: 10 }),
            pot({ id: 'b', amount_locked: 1000, interest_rate: 30 }),
        ];
        const { result } = await load();
        // A plain mean would read 20%. The big cheap balance dominates.
        expect(result.current.summary?.weightedAvgApr).toBeCloseTo(12, 5);
        expect(result.current.summary?.totalDebt).toBe(10000);
        expect(result.current.summary?.totalMinimums).toBe(50);
    });

    it('leaves the average APR null rather than dividing by zero', async () => {
        mockPots.rows = [pot({ amount_locked: 0, minimum_payment: 0 })];
        const { result } = await load();
        expect(result.current.summary?.weightedAvgApr).toBeNull();
    });

    it('orders debts by APR so the list opens on the most expensive', async () => {
        mockPots.rows = [
            pot({ id: 'cheap', interest_rate: 5 }),
            pot({ id: 'dear', interest_rate: 39.9 }),
        ];
        const { result } = await load();
        expect(result.current.summary?.debts.map(d => d.id)).toEqual(['dear', 'cheap']);
    });

    it('treats a nameless pot as "Debt" instead of rendering a blank row', async () => {
        mockPots.rows = [pot({ name: null })];
        const { result } = await load();
        expect(result.current.summary?.debts[0].name).toBe('Debt');
    });
});

describe('useDebtSummary paid-off history', () => {
    it('counts negative payment rows and ignores a stray positive one', async () => {
        mockTx.rows = [
            { amount: -100, created_at: '2020-01-01T00:00:00.000Z' },
            { amount: -50, created_at: '2020-02-01T00:00:00.000Z' },
            // A refund/correction must never SUBTRACT from progress.
            { amount: 25, created_at: '2020-03-01T00:00:00.000Z' },
            { amount: null, created_at: '2020-04-01T00:00:00.000Z' },
        ];
        const { result } = await load();
        expect(result.current.summary?.totalPaidOff).toBe(150);
    });

    it('counts this month separately from all time', async () => {
        const thisMonth = new Date();
        thisMonth.setDate(2);
        mockTx.rows = [
            { amount: -40, created_at: '2019-05-05T00:00:00.000Z' },
            { amount: -60, created_at: thisMonth.toISOString() },
        ];
        const { result } = await load();
        expect(result.current.summary?.totalPaidOff).toBe(100);
        expect(result.current.summary?.paidThisMonth).toBe(60);
    });
});

describe('useDebtSummary overdraft', () => {
    it('only summarises current accounts, never savings or cards', async () => {
        mockBanks.rows = [
            { account_type: 'TRANSACTION', balance_minor: -50000, currency: 'GBP', overdraft_minor: 100000, apr: 39.9 },
            { account_type: 'SAVINGS', balance_minor: -20000, currency: 'GBP', overdraft_minor: 0, apr: 0 },
            { account_type: 'CREDIT_CARD', balance_minor: -30000, currency: 'GBP', overdraft_minor: 0, apr: 24 },
        ];
        const { result } = await load();
        expect(result.current.summary?.overdraftCost?.totalOverdrawnMinor).toBe(50000);
    });

    it('carries each overdrawn account\'s id and name so the tile can open it', async () => {
        mockBanks.rows = [
            { id: 'acc-a', account_name: 'Monzo', account_type: 'TRANSACTION', balance_minor: -50000, currency: 'GBP', overdraft_minor: 100000, apr: 39.9 },
            { id: 'acc-b', account_name: 'Barclays', account_type: 'TRANSACTION', balance_minor: -20000, currency: 'GBP', overdraft_minor: null, apr: null },
            { id: 'acc-c', account_name: 'Cash ISA', account_type: 'SAVINGS', balance_minor: -20000, currency: 'GBP', overdraft_minor: 0, apr: 0 },
        ];
        const { result } = await load();
        // The query has to ask for both columns, or every row arrives id-less.
        expect(mockSelects.bank_accounts).toMatch(/\bid\b/);
        expect(mockSelects.bank_accounts).toMatch(/\baccount_name\b/);
        // Rate-unknown first; the savings row is not an overdraft.
        expect(result.current.summary?.overdraftCost?.accounts).toEqual([
            { id: 'acc-b', name: 'Barclays', overdrawnMinor: 20000, rateKnown: false },
            { id: 'acc-a', name: 'Monzo', overdrawnMinor: 50000, rateKnown: true },
        ]);
    });

    it('reports no overdraft when every current account is in credit', async () => {
        mockBanks.rows = [
            { account_type: 'TRANSACTION', balance_minor: 12000, currency: 'GBP', overdraft_minor: 100000, apr: 39.9 },
        ];
        const { result } = await load();
        expect(result.current.summary?.overdraftCost?.totalOverdrawnMinor ?? 0).toBe(0);
    });
});

describe('useDebtSummary failure handling', () => {
    it.each([
        ['pots', () => { mockPots.error = new Error('permission denied'); }],
        ['transactions', () => { mockTx.error = new Error('permission denied'); }],
        ['bank_accounts', () => { mockBanks.error = new Error('permission denied'); }],
    ])('fails closed when the %s query errors', async (_table, breakIt) => {
        mockPots.rows = [pot()];
        breakIt();
        const { result } = await load();
        // No summary means the screen shows an error, not "nothing tracked yet".
        expect(result.current.summary).toBeNull();
        expect(result.current.error).toBeTruthy();
    });

    it('returns nothing for a signed-out viewer instead of the last account data', async () => {
        mockUser.value = null;
        const { result } = await load();
        expect(result.current.summary).toBeNull();
        expect(result.current.error).toBeNull();
    });
});
