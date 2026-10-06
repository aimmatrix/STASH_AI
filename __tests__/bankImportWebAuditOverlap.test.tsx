/**
 * __tests__/bankImportWebAuditOverlap.test.tsx
 *
 * Money Scan (components/BankImportScreen.tsx, the Money Scan route copy that
 * accepts a website money check) with a REAL render and the real handoff /
 * pending-code modules. The two ways a result gets on screen, an upload and a
 * website audit handed over by a link, fill the same state across several
 * awaits. These tests drive them into each other:
 *
 *  - a link that arrives while an upload is analysing is held, not taken, and
 *    lands after the upload ends: nothing mixes, nothing is acknowledged early;
 *  - an upload started while an audit is still loading supersedes it: the audit
 *    says nothing, spends nothing, and its code stays pending.
 *
 * Everything below the screen that talks to the network or the native side is
 * faked; the state machine under test is the screen's own.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/* ------------------------------------------------------------------ fakes */

jest.mock('@gorhom/bottom-sheet', () => {
    const R = require('react');
    const { View } = require('react-native');
    const BottomSheet = R.forwardRef(({ children }: { children?: React.ReactNode }, ref: React.Ref<unknown>) => {
        R.useImperativeHandle(ref, () => ({ expand: () => undefined, close: () => undefined }));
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
jest.mock('../lib/subscriptionNotifications', () => ({ scheduleAllSubscriptionReminders: jest.fn() }));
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
jest.mock('../lib/analytics', () => ({ track: jest.fn(), Analytics: { webAudit: jest.fn() } }));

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
        for (const method of ['select', 'eq', 'order', 'in', 'gte', 'lte']) chain[method] = self;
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
import {
    PENDING_WEB_AUDIT_KEY,
    __resetWebAuditState,
    setPendingWebAuditCode,
    type BoundWebAudit,
} from '../lib/webAudit';
import { WEB_AUDIT_HANDOFF_TTL_MS, clearWebAuditHandoff, setWebAuditHandoff } from '../lib/webAuditHandoff';
import { Analytics } from '../lib/analytics';

/* ---------------------------------------------------------------- helpers */

const CODE = 'ABCDE23456';
const OTHER = 'KQ7M2XJ9TR';

function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => { resolve = r; });
    return { promise, resolve };
}

function analysis(billName: string) {
    return {
        subscriptions: [{ name: billName, amount: 9.99, frequency: 'monthly' }],
        itemized_transactions: [],
        monthly_income_estimate: 1500,
        months_covered: 3,
        transaction_count: 120,
    };
}

function boundAudit(billName: string, code = CODE, currency = 'GBP'): BoundWebAudit {
    return {
        code,
        claimantId: 'u-real',
        expiresAt: null,
        payload: { v: 1, analysis: analysis(billName), closing_balance: null, currency_code: currency },
    };
}

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

async function mountScreen() {
    const ui = render(<BankImportScreen acceptWebAudit />);
    // The Pro check and the currency read settle, then the handoff effect is live.
    await waitFor(() => expect(ui.queryByText('Add statement')).toBeTruthy());
    await flush();
    return ui;
}

/** Add one photo and press Read my statement: the upload is now past its first await. */
async function startUpload(ui: ReturnType<typeof render>) {
    mockPick.mockResolvedValueOnce([{ uri: 'file:///shot.png', base64: 'AAAA', mimeType: 'image/png' }]);
    fireEvent.press(ui.getByText('Add statement'));
    fireEvent.press(ui.getByTestId('statement-source-photos'));
    await waitFor(() => expect(ui.queryByText('Read my statement')).toBeTruthy());
    fireEvent.press(ui.getByText('Read my statement'));
}

// The screen's updates land in async continuations (that is what is under test),
// outside any act() scope; the warning about it is noise here.
const realConsoleError = console.error;
beforeAll(() => {
    jest.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
        if (typeof args[0] === 'string' && (args[0].includes('not wrapped in act') || args[0].startsWith('Edge Function Error'))) return;
        realConsoleError(...args);
    });
});

beforeEach(async () => {
    jest.clearAllMocks();
    __resetWebAuditState();
    clearWebAuditHandoff();
    mockAuth.user = mockUser;
    await AsyncStorage.clear();
    mockProfile.mockImplementation(async () => ({ data: { monthly_income: 1500, income_sources: [], living_situation: null }, error: null }));
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

/* ------------------------------------------------------------------ tests */

const webAuditOpened = () => (Analytics.webAudit as jest.Mock).mock.calls.filter(([e]) => e?.stage === 'opened').length;

describe('an upload is analysing when a website audit link arrives', () => {
    /** An upload is on the wire, a link arrives, and the upload then lands its result. */
    async function uploadLandsWhileAuditHeld() {
        await setPendingWebAuditCode(CODE);
        const ui = await mountScreen();

        const answer = deferred<{ data: unknown; error: null }>();
        mockInvoke.mockReturnValueOnce(answer.promise);
        await startUpload(ui);
        await waitFor(() => expect(mockInvoke).toHaveBeenCalledTimes(1));

        // The link lands while the scan is on the wire.
        act(() => { setWebAuditHandoff(boundAudit('AuditFlix')); });
        await flush();
        await flush();

        // Not taken, not loaded, not acknowledged: the screen is still the upload's.
        expect(ui.queryByText('AuditFlix')).toBeNull();
        expect(ui.queryByText('From your money check on stashai.co.uk')).toBeNull();
        expect(await AsyncStorage.getItem(PENDING_WEB_AUDIT_KEY)).toBe(CODE);
        expect(webAuditOpened()).toBe(0);
        expect(mockProfile).not.toHaveBeenCalled();

        await act(async () => { answer.resolve({ data: { analysis: analysis('UploadFlix') }, error: null }); });
        await waitFor(() => expect(ui.queryByText('UploadFlix')).toBeTruthy());
        await flush();
        await flush();
        return ui;
    }

    it('keeps the upload\'s result when it lands: the held audit is not loaded, not acknowledged, and its code stays pending', async () => {
        const ui = await uploadLandsWhileAuditHeld();

        expect(ui.queryByText('UploadFlix')).toBeTruthy();
        expect(ui.queryByText('AuditFlix')).toBeNull();
        expect(ui.queryByText('From your money check on stashai.co.uk')).toBeNull();
        expect(mockProfile).toHaveBeenCalledTimes(1); // the upload's own, nothing else was processed
        expect(await AsyncStorage.getItem(PENDING_WEB_AUDIT_KEY)).toBe(CODE);
        expect(webAuditOpened()).toBe(0);
        expect(Alert.alert).not.toHaveBeenCalled();
    });

    it('a token refresh (a new user object, same account) does not pull the held audit over the scan', async () => {
        const ui = await uploadLandsWhileAuditHeld();

        // The Pro check and the handoff effect re-run, as they do on every refresh.
        mockAuth.user = { ...mockUser };
        ui.rerender(<BankImportScreen acceptWebAudit />);
        await flush();
        await flush();
        await flush();

        expect(ui.queryByText('UploadFlix')).toBeTruthy();
        expect(ui.queryByText('AuditFlix')).toBeNull();
        expect(await AsyncStorage.getItem(PENDING_WEB_AUDIT_KEY)).toBe(CODE);
        expect(webAuditOpened()).toBe(0);
    });

    it('a fresh Money Scan still finds the held audit and loads it (nothing on screen to keep)', async () => {
        const ui = await uploadLandsWhileAuditHeld();
        ui.unmount();

        const fresh = await mountScreen();

        await waitFor(() => expect(fresh.queryByText('AuditFlix')).toBeTruthy());
        await waitFor(() => expect(webAuditOpened()).toBe(1));
        expect(fresh.queryByText('UploadFlix')).toBeNull();
        await waitFor(async () => expect(await AsyncStorage.getItem(PENDING_WEB_AUDIT_KEY)).toBeNull());
    });

    it('a NEWER link that arrives after the upload has ended loads at once (only the held one is left alone)', async () => {
        const ui = await uploadLandsWhileAuditHeld();

        await setPendingWebAuditCode(OTHER);
        act(() => { setWebAuditHandoff(boundAudit('NewAudit', OTHER)); });

        await waitFor(() => expect(ui.queryByText('NewAudit')).toBeTruthy());
        await waitFor(() => expect(webAuditOpened()).toBe(1));
        expect(ui.queryByText('UploadFlix')).toBeNull();
        expect(ui.queryByText('AuditFlix')).toBeNull();
    });

    it('still loads the audit when the upload fails', async () => {
        await setPendingWebAuditCode(CODE);
        const ui = await mountScreen();

        const answer = deferred<{ data: unknown; error: unknown }>();
        mockInvoke.mockReturnValueOnce(answer.promise);
        await startUpload(ui);
        await waitFor(() => expect(mockInvoke).toHaveBeenCalledTimes(1));
        act(() => { setWebAuditHandoff(boundAudit('AuditFlix')); });
        await flush();
        expect(ui.queryByText('AuditFlix')).toBeNull();

        await act(async () => { answer.resolve({ data: null, error: { message: 'boom' } }); });

        await waitFor(() => expect(ui.queryByText('AuditFlix')).toBeTruthy());
        await waitFor(() => expect(webAuditOpened()).toBe(1));
    });

    it('drops a handoff that went stale during a long upload: the code stays pending for the next launch', async () => {
        await setPendingWebAuditCode(CODE);
        const ui = await mountScreen();

        const answer = deferred<{ data: unknown; error: null }>();
        mockInvoke.mockReturnValueOnce(answer.promise);
        await startUpload(ui);
        await waitFor(() => expect(mockInvoke).toHaveBeenCalledTimes(1));
        act(() => { setWebAuditHandoff(boundAudit('AuditFlix')); });
        await flush();

        // The scan takes longer than the handoff is kept (two minutes).
        const realNow = Date.now.bind(Date);
        const clock = jest.spyOn(Date, 'now').mockImplementation(() => realNow() + WEB_AUDIT_HANDOFF_TTL_MS + 1000);
        try {
            await act(async () => { answer.resolve({ data: { analysis: analysis('UploadFlix') }, error: null }); });
            await flush();
            await flush();
        } finally {
            clock.mockRestore();
        }

        expect(ui.queryByText('AuditFlix')).toBeNull();
        expect(ui.queryByText('UploadFlix')).toBeTruthy();
        expect(await AsyncStorage.getItem(PENDING_WEB_AUDIT_KEY)).toBe(CODE);
        expect(webAuditOpened()).toBe(0);
    });

    it('runs one upload at a time: a second tap on Analyse while the first is starting does nothing', async () => {
        const ui = await mountScreen();
        mockInvoke.mockReturnValue(new Promise(() => undefined));
        mockPick.mockResolvedValueOnce([{ uri: 'file:///shot.png', base64: 'AAAA', mimeType: 'image/png' }]);
        fireEvent.press(ui.getByText('Add statement'));
    fireEvent.press(ui.getByTestId('statement-source-photos'));
        await waitFor(() => expect(ui.queryByText('Read my statement')).toBeTruthy());
        const analyse = ui.getByText('Read my statement');
        fireEvent.press(analyse);
        fireEvent.press(analyse);
        await waitFor(() => expect(mockInvoke).toHaveBeenCalledTimes(1));
        await flush();
        expect(mockInvoke).toHaveBeenCalledTimes(1);
        // The one run that is going is still showing as going.
        expect(ui.queryByText('Usually under a minute')).toBeTruthy();
    });
});

describe('a website audit is still loading when something else takes the screen', () => {
    it('an upload started meanwhile supersedes it: the audit says nothing, spends nothing and stays pending', async () => {
        await setPendingWebAuditCode(CODE);
        const ui = await mountScreen();

        // The audit parks inside the shared processing (its profile read).
        const heldProfile = deferred<{ data: unknown; error: null }>();
        mockProfile.mockImplementationOnce(() => heldProfile.promise);
        act(() => { setWebAuditHandoff(boundAudit('AuditFlix')); });
        await waitFor(() => expect(mockProfile).toHaveBeenCalledTimes(1));

        // The person starts a scan meanwhile, and it lands first.
        mockInvoke.mockResolvedValueOnce({ data: { analysis: analysis('UploadFlix') }, error: null });
        await startUpload(ui);
        await waitFor(() => expect(ui.queryByText('UploadFlix')).toBeTruthy());

        // The audit's read finally comes back: it is stale.
        await act(async () => {
            heldProfile.resolve({ data: { monthly_income: 1500, income_sources: [], living_situation: null }, error: null });
        });
        await flush();
        await flush();

        expect(ui.queryByText('AuditFlix')).toBeNull();
        expect(ui.queryByText('UploadFlix')).toBeTruthy();
        expect(ui.queryByText('From your money check on stashai.co.uk')).toBeNull();
        expect(await AsyncStorage.getItem(PENDING_WEB_AUDIT_KEY)).toBe(CODE);
        expect(webAuditOpened()).toBe(0);
        expect(Alert.alert).not.toHaveBeenCalled();
    });

    it('a newer link supersedes an older one: only the newer is acknowledged and shown', async () => {
        await setPendingWebAuditCode(CODE);
        const ui = await mountScreen();

        const heldProfile = deferred<{ data: unknown; error: null }>();
        mockProfile.mockImplementationOnce(() => heldProfile.promise);
        act(() => { setWebAuditHandoff(boundAudit('OldAudit', CODE)); });
        await waitFor(() => expect(mockProfile).toHaveBeenCalledTimes(1));

        // The newer link is stored (newest wins) and handed over.
        await setPendingWebAuditCode(OTHER);
        act(() => { setWebAuditHandoff(boundAudit('NewAudit', OTHER)); });
        await waitFor(() => expect(ui.queryByText('NewAudit')).toBeTruthy());
        await waitFor(() => expect(webAuditOpened()).toBe(1));

        await act(async () => {
            heldProfile.resolve({ data: { monthly_income: 1500, income_sources: [], living_situation: null }, error: null });
        });
        await flush();
        await flush();

        expect(ui.queryByText('OldAudit')).toBeNull();
        expect(ui.queryByText('NewAudit')).toBeTruthy();
        expect(webAuditOpened()).toBe(1);
        expect(Alert.alert).not.toHaveBeenCalled();
    });

    it('a link in another currency supersedes an older audit still loading: nothing lands or acknowledges under the notice', async () => {
        await setPendingWebAuditCode(CODE);
        const ui = await mountScreen();

        const heldProfile = deferred<{ data: unknown; error: null }>();
        mockProfile.mockImplementationOnce(() => heldProfile.promise);
        act(() => { setWebAuditHandoff(boundAudit('OldAudit', CODE)); });
        await waitFor(() => expect(mockProfile).toHaveBeenCalledTimes(1));

        // The newer link is a dollar check on a pound account: refused, with a notice.
        await setPendingWebAuditCode(OTHER);
        act(() => { setWebAuditHandoff(boundAudit('DollarAudit', OTHER, 'USD')); });
        await waitFor(() => expect(ui.queryByText(/Scan your statement here instead/)).toBeTruthy());

        // The older audit's read finally comes back: it is stale.
        await act(async () => {
            heldProfile.resolve({ data: { monthly_income: 1500, income_sources: [], living_situation: null }, error: null });
        });
        await flush();
        await flush();

        expect(ui.queryByText('OldAudit')).toBeNull();
        expect(ui.queryByText('DollarAudit')).toBeNull();
        expect(ui.queryByText(/Scan your statement here instead/)).toBeTruthy();
        expect(webAuditOpened()).toBe(0);
        expect(Alert.alert).not.toHaveBeenCalled();
    });
});
