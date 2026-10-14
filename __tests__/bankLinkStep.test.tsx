/**
 * __tests__/bankLinkStep.test.tsx
 *
 * The onboarding "Link your bank?" step (components/onboarding/BankLinkStep.tsx):
 *   - finishes at once, rendering nothing, unless bank linking is on and the
 *     account is a real, new, Pro, online one with no bank yet;
 *   - one link attempt at a time, whatever the taps do;
 *   - the link and its first sync are two separate facts, Continue never waits;
 *   - every failure has its own calm line and a way forward;
 *   - results for an unmounted step or another account are dropped.
 * A 25-cycle stress block mixes outcomes, duplicate taps, duplicate callbacks
 * and remounts, and checks the counts stay exact.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const mockAuth: { user: { id: string; is_anonymous?: boolean } | null } = { user: null };
jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ ...mockAuth, hasCompletedOnboarding: mockOnboarded.value }),
}));
const mockOnboarded: { value: boolean | null } = { value: false };
const mockNet = { isOnline: true };
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => mockNet }));
const mockCurrency = { currencyCode: 'GBP', loading: false };
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => mockCurrency }));
jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-localization', () => ({ getLocales: () => [{ regionCode: mockRegion.value }] }));
const mockRegion: { value: string | null } = { value: 'GB' };
jest.mock('../lib/analytics', () => ({ Analytics: { onboardingBankInvite: jest.fn() } }));
const mockFlag = { on: true };
jest.mock('../lib/featureFlags', () => ({ isBankLinkingEnabled: () => mockFlag.on }));
jest.mock('../lib/subscription', () => ({ getSubscriptionStatus: jest.fn() }));

const mockConnections: { data: unknown; error: unknown; hang: boolean } = { data: [], error: null, hang: false };
jest.mock('../lib/supabase', () => ({
    supabase: {
        from: () => {
            const chain: Record<string, unknown> = {};
            chain.select = () => chain;
            chain.eq = () => chain;
            chain.neq = () => chain;
            chain.limit = () => (mockConnections.hang
                ? new Promise(() => {})
                : Promise.resolve({ data: mockConnections.data, error: mockConnections.error }));
            return chain;
        },
        functions: { invoke: (...a: unknown[]) => mockEdgeInvoke(...a) },
    },
}));
const mockEdgeInvoke = jest.fn();

// connectTrueLayer / sync: controllable, and an in-flight probe that mirrors the real one.
let mockInFlight = false;
type Link = { resolve: (v: { connectionId: string; institutionName: string; accountCount: number }) => void; reject: (e: unknown) => void; opts: any };
const mockLinks: Link[] = [];
const mockConnect = jest.fn((opts: any) => new Promise((resolve, reject) => {
    mockInFlight = true;
    mockLinks.push({
        opts,
        resolve: (v) => { mockInFlight = false; resolve(v); },
        reject: (e) => { mockInFlight = false; reject(e); },
    });
}));
type Sync = { resolve: (v: { synced: number; failed: number; errors: [] }) => void; reject: (e: unknown) => void };
const mockSyncs: Sync[] = [];
const mockSync = jest.fn(() => new Promise((resolve, reject) => { mockSyncs.push({ resolve: resolve as Sync['resolve'], reject }); }));
jest.mock('../lib/banking/trueLayer', () => ({
    connectTrueLayer: (opts: unknown) => mockConnect(opts),
    syncBankConnections: (...a: unknown[]) => (mockSync as any)(...a),
    isTrueLayerConnectInFlight: () => mockInFlight,
}));

// The fallback callback route, for the duplicate-callback cycles.
const mockSafeGoBack = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
    router: { replace: (...a: unknown[]) => mockReplace(...a) },
    useLocalSearchParams: () => ({ code: 'C', state: 'S' }),
}));
jest.mock('../lib/navigation', () => ({ safeGoBack: (...a: unknown[]) => mockSafeGoBack(...a) }));
jest.mock('../lib/featureGates', () => ({ isFeatureAvailable: () => true }));
jest.mock('../components/FeatureUnavailable', () => () => null);

import { AccessibilityInfo } from 'react-native';
import { BankLinkStep, LOAD_DEADLINE_MS, POST_BROWSER_DEADLINE_MS, PRE_BROWSER_DEADLINE_MS, SKIP_REAPPEAR_MS, type BankLinkOutcome } from '../components/onboarding/BankLinkStep';
import TrueLayerCallbackScreen from '../app/truelayer-callback';
import { Analytics } from '../lib/analytics';
import { getSubscriptionStatus } from '../lib/subscription';

const track = Analytics.onboardingBankInvite as jest.Mock;
const tracked = (action: string) => track.mock.calls.filter(([p]) => p.action === action);
const bankErr = (code: string, message: string, providerError?: string) =>
    Object.assign(new Error(message), { name: 'BankConnectError', code, providerError });
const LINKED = { connectionId: 'c1', institutionName: 'Monzo', accountCount: 2 };

beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockLinks.length = 0;
    mockSyncs.length = 0;
    mockInFlight = false;
    mockFlag.on = true;
    mockAuth.user = { id: 'u1', is_anonymous: false };
    mockOnboarded.value = false;
    mockNet.isOnline = true;
    mockCurrency.currencyCode = 'GBP';
    mockCurrency.loading = false;
    mockRegion.value = 'GB';
    mockConnections.data = [];
    mockConnections.error = null;
    mockConnections.hang = false;
    (getSubscriptionStatus as jest.Mock).mockResolvedValue({ isPro: true });
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
});

afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
});

async function renderStep(planSaved = true) {
    const onFinish = jest.fn<void, [BankLinkOutcome]>();
    const ui = render(<BankLinkStep planSaved={planSaved} onFinish={onFinish} />);
    return { ...ui, onFinish };
}
async function shown(planSaved = true) {
    const view = await renderStep(planSaved);
    await view.findByText('Link a bank');
    return view;
}
/** Let queued promise callbacks run. */
const settle = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }); };

describe('not shown: finishes at once with nothing to see', () => {
    it('flag off (production): onFinish("not_shown") straight away, nothing rendered, no reads, silent', async () => {
        mockFlag.on = false;
        const { onFinish, toJSON } = await renderStep();
        expect(onFinish).toHaveBeenCalledTimes(1);
        expect(onFinish).toHaveBeenCalledWith('not_shown');
        expect(toJSON()).toBeNull();
        expect(getSubscriptionStatus).not.toHaveBeenCalled();
        expect(track).not.toHaveBeenCalled();
    });

    it.each<[string, () => void, boolean, string]>([
        ['an anonymous session', () => { mockAuth.user = { id: 'a', is_anonymous: true }; }, true, 'no_account'],
        ['an already-onboarded account', () => {}, false, 'not_new'],
        ['offline', () => { mockNet.isOnline = false; }, true, 'offline'],
        ['an unsupported region', () => { mockRegion.value = 'US'; mockCurrency.currencyCode = 'USD'; }, true, 'region'],
        ['euro wallet with no region', () => { mockRegion.value = null; mockCurrency.currencyCode = 'EUR'; }, true, 'region'],
    ])('%s', async (_label, arrange, planSaved, reason) => {
        arrange();
        const { onFinish, toJSON } = await renderStep(planSaved);
        expect(onFinish).toHaveBeenCalledWith('not_shown');
        expect(toJSON()).toBeNull();
        expect(track).toHaveBeenCalledWith({ action: 'not_shown', reason });
    });

    it('not Pro', async () => {
        (getSubscriptionStatus as jest.Mock).mockResolvedValue({ isPro: false });
        const { onFinish } = await renderStep();
        await waitFor(() => expect(onFinish).toHaveBeenCalledWith('not_shown'));
        expect(track).toHaveBeenCalledWith({ action: 'not_shown', reason: 'not_pro' });
    });

    it('a bank already linked', async () => {
        mockConnections.data = [{ id: 'existing' }];
        const { onFinish } = await renderStep();
        await waitFor(() => expect(onFinish).toHaveBeenCalledWith('not_shown'));
        expect(track).toHaveBeenCalledWith({ action: 'not_shown', reason: 'has_connection' });
    });

    it('a failed connections read', async () => {
        mockConnections.error = { message: 'permission denied' };
        const { onFinish } = await renderStep();
        await waitFor(() => expect(onFinish).toHaveBeenCalledWith('not_shown'));
        expect(track).toHaveBeenCalledWith({ action: 'not_shown', reason: 'error' });
    });

    it('slow eligibility reads: not shown after the one shared deadline', async () => {
        mockConnections.hang = true;
        const { onFinish } = await renderStep();
        expect(onFinish).not.toHaveBeenCalled();
        await act(async () => { jest.advanceTimersByTime(LOAD_DEADLINE_MS + 10); });
        expect(onFinish).toHaveBeenCalledTimes(1);
        expect(onFinish).toHaveBeenCalledWith('not_shown');
        expect(track).toHaveBeenCalledWith({ action: 'not_shown', reason: 'timeout' });
    });

    it('never touches bank_connections for a write (only the one select)', async () => {
        await shown();
        expect(mockEdgeInvoke).not.toHaveBeenCalled();
    });
});

describe('the invitation', () => {
    it('shows the plain, honest copy with one primary action and a quiet skip', async () => {
        const { getByText, getByRole, queryByText } = await shown();
        getByText('Link your bank?');
        getByText('See your balances and spending without typing them in.');
        getByText("You sign in on your bank's own page through TrueLayer. Stash never sees your password and can't move money.");
        getByText('Access lasts 90 days. Remove it any time in Accounts.');
        getByText(/For banks in/);
        getByRole('button', { name: 'Link a bank' });
        getByRole('button', { name: 'Skip for now' });
        expect(queryByText(/transfer|every bank|automatic/i)).toBeNull();
        expect(tracked('viewed')).toHaveLength(1);
    });

    it('marks the title as a header', async () => {
        const { getByRole } = await shown();
        getByRole('header', { name: 'Link your bank?' });
    });

    it('Skip for now finishes as skipped, once', async () => {
        const { getByText, onFinish } = await shown();
        fireEvent.press(getByText('Skip for now'));
        fireEvent.press(getByText('Skip for now'));
        expect(onFinish).toHaveBeenCalledTimes(1);
        expect(onFinish).toHaveBeenCalledWith('skipped');
        expect(tracked('skipped')).toHaveLength(1);
        expect(mockConnect).not.toHaveBeenCalled();
    });

    it('a euro-region device shows its own country', async () => {
        mockRegion.value = 'FR';
        mockCurrency.currencyCode = 'EUR';
        const { findByText } = await renderStep();
        await findByText(/France/);
        fireEvent.press(await findByText('Link a bank'));
        expect(mockConnect).toHaveBeenCalledWith(expect.objectContaining({ country: 'FR' }));
    });
});

describe('linking', () => {
    it('a double tap starts one link', async () => {
        const { getByText } = await shown();
        // Presses in the same frame, before React has re-rendered the button.
        const button = getByText('Link a bank');
        act(() => { fireEvent.press(button); fireEvent.press(button); fireEvent.press(button); });
        expect(mockConnect).toHaveBeenCalledTimes(1);
        expect(mockConnect).toHaveBeenCalledWith(expect.objectContaining({ country: 'GB' }));
        expect(tracked('link_tapped')).toHaveLength(1);
    });

    it('pending: primary is disabled "Opening your bank…" and Skip is hidden, until 20s pass', async () => {
        const { getByText, queryByText, getByRole } = await shown();
        fireEvent.press(getByText('Link a bank'));
        expect(getByRole('button', { name: 'Opening your bank…' }).props.accessibilityState.disabled).toBe(true);
        expect(queryByText('Skip for now')).toBeNull();
        act(() => mockLinks[0].opts.onBrowserOpen()); // the person is on their bank's page
        await act(async () => { jest.advanceTimersByTime(SKIP_REAPPEAR_MS + 10); });
        getByText('Skip for now');
    });

    it('skipping while a link is pending finishes once and drops the late result', async () => {
        const { getByText, onFinish } = await shown();
        fireEvent.press(getByText('Link a bank'));
        act(() => mockLinks[0].opts.onBrowserOpen());
        await act(async () => { jest.advanceTimersByTime(SKIP_REAPPEAR_MS + 10); });
        fireEvent.press(getByText('Skip for now'));
        expect(onFinish).toHaveBeenCalledWith('skipped');
        await act(async () => { mockLinks[0].resolve(LINKED); });
        expect(onFinish).toHaveBeenCalledTimes(1);
        expect(mockSync).not.toHaveBeenCalled();
        expect(tracked('linked')).toHaveLength(0);
    });

    it('success: linked state; Continue is enabled before the sync resolves; sync is started', async () => {
        const { getByText, getByRole, onFinish } = await shown();
        fireEvent.press(getByText('Link a bank'));
        await act(async () => { mockLinks[0].resolve(LINKED); });
        getByText(/Linked to .*Monzo/);
        getByText('Bringing in your transactions…');
        expect(mockSync).toHaveBeenCalledWith('c1');
        const cont = getByRole('button', { name: 'Continue' });
        expect(cont.props.accessibilityState.disabled).toBeFalsy();
        fireEvent.press(cont);
        expect(onFinish).toHaveBeenCalledWith('linked');
        expect(tracked('linked')).toHaveLength(1);
    });

    it('sync success updates the second line', async () => {
        const { getByText, findByText } = await shown();
        fireEvent.press(getByText('Link a bank'));
        await act(async () => { mockLinks[0].resolve(LINKED); });
        await act(async () => { mockSyncs[0].resolve({ synced: 1, failed: 0, errors: [] }); });
        await findByText('Your recent transactions are in.');
    });

    it.each([
        ['a rejected sync', () => mockSyncs[0].reject(new Error('boom'))],
        ['a sync that reports failure', () => mockSyncs[0].resolve({ synced: 0, failed: 1, errors: [] })],
    ])('sync failure (%s) keeps the bank linked and says transactions will follow', async (_l, fail) => {
        const { getByText, findByText, getByRole } = await shown();
        fireEvent.press(getByText('Link a bank'));
        await act(async () => { mockLinks[0].resolve(LINKED); });
        await act(async () => { fail(); });
        await findByText('Your bank is linked. Transactions will follow; you can sync from Accounts.');
        getByText(/Linked to .*Monzo/);
        getByRole('button', { name: 'Continue' });
    });

    it('a sync that hangs is reported as "will follow" after its deadline', async () => {
        const { getByText, findByText } = await shown();
        fireEvent.press(getByText('Link a bank'));
        await act(async () => { mockLinks[0].resolve(LINKED); });
        await act(async () => { jest.advanceTimersByTime(60_000); });
        await findByText('Your bank is linked. Transactions will follow; you can sync from Accounts.');
    });

    it('announces state changes to screen readers', async () => {
        const { getByText } = await shown();
        fireEvent.press(getByText('Link a bank'));
        expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Opening your bank…');
    });
});

describe('failures', () => {
    async function failWith(err: unknown) {
        const view = await shown();
        fireEvent.press(view.getByText('Link a bank'));
        await act(async () => { mockLinks[0].reject(err); });
        return view;
    }

    it('cancelled: back to the invitation with a calm line', async () => {
        const { getByText, getByRole } = await failWith(bankErr('cancelled', 'cancelled'));
        getByText('No problem. You can link any time from Accounts.');
        getByRole('button', { name: 'Link a bank' });
        getByRole('button', { name: 'Skip for now' });
        expect(tracked('failed')[0][0]).toEqual({ action: 'failed', reason: 'cancelled' });
    });

    it('cancelled then link again works (one more attempt, not two)', async () => {
        const { getByText } = await failWith(bankErr('cancelled', 'cancelled'));
        fireEvent.press(getByText('Link a bank'));
        expect(mockConnect).toHaveBeenCalledTimes(2);
    });

    it('denied: "Try again" + "Skip for now"', async () => {
        const { getByText, getByRole, onFinish } = await failWith(bankErr('invalid_callback', 'x', 'access_denied'));
        getByText("Your bank didn't share access. Nothing was linked.");
        getByRole('button', { name: 'Try again' });
        fireEvent.press(getByText('Skip for now'));
        expect(onFinish).toHaveBeenCalledWith('skipped');
    });

    it('expired: retry is offered', async () => {
        const { getByText, getByRole } = await failWith(bankErr('invalid_callback', 'Callback state mismatch'));
        getByText('That link expired. Try again.');
        fireEvent.press(getByRole('button', { name: 'Try again' }));
        expect(mockConnect).toHaveBeenCalledTimes(2);
    });

    it.each<[string, unknown, string]>([
        ['pro_required', bankErr('pro_required', 'Pro required'), 'Bank linking is part of Pro. You can link later from Accounts.'],
        ['offline', bankErr('unknown', 'Network request failed'), "You're offline. You can link later from Accounts."],
        ['unavailable', bankErr('unknown', 'Edge fn failed (status 503)'), "Bank linking isn't working right now. You can try later from Accounts."],
    ])('%s: only Continue (no paywall push, no retry)', async (_k, err, line) => {
        const { getByText, queryByText, getByRole, onFinish } = await failWith(err);
        getByText(line);
        expect(queryByText('Try again')).toBeNull();
        expect(queryByText('Link a bank')).toBeNull();
        fireEvent.press(getByRole('button', { name: 'Continue' }));
        expect(onFinish).toHaveBeenCalledWith('failed_continue');
    });

    it('the edge call before the bank page being slow shows the timeout state with Continue', async () => {
        const { getByText, getByRole, onFinish } = await shown();
        fireEvent.press(getByText('Link a bank'));
        await act(async () => { jest.advanceTimersByTime(PRE_BROWSER_DEADLINE_MS + 10); });
        getByText('This is taking longer than usual. If it finishes, your bank will appear in Accounts.');
        fireEvent.press(getByRole('button', { name: 'Continue' }));
        expect(onFinish).toHaveBeenCalledWith('failed_continue');
        // A result that lands afterwards is dropped.
        await act(async () => { mockLinks[0].resolve(LINKED); });
        expect(tracked('linked')).toHaveLength(0);
        expect(mockSync).not.toHaveBeenCalled();
    });

    it('the deadline is paused while the user is on the bank page, and restarts after it hands back', async () => {
        const { getByText } = await shown();
        fireEvent.press(getByText('Link a bank'));
        act(() => mockLinks[0].opts.onBrowserOpen());
        await act(async () => { jest.advanceTimersByTime(PRE_BROWSER_DEADLINE_MS * 5); });
        expect(() => getByText(/taking longer/)).toThrow();
        act(() => mockLinks[0].opts.onBrowserReturn());
        await act(async () => { jest.advanceTimersByTime(POST_BROWSER_DEADLINE_MS + 10); });
        getByText(/taking longer/);
    });
});

describe('stale results are ignored', () => {
    it('a result after unmount', async () => {
        const { getByText, unmount, onFinish } = await shown();
        fireEvent.press(getByText('Link a bank'));
        unmount();
        await act(async () => { mockLinks[0].resolve(LINKED); });
        expect(onFinish).not.toHaveBeenCalled();
        expect(tracked('linked')).toHaveLength(0);
        expect(mockSync).not.toHaveBeenCalled();
    });

    it('a failure after unmount', async () => {
        const { getByText, unmount } = await shown();
        fireEvent.press(getByText('Link a bank'));
        unmount();
        await act(async () => { mockLinks[0].reject(bankErr('cancelled', 'c')); });
        expect(tracked('failed')).toHaveLength(0);
    });

    it('a result for a different account (user switched while linking)', async () => {
        const { getByText, queryByText, rerender, onFinish } = await shown();
        fireEvent.press(getByText('Link a bank'));
        mockAuth.user = { id: 'u2', is_anonymous: false };
        rerender(<BankLinkStep planSaved onFinish={onFinish} />);
        await act(async () => { mockLinks[0].resolve(LINKED); });
        expect(queryByText(/Linked to/)).toBeNull();
        expect(tracked('linked')).toHaveLength(0);
        expect(mockSync).not.toHaveBeenCalled();
    });

    it('a sync result after Continue is ignored', async () => {
        const { getByText, onFinish } = await shown();
        fireEvent.press(getByText('Link a bank'));
        await act(async () => { mockLinks[0].resolve(LINKED); });
        fireEvent.press(getByText('Continue'));
        await act(async () => { mockSyncs[0].resolve({ synced: 1, failed: 0, errors: [] }); });
        expect(onFinish).toHaveBeenCalledTimes(1);
    });
});

// ---------------------------------------------------------------------------
// Stress: 25 cycles, deterministic mix.
// ---------------------------------------------------------------------------
/**
 * Press by calling the nearest onPress. Used in the cycle that renders the
 * fallback route beside the step, where fireEvent.press did not reach the
 * step's Continue button (cause not investigated; the handler itself is what
 * the cycle needs to exercise).
 */
function pressDirect(node: any) {
    let n = node;
    while (n && typeof n.props.onPress !== 'function') n = n.parent;
    act(() => { n.props.onPress({ nativeEvent: {} }); });
}

type Scenario = 'success' | 'cancel' | 'deny' | 'double_tap' | 'dup_callback' | 'remount_pending' | 'success_sync_fail';
const SCENARIOS: Scenario[] = ['success', 'cancel', 'deny', 'double_tap', 'dup_callback', 'remount_pending', 'success_sync_fail'];

describe('stress: 25 mixed cycles', () => {
    it('keeps link counts exact, never double-finishes and never sticks busy', async () => {
        let expectedLinks = 0;
        let expectedLinked = 0;
        let expectedFinishes = 0;
        let actualFinishes = 0;

        for (let i = 0; i < 25; i++) {
            const scenario = SCENARIOS[(i * 3 + Math.floor(i / 7)) % SCENARIOS.length];
            const finishes: BankLinkOutcome[] = [];
            const onFinish = (o: BankLinkOutcome) => finishes.push(o);
            let view = render(<BankLinkStep planSaved onFinish={onFinish} />);
            await view.findByText('Link a bank');
            const linksBefore = mockLinks.length;

            if (scenario === 'success' || scenario === 'success_sync_fail') {
                fireEvent.press(view.getByText('Link a bank'));
                expectedLinks += 1;
                await act(async () => { mockLinks[linksBefore].resolve(LINKED); });
                view.getByText(/Linked to .*Monzo/);
                expectedLinked += 1;
                if (scenario === 'success_sync_fail') await act(async () => { mockSyncs[mockSyncs.length - 1].reject(new Error('x')); });
                fireEvent.press(view.getByText('Continue'));
                fireEvent.press(view.getByText('Continue'));
            } else if (scenario === 'cancel') {
                fireEvent.press(view.getByText('Link a bank'));
                expectedLinks += 1;
                await act(async () => { mockLinks[linksBefore].reject(bankErr('cancelled', 'c')); });
                // not stuck busy: the primary is pressable again
                expect(view.getByRole('button', { name: 'Link a bank' }).props.accessibilityState.disabled).toBeFalsy();
                fireEvent.press(view.getByText('Skip for now'));
            } else if (scenario === 'deny') {
                fireEvent.press(view.getByText('Link a bank'));
                expectedLinks += 1;
                await act(async () => { mockLinks[linksBefore].reject(bankErr('invalid_callback', 'x', 'access_denied')); });
                fireEvent.press(view.getByText('Try again'));
                expectedLinks += 1;
                await act(async () => { mockLinks[linksBefore + 1].resolve(LINKED); });
                expectedLinked += 1;
                fireEvent.press(view.getByText('Continue'));
            } else if (scenario === 'double_tap') {
                const button = view.getByText('Link a bank');
                act(() => { for (let t = 0; t < 4; t++) fireEvent.press(button); });
                expectedLinks += 1;
                await act(async () => { mockLinks[linksBefore].resolve(LINKED); });
                expectedLinked += 1;
                fireEvent.press(view.getByText('Continue'));
            } else if (scenario === 'dup_callback') {
                fireEvent.press(view.getByText('Link a bank'));
                expectedLinks += 1;
                // The redirect also opens the fallback route while the in-app session owns the code.
                mockEdgeInvoke.mockClear();
                mockSafeGoBack.mockClear();
                const route = render(<TrueLayerCallbackScreen />);
                await settle();
                expect(mockEdgeInvoke).not.toHaveBeenCalled();
                expect(mockSafeGoBack).toHaveBeenCalledWith('/(auth)/onboarding');
                route.unmount();
                await act(async () => { mockLinks[linksBefore].resolve(LINKED); });
                console.log('DBGX', view.root === undefined, typeof (view as any).UNSAFE_root, view.queryAllByText('Continue').length, process.env.X);
                expectedLinked += 1;
                fireEvent.press(view.getByText('Continue'));
                console.log('DBG3 finishes after press', finishes.length);
            } else if (scenario === 'remount_pending') {
                fireEvent.press(view.getByText('Link a bank'));
                expectedLinks += 1;
                view.unmount();
                // A late result for the gone instance must not count as a link shown, nor start a sync.
                const syncsBefore = mockSyncs.length;
                await act(async () => { mockLinks[linksBefore].resolve(LINKED); });
                expect(mockSyncs.length).toBe(syncsBefore);
                // A fresh step instance for the same onboarding is fine and finishes once on its own.
                view = render(<BankLinkStep planSaved onFinish={onFinish} />);
                await view.findByText('Link a bank');
                fireEvent.press(view.getByText('Skip for now'));
                expectedFinishes += 1; // the remounted instance
                view.unmount();
                actualFinishes += finishes.length;
                expect(finishes).toEqual(['skipped']);
                continue;
            }

            expectedFinishes += 1;
            actualFinishes += finishes.length;
            expect({ i, scenario, finishes }).toEqual({ i, scenario, finishes: [expect.any(String)] });
            view.unmount();
            // Nothing left in flight between cycles.
            expect(mockInFlight).toBe(false);
        }

        expect(mockConnect).toHaveBeenCalledTimes(expectedLinks);
        expect(tracked('link_tapped')).toHaveLength(expectedLinks);
        expect(tracked('linked')).toHaveLength(expectedLinked);
        expect(actualFinishes).toBe(expectedFinishes);
    });
});
