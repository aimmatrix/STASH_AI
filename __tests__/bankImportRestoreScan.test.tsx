/**
 * __tests__/bankImportRestoreScan.test.tsx
 *
 * Money Scan, real render: "I uploaded a bank statement, it gave me a budget and
 * a score. I accidentally left the screen. When I ran it again it gave me a
 * completely different budget."
 *
 *  - a finished scan is saved, and brought back (same budget, same score) with one
 *    quiet "Your last scan" line and a "Scan a new statement" link;
 *  - a scan that finishes after the user left is saved but touches nothing (no
 *    state, no alert) and does NOT count as a scan seen: the baseline and the scan
 *    counter are written when the user first sees it;
 *  - applying the budget or starting a new scan clears it;
 *  - the honesty lines (coverage, estimate) and the timeout advice.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/* ------------------------------------------------------------------ fakes */

const mockSheetExpand = jest.fn();

jest.mock('@gorhom/bottom-sheet', () => {
    const R = require('react');
    const { View } = require('react-native');
    const BottomSheet = R.forwardRef(({ children }: { children?: React.ReactNode }, ref: React.Ref<unknown>) => {
        R.useImperativeHandle(ref, () => ({ expand: () => { mockSheetExpand(); }, close: () => undefined }));
        return R.createElement(View, null, children);
    });
    const Passthrough = ({ children }: { children?: React.ReactNode }) => R.createElement(View, null, children);
    return {
        __esModule: true,
        default: BottomSheet,
        BottomSheetModalProvider: Passthrough,
        BottomSheetScrollView: Passthrough,
    };
});
jest.mock('lottie-react-native', () => () => null);
// The score components reach RevenueCat through ProBadge/ProStatusContext, which cannot load under jest.
jest.mock('../components/ProBadge', () => ({ ProBadge: () => null }));
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ viewerIsPro: true, proStatusLoading: false, openPaywall: jest.fn() }),
}));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('../components/ui/ActionButtons', () => ({ DeleteButton: () => null }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system/legacy', () => ({ readAsStringAsync: jest.fn(), EncodingType: { Base64: 'base64' } }));

const mockUser = { id: 'u-real', is_anonymous: false };
// A token refresh re-issues the user OBJECT (same id); a test swaps it to do the same.
const mockAuth: { user: { id: string; is_anonymous: boolean } } = { user: mockUser };
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockAuth.user }) }));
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
jest.mock('../lib/analytics', () => ({ track: jest.fn(), Analytics: { webAudit: jest.fn(), proGateViewed: jest.fn() } }));

const mockPick = jest.fn();
jest.mock('../lib/scanTransactions', () => ({
    MAX_SCAN_SCREENSHOTS: 6,
    pickTransactionScreenshots: (...args: unknown[]) => mockPick(...args),
    deletePickerCacheCopies: jest.fn(async () => undefined),
}));

const mockInvoke = jest.fn();
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: (...args: unknown[]) => mockInvoke(...args) }));

// The screen's own reads (bank_accounts, subscriptions) answer empty; the profile
// read is the one await inside the shared processing, so it is the one a test can hold.
const mockProfile = jest.fn();
jest.mock('../lib/supabase', () => {
    const builder = (table: string) => {
        const chain: Record<string, unknown> = {};
        const self = () => chain;
        for (const method of ['select', 'eq', 'order', 'in', 'gte', 'lte', 'update', 'upsert', 'insert', 'delete', 'limit']) chain[method] = self;
        chain.single = () => (table === 'profiles' ? mockProfile() : Promise.resolve({ data: null, error: null }));
        chain.then = (resolve: (value: unknown) => void) => resolve({ data: [], error: null });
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
import { BankImportScreen } from '../components/BankImportScreen';
import { countedScansKey, lastScanKey, saveLastScan } from '../lib/statementScanStore';

/* ---------------------------------------------------------------- helpers */

const USER = 'u-real';
const COUNT_KEY = `@stashai:statement_scans:${USER}`;
const FIRST_KEY = `@stashai:first_statement_score:${USER}`;
const PROFILE = { monthly_income: 2400, income_sources: ['salary'], living_situation: 'Renting' };

function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => { resolve = r; });
    return { promise, resolve };
}

function payload(extra: Record<string, unknown> = {}, top: Record<string, unknown> = {}) {
    return {
        analysis: {
            subscriptions: [{ name: 'Netflix', amount: 10.99, frequency: 'monthly' }],
            suggested_budget: {
                needs: { total: 1200, categories: { Housing: 900, Food: 300 } },
                wants: { total: 500, categories: { Entertainment: 200, Shopping: 300 } },
                savings: { total: 300, categories: { Savings: 300 } },
            },
            observed_spending: [
                { category: 'Housing', monthly_average: 900 },
                { category: 'Food', monthly_average: 340 },
                { category: 'Entertainment', monthly_average: 180 },
                { category: 'Shopping', monthly_average: 260 },
            ],
            itemized_transactions: [],
            insights: [],
            warnings: [],
            monthly_income_estimate: 2300,
            months_covered: 2.5,
            transaction_count: 214,
            ...extra,
        },
        ...top,
    };
}

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

async function mountScreen() {
    const ui = render(<BankImportScreen />);
    await waitFor(() => expect(ui.queryByText('Add statement')).toBeTruthy());
    await flush();
    return ui;
}

async function startUpload(ui: ReturnType<typeof render>) {
    mockPick.mockResolvedValueOnce([{ uri: 'file:///shot.png', base64: 'AAAA', mimeType: 'image/png' }]);
    fireEvent.press(ui.getByText('Add statement'));
    fireEvent.press(ui.getByTestId('statement-source-photos'));
    await waitFor(() => expect(ui.queryByText('Read my statement')).toBeTruthy());
    fireEvent.press(ui.getByText('Read my statement'));
}

/** The plan's bucket amounts as rendered ("£1160" ...), in order: the budget the user sees. */
const planAmounts = (ui: ReturnType<typeof render>) =>
    ui.queryAllByText(/^£\d+$/).map((n) => String(n.props.children).replace(/,/g, ''));

const realConsoleError = console.error;
const consoleErrors: string[] = [];
beforeAll(() => {
    jest.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
        const first = typeof args[0] === 'string' ? args[0] : '';
        if (first.includes('not wrapped in act') || first.startsWith('Edge Function Error') || first.startsWith('Analysis Error')) return;
        consoleErrors.push(first);
        realConsoleError(...args);
    });
});

beforeEach(async () => {
    jest.clearAllMocks();
    consoleErrors.length = 0;
    mockAuth.user = mockUser;
    await AsyncStorage.clear();
    mockProfile.mockImplementation(async () => ({ data: PROFILE, error: null }));
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

/* ------------------------------------------------------------------ tests */

describe('a scan the user left the screen on comes back as it was', () => {
    it('shows the same budget and score after a remount, with one quiet line and no second analysis', async () => {
        const first = await mountScreen();
        mockInvoke.mockResolvedValueOnce({ data: payload(), error: null });
        await startUpload(first);
        await waitFor(() => expect(first.queryByText('Your Spending Score')).toBeTruthy());
        await flush();
        const budget = planAmounts(first);
        expect(budget.length).toBeGreaterThan(0);
        expect(first.queryAllByText(/^Your last scan, /)).toHaveLength(0); // a fresh result says nothing extra
        const scoreText = JSON.stringify(first.toJSON()).match(/"(\d{1,3})"/)?.[1];
        first.unmount();
        mockInvoke.mockClear();

        // The user's income changes in the meantime: the restored plan must not.
        mockProfile.mockImplementation(async () => ({ data: { ...PROFILE, monthly_income: 9000 }, error: null }));
        const again = await mountScreen();
        await waitFor(() => expect(again.queryByText('Your Spending Score')).toBeTruthy());

        expect(mockInvoke).not.toHaveBeenCalled();
        expect(planAmounts(again)).toEqual(budget);
        expect(JSON.stringify(again.toJSON()).match(/"(\d{1,3})"/)?.[1]).toBe(scoreText);
        // The quiet line: once on the screen and once at the top of the results.
        expect(again.queryAllByText(/^Your last scan, /).length).toBeGreaterThan(0);
        expect(again.queryByText('Scan a new statement')).toBeTruthy();
        // A restored result never re-raises the duplicate popup.
        expect(Alert.alert).not.toHaveBeenCalled();
    });

    it('a scan already seen stays closed behind the quiet line; an unseen one opens itself', async () => {
        // The sheet opens 350ms after the result lands; wait past that.
        const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 600)); });
        await saveLastScan(USER, { data: payload() as any, profile: PROFILE, currencyCode: 'GBP', seen: true });
        mockSheetExpand.mockClear();
        const seen = await mountScreen();
        await waitFor(() => expect(seen.queryAllByText(/^Your last scan, /).length).toBeGreaterThan(0));
        await settle();
        expect(mockSheetExpand).not.toHaveBeenCalled();
        seen.unmount();

        await saveLastScan(USER, { data: payload() as any, profile: PROFILE, currencyCode: 'GBP', seen: false, scanId: 'scan-open' });
        const unseen = await mountScreen();
        await waitFor(() => expect(unseen.queryAllByText(/^Your last scan, /).length).toBeGreaterThan(0));
        await settle();
        expect(mockSheetExpand).toHaveBeenCalled();
    });

    it('a seen scan with no score still gets the row back to its results', async () => {
        // No spending to score: the scan has bills and an income but no score.
        await saveLastScan(USER, { data: payload({ observed_spending: [], suggested_budget: null }) as any, profile: PROFILE, currencyCode: 'GBP', seen: true });
        const ui = await mountScreen();
        await waitFor(() => expect(ui.queryByText('Scan a new statement')).toBeTruthy());
        expect(ui.queryByText('Your Spending Score')).toBeNull();
        // The screen row (a button labelled with the line), not just the sheet's caption.
        expect(ui.getAllByLabelText(/^Your last scan, /)).toHaveLength(1);
    });

    it('"Scan a new statement" clears it and returns to the upload state; a later visit finds nothing', async () => {
        await saveLastScan(USER, { data: payload() as any, profile: PROFILE, currencyCode: 'GBP', seen: true });
        const ui = await mountScreen();
        await waitFor(() => expect(ui.queryByText('Your Spending Score')).toBeTruthy());

        fireEvent.press(ui.getByText('Scan a new statement'));
        await flush();

        expect(ui.queryByText('Your Spending Score')).toBeNull();
        expect(ui.queryAllByText(/^Your last scan, /)).toHaveLength(0);
        expect(ui.queryByText('Add statement')).toBeTruthy();
        expect(await AsyncStorage.getItem(lastScanKey(USER))).toBeNull();

        ui.unmount();
        const again = await mountScreen();
        await flush();
        expect(again.queryByText('Your Spending Score')).toBeNull();
    });

    it('applying the budget clears the saved scan', async () => {
        await saveLastScan(USER, { data: payload() as any, profile: PROFILE, currencyCode: 'GBP', seen: true });
        const ui = await mountScreen();
        await waitFor(() => expect(ui.queryByText('Add this to my plan')).toBeTruthy());

        fireEvent.press(ui.getByText('Add this to my plan'));
        await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('Success', expect.any(String)));
        await waitFor(async () => expect(await AsyncStorage.getItem(lastScanKey(USER))).toBeNull());
        await waitFor(() => expect(ui.queryAllByText(/^Your last scan, /)).toHaveLength(0));
    });

    it('does not restore a scan older than 30 days, and deletes it', async () => {
        const old = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
        await saveLastScan(USER, { data: payload() as any, profile: PROFILE, currencyCode: 'GBP', seen: true }, old);
        const ui = await mountScreen();
        await flush();
        expect(ui.queryByText('Your Spending Score')).toBeNull();
        expect(await AsyncStorage.getItem(lastScanKey(USER))).toBeNull();
    });

    it('ignores corrupt storage', async () => {
        await AsyncStorage.setItem(lastScanKey(USER), '{oops');
        const ui = await mountScreen();
        await flush();
        expect(ui.queryByText('Your Spending Score')).toBeNull();
        expect(await AsyncStorage.getItem(lastScanKey(USER))).toBeNull();
    });

    it('does not restore a scan computed in another currency', async () => {
        await saveLastScan(USER, { data: payload() as any, profile: PROFILE, currencyCode: 'USD', seen: true });
        const ui = await mountScreen();
        await flush();
        expect(ui.queryByText('Your Spending Score')).toBeNull();
    });
});

describe('a scan that finishes after the user left', () => {
    it('is saved, raises nothing, and writes no baseline or scan count until it is first seen', async () => {
        const ui = await mountScreen();
        const answer = deferred<{ data: unknown; error: null }>();
        mockInvoke.mockReturnValueOnce(answer.promise);
        await startUpload(ui);
        await waitFor(() => expect(mockInvoke).toHaveBeenCalledTimes(1));

        ui.unmount();
        await act(async () => { answer.resolve({ data: payload(), error: null }); });
        await waitFor(async () => expect(await AsyncStorage.getItem(lastScanKey(USER))).not.toBeNull());
        await flush();

        const saved = JSON.parse((await AsyncStorage.getItem(lastScanKey(USER)))!);
        expect(saved.seen).toBe(false);
        expect(await AsyncStorage.getItem(FIRST_KEY)).toBeNull();
        expect(await AsyncStorage.getItem(COUNT_KEY)).toBeNull();
        expect(Alert.alert).not.toHaveBeenCalled();
        expect(consoleErrors.filter((m) => /unmounted|memory leak/i.test(m))).toEqual([]);

        // First time they see it: now it counts, and becomes the baseline.
        const again = await mountScreen();
        await waitFor(() => expect(again.queryByText('Your Spending Score')).toBeTruthy());
        await waitFor(async () => expect(await AsyncStorage.getItem(COUNT_KEY)).toBe('1'));
        expect(await AsyncStorage.getItem(FIRST_KEY)).not.toBeNull();
        await waitFor(async () => expect(JSON.parse((await AsyncStorage.getItem(lastScanKey(USER)))!).seen).toBe(true));
    });

    it('an upload that fails after the user left raises no alert', async () => {
        const ui = await mountScreen();
        const answer = deferred<{ data: unknown; error: unknown }>();
        mockInvoke.mockReturnValueOnce(answer.promise);
        await startUpload(ui);
        await waitFor(() => expect(mockInvoke).toHaveBeenCalledTimes(1));
        ui.unmount();
        await act(async () => { answer.resolve({ data: null, error: { message: 'boom' } }); });
        await flush();
        expect(Alert.alert).not.toHaveBeenCalled();
        expect(await AsyncStorage.getItem(lastScanKey(USER))).toBeNull();
    });
});

/** setItem that rejects for the given keys (and writes everything else through). */
// The mock's own implementation, captured before any spy replaces it (a bind of the mock
// itself would call the spy and recurse).
const realSetItem = (AsyncStorage.setItem as unknown as jest.Mock).getMockImplementation() as
    (key: string, value: string) => Promise<void>;
function failWritesTo(...keys: string[]) {
    jest.spyOn(AsyncStorage, 'setItem').mockImplementation(async (key: string, value: string) => {
        if (keys.includes(key)) throw new Error('write failed');
        return realSetItem(key, value);
    });
}
const writesWork = () => { jest.spyOn(AsyncStorage, 'setItem').mockImplementation(realSetItem); };

describe('a scan is counted once, however many times it is restored', () => {
    const saveUnseen = () => saveLastScan(USER, {
        data: payload() as any, profile: PROFILE, currencyCode: 'GBP', seen: false, scanId: 'scan-1',
    });

    afterEach(writesWork);

    it('restore twice with the seen flag never landing: counted once', async () => {
        await saveUnseen();
        failWritesTo(lastScanKey(USER));
        const a = await mountScreen();
        await waitFor(() => expect(a.queryByText('Your Spending Score')).toBeTruthy());
        await waitFor(async () => expect(await AsyncStorage.getItem(COUNT_KEY)).toBe('1'));
        a.unmount();
        const b = await mountScreen();
        await waitFor(() => expect(b.queryByText('Your Spending Score')).toBeTruthy());
        await flush();
        writesWork();
        expect(await AsyncStorage.getItem(COUNT_KEY)).toBe('1');
        expect(JSON.parse((await AsyncStorage.getItem(lastScanKey(USER)))!).seen).toBe(false);
    });

    it('the counted marker cannot be written: the counter is not bumped', async () => {
        await saveUnseen();
        failWritesTo(countedScansKey(USER));
        const ui = await mountScreen();
        await waitFor(() => expect(ui.queryByText('Your Spending Score')).toBeTruthy());
        await flush();
        writesWork();
        expect(await AsyncStorage.getItem(COUNT_KEY)).toBeNull();
    });

    it('fresh result then a restore of the same scan: counted once', async () => {
        const first = await mountScreen();
        mockInvoke.mockResolvedValueOnce({ data: payload(), error: null });
        await startUpload(first);
        await waitFor(async () => expect(await AsyncStorage.getItem(COUNT_KEY)).toBe('1'));
        first.unmount();
        // Put the saved scan back to "unseen", as if the seen write had been lost.
        const saved = JSON.parse((await AsyncStorage.getItem(lastScanKey(USER)))!);
        await AsyncStorage.setItem(lastScanKey(USER), JSON.stringify({ ...saved, seen: false }));
        const again = await mountScreen();
        await waitFor(() => expect(again.queryByText('Your Spending Score')).toBeTruthy());
        await flush();
        expect(await AsyncStorage.getItem(COUNT_KEY)).toBe('1');
    });
});

describe('a scan the user stayed for', () => {
    it('is saved as seen, counted once, and seeds the baseline', async () => {
        const ui = await mountScreen();
        mockInvoke.mockResolvedValueOnce({ data: payload(), error: null });
        await startUpload(ui);
        await waitFor(() => expect(ui.queryByText('Your Spending Score')).toBeTruthy());
        await waitFor(async () => expect(await AsyncStorage.getItem(COUNT_KEY)).toBe('1'));
        expect(await AsyncStorage.getItem(FIRST_KEY)).not.toBeNull();
        const saved = JSON.parse((await AsyncStorage.getItem(lastScanKey(USER)))!);
        expect(saved.seen).toBe(true);
        expect(saved.profile).toEqual(PROFILE);
    });
});

describe('what the result says about what it stands on', () => {
    it('one coverage line under the score when the server sends coverage', async () => {
        const ui = await mountScreen();
        mockInvoke.mockResolvedValueOnce({
            data: payload({
                coverage: { from: '2026-06-03', to: '2026-08-30', days: 89, months: 2.9, transaction_count: 214 },
                rows_source: 'parsed',
            }),
            error: null,
        });
        await startUpload(ui);
        await waitFor(() => expect(ui.queryByText('Your Spending Score')).toBeTruthy());
        expect(ui.queryAllByText(/^From 214 transactions, /)).toHaveLength(1);
        expect(ui.queryByText('These figures are estimated. A CSV export gives exact numbers.')).toBeNull();
    });

    it("rows_source 'none' adds the one estimate line", async () => {
        const ui = await mountScreen();
        mockInvoke.mockResolvedValueOnce({ data: payload({ rows_source: 'none' }), error: null });
        await startUpload(ui);
        await waitFor(() => expect(ui.queryByText('Your Spending Score')).toBeTruthy());
        expect(ui.queryByText('These figures are estimated. A CSV export gives exact numbers.')).toBeTruthy();
    });

    it('an older server (neither field) shows neither line', async () => {
        const ui = await mountScreen();
        mockInvoke.mockResolvedValueOnce({ data: payload(), error: null });
        await startUpload(ui);
        await waitFor(() => expect(ui.queryByText('Your Spending Score')).toBeTruthy());
        expect(ui.queryAllByText(/^From \d+ transactions/)).toHaveLength(0);
        expect(ui.queryByText('These figures are estimated. A CSV export gives exact numbers.')).toBeNull();
    });
});

describe('the server gave up reading the statement', () => {
    it.each([
        ['code GEMINI_TIMEOUT with HTTP 504', 504, { code: 'GEMINI_TIMEOUT', error: 'Gemini call timed out after 55000ms' }],
        ['code GEMINI_TIMEOUT behind another status', 500, { code: 'GEMINI_TIMEOUT', error: 'upstream timeout' }],
        ['a bare 504 from a gateway', 504, { error: 'Gateway Timeout' }],
    ])('%s says the advice, not the raw string', async (_name, status, body) => {
        const ui = await mountScreen();
        mockInvoke.mockResolvedValueOnce({
            data: null,
            error: { message: 'Edge Function returned a non-2xx status code', context: { status, json: async () => body } },
        });
        await startUpload(ui);
        await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
        expect(Alert.alert).toHaveBeenCalledWith(
            'Analysis Failed',
            'That statement took too long to read. Try fewer pages or a CSV export.',
        );
    });
});
