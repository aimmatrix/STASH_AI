/**
 * The screenshot scanner's expense journey (app/scan-expenses.tsx, analytics
 * schema 2, final_design.md §A.2 / expense_contract.md §5.3, package E2):
 *   - one journey per visit, started once access resolves; a fresh Quick
 *     Expense hand-off continues that journey instead (no second started);
 *   - one `expense_capture_result` per scan attempt: rows / empty / unparseable
 *     (from the reply's shape) / cancelled / blocked / error;
 *   - save tries: a durable one folds into the end; a save that throws after
 *     some rows landed is `partial save_threw` (only the rows it inserted count
 *     as saved; the tracker turns a failed try with durable items into partial)
 *     and the retry ends the journey saved; validation, reconcile cancel and a same-tick
 *     double tap (`concurrent`, its excluded duplicates counted once) are
 *     reported; a partial save describes no rows it cannot tell apart;
 *   - exits: header back, the statement cross-link (and the focus back after
 *     it starts a new journey), unmount, "Scan more".
 * The scanned rows are dated yesterday relative to the real clock, so the
 * `log_delay` bucket does not drift with the calendar.
 * Every captured canonical event is validated on its own (RULE 7) and none may
 * carry a merchant, an amount, a date or a row id. Product behaviour (alerts,
 * apply calls) is asserted unchanged alongside.
 */
process.env.TZ = 'Europe/London';

import React from 'react';
import { Alert } from 'react-native';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

const mockBack = jest.fn();
const mockDismissTo = jest.fn();
const mockRequestImportHistoryOpen = jest.fn();
jest.mock('../lib/dashboardEvents', () => ({ requestImportHistoryOpen: () => mockRequestImportHistoryOpen() }));
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockOpenPaywall = jest.fn();
const mockRefresh = jest.fn(async () => {});
let mockAccess = { loading: false, isPro: true, freeLeft: null as number | null, canScan: true };
let mockOnline = true;
const mockPick = jest.fn();
const mockScanOutcome = jest.fn();
const mockApply = jest.fn();
let mockReconcileProps: { onCancel: () => void; onComplete: (handled: string[]) => void } | null = null;
const mockStore = new Map<string, string>();

jest.mock('../lib/posthog', () => ({ posthog: { capture: jest.fn(), ready: jest.fn(async () => {}), getDistinctId: jest.fn(() => 'u1') } }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('crypto').randomUUID() }));
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockStore.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => { mockStore.set(k, v); }),
        removeItem: jest.fn(async (k: string) => { mockStore.delete(k); }),
    },
}));
jest.mock('../lib/scanAllowance', () => ({ markScanAllowanceSpent: jest.fn(async () => {}) }));
jest.mock('expo-router', () => ({
    useRouter: () => ({ replace: mockReplace, push: mockPush, back: mockBack, dismissTo: mockDismissTo, canGoBack: () => true }),
    useLocalSearchParams: () => ({}),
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
jest.mock('../components/ScanSubscriptionReconcile', () => ({
    ScanSubscriptionReconcile: (props: { onCancel: () => void; onComplete: (handled: string[]) => void }) => {
        mockReconcileProps = props;
        return null;
    },
}));
jest.mock('../components/animations/ReadingTransactions', () => ({ ReadingTransactions: () => null }));
jest.mock('../components/animations/ScanSuccess', () => ({ ScanSuccess: () => null }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', is_anonymous: false } }) }));
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ viewerIsPro: true, proStatusLoading: false, openPaywall: mockOpenPaywall, refreshProStatus: jest.fn() }),
}));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencyCode: 'GBP', currencySymbol: '£' }) }));
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: mockOnline }) }));
jest.mock('../hooks/useScanAccess', () => ({ useScanAccess: () => ({ ...mockAccess, refresh: mockRefresh }) }));
jest.mock('../lib/quickExpenseEvents', () => ({ requestQuickExpenseOpen: jest.fn() }));
// The journey tracker requires lib/analytics lazily and sends through track().
jest.mock('../lib/analytics', () => ({ Analytics: { proGateViewed: jest.fn() }, track: jest.fn() }));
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
    MAX_SCAN_SCREENSHOTS: 6,
    SCREENSHOT_UNREADABLE_MSG: 'Could not read a selected screenshot.',
    SCREENSHOT_TOO_LARGE_MSG: 'One of the screenshots is too large (max ~5MB each).',
    CAPTURED_UNREADABLE_MSG: 'Could not read a captured photo.',
    CAPTURED_TOO_LARGE_MSG: 'One of the photos is too large (max ~5MB each).',
    pickTransactionScreenshots: () => mockPick(),
    readCapturedScreenshots: jest.fn(async () => []),
    scanTransactionScreenshotsWithBalance: (...args: unknown[]) => mockScanOutcome(...args),
    applyScannedTransactions: (...args: unknown[]) => mockApply(...args),
    deletePickerCacheCopies: jest.fn(async () => {}),
}));

import { NavigationContext } from '@react-navigation/native';
import ScanExpensesScreen from '../app/scan-expenses';
import { __resetExpenseJourneysForTests, beginExpenseJourney, handoffExpenseJourney } from '../lib/expenseJourney';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';
import { validateCanonical } from '../lib/analyticsCatalogue';

const { track } = jest.requireMock('../lib/analytics') as { track: jest.Mock };

const SHOT = { uri: 'file:///cache/shot.png', base64: 'AAAA', mimeType: 'image/png' };
const CHOOSE = 'Choose screenshots';

/** A local day key `daysAgo` days back (the scanned rows' dates move with the clock, so `log_delay` stays '1d'). */
function dayKey(daysAgo: number): string {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const YESTERDAY = dayKey(1);

function scanned(id: string, over: Record<string, unknown> = {}) {
    return {
        id, merchant: `Tesco ${id}`, amount: 4.2, category: 'Food', dateISO: YESTERDAY, direction: 'expense',
        confidence: 0.9, duplicate: false, duplicateReason: null, similarTo: null, isSubscription: false, suggestedCycle: null,
        ...over,
    };
}
const outcome = (rows: unknown[], extra: Record<string, unknown> = {}) => ({ rows, balance: null, responseShape: 'list', droppedInvalid: 0, ...extra });

type ApplyProgressLike = { inserted: number; queued: number; rejected: number; failed: number };
type ApplyOptionsLike = { handledIds?: Set<string>; analytics?: { progress?: ApplyProgressLike } };
/** Each apply call: the row ids it found already handled on entry, and how many it inserted. */
let applyCalls: { handledOnEntry: string[]; inserted: number }[] = [];

/** applyScannedTransactions as the screen sees it: marks the rows handled (and counts them), then reports. */
function applyWrites(opts: { throwAfter?: number; awaitInsert?: boolean } = {}) {
    return async (_uid: string, rows: { id: string }[], _sym: string, _code: string, options: ApplyOptionsLike) => {
        const call = { handledOnEntry: [...(options.handledIds ?? [])], inserted: 0 };
        applyCalls.push(call);
        let inserted = 0;
        for (const row of rows) {
            if (options.handledIds?.has(row.id)) continue;
            if (opts.throwAfter !== undefined && inserted === opts.throwAfter) throw new Error('save path blew up');
            // The real save marks a row handled only once its insert came back.
            if (opts.awaitInsert) await Promise.resolve();
            options.handledIds?.add(row.id);
            inserted += 1;
            call.inserted = inserted;
            if (options.analytics?.progress) options.analytics.progress.inserted += 1;
        }
        return {
            inserted, queued: 0, rejected: 0, failed: 0, walletDelta: 0, walletBalanceAfter: null, walletUpdateFailed: false,
            savedRows: [], lastError: null,
        };
    };
}

/** Captured journey events, each validated against the catalogue on its own (RULE 7). */
function events(): [string, Record<string, unknown>][] {
    const list = track.mock.calls
        .filter(([name]) => String(name).startsWith('expense_'))
        .map(([name, props]) => {
            const { feature: _f, feature_area: _a, policy_edits: _p, ...rest } = props as Record<string, unknown>;
            return [name as string, rest] as [string, Record<string, unknown>];
        });
    for (const [name, props] of list) {
        const before = getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length;
        expect(validateCanonical(name, props).edits).toBe(0);
        expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length).toBe(before);
    }
    return list;
}
const names = () => events().map(([n]) => n);
const all = (name: string) => events().filter(([n]) => n === name).map(([, p]) => p);
const last = (name: string) => all(name).pop();
/** Nothing typed or read ever leaves: merchants, amounts, dates, row ids. */
function noLeak() {
    const sent = JSON.stringify(events());
    for (const value of ['Tesco', 'Netflix', '4.2', YESTERDAY, '"r1"', '"r2"', 'shot.png']) expect(sent).not.toContain(value);
}

let alertSpy: jest.SpyInstance;

beforeEach(() => {
    jest.clearAllMocks();
    __resetExpenseJourneysForTests();
    mockStore.clear();
    resetPolicyViolations();
    mockAccess = { loading: false, isPro: true, freeLeft: null, canScan: true };
    mockOnline = true;
    mockReconcileProps = null;
    applyCalls = [];
    mockPick.mockResolvedValue([SHOT]);
    mockScanOutcome.mockResolvedValue(outcome([scanned('r1')]));
    mockApply.mockImplementation(applyWrites());
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(async () => {
    // Unmount here and let the journey's unmount end (a tick later) run inside the test.
    cleanup();
    await new Promise((resolve) => setTimeout(resolve, 5));
    alertSpy.mockRestore();
});

async function renderScreen(ui: React.ReactElement = <ScanExpensesScreen />) {
    const view = render(ui);
    await act(async () => {});
    return view;
}
const pick = async () => { await act(async () => { fireEvent.press(screen.getByLabelText(CHOOSE)); }); };
const save = async (count: number) => {
    await act(async () => { fireEvent.press(screen.getByLabelText(count === 1 ? "Add 1 transaction" : `Add ${count} transactions`)); });
};
/** The Pressable's own onPress (the host element under a label only carries responder props). */
function onPressOf(label: string): () => void {
    let node: ReturnType<typeof screen.getByLabelText> | null = screen.getByLabelText(label);
    while (node && typeof node.props.onPress !== 'function') node = node.parent;
    return node!.props.onPress as () => void;
}
/** Let the unmount end (a tick later) and the tracker's timers run. */
const tick = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); });

/** A stand-in for the route's navigation object: only its focus/blur listeners. */
function fakeNavigation() {
    const listeners: Record<string, Set<() => void>> = { focus: new Set(), blur: new Set() };
    return {
        value: {
            addListener: (type: string, cb: () => void) => {
                listeners[type]?.add(cb);
                return () => { listeners[type]?.delete(cb); };
            },
        } as never,
        fire: (type: 'focus' | 'blur') => act(async () => { for (const cb of [...listeners[type]]) cb(); }),
        listening: () => listeners.focus.size + listeners.blur.size,
    };
}

describe('one journey per visit', () => {
    it('starts once access resolves, with the scanner props; a save ends it saved', async () => {
        await renderScreen();
        expect(names()).toEqual(['expense_journey_started']);
        expect(last('expense_journey_started')).toMatchObject({
            surface: 'scanner', entry_point: 'unknown', start_kind: 'user_open', scan_access: 'pro',
        });
        await pick();
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        await save(1);
        await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1));
        // The journey id rides into the apply (additive); the product options are unchanged.
        const id = last('expense_journey_started')!.journey_id;
        expect(mockApply.mock.calls[0][4]).toMatchObject({ offline: false, analytics: { journeyId: id, inputMethod: 'screenshot_scan' } });
        expect(names()).toEqual(['expense_journey_started', 'expense_capture_result', 'expense_journey_ended']);
        expect(last('expense_journey_ended')).toMatchObject({
            journey_id: id, surface: 'scanner', surfaces_path: 'scanner', outcome: 'saved', persistence: 'server_confirmed',
            last_stage: 'done', attempt_count: 1, save_try_count: 1, items_saved_band: '1', methods_path: 'screenshot_scan',
            log_delay: '1d', direction_mix: 'expense',
        });
        noLeak();
    });

    it('no access yet (spinner): no journey; it starts when access resolves', async () => {
        mockAccess = { loading: true, isPro: false, freeLeft: null, canScan: false };
        const view = await renderScreen();
        expect(names()).toEqual([]);
        mockAccess = { loading: false, isPro: false, freeLeft: 1, canScan: true };
        view.rerender(<ScanExpensesScreen />);
        await act(async () => {});
        expect(last('expense_journey_started')).toMatchObject({ scan_access: 'free_left' });
    });

    it('StrictMode: one started event, and the journey only ends on the real unmount', async () => {
        const view = await renderScreen(<React.StrictMode><ScanExpensesScreen /></React.StrictMode>);
        await tick();
        expect(names()).toEqual(['expense_journey_started']);
        view.unmount();
        await tick();
        expect(names()).toEqual(['expense_journey_started', 'expense_journey_ended']);
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'abandoned', exit_via: 'unmount' });
    });

    it('F2: a fresh Quick Expense hand-off continues that journey (no second started)', async () => {
        const qe = beginExpenseJourney({ surface: 'quick_expense', startKind: 'user_open', userId: 'u1', entryPoint: 'home_fab' });
        handoffExpenseJourney(qe, 'scanner');
        mockScanOutcome.mockResolvedValue(outcome([
            scanned('r1'),
            scanned('r2', { amount: 7.5 }),
            scanned('r3', { duplicate: true, duplicateReason: 'history' }),
        ]));
        await renderScreen();
        await pick();
        await waitFor(() => expect(screen.getByText(/^3 found\. Tap anything to fix it\./)).toBeTruthy());
        // The user fixes one name the AI misread.
        fireEvent.changeText(screen.getByDisplayValue('Tesco r1'), 'Tesco Metro');
        await save(2);
        await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1));

        expect(all('expense_journey_started')).toHaveLength(1);
        expect(last('expense_journey_started')).toMatchObject({ journey_id: qe.id, surface: 'quick_expense', entry_point: 'home_fab' });
        expect(last('expense_capture_result')).toMatchObject({
            journey_id: qe.id, attempt_index: 1, surface: 'scanner', input_method: 'screenshot_scan', outcome: 'rows',
            result_count_band: '2-5', duplicate_count_band: '1', low_conf_count_band: '0', response_shape: 'list',
            dropped_invalid_band: '0', image_count: 1, image_source: 'library',
        });
        expect(last('expense_journey_ended')).toMatchObject({
            journey_id: qe.id, surface: 'scanner', surfaces_path: 'quick_expense>scanner', entry_point: 'home_fab',
            outcome: 'saved', items_saved_band: '2-5', items_duplicate_band: '1', corrected_fields: ['name'],
            rows_excluded_band: '0', duplicates_included_band: '0',
        });
        noLeak();
    });
});

describe('scan attempts: one capture result each', () => {
    it('zero rows: empty vs unparseable comes from the reply shape (the alert is the same)', async () => {
        mockScanOutcome
            .mockResolvedValueOnce(outcome([], { responseShape: 'empty_text', droppedInvalid: undefined }))
            .mockResolvedValueOnce(outcome([], { responseShape: 'unparseable', droppedInvalid: undefined }))
            .mockResolvedValueOnce(outcome([], { responseShape: 'list', droppedInvalid: 3 }));
        await renderScreen();
        await pick();
        await pick();
        await pick();
        expect(alertSpy.mock.calls.map((c) => c[0])).toEqual(['No transactions found', 'No transactions found', 'No transactions found']);
        expect(all('expense_capture_result').map((p) => [p.attempt_index, p.outcome, p.response_shape, p.dropped_invalid_band])).toEqual([
            [1, 'empty', 'empty_text', undefined],
            [2, 'unparseable', 'unparseable', undefined],
            [3, 'empty', 'list', '2-5'],
        ]);
        expect(all('expense_capture_result')[0]).toMatchObject({ image_count: 1, image_source: 'library', extract_ms: expect.any(Number) });
    });

    it('offline: blocked offline, the same alert, and the journey ends blocked at the gate', async () => {
        mockOnline = false;
        await renderScreen();
        await pick();
        expect(alertSpy).toHaveBeenCalledWith('You’re offline', 'Scanning needs an internet connection — reconnect and try again.');
        expect(mockPick).not.toHaveBeenCalled();
        expect(last('expense_capture_result')).toMatchObject({ outcome: 'blocked', error_code: 'offline' });
        await act(async () => { fireEvent.press(screen.getByLabelText('Go back')); });
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'blocked', last_stage: 'gate_offline', exit_via: 'header_back', blocked_count: 1 });
    });

    it('picker cancelled: cancelled at the picker', async () => {
        mockPick.mockResolvedValueOnce([]);
        await renderScreen();
        await pick();
        expect(last('expense_capture_result')).toMatchObject({ outcome: 'cancelled', cancel_point: 'picker', image_source: 'library' });
    });

    it('a failed scan: the closed error code only, with the same alert', async () => {
        mockScanOutcome.mockRejectedValueOnce(new Error('RATE_LIMIT'));
        mockPick.mockRejectedValueOnce(new Error('One of the screenshots is too large (max ~5MB each).'));
        await renderScreen();
        await pick();
        await pick();
        expect(alertSpy.mock.calls.map((c) => c[0])).toEqual(['Scan failed', 'Scan failed']);
        // The pick failed first (no extraction), then the scan.
        expect(all('expense_capture_result').map((p) => [p.outcome, p.error_code])).toEqual([
            ['error', 'image_too_large'],
            ['error', 'rate_limited'],
        ]);
        expect(all('expense_capture_result')[1]).toMatchObject({ image_count: 1, extract_ms: expect.any(Number) });
        expect(JSON.stringify(events())).not.toContain('too large');
    });

    it('PRO_REQUIRED for a free account: blocked pro_required, then the lock card is a gate', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 1, canScan: true };
        mockRefresh.mockImplementationOnce(async () => {
            mockAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        });
        mockScanOutcome.mockRejectedValueOnce(new Error('PRO_REQUIRED'));
        await renderScreen();
        await pick();
        expect(mockOpenPaywall).toHaveBeenCalledWith('scanReceipts');
        expect(last('expense_capture_result')).toMatchObject({ outcome: 'blocked', error_code: 'pro_required' });
        await act(async () => { fireEvent.press(screen.getByLabelText('Go back')); });
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'blocked', last_stage: 'gate_pro' });
    });

    it('the lock card on arrival: started locked, ended blocked at gate_pro', async () => {
        mockAccess = { loading: false, isPro: false, freeLeft: 0, canScan: false };
        await renderScreen();
        expect(last('expense_journey_started')).toMatchObject({ scan_access: 'locked' });
        await act(async () => { fireEvent.press(screen.getByLabelText('Go back')); });
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'blocked', last_stage: 'gate_pro', exit_via: 'header_back' });
    });
});

describe('save tries', () => {
    it('F8a: a save that throws after 3 of 5 rows, then a retry: one partial save_threw, one end saved over 2 tries', async () => {
        mockScanOutcome.mockResolvedValue(outcome(['r1', 'r2', 'r3', 'r4', 'r5'].map((id) => scanned(id))));
        mockApply.mockImplementationOnce(applyWrites({ throwAfter: 3 })).mockImplementationOnce(applyWrites());
        await renderScreen();
        await pick();
        await waitFor(() => expect(screen.getByText(/^5 found\. Tap anything to fix it\./)).toBeTruthy());
        await save(5);
        await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Could not save', 'save path blew up'));
        expect(names()).not.toContain('expense_journey_ended');
        await save(5);
        await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(2));
        // The retry started from the three rows the failed try had written, and wrote only the other two.
        expect(applyCalls).toEqual([
            { handledOnEntry: [], inserted: 3 },
            { handledOnEntry: ['r1', 'r2', 'r3'], inserted: 2 },
        ]);

        expect(all('expense_save_result')).toEqual([expect.objectContaining({
            save_try: 1, attempt_index: 1, outcome: 'partial', error_code: 'save_threw', items_saved_band: '2-5',
            items_queued_band: '0', items_not_saved_band: '0',
        })]);
        expect(all('expense_journey_ended')).toHaveLength(1);
        expect(last('expense_journey_ended')).toMatchObject({
            outcome: 'saved', save_try_count: 2, error_count: 1, items_saved_band: '2-5', last_stage: 'done',
        });
        noLeak();
    });

    it('a save that throws part-way: only the rows it inserted count as saved (queued and refused ones are not)', async () => {
        mockScanOutcome.mockResolvedValue(outcome(['r1', 'r2', 'r3'].map((id) => scanned(id))));
        mockApply.mockImplementationOnce(async (_uid: string, _rows: unknown[], _sym: string, _code: string, options: ApplyOptionsLike) => {
            const counts = options.analytics?.progress;
            // r1 inserted, r2 queued, r3 refused: all three handled, then the save throws.
            for (const [id, key] of [['r1', 'inserted'], ['r2', 'queued'], ['r3', 'rejected']] as const) {
                options.handledIds?.add(id);
                if (counts) counts[key] += 1;
            }
            throw new Error('save path blew up');
        });
        await renderScreen();
        await pick();
        await waitFor(() => expect(screen.getByText(/^3 found\. Tap anything to fix it\./)).toBeTruthy());
        await save(3);
        await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Could not save', 'save path blew up'));
        expect(last('expense_save_result')).toMatchObject({
            save_try: 1, outcome: 'partial', error_code: 'save_threw',
            items_saved_band: '1', items_queued_band: '1', items_not_saved_band: '1',
        });
        expect(names()).not.toContain('expense_journey_ended');
        // Leaving now is a partial save on both stores, not a failure with nothing kept.
        await act(async () => { fireEvent.press(screen.getByLabelText('Go back')); });
        expect(last('expense_journey_ended')).toMatchObject({
            outcome: 'partially_saved', persistence: 'mixed', error_code: 'save_threw',
        });
    });

    it('a partial save with a refused row: no dates or direction from rows that may not have saved', async () => {
        mockScanOutcome.mockResolvedValue(outcome([scanned('r1'), scanned('r2', { direction: 'income', category: 'Other' })]));
        await renderScreen();
        await pick();
        await waitFor(() => expect(screen.getByText(/^2 found\. Tap anything to fix it\./)).toBeTruthy());
        mockApply.mockImplementationOnce(async (_uid: string, rows: { id: string }[], _sym: string, _code: string, options: ApplyOptionsLike) => {
            // One inserted, one refused: both are handled, and which was which is not reported.
            for (const row of rows) options.handledIds?.add(row.id);
            return {
                inserted: 1, queued: 0, rejected: 1, failed: 0, walletDelta: 0, walletBalanceAfter: null, walletUpdateFailed: false,
                savedRows: [], lastError: 'the server did not accept the row format',
            };
        });
        await save(2);
        await waitFor(() => expect(all('expense_journey_ended')).toHaveLength(1));
        expect(last('expense_save_result')).toMatchObject({
            outcome: 'partial', error_code: 'constraint', items_saved_band: '1', items_not_saved_band: '1',
        });
        const ended = last('expense_journey_ended')!;
        expect(ended).toMatchObject({ outcome: 'partially_saved', persistence: 'server_confirmed', items_saved_band: '1' });
        expect(ended).not.toHaveProperty('log_delay');
        expect(ended).not.toHaveProperty('log_delay_oldest');
        expect(ended).not.toHaveProperty('direction_mix');
    });

    it('validation keeps its alert and is a blocked save try', async () => {
        await renderScreen();
        await pick();
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        fireEvent.changeText(screen.getByDisplayValue('4.20'), 'abc');
        await save(1);
        fireEvent.changeText(screen.getByDisplayValue('abc'), '4.20');
        fireEvent.changeText(screen.getByDisplayValue('Tesco r1'), '   ');
        await save(1);
        expect(alertSpy.mock.calls.map((c) => c[0])).toEqual(['Invalid amount', 'Missing name']);
        expect(mockApply).not.toHaveBeenCalled();
        expect(all('expense_save_result').map((p) => [p.save_try, p.outcome, p.block_reason])).toEqual([
            [1, 'blocked', 'invalid_amount'],
            [2, 'blocked', 'missing_name'],
        ]);
    });

    it('reconcile: Cancel is a cancelled save try; completing commits the held try', async () => {
        mockScanOutcome.mockResolvedValue(outcome([scanned('r1', { merchant: 'Netflix', category: 'Subscriptions', isSubscription: true })]));
        await renderScreen();
        await pick();
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        await save(1);
        await waitFor(() => expect(mockReconcileProps).not.toBeNull());
        await act(async () => { mockReconcileProps!.onCancel(); });
        expect(mockApply).not.toHaveBeenCalled();
        expect(last('expense_save_result')).toMatchObject({ save_try: 1, outcome: 'cancelled', cancel_point: 'reconcile' });

        mockReconcileProps = null;
        await save(1);
        await waitFor(() => expect(mockReconcileProps).not.toBeNull());
        await act(async () => { mockReconcileProps!.onComplete(['netflix']); });
        await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1));
        expect(all('expense_save_result')).toHaveLength(1);
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'saved', save_try_count: 2 });
        noLeak();
    });

    it('a same-tick double tap runs one save: one apply, no concurrent try, the button busy until it lands', async () => {
        // Both taps land before React re-renders the button as disabled; the single-flight claim is synchronous.
        let release!: () => void;
        const gate = new Promise<void>((resolve) => { release = resolve; });
        const write = applyWrites({ awaitInsert: true });
        mockApply.mockImplementation(async (...args: Parameters<typeof write>) => {
            await gate;
            return write(...args);
        });
        await renderScreen();
        await pick();
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        const onPress = onPressOf('Add 1 transaction');
        await act(async () => {
            onPress();
            onPress();
        });
        // Still in flight: one apply started, and the button says it is busy (label unchanged).
        expect(mockApply).toHaveBeenCalledTimes(1);
        expect(screen.getByLabelText('Add 1 transaction').props.accessibilityState).toEqual({ disabled: true, busy: true });
        await act(async () => { release(); });
        await waitFor(() => expect(all('expense_journey_ended')).toHaveLength(1));
        expect(mockApply).toHaveBeenCalledTimes(1);
        expect(applyCalls).toEqual([{ handledOnEntry: [], inserted: 1 }]);
        expect(all('expense_save_result').filter((p) => p.concurrent === true)).toEqual([]);
        expect(all('expense_save_result')).toEqual([]);
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'saved', save_try_count: 1 });
    });

    it('a double tap during the subscription lookup (before the saving step) still runs one save', async () => {
        const { fetchReconcileSubscriptions } = jest.requireMock('../lib/scanSubscriptionActions') as { fetchReconcileSubscriptions: jest.Mock };
        let release!: () => void;
        fetchReconcileSubscriptions.mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve([]); }));
        mockScanOutcome.mockResolvedValue(outcome([scanned('r1', { merchant: 'Netflix', isSubscription: true, suggestedCycle: 'monthly' })]));
        await renderScreen();
        await pick();
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        const onPress = onPressOf('Add 1 transaction');
        await act(async () => {
            onPress();
            onPress();
        });
        expect(screen.getByLabelText('Add 1 transaction').props.accessibilityState).toMatchObject({ busy: true });
        await act(async () => { release(); });
        // One lookup, one reconcile sheet, nothing written yet.
        await waitFor(() => expect(mockReconcileProps).not.toBeNull());
        expect(mockApply).not.toHaveBeenCalled();
        await act(async () => { mockReconcileProps!.onComplete(['netflix']); });
        await waitFor(() => expect(all('expense_journey_ended')).toHaveLength(1));
        expect(fetchReconcileSubscriptions).toHaveBeenCalledTimes(1);
        expect(mockApply).toHaveBeenCalledTimes(1);
        expect(all('expense_save_result').filter((p) => p.concurrent === true)).toEqual([]);
    });

    it('after a failed save the claim is released: a separate tap retries (and the button is not busy)', async () => {
        mockApply.mockImplementationOnce(applyWrites({ throwAfter: 0 })).mockImplementationOnce(applyWrites());
        await renderScreen();
        await pick();
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        await save(1);
        await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Could not save', 'save path blew up'));
        expect(screen.getByLabelText('Add 1 transaction').props.accessibilityState).toEqual({ disabled: false, busy: false });
        await save(1);
        await waitFor(() => expect(all('expense_journey_ended')).toHaveLength(1));
        expect(mockApply).toHaveBeenCalledTimes(2);
        expect(all('expense_save_result').filter((p) => p.concurrent === true)).toEqual([]);
    });

    it('a retry counts the duplicate rows the user left out once, not once per try', async () => {
        mockApply.mockImplementationOnce(applyWrites({ throwAfter: 0 })).mockImplementationOnce(applyWrites());
        mockScanOutcome.mockResolvedValue(outcome([scanned('r1'), scanned('r2', { duplicate: true, duplicateReason: 'history' })]));
        await renderScreen();
        await pick();
        await waitFor(() => expect(screen.getByText(/^2 found\. Tap anything to fix it\./)).toBeTruthy());
        await save(1);
        await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Could not save', 'save path blew up'));
        await save(1);
        await waitFor(() => expect(all('expense_journey_ended')).toHaveLength(1));
        expect(mockApply).toHaveBeenCalledTimes(2);
        // Two tries over the same reviewed rows: one excluded duplicate, not two.
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'saved', save_try_count: 2, items_duplicate_band: '1' });
    });

    it('a retry that finds every row already written is duplicates_only; the journey stays saved', async () => {
        // The first try writes the row and then dies before reporting; the retry finds it already handled.
        mockApply.mockImplementationOnce(async (...args: Parameters<ReturnType<typeof applyWrites>>) => {
            await applyWrites()(...args);
            throw new Error('save path blew up');
        }).mockImplementationOnce(applyWrites());
        await renderScreen();
        await pick();
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        await save(1);
        await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Could not save', 'save path blew up'));
        await save(1);
        await waitFor(() => expect(all('expense_journey_ended')).toHaveLength(1));
        expect(all('expense_save_result').map((p) => p.outcome)).toContain('duplicates_only');
        expect(all('expense_save_result').filter((p) => p.concurrent === true)).toEqual([]);
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'saved', items_saved_band: '1' });
    });

    it('offline at save: everything queued is local_queued (persistence on the end)', async () => {
        await renderScreen();
        await pick();
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        mockApply.mockResolvedValueOnce({
            inserted: 0, queued: 1, rejected: 0, failed: 0, walletDelta: 0, walletBalanceAfter: null, walletUpdateFailed: false,
            savedRows: [], lastError: null,
        });
        await save(1);
        await waitFor(() => expect(all('expense_journey_ended')).toHaveLength(1));
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'saved', persistence: 'local_queued', items_queued: 1 });
    });

    it('a server that refuses every row: failed (constraint), shown on the done step', async () => {
        await renderScreen();
        await pick();
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        mockApply.mockResolvedValueOnce({
            inserted: 0, queued: 0, rejected: 1, failed: 0, walletDelta: 0, walletBalanceAfter: null, walletUpdateFailed: false,
            savedRows: [], lastError: 'the server did not accept the row format',
        });
        await save(1);
        await waitFor(() => expect(all('expense_journey_ended')).toHaveLength(1));
        expect(last('expense_save_result')).toMatchObject({ outcome: 'failed', error_code: 'constraint', items_not_saved_band: '1' });
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'failed', error_code: 'constraint', persistence: 'none' });
    });
});

describe('exits', () => {
    it('header back on the review step: abandoned, header_back', async () => {
        await renderScreen();
        await pick();
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        await act(async () => { fireEvent.press(screen.getByLabelText('Go back')); });
        expect(mockBack).toHaveBeenCalledTimes(1);
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'abandoned', exit_via: 'header_back', last_stage: 'review' });
    });

    it('the statement cross-link: switched_task to statement_import; a scan after coming back is a new journey', async () => {
        await renderScreen();
        await act(async () => {
            fireEvent.press(screen.getByTestId('scan-analyse-statement-instead'));
        });
        expect(mockDismissTo).toHaveBeenCalledWith('/(tabs)');
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'abandoned', exit_via: 'switched_task', switched_to: 'statement_import' });
        await pick();
        expect(all('expense_journey_started')).toHaveLength(2);
        const [first, second] = all('expense_journey_started');
        expect(second.journey_id).not.toBe(first.journey_id);
        expect(last('expense_capture_result')).toMatchObject({ journey_id: second.journey_id });
        expect(last('expense_capture_result')).not.toHaveProperty('after_journey_end');
    });

    it('Type it in: switched_task to manual_entry', async () => {
        await renderScreen();
        await act(async () => {
            fireEvent.press(screen.getByTestId('scan-add-by-hand'));
        });
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'abandoned', exit_via: 'switched_task', switched_to: 'manual_entry' });
    });

    it('back on the screen after the statement cross-link: the focus starts a new journey before any scan', async () => {
        const navigation = fakeNavigation();
        const view = await renderScreen(
            <NavigationContext.Provider value={navigation.value}><ScanExpensesScreen /></NavigationContext.Provider>,
        );
        // The first focus finds the journey open: nothing new.
        await navigation.fire('focus');
        expect(all('expense_journey_started')).toHaveLength(1);

        await act(async () => {
            fireEvent.press(screen.getByTestId('scan-analyse-statement-instead'));
        });
        await navigation.fire('blur');
        expect(last('expense_journey_ended')).toMatchObject({ exit_via: 'switched_task', switched_to: 'statement_import' });
        await navigation.fire('focus');
        const [first, second] = all('expense_journey_started');
        expect(all('expense_journey_started')).toHaveLength(2);
        expect(second).toMatchObject({ surface: 'scanner', start_kind: 'user_open', scan_access: 'pro' });
        expect(second.journey_id).not.toBe(first.journey_id);

        // Leaving again without scanning still ends that visit's journey.
        await act(async () => { fireEvent.press(screen.getByLabelText('Go back')); });
        expect(last('expense_journey_ended')).toMatchObject({ journey_id: second.journey_id, outcome: 'abandoned', exit_via: 'header_back' });
        view.unmount();
        expect(navigation.listening()).toBe(0);
    });

    it('a focus never starts a journey while one is open, or off the pick step', async () => {
        const navigation = fakeNavigation();
        await renderScreen(<NavigationContext.Provider value={navigation.value}><ScanExpensesScreen /></NavigationContext.Provider>);
        await pick();
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        await navigation.fire('focus');
        expect(all('expense_journey_started')).toHaveLength(1);
        await save(1);
        await waitFor(() => expect(all('expense_journey_ended')).toHaveLength(1));
        // The done step after a save (back from Split, say): the journey is over and stays over.
        await navigation.fire('focus');
        expect(all('expense_journey_started')).toHaveLength(1);
    });

    it('unmount ends an open journey (a tick later); Close after done adds nothing', async () => {
        const view = await renderScreen();
        view.unmount();
        await tick();
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'abandoned', exit_via: 'unmount' });

        track.mockClear();
        __resetExpenseJourneysForTests();
        await renderScreen();
        await pick();
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        await save(1);
        await waitFor(() => expect(all('expense_journey_ended')).toHaveLength(1));
        await act(async () => { fireEvent.press(screen.getByText('Close')); });
        await tick();
        expect(all('expense_journey_ended')).toHaveLength(1);
    });

    it('"Scan more" starts a new journey from scan_again', async () => {
        await renderScreen();
        await pick();
        await waitFor(() => expect(screen.getByText(/^1 found\. Tap anything to fix it\./)).toBeTruthy());
        await save(1);
        await act(async () => { fireEvent.press(await screen.findByText('Scan more screenshots')); });
        const started = all('expense_journey_started');
        expect(started).toHaveLength(2);
        expect(started[1]).toMatchObject({ entry_point: 'scan_again', surface: 'scanner', prev_journey_outcome: 'saved' });
        expect(started[1].journey_id).not.toBe(started[0].journey_id);
    });
});
