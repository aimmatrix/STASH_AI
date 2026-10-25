/**
 * __tests__/scanExpensesPilotGate.test.tsx
 *
 * The screenshot scanner for a member of the 14-day free-Pro pilot
 * (app/scan-expenses.tsx; P8, P11, P-G18):
 *   - once the free days are over (or before they start) a scan needs Stash Pro:
 *     the one right screen opens BEFORE the picker, so nobody picks screenshots
 *     for a scan the server would refuse;
 *   - during the free days the picker just opens (no gate, no count);
 *   - while access is still being read, a legacy account is not blocked;
 *   - a scan admission is requested only in the last 24 hours;
 *   - a saved scan is first value and a meaningful return for the pilot.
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


const mockRequireAccess = jest.fn();
const mockAdmission = jest.fn(async () => 'adm-1');
const mockNoteSaved = jest.fn();
const mockH = 3_600_000;
const mockNow = Date.parse('2026-11-03T10:00:00Z');
type Pilot = {
    enabled: boolean; phase: string; premium: 'allow' | 'start' | 'subscribe' | 'wait'; endsAt?: number;
};
let mockPilot: Pilot = { enabled: true, phase: 'active', premium: 'allow' };
jest.mock('../context/accessValue', () => ({
    useAccess: () => ({
        enabled: mockPilot.enabled,
        phase: mockPilot.phase,
        capabilities: { coreWrite: 'allow', premium: mockPilot.premium, preserved: 'allow' },
        grant: mockPilot.endsAt ? { id: 'g1', startedAt: mockNow - 11 * 24 * mockH, endsAt: mockPilot.endsAt } : null,
        serverNow: () => mockNow,
        requireAccess: (...a: unknown[]) => mockRequireAccess(...a),
        requestScanAdmission: () => mockAdmission(),
    }),
}));
jest.mock('../lib/access/accessNotes', () => ({ noteSavedWork: (...a: unknown[]) => mockNoteSaved(...a) }));


import ScanExpensesScreen from '../app/scan-expenses';

const SHOT = { uri: 'file:///cache/shot.png', base64: 'AAAA', mimeType: 'image/png' };
const ROW = {
    id: 'r1', merchant: 'Tesco', amount: 4.2, category: 'Food', dateISO: '2026-09-23', direction: 'expense',
    confidence: 0.9, duplicate: false,
};
const APPLIED = {
    inserted: 1, queued: 0, rejected: 0, failed: 0, walletDelta: 4.2, lastError: null,
    savedRows: [{ merchant: 'Tesco', amount: 4.2, direction: 'expense' }],
};
const CHOOSE = 'Choose screenshots';

let alertSpy: jest.SpyInstance;

beforeEach(() => {
    jest.clearAllMocks();
    mockGateRenders.length = 0;
    mockParams = {};
    mockUserId = 'u1';
    mockOnline = true;
    mockCanGoBack = true;
    mockAccess = { loading: false, isPro: true, freeLeft: null, canScan: true };
    mockFreeScan = undefined;
    mockPilot = { enabled: true, phase: 'active', premium: 'allow' };
    mockRequireAccess.mockReturnValue(false);
    mockPick.mockResolvedValue([SHOT]);
    mockScan.mockResolvedValue([ROW]);
    mockApply.mockResolvedValue(APPLIED);
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => alertSpy.mockRestore());

async function renderScreen() {
    const view = render(<ScanExpensesScreen />);
    await act(async () => {});
    return view;
}

async function tapChoose() {
    await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); });
    await act(async () => {});
}

describe('P8 the gate before the picker', () => {
    it.each([
        ['expired', 'subscribe'],
        ['not_started', 'start'],
    ] as const)('%s (%s): the access screen opens and the picker never does, even when the state changed under an open picker', async (phase, premium) => {
        const view = await renderScreen();
        // The picker was open during the free days; access has since gone (the app stayed open past the end).
        mockPilot = { enabled: true, phase, premium };
        view.rerender(<ScanExpensesScreen />);
        await act(async () => {});
        await tapChoose();
        expect(mockRequireAccess).toHaveBeenCalledWith('premium', 'scan_screen');
        expect(mockPick).not.toHaveBeenCalled();
        expect(mockScan).not.toHaveBeenCalled();
    });

    it('an expired member who opens the scanner meets the lock card, not the picker', async () => {
        mockPilot = { enabled: true, phase: 'expired', premium: 'subscribe' };
        mockAccess = { loading: false, isPro: false, freeLeft: null, canScan: false };
        await renderScreen();
        expect(screen.getByTestId('pro-gate-upgrade')).toBeTruthy();
        expect(screen.queryByLabelText(CHOOSE)).toBeNull();
        // No promise of a free scan anywhere on it.
        expect(screen.queryByText(/free scans? left/)).toBeNull();
    });

    it('during the free days nothing is asked and the picker opens', async () => {
        await renderScreen();
        await tapChoose();
        expect(mockRequireAccess).not.toHaveBeenCalled();
        expect(mockPick).toHaveBeenCalledTimes(1);
        expect(mockScan).toHaveBeenCalledTimes(1);
    });

    it('while access is still being read a legacy account is not blocked (the server stays the authority)', async () => {
        mockPilot = { enabled: true, phase: 'loading', premium: 'wait' };
        await renderScreen();
        await tapChoose();
        expect(mockRequireAccess).not.toHaveBeenCalled();
        expect(mockPick).toHaveBeenCalledTimes(1);
    });

    it('the pilot off: the legacy path, untouched', async () => {
        mockPilot = { enabled: false, phase: 'not_in_pilot', premium: 'allow' };
        await renderScreen();
        await tapChoose();
        expect(mockRequireAccess).not.toHaveBeenCalled();
        expect(mockPick).toHaveBeenCalledTimes(1);
    });
});

describe('P-G18 a scan admission only in the last 24 hours', () => {
    it('ending soon with more than a day left: none requested', async () => {
        mockPilot = { enabled: true, phase: 'ending_soon', premium: 'allow', endsAt: mockNow + 48 * mockH };
        await renderScreen();
        await tapChoose();
        expect(mockAdmission).not.toHaveBeenCalled();
        expect(mockScan).toHaveBeenCalledTimes(1);
    });

    it('ending soon with a day or less left: requested before the scan', async () => {
        mockPilot = { enabled: true, phase: 'ending_soon', premium: 'allow', endsAt: mockNow + 20 * mockH };
        await renderScreen();
        await tapChoose();
        expect(mockAdmission).toHaveBeenCalledTimes(1);
        expect(mockScan).toHaveBeenCalledTimes(1);
    });

    it('active: none requested', async () => {
        mockPilot = { enabled: true, phase: 'active', premium: 'allow', endsAt: mockNow + 10 * 24 * mockH };
        await renderScreen();
        await tapChoose();
        expect(mockAdmission).not.toHaveBeenCalled();
    });
});

describe('P11 a saved scan counts for the pilot', () => {
    it('rows really saved note first value (path scan) and the scan_saved return', async () => {
        await renderScreen();
        await tapChoose();
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        await act(async () => { fireEvent.press(screen.getByLabelText('Add 1 transaction')); });
        await act(async () => {});
        expect(mockApply).toHaveBeenCalledTimes(1);
        expect(mockNoteSaved).toHaveBeenCalledWith('u1', { path: 'scan', action: 'scan_saved' });
    });
});
