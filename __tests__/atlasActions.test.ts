import { normalizeAtlasActions } from '../lib/atlasActions';

jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/subscription', () => ({
    canCreatePot: jest.fn(),
    canCreateGoal: jest.fn(),
}));
jest.mock('../lib/wallet', () => ({
    getManualWalletBalance: jest.fn(),
    moveMoneyToPot: jest.fn(),
}));
jest.mock('../lib/goals', () => ({ emitGoalsChanged: jest.fn() }));

describe('normalizeAtlasActions', () => {
    it('returns [] for non-arrays and garbage', () => {
        expect(normalizeAtlasActions(undefined)).toEqual([]);
        expect(normalizeAtlasActions(null)).toEqual([]);
        expect(normalizeAtlasActions('create_pot')).toEqual([]);
        expect(normalizeAtlasActions({ type: 'create_pot' })).toEqual([]);
        expect(normalizeAtlasActions([null, 42, 'x', {}])).toEqual([]);
    });

    it('accepts a valid create_pot and rounds the amount', () => {
        expect(
            normalizeAtlasActions([{ type: 'create_pot', name: '  Holiday  fund ', amount: 50.129 }]),
        ).toEqual([{ type: 'create_pot', name: 'Holiday fund', amount: 50.13 }]);
    });

    it('allows amount 0 pots but rejects negative/absurd/missing amounts', () => {
        expect(normalizeAtlasActions([{ type: 'create_pot', name: 'A', amount: 0 }])).toHaveLength(1);
        expect(normalizeAtlasActions([{ type: 'create_pot', name: 'A', amount: -5 }])).toEqual([]);
        expect(normalizeAtlasActions([{ type: 'create_pot', name: 'A', amount: 2_000_000 }])).toEqual([]);
        expect(normalizeAtlasActions([{ type: 'create_pot', name: 'A', amount: '50' }])).toEqual([]);
        expect(normalizeAtlasActions([{ type: 'create_pot', name: 'A', amount: NaN }])).toEqual([]);
    });

    it('accepts a valid create_goal, defaults emoji, requires positive target', () => {
        const [goal] = normalizeAtlasActions([
            { type: 'create_goal', name: 'New laptop', target_amount: 1200 },
        ]) as any[];
        expect(goal).toEqual({
            type: 'create_goal',
            name: 'New laptop',
            emoji: '🎯',
            target_amount: 1200,
            target_date: null,
        });
        expect(
            normalizeAtlasActions([{ type: 'create_goal', name: 'X', target_amount: 0 }]),
        ).toEqual([]);
    });

    it('keeps only future ISO target dates', () => {
        const future = new Date(Date.now() + 90 * 86400_000).toISOString().slice(0, 10);
        const [goal] = normalizeAtlasActions([
            { type: 'create_goal', name: 'Trip', target_amount: 500, target_date: future },
        ]) as any[];
        expect(goal.target_date).toBe(future);

        for (const bad of ['2020-01-01', 'next month', '2026/12/01', 12]) {
            const [g] = normalizeAtlasActions([
                { type: 'create_goal', name: 'Trip', target_amount: 500, target_date: bad },
            ]) as any[];
            expect(g.target_date).toBeNull();
        }
    });

    it('canonicalizes set_budget categories and drops unknown/invalid entries', () => {
        const [action] = normalizeAtlasActions([
            {
                type: 'set_budget',
                limits: { Groceries: 200, Transport: 80.505, '': 10, Food: -5 },
            },
        ]) as any[];
        expect(action.type).toBe('set_budget');
        // "Groceries" canonicalizes onto Food; the later explicit negative Food is dropped.
        expect(action.limits).toEqual({ Food: 200, Transport: 80.51 });
    });

    it('drops a set_budget whose limits all fail validation', () => {
        expect(
            normalizeAtlasActions([{ type: 'set_budget', limits: { Food: -1 } }]),
        ).toEqual([]);
        expect(normalizeAtlasActions([{ type: 'set_budget', limits: {} }])).toEqual([]);
    });

    it('caps at 3 actions per reply', () => {
        const pot = { type: 'create_pot', name: 'P', amount: 1 };
        expect(normalizeAtlasActions([pot, pot, pot, pot, pot])).toHaveLength(3);
    });
});
