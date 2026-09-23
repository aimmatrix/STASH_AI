import React from 'react';
import { rememberWalletCurrency } from '../lib/walletCurrency';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const mockEnqueue = jest.fn().mockResolvedValue(undefined);
const mockGetUser = jest.fn();
const mockRefreshPending = jest.fn().mockResolvedValue(undefined);
const mockNotify = jest.fn().mockResolvedValue(undefined);
let mockOnline = false;
const mockBillingUpdate = jest.fn().mockResolvedValue(undefined);
const mockInsert = jest.fn(() => ({ select: () => ({ single: async () => ({ data: { id: 'saved' }, error: null }) }) }));
const mockRpc = jest.fn().mockResolvedValue({ error: null });
const mockPush = jest.fn();
const mockOpenGlobalPaywall = jest.fn((_key?: string) => true);
const mockScanRefresh = jest.fn(async () => {});
const mockScanUpsellTapped = jest.fn();
let mockScanAccess = { loading: false, isPro: true, freeLeft: null as number | null, canScan: true };
let mockSheetOnChange: ((index: number) => void) | null = null;
let mockSheetOnAnimate: ((fromIndex: number, toIndex: number) => void) | null = null;
/** What the sheet's on-open cached allowance read returns (the scanner writes it). */
let mockCachedAllowance: { remaining: number; cap: number; fetchedAt: string } | null = null;
const mockReadCachedAllowance = jest.fn(async (_userId: string) => mockCachedAllowance);

jest.mock('@gorhom/bottom-sheet', () => {
    const React = require('react');
    const { View, ScrollView } = require('react-native');
    return {
        __esModule: true,
        default: React.forwardRef(({ children, footerComponent: Footer, onChange, onAnimate }: any, ref: any) => {
            mockSheetOnChange = onChange ?? null;
            mockSheetOnAnimate = onAnimate ?? null;
            return <View>{children}{Footer ? <Footer /> : null}</View>;
        }),
        BottomSheetScrollView: ScrollView,
        BottomSheetFooter: View,
    };
});
jest.mock('../components/BottomSheetTextInput', () => ({ BottomSheetTextInput: require('react-native').TextInput }));
jest.mock('../components/Text', () => ({ Text: require('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: require('react-native').Pressable }));
jest.mock('../components/FeatureNudgeCard', () => ({ FeatureNudgeCard: () => null }));
jest.mock('../components/animations/ReceiptScanBeam', () => ({ ReceiptScanBeam: () => null }));
jest.mock('../hooks/useReceiptExpense', () => {
    const receipt = { status: 'idle', runId: 0, run: jest.fn(), reset: jest.fn() };
    return { useReceiptExpense: () => receipt };
});
jest.mock('../components/SiriShortcutSetupSheet', () => ({ SiriShortcutSetupSheet: () => null }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 20 }) }));
jest.mock('expo-haptics', () => ({ notificationAsync: (...args: any[]) => mockNotify(...args), NotificationFeedbackType: { Success: 'success' } }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
jest.mock('../context/ProStatusContext', () => ({ openGlobalPaywall: (key?: string) => mockOpenGlobalPaywall(key) }));
jest.mock('../hooks/useScanAccess', () => ({ useScanAccess: () => ({ ...mockScanAccess, refresh: mockScanRefresh }) }));
jest.mock('../lib/scanAllowance', () => ({ readCachedScanAllowance: (userId: string) => mockReadCachedAllowance(userId) }));
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: mockOnline, refreshPendingCount: mockRefreshPending }) }));
jest.mock('../hooks/useFeatureNudge', () => ({ useFeatureNudge: () => ({ visible: false }) }));
jest.mock('../lib/accountOptions', () => ({ fetchBankAccountOptions: jest.fn().mockResolvedValue([]), accountDisplayLabel: jest.fn() }));
jest.mock('../lib/subscriptionDetector', () => ({ confirmSubscription: jest.fn() }));
jest.mock('../lib/subscriptionBilling', () => ({ advanceSubscriptionIfMatch: (...args: any[]) => mockBillingUpdate(...args) }));
jest.mock('../lib/supabase', () => ({ supabase: { auth: { getUser: (...args: any[]) => mockGetUser(...args) }, from: () => ({ insert: mockInsert }), rpc: (...args: any[]) => mockRpc(...args) } }));
jest.mock('../lib/wallet', () => ({ getManualWalletBalance: jest.fn().mockResolvedValue(100) }));
jest.mock('../lib/offlineQueue', () => ({ enqueue: (...args: any[]) => mockEnqueue(...args) }));
jest.mock('../lib/solonTrigger', () => ({ evaluateTransactionForSolon: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/analytics', () => ({
    Analytics: { transactionLogged: jest.fn(), logSheetScanTapped: jest.fn(), scanUpsellTapped: (...args: any[]) => mockScanUpsellTapped(...args) },
    markActivatedOnce: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/referral', () => ({ claimReferrerRewardOnce: jest.fn() }));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundup: jest.fn() }));
jest.mock('../lib/walletName', () => ({ getWalletDisplayName: () => 'Wallet', useWalletDisplayName: jest.fn() }));
jest.mock('react-native-get-random-values', () => ({}));
jest.mock('uuid', () => ({ v4: () => 'test-expense-id' }));

import { TransactionBottomSheet } from '../components/TransactionBottomSheet';

describe('expense entry', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockOnline = false;
        mockScanAccess = { loading: false, isPro: true, freeLeft: null, canScan: true };
        mockCachedAllowance = null;
        mockScanRefresh.mockImplementation(async () => {});
        mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    });

    it('shows the amount straight away, with the scan card hopping to the scanner', async () => {
        mockOnline = true;
        const screen = render(<TransactionBottomSheet onTransactionAdded={jest.fn()} />);
        await act(async () => {});
        expect(screen.getByLabelText('Expense amount')).toBeTruthy();
        fireEvent.press(screen.getByRole('button', { name: 'Scan bank app' }));
        expect(mockPush).toHaveBeenCalledWith('/scan-expenses');
    });

    // 2026-09-23: free scan used → no scan cards, only the Pro link, which
    // opens the paywall over the sheet (the draft stays underneath).
    it('locked: hides both scan cards and the Pro link opens the paywall', async () => {
        mockOnline = true;
        mockScanAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        const screen = render(<TransactionBottomSheet onTransactionAdded={jest.fn()} />);
        await act(async () => {});
        expect(screen.queryByText('Scan bank app')).toBeNull();
        expect(screen.queryByText('Scan receipt')).toBeNull();
        fireEvent.press(screen.getByRole('button', { name: 'Tired of typing? Screenshot it with Pro' }));
        expect(mockScanUpsellTapped).toHaveBeenCalledWith({ surface: 'log_sheet' });
        expect(mockOpenGlobalPaywall).toHaveBeenCalledWith('scanReceipts');
        expect(mockPush).not.toHaveBeenCalled();
    });

    it('Pro: both scan cards', async () => {
        mockOnline = true;
        const screen = render(<TransactionBottomSheet onTransactionAdded={jest.fn()} />);
        await act(async () => {});
        expect(screen.getByRole('button', { name: 'Scan bank app' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Scan receipt' })).toBeTruthy();
    });

    // A free scan left is unchanged: both cards (receipt scanning stays Pro,
    // so that card opens the paywall as it always has), and no Pro link.
    it('unlocked (a free scan left) is unchanged: both cards and no Pro link', async () => {
        mockOnline = true;
        mockScanAccess = { loading: false, isPro: false, freeLeft: 1, canScan: true };
        const screen = render(<TransactionBottomSheet onTransactionAdded={jest.fn()} />);
        await act(async () => {});
        expect(screen.queryByText('Tired of typing? Screenshot it with Pro')).toBeNull();
        expect(screen.getByRole('button', { name: 'Scan receipt' })).toBeTruthy();
        fireEvent.press(screen.getByRole('button', { name: 'Scan bank app' }));
        expect(mockPush).toHaveBeenCalledWith('/scan-expenses');
        expect(mockOpenGlobalPaywall).not.toHaveBeenCalled();
    });

    it('keeps both scan cards, inert, while access is still loading and no free scan is known', async () => {
        mockOnline = true;
        mockScanAccess = { loading: true, isPro: false, freeLeft: null, canScan: false };
        const screen = render(<TransactionBottomSheet onTransactionAdded={jest.fn()} />);
        await act(async () => {});
        const bank = screen.getByRole('button', { name: 'Scan bank app' });
        expect(bank.props.accessibilityState.disabled).toBe(true);
        expect(screen.queryByText('Tired of typing? Screenshot it with Pro')).toBeNull();
        fireEvent.press(bank);
        expect(mockPush).not.toHaveBeenCalled();
    });

    it('re-reads the free-scan allowance as the sheet starts to open, once per open, for free accounts only', async () => {
        mockScanAccess = { loading: false, isPro: false, freeLeft: 1, canScan: true };
        const screen = render(<TransactionBottomSheet onTransactionAdded={jest.fn()} />);
        await act(async () => {});
        expect(mockScanRefresh).not.toHaveBeenCalled();
        await act(async () => { mockSheetOnAnimate?.(-1, 0); });
        expect(mockReadCachedAllowance).toHaveBeenCalledWith('user-1');
        expect(mockScanRefresh).toHaveBeenCalledTimes(1);
        // The open settling doesn't start a second read.
        await act(async () => { mockSheetOnChange?.(0); });
        expect(mockScanRefresh).toHaveBeenCalledTimes(1);
        // Closed and opened again (without an animation): one more.
        await act(async () => { mockSheetOnChange?.(-1); });
        await act(async () => { mockSheetOnChange?.(0); });
        expect(mockScanRefresh).toHaveBeenCalledTimes(2);
        await act(async () => { mockSheetOnChange?.(-1); });
        mockScanAccess = { loading: false, isPro: true, freeLeft: null, canScan: true };
        screen.rerender(<TransactionBottomSheet onTransactionAdded={jest.fn()} />);
        await act(async () => { mockSheetOnAnimate?.(-1, 0); });
        await act(async () => { mockSheetOnChange?.(0); });
        expect(mockScanRefresh).toHaveBeenCalledTimes(2);
    });

    // Review 2026-09-23: the dashboard keeps this sheet mounted while the
    // scanner spends the free scan. Its own copy still says 1; the cache the
    // scanner's re-read wrote says 0, and wins before the live re-read lands.
    it('a free scan spent in the scanner since the last open: only the Pro link, before the live re-read lands', async () => {
        mockOnline = true;
        mockScanAccess = { loading: false, isPro: false, freeLeft: 1, canScan: true };
        mockCachedAllowance = { remaining: 0, cap: 1, fetchedAt: '2026-09-23T20:30:00Z' };
        mockScanRefresh.mockImplementationOnce(() => new Promise<void>(() => {}));
        const screen = render(<TransactionBottomSheet onTransactionAdded={jest.fn()} />);
        await act(async () => {});
        await act(async () => { mockSheetOnAnimate?.(-1, 0); });
        expect(screen.queryByText('Scan bank app')).toBeNull();
        expect(screen.queryByText('Scan receipt')).toBeNull();
        expect(screen.getByRole('button', { name: 'Tired of typing? Screenshot it with Pro' })).toBeTruthy();
    });

    it('picks a category inline and keeps the draft', async () => {
        mockOnline = true;
        const screen = render(<TransactionBottomSheet onTransactionAdded={jest.fn()} />);
        await act(async () => {});
        fireEvent.changeText(screen.getByLabelText('Expense amount'), '8.50');
        fireEvent.changeText(screen.getByLabelText('Expense name'), 'Lunch');
        expect(screen.queryByText('Transport')).toBeNull();
        fireEvent.press(screen.getByLabelText('Change category'));
        fireEvent.press(screen.getByText('Transport'));
        expect(screen.queryByText('Health')).toBeNull();
        expect(screen.getByText('Transport')).toBeTruthy();
        expect(screen.getByLabelText('Expense amount').props.value).toBe('8.50');
        expect(screen.getByLabelText('Expense name').props.value).toBe('Lunch');
        expect(screen.getByRole('button', { name: 'Save expense' }).props.accessibilityState.disabled).toBe(false);
    });

    it('enables the visible save action only when amount and name are entered', async () => {
        const screen = render(<TransactionBottomSheet onTransactionAdded={jest.fn()} />);
        await act(async () => {});
        const save = () => screen.getByRole('button', { name: 'Save expense offline' });
        expect(save().props.accessibilityState.disabled).toBe(true);
        fireEvent.changeText(screen.getByLabelText('Expense amount'), '12,50');
        expect(save().props.accessibilityState.disabled).toBe(true);
        fireEvent.changeText(screen.getByLabelText('Expense name'), 'Lunch');
        expect(save().props.accessibilityState.disabled).toBe(false);
    });

    it('keeps the return key on the name field from saving before the category is chosen', async () => {
        mockOnline = true;
        const screen = render(<TransactionBottomSheet onTransactionAdded={jest.fn()} />);
        await act(async () => {});
        fireEvent.changeText(screen.getByLabelText('Expense amount'), '5');
        fireEvent.changeText(screen.getByLabelText('Expense name'), 'Lunch');
        await act(async () => { fireEvent(screen.getByLabelText('Expense name'), 'submitEditing'); });
        expect(mockInsert).not.toHaveBeenCalled();
    });

    it('finishes an online expense while subscription bookkeeping is pending', async () => {
        mockOnline = true;
        mockBillingUpdate.mockReturnValueOnce(new Promise(() => {}));
        const added = jest.fn();
        const screen = render(<TransactionBottomSheet onTransactionAdded={added} />);
        await act(async () => {});
        fireEvent.changeText(screen.getByLabelText('Expense amount'), '12.50');
        fireEvent.changeText(screen.getByLabelText('Expense name'), 'Lunch');
        await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Save expense' })); });
        expect(mockGetUser).toHaveBeenCalledTimes(1);
        expect(mockInsert).toHaveBeenCalledTimes(1);
        expect(mockRpc).toHaveBeenCalledWith('adjust_wallet_balance', { p_user_id: 'user-1', p_delta: -12.5 });
        expect(mockBillingUpdate).toHaveBeenCalledWith('user-1', 'Lunch');
        // Save holds its tick for SAVED_HOLD_MS before the sheet reports and closes.
        expect(screen.getByRole('button', { name: 'Saved' })).toBeTruthy();
        await waitFor(() => expect(added).toHaveBeenCalledTimes(1), { timeout: 3000 });
    });

    // 2026-09-22: the insert never set currency_code, so the column default
    // tagged an NGN wallet's expense GBP and Atlas's spending review dropped it.
    it('tags an online expense with the wallet currency', async () => {
        mockOnline = true;
        rememberWalletCurrency('user-1', 'NGN');
        const screen = render(<TransactionBottomSheet onTransactionAdded={jest.fn()} />);
        await act(async () => {});
        // Under the mocked wallet balance (100), so no over-balance prompt.
        fireEvent.changeText(screen.getByLabelText('Expense amount'), '50');
        fireEvent.changeText(screen.getByLabelText('Expense name'), 'Shoprite');
        await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Save expense' })); });
        expect(mockInsert).toHaveBeenCalledWith(expect.objectContaining({ amount: -50, currency_code: 'NGN' }));
        rememberWalletCurrency('someone-else', 'USD');
    });

    it('saves offline without a network auth call, even if haptics fail', async () => {
        mockNotify.mockRejectedValueOnce(new Error('Haptics unavailable'));
        const added = jest.fn();
        const screen = render(<TransactionBottomSheet onTransactionAdded={added} />);
        await act(async () => {});
        expect(screen.getByRole('button', { name: 'Scan bank app' }).props.accessibilityState.disabled).toBe(true);
        expect(screen.getByText('Scanning needs internet.')).toBeTruthy();
        fireEvent.changeText(screen.getByLabelText('Expense amount'), '12,50');
        fireEvent.changeText(screen.getByLabelText('Expense name'), 'Lunch');
        await act(async () => {
            fireEvent.press(screen.getByRole('button', { name: 'Save expense offline' }));
        });
        expect(mockGetUser).not.toHaveBeenCalled();
        expect(mockEnqueue).toHaveBeenCalledTimes(1);
        expect(mockEnqueue).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'user-1', merchant: 'Lunch', amount: -12.5 }));
        await waitFor(() => expect(added).toHaveBeenCalledTimes(1), { timeout: 3000 });
        expect(screen.getByLabelText('Expense amount').props.value).toBe('');
    });
});
jest.mock('../modules/expense-dictation', () => ({ ExpenseDictation: null }));
