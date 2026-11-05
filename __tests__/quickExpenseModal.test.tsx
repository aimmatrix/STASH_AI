import fs from 'fs';
import path from 'path';
import React from 'react';
import { Alert, DeviceEventEmitter, TextInput as RNTextInput } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QuickExpenseModal } from '../components/QuickExpenseModal';
import { Analytics } from '../lib/analytics';
import { DASHBOARD_INVALIDATE_EVENT } from '../lib/offlineEvents';
import { fetchRecentMerchants, rememberRecentMerchant } from '../lib/recentMerchants';
import { rememberWalletCurrency } from '../lib/walletCurrency';
import { setQuickExpensePrefill, takeQuickExpensePrefill } from '../lib/quickExpensePrefill';
import { noteQuickExpenseOpen } from '../lib/quickExpenseEvents';
import { EXPENSE_LOGGED_EVENT } from '../lib/expenseLoggedEvents';
import { dequeue, enqueue } from '../lib/offlineQueue';
import { cancelTodaysLoggingReminder } from '../lib/loggingReminder';
import { confirmSubscription } from '../lib/subscriptionDetector';
import { __resetExpenseJourneysForTests } from '../lib/expenseJourney';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';
import { validateCanonical } from '../lib/analyticsCatalogue';

const mockPush = jest.fn();
const mockOpenGlobalPaywall = jest.fn((_key?: string) => true);
const mockOpenPaywall = jest.fn();
const mockScanRefresh = jest.fn(async () => {});
let mockScanAccess = { loading: false, isPro: true, freeLeft: null as number | null, canScan: true };
/** What this open's cached allowance read returns (the scanner writes it). */
let mockCachedAllowance: { remaining: number; cap: number; fetchedAt: string } | null = null;
const mockReadCachedAllowance = jest.fn(async (_userId: string) => mockCachedAllowance);

// jest.mock calls are hoisted above the imports by babel-jest.
jest.mock('react-native-get-random-values', () => ({}));
// Real uuids, so each open gets a live expense journey (lib/expenseJourney.ts).
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('crypto').randomUUID() }));
jest.mock('uuid', () => ({ v4: () => 'op-1' }));
jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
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
    openGlobalPaywall: (key?: string) => mockOpenGlobalPaywall(key),
    useProStatus: () => ({ openPaywall: (key?: string) => mockOpenPaywall(key) }),
}));
jest.mock('../hooks/useScanAccess', () => ({ useScanAccess: () => ({ ...mockScanAccess, refresh: mockScanRefresh }) }));
jest.mock('../lib/scanAllowance', () => ({ readCachedScanAllowance: (userId: string) => mockReadCachedAllowance(userId) }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencySymbol: '£', currencyCode: 'GBP' }) }));
let mockIsOnline = true;
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: mockIsOnline, refreshPendingCount: jest.fn() }) }));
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
    markBalanceApplied: jest.fn(async () => {}),
    // Same rule as lib/offlineQueue (requireActual would load NetInfo's native module).
    isPermanentFailure: (error: { code?: unknown } | null) => {
        const code = String(error?.code ?? '');
        return code === '42703' || code === '42P01' || code === '42883' || /^(22|23)\d{3}$/.test(code);
    },
}));
jest.mock('../lib/solonTrigger', () => ({ evaluateTransactionForSolon: jest.fn(async () => {}) }));
jest.mock('../lib/cache/persistentCache', () => ({ invalidate: jest.fn(async () => {}), buildKey: (...p: string[]) => p.join(':') }));
jest.mock('../lib/analytics', () => ({
    Analytics: {
        transactionLogged: jest.fn(),
        quickExpenseRecentChipTapped: jest.fn(),
        quickExpenseCategorySuggested: jest.fn(),
        logSheetScanTapped: jest.fn(),
        scanUpsellTapped: jest.fn(),
        logSheetOpened: jest.fn(),
        proGateViewed: jest.fn(),
    },
    // The journey tracker's events (it requires lib/analytics lazily).
    track: jest.fn(),
    markActivatedOnce: jest.fn(async () => {}),
}));
jest.mock('../hooks/useProOffer', () => ({ useProOffer: () => null }));
jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn(async () => {}) }));
jest.mock('../lib/referral', () => ({ claimReferrerRewardOnce: jest.fn(async () => {}) }));
jest.mock('../lib/reviewMoments', () => ({ noteExpenseLoggedForReview: jest.fn() }));
jest.mock('../lib/singleFlight', () => ({ useSingleFlight: () => (fn: () => unknown) => fn() }));
jest.mock('../lib/txnIdempotency', () => ({ isDuplicateTxnInsertError: () => false, txnExternalIdForLocalId: (id: string) => `ext-${id}` }));
jest.mock('../lib/walletName', () => ({ getWalletDisplayName: () => 'Wallet', useWalletDisplayName: () => null }));
jest.mock('../lib/merchantCategoryCache', () => ({ getCachedCategory: jest.fn(async () => null), cacheCategory: jest.fn(async () => {}) }));
jest.mock('../lib/recentMerchants', () => {
    const actual = jest.requireActual('../lib/recentMerchants');
    return {
        ...actual,
        fetchRecentMerchants: jest.fn(async () => []),
        rememberRecentMerchant: jest.fn(() => []),
    };
});

const RECENTS = [
    { merchant: 'Costa Coffee', category: 'Food', amount: 2.9 },
    { merchant: 'Boots', category: 'Health', amount: 6.5 },
];

const inputs = () => screen.UNSAFE_getAllByType(RNTextInput);
const amountInput = () => inputs().find((i) => i.props.keyboardType === 'decimal-pad')!;
const nameInput = () => inputs().find((i) => i.props.keyboardType !== 'decimal-pad')!;

/** Let the 250 ms suggestion debounce + its promise settle. */
const settleSuggestion = async () => {
    await act(async () => {
        jest.advanceTimersByTime(300);
        await Promise.resolve();
    });
};

beforeEach(async () => {
    // The form keeps an unsaved draft per account (lib/expenseDraft.ts): no test inherits another's.
    await AsyncStorage.clear();
    jest.useFakeTimers();
    jest.clearAllMocks();
    __resetExpenseJourneysForTests();
    resetPolicyViolations();
    mockScanAccess = { loading: false, isPro: true, freeLeft: null, canScan: true };
    mockCachedAllowance = null;
    mockScanRefresh.mockImplementation(async () => {});
    mockIsOnline = true;
    setQuickExpensePrefill(null);
    (fetchRecentMerchants as jest.Mock).mockResolvedValue(RECENTS);
});

afterEach(() => {
    jest.useRealTimers();
});

async function open() {
    render(<QuickExpenseModal visible onClose={jest.fn()} />);
    await screen.findByText('Costa Coffee');
}
const openCategories = () => fireEvent.press(screen.getByLabelText('Change category'));

describe('QuickExpenseModal', () => {
    it('opens on the amount, with the scan card closing the overlay before opening the scanner', async () => {
        const onClose = jest.fn();
        render(<QuickExpenseModal visible onClose={onClose} />);
        await act(async () => {});
        expect(amountInput()).toBeTruthy();
        fireEvent.press(screen.getByRole('button', { name: 'Scan transactions' }));
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockPush).toHaveBeenCalledWith('/scan-expenses');
    });

    it('offers receipt scanning next to the bank-app card', async () => {
        await open();
        fireEvent.press(screen.getByRole('button', { name: 'Scan receipt' }));
        const { useReceiptExpense } = jest.requireMock('../hooks/useReceiptExpense');
        expect(useReceiptExpense().run).toHaveBeenCalledTimes(1);
    });

    it('opens category choices under the row, picks one, and keeps the draft', async () => {
        await open();
        fireEvent.changeText(amountInput(), '12.50');
        fireEvent.changeText(nameInput(), 'Lunch');
        expect(screen.queryByText('Health')).toBeNull();
        openCategories();
        fireEvent.press(screen.getByText('Health'));
        expect(screen.getByText('Health')).toBeTruthy(); // selected value stays visible in the row
        expect(screen.queryByText('Transport')).toBeNull(); // picking closes the choices
        openCategories();
        expect(screen.getByText('Transport')).toBeTruthy();
        expect(amountInput().props.value).toBe('12.50');
        expect(nameInput().props.value).toBe('Lunch');
    });

    it('keeps the typed draft when the vault locks and unlocks (suspended, not closed)', async () => {
        const onClose = jest.fn();
        const view = render(<QuickExpenseModal visible onClose={onClose} />);
        await screen.findByText('Costa Coffee');
        fireEvent.changeText(amountInput(), '7.20');
        fireEvent.changeText(nameInput(), 'Greggs');

        // App backgrounded (to check the banking app): the vault re-locks.
        view.rerender(<QuickExpenseModal visible suspended onClose={onClose} />);
        expect(screen.queryByTestId('quick-expense-overlay')).toBeNull();

        // Back, Face ID passes: the same draft is there.
        view.rerender(<QuickExpenseModal visible suspended={false} onClose={onClose} />);
        await act(async () => {});
        expect(screen.getByTestId('quick-expense-overlay')).toBeTruthy();
        expect(amountInput().props.value).toBe('7.20');
        expect(nameInput().props.value).toBe('Greggs');
        expect(onClose).not.toHaveBeenCalled();

        // Closed without saving, then opened again: the unsaved expense is back (lib/expenseDraft.ts), saying so,
        // and Clear starts clean.
        view.rerender(<QuickExpenseModal visible={false} onClose={onClose} />);
        await act(async () => {});
        view.rerender(<QuickExpenseModal visible onClose={onClose} />);
        await act(async () => {});
        expect(amountInput().props.value).toBe('7.20');
        expect(nameInput().props.value).toBe('Greggs');
        expect(screen.getByTestId('expense-draft-line')).toBeTruthy();
        fireEvent.press(screen.getByTestId('expense-draft-clear'));
        expect(amountInput().props.value).toBe('');
        expect(nameInput().props.value).toBe('');
        expect(screen.queryByTestId('expense-draft-line')).toBeNull();
        await act(async () => {});
        expect(await AsyncStorage.getItem('expense_draft_v1:u1')).toBeNull();
    });

    it('logs the scan tap before handing off to the scanner', async () => {
        await open();
        fireEvent.press(screen.getByRole('button', { name: 'Scan transactions' }));
        expect(Analytics.logSheetScanTapped).toHaveBeenCalledTimes(1);
    });

    // Review 2026-09-23: while Pro status is unknown and no free scan is
    // known, the cards keep their place but take no tap, so nothing tapped
    // before access is known can reach the lock card.
    it('keeps both scan cards, inert, while access is still loading and no free scan is known', async () => {
        mockScanAccess = { loading: true, isPro: false, freeLeft: null, canScan: false };
        await open();
        const bank = screen.getByRole('button', { name: 'Scan transactions' });
        expect(bank.props.accessibilityState.disabled).toBe(true);
        expect(screen.getByRole('button', { name: 'Scan receipt' }).props.accessibilityState.disabled).toBe(true);
        expect(screen.queryByText('Tired of typing? Screenshot it with Pro')).toBeNull();
        expect(screen.queryByText('Scanning needs internet.')).toBeNull();
        fireEvent.press(bank);
        expect(mockPush).not.toHaveBeenCalled();
    });

    it('a free scan known while Pro status loads: the cards work', async () => {
        mockScanAccess = { loading: true, isPro: false, freeLeft: 1, canScan: true };
        await open();
        expect(screen.getByRole('button', { name: 'Scan transactions' }).props.accessibilityState.disabled).toBe(false);
    });

    // A free scan left is unchanged: both cards (receipt scanning stays Pro,
    // so that card opens the paywall as it always has), and no Pro link.
    it('unlocked (a free scan left) is unchanged: both cards and no Pro link', async () => {
        mockScanAccess = { loading: false, isPro: false, freeLeft: 1, canScan: true };
        await open();
        expect(screen.getByRole('button', { name: 'Scan receipt' })).toBeTruthy();
        expect(screen.queryByText('Tired of typing? Screenshot it with Pro')).toBeNull();
        fireEvent.press(screen.getByRole('button', { name: 'Scan transactions' }));
        expect(mockPush).toHaveBeenCalledWith('/scan-expenses');
        expect(mockOpenGlobalPaywall).not.toHaveBeenCalled();
    });

    // Review 2026-09-23: this overlay stays mounted while the scanner spends
    // the free scan. Its own copy still says 1; the cache the scanner's
    // re-read wrote says 0. That cache wins from the moment it's read, before
    // the live re-read lands, so no stale scan card sits under the thumb.
    it('a free scan spent in the scanner since the last open: only the Pro link, before the live re-read lands', async () => {
        mockScanAccess = { loading: false, isPro: false, freeLeft: 1, canScan: true };
        mockCachedAllowance = { remaining: 0, cap: 1, fetchedAt: '2026-09-23T20:30:00Z' };
        let finishRefresh: () => void = () => {};
        mockScanRefresh.mockImplementationOnce(() => new Promise<void>((resolve) => { finishRefresh = resolve; }));
        await open();
        expect(mockReadCachedAllowance).toHaveBeenCalledWith('u1');
        expect(screen.queryByText('Scan transactions')).toBeNull();
        expect(screen.queryByText('Scan receipt')).toBeNull();
        expect(screen.getByRole('button', { name: 'Tired of typing? Screenshot it with Pro' })).toBeTruthy();
        // The live read agrees; nothing moves.
        mockScanAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        await act(async () => { finishRefresh(); });
        expect(screen.queryByText('Scan transactions')).toBeNull();
        expect(screen.getByRole('button', { name: 'Tired of typing? Screenshot it with Pro' })).toBeTruthy();
    });

    it('once the live re-read lands, it decides (a refund elsewhere brings the cards back)', async () => {
        mockScanAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        mockCachedAllowance = { remaining: 0, cap: 1, fetchedAt: '2026-09-23T20:30:00Z' };
        mockScanRefresh.mockImplementationOnce(async () => {
            mockScanAccess = { loading: false, isPro: false, freeLeft: 1, canScan: true };
        });
        await open();
        await act(async () => {});
        expect(screen.getByRole('button', { name: 'Scan transactions' })).toBeTruthy();
    });

    // 2026-09-23: free scan used → no scan cards, only the Pro link, which
    // now opens the shared Pro upsell sheet over the draft (never a bare
    // paywall call), and the draft stays underneath until the sheet's own
    // button or link is pressed.
    it('locked: hides both scan cards and the Pro link opens the upsell sheet without closing', async () => {
        mockScanAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        const onClose = jest.fn();
        render(<QuickExpenseModal visible onClose={onClose} />);
        await screen.findByText('Costa Coffee');
        expect(screen.queryByText('Scan transactions')).toBeNull();
        expect(screen.queryByText('Scan receipt')).toBeNull();
        fireEvent.press(screen.getByRole('button', { name: 'Tired of typing? Screenshot it with Pro' }));
        expect(Analytics.scanUpsellTapped).toHaveBeenCalledWith({ surface: 'quick_add' });
        expect(mockOpenGlobalPaywall).not.toHaveBeenCalled();
        expect(screen.getByTestId('pro-upsell-sheet')).toBeTruthy();
        expect(Analytics.logSheetScanTapped).not.toHaveBeenCalled();
        expect(mockPush).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();

        // The sheet's own button opens the shared paywall with the feature's trigger.
        fireEvent.press(screen.getByTestId('pro-upsell-sheet-upgrade'));
        expect(mockOpenPaywall).toHaveBeenCalledWith('scanReceipts');
        expect(onClose).not.toHaveBeenCalled();
    });

    // Review 2026-10-14: an unknown count (offline, no cache) is not "used".
    // The Pro link stays (manual entry is untouched) but the sheet it opens
    // claims nothing about the free scans.
    it('unknown count (offline, no cache): the Pro sheet never says the free scans were used', async () => {
        mockIsOnline = false;
        mockScanAccess = { loading: false, isPro: false, freeLeft: null, canScan: false };
        await open();
        // Manual entry is untouched.
        expect(screen.getByRole('button', { name: 'Save offline' })).toBeTruthy();
        fireEvent.press(screen.getByRole('button', { name: 'Tired of typing? Screenshot it with Pro' }));
        expect(screen.getByTestId('pro-upsell-sheet')).toBeTruthy();
        expect(screen.queryByText(/used your free/i)).toBeNull();
        expect(screen.getByText("Scan your bank app's payments with Pro.")).toBeTruthy();
        expect(mockPush).not.toHaveBeenCalled();
    });

    it('a known zero still says the free scans were used', async () => {
        mockScanAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        await open();
        fireEvent.press(screen.getByRole('button', { name: 'Tired of typing? Screenshot it with Pro' }));
        expect(screen.getByText("You've used your free scans")).toBeTruthy();
    });

    it('re-reads the free-scan allowance each time it opens, for free accounts only', async () => {
        mockScanAccess = { loading: false, isPro: false, freeLeft: 1, canScan: true };
        const { rerender } = render(<QuickExpenseModal visible={false} onClose={jest.fn()} />);
        expect(mockScanRefresh).not.toHaveBeenCalled();
        rerender(<QuickExpenseModal visible onClose={jest.fn()} />);
        await act(async () => {});
        expect(mockReadCachedAllowance).toHaveBeenCalledTimes(1);
        expect(mockScanRefresh).toHaveBeenCalledTimes(1);
        mockScanAccess = { loading: false, isPro: true, freeLeft: null, canScan: true };
        rerender(<QuickExpenseModal visible={false} onClose={jest.fn()} />);
        rerender(<QuickExpenseModal visible onClose={jest.fn()} />);
        await act(async () => {});
        expect(mockScanRefresh).toHaveBeenCalledTimes(1);
    });

    it('hides Pay from until there is more than the wallet to choose from', async () => {
        await open();
        expect(screen.queryByLabelText('Change account')).toBeNull();
    });

    it('enables Save expense as soon as there is an amount', async () => {
        await open();
        const save = () => screen.getByRole('button', { name: 'Save expense' });
        expect(save().props.accessibilityState.disabled).toBe(true);
        // The amount is all Save needs (launch review 2026-09-27, 5.2).
        fireEvent.changeText(amountInput(), '3');
        expect(save().props.accessibilityState.disabled).toBe(false);
        fireEvent.changeText(nameInput(), 'Tea');
        expect(save().props.accessibilityState.disabled).toBe(false);
        fireEvent.changeText(amountInput(), '');
        fireEvent.changeText(nameInput(), '');
        expect(save().props.accessibilityState.disabled).toBe(true);
    });

    // 2026-09-22: the insert never set currency_code, so the column default
    // tagged an NGN wallet's expense GBP and Atlas's spending review dropped it.
    it('tags the saved expense with the wallet currency', async () => {
        const { supabase } = jest.requireMock('../lib/supabase');
        const insert = jest.fn(() => ({ select: () => ({ single: async () => ({ data: { id: 'row-1' }, error: null }) }) }));
        supabase.from = jest.fn(() => ({ insert }));
        supabase.rpc = jest.fn(async () => ({ error: null }));
        rememberWalletCurrency('u1', 'NGN');
        try {
            await open();
            fireEvent.changeText(amountInput(), '1500');
            fireEvent.changeText(nameInput(), 'Shoprite');
            await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Save expense' })); });
            await act(async () => { jest.advanceTimersByTime(5000); });
            await waitFor(() => expect(insert).toHaveBeenCalledWith(
                expect.objectContaining({ amount: -1500, merchant: 'Shoprite', currency_code: 'NGN' }),
            ));
        } finally {
            delete supabase.from;
            delete supabase.rpc;
            rememberWalletCurrency('someone-else', 'USD');
        }
    });

    // A bank account's balance_minor is in ITS currency's minor units. The RPC
    // amount was a hardcoded x100, so 12.5 on an OMR account took 1250 baisa
    // (1.25 rial) instead of 12500. Pay-from accounts carry their currency.
    describe('debiting a bank account', () => {
        const account = (currency?: string) => ({ id: 'acct-1', name: 'Bank Muscat', account_type: 'TRANSACTION', card_name: null, ...(currency ? { currency } : {}) });

        async function saveOn(options: unknown[]) {
            const { supabase } = jest.requireMock('../lib/supabase');
            const { fetchBankAccountOptions } = jest.requireMock('../lib/accountOptions');
            const insert = jest.fn(() => ({ select: () => ({ single: async () => ({ data: { id: 'row-1' }, error: null }) }) }));
            supabase.from = jest.fn(() => ({ insert }));
            supabase.rpc = jest.fn(async () => ({ error: null }));
            fetchBankAccountOptions.mockResolvedValue(options);
            try {
                await open();
                fireEvent.changeText(amountInput(), '12.5');
                fireEvent.changeText(nameInput(), 'Lulu');
                fireEvent.press(screen.getByLabelText('Change account'));
                fireEvent.press(screen.getByText('Bank Muscat'));
                await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Save expense' })); });
                await act(async () => { jest.advanceTimersByTime(5000); });
                await waitFor(() => expect(supabase.rpc).toHaveBeenCalled());
                return (supabase.rpc as jest.Mock).mock.calls;
            } finally {
                fetchBankAccountOptions.mockResolvedValue([]);
                delete supabase.from;
                delete supabase.rpc;
            }
        }

        it('sends baisa for an OMR account: 12.5 rial is 12500, not 1250', async () => {
            expect(await saveOn([account('OMR')])).toEqual([
                ['apply_transaction_to_account', { p_account_id: 'acct-1', p_amount_minor: 12500 }],
            ]);
        });

        it('keeps pence for a 2-decimal account', async () => {
            expect(await saveOn([account('GBP')])).toEqual([
                ['apply_transaction_to_account', { p_account_id: 'acct-1', p_amount_minor: 1250 }],
            ]);
        });

        it('falls back to x100 when the account has no currency', async () => {
            expect(await saveOn([account()])).toEqual([
                ['apply_transaction_to_account', { p_account_id: 'acct-1', p_amount_minor: 1250 }],
            ]);
        });
    });

    // 2026-09-24: the home ring never moved after a quick expense. The sheet
    // relied on the dashboard's realtime channel, which is not guaranteed on
    // device and fires before the wallet debit lands.
    it('tells the dashboard to refetch once the expense and the wallet debit have both landed', async () => {
        const { supabase } = jest.requireMock('../lib/supabase');
        const order: string[] = [];
        const insert = jest.fn(() => ({ select: () => ({ single: async () => ({ data: { id: 'row-1' }, error: null }) }) }));
        supabase.from = jest.fn(() => ({ insert }));
        supabase.rpc = jest.fn(async (name: string) => { order.push(name); return { error: null }; });
        const sub = DeviceEventEmitter.addListener(DASHBOARD_INVALIDATE_EVENT, () => order.push('dashboard-invalidate'));
        try {
            await open();
            fireEvent.changeText(amountInput(), '4.50');
            fireEvent.changeText(nameInput(), 'Coffee');
            await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Save expense' })); });
            await act(async () => { jest.advanceTimersByTime(5000); });
            await waitFor(() => expect(order).toContain('dashboard-invalidate'));
            expect(order).toEqual(['adjust_wallet_balance', 'dashboard-invalidate']);
        } finally {
            sub.remove();
            delete supabase.from;
            delete supabase.rpc;
        }
    });

    it('does not tell the dashboard anything changed when the wallet debit fails and the row is rolled back', async () => {
        const { supabase } = jest.requireMock('../lib/supabase');
        const invalidated = jest.fn();
        const insert = jest.fn(() => ({ select: () => ({ single: async () => ({ data: { id: 'row-1' }, error: null }) }) }));
        const eqUser = jest.fn(async () => ({ error: null }));
        supabase.from = jest.fn(() => ({ insert, delete: () => ({ eq: () => ({ eq: eqUser }) }) }));
        supabase.rpc = jest.fn(async () => ({ error: { message: 'debit failed' } }));
        const sub = DeviceEventEmitter.addListener(DASHBOARD_INVALIDATE_EVENT, invalidated);
        try {
            await open();
            fireEvent.changeText(amountInput(), '4.50');
            fireEvent.changeText(nameInput(), 'Coffee');
            await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Save expense' })); });
            await act(async () => { jest.advanceTimersByTime(5000); });
            await waitFor(() => expect(eqUser).toHaveBeenCalled());
            expect(invalidated).not.toHaveBeenCalled();
        } finally {
            sub.remove();
            delete supabase.from;
            delete supabase.rpc;
        }
    });

    it('puts Amount before Name', async () => {
        await open();
        const [first, second] = inputs();
        expect(first.props.keyboardType).toBe('decimal-pad');
        expect(second.props.placeholder).toBe('What was it? (optional)');
    });

    it('shows recent chips with their last amount', async () => {
        await open();
        expect(screen.getByText('£2.90')).toBeTruthy();
        expect(screen.getByText('Boots')).toBeTruthy();
    });

    it('a chip fills name, category and (when empty) amount', async () => {
        await open();
        fireEvent.press(screen.getByLabelText('Costa Coffee'));
        expect(nameInput().props.value).toBe('Costa Coffee');
        expect(amountInput().props.value).toBe('2.90');
        expect(Analytics.quickExpenseRecentChipTapped).toHaveBeenCalledWith({ filled_amount: true });
        // Exact match hides its own chip.
        expect(screen.queryByLabelText('Costa Coffee')).toBeNull();
    });

    it('a chip never overwrites an amount the user already typed', async () => {
        await open();
        fireEvent.changeText(amountInput(), '4.10');
        fireEvent.press(screen.getByLabelText('Boots'));
        expect(amountInput().props.value).toBe('4.10');
        expect(nameInput().props.value).toBe('Boots');
        expect(Analytics.quickExpenseRecentChipTapped).toHaveBeenCalledWith({ filled_amount: false });
    });

    it('typing filters the chips', async () => {
        await open();
        fireEvent.changeText(nameInput(), 'boo');
        expect(screen.queryByLabelText('Costa Coffee')).toBeNull();
        expect(screen.getByLabelText('Boots')).toBeTruthy();
    });

    it('auto-suggests a category from the typed name', async () => {
        await open();
        fireEvent.changeText(nameInput(), 'uber');
        await settleSuggestion();
        expect(Analytics.quickExpenseCategorySuggested).toHaveBeenCalledWith({ source: 'rule' });
    });

    it('stops suggesting once the user picks a category themselves', async () => {
        await open();
        openCategories();
        fireEvent.press(screen.getByText('Health'));
        fireEvent.changeText(nameInput(), 'uber');
        await settleSuggestion();
        expect(Analytics.quickExpenseCategorySuggested).not.toHaveBeenCalled();
    });

    it('does not fire a suggestion for very short input', async () => {
        await open();
        fireEvent.changeText(nameInput(), 'ub');
        await settleSuggestion();
        await waitFor(() => expect(Analytics.quickExpenseCategorySuggested).not.toHaveBeenCalled());
    });

    // "Glo" (a Nigerian network) → Bills, then the name grows into a food
    // place the rules don't know: the Bills guess must not stick.
    it('drops a stale suggestion when the name stops pointing anywhere', async () => {
        await open();
        fireEvent.changeText(nameInput(), 'Glo');
        await settleSuggestion();
        expect(screen.getByText('Bills')).toBeTruthy();

        fireEvent.changeText(nameInput(), "Glory's Kitchen");
        await settleSuggestion();
        expect(screen.queryByText('Bills')).toBeNull();
        expect(screen.getByText('Food')).toBeTruthy();
    });

    it('a Save before the suggestion settles files the right category, not the stale one', async () => {
        await open();
        fireEvent.changeText(amountInput(), '2500');
        fireEvent.changeText(nameInput(), 'Glo');
        await settleSuggestion();
        expect(screen.getByText('Bills')).toBeTruthy();

        mockIsOnline = false;
        fireEvent.changeText(nameInput(), 'Uber');
        // No settle: Save lands inside the 250 ms debounce.
        await act(async () => {
            fireEvent.press(screen.getByRole('button', { name: 'Save expense offline' }));
            await Promise.resolve();
            jest.advanceTimersByTime(2000);
        });
        await waitFor(() => expect(rememberRecentMerchant).toHaveBeenCalled());
        expect(rememberRecentMerchant).toHaveBeenCalledWith('u1', 'Uber', 'Transport', 2500);
        expect(Analytics.transactionLogged).toHaveBeenCalledWith(
            expect.objectContaining({ category: 'Transport', surface: 'quick_expense' }),
            expect.objectContaining({ direction: 'expense', persistence: 'local_queued', currency_iso: 'GBP' }),
        );
    });

    it('a category the user picked still wins at Save', async () => {
        await open();
        mockIsOnline = false;
        fireEvent.changeText(amountInput(), '4');
        openCategories();
        fireEvent.press(screen.getByText('Health'));
        fireEvent.changeText(nameInput(), 'Uber');
        await act(async () => {
            fireEvent.press(screen.getByRole('button', { name: 'Save expense offline' }));
            await Promise.resolve();
            jest.advanceTimersByTime(2000);
        });
        await waitFor(() => expect(rememberRecentMerchant).toHaveBeenCalled());
        expect(rememberRecentMerchant).toHaveBeenCalledWith('u1', 'Uber', 'Health', 4);
    });
});

/**
 * The AI Whisper's "Log a spend" button leaves a one-shot prefill
 * (lib/quickExpensePrefill.ts) and opens this sheet, which takes it on open.
 */
// Stream F (2 Nov 2026): 13 of 18 abandoned logs ended at this form. What was typed is kept per account on this phone
// (lib/expenseDraft.ts) and comes back on the next open, through a close, an interruption or the app being killed.
describe('QuickExpenseModal kept draft', () => {
    const KEY = 'expense_draft_v1:u1';

    it('writes the draft as it is typed, so an app killed mid-entry gets it back on the next launch', async () => {
        const first = render(<QuickExpenseModal visible onClose={jest.fn()} />);
        await screen.findByText('Costa Coffee');
        fireEvent.changeText(amountInput(), '4.50');
        fireEvent.changeText(nameInput(), 'Pret');
        await act(async () => { jest.advanceTimersByTime(500); });
        await waitFor(async () => expect(JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null')).toEqual(
            expect.objectContaining({ amount: '4.50', merchant: 'Pret', day: 'today' }),
        ));
        // Killed: no close, no save. A new launch mounts a new form.
        first.unmount();
        render(<QuickExpenseModal visible onClose={jest.fn()} />);
        await act(async () => {});
        await waitFor(() => expect(amountInput().props.value).toBe('4.50'));
        expect(nameInput().props.value).toBe('Pret');
        expect(screen.getByText('Your unsaved expense is back')).toBeTruthy();
    });

    it('an open nobody typed into writes nothing, and a plain open with no draft shows no line', async () => {
        const view = render(<QuickExpenseModal visible onClose={jest.fn()} />);
        await screen.findByText('Costa Coffee');
        await act(async () => { jest.advanceTimersByTime(1000); });
        view.rerender(<QuickExpenseModal visible={false} onClose={jest.fn()} />);
        await act(async () => {});
        expect(await AsyncStorage.getItem(KEY)).toBeNull();
        expect(screen.queryByTestId('expense-draft-line')).toBeNull();
    });

    it('a saved expense clears its draft, and the next open starts clean', async () => {
        const { supabase } = jest.requireMock('../lib/supabase');
        const insert = jest.fn(() => ({ select: () => ({ single: async () => ({ data: { id: 'row-1' }, error: null }) }) }));
        supabase.from = jest.fn(() => ({ insert }));
        supabase.rpc = jest.fn(async () => ({ error: null }));
        try {
            const view = render(<QuickExpenseModal visible onClose={jest.fn()} />);
            await screen.findByText('Costa Coffee');
            fireEvent.changeText(amountInput(), '9');
            fireEvent.changeText(nameInput(), 'Tesco');
            await act(async () => { jest.advanceTimersByTime(500); });
            await waitFor(async () => expect(await AsyncStorage.getItem(KEY)).not.toBeNull());
            await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Save expense' })); });
            await act(async () => { jest.advanceTimersByTime(5000); });
            await waitFor(() => expect(insert).toHaveBeenCalled());
            await waitFor(async () => expect(await AsyncStorage.getItem(KEY)).toBeNull());
            view.rerender(<QuickExpenseModal visible={false} onClose={jest.fn()} />);
            view.rerender(<QuickExpenseModal visible onClose={jest.fn()} />);
            await act(async () => {});
            expect(amountInput().props.value).toBe('');
            expect(screen.queryByTestId('expense-draft-line')).toBeNull();
        } finally {
            delete supabase.from;
            delete supabase.rpc;
        }
    });

    it('a prefilled open keeps its prefill and leaves the draft for the next plain open', async () => {
        await AsyncStorage.setItem(KEY, JSON.stringify({ amount: '3', merchant: 'Bus', category: 'Food & Dining', categoryTouched: false, day: 'today', savedAt: new Date().toISOString() }));
        setQuickExpensePrefill({ description: 'Lunch', amount: 12 });
        render(<QuickExpenseModal visible onClose={jest.fn()} />);
        await act(async () => {});
        expect(nameInput().props.value).toBe('Lunch');
        expect(screen.queryByTestId('expense-draft-line')).toBeNull();
        expect(await AsyncStorage.getItem(KEY)).not.toBeNull();
    });

    it('never puts a draft over something already typed (a slow read)', async () => {
        await AsyncStorage.setItem(KEY, JSON.stringify({ amount: '3', merchant: 'Bus', category: 'Food & Dining', categoryTouched: false, day: 'today', savedAt: new Date().toISOString() }));
        const getItem = jest.spyOn(AsyncStorage, 'getItem');
        let release: () => void = () => {};
        getItem.mockImplementationOnce((k: string) => new Promise((resolve) => { release = () => resolve(k === KEY ? JSON.stringify({ amount: '3', merchant: 'Bus', category: 'Food & Dining', categoryTouched: false, day: 'today', savedAt: new Date().toISOString() }) : null); }));
        try {
            render(<QuickExpenseModal visible onClose={jest.fn()} />);
            fireEvent.changeText(amountInput(), '20');
            await act(async () => { release(); });
            expect(amountInput().props.value).toBe('20');
            expect(screen.queryByTestId('expense-draft-line')).toBeNull();
        } finally {
            getItem.mockRestore();
        }
    });
});

describe('QuickExpenseModal prefill', () => {
    // A prefilled name filters the recent chips, so open() can't wait on one.
    const openPrefilled = async () => {
        render(<QuickExpenseModal visible onClose={jest.fn()} />);
        await act(async () => {});
    };

    it('fills amount, name and category, and the name never re-guesses the category', async () => {
        setQuickExpensePrefill({ amount: 3500, description: 'Suya', category: 'Transport' });
        await openPrefilled();
        expect(amountInput().props.value).toBe('3500');
        expect(nameInput().props.value).toBe('Suya');
        await settleSuggestion();
        // "Suya" alone would suggest Food; the prefilled choice stands.
        expect(screen.getByText('Transport')).toBeTruthy();
        expect(Analytics.quickExpenseCategorySuggested).not.toHaveBeenCalled();
    });

    it('without a category, the name suggests one as usual', async () => {
        setQuickExpensePrefill({ amount: 12.5, description: 'Uber' });
        await openPrefilled();
        expect(amountInput().props.value).toBe('12.50');
        await settleSuggestion();
        expect(screen.getByText('Transport')).toBeTruthy();
    });

    it('is taken once: it does not leak into a later open', async () => {
        setQuickExpensePrefill({ description: 'Suya' });
        await openPrefilled();
        expect(nameInput().props.value).toBe('Suya');
        expect(takeQuickExpensePrefill()).toBeNull();
    });

    it('ignores values the sheet cannot use', async () => {
        setQuickExpensePrefill({ amount: -5, description: '   ', category: 'Coffee' });
        await open();
        expect(amountInput().props.value).toBe('');
        expect(nameInput().props.value).toBe('');
        expect(screen.getByText('Food')).toBeTruthy();
    });

    it('an ordinary open starts empty', async () => {
        await open();
        expect(amountInput().props.value).toBe('');
        expect(nameInput().props.value).toBe('');
    });

    // The morning after a planned day: "How much did the night out cost?" opens the form
    // for YESTERDAY with the plan's own words as the note and no amount guessed.
    it('a plan check-in opens on Yesterday with the plan label as the note and the amount pad up', async () => {
        setQuickExpensePrefill({ description: 'Night out', yesterday: true });
        await openPrefilled();
        expect(nameInput().props.value).toBe('Night out');
        expect(amountInput().props.value).toBe('');
        expect(screen.getByText('Yesterday')).toBeTruthy();
        expect(screen.queryByText('Today')).toBeNull();
    });

    it('yesterday alone (a plan with no label) still opens on Yesterday, and the next open is back to Today', async () => {
        setQuickExpensePrefill({ yesterday: true });
        const view = render(<QuickExpenseModal visible onClose={jest.fn()} />);
        await act(async () => {});
        expect(screen.getByText('Yesterday')).toBeTruthy();
        view.unmount();
        await open();
        expect(screen.getByText('Today')).toBeTruthy();
    });
});

/**
 * Presentation. This sheet is mounted at the root for the whole session and
 * opened from OUTSIDE the app — a cold-start `quick_expense` notification tap,
 * a shake, the Siri/widget deep link — i.e. while the launch splash and the
 * Face ID gate can still be up. That is exactly where a transparent native
 * Modal gets orphaned as an invisible window that keeps swallowing taps after
 * its children stop painting, so it has to stay on components/ScreenOverlay.
 */
describe('QuickExpenseModal presentation', () => {
    it('renders nothing while hidden — no overlay left mounted to eat taps', () => {
        const { toJSON } = render(<QuickExpenseModal visible={false} onClose={jest.fn()} />);
        expect(toJSON()).toBeNull();
    });

    it('closes on a backdrop tap', async () => {
        const onClose = jest.fn();
        render(<QuickExpenseModal visible onClose={onClose} />);
        await act(async () => {});
        fireEvent.press(screen.getByTestId('quick-expense-backdrop'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('closes on the X', async () => {
        const onClose = jest.fn();
        render(<QuickExpenseModal visible onClose={onClose} />);
        await act(async () => {});
        fireEvent.press(screen.getByTestId('quick-expense-close'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('is presented through ScreenOverlay, never a transparent native Modal', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '..', 'components', 'QuickExpenseModal.tsx'),
            'utf8',
        );
        expect(src).not.toMatch(/<Modal\b/);
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
        // Raw window insets inside an overlay double-pad the sheet.
        expect(src).not.toMatch(/useSafeAreaInsets/);
        // RN's KeyboardAvoidingView measures itself PARENT-relative; inside an
        // overlay it needs the overlay's own window offset added, which is what
        // OverlayKeyboardAvoidingView does.
        expect(src).not.toMatch(/<KeyboardAvoidingView\b/);
    });
});
/**
 * Launch review 2026-09-27 (5.2): the amount is the only thing Save needs, an
 * unnamed spend files under its category (never remembered as a merchant),
 * "When" backdates yesterday's spend, each open's entry/onAddMoney come from
 * lib/quickExpenseEvents, a typed line like "3.5k bolt" splits into amount +
 * name at Save, Split pushes to /split-bill/create after Save, and the
 * confirmation event only fires once the row AND the balance debit have both
 * landed.
 */
describe('QuickExpenseModal: the one form (launch review 2026-09-27)', () => {
    const mockSuccess = () => {
        const { supabase } = jest.requireMock('../lib/supabase');
        const insert = jest.fn(() => ({ select: () => ({ single: async () => ({ data: { id: 'row-1' }, error: null }) }) }));
        supabase.from = jest.fn(() => ({ insert }));
        supabase.rpc = jest.fn(async () => ({ error: null }));
        return insert;
    };
    const cleanupSupabase = () => {
        const { supabase } = jest.requireMock('../lib/supabase');
        delete supabase.from;
        delete supabase.rpc;
    };
    const pressSave = async (label = 'Save expense') => {
        await act(async () => { fireEvent.press(screen.getByRole('button', { name: label })); });
        await act(async () => { jest.advanceTimersByTime(5000); });
    };
    const openDay = () => fireEvent.press(screen.getByLabelText('Change day'));

    it("an amount-only save files under the category, in the user's language, and is never remembered as a merchant", async () => {
        const insert = mockSuccess();
        try {
            await open();
            fireEvent.changeText(amountInput(), '5');
            await pressSave();
            await waitFor(() => expect(insert).toHaveBeenCalled());
            expect(insert).toHaveBeenCalledWith(
                expect.objectContaining({ amount: -5, merchant: 'Food', category: 'Food' }),
            );
            expect(Analytics.transactionLogged).toHaveBeenCalledWith(
                expect.objectContaining({ category: 'Food', named: false }),
                expect.objectContaining({ persistence: 'server_confirmed' }),
            );
            expect(rememberRecentMerchant).not.toHaveBeenCalled();
        } finally {
            cleanupSupabase();
        }
    });

    it('Yesterday files the row about 24h earlier and marks transaction_logged backdated', async () => {
        const insert = mockSuccess();
        try {
            await open();
            fireEvent.changeText(amountInput(), '6');
            fireEvent.changeText(nameInput(), 'Late toast');
            openDay();
            fireEvent.press(screen.getByTestId('expense-day-yesterday'));
            const before = Date.now();
            await pressSave();
            await waitFor(() => expect(insert).toHaveBeenCalled());
            const createdAt = ((insert.mock.calls as unknown as [{ created_at: string }][])[0][0]).created_at;
            const expected = before - 24 * 60 * 60 * 1000;
            expect(Math.abs(new Date(createdAt).getTime() - expected)).toBeLessThan(60_000);
            expect(Analytics.transactionLogged).toHaveBeenCalledWith(
                expect.objectContaining({ backdated: true }),
                expect.anything(),
            );
        } finally {
            cleanupSupabase();
        }
    });

    it('opens with the noted entry on log_sheet_opened', async () => {
        noteQuickExpenseOpen({ entry: 'plan_card' });
        render(<QuickExpenseModal visible onClose={jest.fn()} />);
        await act(async () => {});
        expect(Analytics.logSheetOpened).toHaveBeenCalledWith({ entry: 'plan_card' }, { journey_id: expect.any(String) });
    });

    it('defaults entry to "unknown" when nothing was noted for this open', async () => {
        render(<QuickExpenseModal visible onClose={jest.fn()} />);
        await act(async () => {});
        expect(Analytics.logSheetOpened).toHaveBeenCalledWith({ entry: 'unknown' }, { journey_id: expect.any(String) });
    });

    it('shows the Expense | Add money switch only when the open carried onAddMoney, and it closes then calls it', async () => {
        const onAddMoney = jest.fn();
        noteQuickExpenseOpen({ onAddMoney });
        const onClose = jest.fn();
        render(<QuickExpenseModal visible onClose={onClose} />);
        await act(async () => {});
        expect(screen.getByTestId('quick-expense-add-money')).toBeTruthy();
        expect(screen.queryByText('Log expense')).toBeNull();
        fireEvent.press(screen.getByTestId('quick-expense-add-money'));
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onAddMoney).toHaveBeenCalledTimes(1);
    });

    it('shows the plain "Log expense" title without onAddMoney', async () => {
        render(<QuickExpenseModal visible onClose={jest.fn()} />);
        await act(async () => {});
        expect(screen.queryByTestId('quick-expense-add-money')).toBeNull();
        expect(screen.getByText('Log expense')).toBeTruthy();
    });

    // previewTypedExpense('3.5k bolt', 'GBP') => { amount: 3500, merchant: 'Bolt' }.
    it('a typed line with no amount splits into amount and name at Save', async () => {
        const insert = mockSuccess();
        try {
            await open();
            fireEvent.changeText(nameInput(), '3.5k bolt');
            await pressSave();
            await waitFor(() => expect(insert).toHaveBeenCalled());
            expect(insert).toHaveBeenCalledWith(
                expect.objectContaining({ amount: -3500, merchant: 'Bolt' }),
            );
        } finally {
            cleanupSupabase();
        }
    });

    it('Split this with others pushes to /split-bill/create with the merchant and amount after Save', async () => {
        mockSuccess();
        try {
            await open();
            fireEvent.changeText(amountInput(), '12.50');
            fireEvent.changeText(nameInput(), 'Dinner');
            fireEvent.press(screen.getByLabelText('Split this with others'));
            await pressSave();
            expect(mockPush).toHaveBeenCalledWith({
                pathname: '/split-bill/create',
                params: { merchant: 'Dinner', amount: '12.50' },
            });
        } finally {
            cleanupSupabase();
        }
    });

    it('fires expense:logged once the row and the wallet debit have both landed', async () => {
        mockSuccess();
        const onLogged = jest.fn();
        const sub = DeviceEventEmitter.addListener(EXPENSE_LOGGED_EVENT, onLogged);
        try {
            await open();
            fireEvent.changeText(amountInput(), '4.50');
            fireEvent.changeText(nameInput(), 'Coffee');
            await pressSave();
            await waitFor(() => expect(onLogged).toHaveBeenCalledWith(
                expect.objectContaining({ id: 'row-1', userId: 'u1', amount: 4.5, currencySymbol: '£', entry: 'unknown' }),
            ));
        } finally {
            sub.remove();
            cleanupSupabase();
        }
    });

    it('never fires expense:logged when the wallet debit fails and the insert is rolled back', async () => {
        const { supabase } = jest.requireMock('../lib/supabase');
        const insert = jest.fn(() => ({ select: () => ({ single: async () => ({ data: { id: 'row-1' }, error: null }) }) }));
        const eqUser = jest.fn(async () => ({ error: null }));
        supabase.from = jest.fn(() => ({ insert, delete: () => ({ eq: () => ({ eq: eqUser }) }) }));
        supabase.rpc = jest.fn(async () => ({ error: { message: 'debit failed' } }));
        const onLogged = jest.fn();
        const sub = DeviceEventEmitter.addListener(EXPENSE_LOGGED_EVENT, onLogged);
        try {
            await open();
            fireEvent.changeText(amountInput(), '4.50');
            fireEvent.changeText(nameInput(), 'Coffee');
            await pressSave();
            await waitFor(() => expect(eqUser).toHaveBeenCalled());
            expect(onLogged).not.toHaveBeenCalled();
        } finally {
            sub.remove();
            cleanupSupabase();
        }
    });

    it("cancels today's logging reminder for the signed-in user after a successful online save", async () => {
        mockSuccess();
        try {
            await open();
            fireEvent.changeText(amountInput(), '3');
            fireEvent.changeText(nameInput(), 'Snack');
            await pressSave();
            await waitFor(() => expect(cancelTodaysLoggingReminder).toHaveBeenCalledWith('u1'));
        } finally {
            cleanupSupabase();
        }
    });

    it('category Subscriptions confirms it as a tracked subscription with the merchant and amount', async () => {
        mockSuccess();
        try {
            await open();
            fireEvent.changeText(amountInput(), '9.99');
            fireEvent.changeText(nameInput(), 'Netflix');
            openCategories();
            fireEvent.press(screen.getByText('Subscriptions'));
            await pressSave();
            await waitFor(() => expect(confirmSubscription).toHaveBeenCalled());
            expect(confirmSubscription).toHaveBeenCalledWith(
                'Netflix', 9.99, 'Subscriptions', expect.any(Number), 'monthly', undefined, undefined, undefined, null,
            );
        } finally {
            cleanupSupabase();
        }
    });

    it('an offline save with Yesterday enqueues created_at about 24h ago', async () => {
        await open();
        mockIsOnline = false;
        fireEvent.changeText(amountInput(), '7');
        fireEvent.changeText(nameInput(), 'Market');
        openDay();
        fireEvent.press(screen.getByTestId('expense-day-yesterday'));
        const before = Date.now();
        await act(async () => {
            fireEvent.press(screen.getByRole('button', { name: 'Save expense offline' }));
            await Promise.resolve();
            jest.advanceTimersByTime(2000);
        });
        await waitFor(() => expect(enqueue).toHaveBeenCalled());
        const queued = (enqueue as jest.Mock).mock.calls[0][0] as { created_at: string };
        const expected = before - 24 * 60 * 60 * 1000;
        expect(Math.abs(new Date(queued.created_at).getTime() - expected)).toBeLessThan(60_000);
    });
});

jest.mock('../modules/expense-dictation', () => ({ ExpenseDictation: null }));

// The review ask counts COMMITTED expenses only (lib/reviewMoments): a row that is merely queued
// offline has not landed, so it must not count towards the 10th.
describe('QuickExpenseModal and the review counter', () => {
    const { noteExpenseLoggedForReview } = jest.requireMock('../lib/reviewMoments') as { noteExpenseLoggedForReview: jest.Mock };
    const cleanup = () => {
        const { supabase } = jest.requireMock('../lib/supabase');
        delete supabase.from;
        delete supabase.rpc;
    };
    const save = async (label: string) => {
        await act(async () => { fireEvent.press(screen.getByRole('button', { name: label })); await Promise.resolve(); });
        await act(async () => { jest.advanceTimersByTime(5000); });
    };

    afterEach(() => cleanup());

    it('counts an expense that was committed (the online path)', async () => {
        const { supabase } = jest.requireMock('../lib/supabase');
        const insert = jest.fn(() => ({ select: () => ({ single: async () => ({ data: { id: 'row-1' }, error: null }) }) }));
        supabase.from = jest.fn(() => ({ insert }));
        supabase.rpc = jest.fn(async () => ({ error: null }));
        await open();
        fireEvent.changeText(amountInput(), '5');
        fireEvent.changeText(nameInput(), 'Coffee');
        await save('Save expense');
        await waitFor(() => expect(insert).toHaveBeenCalled());
        await waitFor(() => expect(noteExpenseLoggedForReview).toHaveBeenCalledWith('u1', expect.anything()));
    });

    it('does not count an expense that was only queued offline', async () => {
        mockIsOnline = false;
        await open();
        fireEvent.changeText(amountInput(), '5');
        fireEvent.changeText(nameInput(), 'Coffee');
        await save('Save expense offline');
        await waitFor(() => expect(enqueue).toHaveBeenCalled());
        expect(noteExpenseLoggedForReview).not.toHaveBeenCalled();
    });

    it('does not count an expense the network-failure fallback queued either', async () => {
        const { supabase } = jest.requireMock('../lib/supabase');
        const insert = jest.fn(() => ({ select: () => ({ single: async () => ({ data: null, error: { message: 'Network request failed' } }) }) }));
        supabase.from = jest.fn(() => ({ insert }));
        supabase.rpc = jest.fn(async () => ({ error: null }));
        await open();
        fireEvent.changeText(amountInput(), '5');
        fireEvent.changeText(nameInput(), 'Coffee');
        await save('Save expense');
        await waitFor(() => expect(enqueue).toHaveBeenCalled());
        expect(noteExpenseLoggedForReview).not.toHaveBeenCalled();
    });
});

// Schema 2 (final_design.md §A.2): each open of the sheet is one expense journey.
// Every captured journey event is checked against the catalogue on its own (RULE 7),
// and none may carry what was typed: merchant, amount, row id or the save's op id.
describe('Quick Expense: the expense journey (analytics)', () => {
    const { track } = jest.requireMock('../lib/analytics') as { track: jest.Mock };
    const txnIdempotency = jest.requireMock('../lib/txnIdempotency') as { isDuplicateTxnInsertError: (e: unknown) => boolean };
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

    const events = (): [string, Record<string, unknown>][] => {
        const list = track.mock.calls
            .filter(([name]) => String(name).startsWith('expense_'))
            .map(([name, props]) => [name as string, props as Record<string, unknown>] as [string, Record<string, unknown>]);
        for (const [name, props] of list) {
            const before = getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length;
            expect(validateCanonical(name, props).edits).toBe(0);
            expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length).toBe(before);
        }
        return list;
    };
    const names = () => events().map(([name]) => name);
    const last = (name: string) => events().filter(([n]) => n === name).pop()?.[1];
    const pressSave = async (label = 'Save expense') => {
        await act(async () => { fireEvent.press(screen.getByRole('button', { name: label })); });
        await act(async () => { jest.advanceTimersByTime(5000); });
    };
    const mockSupabase = (opts: { insertError?: unknown; rpcError?: unknown } = {}) => {
        const { supabase } = jest.requireMock('../lib/supabase');
        const insert = jest.fn(() => ({
            select: () => ({ single: async () => (opts.insertError ? { data: null, error: opts.insertError } : { data: { id: 'row-1' }, error: null }) }),
        }));
        const eqUser = jest.fn(async () => ({ error: null }));
        supabase.from = jest.fn(() => ({ insert, delete: () => ({ eq: () => ({ eq: eqUser }) }) }));
        supabase.rpc = jest.fn(async () => ({ error: opts.rpcError ?? null }));
        return { insert, eqUser };
    };
    const noLeak = () => {
        const sent = JSON.stringify(events());
        for (const value of ['Greggs', '4.5', '4.50', 'row-1', 'op-1', 'ext-op-1', 'Costa']) expect(sent).not.toContain(value);
    };

    afterEach(() => {
        const { supabase } = jest.requireMock('../lib/supabase');
        delete supabase.from;
        delete supabase.rpc;
        txnIdempotency.isDuplicateTxnInsertError = () => false;
    });

    it('F1 typed online: one journey from the first draw to a saved end, and every record carries it', async () => {
        const { insert } = mockSupabase();
        const onLogged = jest.fn();
        const sub = DeviceEventEmitter.addListener(EXPENSE_LOGGED_EVENT, onLogged);
        try {
            noteQuickExpenseOpen({ entry: 'home' });
            await open();
            fireEvent.changeText(amountInput(), '4.50');
            fireEvent.changeText(nameInput(), 'Greggs');
            await pressSave();
            await waitFor(() => expect(insert).toHaveBeenCalled());
            await waitFor(() => expect(names()).toContain('expense_journey_ended'));
        } finally {
            sub.remove();
        }
        expect(names()).toEqual(['expense_journey_started', 'expense_journey_ended']);
        const started = last('expense_journey_started')!;
        expect(started).toMatchObject({
            surface: 'quick_expense', entry_point: 'home_fab', start_kind: 'user_open', legacy_entry: 'home', prefill_kind: 'none',
        });
        expect(started.journey_id).toMatch(UUID);
        expect(last('expense_journey_ended')).toMatchObject({
            journey_id: started.journey_id, outcome: 'saved', persistence: 'server_confirmed', last_stage: 'done',
            attempt_count: 1, save_try_count: 1, error_count: 0, methods_path: 'typed', final_input_method: 'typed',
            items_saved_band: '1', items_queued: 0, log_delay: 'same_day', named: true, prefill_kind: 'none',
            category_choice: 'auto', surfaces_path: 'quick_expense',
        });
        expect(typeof last('expense_journey_ended')!.form_ms).toBe('number');
        // The legacy events and the toast's payload carry the same journey.
        expect(Analytics.logSheetOpened).toHaveBeenCalledWith({ entry: 'home' }, { journey_id: started.journey_id });
        expect(Analytics.transactionLogged).toHaveBeenCalledWith(
            expect.objectContaining({ surface: 'quick_expense', entry: 'home' }),
            { journey_id: started.journey_id, direction: 'expense', currency_iso: 'GBP', persistence: 'server_confirmed' },
        );
        expect(onLogged).toHaveBeenCalledWith(expect.objectContaining({ id: 'row-1', journeyId: started.journey_id }));
        noLeak();
    });

    it('a vault-held open is not a journey until drawn; a re-lock is a suspension, never a second start', async () => {
        const onClose = jest.fn();
        const view = render(<QuickExpenseModal visible suspended onClose={onClose} />);
        await act(async () => {});
        expect(names()).toEqual([]);
        view.rerender(<QuickExpenseModal visible suspended={false} onClose={onClose} />);
        await act(async () => {});
        view.rerender(<QuickExpenseModal visible suspended onClose={onClose} />);
        view.rerender(<QuickExpenseModal visible suspended={false} onClose={onClose} />);
        await act(async () => {});
        expect(names()).toEqual(['expense_journey_started']);
        fireEvent.press(screen.getByTestId('quick-expense-close'));
        expect(last('expense_journey_ended')).toMatchObject({
            outcome: 'abandoned', exit_via: 'close_button', suspended_count: 1, had_amount: false, had_name: false, last_stage: 'form',
        });
    });

    it('F4 cancel: the X with an amount typed is abandoned at close_button, had_amount true', async () => {
        noteQuickExpenseOpen({ entry: 'push' });
        await open();
        fireEvent.changeText(amountInput(), '4.50');
        fireEvent.press(screen.getByTestId('quick-expense-close'));
        expect(names()).toEqual(['expense_journey_started', 'expense_journey_ended']);
        expect(last('expense_journey_started')).toMatchObject({ entry_point: 'push_quick_add' });
        expect(last('expense_journey_ended')).toMatchObject({
            outcome: 'abandoned', exit_via: 'close_button', had_amount: true, had_name: false, save_try_count: 0, persistence: 'none',
        });
        noLeak();
    });

    it('the backdrop and the system back are their own exits', async () => {
        await open();
        fireEvent.press(screen.getByTestId('quick-expense-backdrop'));
        expect(last('expense_journey_ended')).toMatchObject({ exit_via: 'backdrop' });
        track.mockClear();
        __resetExpenseJourneysForTests();
        const view = render(<QuickExpenseModal visible onClose={jest.fn()} />);
        await act(async () => {});
        act(() => { view.getAllByTestId('quick-expense-overlay')[0].props.onAccessibilityEscape(); });
        expect(last('expense_journey_ended')).toMatchObject({ exit_via: 'system_back' });
    });

    it('Add money is a switched task', async () => {
        noteQuickExpenseOpen({ entry: 'home', onAddMoney: jest.fn() });
        render(<QuickExpenseModal visible onClose={jest.fn()} />);
        await act(async () => {});
        fireEvent.press(screen.getByTestId('quick-expense-add-money'));
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'abandoned', exit_via: 'switched_task', switched_to: 'add_money' });
    });

    it('the open closed from outside still ends its journey', async () => {
        const view = render(<QuickExpenseModal visible onClose={jest.fn()} />);
        await act(async () => {});
        view.rerender(<QuickExpenseModal visible={false} onClose={jest.fn()} />);
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'abandoned', exit_via: 'unknown' });
    });

    it('F6 offline save: the queued row carries the journey; ended saved local_queued (no save_result)', async () => {
        mockIsOnline = false;
        await open();
        fireEvent.changeText(amountInput(), '4.50');
        fireEvent.changeText(nameInput(), 'Greggs');
        await pressSave('Save expense offline');
        await waitFor(() => expect(enqueue).toHaveBeenCalled());
        const started = last('expense_journey_started')!;
        const queued = (enqueue as jest.Mock).mock.calls[0][0] as { analytics?: Record<string, unknown> };
        expect(queued.analytics).toEqual({ qk: expect.stringMatching(UUID), jid: started.journey_id, origin: 'qe_offline', input_method: 'typed' });
        expect(names()).toEqual(['expense_journey_started', 'expense_journey_ended']);
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'saved', persistence: 'local_queued', items_queued: 1 });
        expect(Analytics.transactionLogged).toHaveBeenCalledWith(
            expect.objectContaining({ category: expect.any(String) }),
            expect.objectContaining({ journey_id: started.journey_id, persistence: 'local_queued' }),
        );
        noLeak();
    });

    it('a network failure keeps the write-ahead row (origin qe_write_ahead, no second enqueue) and ends saved with net_fallback', async () => {
        mockSupabase({ insertError: { message: 'Network request failed' } });
        await open();
        fireEvent.changeText(amountInput(), '4.50');
        await pressSave();
        await waitFor(() => expect(names()).toContain('expense_journey_ended'));
        expect(enqueue).toHaveBeenCalledTimes(1);
        const queued = (enqueue as jest.Mock).mock.calls[0][0] as { analytics?: Record<string, unknown> };
        expect(queued.analytics).toMatchObject({ origin: 'qe_write_ahead', input_method: 'typed' });
        expect(dequeue).not.toHaveBeenCalled();
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'saved', persistence: 'local_queued', net_fallback: true });
    });

    it('when the write-ahead write itself fails, a network failure still queues it as qe_net_fallback', async () => {
        (enqueue as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
        mockSupabase({ insertError: { message: 'Network request failed' } });
        await open();
        fireEvent.changeText(amountInput(), '4.50');
        await pressSave();
        await waitFor(() => expect(names()).toContain('expense_journey_ended'));
        expect(enqueue).toHaveBeenCalledTimes(2);
        const queued = (enqueue as jest.Mock).mock.calls[1][0] as { analytics?: Record<string, unknown> };
        expect(queued.analytics).toMatchObject({ origin: 'qe_net_fallback', input_method: 'typed' });
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'saved', persistence: 'local_queued', net_fallback: true });
    });

    it('an insert error leaves the write-ahead row queued: a partial save with its error, journey ends partially_saved', async () => {
        mockSupabase({ insertError: { code: '42501', message: 'permission denied for table transactions' } });
        await open();
        fireEvent.changeText(amountInput(), '4.50');
        await pressSave();
        await waitFor(() => expect(names()).toContain('expense_journey_ended'));
        expect(dequeue).not.toHaveBeenCalled();
        expect(last('expense_save_result')).toMatchObject({ outcome: 'partial', error_code: 'permission', save_try: 1, input_method: 'typed', items_queued_band: '1' });
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'partially_saved', persistence: 'local_queued', items_queued: 1, error_code: 'permission', last_stage: 'done' });
    });

    it('an insert error with nothing queued (the local write failed) is still a plain failed save', async () => {
        (enqueue as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
        mockSupabase({ insertError: { code: '42501', message: 'permission denied for table transactions' } });
        await open();
        fireEvent.changeText(amountInput(), '4.50');
        await pressSave();
        await waitFor(() => expect(names()).toContain('expense_journey_ended'));
        expect(last('expense_save_result')).toMatchObject({ outcome: 'failed', error_code: 'permission', save_try: 1, input_method: 'typed' });
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'failed', exit_via: 'unknown', error_code: 'permission', last_stage: 'saving_server' });
    });

    it('a rolled-back wallet debit is rpc_wallet_failed', async () => {
        mockSupabase({ rpcError: { message: 'debit failed' } });
        await open();
        fireEvent.changeText(amountInput(), '4.50');
        await pressSave();
        await waitFor(() => expect(names()).toContain('expense_journey_ended'));
        expect(last('expense_save_result')).toMatchObject({ outcome: 'failed', error_code: 'rpc_wallet_failed' });
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'failed', error_code: 'rpc_wallet_failed' });
    });

    it('a lost-response replay (23505) is saved, as a duplicate, with no transaction_logged', async () => {
        mockSupabase({ insertError: { code: '23505', message: 'duplicate key' } });
        txnIdempotency.isDuplicateTxnInsertError = () => true;
        await open();
        fireEvent.changeText(amountInput(), '4.50');
        await pressSave();
        await waitFor(() => expect(names()).toContain('expense_journey_ended'));
        expect(names()).toEqual(['expense_journey_started', 'expense_journey_ended']);
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'saved', persistence: 'server_confirmed', items_duplicate_band: '1' });
        expect(Analytics.transactionLogged).not.toHaveBeenCalled();
    });

    it('Scan transactions hands the journey to the scanner: no end here, the scanner continues it', async () => {
        await open();
        fireEvent.press(screen.getByRole('button', { name: 'Scan transactions' }));
        expect(mockPush).toHaveBeenCalledWith('/scan-expenses');
        expect(names()).toEqual(['expense_journey_started']);
        const { beginExpenseJourney } = jest.requireActual('../lib/expenseJourney') as typeof import('../lib/expenseJourney');
        const scanner = beginExpenseJourney({ surface: 'scanner', startKind: 'user_open', userId: 'u1' });
        expect(scanner.id).toBe(last('expense_journey_started')!.journey_id);
        expect(names()).toEqual(['expense_journey_started']);
        scanner.end({ exitVia: 'header_back' });
        expect(last('expense_journey_ended')).toMatchObject({ surfaces_path: 'quick_expense>scanner', entry_point: 'unknown' });
    });

    it('the locked scan link is a blocked screenshot attempt; the journey goes on', async () => {
        mockScanAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        await open();
        fireEvent.press(screen.getByRole('button', { name: 'Tired of typing? Screenshot it with Pro' }));
        expect(last('expense_capture_result')).toMatchObject({
            input_method: 'screenshot_scan', outcome: 'blocked', error_code: 'pro_required', attempt_index: 1,
        });
        expect(names()).not.toContain('expense_journey_ended');
        // The Pro sheet is over the draft (and hides it from the accessibility tree).
        fireEvent.press(screen.getByTestId('quick-expense-close', { includeHiddenElements: true }));
        expect(last('expense_journey_ended')).toMatchObject({
            outcome: 'abandoned', methods_path: 'screenshot_scan', attempt_count: 1, blocked_count: 1, final_input_method: 'screenshot_scan',
        });
    });

    it('the check-in redirect starts as a system redirect', async () => {
        noteQuickExpenseOpen({ entry: 'check_in', entryPoint: 'check_in_redirect' });
        await open();
        expect(last('expense_journey_started')).toMatchObject({
            entry_point: 'check_in_redirect', start_kind: 'system_redirect', legacy_entry: 'check_in',
        });
    });

    it('the feature tour entry point overrides the legacy "home" mapping', async () => {
        noteQuickExpenseOpen({ entry: 'home', entryPoint: 'feature_tour' });
        await open();
        expect(last('expense_journey_started')).toMatchObject({ entry_point: 'feature_tour', legacy_entry: 'home' });
    });

    it('a recent chip whose amount is then changed is saved as a corrected recent-chip prefill', async () => {
        mockSupabase();
        await open();
        fireEvent.press(screen.getByLabelText('Costa Coffee'));
        fireEvent.changeText(amountInput(), '3.20');
        await pressSave();
        await waitFor(() => expect(names()).toContain('expense_journey_ended'));
        expect(last('expense_journey_ended')).toMatchObject({
            prefill_kind: 'recent_chip', corrected_fields: ['amount'], category_choice: 'prefill', named: true,
        });
        noLeak();
    });

    it('a whisper prefill starts as whisper, and a category the user picks is their choice', async () => {
        mockSupabase();
        setQuickExpensePrefill({ amount: 12.5, description: 'Uber' });
        noteQuickExpenseOpen({ entry: 'whisper' });
        render(<QuickExpenseModal visible onClose={jest.fn()} />);
        await act(async () => {});
        expect(last('expense_journey_started')).toMatchObject({ entry_point: 'whisper', prefill_kind: 'whisper' });
        openCategories();
        fireEvent.press(screen.getByText('Health'));
        await pressSave();
        await waitFor(() => expect(names()).toContain('expense_journey_ended'));
        expect(last('expense_journey_ended')).toMatchObject({ prefill_kind: 'whisper', category_choice: 'user' });
        expect(last('expense_journey_ended')!.corrected_fields).toBeUndefined();
    });
});

/**
 * Logging-habit gate (4 Nov 2026): a "Yesterday" purchase dated BEFORE the last balance check-in is already in the balance that
 * check-in set, so it is filed as history (source statement_import, no wallet RPC) instead of taking the wallet down a second time.
 * On the check-in's own day the person is asked once. Today's entries are always after the check-in and never ask.
 */
describe('QuickExpenseModal: old history vs the last balance check-in (logging-habit gate)', () => {
    const DAY = 24 * 60 * 60 * 1000;
    // An earlier describe in this file spies on AsyncStorage.getItem and leaves it returning undefined, so this block
    // serves the one key it needs itself.
    let storedCheckIn: string | null = null;
    let getItemSpy: jest.SpyInstance;
    beforeEach(() => {
        storedCheckIn = null;
        getItemSpy = jest.spyOn(AsyncStorage, 'getItem').mockImplementation(async (key: string) =>
            key === '@stashai:balance_checkin_last:u1' ? storedCheckIn : null);
    });
    afterEach(() => getItemSpy.mockRestore());
    const checkInAgo = async (ms: number) => { storedCheckIn = new Date(Date.now() - ms).toISOString(); };
    const mockSuccess = () => {
        const { supabase } = jest.requireMock('../lib/supabase');
        const insert = jest.fn(() => ({ select: () => ({ single: async () => ({ data: { id: 'row-1' }, error: null }) }) }));
        const rpc = jest.fn(async () => ({ error: null }));
        supabase.from = jest.fn(() => ({ insert }));
        supabase.rpc = rpc;
        return { insert, rpc };
    };
    const cleanupSupabase = () => {
        const { supabase } = jest.requireMock('../lib/supabase');
        delete supabase.from;
        delete supabase.rpc;
    };
    const pressSave = async () => {
        await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Save expense' })); });
        await act(async () => { jest.advanceTimersByTime(5000); });
    };
    const fillYesterday = async () => {
        await open();
        fireEvent.changeText(amountInput(), '6');
        fireEvent.changeText(nameInput(), 'Late toast');
        fireEvent.press(screen.getByLabelText('Change day'));
        fireEvent.press(screen.getByTestId('expense-day-yesterday'));
    };
    const walletCalls = (rpc: jest.Mock) => rpc.mock.calls.filter((c) => c[0] === 'adjust_wallet_balance');

    it('Yesterday, check-in made TODAY (a day later): history, no wallet move', async () => {
        const { insert, rpc } = mockSuccess();
        try {
            await checkInAgo(60_000);
            await fillYesterday();
            await pressSave();
            await waitFor(() => expect(insert).toHaveBeenCalled());
            expect(insert).toHaveBeenCalledWith(expect.objectContaining({ amount: -6, source: 'statement_import' }));
            expect(walletCalls(rpc)).toHaveLength(0);
        } finally {
            cleanupSupabase();
        }
    });

    it('Yesterday, check-in two days ago: the purchase is after it, so the wallet moves as before and the row has no history source', async () => {
        const { insert, rpc } = mockSuccess();
        try {
            await checkInAgo(2 * DAY);
            await fillYesterday();
            await pressSave();
            await waitFor(() => expect(insert).toHaveBeenCalled());
            const row = (insert.mock.calls as unknown as [Record<string, unknown>][])[0][0];
            expect(row).not.toHaveProperty('source');
            expect(walletCalls(rpc)).toEqual([['adjust_wallet_balance', { p_user_id: 'u1', p_delta: -6 }]]);
        } finally {
            cleanupSupabase();
        }
    });

    it('Yesterday, no check-in on record: unchanged (wallet moves)', async () => {
        const { insert, rpc } = mockSuccess();
        try {
            await fillYesterday();
            await pressSave();
            await waitFor(() => expect(insert).toHaveBeenCalled());
            expect(walletCalls(rpc)).toHaveLength(1);
        } finally {
            cleanupSupabase();
        }
    });

    it('Today\'s entry after a check-in made earlier today never asks and moves the wallet', async () => {
        const { insert, rpc } = mockSuccess();
        const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        try {
            await checkInAgo(60_000);
            await open();
            fireEvent.changeText(amountInput(), '4');
            fireEvent.changeText(nameInput(), 'Coffee');
            await pressSave();
            await waitFor(() => expect(insert).toHaveBeenCalled());
            expect(alert).not.toHaveBeenCalled();
            expect(walletCalls(rpc)).toHaveLength(1);
        } finally {
            alert.mockRestore();
            cleanupSupabase();
        }
    });

    describe('on the check-in\'s own day (check-in made yesterday, purchase dated yesterday)', () => {
        const run = async (button: 'Before' | 'After') => {
            const { insert, rpc } = mockSuccess();
            const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
            try {
                await checkInAgo(DAY);
                await fillYesterday();
                await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Save expense' })); });
                await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
                // nothing is written until it is answered
                expect(insert).not.toHaveBeenCalled();
                expect(alert.mock.calls[0][0]).toBe('Was this before or after you updated your balance?');
                const buttons = alert.mock.calls[0][2] as { text: string; onPress: () => void }[];
                expect(buttons.map((b) => b.text)).toEqual(['Before', 'After']);
                await act(async () => { buttons.find((b) => b.text === button)!.onPress(); });
                await act(async () => { jest.advanceTimersByTime(5000); });
                await waitFor(() => expect(insert).toHaveBeenCalled());
                return { insert, rpc };
            } finally {
                alert.mockRestore();
            }
        };

        it('"Before": filed as history, no wallet move', async () => {
            try {
                const { insert, rpc } = await run('Before');
                expect(insert).toHaveBeenCalledWith(expect.objectContaining({ source: 'statement_import' }));
                expect(walletCalls(rpc)).toHaveLength(0);
            } finally {
                cleanupSupabase();
            }
        });

        it('"After": a normal expense, the wallet moves', async () => {
            try {
                const { insert, rpc } = await run('After');
                expect((insert.mock.calls as unknown as [Record<string, unknown>][])[0][0]).not.toHaveProperty('source');
                expect(walletCalls(rpc)).toHaveLength(1);
            } finally {
                cleanupSupabase();
            }
        });
    });

    it('offline: the decision is stamped on the queued row (source + skipWalletAdjust), so the replay cannot debit', async () => {
        await checkInAgo(60_000);
        await open();
        mockIsOnline = false;
        fireEvent.changeText(amountInput(), '7');
        fireEvent.changeText(nameInput(), 'Market');
        fireEvent.press(screen.getByLabelText('Change day'));
        fireEvent.press(screen.getByTestId('expense-day-yesterday'));
        await act(async () => {
            fireEvent.press(screen.getByRole('button', { name: 'Save expense offline' }));
            await Promise.resolve();
            jest.advanceTimersByTime(2000);
        });
        await waitFor(() => expect(enqueue).toHaveBeenCalled());
        expect((enqueue as jest.Mock).mock.calls[0][0]).toMatchObject({ source: 'statement_import', skipWalletAdjust: true });
    });
});
