/**
 * __tests__/scanExpensesAccess.test.tsx
 *
 * Who may use the screenshot scanner (app/scan-expenses.tsx), since free
 * accounts got one free scan (PLAN Decision 1, 23 Sep 2026):
 *   - access unread → a neutral spinner, never a flash of the lock card;
 *   - a free scan left → the pick step, with a "free scans left" line;
 *   - none left → the Pro lock card;
 *   - `?from=log` (the "log today" reminder) without access → back to the
 *     screen underneath plus quick add, and the lock card is never shown on
 *     the way — including when the first (cached) read said "can scan" and a
 *     later read took it away, and when an attempt ends back on the pick step
 *     with nothing left (PRO_REQUIRED, or an empty scan that wasn't refunded);
 *   - the server saying PRO_REQUIRED to a free account → re-read the
 *     allowance and open the paywall (an explicit attempt), no error alert;
 *   - spending the free scan never swaps the review for the lock card, and
 *     the done step offers "Scan more" only while another scan is possible —
 *     even when the re-read after the scan fails and returns the old count.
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
const mockRefresh = jest.fn(async (): Promise<{ freeLeft: number | null; cap: number | null } | null | void> => {});
let mockAccess: { loading: boolean; isPro: boolean; freeLeft: number | null; canScan: boolean; cap?: number | null } = {
    loading: false, isPro: false, freeLeft: 1, canScan: true,
};
let mockUserId = 'u1';
let mockOnline = true;
/** The `free_scan` the (mocked) server returns with a scan; undefined = an older server without it. */
let mockFreeScan: { remaining: number; cap: number; replay: boolean } | undefined;
/** The hook's applyServerCount: the screen hands the server's numbers over, the hook shows them. */
const mockApplyServer = jest.fn((remaining: number, _cap: number) => {
    mockAccess = { ...mockAccess, freeLeft: remaining, canScan: remaining > 0 };
});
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
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: mockUserId, is_anonymous: false } }) }));
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ viewerIsPro: false, proStatusLoading: false, openPaywall: mockOpenPaywall, refreshProStatus: jest.fn() }),
}));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencyCode: 'GBP', currencySymbol: '£' }) }));
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: mockOnline }) }));
jest.mock('../hooks/useScanAccess', () => ({
    useScanAccess: () => ({ fromServer: true, ...mockAccess, refresh: mockRefresh, applyServerCount: mockApplyServer }),
}));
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
jest.mock('../lib/balanceCheckInSave', () => ({ PendingSpendsError: class extends Error {}, saveBalanceCheckIn: jest.fn() }));
jest.mock('../lib/scanTransactions', () => ({
    MAX_SCAN_SCREENSHOTS: 5,
    pickTransactionScreenshots: () => mockPick(),
    readCapturedScreenshots: jest.fn(async () => []),
    scanTransactionScreenshotsWithBalance: async (...args: unknown[]) => ({ rows: await mockScan(...args), balance: null, freeScan: mockFreeScan }),
    applyScannedTransactions: (...args: unknown[]) => mockApply(...args),
    deletePickerCacheCopies: (uris: readonly unknown[]) => mockDeleteCopies(uris),
}));

import ScanExpensesScreen from '../app/scan-expenses';

const SHOT = { uri: 'file:///cache/shot.png', base64: 'AAAA', mimeType: 'image/png' };
const ROW = {
    id: 'r1', merchant: 'Tesco', amount: 4.2, category: 'Food', dateISO: '2026-09-23', direction: 'expense',
    confidence: 0.9, duplicate: false,
};
const UNLOCK_TESTID = 'pro-gate-upgrade';
const CHOOSE = 'Choose screenshots';
const SCAN_MORE = 'Scan more screenshots';
const APPLIED = {
    inserted: 1, queued: 0, rejected: 0, failed: 0, walletDelta: 4.2, lastError: null,
    savedRows: [{ merchant: 'Tesco', amount: 4.2, direction: 'expense' }],
};

let alertSpy: jest.SpyInstance;

const lockCardEverShown = () => mockGateRenders.includes(false);

beforeEach(() => {
    jest.clearAllMocks();
    mockGateRenders.length = 0;
    mockParams = {};
    mockUserId = 'u1';
    mockOnline = true;
    mockCanGoBack = true;
    mockAccess = { loading: false, isPro: false, freeLeft: 1, canScan: true };
    mockFreeScan = undefined;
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

describe('scanner access', () => {
    it('shows a spinner, and neither the pick step nor the lock card, while access is unread', async () => {
        mockAccess = { loading: true, isPro: false, freeLeft: null, canScan: false };
        await renderScreen();
        expect(screen.getByTestId('scan-access-pending')).toBeTruthy();
        expect(screen.queryByLabelText(CHOOSE)).toBeNull();
        expect(screen.queryByTestId(UNLOCK_TESTID)).toBeNull();
    });

    it('one free scan left: the pick step, with "1 free scan left"', async () => {
        await renderScreen();
        expect(screen.getByLabelText(CHOOSE)).toBeTruthy();
        expect(screen.getByText('1 free scan left After that, scanning needs Stash Pro.')).toBeTruthy();
        expect(screen.queryByTestId(UNLOCK_TESTID)).toBeNull();
    });

    // Review 2026-09-23: the line is information, so it must not look like the
    // emerald semibold text links on the same screen.
    it('the free-scans-left line reads as plain text, not a link', async () => {
        await renderScreen();
        const style = [screen.getByText('1 free scan left After that, scanning needs Stash Pro.').props.style].flat();
        const flat = Object.assign({}, ...style);
        expect(flat.fontFamily).toBe('Inter_400Regular');
        expect(flat.color).not.toBe('#10B981');
        const linkStyle = Object.assign({}, ...[screen.getByText('Take a photo').props.style].flat());
        expect(flat.color).not.toBe(linkStyle.color);
    });

    it('more than one free scan left: the count is filled into the template', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 3, canScan: true };
        await renderScreen();
        expect(screen.getByText('3 free scans left After that, scanning needs Stash Pro.')).toBeTruthy();
    });

    it('Pro: the pick step with no free-scan line', async () => {
        mockAccess = { loading: false, isPro: true, freeLeft: 0, canScan: true };
        await renderScreen();
        expect(screen.getByLabelText(CHOOSE)).toBeTruthy();
        expect(screen.queryByText(/free scans? left/)).toBeNull();
    });

    it('no free scan left: the lock card', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        await renderScreen();
        expect(screen.getByTestId(UNLOCK_TESTID)).toBeTruthy();
        expect(screen.queryByLabelText(CHOOSE)).toBeNull();
        expect(mockReplace).not.toHaveBeenCalled();
    });
});

async function rerenderWith(view: ReturnType<typeof render>, access: typeof mockAccess) {
    mockAccess = access;
    view.rerender(<ScanExpensesScreen />);
    await act(async () => {});
}

describe('?from=log', () => {
    it('without access: goes back to the screen underneath, opens quick add, never shows the lock card', async () => {
        mockParams = { from: 'log' };
        mockAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        await renderScreen();
        // Back, not replace: a replace would mount a second copy of the tabs.
        expect(mockBack).toHaveBeenCalledTimes(1);
        expect(mockReplace).not.toHaveBeenCalled();
        expect(mockRequestQuickExpenseOpen).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId(UNLOCK_TESTID)).toBeNull();
        expect(lockCardEverShown()).toBe(false);
        expect(screen.getByTestId('scan-access-pending')).toBeTruthy();
    });

    it('a cold deep link with nothing underneath lands on Home instead', async () => {
        mockParams = { from: 'log' };
        mockCanGoBack = false;
        mockAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        await renderScreen();
        expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
        expect(mockBack).not.toHaveBeenCalled();
        expect(mockRequestQuickExpenseOpen).toHaveBeenCalledTimes(1);
    });

    // Review 2026-09-23: the first read is often the cached allowance; the live
    // read can then say 0 (free scan used on another device, or a post-scan
    // refresh that never landed). The hand-off must still happen.
    it('a stale "can scan" read later taken away before any scan: hands over, no lock card', async () => {
        mockParams = { from: 'log' };
        const view = await renderScreen();
        expect(screen.getByLabelText(CHOOSE)).toBeTruthy();
        expect(mockBack).not.toHaveBeenCalled();
        await rerenderWith(view, { loading: false, isPro: false, freeLeft: 0, canScan: false });
        expect(mockBack).toHaveBeenCalledTimes(1);
        expect(mockRequestQuickExpenseOpen).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId(UNLOCK_TESTID)).toBeNull();
        await rerenderWith(view, { loading: false, isPro: false, freeLeft: 0, canScan: false });
        expect(mockBack).toHaveBeenCalledTimes(1);
        expect(mockRequestQuickExpenseOpen).toHaveBeenCalledTimes(1);
    });

    it('a Pro status that lapses on arrival hands over too', async () => {
        mockParams = { from: 'log' };
        mockAccess = { loading: false, isPro: true, freeLeft: null, canScan: true };
        const view = await renderScreen();
        await rerenderWith(view, { loading: false, isPro: false, freeLeft: null, canScan: false });
        expect(mockBack).toHaveBeenCalledTimes(1);
        expect(mockRequestQuickExpenseOpen).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId(UNLOCK_TESTID)).toBeNull();
    });

    it('handed over while the picker was open: the picked screenshots are dropped, nothing is scanned', async () => {
        mockParams = { from: 'log' };
        let finishPick: (shots: unknown[]) => void = () => {};
        mockPick.mockImplementationOnce(() => new Promise((resolve) => { finishPick = resolve; }));
        const view = await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await rerenderWith(view, { loading: false, isPro: false, freeLeft: 0, canScan: false });
        expect(mockBack).toHaveBeenCalledTimes(1);
        await act(async () => { finishPick([SHOT]); });
        expect(mockScan).not.toHaveBeenCalled();
        expect(mockRefresh).not.toHaveBeenCalled();
    });

    it('waits for access to settle before deciding, then hands over once', async () => {
        mockParams = { from: 'log' };
        mockAccess = { loading: true, isPro: false, freeLeft: null, canScan: false };
        const view = await renderScreen();
        expect(mockBack).not.toHaveBeenCalled();
        mockAccess = { loading: false, isPro: false, freeLeft: null, canScan: false };
        view.rerender(<ScanExpensesScreen />);
        await act(async () => {});
        view.rerender(<ScanExpensesScreen />);
        await act(async () => {});
        expect(mockBack).toHaveBeenCalledTimes(1);
        expect(mockRequestQuickExpenseOpen).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId(UNLOCK_TESTID)).toBeNull();
    });

    it('with a free scan left: stays on the scanner', async () => {
        mockParams = { from: 'log' };
        await renderScreen();
        expect(mockBack).not.toHaveBeenCalled();
        expect(mockReplace).not.toHaveBeenCalled();
        expect(mockRequestQuickExpenseOpen).not.toHaveBeenCalled();
        expect(screen.getByLabelText(CHOOSE)).toBeTruthy();
    });

    it('spending the free scan later does not bounce the user out', async () => {
        mockParams = { from: 'log' };
        mockRefresh.mockImplementationOnce(async () => {
            mockAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        });
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        expect(mockBack).not.toHaveBeenCalled();
        expect(mockReplace).not.toHaveBeenCalled();
        expect(mockRequestQuickExpenseOpen).not.toHaveBeenCalled();
        // Nor once the rows are saved: the done step is never interrupted.
        await act(async () => { fireEvent.press(screen.getByLabelText('Add 1 transaction')); });
        await waitFor(() => expect(screen.getByText('Close')).toBeTruthy());
        expect(mockBack).not.toHaveBeenCalled();
        expect(mockRequestQuickExpenseOpen).not.toHaveBeenCalled();
        expect(lockCardEverShown()).toBe(false);
    });

    // Review 2026-09-23: a stale allowance of 1 (cache, or a live read that
    // failed) gets the user to the scanner, and the server then says the free
    // scan is used. The paywall opens (an explicit attempt); behind it the
    // screen hands over to quick add rather than settling on the lock card.
    it('PRO_REQUIRED: paywall, then back plus quick add behind it, never the lock card', async () => {
        mockParams = { from: 'log' };
        mockRefresh.mockImplementationOnce(async () => {
            mockAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        });
        mockScan.mockRejectedValueOnce(new Error('PRO_REQUIRED'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(mockOpenPaywall).toHaveBeenCalledWith('scanReceipts');
        expect(mockBack).toHaveBeenCalledTimes(1);
        expect(mockRequestQuickExpenseOpen).toHaveBeenCalledTimes(1);
        expect(alertSpy).not.toHaveBeenCalled();
        expect(screen.queryByTestId(UNLOCK_TESTID)).toBeNull();
        expect(lockCardEverShown()).toBe(false);
    });

    it('PRO_REQUIRED while the re-read fails (it still says 1): hands over all the same', async () => {
        mockParams = { from: 'log' };
        mockScan.mockRejectedValueOnce(new Error('PRO_REQUIRED'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(mockOpenPaywall).toHaveBeenCalledWith('scanReceipts');
        expect(mockBack).toHaveBeenCalledTimes(1);
        expect(mockRequestQuickExpenseOpen).toHaveBeenCalledTimes(1);
        expect(lockCardEverShown()).toBe(false);
    });

    it('an empty scan the server failed to refund: hands over once the re-read says 0', async () => {
        mockParams = { from: 'log' };
        mockScan.mockResolvedValueOnce([]);
        mockRefresh.mockImplementationOnce(async () => {
            mockAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        });
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(alertSpy).toHaveBeenCalledWith('No transactions found', expect.any(String));
        expect(mockBack).toHaveBeenCalledTimes(1);
        expect(mockRequestQuickExpenseOpen).toHaveBeenCalledTimes(1);
        expect(lockCardEverShown()).toBe(false);
    });

    it('an empty scan that was refunded: stays on the scanner to try again', async () => {
        mockParams = { from: 'log' };
        mockScan.mockResolvedValueOnce([]);
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(mockBack).not.toHaveBeenCalled();
        expect(mockRequestQuickExpenseOpen).not.toHaveBeenCalled();
        expect(screen.getByLabelText(CHOOSE)).toBeTruthy();
        expect(screen.getByText('1 free scan left After that, scanning needs Stash Pro.')).toBeTruthy();
    });
});

describe('scan attempts by a free account', () => {
    it('keeps the review on screen after the free scan is spent, and re-reads the allowance', async () => {
        mockRefresh.mockImplementationOnce(async () => {
            mockAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        });
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(mockScan).toHaveBeenCalledWith('u1', [SHOT], 'GBP', expect.objectContaining({ requestId: expect.any(String) }));
        expect(mockRefresh).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        expect(screen.queryByTestId(UNLOCK_TESTID)).toBeNull();
    });

    // Review 2026-09-23: after the one free scan, "Scan more" would only lead
    // to the lock card, so the done step keeps just its primary exit.
    it('the done step drops "Scan more" once the free scan is spent', async () => {
        mockRefresh.mockImplementationOnce(async () => {
            mockAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        });
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        await act(async () => { fireEvent.press(screen.getByLabelText('Add 1 transaction')); });
        await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1));
        // The one exit says what it does (never a bare "Done").
        expect(screen.getByText('Close')).toBeTruthy();
        expect(screen.queryByText('Done')).toBeNull();
        expect(screen.queryByText(SCAN_MORE)).toBeNull();
        expect(screen.queryByTestId(UNLOCK_TESTID)).toBeNull();
    });

    // Review 2026-09-23: the re-read after the scan can fail, and the fallback
    // is the cache from before the scan (still 1). The scan itself proved one
    // was spent, so "Scan more" must not come back.
    it('keeps "Scan more" away when the re-read after the scan fails and still says 1', async () => {
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        await act(async () => { fireEvent.press(screen.getByLabelText('Add 1 transaction')); });
        await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1));
        expect(screen.getByText('Close')).toBeTruthy();
        expect(screen.queryByText(SCAN_MORE)).toBeNull();
    });

    it('with more than one free scan, a stale re-read still counts the spent one', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 3, canScan: true };
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        await act(async () => { fireEvent.press(screen.getByLabelText('Add 1 transaction')); });
        await act(async () => { fireEvent.press(await screen.findByText(SCAN_MORE)); });
        expect(screen.getByText('2 free scans left After that, scanning needs Stash Pro.')).toBeTruthy();
    });

    it('re-reads the allowance after an empty scan (the server refunds it)', async () => {
        mockScan.mockResolvedValueOnce([]);
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(mockRefresh).toHaveBeenCalledTimes(1);
        expect(alertSpy).toHaveBeenCalledWith('No transactions found', expect.any(String));
    });

    it('re-reads the allowance after a failed scan, and keeps the error alert', async () => {
        mockScan.mockRejectedValueOnce(new Error('RATE_LIMIT'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(mockRefresh).toHaveBeenCalledTimes(1);
        expect(alertSpy).toHaveBeenCalledWith('Scan failed', expect.any(String));
        expect(mockOpenPaywall).not.toHaveBeenCalled();
    });

    it('does not touch the allowance when the picker is cancelled', async () => {
        mockPick.mockResolvedValueOnce([]);
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(mockScan).not.toHaveBeenCalled();
        expect(mockRefresh).not.toHaveBeenCalled();
    });

    it('PRO_REQUIRED: re-reads the allowance, goes back to pick and opens the paywall, with no alert', async () => {
        const order: string[] = [];
        mockRefresh.mockImplementationOnce(async () => {
            order.push('refresh');
            mockAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        });
        mockOpenPaywall.mockImplementationOnce(() => { order.push('paywall'); });
        mockMarkSpent.mockImplementationOnce(async () => { order.push('cached 0'); });
        mockScan.mockRejectedValueOnce(new Error('PRO_REQUIRED'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        // 0 left is cached before the re-read, so a failing re-read cannot bring back "1 free scan left" later.
        expect(order).toEqual(['cached 0', 'refresh', 'paywall']);
        expect(mockMarkSpent).toHaveBeenCalledWith('u1');
        expect(mockOpenPaywall).toHaveBeenCalledWith('scanReceipts');
        expect(alertSpy).not.toHaveBeenCalled();
        // Back on the pick step, which is now behind the lock card.
        expect(screen.getByTestId(UNLOCK_TESTID)).toBeTruthy();
        expect(mockBack).not.toHaveBeenCalled();
        expect(mockRequestQuickExpenseOpen).not.toHaveBeenCalled();
    });

    it('PRO_REQUIRED while the re-read fails: the lock card, not a "1 free scan left" pick step', async () => {
        mockScan.mockRejectedValueOnce(new Error('PRO_REQUIRED'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(mockOpenPaywall).toHaveBeenCalledWith('scanReceipts');
        expect(screen.getByTestId(UNLOCK_TESTID)).toBeTruthy();
        expect(screen.queryByText('1 free scan left')).toBeNull();
    });
});

describe('picked screenshots are deleted from the cache on every path', () => {
    const deleted = () => mockDeleteCopies.mock.calls.map((c) => c[0]);

    it('after a scan that found rows', async () => {
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(mockScan).toHaveBeenCalled();
        expect(deleted()).toEqual([[SHOT.uri]]);
    });

    it('after an empty scan', async () => {
        mockScan.mockResolvedValueOnce([]);
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(deleted()).toEqual([[SHOT.uri]]);
    });

    it('after a failed scan', async () => {
        mockScan.mockRejectedValueOnce(new Error('RATE_LIMIT'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(deleted()).toEqual([[SHOT.uri]]);
    });

    it('when handed over to quick add while the picker was open', async () => {
        mockParams = { from: 'log' };
        let finishPick: (shots: unknown[]) => void = () => {};
        mockPick.mockImplementationOnce(() => new Promise((resolve) => { finishPick = resolve; }));
        const view = await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await rerenderWith(view, { loading: false, isPro: false, freeLeft: 0, canScan: false });
        await act(async () => { finishPick([SHOT]); });
        expect(mockScan).not.toHaveBeenCalled();
        expect(deleted()).toEqual([[SHOT.uri]]);
    });
});

describe('scan attempts by a Pro member', () => {
    beforeEach(() => {
        mockAccess = { loading: false, isPro: true, freeLeft: null, canScan: true };
    });

    it('PRO_REQUIRED keeps today\'s alert and opens no paywall', async () => {
        mockScan.mockRejectedValueOnce(new Error('PRO_REQUIRED'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(alertSpy).toHaveBeenCalledWith('Scan failed', 'Screenshot scanning requires Stash Pro.');
        expect(mockOpenPaywall).not.toHaveBeenCalled();
        expect(mockRefresh).not.toHaveBeenCalled();
    });

    it('a successful scan does not re-read the free allowance', async () => {
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        expect(mockRefresh).not.toHaveBeenCalled();
    });

    it('the done step keeps "Scan more", which goes back to the pick step', async () => {
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        await act(async () => { fireEvent.press(screen.getByLabelText('Add 1 transaction')); });
        await act(async () => { fireEvent.press(await screen.findByText(SCAN_MORE)); });
        expect(screen.getByLabelText(CHOOSE)).toBeTruthy();
    });
});

describe('"Scan transactions" landing: the ways on (2026-10-14)', () => {
    it('says what goes in and what comes out, and the big tile is the main action', async () => {
        await renderScreen();
        expect(screen.getByText('Scan transactions')).toBeTruthy();
        expect(screen.getByText(/Pick screenshots of the transaction list/)).toBeTruthy();
        expect(screen.getByText('Up to 5 · up to a year back · never stored')).toBeTruthy();
        expect(screen.queryByText(/end of the day/)).toBeNull();
        expect(screen.getByTestId('scan-choose-screenshots')).toBeTruthy();
        // The other ways in are equal tiles, not green text links.
        expect(screen.getByTestId('scan-take-photo')).toBeTruthy();
        expect(screen.getByLabelText('Type it in')).toBeTruthy();
        expect(screen.getByLabelText('Analyse a statement')).toBeTruthy();
    });

    it('Take a photo opens the camera path, not the photo library', async () => {
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByTestId('scan-take-photo')); });
        expect(mockPick).not.toHaveBeenCalled();
    });

    it('Type it in goes back and opens the expense sheet', async () => {
        await renderScreen();
        fireEvent.press(screen.getByTestId('scan-add-by-hand'));
        expect(mockBack).toHaveBeenCalledTimes(1);
        expect(mockRequestQuickExpenseOpen).toHaveBeenCalledTimes(1);
        // A second tap while leaving does nothing more.
        fireEvent.press(screen.getByTestId('scan-add-by-hand'));
        expect(mockRequestQuickExpenseOpen).toHaveBeenCalledTimes(1);
    });

    it('a cold deep link with nothing underneath lands on Home before the sheet opens', async () => {
        mockCanGoBack = false;
        await renderScreen();
        fireEvent.press(screen.getByTestId('scan-add-by-hand'));
        expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
        expect(mockRequestQuickExpenseOpen).toHaveBeenCalledTimes(1);
    });

    it('no scans left: the lock card keeps a free way forward', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        await renderScreen();
        expect(screen.getByTestId(UNLOCK_TESTID)).toBeTruthy();
        fireEvent.press(screen.getByTestId('scan-locked-add-by-hand'));
        expect(mockRequestQuickExpenseOpen).toHaveBeenCalledTimes(1);
    });

    it('a Pro member sees no lock card and no manual-only fallback', async () => {
        mockAccess = { loading: false, isPro: true, freeLeft: 0, canScan: true };
        await renderScreen();
        expect(screen.queryByTestId(UNLOCK_TESTID)).toBeNull();
        expect(screen.queryByTestId('scan-locked-add-by-hand')).toBeNull();
        expect(screen.getByTestId('scan-choose-screenshots')).toBeTruthy();
    });

    it('access still loading: neither the lock card nor the fallback flashes', async () => {
        mockAccess = { loading: true, isPro: false, freeLeft: null, canScan: false };
        await renderScreen();
        expect(screen.queryByTestId(UNLOCK_TESTID)).toBeNull();
        expect(screen.queryByTestId('scan-locked-add-by-hand')).toBeNull();
    });

    it('Analyse statement goes back to Home and opens its statement sheet (never a second tab layout)', async () => {
        jest.useFakeTimers();
        try {
            await renderScreen();
            fireEvent.press(screen.getByTestId('scan-analyse-statement-instead'));
            expect(mockDismissTo).toHaveBeenCalledWith('/(tabs)');
            expect(mockPush).not.toHaveBeenCalled();
            // Asked for only once the pop has finished.
            expect(mockRequestImportHistoryOpen).not.toHaveBeenCalled();
            act(() => { jest.runAllTimers(); });
            expect(mockRequestImportHistoryOpen).toHaveBeenCalledTimes(1);
        } finally {
            jest.useRealTimers();
        }
    });

    it('opened from the statement screen, Analyse statement goes back instead of stacking', async () => {
        mockParams = { from: 'statement' };
        await renderScreen();
        fireEvent.press(screen.getByTestId('scan-analyse-statement-instead'));
        expect(mockBack).toHaveBeenCalledTimes(1);
        expect(mockPush).not.toHaveBeenCalled();
    });

    it('a cancelled picker leaves the pick step as it was and reopens nothing', async () => {
        mockPick.mockResolvedValueOnce([]);
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByTestId('scan-choose-screenshots')); });
        expect(mockPick).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId('scan-choose-screenshots')).toBeTruthy();
        expect(mockScan).not.toHaveBeenCalled();
    });
});

describe('leaving the scanner (2026-10-14)', () => {
    it('Go back with a screen underneath goes back', async () => {
        await renderScreen();
        fireEvent.press(screen.getByLabelText('Go back'));
        expect(mockBack).toHaveBeenCalledTimes(1);
        expect(mockReplace).not.toHaveBeenCalled();
    });

    it('opened by a cold link (nothing underneath), Go back lands on Home instead of doing nothing', async () => {
        mockCanGoBack = false;
        await renderScreen();
        fireEvent.press(screen.getByLabelText('Go back'));
        expect(mockBack).not.toHaveBeenCalled();
        expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
    });
});

describe('review step (design C, 2026-10-14)', () => {
    async function scanTo(rows: unknown[]) {
        mockAccess = { loading: false, isPro: true, freeLeft: 0, canScan: true };
        mockScan.mockResolvedValueOnce(rows);
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByTestId('scan-choose-screenshots')); });
        await waitFor(() => expect(screen.getByText('Check what we found')).toBeTruthy());
    }

    it('names the step and says the count as a sentence', async () => {
        await scanTo([ROW]);
        expect(screen.getByText('1 found. Tap anything to fix it.')).toBeTruthy();
        expect(screen.getByText('1 of 1 selected')).toBeTruthy();
        expect(screen.getByLabelText('Add 1 transaction')).toBeTruthy();
    });

    it('everything already logged: says why the button does nothing, and the button says so too', async () => {
        await scanTo([{ ...ROW, duplicate: true, duplicateReason: 'history' }]);
        expect(screen.getByText('All of these look already logged. Tick any you still want to add.')).toBeTruthy();
        const btn = screen.getByLabelText('Nothing ticked yet');
        expect(btn.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
        // Ticking the row brings the normal summary and button back.
        fireEvent.press(screen.getByRole('checkbox'));
        expect(screen.getByLabelText('Add 1 transaction')).toBeTruthy();
        expect(screen.queryByText(/already logged\. Tick any/)).toBeNull();
    });
});

describe('"Pay everything from" (one compact row, 2026-10-14)', () => {
    it('shows the account every row uses and opens the account list', async () => {
        mockAccess = { loading: false, isPro: true, freeLeft: 0, canScan: true };
        mockScan.mockResolvedValueOnce([ROW]);
        const accountOptions = jest.requireMock('../lib/accountOptions') as { fetchBankAccountOptions: jest.Mock };
        accountOptions.fetchBankAccountOptions.mockResolvedValueOnce([{ id: 'acc-1', name: 'Monzo' }]);
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByTestId('scan-choose-screenshots')); });
        await waitFor(() => expect(screen.getByTestId('scan-pay-all-from')).toBeTruthy());
        // Every row starts on the wallet.
        expect(screen.getByLabelText('Pay everything from: Wallet')).toBeTruthy();
        // Picking an account in the list sets every row, and the row says so.
        fireEvent.press(screen.getByTestId('scan-pay-all-from'));
        fireEvent.press(screen.getAllByText('Monzo').at(-1)!);
        expect(screen.getByLabelText('Pay everything from: Monzo')).toBeTruthy();
    });
});

describe('the lock card names the server total, never a hardcoded number', () => {
    it('cap 3, 2 left: "2 free scans left" and no lock card', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 2, canScan: true, cap: 3 };
        await renderScreen();
        expect(screen.getByText(/^2 free scans left/)).toBeTruthy();
        expect(screen.queryByTestId(UNLOCK_TESTID)).toBeNull();
        expect(lockCardEverShown()).toBe(false);
    });

    it('cap 3, none left: "You\'ve used your 3 free scans"', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false, cap: 3 };
        await renderScreen();
        expect(screen.getByText("You've used your 3 free scans")).toBeTruthy();
        expect(screen.getByTestId(UNLOCK_TESTID)).toBeTruthy();
    });

    it('cap 1, none left: "You\'ve used your free scan"', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false, cap: 1 };
        await renderScreen();
        expect(screen.getByText("You've used your free scan")).toBeTruthy();
    });

    it('cap unknown, none left: the plain plural, and the body says the three true things', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false, cap: null };
        await renderScreen();
        expect(screen.getByText("You've used your free scans")).toBeTruthy();
        expect(screen.getByText(/You check every payment before it's saved/)).toBeTruthy();
        expect(screen.getByText(/Typing expenses in yourself stays free/)).toBeTruthy();
    });
});

describe('an unknown allowance never claims the scans are used up', () => {
    it('freeLeft null (offline, no cache), not Pro: the catalog copy, no "used" wording', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: null, canScan: false, cap: null };
        await renderScreen();
        expect(screen.getByTestId(UNLOCK_TESTID)).toBeTruthy();
        expect(screen.getByText('Screenshot Scan')).toBeTruthy();
        expect(screen.queryByText(/used your/)).toBeNull();
        expect(screen.queryByText(/Pro keeps scanning on/)).toBeNull();
    });

    it('a server with no free scans (cap 0) is not "used" either', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false, cap: 0 };
        await renderScreen();
        expect(screen.queryByText(/used your/)).toBeNull();
    });
});

describe('a pick the paywall interrupted survives it', () => {
    const SHOT2 = { uri: 'file:///cache/shot2.png', base64: 'BBBB', mimeType: 'image/png' };
    const URIS = [SHOT.uri, SHOT2.uri];
    // A cancelled picker also calls the deleter, with nothing in it.
    const deleted = () => mockDeleteCopies.mock.calls.map((c) => c[0]).filter((uris) => uris.length > 0);

    async function interrupt() {
        mockPick.mockResolvedValueOnce([SHOT, SHOT2]);
        mockScan.mockRejectedValueOnce(new Error('PRO_REQUIRED'));
        mockRefresh.mockImplementationOnce(async () => {
            mockAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false, cap: 1 };
        });
        const view = await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        return view;
    }

    it('keeps the screenshots: one paywall, no cache delete, a quiet line on the lock card', async () => {
        await interrupt();
        expect(mockOpenPaywall).toHaveBeenCalledTimes(1);
        expect(mockOpenPaywall).toHaveBeenCalledWith('scanReceipts');
        expect(mockDeleteCopies).not.toHaveBeenCalled();
        expect(screen.getByTestId(UNLOCK_TESTID)).toBeTruthy();
        expect(screen.getByTestId('pro-gate-note').props.children).toBe('Your 2 screenshots are waiting here.');
    });

    it('after Pro: the one primary is "Scan 2 screenshots"; one tap scans exactly those, once (a double tap too)', async () => {
        const view = await interrupt();
        await rerenderWith(view, { loading: false, isPro: true, freeLeft: null, canScan: true, cap: 1 });
        expect(screen.queryByLabelText(CHOOSE)).toBeNull();
        expect(mockScan).toHaveBeenCalledTimes(1); // the refused attempt; nothing resubmitted by itself
        mockScan.mockResolvedValue([ROW]);
        await act(async () => {
            const primary = screen.getByLabelText('Scan 2 screenshots');
            fireEvent.press(primary);
            fireEvent.press(primary);
        });
        expect(mockScan).toHaveBeenCalledTimes(2);
        expect(mockScan.mock.calls[1][1]).toEqual([SHOT, SHOT2]);
        expect(mockPick).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        expect(deleted()).toEqual([URIS]);
    });

    it('"Choose different screenshots" deletes the kept copies and opens the picker', async () => {
        const view = await interrupt();
        await rerenderWith(view, { loading: false, isPro: true, freeLeft: null, canScan: true, cap: 1 });
        mockPick.mockResolvedValueOnce([]);
        await act(async () => { fireEvent.press(screen.getByLabelText('Choose different screenshots')); });
        expect(deleted()).toEqual([URIS]);
        expect(mockPick).toHaveBeenCalledTimes(2);
        expect(mockScan).toHaveBeenCalledTimes(1);
        expect(screen.getByLabelText(CHOOSE)).toBeTruthy();
    });

    it('leaving the screen deletes the kept copies', async () => {
        const view = await interrupt();
        expect(mockDeleteCopies).not.toHaveBeenCalled();
        view.unmount();
        expect(deleted()).toEqual([URIS]);
    });

    it('a different account drops the kept pick and deletes its copies', async () => {
        const view = await interrupt();
        mockUserId = 'u2';
        view.rerender(<ScanExpensesScreen />);
        await act(async () => {});
        expect(deleted()).toEqual([URIS]);
        expect(screen.queryByTestId('pro-gate-note')).toBeNull();
    });

    it('a "log today" arrival keeps nothing: the copies go at once', async () => {
        mockParams = { from: 'log' };
        await interrupt();
        expect(deleted()).toEqual([URIS]);
    });

    describe('the kept pick is only spent when a scan answers', () => {
        const PRIMARY = 'Scan 2 screenshots';
        const PRO = { loading: false, isPro: true, freeLeft: null, canScan: true, cap: 1 };

        it('offline tap: the offline alert, no network call, the pick and its copies stay', async () => {
            const view = await interrupt();
            await rerenderWith(view, PRO);
            mockOnline = false;
            view.rerender(<ScanExpensesScreen />);
            await act(async () => {});
            await act(async () => { fireEvent.press(screen.getByLabelText(PRIMARY)); });
            expect(alertSpy).toHaveBeenCalledWith('You’re offline', expect.any(String));
            expect(mockScan).toHaveBeenCalledTimes(1);
            expect(deleted()).toEqual([]);
            expect(screen.getByLabelText(PRIMARY)).toBeTruthy();
        });

        it('a non-PRO failure restores the pick: copies kept, the primary still reads "Scan 2 screenshots"', async () => {
            const view = await interrupt();
            await rerenderWith(view, PRO);
            mockScan.mockRejectedValueOnce(new Error('RATE_LIMIT'));
            await act(async () => { fireEvent.press(screen.getByLabelText(PRIMARY)); });
            expect(alertSpy).toHaveBeenCalledWith('Scan failed', expect.any(String));
            expect(deleted()).toEqual([]);
            expect(screen.getByLabelText(PRIMARY)).toBeTruthy();
            // ...and the retry scans the same images.
            await act(async () => { fireEvent.press(screen.getByLabelText(PRIMARY)); });
            expect(mockScan.mock.calls[2][1]).toEqual([SHOT, SHOT2]);
            expect(deleted()).toEqual([URIS]);
        });

        // A resumed scan can only meet PRO_REQUIRED again once the screen thinks
        // a scan is possible. After the first refusal its own ceiling says none
        // are left, so a stale "1 left" read cannot reopen the primary; the pick
        // just stays kept behind the lock card.
        it('a stale "1 left" read cannot reopen the kept pick: lock card and note stay, nothing deleted', async () => {
            const view = await interrupt();
            await rerenderWith(view, { loading: false, isPro: false, freeLeft: 1, canScan: true, cap: 1 });
            expect(screen.queryByLabelText(PRIMARY)).toBeNull();
            expect(screen.getByTestId('pro-gate-note').props.children).toBe('Your 2 screenshots are waiting here.');
            expect(deleted()).toEqual([]);
            expect(mockScan).toHaveBeenCalledTimes(1);
        });

        it('a double press during the in-flight resumed scan scans once', async () => {
            const view = await interrupt();
            await rerenderWith(view, PRO);
            let finish: (rows: unknown[]) => void = () => {};
            mockScan.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
            await act(async () => { fireEvent.press(screen.getByLabelText(PRIMARY)); });
            expect(screen.queryByLabelText(PRIMARY)).toBeNull(); // the scanning step
            await act(async () => { finish([ROW]); });
            expect(mockScan).toHaveBeenCalledTimes(2);
            await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
            expect(deleted()).toEqual([URIS]);
        });

        it('two presses in the same tick scan once', async () => {
            const view = await interrupt();
            await rerenderWith(view, PRO);
            let finish: (rows: unknown[]) => void = () => {};
            mockScan.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
            await act(async () => {
                const primary = screen.getByLabelText(PRIMARY);
                fireEvent.press(primary);
                fireEvent.press(primary);
            });
            await act(async () => { finish([ROW]); });
            expect(mockScan).toHaveBeenCalledTimes(2);
        });
    });
});

// ─── Three free scans: the label is the SERVER's number, whatever happened ───

describe('three free scans: the server owns the count', () => {
    const server = (remaining: number) => ({ remaining, cap: 3, replay: false });

    /** One full scan: pick, review, save, then "Scan more" back to the pick step. */
    async function scanSaveAndScanMore() {
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        await act(async () => { fireEvent.press(screen.getByLabelText('Add 1 transaction')); });
        await act(async () => { fireEvent.press(await screen.findByText(SCAN_MORE)); });
    }

    it('3 -> 2 -> 1 -> 0: each label is what the scan response said, with no local counting', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 3, canScan: true };
        await renderScreen();
        expect(screen.getByText(/^3 free scans left\b/)).toBeTruthy();

        mockFreeScan = server(2);
        await scanSaveAndScanMore();
        expect(mockApplyServer).toHaveBeenLastCalledWith(2, 3);
        expect(screen.getByText(/^2 free scans left\b/)).toBeTruthy();

        mockFreeScan = server(1);
        await scanSaveAndScanMore();
        expect(mockApplyServer).toHaveBeenLastCalledWith(1, 3);
        expect(screen.getByText(/^1 free scan left\b/)).toBeTruthy();

        // The last one: nothing left, so no "Scan more" and no lock card over the done step.
        mockFreeScan = server(0);
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        await act(async () => { fireEvent.press(screen.getByLabelText('Add 1 transaction')); });
        await waitFor(() => expect(screen.getByText('Close')).toBeTruthy());
        expect(screen.queryByText(SCAN_MORE)).toBeNull();
        expect(screen.queryByTestId(UNLOCK_TESTID)).toBeNull();
        // Server-provided numbers: no re-read needed on the success path.
        expect(mockRefresh).not.toHaveBeenCalled();
    });

    it('uses the server number even when it disagrees with the screen (another device scanned too)', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 3, canScan: true };
        mockFreeScan = server(1);
        await renderScreen();
        await scanSaveAndScanMore();
        expect(screen.getByText(/^1 free scan left\b/)).toBeTruthy();
    });

    it('an empty scan the server refunded: the label stays at the server\'s number', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 3, canScan: true };
        mockFreeScan = server(3);
        mockScan.mockResolvedValueOnce([]);
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(alertSpy).toHaveBeenCalledWith('No transactions found', expect.any(String));
        expect(mockApplyServer).toHaveBeenLastCalledWith(3, 3);
        expect(screen.getByText(/^3 free scans left\b/)).toBeTruthy();
    });

    it('a replayed request (server says replay) is shown as the server counted it', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 3, canScan: true };
        mockFreeScan = { remaining: 2, cap: 3, replay: true };
        await renderScreen();
        await scanSaveAndScanMore();
        expect(screen.getByText(/^2 free scans left\b/)).toBeTruthy();
    });

    it('an older server with no free_scan: falls back to a re-read, and a spent cap-1 scan stays spent', async () => {
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        expect(mockApplyServer).not.toHaveBeenCalled();
        expect(mockRefresh).toHaveBeenCalledTimes(1);
    });

    it('a charged failure: the label comes from a server re-read, not from the screen', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 3, canScan: true };
        mockRefresh.mockImplementationOnce(async () => {
            mockAccess = { loading: false, isPro: false, freeLeft: 2, canScan: true };
        });
        mockScan.mockRejectedValueOnce(new Error('SERVICE_UNAVAILABLE'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(mockRefresh).toHaveBeenCalledTimes(1);
        expect(screen.getByText(/^2 free scans left\b/)).toBeTruthy();
    });

    it('exhausted (402) with 3-cap accounts: caches 0, re-reads, opens the paywall', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 1, canScan: true };
        mockScan.mockRejectedValueOnce(new Error('PRO_REQUIRED'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(mockMarkSpent).toHaveBeenCalledWith('u1');
        expect(mockRefresh).toHaveBeenCalledTimes(1);
        expect(mockOpenPaywall).toHaveBeenCalledWith('scanReceipts');
    });

    // Review 2026-10-14: the old proxy's monthly refund-loop limit answers 402
    // while scans remain. The 0 ceiling set for the 402 is only a stand-in
    // until the server speaks: a live re-read with scans left clears it, so
    // the lock card never says "used your 3 free scans" over a server count.
    it('402 while the live re-read still shows scans left: the server number wins, no lock card', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 3, cap: 3, canScan: true };
        mockRefresh.mockImplementationOnce(async () => {
            mockAccess = { loading: false, isPro: false, freeLeft: 2, cap: 3, canScan: true };
            return { freeLeft: 2, cap: 3 };
        });
        mockScan.mockRejectedValueOnce(new Error('PRO_REQUIRED'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(mockMarkSpent).toHaveBeenCalledWith('u1');
        expect(mockOpenPaywall).toHaveBeenCalledWith('scanReceipts');
        expect(screen.queryByTestId(UNLOCK_TESTID)).toBeNull();
        expect(screen.queryByText(/used your/i)).toBeNull();
        // The picked screenshot survived the paywall and is scannable again.
        expect(screen.getByLabelText('Scan 1 screenshot')).toBeTruthy();
        expect(screen.getByText(/^2 free scans left\b/)).toBeTruthy();
    });

    it('402 and the live re-read agrees there are none left: the lock card stays', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 1, cap: 3, canScan: true };
        mockRefresh.mockImplementationOnce(async () => {
            mockAccess = { loading: false, isPro: false, freeLeft: 0, cap: 3, canScan: false };
            return { freeLeft: 0, cap: 3 };
        });
        mockScan.mockRejectedValueOnce(new Error('PRO_REQUIRED'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(screen.getByTestId(UNLOCK_TESTID)).toBeTruthy();
    });

    it('402 and the re-read failed (no fresh result): the 0 ceiling holds even though the hook kept 3', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 3, cap: 3, canScan: true };
        mockRefresh.mockImplementationOnce(async () => null);
        mockScan.mockRejectedValueOnce(new Error('PRO_REQUIRED'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(screen.getByTestId(UNLOCK_TESTID)).toBeTruthy();
    });

    it('Pro users never see a count, and a Pro scan hands nothing to the allowance', async () => {
        mockAccess = { loading: false, isPro: true, freeLeft: null, canScan: true };
        mockFreeScan = server(2);
        await renderScreen();
        expect(screen.queryByText(/free scans? left/)).toBeNull();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        expect(mockApplyServer).not.toHaveBeenCalled();
        expect(mockRefresh).not.toHaveBeenCalled();
    });
});

describe('three free scans: pending, retries and taps', () => {
    const lastButtons = () => {
        const call = alertSpy.mock.calls[alertSpy.mock.calls.length - 1];
        return (call?.[2] ?? []) as { text: string; onPress?: () => void }[];
    };
    const requestIdOf = (call: unknown[]) => (call[3] as { requestId: string }).requestId;

    it('409 pending: a calm message with Try again, no paywall, nothing marked spent, label re-read', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 1, canScan: true };
        mockScan.mockRejectedValueOnce(new Error('free_scan_pending'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(alertSpy).toHaveBeenCalledWith(
            'Scan still finishing',
            'Another scan is still finishing. Try again in a moment.',
            expect.any(Array),
        );
        expect(lastButtons().map((b) => b.text)).toEqual(['Cancel', 'Try again']);
        expect(mockOpenPaywall).not.toHaveBeenCalled();
        expect(mockMarkSpent).not.toHaveBeenCalled();
        expect(mockRefresh).toHaveBeenCalledTimes(1);
        // Still scannable: the pick step, "1 free scan left", never the lock card.
        expect(screen.getByLabelText(CHOOSE)).toBeTruthy();
        expect(screen.getByText(/^1 free scan left\b/)).toBeTruthy();
        expect(screen.queryByTestId(UNLOCK_TESTID)).toBeNull();
    });

    it('Try again after a pending answer re-sends the SAME images under the SAME request id, with no new picker', async () => {
        mockScan.mockRejectedValueOnce(new Error('free_scan_pending'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await act(async () => { lastButtons()[1].onPress?.(); });
        expect(mockPick).toHaveBeenCalledTimes(1);
        expect(mockScan).toHaveBeenCalledTimes(2);
        expect(mockScan.mock.calls[1][1]).toBe(mockScan.mock.calls[0][1]);
        expect(requestIdOf(mockScan.mock.calls[1])).toBe(requestIdOf(mockScan.mock.calls[0]));
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
    });

    it('a network drop after the request went out: Try again reuses the same request id (no double charge)', async () => {
        mockScan.mockRejectedValueOnce(new Error('Network request failed'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(alertSpy).toHaveBeenCalledWith('Scan failed', expect.any(String), expect.any(Array));
        expect(lastButtons().map((b) => b.text)).toEqual(['Cancel', 'Try again']);
        await act(async () => { lastButtons()[1].onPress?.(); });
        expect(requestIdOf(mockScan.mock.calls[1])).toBe(requestIdOf(mockScan.mock.calls[0]));
        expect(mockPick).toHaveBeenCalledTimes(1);
    });

    it('expired (already charged past the replay window): a plain failure with no same-id retry', async () => {
        mockScan.mockRejectedValueOnce(new Error('scan_request_expired'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        const call = alertSpy.mock.calls[alertSpy.mock.calls.length - 1];
        expect(call[0]).toBe('Scan failed');
        expect(call[2]).toBeUndefined();
        expect(mockOpenPaywall).not.toHaveBeenCalled();
        expect(mockScan).toHaveBeenCalledTimes(1);
    });

    it('a new pick after a failed attempt gets a NEW request id', async () => {
        mockScan.mockRejectedValueOnce(new Error('Network request failed'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await act(async () => { lastButtons()[0].onPress?.(); }); // Cancel
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(mockPick).toHaveBeenCalledTimes(2);
        expect(requestIdOf(mockScan.mock.calls[1])).not.toBe(requestIdOf(mockScan.mock.calls[0]));
    });

    it('a request id re-minted after a conflict is the one a later retry uses', async () => {
        mockScan.mockImplementationOnce(async (...args: unknown[]) => {
            (args[3] as { onRequestIdChange?: (id: string) => void }).onRequestIdChange?.('re-minted-id');
            throw new Error('Network request failed');
        });
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await act(async () => { lastButtons()[1].onPress?.(); });
        expect(requestIdOf(mockScan.mock.calls[1])).toBe('re-minted-id');
    });

    it('errors with their own copy (busy AI, expired session) keep today\'s two-argument alert and offer no retry', async () => {
        mockScan.mockRejectedValueOnce(new Error('RATE_LIMIT'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(alertSpy).toHaveBeenCalledWith('Scan failed', 'The AI is a bit busy right now — try again in a minute.');
    });

    it('a same-tick double tap on Choose Screenshots opens one picker and sends one request', async () => {
        let finishPick: (shots: unknown[]) => void = () => {};
        mockPick.mockImplementationOnce(() => new Promise((resolve) => { finishPick = resolve; }));
        await renderScreen();
        const choose = screen.getByLabelText(CHOOSE);
        await act(async () => {
            fireEvent.press(choose);
            fireEvent.press(choose);
        });
        await act(async () => { finishPick([SHOT]); });
        expect(mockPick).toHaveBeenCalledTimes(1);
        expect(mockScan).toHaveBeenCalledTimes(1);
    });

    it('a second tap while the scan request is in flight sends nothing more', async () => {
        let finishScan: (rows: unknown[]) => void = () => {};
        mockScan.mockImplementationOnce(() => new Promise((resolve) => { finishScan = resolve; }));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(mockScan).toHaveBeenCalledTimes(1);
        // The pick step is gone while scanning, so the only way back in is the same handler: it is claimed.
        await act(async () => { finishScan([ROW]); });
        expect(mockScan).toHaveBeenCalledTimes(1);
    });

    it('a cancelled picker never calls the server and releases the claim for the next tap', async () => {
        mockPick.mockResolvedValueOnce([]);
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(mockScan).not.toHaveBeenCalled();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(mockScan).toHaveBeenCalledTimes(1);
    });

    it('opening the paywall (exhausted) calls the server once, not again', async () => {
        mockScan.mockRejectedValueOnce(new Error('PRO_REQUIRED'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        expect(mockScan).toHaveBeenCalledTimes(1);
        expect(mockOpenPaywall).toHaveBeenCalledTimes(1);
    });

    it('rows that fail to save stay on the review step for another try, with no new scan', async () => {
        mockApply.mockRejectedValueOnce(new Error('Network request failed'));
        await renderScreen();
        await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        await act(async () => { fireEvent.press(screen.getByLabelText('Add 1 transaction')); });
        await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Could not save', expect.any(String)));
        // Still the review: the row is on screen and the save can be pressed again.
        expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy();
        await act(async () => { fireEvent.press(screen.getByLabelText('Add 1 transaction')); });
        await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(2));
        expect(mockScan).toHaveBeenCalledTimes(1);
    });
});
