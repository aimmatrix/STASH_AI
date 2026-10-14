/**
 * __tests__/scanBalanceMatch.test.tsx
 *
 * The scanner's done step (app/scan-expenses.tsx) after a bank-app screenshot
 * with a balance in it: Stash's balance versus the bank's.
 *   - differs by 1p or more → a "Your bank shows / Stash has" card with ONE
 *     primary button ("Match my bank") and a quiet "Not now"; Close steps back;
 *   - the button saves the BANK's figure as a 'scan' check-in, then confirms;
 *   - a failed save keeps the card up with one line;
 *   - equal to the penny → "Matches your bank ✓" and no button;
 *   - a different currency, a bank-account row, or no balance → nothing;
 *   - a failed wallet move says so, and still offers the match;
 *   - a row that resembles one logged on a nearby day is kept ticked and says so.
 */
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockDismissTo = jest.fn();
const mockRequestImportHistoryOpen = jest.fn();
jest.mock('../lib/dashboardEvents', () => ({ requestImportHistoryOpen: () => mockRequestImportHistoryOpen() }));
let mockCanGoBack = true;
let mockParams: { from?: string } = {};
const mockOpenPaywall = jest.fn();
const mockRequestQuickExpenseOpen = jest.fn();
const mockRefresh = jest.fn(async () => {});
let mockAccess = { loading: false, isPro: true, freeLeft: null as number | null, canScan: true };
let mockBalance: { amount: number; currency: string | null } | null = null;
const mockSaveCheckIn = jest.fn();
/** Every `isPro` ProGate was rendered with: a false is the lock card. */
const mockGateRenders: boolean[] = [];
const mockPick = jest.fn();
const mockScan = jest.fn();
const mockApply = jest.fn();
const mockDeleteCopies = jest.fn(async (_uris: readonly unknown[]) => {});
const mockMarkSpent = jest.fn(async (_userId: string) => {});
jest.mock('../lib/scanAllowance', () => ({
    markScanAllowanceSpent: (userId: string) => mockMarkSpent(userId),
}));

jest.mock('expo-router', () => ({
    useRouter: () => ({ replace: mockReplace, push: mockPush, back: mockBack, dismissTo: mockDismissTo, canGoBack: () => mockCanGoBack }),
    useLocalSearchParams: () => mockParams,
}));
jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    selectionAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Light: 'light' },
    NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('@react-native-community/datetimepicker', () => () => null);
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));
jest.mock('../components/StashCamera', () => ({ useStashCamera: () => ({ open: jest.fn(async () => []), cameraElement: null }) }));
jest.mock('../components/ScanSubscriptionReconcile', () => ({ ScanSubscriptionReconcile: () => null }));
jest.mock('../components/ProGate', () => {
    const React = jest.requireActual('react');
    const actual = jest.requireActual('../components/ProGate');
    return {
        ProGate: (props: { isPro?: boolean }) => {
            mockGateRenders.push(props.isPro !== false);
            return React.createElement(actual.ProGate, props);
        },
    };
});
jest.mock('../components/animations/ReadingTransactions', () => ({ ReadingTransactions: () => null }));
jest.mock('../components/animations/ScanSuccess', () => ({ ScanSuccess: () => null }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', is_anonymous: false } }) }));
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ viewerIsPro: false, proStatusLoading: false, openPaywall: mockOpenPaywall, refreshProStatus: jest.fn() }),
}));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencyCode: 'GBP', currencySymbol: '£' }) }));
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: true }) }));
jest.mock('../hooks/useScanAccess', () => ({ useScanAccess: () => ({ ...mockAccess, refresh: mockRefresh }) }));
jest.mock('../lib/quickExpenseEvents', () => ({ requestQuickExpenseOpen: () => mockRequestQuickExpenseOpen() }));
jest.mock('../lib/analytics', () => ({ Analytics: { proGateViewed: jest.fn() } }));
jest.mock('../lib/accountOptions', () => ({
    fetchBankAccountOptions: jest.fn(async () => []),
    accountDisplayLabel: (a: { name: string }) => a.name,
    shortAccountName: (a: { name?: string }) => a?.name ?? null,
    accountKindLabel: () => 'debit',
}));
jest.mock('../lib/walletName', () => ({ getWalletDisplayName: () => 'Wallet', useWalletDisplayName: () => null }));
jest.mock('../lib/scanSubscriptionActions', () => ({ fetchReconcileSubscriptions: jest.fn(async () => []) }));
jest.mock('../lib/balanceCheckInSave', () => {
    class PendingSpendsError extends Error {}
    return { PendingSpendsError, saveBalanceCheckIn: (...args: unknown[]) => mockSaveCheckIn(...args) };
});
jest.mock('../lib/scanTransactions', () => ({
    MAX_SCAN_SCREENSHOTS: 5,
    pickTransactionScreenshots: () => mockPick(),
    readCapturedScreenshots: jest.fn(async () => []),
    scanTransactionScreenshotsWithBalance: async (...args: unknown[]) => ({ rows: await mockScan(...args), balance: mockBalance }),
    applyScannedTransactions: (...args: unknown[]) => mockApply(...args),
    deletePickerCacheCopies: (uris: readonly unknown[]) => mockDeleteCopies(uris),
}));

// eslint-disable-next-line import/first -- after the jest.mock calls, like the sibling scanner tests
import ScanExpensesScreen from '../app/scan-expenses';

const SHOT = { uri: 'file:///cache/shot.png', base64: 'AAAA', mimeType: 'image/png' };
const ROW = {
    id: 'r1', merchant: 'Tesco', amount: 4.2, category: 'Food', dateISO: '2026-09-23', direction: 'expense',
    confidence: 0.9, duplicate: false,
};
const CHOOSE = 'Choose screenshots';
const APPLIED: Record<string, unknown> = {
    inserted: 1, queued: 0, rejected: 0, failed: 0, walletDelta: 4.2, lastError: null,
    walletBalanceAfter: 833.71, walletUpdateFailed: false,
    savedRows: [{ merchant: 'Tesco', amount: 4.2, direction: 'expense' }],
};

let alertSpy: jest.SpyInstance;

beforeEach(() => {
    jest.clearAllMocks();
    mockGateRenders.length = 0;
    mockParams = {};
    mockCanGoBack = true;
    mockAccess = { loading: false, isPro: true, freeLeft: null, canScan: true };
    mockBalance = { amount: 826.77, currency: 'GBP' };
    mockSaveCheckIn.mockResolvedValue({ direction: 'down', amount: 6.94, transactionId: 't1' });
    mockPick.mockResolvedValue([SHOT]);
    mockScan.mockResolvedValue([ROW]);
    mockApply.mockResolvedValue(APPLIED);
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
    alertSpy.mockRestore();
});

async function renderScreen() {
    const view = render(<ScanExpensesScreen />);
    await act(async () => {});
    return view;
}


async function reachDone(applied: Record<string, unknown> = APPLIED) {
    mockApply.mockResolvedValue(applied);
    await renderScreen();
    await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
    await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
    await act(async () => { fireEvent.press(screen.getByLabelText('Add 1 transaction')); });
    await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1));
}

describe('Match my bank card', () => {
    it('offers the match when the bank and Stash differ, with one primary button', async () => {
        await reachDone();
        expect(screen.getByText('Your bank shows £826.77')).toBeTruthy();
        expect(screen.getByText('Stash has £833.71.')).toBeTruthy();
        expect(screen.getByLabelText('Match my bank')).toBeTruthy();
        expect(screen.getByText('Not now')).toBeTruthy();
        expect(screen.getByText('Close')).toBeTruthy();
    });

    it('saves the bank figure as a scan check-in, then confirms', async () => {
        await reachDone();
        await act(async () => { fireEvent.press(screen.getByLabelText('Match my bank')); });
        expect(mockSaveCheckIn).toHaveBeenCalledWith('u1', 826.77, 'scan');
        expect(await screen.findByText('Balance matched to your bank.')).toBeTruthy();
        expect(screen.queryByLabelText('Match my bank')).toBeNull();
    });

    it('a failed save keeps the card and says what to do', async () => {
        mockSaveCheckIn.mockRejectedValueOnce(new Error('network'));
        await reachDone();
        await act(async () => { fireEvent.press(screen.getByLabelText('Match my bank')); });
        expect(await screen.findByText('Couldn’t save your balance. Check your connection and try again.')).toBeTruthy();
        expect(screen.getByLabelText('Match my bank')).toBeTruthy();
    });

    it('"Not now" just hides the card', async () => {
        await reachDone();
        await act(async () => { fireEvent.press(screen.getByText('Not now')); });
        expect(screen.queryByLabelText('Match my bank')).toBeNull();
        expect(mockSaveCheckIn).not.toHaveBeenCalled();
    });

    it('says it matches, with no button, when the balances agree to the penny', async () => {
        await reachDone({ ...APPLIED, walletBalanceAfter: 826.77 });
        expect(screen.getByText('Matches your bank ✓')).toBeTruthy();
        expect(screen.queryByLabelText('Match my bank')).toBeNull();
    });

    it('shows nothing for a balance in another currency', async () => {
        mockBalance = { amount: 826.77, currency: 'USD' };
        await reachDone();
        expect(screen.queryByLabelText('Match my bank')).toBeNull();
        expect(screen.queryByText('Matches your bank ✓')).toBeNull();
    });

    it('shows nothing when no balance was read', async () => {
        mockBalance = null;
        await reachDone();
        expect(screen.queryByLabelText('Match my bank')).toBeNull();
    });

    it('shows nothing for an overdrawn bank balance (the save refuses it)', async () => {
        mockBalance = { amount: -12.5, currency: null };
        await reachDone();
        expect(screen.queryByLabelText('Match my bank')).toBeNull();
    });

    it('shows nothing when the new balance is unknown', async () => {
        await reachDone({ ...APPLIED, walletBalanceAfter: null });
        expect(screen.queryByLabelText('Match my bank')).toBeNull();
    });

    it('a failed wallet move says so and still offers the match (without a Stash figure)', async () => {
        await reachDone({ ...APPLIED, walletBalanceAfter: null, walletUpdateFailed: true });
        expect(screen.getByText('Saved, but your balance didn’t update.')).toBeTruthy();
        expect(screen.getByText('Your bank shows £826.77')).toBeTruthy();
        expect(screen.queryByText(/Stash has/)).toBeNull();
        expect(screen.getByLabelText('Match my bank')).toBeTruthy();
    });

    it('shows nothing when a saved row went to a bank account', async () => {
        const { fetchBankAccountOptions } = jest.requireMock('../lib/accountOptions') as { fetchBankAccountOptions: jest.Mock };
        fetchBankAccountOptions.mockResolvedValueOnce([{ id: 'acc1', name: 'Monzo', currency: 'GBP' }]);
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        // "Pay everything from" opens the account list; Monzo there sets every row.
        await act(async () => { fireEvent.press(screen.getByTestId('scan-pay-all-from')); });
        await act(async () => { fireEvent.press(screen.getByText('Monzo')); });
        await act(async () => { fireEvent.press(screen.getByLabelText('Add 1 transaction')); });
        await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1));
        expect(screen.queryByLabelText('Match my bank')).toBeNull();
    });
});

describe('nearby-day similar hint', () => {
    it('keeps the row ticked and says when the similar one was logged', async () => {
        mockScan.mockResolvedValue([{ ...ROW, similarTo: '2026-09-22' }]);
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        expect(screen.getByText('You logged one like this on 22 Sept — untick if it’s the same.')).toBeTruthy();
        expect(screen.getByLabelText('Add 1 transaction')).toBeTruthy();
    });

    it('same-day duplicates keep their own excluded copy, not the hint', async () => {
        mockScan.mockResolvedValue([{ ...ROW, duplicate: true, duplicateReason: 'history', similarTo: null }]);
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        expect(screen.getByText('Looks like something you already logged — excluded for now.')).toBeTruthy();
        expect(screen.queryByText(/untick/)).toBeNull();
    });
});
