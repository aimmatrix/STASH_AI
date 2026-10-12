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

// Schema 2 (final_design.md §A.4, §C13): a category outside constants/Categories.ts
// (a custom or model-made one can be the merchant itself) ships as 'Other'.
it('clamps a category that is not one of CATEGORY_NAMES to Other', () => {
    Analytics.transactionLogged({ category: 'MyCustomCat', amount: 7, currency: '£' });
    expect(lastEvent()[1]).toEqual({ category: 'Other', amount_band: '<10', currency: '£' });
    Analytics.transactionLogged({ category: 'Tesco Express Leeds', amount: 7 });
    expect(lastEvent()[1].category).toBe('Other');
    Analytics.transactionLogged({ category: 'Transport', amount: 7 });
    expect(lastEvent()[1].category).toBe('Transport');
});

it('spreads the schema-2 extras after the legacy props; currency_iso is ISO, undefined keys are not sent', () => {
    const journeyId = '3f2b8c1e-9d4a-4b7e-8a1c-0123456789ab';
    Analytics.transactionLogged(
        { category: 'Food', amount: 12.5, currency: '£', surface: 'quick_expense', entry: 'home', named: true },
        { journey_id: journeyId, direction: 'expense', currency_iso: '£', persistence: 'local_queued' },
    );
    const [event, props] = lastEvent();
    expect(event).toBe('transaction_logged');
    expect(props).toEqual({
        category: 'Food',
        amount_band: '10-50',
        currency: '£',
        surface: 'quick_expense',
        entry: 'home',
        named: true,
        journey_id: journeyId,
        direction: 'expense',
        currency_iso: 'GBP',
        persistence: 'local_queued',
    });
    // The legacy props keep their place and meaning; the extras come after them.
    expect(Object.keys(props).slice(0, 6)).toEqual(['category', 'amount_band', 'currency', 'surface', 'entry', 'named']);

    Analytics.transactionLogged({ category: 'Food', amount: 3 }, { journey_id: undefined, currency_iso: 'not a code', direction: 'income' });
    expect(lastEvent()[1]).toEqual({ category: 'Food', amount_band: '<10', currency: null, direction: 'income' });
});
