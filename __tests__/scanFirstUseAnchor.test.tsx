/**
 * __tests__/scanFirstUseAnchor.test.tsx
 *
 * The screenshot scanner in first-use mode (`/scan-expenses?from=first_use`,
 * lib/plan/firstUseScan.ts). Rows already in the balance the plan started from
 * are saved as history; nothing saves while that anchor is still unknown; and
 * "Scan more" places the next batch against a fresh anchor (a balance match in
 * between moves it), with its own anchor-day question.
 */
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { BalanceAnchor } from '../lib/plan/firstUseScan';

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
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: () => jest.fn() }), countBand: () => '1' }));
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

const mockLoadAnchor = jest.fn<Promise<BalanceAnchor | null>, [string]>();
jest.mock('../lib/plan/firstUseScan', () => ({
    ...jest.requireActual('../lib/plan/firstUseScan'),
    loadBalanceAnchor: (userId: string) => mockLoadAnchor(userId),
}));
jest.mock('../lib/plan/firstUse', () => ({ updateFirstUse: jest.fn(async () => undefined) }));
let mockCatchUp = false;
const mockRecordCheckIn = jest.fn<Promise<unknown>, [{ userId: string; kind: string }]>();
jest.mock('../lib/featureFlags', () => ({ isLoggingCatchUpEnabled: () => mockCatchUp }));
jest.mock('../lib/checkIns', () => ({ recordCheckIn: (input: { userId: string; kind: string }) => mockRecordCheckIn(input) }));
// eslint-disable-next-line import/first -- after the jest.mock calls, like the sibling scanner tests
import ScanExpensesScreen from '../app/scan-expenses';

const SHOT = { uri: 'file:///cache/shot.png', base64: 'AAAA', mimeType: 'image/png' };
const row = (id: string, dateISO: string) => ({
    id, merchant: `Shop ${id}`, amount: 5, category: 'Food', dateISO, direction: 'expense', confidence: 0.9, duplicate: false,
});
const OLD = row('old', '2026-10-20');
const NEW = row('new', '2026-10-25');
const ANCHOR: BalanceAnchor = { day: '2026-10-23', at: '2026-10-23T09:00:00.000Z', amount: 500, source: 'plan' };
const APPLIED: Record<string, unknown> = {
    inserted: 2, queued: 0, rejected: 0, failed: 0, walletDelta: 5, lastError: null,
    walletBalanceAfter: 495, walletUpdateFailed: false, alreadyCounted: 1,
    savedRows: [{ merchant: 'Shop old', amount: 5, direction: 'expense' }, { merchant: 'Shop new', amount: 5, direction: 'expense' }],
};

let alertSpy: jest.SpyInstance;

beforeEach(() => {
    jest.clearAllMocks();
    mockParams = { from: 'first_use' };
    mockCanGoBack = true;
    mockAccess = { loading: false, isPro: true, freeLeft: null, canScan: true };
    mockBalance = null;
    mockPick.mockResolvedValue([SHOT]);
    mockScan.mockResolvedValue([OLD, NEW]);
    mockApply.mockResolvedValue(APPLIED);
    mockLoadAnchor.mockResolvedValue(ANCHOR);
    mockCatchUp = false;
    mockRecordCheckIn.mockReset().mockResolvedValue({});
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => alertSpy.mockRestore());

async function reachReview() {
    render(<ScanExpensesScreen />);
    await act(async () => {});
    await act(async () => { fireEvent.press(screen.getByLabelText('Choose screenshots')); });
    await waitFor(() => expect(screen.getByText(/^2 found\. Tap anything to fix it\./)).toBeTruthy());
}

const saveButton = () => screen.getByLabelText('Add 2 transactions');
const optionsOf = (call: unknown[]) => call[4] as { alreadyCountedIds?: Set<string> };

it('saves nothing while the balance anchor is still being read, then saves older rows as history', async () => {
    let resolveAnchor: (value: BalanceAnchor | null) => void = () => {};
    mockLoadAnchor.mockImplementationOnce(() => new Promise((resolve) => { resolveAnchor = resolve; }));
    await reachReview();
    expect(screen.getByText('Checking which of these are already in your balance…')).toBeTruthy();
    expect(saveButton().props.accessibilityState.disabled).toBe(true);
    await act(async () => { fireEvent.press(saveButton()); });
    expect(mockApply).not.toHaveBeenCalled();

    await act(async () => { resolveAnchor(ANCHOR); });
    expect(saveButton().props.accessibilityState.disabled).toBe(false);
    await act(async () => { fireEvent.press(saveButton()); });
    await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1));
    expect([...(optionsOf(mockApply.mock.calls[0]).alreadyCountedIds ?? [])]).toEqual(['old']);
});

it('"Scan more" reads the anchor again, so a balance match in between moves it', async () => {
    await reachReview();
    await act(async () => { fireEvent.press(saveButton()); });
    await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1));
    expect(mockLoadAnchor).toHaveBeenCalledTimes(1);

    // The bank balance was matched after the first batch: the wallet now includes the 25th.
    mockLoadAnchor.mockResolvedValue({ day: '2026-10-26', at: '2026-10-26T10:00:00.000Z', amount: null, source: 'check_in' });
    await act(async () => { fireEvent.press(await screen.findByText('Scan more screenshots')); });
    await act(async () => {});
    expect(mockLoadAnchor).toHaveBeenCalledTimes(2);
    await act(async () => { fireEvent.press(screen.getByLabelText('Choose screenshots')); });
    await waitFor(() => expect(screen.getByText(/^2 found\. Tap anything to fix it\./)).toBeTruthy());
    await act(async () => { fireEvent.press(saveButton()); });
    await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(2));
    expect([...(optionsOf(mockApply.mock.calls[1]).alreadyCountedIds ?? [])].sort()).toEqual(['new', 'old']);
});

// ─── 4 Nov 2026 (logging-habit gate): the anchor applies to EVERY scan, not only ?from=first_use ────────────────────────────

describe('returning user (no ?from=first_use): the last balance check-in anchors the scan', () => {
    const CHECK_IN_ANCHOR: BalanceAnchor = { day: '2026-10-23', at: '2026-10-23T09:00:00.000Z', amount: null, source: 'check_in' };
    beforeEach(() => {
        mockParams = {};
        mockLoadAnchor.mockResolvedValue(CHECK_IN_ANCHOR);
    });

    it('reads the anchor, and saves rows dated before the check-in as history (no balance move) and later rows as new spending', async () => {
        await reachReview();
        expect(mockLoadAnchor).toHaveBeenCalledWith('u1');
        expect(screen.getByTestId('scan-anchor-card')).toBeTruthy();
        await act(async () => { fireEvent.press(saveButton()); });
        await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1));
        expect([...(optionsOf(mockApply.mock.calls[0]).alreadyCountedIds ?? [])]).toEqual(['old']);
    });

    it('holds the save until the anchor is known, exactly as first use does', async () => {
        let resolveAnchor: (value: BalanceAnchor | null) => void = () => {};
        mockLoadAnchor.mockImplementationOnce(() => new Promise((resolve) => { resolveAnchor = resolve; }));
        await reachReview();
        expect(saveButton().props.accessibilityState.disabled).toBe(true);
        await act(async () => { resolveAnchor(CHECK_IN_ANCHOR); });
        expect(saveButton().props.accessibilityState.disabled).toBe(false);
    });

    it('asks about rows dated on the check-in\'s own day and saves nothing until answered', async () => {
        mockScan.mockResolvedValue([row('same', '2026-10-23'), NEW]);
        await reachReview();
        expect(saveButton().props.accessibilityState.disabled).toBe(true);
        await act(async () => { fireEvent.press(screen.getByTestId('scan-anchor-included')); });
        expect(saveButton().props.accessibilityState.disabled).toBe(false);
        await act(async () => { fireEvent.press(saveButton()); });
        await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1));
        expect([...(optionsOf(mockApply.mock.calls[0]).alreadyCountedIds ?? [])]).toEqual(['same']);
    });

    it('no anchor at all (never checked in, no plan): no card, no history set, the scan saves exactly as it always did', async () => {
        mockLoadAnchor.mockResolvedValue(null);
        await reachReview();
        expect(screen.queryByTestId('scan-anchor-card')).toBeNull();
        await act(async () => { fireEvent.press(saveButton()); });
        await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1));
        expect(optionsOf(mockApply.mock.calls[0]).alreadyCountedIds).toBeUndefined();
    });

    it('the first-use wording is not shown to a returning user', async () => {
        render(<ScanExpensesScreen />);
        await act(async () => {});
        expect(screen.queryByTestId('scan-first-use-anchor')).toBeNull();
    });

    it('a plain save (nothing was history) keeps the done step as it always was: no balance line', async () => {
        mockLoadAnchor.mockResolvedValue({ ...CHECK_IN_ANCHOR, day: '2026-10-01' });
        mockApply.mockResolvedValue({ ...APPLIED, alreadyCounted: 0 });
        await reachReview();
        await act(async () => { fireEvent.press(saveButton()); });
        await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1));
        await screen.findByText('Scan more screenshots');
        expect(screen.queryByTestId('scan-first-use-outcome')).toBeNull();
    });

    it('a history-only save says the balance stayed (and never "balances updated")', async () => {
        mockScan.mockResolvedValue([OLD]);
        mockApply.mockResolvedValue({ ...APPLIED, inserted: 1, alreadyCounted: 1, walletBalanceAfter: 200, savedRows: [APPLIED.savedRows as never] });
        render(<ScanExpensesScreen />);
        await act(async () => {});
        await act(async () => { fireEvent.press(screen.getByLabelText('Choose screenshots')); });
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        await act(async () => { fireEvent.press(screen.getByLabelText('Add 1 transaction')); });
        await waitFor(() => expect(screen.getByTestId('scan-first-use-outcome')).toBeTruthy());
    });
});

describe('catch-up pilot: a saved scan batch records a scan_reviewed check-in (flag on only)', () => {
    it('flag ON: records one scan_reviewed fact after the batch saves', async () => {
        mockParams = {};
        mockCatchUp = true;
        await reachReview();
        await act(async () => { fireEvent.press(saveButton()); });
        await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(mockRecordCheckIn).toHaveBeenCalledTimes(1));
        expect(mockRecordCheckIn).toHaveBeenCalledWith({ userId: 'u1', kind: 'scan_reviewed' });
    });

    it('flag ON: a recordCheckIn that fails (rejects) never touches the saved rows or the done step', async () => {
        mockParams = {};
        mockCatchUp = true;
        mockRecordCheckIn.mockRejectedValue(new Error('storage full'));
        await reachReview();
        await act(async () => { fireEvent.press(saveButton()); });
        await waitFor(() => expect(mockRecordCheckIn).toHaveBeenCalled());
        expect(await screen.findByText('Scan more screenshots')).toBeTruthy();
        expect(alertSpy).not.toHaveBeenCalled();
    });

    it('flag ON: a batch that saved nothing records nothing', async () => {
        mockParams = {};
        mockCatchUp = true;
        mockApply.mockResolvedValue({ ...APPLIED, inserted: 0, queued: 0, alreadyCounted: 0, savedRows: [] });
        await reachReview();
        await act(async () => { fireEvent.press(saveButton()); });
        await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1));
        expect(mockRecordCheckIn).not.toHaveBeenCalled();
    });

    it('flag OFF: nothing is recorded', async () => {
        mockParams = {};
        await reachReview();
        await act(async () => { fireEvent.press(saveButton()); });
        await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1));
        expect(mockRecordCheckIn).not.toHaveBeenCalled();
    });
});
