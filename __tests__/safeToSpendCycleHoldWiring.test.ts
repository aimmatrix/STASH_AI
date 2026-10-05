// Wiring for audit A2 / A4: the loader delivers goal created_at + contributions
// to the engine (cycle hold), and resolves the "wallet has been used" signal so a
// wallet spent to exactly £0 caps the headline.

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

const mockFrom = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { from: (...a: unknown[]) => mockFrom(...a) } }));
jest.mock('../lib/goals', () => ({ fetchGoalPriorityPrefs: jest.fn(async () => new Map()) }));

import { loadGoalReserveInputs, loadGoalContributions } from '../lib/goalReserveLoader';
import { buildSafeToSpendInputs, computeSafeToSpend, resolveWalletKnown } from '../lib/safeToSpendInputs';

/** Awaitable chain that resolves to `result` whatever builder methods are called. */
function chain(result: unknown, spy?: (name: string, args: unknown[]) => void) {
    const c: any = {};
    for (const m of ['select', 'eq', 'in', 'gte', 'lt', 'is', 'limit', 'order']) {
        c[m] = (...args: unknown[]) => { spy?.(m, args); return c; };
    }
    c.then = (res: any, rej: any) => Promise.resolve(result).then(res, rej);
    return c;
}

beforeEach(() => mockFrom.mockReset());

describe('goalReserveLoader — created_at + contributions', () => {
    it('selects created_at and returns own / other contributions and negated withdrawals', async () => {
        const selects: string[] = [];
        mockFrom.mockImplementation((table: string) => {
            if (table === 'goals') return chain({
                data: [{ id: 'g1', name: 'Trip', target_amount: 1000, current_amount: 0, target_date: '2027-01-01', created_at: '2026-09-10T10:00:00Z' }],
                error: null,
            }, (m, a) => { if (m === 'select') selects.push(String(a[0])); });
            if (table === 'goal_contributions') return chain({
                data: [
                    { goal_id: 'g1', contributor_id: 'me', amount: 50, created_at: '2026-09-12T10:00:00Z' },
                    { goal_id: 'g1', contributor_id: 'other', amount: 20, created_at: '2026-09-13T10:00:00Z' },
                ],
                error: null,
            });
            if (table === 'goal_withdrawals') return chain({
                data: [{ goal_id: 'g1', withdrawer_id: 'me', amount: 10, created_at: '2026-09-14T10:00:00Z' }],
                error: null,
            });
            return chain({ data: [], error: null });
        });
        const bundle = await loadGoalReserveInputs('me');
        expect(selects[0]).toMatch(/\bcreated_at\b/);
        expect(bundle.contributions).toEqual([
            { goal_id: 'g1', amount: 50, created_at: '2026-09-12T10:00:00Z', own: true },
            { goal_id: 'g1', amount: 20, created_at: '2026-09-13T10:00:00Z', own: false },
            { goal_id: 'g1', amount: -10, created_at: '2026-09-14T10:00:00Z', own: true },
        ]);
    });

    it('a failed contributions read degrades to null (engine falls back to current remaining), never throws', async () => {
        mockFrom.mockImplementation(() => chain({ data: null, error: { message: 'boom' } }));
        expect(await loadGoalContributions('me', ['g1'])).toBeNull();
        expect(await loadGoalContributions('me', [])).toEqual([]);
    });
});

describe('resolveWalletKnown', () => {
    const client = (result: unknown) => ({ from: jest.fn(() => chain(result)) });

    it('rows in hand count first; a non-zero wallet needs no query; only wallet 0 with no proof queries the ledger', async () => {
        const c = client({ data: [{ id: 't' }], error: null });
        expect(await resolveWalletKnown(c, 'u', { walletBalance: 0, transactions: [{ amount: -3, created_at: '2026-09-01' }] })).toBe(true);
        expect(await resolveWalletKnown(c, 'u', { walletBalance: 40, transactions: [] })).toBe(false);
        expect(c.from).not.toHaveBeenCalled();
        expect(await resolveWalletKnown(c, 'u', { walletBalance: 0, transactions: [] })).toBe(true);
        expect(c.from).toHaveBeenCalledWith('transactions');
        expect(await resolveWalletKnown(client({ data: [], error: null }), 'u', { walletBalance: 0, transactions: [] })).toBe(false);
    });

    it('fails to false (old behaviour) on an error or a throw', async () => {
        expect(await resolveWalletKnown(client({ data: null, error: { message: 'x' } }), 'u', { walletBalance: 0, transactions: [] })).toBe(false);
        const boom = { from: () => { throw new Error('nope'); } };
        expect(await resolveWalletKnown(boom, 'u', { walletBalance: 0, transactions: [] })).toBe(false);
    });
});

describe('buildSafeToSpendInputs — A4 + A2 wiring', () => {
    const NOW = new Date(2026, 8, 10, 12);
    const profile = {
        monthly_income: 2000, monthly_budget: 900, currency_code: 'GBP', pay_frequency: 'monthly',
        pay_day: 1, next_payday: '2026-10-01', working_days_only: false,
        manual_wallet_balance: 0, wallet_balance: 0,
    };
    const base = { profile, transactions: [], subscriptions: [], bankAccounts: [] };

    it('wallet 0 with walletKnown → liquidCash 0 and a capped headline; without it → unknown and uncapped', () => {
        // A LINKED row (not proof of a used manual wallet) so the cycle counts as
        // "logged" — with nothing logged the steady pace is a flat £30 and would
        // mask the cap-vs-uncapped contrast.
        const linked = { ...base, transactions: [{ amount: -5, category: 'Food', bank_account_id: 'acc', created_at: new Date(2026, 8, 9, 9) }] };
        const known = computeSafeToSpend(buildSafeToSpendInputs({ ...linked, walletKnown: true }), NOW);
        const unknown = computeSafeToSpend(buildSafeToSpendInputs(linked), NOW);
        expect(known.safeToSpend).toBe(0);
        expect(unknown.safeToSpend).toBeGreaterThan(30);
    });

    it('a manual row in the window is itself proof of a used wallet', () => {
        const inputs = buildSafeToSpendInputs({ ...base, transactions: [{ amount: -5, category: 'Food', created_at: new Date(2026, 8, 9, 9) }] });
        expect(inputs.liquidCash).toBe(0);
    });

    it('passes goalContributions through so funding a goal leaves the headline unchanged', () => {
        const goal = { id: 'g', target_amount: 3650, current_amount: 0, target_date: '2027-09-01', priority: 'high' as const, is_shared: false };
        const a = computeSafeToSpend(buildSafeToSpendInputs({ ...base, profile: { ...profile, manual_wallet_balance: 5000 }, goals: [goal], goalContributions: [] }), NOW);
        const b = computeSafeToSpend(buildSafeToSpendInputs({
            ...base, profile: { ...profile, manual_wallet_balance: 4500 },
            goals: [{ ...goal, current_amount: 500 }],
            goalContributions: [{ goal_id: 'g', amount: 500, created_at: new Date(2026, 8, 10, 9) }],
        }), NOW);
        expect(b.dailyAllowance).toBeCloseTo(a.dailyAllowance, 8);
    });
});
