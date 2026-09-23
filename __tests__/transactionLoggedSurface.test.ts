/**
 * Analytics.transactionLogged's optional `surface`: where an expense was
 * logged from (Quick Expense, Siri, dictation, an Atlas card). It must:
 *   - ride on the event only when given (old call sites send no surface key),
 *   - never send the exact amount (only a band), with or without a surface,
 *   - produce exactly what lib/afterExpenseLogged.ts's trackTransactionLogged
 *     sends, so either can be used for the same event,
 *   - accept every ExpenseLogSurface (compile-time check below).
 */
jest.mock('../lib/posthog', () => ({
    posthog: { capture: jest.fn(), identify: jest.fn(), reset: jest.fn() },
}));
// afterExpenseLogged's side-effect modules: only its event builder runs here.
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn() }));
jest.mock('../lib/merchantCategoryCache', () => ({ cacheCategory: jest.fn() }));
jest.mock('../lib/notificationService', () => ({ cancelDailyCheckInReminder: jest.fn() }));
jest.mock('../lib/recentMerchants', () => ({ rememberRecentMerchant: jest.fn() }));
jest.mock('../lib/referral', () => ({ claimReferrerRewardOnce: jest.fn() }));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundup: jest.fn() }));
jest.mock('../lib/solonTrigger', () => ({ evaluateTransactionForSolon: jest.fn() }));

import { Analytics, type TransactionLogSurface } from '../lib/analytics';
import { trackTransactionLogged, type ExpenseLogSurface } from '../lib/afterExpenseLogged';

const { posthog } = require('../lib/posthog') as { posthog: { capture: jest.Mock } };

// Compile-time: every surface afterExpenseLogged stamps is one transactionLogged accepts.
const everyExpenseSurface: Record<ExpenseLogSurface, TransactionLogSurface> = {
    siri: 'siri',
    dictation: 'dictation',
    atlas_proposal: 'atlas_proposal',
    atlas_affordability: 'atlas_affordability',
};

function lastEvent(): [string, Record<string, unknown>] {
    const [event, props] = posthog.capture.mock.calls[posthog.capture.mock.calls.length - 1];
    const { feature: _f, feature_area: _a, ...rest } = props as Record<string, unknown>;
    return [event, rest];
}

beforeEach(() => posthog.capture.mockClear());

it('stamps the surface when one is given, and still bands the amount', () => {
    Analytics.transactionLogged({ category: 'Food', amount: 12.5, currency: '£', surface: 'quick_expense' });
    const [event, props] = lastEvent();
    expect(event).toBe('transaction_logged');
    expect(props).toEqual({ category: 'Food', amount_band: '10-50', currency: '£', surface: 'quick_expense' });
    expect(Object.values(props)).not.toContain(12.5);
});

it('sends no surface key at all when the call site passes none', () => {
    Analytics.transactionLogged({ category: 'Food', amount: 12.5, currency: '£' });
    const [, props] = lastEvent();
    expect(props).toEqual({ category: 'Food', amount_band: '10-50', currency: '£' });
    expect(props).not.toHaveProperty('surface');
});

it.each(Object.keys(everyExpenseSurface) as ExpenseLogSurface[])(
    'matches afterExpenseLogged.trackTransactionLogged exactly for %s',
    (surface) => {
        trackTransactionLogged({ category: 'Transport', amount: 3, currency: 'NGN', surface });
        const [, fromShared] = lastEvent();
        Analytics.transactionLogged({ category: 'Transport', amount: 3, currency: 'NGN', surface: everyExpenseSurface[surface] });
        const [, fromAnalytics] = lastEvent();
        expect(fromAnalytics).toEqual(fromShared);

        trackTransactionLogged({ category: 'Transport', amount: 3, surface });
        const [, sharedNoCurrency] = lastEvent();
        Analytics.transactionLogged({ category: 'Transport', amount: 3, surface });
        expect(lastEvent()[1]).toEqual(sharedNoCurrency);
    },
);
