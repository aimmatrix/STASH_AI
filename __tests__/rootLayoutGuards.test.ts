/**
 * Root layout guards (UK activation W7, 2026-09-23).
 *
 * Source checks on app/_layout.tsx, which is too entangled with native modules
 * to render whole in jest; a render test of its vault-gated sheet host (loaded
 * with every other import stubbed); and a behaviour test of the /log-today
 * hand-off route.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { render, waitFor } from '@testing-library/react-native';
import LogTodayScreen from '../app/log-today';

// Every navigation call in order, e.g. ['dismissTo', '/(tabs)'], ['push', ...], ['checkIn', 'link'].
const mockNav: unknown[][] = [];
jest.mock('expo-router', () => ({
    router: {
        dismissTo: (href: unknown) => { mockNav.push(['dismissTo', href]); },
        replace: (href: unknown) => { mockNav.push(['replace', href]); },
        push: (href: unknown) => { mockNav.push(['push', href]); },
        back: () => { mockNav.push(['back']); },
        canGoBack: () => true,
    },
}));

jest.mock('../lib/quickExpenseEvents', () => ({
    requestQuickExpenseOpen: () => { mockNav.push(['quickAdd']); },
}));

jest.mock('../lib/balanceCheckInEvents', () => ({
    requestBalanceCheckInOpen: (source: unknown) => { mockNav.push(['checkIn', source]); },
    clearBalanceCheckInOpenRequest: () => {},
    subscribeToBalanceCheckInRequests: () => () => {},
}));

let mockAuth: { user: { id: string; is_anonymous?: boolean } | null; hasCompletedOnboarding: boolean | null } = {
    user: null,
    hasCompletedOnboarding: null,
};
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));

const layout = fs.readFileSync(path.join(__dirname, '..', 'app', '_layout.tsx'), 'utf8');

/** The dependency list that closes the effect containing `marker`. */
function depsOfEffectContaining(marker: string): string {
    const at = layout.indexOf(marker);
    expect(at).toBeGreaterThan(-1);
    const close = layout.slice(at).match(/\n {2}\}, (\[[^\]]*\])\);/);
    expect(close).not.toBeNull();
    return close![1];
}

describe('app/_layout.tsx guards', () => {
    it('mounts the feedback prompt host once, next to the expense toast', () => {
        expect(layout).toContain("import { FeedbackPromptHost } from '../components/FeedbackPromptCard';");
        expect(layout).toMatch(/<ExpenseLoggedToast \/>\s*<FeedbackPromptHost \/>/);
        expect(layout.match(/<FeedbackPromptHost \/>/g)).toHaveLength(1);
    });

    it('asks for the expense-journey recovery from the signed-in user effect (behaviour: recoverExpenseJourneysOnce below)', () => {
        expect(layout).toContain('recoverExpenseJourneysOnce(user, journeysRecoveredForRef);');
        expect(layout).not.toMatch(/await recoverInterruptedExpenseJourneys/);
    });

    it('only vaults a real (non-anonymous) account, so the scan session never remounts the navigator', () => {
        expect(layout).toMatch(/const vaulted = !!user && user\.is_anonymous !== true;\s*if \(vaulted\)/);
        expect(layout).not.toMatch(/if \(user\) \{\s*return \(\s*<BiometricVault/);
    });

    it('no longer drops cold-start taps older than 30 seconds', () => {
        expect(layout).not.toMatch(/ageMs\s*>\s*30000/);
        expect(layout).not.toContain('ignore stale responses');
    });

    it('registers the tap listener once ([] deps) and flushes queued taps when a user is ready', () => {
        expect(depsOfEffectContaining('addNotificationResponseReceivedListener(')).toBe('[]');
        expect(depsOfEffectContaining('getLastNotificationResponseAsync()')).toBe('[]');
        expect(depsOfEffectContaining('tapHandlerRef.current.flush()')).toBe('[tapReadyUserId, tapAuthPending]');
        expect(layout).toContain('createResponseHandler(forwardTapDeps(tapDepsRef))');
    });

    it('routes held taps once a real user and the navigator are up; only the launch restore counts as pending', () => {
        expect(layout).toContain('const realUserId = userId && !userIsAnonymous ? userId : null;');
        expect(layout).toContain('const tapReadyUserId = isLoading ? null : realUserId;');
        // A timed-out restore is settled, not pending: held server pushes are dropped then.
        expect(layout).toContain('const tapAuthPending = isLoading;');
        expect(layout).not.toContain('sessionCheckTimedOut');
        expect(layout).toContain('getUserId: () => tapReadyUserId,');
        expect(layout).toContain('isAuthPending: () => tapAuthPending,');
        // The flush effect must also run when auth settles signed out, so it can drop held server pushes.
        expect(layout).not.toMatch(/if \(!tapReadyUserId\) return;\s*if \(!tapHandlerRef\.current\)/);
    });

    it('keeps the Siri-Shortcut pickups in their own effect', () => {
        expect(depsOfEffectContaining("AsyncStorage.getItem('pending_quick_expense_open')"))
            .toBe('[openQuickExpense, openQuickSubscription]');
        expect(layout).toContain("AsyncStorage.getItem('pending_quick_subscription_open')");
    });

    it('routes "log today" to the balance check-in, never to the scanner or a paywall', () => {
        expect(layout).not.toContain('navigateToScanExpenses');
        expect(layout).not.toMatch(/router\.push\('\/scan-expenses' as Href\)/);
        expect(layout).not.toContain('scan-expenses?from=log');
        expect(layout).toMatch(/async function openLogEntry\(\)[^{]*\{\s*requestBalanceCheckInOpen\('reminder'\);\s*return 'check_in';/);
        expect(layout).toContain('subscribeToBalanceCheckInRequests(openBalanceCheckIn)');
        expect(layout).toMatch(/if \(target === 'log'\) \{\s*return openLogEntry\(\);/);
        expect(layout).toContain('openLog: openLogEntry');
        expect(layout).toContain('Analytics.notificationOpened(p)');
        expect(layout).toContain("typeof Notifications.clearLastNotificationResponse === 'function'");
    });

    it('syncs the scan allowance and analytics traits once per real user, keyed on id and is_anonymous', () => {
        expect(depsOfEffectContaining('refreshScanAllowance(userId)')).toBe('[userId, userIsAnonymous]');
        expect(layout).toContain('syncAnalyticsTraits(userId)');
        // Nothing (timezone included) is written for the anonymous scan session.
        expect(layout).toMatch(/if \(!userId \|\| userIsAnonymous\) return;\s*if \(timezoneSyncedForRef\.current !== userId\)/);
        expect(layout).toMatch(/if \(realUserSyncedForRef\.current === userId\) return;/);
    });

    it('gates the username form through shouldShowUsernameGate (D17), only after the server confirms the username', () => {
        const host = fs.readFileSync(path.join(__dirname, '..', 'components', 'UsernameGateHost.tsx'), 'utf8');
        expect(host).toContain('shouldShowUsernameGate({ createdAt: user?.created_at, hasCompletedOnboarding, username })');
        expect(host).toContain('const server = useServerUsername(gated ? userId : null);');
        expect(host).toContain('return usernameGatePhase({ gated, server });');
        expect(host).toContain(".from('profiles').select('username').eq('id', userId).maybeSingle()");
        // The gate shows only for phase 'show'; the native Pro welcome waits for
        // 'off', so the two can never be presented together (2026-09-30).
        expect(host).toContain("visible={splashDone && phase === 'show'}");
        expect(host).toContain("<ProWelcomeHost enabled={splashDone && phase === 'off'} />");
        // The root mounts both through the one component, and owns neither directly.
        expect(layout).toContain('<LaunchTakeovers splashDone={!showSplash} />');
        expect(layout).not.toContain('<ProWelcomeHost');
        expect(layout).not.toContain('UsernameGateMount');
    });

    it('draws quick add and quick subscription only while the vault is unlocked', () => {
        // One mount each, inside the gated host.
        expect(layout.match(/<QuickExpenseModal\b/g)).toHaveLength(1);
        expect(layout.match(/<QuickSubscriptionModal\b/g)).toHaveLength(1);
        // Locked = suspended (hidden), never visible=false: that would reset the draft.
        expect(layout).toContain('<QuickExpenseModal visible={quickExpenseVisible} suspended={!unlocked}');
        expect(layout).toContain('<QuickSubscriptionModal visible={quickSubscriptionVisible} suspended={!unlocked}');
        expect(layout).toContain('const unlocked = useVaultUnlocked();');
        // The host reads the vault's context, so it must render inside <BiometricVault>.
        expect(layout).toMatch(/const modal = \(\s*<>\s*<VaultGatedEntryModals\b/);
        expect(layout).toMatch(/<BiometricVault [^>]*>\s*\{content\}\s*\{modal\}\s*<\/BiometricVault>/);
    });

    it('registers the log-today screen without a header', () => {
        expect(layout).toContain('<Stack.Screen name="log-today" options={{ headerShown: false }} />');
    });
});

describe('screen tracking on return from the background (retention plan M5)', () => {
    it('re-sends the current screen only on background -> active, never from inactive', () => {
        expect(layout).toContain("const cameBack = lastAppState.current === 'background' && next === 'active';");
        expect(layout).toContain('trackScreen(previousPathname.current, { previous_screen: null, resumed: true });');
    });

    it('screen() marks a resumed view without leaking params', () => {
        const analytics = fs.readFileSync(path.join(__dirname, '..', 'lib', 'analytics.ts'), 'utf8');
        expect(analytics).toContain('...(options?.resumed ? { resumed: true } : {}),');
    });
});

describe('/log-today', () => {
    beforeEach(() => {
        mockNav.length = 0;
    });

    const settle = () => new Promise((resolve) => setImmediate(resolve));

    it('goes Home first, then opens the balance check-in', async () => {
        mockAuth = { user: { id: 'u1' }, hasCompletedOnboarding: true };
        render(React.createElement(LogTodayScreen));
        await waitFor(() => expect(mockNav).toEqual([['dismissTo', '/(tabs)'], ['checkIn', 'link']]));
    });

    it('never replaces itself with the tabs (a warm link would mount a second copy of them)', () => {
        const source = fs.readFileSync(path.join(__dirname, '..', 'app', 'log-today.tsx'), 'utf8');
        expect(source).not.toMatch(/router\.replace\(/);
        expect(source).toContain('router.dismissTo(HOME);');
    });

    it('still routes when the onboarding status stays unknown (profile read failed, nothing cached)', async () => {
        mockAuth = { user: { id: 'u3' }, hasCompletedOnboarding: null };
        render(React.createElement(LogTodayScreen));
        await waitFor(() => expect(mockNav).toEqual([['dismissTo', '/(tabs)'], ['checkIn', 'link']]));
    });

    it.each([
        ['signed out', { user: null, hasCompletedOnboarding: null }],
        ['anonymous', { user: { id: 'anon', is_anonymous: true }, hasCompletedOnboarding: null }],
        ['not onboarded', { user: { id: 'u4' }, hasCompletedOnboarding: false }],
    ])('leaves a %s session to the route guard', async (_label, auth) => {
        mockAuth = auth as typeof mockAuth;
        render(React.createElement(LogTodayScreen));
        await settle();
        expect(mockNav).toEqual([]);
    });

    it('navigates once when an unknown onboarding status resolves to true mid-flight', async () => {
        mockAuth = { user: { id: 'u6' }, hasCompletedOnboarding: null };
        const view = render(React.createElement(LogTodayScreen));
        mockAuth = { user: { id: 'u6' }, hasCompletedOnboarding: true };
        view.rerender(React.createElement(LogTodayScreen));
        await settle();
        expect(mockNav).toEqual([['dismissTo', '/(tabs)'], ['checkIn', 'link']]);
    });

    it('shows no text', () => {
        mockAuth = { user: null, hasCompletedOnboarding: null };
        const view = render(React.createElement(LogTodayScreen));
        expect(view.toJSON()).not.toBeNull();
        const source = fs.readFileSync(path.join(__dirname, '..', 'app', 'log-today.tsx'), 'utf8');
        expect(source).not.toMatch(/<Text\b/);
    });
});

describe('VaultGatedEntryModals: no quick add over the vault lock card', () => {
    type HostProps = {
        quickExpenseVisible: boolean;
        quickSubscriptionVisible: boolean;
        balanceCheckInSource?: 'plan_card' | 'reminder' | 'link' | null;
        onCloseQuickExpense: () => void;
        onCloseQuickSubscription: () => void;
    };
    const mockVault = { unlocked: false };
    const mockSheetProps: Record<string, { visible: boolean; suspended?: boolean }> = {};
    const mockRecover = jest.fn();
    let Host: React.ComponentType<HostProps>;
    let recoverOnce: (user: { id: string; is_anonymous?: boolean } | null, ref: { current: string | null }) => void;

    beforeAll(() => {
        // app/_layout.tsx imports ~60 native-heavy modules. Stub every one of
        // them (module load only: nothing but the host renders), keep react and
        // react-native real, and control the vault flag and the two sheets.
        const keep = new Set([
            'react',
            'react-native',
            // Already mocked for the /log-today tests above.
            'expo-router',
            '../context/AuthContext',
            '../lib/quickExpenseEvents',
            '../lib/balanceCheckInEvents',
        ]);
        const controlled = new Set([
            '../components/BiometricVault',
            '../components/QuickExpenseModal',
            '../components/QuickSubscriptionModal',
            '../components/BalanceCheckInModal',
            '../components/FeedbackPromptCard',
            '../lib/expenseJourney',
        ]);
        const stubFn = () => null;
        const stubModule = () => new Proxy({ __esModule: true } as Record<string | symbol, unknown>, {
            get: (target, key) => (key in target ? target[key] : stubFn),
        });
        const specs = new Set(Array.from(layout.matchAll(/(?:from\s+|^import\s+)['"]([^'"]+)['"]/gm), (m) => m[1]));
        expect(specs.size).toBeGreaterThan(40);
        for (const spec of specs) {
            if (keep.has(spec) || controlled.has(spec)) continue;
            const target = spec.startsWith('@/') ? `../${spec.slice(2)}` : spec.startsWith('./') ? `../app/${spec.slice(2)}` : spec;
            jest.doMock(target, stubModule);
        }
        jest.doMock('../components/BiometricVault', () => ({
            BiometricVault: () => null,
            useVaultUnlocked: () => mockVault.unlocked,
        }));
        const sheet = (testID: string) => ({ visible, suspended }: { visible: boolean; suspended?: boolean }) => {
            const R = jest.requireActual<typeof import('react')>('react');
            const { View } = jest.requireActual<typeof import('react-native')>('react-native');
            mockSheetProps[testID] = { visible, suspended };
            return visible && !suspended ? R.createElement(View, { testID }) : null;
        };
        jest.doMock('../components/QuickExpenseModal', () => ({ QuickExpenseModal: sheet('quick-expense-overlay') }));
        jest.doMock('../components/QuickSubscriptionModal', () => ({ QuickSubscriptionModal: sheet('quick-subscription-overlay') }));
        jest.doMock('../components/BalanceCheckInModal', () => ({ BalanceCheckInModal: sheet('balance-checkin-overlay') }));
        // Virtual: the feedback card (package F) may not exist in every checkout this runs in.
        jest.doMock('../components/FeedbackPromptCard', () => ({ FeedbackPromptHost: () => null }), { virtual: true });
        jest.doMock('../lib/expenseJourney', () => ({
            recoverInterruptedExpenseJourneys: (...a: unknown[]) => mockRecover(...a),
        }));
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const root = require('../app/_layout');
        Host = root.VaultGatedEntryModals;
        recoverOnce = root.recoverExpenseJourneysOnce;
        expect(typeof Host).toBe('function');
        expect(typeof recoverOnce).toBe('function');
    });

    describe('recoverExpenseJourneysOnce (analytics)', () => {
        beforeEach(() => {
            mockRecover.mockReset();
            // Recovery waits on the SDK: it must never be awaited by the effect.
            mockRecover.mockReturnValue(new Promise(() => {}));
        });

        it('runs once per real account per launch, never for the anonymous scan session', () => {
            const ref = { current: null as string | null };
            recoverOnce(null, ref);
            recoverOnce({ id: 'anon', is_anonymous: true }, ref);
            expect(mockRecover).not.toHaveBeenCalled();
            // The anonymous session keeps its id when it becomes a real account.
            recoverOnce({ id: 'anon', is_anonymous: false }, ref);
            expect(mockRecover.mock.calls).toEqual([['anon']]);
            // A token refresh hands the same user back: nothing more.
            recoverOnce({ id: 'anon' }, ref);
            // Another account signing in on the same launch gets its own pass.
            recoverOnce({ id: 'u2' }, ref);
            expect(mockRecover.mock.calls).toEqual([['anon'], ['u2']]);
        });

        it('returns at once (never awaited) and a throwing recovery never reaches the offline sync', () => {
            expect(recoverOnce({ id: 'u1' }, { current: null })).toBeUndefined();
            expect(mockRecover).toHaveBeenCalledWith('u1');
            mockRecover.mockImplementation(() => { throw new Error('storage'); });
            expect(() => recoverOnce({ id: 'u3' }, { current: null })).not.toThrow();
        });
    });

    const props = (overrides: Partial<HostProps> = {}): HostProps => ({
        quickExpenseVisible: true,
        quickSubscriptionVisible: false,
        onCloseQuickExpense: jest.fn(),
        onCloseQuickSubscription: jest.fn(),
        ...overrides,
    });

    it('holds a quick-add request while locked and opens it as soon as the vault unlocks', () => {
        mockVault.unlocked = false;
        const view = render(React.createElement(Host, props()));
        expect(view.queryByTestId('quick-expense-overlay')).toBeNull();

        mockVault.unlocked = true;
        view.rerender(React.createElement(Host, props()));
        expect(view.getByTestId('quick-expense-overlay')).toBeTruthy();
    });

    it('hides an open sheet again when the vault re-locks (app backgrounded)', () => {
        mockVault.unlocked = true;
        const view = render(React.createElement(Host, props({ quickSubscriptionVisible: true })));
        expect(view.getByTestId('quick-expense-overlay')).toBeTruthy();
        expect(view.getByTestId('quick-subscription-overlay')).toBeTruthy();

        mockVault.unlocked = false;
        view.rerender(React.createElement(Host, props({ quickSubscriptionVisible: true })));
        expect(view.queryByTestId('quick-expense-overlay')).toBeNull();
        expect(view.queryByTestId('quick-subscription-overlay')).toBeNull();
        // Suspended, not closed: `visible` (the open request, which resets the
        // form when it turns true) never flips, so the typed draft survives.
        expect(mockSheetProps['quick-expense-overlay']).toEqual({ visible: true, suspended: true });
        expect(mockSheetProps['quick-subscription-overlay']).toEqual({ visible: true, suspended: true });

        mockVault.unlocked = true;
        view.rerender(React.createElement(Host, props({ quickSubscriptionVisible: true })));
        expect(view.getByTestId('quick-expense-overlay')).toBeTruthy();
        expect(mockSheetProps['quick-expense-overlay']).toEqual({ visible: true, suspended: false });
    });

    it('shows nothing that was not requested', () => {
        mockVault.unlocked = true;
        const view = render(React.createElement(Host, props({ quickExpenseVisible: false })));
        expect(view.queryByTestId('quick-expense-overlay')).toBeNull();
        expect(view.queryByTestId('quick-subscription-overlay')).toBeNull();
        expect(view.queryByTestId('balance-checkin-overlay')).toBeNull();
    });

    it('holds a reminder-tap check-in behind the vault lock and opens it on unlock', () => {
        mockVault.unlocked = false;
        const view = render(React.createElement(Host, props({ quickExpenseVisible: false, balanceCheckInSource: 'reminder' })));
        expect(view.queryByTestId('balance-checkin-overlay')).toBeNull();
        expect(mockSheetProps['balance-checkin-overlay']).toEqual({ visible: true, suspended: true });

        mockVault.unlocked = true;
        view.rerender(React.createElement(Host, props({ quickExpenseVisible: false, balanceCheckInSource: 'reminder' })));
        expect(view.getByTestId('balance-checkin-overlay')).toBeTruthy();
    });
});
