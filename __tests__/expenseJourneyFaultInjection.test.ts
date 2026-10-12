/**
 * Analytics must never change a save (final_design.md §D.3, RULE 4). Quick
 * Expense is rendered for an online save, an offline save and a network
 * fallback, each with a fault injected into the analytics path:
 *   - posthog.capture throws (every event);
 *   - the journey store's AsyncStorage.setItem rejects;
 *   - expo-crypto randomUUID throws (no journey id, no queue key).
 * Against a baseline run of the same save, the product must do exactly the
 * same: the same supabase inserts and RPCs with the same arguments, the same
 * queue contents, no extra Alert, the same round-up call and the same close.
 * (The harness is __tests__/quickExpenseModal.test.tsx's, with the REAL
 * lib/analytics behind a mocked PostHog client, so the real pipeline runs.)
 */
import React from 'react';
import { Alert, TextInput as RNTextInput } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QuickExpenseModal } from '../components/QuickExpenseModal';
import { enqueue } from '../lib/offlineQueue';
import { maybeSweepRoundup } from '../lib/roundupSweep';
import { rememberWalletCurrency } from '../lib/walletCurrency';
import { __resetExpenseJourneysForTests } from '../lib/expenseJourney';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';
import { isCanonicalEvent, validateCanonical } from '../lib/analyticsCatalogue';

const JOURNEY_KEY = 'analytics:expense_journeys_v1';
const T0 = new Date('2026-10-12T12:00:00.000Z');

const mockStore = new Map<string, string>();
const mockFaults = { capture: false, store: false, uuid: false };
let mockIsOnline = true;

// Built inside the factory: the sheet's imports load lib/posthog before this file's body runs.
jest.mock('../lib/posthog', () => ({
    posthog: {
        capture: jest.fn((..._args: unknown[]) => {
            if (mockFaults.capture) throw new Error('posthog down');
        }),
    },
}));
const mockPosthog = (jest.requireMock('../lib/posthog') as { posthog: { capture: jest.Mock } }).posthog;
jest.mock('expo-crypto', () => ({
    randomUUID: () => {
        if (mockFaults.uuid) throw new Error('no crypto');
        return jest.requireActual('crypto').randomUUID();
    },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockStore.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => {
            if (mockFaults.store && k === 'analytics:expense_journeys_v1') throw new Error('disk full');
            mockStore.set(k, v);
        }),
        removeItem: jest.fn(async (k: string) => { mockStore.delete(k); }),
        clear: jest.fn(async () => { mockStore.clear(); }),
    },
}));
jest.mock('react-native-get-random-values', () => ({}));
jest.mock('uuid', () => ({ v4: () => 'op-1' }));
jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));
jest.mock('../components/FeatureNudgeCard', () => ({ FeatureNudgeCard: () => null }));
jest.mock('../components/animations/ReceiptScanBeam', () => ({ ReceiptScanBeam: () => null }));
jest.mock('../hooks/useReceiptExpense', () => {
    const receipt = { status: 'idle', runId: 0, run: jest.fn(), reset: jest.fn() };
    return { useReceiptExpense: () => receipt };
});
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', created_at: '2026-01-01T00:00:00Z' } }) }));
jest.mock('../context/ProStatusContext', () => ({
    openGlobalPaywall: jest.fn(),
    useProStatus: () => ({ openPaywall: jest.fn() }),
}));
jest.mock('../hooks/useScanAccess', () => ({
    useScanAccess: () => ({ loading: false, isPro: true, freeLeft: null, canScan: true, refresh: jest.fn(async () => {}) }),
}));
jest.mock('../lib/scanAllowance', () => ({ readCachedScanAllowance: jest.fn(async () => null) }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencySymbol: '£', currencyCode: 'GBP' }) }));
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: mockIsOnline, refreshPendingCount: jest.fn(async () => {}) }) }));
jest.mock('../hooks/useFeatureNudge', () => ({ useFeatureNudge: () => ({ visible: false, markActed: jest.fn(), dismiss: jest.fn() }) }));
jest.mock('../lib/accountOptions', () => ({ fetchBankAccountOptions: jest.fn(async () => []), accountDisplayLabel: (a: { name: string }) => a.name }));
jest.mock('../lib/featureNudges', () => ({ NUDGE_KEYS: { scanScreenshots: 'scan' } }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/notificationService', () => ({ cancelDailyCheckInReminder: jest.fn(async () => {}) }));
jest.mock('../lib/loggingReminder', () => ({ cancelTodaysLoggingReminder: jest.fn(async () => {}) }));
jest.mock('../lib/subscriptionDetector', () => ({ confirmSubscription: jest.fn(async () => true) }));
jest.mock('../lib/subscriptionBilling', () => ({ advanceSubscriptionIfMatch: jest.fn(async () => {}) }));
jest.mock('../lib/offlineQueue', () => ({
    enqueue: jest.fn(async () => {}), dequeue: jest.fn(async () => {}), holdForLiveSave: jest.fn(() => jest.fn()),
    markBalanceApplied: jest.fn(async () => {}), isPermanentFailure: () => false,
}));
jest.mock('../lib/solonTrigger', () => ({ evaluateTransactionForSolon: jest.fn(async () => {}) }));
jest.mock('../lib/cache/persistentCache', () => ({ invalidate: jest.fn(async () => {}), buildKey: (...p: string[]) => p.join(':') }));
jest.mock('../hooks/useProOffer', () => ({ useProOffer: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn(async () => {}) }));
jest.mock('../lib/referral', () => ({ claimReferrerRewardOnce: jest.fn(async () => {}) }));
jest.mock('../lib/reviewMoments', () => ({ noteExpenseLoggedForReview: jest.fn() }));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundup: jest.fn(async () => {}) }));
jest.mock('../lib/singleFlight', () => ({ useSingleFlight: () => (fn: () => unknown) => fn() }));
jest.mock('../lib/txnIdempotency', () => ({ isDuplicateTxnInsertError: () => false, txnExternalIdForLocalId: (id: string) => `ext-${id}` }));
jest.mock('../lib/walletName', () => ({ getWalletDisplayName: () => 'Wallet', useWalletDisplayName: () => null }));
jest.mock('../lib/merchantCategoryCache', () => ({ getCachedCategory: jest.fn(async () => null), cacheCategory: jest.fn(async () => {}) }));
jest.mock('../lib/recentMerchants', () => {
    const actual = jest.requireActual('../lib/recentMerchants');
    return { ...actual, fetchRecentMerchants: jest.fn(async () => []), rememberRecentMerchant: jest.fn(() => []) };
});
jest.mock('../modules/expense-dictation', () => ({ ExpenseDictation: null }));

type Kind = 'online' | 'offline' | 'fallback';
type Fault = 'capture' | 'store' | 'uuid';

interface Observed {
    supabase: unknown[][];
    queued: Record<string, unknown>[];
    alerts: unknown[][];
    roundups: unknown[][];
    closes: number;
}

/** One Quick Expense save of `kind`, recording everything the product did. */
async function run(kind: Kind, fault: Fault | null): Promise<Observed> {
    jest.setSystemTime(T0);
    mockFaults.capture = fault === 'capture';
    mockFaults.store = fault === 'store';
    mockFaults.uuid = fault === 'uuid';
    mockIsOnline = kind !== 'offline';
    mockStore.clear();
    __resetExpenseJourneysForTests();
    jest.clearAllMocks();
    rememberWalletCurrency('u1', 'GBP');

    const calls: unknown[][] = [];
    const { supabase } = jest.requireMock('../lib/supabase');
    const insertResult = kind === 'fallback'
        ? { data: null, error: { message: 'Network request failed' } }
        : { data: { id: 'row-1' }, error: null };
    supabase.from = jest.fn((table: string) => {
        calls.push(['from', table]);
        return {
            insert: (payload: unknown) => {
                calls.push(['insert', payload]);
                return { select: (cols: string) => { calls.push(['select', cols]); return { single: async () => insertResult }; } };
            },
        };
    });
    supabase.rpc = jest.fn(async (name: string, args: unknown) => {
        calls.push(['rpc', name, args]);
        return { error: null };
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const onClose = jest.fn();

    // A .ts suite (no JSX): the sheet is created directly.
    const view = render(React.createElement(QuickExpenseModal, { visible: true, onClose }));
    await act(async () => {});
    const inputs = screen.UNSAFE_getAllByType(RNTextInput);
    fireEvent.changeText(inputs.find((i) => i.props.keyboardType === 'decimal-pad')!, '4.50');
    fireEvent.changeText(inputs.find((i) => i.props.keyboardType !== 'decimal-pad')!, 'Greggs');
    await act(async () => {
        fireEvent.press(screen.getByRole('button', { name: kind === 'offline' ? 'Save expense offline' : 'Save expense' }));
        await Promise.resolve();
    });
    await act(async () => { await jest.advanceTimersByTimeAsync(5_000); });
    if (kind === 'online') await waitFor(() => expect(maybeSweepRoundup).toHaveBeenCalled());
    else await waitFor(() => expect(enqueue).toHaveBeenCalled());
    await act(async () => { await jest.advanceTimersByTimeAsync(1_000); });

    const observed: Observed = {
        supabase: calls,
        // The analytics meta (a random local key) is analytics-only; every product field must match.
        queued: (enqueue as jest.Mock).mock.calls.map(([row]) => {
            const { analytics: _analytics, ...product } = row as Record<string, unknown>;
            return product;
        }),
        alerts: alert.mock.calls,
        roundups: (maybeSweepRoundup as jest.Mock).mock.calls,
        closes: onClose.mock.calls.length,
    };
    alert.mockRestore();
    view.unmount();
    return observed;
}

beforeEach(() => {
    jest.useFakeTimers({ now: T0 });
    resetPolicyViolations();
});

afterEach(() => {
    mockFaults.capture = false;
    mockFaults.store = false;
    mockFaults.uuid = false;
    jest.useRealTimers();
});

const kinds: Kind[] = ['online', 'offline', 'fallback'];
const faults: Fault[] = ['capture', 'store', 'uuid'];

describe.each(kinds)('a Quick Expense %s save', (kind) => {
    it.each(faults)('is unchanged when analytics fails (%s)', async (fault) => {
        const baseline = await run(kind, null);
        // The baseline really did the save.
        if (kind === 'online') {
            expect(baseline.supabase).toEqual(expect.arrayContaining([['rpc', 'adjust_wallet_balance', { p_user_id: 'u1', p_delta: -4.5 }]]));
            expect(baseline.roundups).toEqual([['u1', 4.5, expect.any(String)]]);
            // Write-ahead: the same save was queued first, so an analytics fault cannot cost the row its durability.
            expect(baseline.queued).toEqual([expect.objectContaining({ localId: 'op-1', amount: -4.5, merchant: 'Greggs' })]);
        } else {
            expect(baseline.queued).toEqual([expect.objectContaining({ localId: 'op-1', amount: -4.5, merchant: 'Greggs' })]);
        }
        expect(baseline.alerts).toEqual([]);
        expect(baseline.closes).toBe(1);
        // The baseline also measured it, so the faults below hit live analytics paths.
        expect(mockPosthog.capture.mock.calls.map(([name]) => name)).toEqual(expect.arrayContaining([
            'log_sheet_opened', 'expense_journey_started', 'transaction_logged', 'expense_journey_ended',
        ]));
        // RULE 7: every canonical event the baseline sent is valid on its own.
        for (const [name, props] of mockPosthog.capture.mock.calls as [string, Record<string, unknown>][]) {
            if (!isCanonicalEvent(name)) continue;
            const { feature: _f, feature_area: _a, policy_edits: _p, ...rest } = props;
            const before = getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length;
            expect(validateCanonical(name, rest).edits).toBe(0);
            expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length).toBe(before);
        }

        const faulty = await run(kind, fault);
        expect(faulty).toEqual(baseline);
        if (fault === 'capture') expect(mockPosthog.capture).toHaveBeenCalled();
        if (fault === 'store') {
            const AsyncStorage = jest.requireMock('@react-native-async-storage/async-storage').default;
            expect((AsyncStorage.setItem as jest.Mock).mock.calls.some(([key]) => key === JOURNEY_KEY)).toBe(true);
        }
        if (fault === 'uuid') {
            // No journey id and no queue key: the queued row carries no analytics meta at all.
            for (const [row] of (enqueue as jest.Mock).mock.calls) expect(row).not.toHaveProperty('analytics');
        }
    });
});
