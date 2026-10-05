/**
 * loadGoalReserveInputs carries profiles.sts_reserve_basis through as
 * `reserveForTargets`: only an explicit false opts out; a missing column, null or
 * a failed read all mean "reserve" (same rule as cashflow-summary).
 */
const mockGoals = jest.fn();
const mockProfile = jest.fn();

jest.mock('../lib/supabase', () => ({
    supabase: {
        from: (table: string) => {
            if (table === 'goals') {
                const chain: Record<string, unknown> = {};
                chain.select = () => chain;
                chain.is = () => mockGoals();
                return chain;
            }
            // profiles
            const chain: Record<string, unknown> = {};
            chain.select = () => chain;
            chain.eq = () => chain;
            chain.maybeSingle = () => mockProfile();
            return chain;
        },
    },
}));
jest.mock('../lib/goals', () => ({
    fetchGoalPriorityPrefs: jest.fn().mockResolvedValue(new Map()),
}));

import { loadGoalReserveInputs } from '../lib/goalReserveLoader';
import { buildTargetReserveNotice } from '../lib/targetReserveNotice';

beforeEach(() => {
    jest.clearAllMocks();
    mockGoals.mockResolvedValue({ data: [{ id: 'g1' }], error: null });
});

describe('loadGoalReserveInputs — reserveForTargets', () => {
    it('is false only when sts_reserve_basis is explicitly false', async () => {
        mockProfile.mockResolvedValue({ data: { sts_reserve_basis: false }, error: null });
        const r = await loadGoalReserveInputs('u1');
        expect(r.reserveForTargets).toBe(false);
        expect(r.goals).toHaveLength(1); // goals still returned
    });

    it.each([
        ['true', { data: { sts_reserve_basis: true }, error: null }],
        ['null', { data: { sts_reserve_basis: null }, error: null }],
        ['no row', { data: null, error: null }],
        ['missing column', { data: null, error: { code: '42703', message: 'column sts_reserve_basis does not exist' } }],
    ])('reserves when the value is %s', async (_label, result) => {
        mockProfile.mockResolvedValue(result);
        expect((await loadGoalReserveInputs('u1')).reserveForTargets).toBe(true);
    });

    it('reserves when the read throws', async () => {
        mockProfile.mockRejectedValue(new Error('offline'));
        expect((await loadGoalReserveInputs('u1')).reserveForTargets).toBe(true);
    });

    it('fails open with reserve on (and no goals) when the goals read fails and the profile says nothing', async () => {
        mockGoals.mockResolvedValue({ data: null, error: { code: 'X', message: 'boom' } });
        mockProfile.mockResolvedValue({ data: { sts_reserve_basis: true }, error: null });
        const r = await loadGoalReserveInputs('u1');
        expect(r.goals).toEqual([]);
        expect(r.reserveForTargets).toBe(true);
    });

    describe('regression: the opt-out survives a failed goals read', () => {
        const optedOut = { data: { sts_reserve_basis: false }, error: null };
        const noticeInputs = (reserveForTargets: boolean) => ({
            goal: {
                id: 'g1', name: 'Festival', target_amount: 900, current_amount: 0,
                target_date: '2026-08-28', is_shared: false, currency_code: 'GBP',
            },
            priority: 'high' as const,
            allowancePerDay: 100,
            now: new Date(2026, 6, 29, 12),
            homeCurrency: 'GBP',
            reserveForTargets,
            formatMoney: (n: number) => `£${n.toFixed(2)}`,
            formatDate: (iso: string) => iso,
        });

        it.each([
            ['an error result', () => mockGoals.mockResolvedValue({ data: null, error: { code: 'X', message: 'boom' } })],
            ['a thrown error (timeout)', () => mockGoals.mockRejectedValue(new Error('timeout'))],
            ['no data', () => mockGoals.mockResolvedValue({ data: null, error: null })],
        ])('goals fail with %s but the profile says opted out', async (_label, fail) => {
            fail();
            mockProfile.mockResolvedValue(optedOut);
            const r = await loadGoalReserveInputs('u1');
            expect(r.goals).toEqual([]);
            expect(r.reserveForTargets).toBe(false);
            // ...and the creation notice built from it says nothing.
            expect(buildTargetReserveNotice(noticeInputs(r.reserveForTargets))).toBeNull();
        });
    });
});
