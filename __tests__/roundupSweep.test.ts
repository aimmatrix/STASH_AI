/**
 * __tests__/roundupSweep.test.ts
 *
 * Unit tests for lib/roundupSweep.ts — the shared round-up sweep now used by
 * EVERY manual expense surface (Quick Expense, the Add Transaction sheet, and
 * the screenshot scanner).
 *
 * Guards the two bugs this helper fixed:
 *   1. The rule is fetched FRESH on every call — the old per-surface hook cached
 *      the rule at component mount (app launch), so a rule created mid-session
 *      stayed invisible until restart and the sweep silently never fired.
 *   2. The decision logic (flag / rule / category / threshold / whole-multiple)
 *      is identical everywhere instead of living in one surface only.
 *
 * Native + heavy deps are mocked so only roundupSweep.ts's own logic runs;
 * computeRoundup (pure) is exercised for real.
 */

jest.mock('react-native', () => ({
    DeviceEventEmitter: { emit: jest.fn() },
}));

jest.mock('../constants/featureFlags', () => ({ FEATURE_FLAGS: { roundups: true } }));
jest.mock('../lib/autoSaveRules', () => ({ getRoundupRule: jest.fn() }));
jest.mock('../lib/wallet', () => ({ moveMoneyToPot: jest.fn() }));
jest.mock('../lib/analytics', () => ({ Analytics: { roundupSwept: jest.fn() } }));
jest.mock('../lib/transactionFilters', () => ({
    INTERNAL_TRANSFER_CATEGORIES: new Set(['Manual Stash', 'Goal']),
}));
jest.mock('../lib/supabase', () => ({
    supabase: {
        from: jest.fn(() => ({
            select: () => ({
                eq: () => ({ maybeSingle: async () => ({ data: { name: 'Savings' } }) }),
            }),
        })),
    },
}));

const { getRoundupRule } = require('../lib/autoSaveRules') as { getRoundupRule: jest.Mock };
const { moveMoneyToPot } = require('../lib/wallet') as { moveMoneyToPot: jest.Mock };
const { Analytics } = require('../lib/analytics') as { Analytics: { roundupSwept: jest.Mock } };
const { DeviceEventEmitter } = require('react-native') as { DeviceEventEmitter: { emit: jest.Mock } };

import { maybeSweepRoundup, maybeSweepRoundupBatch } from '../lib/roundupSweep';

const USER = 'user-1';
const POT = 'pot-1';
const enabledRule = { enabled: true, destinationPotId: POT, roundTo: 1, minExpense: 1 };

beforeEach(() => {
    jest.clearAllMocks();
    moveMoneyToPot.mockResolvedValue({ success: true });
});

describe('maybeSweepRoundup (single expense)', () => {
    test('sweeps spare change into the pot when a rule is enabled (£1.75 → £0.25)', async () => {
        getRoundupRule.mockResolvedValue(enabledRule);
        const out = await maybeSweepRoundup(USER, 1.75, 'Transport');
        expect(out).toEqual({ swept: 0.25, potId: POT, potName: 'Savings' });
        expect(moveMoneyToPot).toHaveBeenCalledWith(USER, 0.25, POT, 'Savings');
        expect(Analytics.roundupSwept).toHaveBeenCalledWith({ amount: 0.25 });
        expect(DeviceEventEmitter.emit).toHaveBeenCalledWith('roundup:swept', { amount: 0.25, potName: 'Savings' });
    });

    test('fetches the rule FRESH on every call (no stale cache)', async () => {
        getRoundupRule.mockResolvedValue(enabledRule);
        await maybeSweepRoundup(USER, 1.75, 'Transport');
        await maybeSweepRoundup(USER, 2.50, 'Food');
        expect(getRoundupRule).toHaveBeenCalledTimes(2);
    });

    test('skips an expense below min_expense (£0.60, min £1)', async () => {
        getRoundupRule.mockResolvedValue(enabledRule);
        expect(await maybeSweepRoundup(USER, 0.60, 'Transport')).toBeNull();
        expect(moveMoneyToPot).not.toHaveBeenCalled();
    });

    test('skips a whole-pound expense (no spare change)', async () => {
        getRoundupRule.mockResolvedValue(enabledRule);
        expect(await maybeSweepRoundup(USER, 4.00, 'Transport')).toBeNull();
        expect(moveMoneyToPot).not.toHaveBeenCalled();
    });

    test('skips internal-transfer categories before even fetching the rule', async () => {
        getRoundupRule.mockResolvedValue(enabledRule);
        expect(await maybeSweepRoundup(USER, 3.40, 'Manual Stash')).toBeNull();
        expect(getRoundupRule).not.toHaveBeenCalled();
        expect(moveMoneyToPot).not.toHaveBeenCalled();
    });

    test('skips when no rule exists', async () => {
        getRoundupRule.mockResolvedValue(null);
        expect(await maybeSweepRoundup(USER, 3.40, 'Transport')).toBeNull();
        expect(moveMoneyToPot).not.toHaveBeenCalled();
    });

    test('skips when the rule is disabled', async () => {
        getRoundupRule.mockResolvedValue({ ...enabledRule, enabled: false });
        expect(await maybeSweepRoundup(USER, 3.40, 'Transport')).toBeNull();
        expect(moveMoneyToPot).not.toHaveBeenCalled();
    });

    test('skips when the rule has no destination pot', async () => {
        getRoundupRule.mockResolvedValue({ ...enabledRule, destinationPotId: null });
        expect(await maybeSweepRoundup(USER, 3.40, 'Transport')).toBeNull();
        expect(moveMoneyToPot).not.toHaveBeenCalled();
    });

    test('returns null (no win recorded) when the transfer fails', async () => {
        getRoundupRule.mockResolvedValue(enabledRule);
        moveMoneyToPot.mockResolvedValue({ success: false, error: 'Insufficient funds in wallet' });
        expect(await maybeSweepRoundup(USER, 3.40, 'Transport')).toBeNull();
        expect(Analytics.roundupSwept).not.toHaveBeenCalled();
        expect(DeviceEventEmitter.emit).not.toHaveBeenCalled();
    });

    test('never throws when the rule fetch rejects', async () => {
        getRoundupRule.mockRejectedValue(new Error('network'));
        await expect(maybeSweepRoundup(USER, 3.40, 'Transport')).resolves.toBeNull();
    });

    test('skips zero / negative amounts', async () => {
        getRoundupRule.mockResolvedValue(enabledRule);
        expect(await maybeSweepRoundup(USER, 0, 'Transport')).toBeNull();
        expect(await maybeSweepRoundup(USER, -5, 'Transport')).toBeNull();
        expect(moveMoneyToPot).not.toHaveBeenCalled();
    });

    test('honours a custom round-to step (£3.40 @ 0.5 → £0.10)', async () => {
        getRoundupRule.mockResolvedValue({ ...enabledRule, roundTo: 0.5, minExpense: 0 });
        const out = await maybeSweepRoundup(USER, 3.40, 'Transport');
        expect(out?.swept).toBeCloseTo(0.10, 5);
        expect(moveMoneyToPot).toHaveBeenCalledWith(USER, out?.swept, POT, 'Savings');
    });
});

describe('maybeSweepRoundupBatch (scanner)', () => {
    test('sums spare change across expense rows into one transfer', async () => {
        getRoundupRule.mockResolvedValue(enabledRule);
        // 1.75 → 0.25, 2.10 → 0.90, 4.00 → 0 (whole), 0.60 → 0 (below min)
        const out = await maybeSweepRoundupBatch(USER, [
            { amount: 1.75, category: 'Transport' },
            { amount: 2.10, category: 'Food' },
            { amount: 4.00, category: 'Shopping' },
            { amount: 0.60, category: 'Food' },
        ]);
        expect(out).toEqual({ swept: 1.15, potId: POT, potName: 'Savings' });
        expect(moveMoneyToPot).toHaveBeenCalledWith(USER, 1.15, POT, 'Savings');
        expect(moveMoneyToPot).toHaveBeenCalledTimes(1);
    });

    test('excludes internal-transfer rows from the batch sum', async () => {
        getRoundupRule.mockResolvedValue(enabledRule);
        const out = await maybeSweepRoundupBatch(USER, [
            { amount: 1.75, category: 'Transport' },   // 0.25
            { amount: 3.40, category: 'Manual Stash' }, // excluded
        ]);
        expect(out).toEqual({ swept: 0.25, potId: POT, potName: 'Savings' });
    });

    test('returns null when nothing in the batch rounds up', async () => {
        getRoundupRule.mockResolvedValue(enabledRule);
        const out = await maybeSweepRoundupBatch(USER, [
            { amount: 4.00, category: 'Food' },
            { amount: 0.50, category: 'Food' },
        ]);
        expect(out).toBeNull();
        expect(moveMoneyToPot).not.toHaveBeenCalled();
    });

    test('returns null for an empty batch without fetching the rule', async () => {
        getRoundupRule.mockResolvedValue(enabledRule);
        expect(await maybeSweepRoundupBatch(USER, [])).toBeNull();
        expect(getRoundupRule).not.toHaveBeenCalled();
    });
});
