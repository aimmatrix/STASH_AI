/**
 * The statement backfill offer as an expense journey (components/BankImportScreen.tsx,
 * analytics schema 2, final_design.md §A.2/§A.4, expense_contract.md §5.7, package E2):
 *   - the "Add to Recent Activity" offer showing starts a journey (surface
 *     statement_backfill, system_offer, statement_import_offer, its host);
 *   - accepting ends it saved, with `statement_backfill_accepted` gaining
 *     `journey_id` and no `transaction_logged` (bulk history is not a log);
 *   - every line already there is duplicates_only; a failed insert keeps the
 *     journey open for the offer that comes back; "Not now" is not_now; leaving
 *     or starting a new scan is unmount;
 *   - the /import route copy stays mounted when left (a tab screen) and the
 *     offer is still there when it is back: one analysis result is one journey,
 *     so blur never ends it and focus never starts a second one (also after a
 *     save that failed while away); the dashboard modal copy ignores focus.
 * Behaviour (inserts, alert, the done card) is asserted unchanged alongside;
 * every captured canonical event passes the catalogue on its own (RULE 7).
 */
process.env.TZ = 'Europe/London';

import React from 'react';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../lib/posthog', () => ({ posthog: { capture: jest.fn(), ready: jest.fn(async () => {}), getDistinctId: jest.fn(() => 'u-real') } }));
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('crypto').randomUUID() }));
jest.mock('@gorhom/bottom-sheet', () => {
    const R = require('react');
    const { View } = require('react-native');
    const BottomSheet = R.forwardRef(({ children }: { children?: React.ReactNode }, ref: React.Ref<unknown>) => {
        R.useImperativeHandle(ref, () => ({ expand: () => undefined, close: () => undefined }));
        return R.createElement(View, null, children);
    });
    const Passthrough = ({ children }: { children?: React.ReactNode }) => R.createElement(View, null, children);
    return { __esModule: true, default: BottomSheet, BottomSheetModalProvider: Passthrough, BottomSheetScrollView: Passthrough };
});
jest.mock('lottie-react-native', () => () => null);
jest.mock('../components/ProBadge', () => ({ ProBadge: () => null }));
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ viewerIsPro: true, proStatusLoading: false, openPaywall: jest.fn() }),
}));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('../components/ui/ActionButtons', () => ({ DeleteButton: () => null }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system/legacy', () => ({ readAsStringAsync: jest.fn(), EncodingType: { Base64: 'base64' } }));
// One user object for every render (a fresh one each render re-runs the screen's user-keyed effects).
const mockUser = { id: 'u-real', is_anonymous: false };
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../context/CurrencyContext', () => ({
    useCurrency: () => ({ currencySymbol: '£', currencyCode: 'GBP', loading: false }),
}));
jest.mock('../lib/subscription', () => ({ getSubscriptionStatus: jest.fn(async () => ({ isPro: true })) }));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));
jest.mock('../lib/subscriptionNotifications', () => ({ scheduleAllSubscriptionReminders: jest.fn(async () => undefined) }));
jest.mock('../lib/reviewPrompt', () => ({ maybeRequestReview: jest.fn() }));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));
jest.mock('../lib/walletName', () => ({
    getWalletDisplayName: (name: string | null | undefined) => name || 'Main account',
    useWalletDisplayName: () => null,
}));
jest.mock('../lib/freeTries', () => ({
    useFreeTries: () => ({ tries: null, loading: false, refresh: async () => null, markSpent: () => undefined }),
}));
jest.mock('../components/ProUpsellSheet', () => ({
    useProUpsellSheet: () => ({ open: jest.fn(), close: jest.fn(), visible: false, element: null }),
}));
jest.mock('../components/ProPaywallModal', () => ({ ProPaywallModal: () => null }));
jest.mock('../components/StatementAccountPicker', () => ({ StatementAccountPicker: () => null }));
jest.mock('../components/BankNameSheet', () => ({ BankNameSheet: () => null }));
// The journey tracker requires lib/analytics lazily and sends through track(), like the screen's own events.
jest.mock('../lib/analytics', () => ({ track: jest.fn(), Analytics: { webAudit: jest.fn(), proGateViewed: jest.fn() } }));
jest.mock('../lib/scanTransactions', () => ({
    MAX_SCAN_SCREENSHOTS: 6,
    pickTransactionScreenshots: jest.fn(async () => []),
    deletePickerCacheCopies: jest.fn(async () => undefined),
}));
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: jest.fn() }));
const mockNoteSaved = jest.fn();
const mockNoteReturn = jest.fn();
jest.mock('../lib/access/accessNotes', () => ({
    noteSavedWork: (...a: unknown[]) => mockNoteSaved(...a),
    noteReturnAction: (...a: unknown[]) => mockNoteReturn(...a),
}));

// transactions: the dedupe read (rows already there) and the chunked insert are the test's to answer.
const mockExisting = jest.fn();
const mockInsert = jest.fn();
jest.mock('../lib/supabase', () => {
    const builder = (table: string) => {
        const chain: Record<string, unknown> = {};
        const self = () => chain;
        for (const method of ['select', 'eq', 'order', 'in', 'gte', 'lte', 'update', 'upsert', 'delete', 'limit']) chain[method] = self;
        chain.single = () => Promise.resolve({
            data: table === 'profiles' ? { monthly_income: 2400, income_sources: ['salary'], living_situation: 'Renting' } : null,
            error: null,
        });
        chain.maybeSingle = () => Promise.resolve({ data: null, error: null });
        chain.insert = (rows: unknown[]) => ({ select: () => mockInsert(table, rows) });
        chain.then = (resolve: (value: unknown) => void, reject: (e: unknown) => void) =>
            (table === 'transactions' ? mockExisting() : Promise.resolve({ data: [], error: null })).then(resolve, reject);
        return chain;
    };
    return {
        supabase: {
            from: (table: string) => builder(table),
            rpc: jest.fn(async () => ({ data: null, error: null })),
            auth: { getSession: jest.fn(async () => ({ data: { session: { user: { id: 'u-real', is_anonymous: false } } } })) },
        },
    };
});

import { Alert } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { BankImportScreen } from '../components/BankImportScreen';
import { saveLastScan } from '../lib/statementScanStore';
import { __resetExpenseJourneysForTests } from '../lib/expenseJourney';
import { getPolicyViolations, logDelayBucket, resetPolicyViolations } from '../lib/analyticsPolicy';
import { validateCanonical } from '../lib/analyticsCatalogue';

const { track } = jest.requireMock('../lib/analytics') as { track: jest.Mock };
const USER = 'u-real';

/** A local day key `daysAgo` days back. */
function dayKey(daysAgo: number): string {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const LINES = [3, 5, 9, 20, 40].map((ago, i) => ({
    date: dayKey(ago), merchant: `Corner Shop ${i}`, amount: 11 + i, type: 'expense', category: 'Food',
}));

function payload() {
    return {
        analysis: {
            subscriptions: [],
            suggested_budget: {
                needs: { total: 1200, categories: { Housing: 900, Food: 300 } },
                wants: { total: 500, categories: { Entertainment: 200, Shopping: 300 } },
                savings: { total: 300, categories: { Savings: 300 } },
            },
            observed_spending: [{ category: 'Housing', monthly_average: 900 }, { category: 'Food', monthly_average: 340 }],
            itemized_transactions: LINES,
            insights: [],
            warnings: [],
            monthly_income_estimate: 2300,
            months_covered: 2.5,
            transaction_count: 214,
        },
    };
}

function events(): [string, Record<string, unknown>][] {
    const list = track.mock.calls
        .filter(([name]) => String(name).startsWith('expense_'))
        .map(([name, props]) => [name as string, props as Record<string, unknown>] as [string, Record<string, unknown>]);
    for (const [name, props] of list) {
        const before = getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length;
        expect(validateCanonical(name, props).edits).toBe(0);
        expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length).toBe(before);
    }
    return list;
}
const all = (name: string) => events().filter(([n]) => n === name).map(([, p]) => p);
const last = (name: string) => all(name).pop();
const accepted = () => track.mock.calls.filter(([name]) => name === 'statement_backfill_accepted').map(([, p]) => p);
function noLeak() {
    const sent = JSON.stringify(track.mock.calls.filter(([n]) => String(n).startsWith('expense_') || n === 'statement_backfill_accepted'));
    for (const value of ['Corner Shop', ...LINES.map((l) => l.date), '"11"', 'u-real']) expect(sent).not.toContain(value);
}

const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });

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

/** Mount with a restored scan whose result offers the backfill (inside a navigator when one is given). */
async function mountWithOffer(props: { acceptWebAudit?: boolean } = {}, navigation?: ReturnType<typeof fakeNavigation>) {
    await saveLastScan(USER, { data: payload() as never, profile: { monthly_income: 2400 } as never, currencyCode: 'GBP', seen: true });
    const screen = <BankImportScreen {...props} />;
    const ui = render(navigation ? <NavigationContext.Provider value={navigation.value}>{screen}</NavigationContext.Provider> : screen);
    await waitFor(() => expect(ui.queryByText('Add to Recent Activity')).toBeTruthy());
    await tick();
    return ui;
}

let alertSpy: jest.SpyInstance;
const realConsoleError = console.error;

beforeAll(() => {
    jest.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
        const first = typeof args[0] === 'string' ? args[0] : '';
        if (first.includes('not wrapped in act')) return;
        realConsoleError(...args);
    });
});

beforeEach(async () => {
    jest.clearAllMocks();
    __resetExpenseJourneysForTests();
    resetPolicyViolations();
    await AsyncStorage.clear();
    mockExisting.mockImplementation(async () => ({ data: [], error: null }));
    mockInsert.mockImplementation(async (_table: string, rows: unknown[]) => ({ data: rows.map((_r, i) => ({ id: `t${i}` })), error: null }));
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

afterEach(async () => {
    cleanup();
    await new Promise((r) => setTimeout(r, 5));
    alertSpy.mockRestore();
});

describe('the backfill offer is an expense journey', () => {
    it('the offer starts it: system_offer from statement_import_offer, hosted in the dashboard modal', async () => {
        await mountWithOffer();
        expect(all('expense_journey_started')).toEqual([{
            journey_id: expect.any(String), surface: 'statement_backfill', entry_point: 'statement_import_offer',
            start_kind: 'system_offer', net: 'unknown', host: 'dashboard_modal',
        }]);
    });

    it('on the Money Scan route the host is route', async () => {
        await mountWithOffer({ acceptWebAudit: true });
        expect(last('expense_journey_started')).toMatchObject({ host: 'route' });
    });

    it('accept: inserted as before, ended saved; statement_backfill_accepted gains journey_id; no transaction_logged', async () => {
        const ui = await mountWithOffer();
        await act(async () => { fireEvent.press(ui.getByText('Add to Recent Activity')); });
        await waitFor(() => expect(ui.queryByText('Added to Recent Activity')).toBeTruthy());

        expect(mockInsert).toHaveBeenCalledTimes(1);
        expect((mockInsert.mock.calls[0][1] as Record<string, unknown>[]).map((r) => r.source)).toEqual(Array(5).fill('statement_import'));
        const id = last('expense_journey_started')!.journey_id;
        expect(accepted()).toEqual([{ inserted: 5, skipped: 0, journey_id: id }]);
        expect(track.mock.calls.some(([name]) => name === 'transaction_logged')).toBe(false);
        expect(all('expense_save_result')).toEqual([]);
        expect(last('expense_journey_ended')).toMatchObject({
            journey_id: id, surface: 'statement_backfill', surfaces_path: 'statement_backfill', outcome: 'saved',
            persistence: 'server_confirmed', last_stage: 'done', attempt_count: 1, save_try_count: 1,
            methods_path: 'statement_import', items_saved_band: '2-5', items_duplicate_band: '0',
            log_delay: logDelayBucket(dayKey(3)), log_delay_oldest: logDelayBucket(dayKey(40)),
        });
        expect(last('expense_journey_ended')).not.toHaveProperty('exit_via');
        noLeak();
        // Statement history really saved: the pilot's scan_saved (path statement), noted once.
        expect(mockNoteSaved).toHaveBeenCalledTimes(1);
        expect(mockNoteSaved).toHaveBeenCalledWith(USER, { path: 'statement', action: 'scan_saved' });
    });

    it('every line already there: duplicates_only (nothing inserted, the same done card)', async () => {
        mockExisting.mockImplementation(async () => ({
            data: LINES.map((l) => ({ created_at: new Date(`${l.date}T12:00:00`).toISOString(), amount: -l.amount, merchant: l.merchant })),
            error: null,
        }));
        const ui = await mountWithOffer();
        await act(async () => { fireEvent.press(ui.getByText('Add to Recent Activity')); });
        await waitFor(() => expect(ui.queryByText('Added to Recent Activity')).toBeTruthy());
        expect(mockInsert).not.toHaveBeenCalled();
        expect(accepted()).toEqual([expect.objectContaining({ inserted: 0, skipped: 5 })]);
        expect(last('expense_save_result')).toMatchObject({ outcome: 'duplicates_only', items_saved_band: '0', items_duplicate_band: '2-5' });
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'duplicates_only', persistence: 'none' });
        // Nothing was saved, so nothing is a meaningful return.
        expect(mockNoteSaved).not.toHaveBeenCalled();
    });

    it('a failed insert: the same alert, the offer back, the journey open; the retry ends it saved', async () => {
        mockInsert.mockImplementationOnce(async () => ({ data: null, error: { code: '42501', message: 'permission denied for table transactions' } }));
        const ui = await mountWithOffer();
        await act(async () => { fireEvent.press(ui.getByText('Add to Recent Activity')); });
        await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Could not add history', 'We could not add those transactions. Please try again.'));
        await waitFor(() => expect(ui.queryByText('Add to Recent Activity')).toBeTruthy());
        await tick();
        expect(last('expense_save_result')).toMatchObject({ save_try: 1, outcome: 'failed', error_code: 'permission' });
        expect(all('expense_journey_ended')).toEqual([]);
        expect(JSON.stringify(events())).not.toContain('permission denied');
        expect(mockNoteSaved).not.toHaveBeenCalled();

        await act(async () => { fireEvent.press(ui.getByText('Add to Recent Activity')); });
        await waitFor(() => expect(ui.queryByText('Added to Recent Activity')).toBeTruthy());
        expect(all('expense_journey_started')).toHaveLength(1);
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'saved', save_try_count: 2, error_count: 1 });
        expect(mockNoteSaved).toHaveBeenCalledTimes(1);
    });

    it('"Not now": abandoned, not_now', async () => {
        const ui = await mountWithOffer();
        await act(async () => { fireEvent.press(ui.getByText('Not now')); });
        expect(ui.queryByText('Add to Recent Activity')).toBeNull();
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'abandoned', exit_via: 'not_now', save_try_count: 0 });
        await tick();
        expect(all('expense_journey_ended')).toHaveLength(1);
    });

    it('leaving with the offer up: abandoned, unmount (a tick later)', async () => {
        const ui = await mountWithOffer();
        ui.unmount();
        await tick();
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'abandoned', exit_via: 'unmount' });
    });

    it('on the route the screen stays mounted when left: blur and focus keep the one journey of that offer', async () => {
        const navigation = fakeNavigation();
        const ui = await mountWithOffer({ acceptWebAudit: true }, navigation);
        const [first] = all('expense_journey_started');
        expect(first).toMatchObject({ host: 'route' });

        // Away to another tab and back, twice: no abandoned journey, no second start.
        await navigation.fire('blur');
        await tick();
        expect(all('expense_journey_ended')).toEqual([]);
        await navigation.fire('focus');
        await navigation.fire('blur');
        await navigation.fire('focus');
        await tick();
        expect(all('expense_journey_started')).toEqual([first]);
        expect(all('expense_journey_ended')).toEqual([]);

        await act(async () => { fireEvent.press(ui.getByText('Add to Recent Activity')); });
        await waitFor(() => expect(ui.queryByText('Added to Recent Activity')).toBeTruthy());
        expect(accepted()).toEqual([{ inserted: 5, skipped: 0, journey_id: first.journey_id }]);
        // Offered once, accepted once: the accepted ÷ offered rate reads 1.
        expect(all('expense_journey_ended')).toEqual([expect.objectContaining({
            journey_id: first.journey_id, outcome: 'saved', save_try_count: 1,
        })]);
        // Focus again on the done card: nothing new.
        await navigation.fire('blur');
        await navigation.fire('focus');
        expect(all('expense_journey_started')).toHaveLength(1);
        expect(all('expense_journey_ended')).toHaveLength(1);
        ui.unmount();
        expect(navigation.listening()).toBe(0);
    });

    it('on the route, leaving with the offer up and then closing the screen ends it once: abandoned, unmount', async () => {
        const navigation = fakeNavigation();
        const ui = await mountWithOffer({ acceptWebAudit: true }, navigation);
        await navigation.fire('blur');
        ui.unmount();
        await tick();
        expect(all('expense_journey_ended')).toEqual([expect.objectContaining({ outcome: 'abandoned', exit_via: 'unmount' })]);
        expect(all('expense_journey_started')).toHaveLength(1);
    });

    it('leaving the route while a save runs: the save itself ends the journey (saved, not cut short)', async () => {
        let finishInsert: () => void = () => undefined;
        mockInsert.mockImplementationOnce((_table: string, rows: unknown[]) => new Promise((resolve) => {
            finishInsert = () => resolve({ data: rows.map((_r, i) => ({ id: `t${i}` })), error: null });
        }));
        const navigation = fakeNavigation();
        const ui = await mountWithOffer({ acceptWebAudit: true }, navigation);
        await act(async () => { fireEvent.press(ui.getByText('Add to Recent Activity')); });
        await waitFor(() => expect(mockInsert).toHaveBeenCalledTimes(1));
        await navigation.fire('blur');
        expect(all('expense_journey_ended')).toEqual([]);
        await act(async () => { finishInsert(); });
        await waitFor(() => expect(all('expense_journey_ended')).toHaveLength(1));
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'saved', persistence: 'server_confirmed' });
    });

    it('a save that fails after the route was left keeps the journey for the offer that is back on return', async () => {
        let failInsert: () => void = () => undefined;
        mockInsert.mockImplementationOnce(() => new Promise((resolve) => {
            failInsert = () => resolve({ data: null, error: { code: '42501', message: 'permission denied for table transactions' } });
        }));
        const navigation = fakeNavigation();
        const ui = await mountWithOffer({ acceptWebAudit: true }, navigation);
        const [first] = all('expense_journey_started');
        await act(async () => { fireEvent.press(ui.getByText('Add to Recent Activity')); });
        await waitFor(() => expect(mockInsert).toHaveBeenCalledTimes(1));
        await navigation.fire('blur');
        await act(async () => { failInsert(); });
        // The same alert, and the offer back, as before.
        await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Could not add history', 'We could not add those transactions. Please try again.'));
        await waitFor(() => expect(ui.queryByText('Add to Recent Activity')).toBeTruthy());
        await tick();
        expect(last('expense_save_result')).toMatchObject({ save_try: 1, outcome: 'failed', error_code: 'permission' });
        expect(all('expense_journey_ended')).toEqual([]);
        // Back on the route with the same offer up: the same journey goes on.
        await navigation.fire('focus');
        await tick();
        expect(all('expense_journey_started')).toEqual([first]);
        await act(async () => { fireEvent.press(ui.getByText('Add to Recent Activity')); });
        await waitFor(() => expect(ui.queryByText('Added to Recent Activity')).toBeTruthy());
        expect(all('expense_journey_ended')).toEqual([expect.objectContaining({
            journey_id: first.journey_id, outcome: 'saved', save_try_count: 2, error_count: 1,
        })]);
    });

    it('a save that fails after the screen closed ends the journey there: failed, unmount', async () => {
        let failInsert: () => void = () => undefined;
        mockInsert.mockImplementationOnce(() => new Promise((resolve) => {
            failInsert = () => resolve({ data: null, error: { code: '42501', message: 'permission denied for table transactions' } });
        }));
        const ui = await mountWithOffer();
        await act(async () => { fireEvent.press(ui.getByText('Add to Recent Activity')); });
        await waitFor(() => expect(mockInsert).toHaveBeenCalledTimes(1));
        ui.unmount();
        await tick();
        // The unmount end waits for the save that is still running.
        expect(all('expense_journey_ended')).toEqual([]);
        await act(async () => { failInsert(); });
        await waitFor(() => expect(all('expense_journey_ended')).toHaveLength(1));
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'failed', exit_via: 'unmount', error_code: 'permission' });
    });

    it('the dashboard modal copy does not listen to focus: it ends on unmount only', async () => {
        const navigation = fakeNavigation();
        const ui = await mountWithOffer({}, navigation);
        expect(navigation.listening()).toBe(0);
        ui.unmount();
        await tick();
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'abandoned', exit_via: 'unmount' });
    });

    it('"Scan a new statement" resets the offer: abandoned, unmount', async () => {
        const ui = await mountWithOffer();
        await act(async () => { fireEvent.press(ui.getByText('Scan a new statement')); });
        await tick();
        expect(ui.queryByText('Add to Recent Activity')).toBeNull();
        expect(last('expense_journey_ended')).toMatchObject({ outcome: 'abandoned', exit_via: 'unmount' });
        expect(all('expense_journey_ended')).toHaveLength(1);
    });
});

describe('applying an import to the plan is a meaningful return for the free-Pro pilot', () => {
    it('a saved budget with no bills is plan_updated, noted after the writes', async () => {
        const ui = await mountWithOffer();
        await act(async () => { fireEvent.press(ui.getByText('Add this to my plan')); });
        await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Success', 'Profile updated with your imported data!'));
        expect(mockNoteReturn).toHaveBeenCalledTimes(1);
        expect(mockNoteReturn).toHaveBeenCalledWith(USER, 'plan_updated');
    });
});
