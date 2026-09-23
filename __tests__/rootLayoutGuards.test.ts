/**
 * Root layout guards (UK activation W7, 2026-09-23).
 *
 * Source checks on app/_layout.tsx, which is too entangled with native modules
 * to render in jest, plus a behaviour test of the /log-today hand-off route.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { render, waitFor } from '@testing-library/react-native';
import LogTodayScreen from '../app/log-today';

// Every navigation call in order, e.g. ['replace', '/(tabs)'], ['push', ...], ['back'], ['quickAdd'].
const mockNav: unknown[][] = [];
let mockCanGoBack = false;
jest.mock('expo-router', () => ({
    router: {
        replace: (href: unknown) => { mockNav.push(['replace', href]); },
        push: (href: unknown) => { mockNav.push(['push', href]); },
        back: () => { mockNav.push(['back']); },
        canGoBack: () => mockCanGoBack,
    },
}));

jest.mock('../lib/quickExpenseEvents', () => ({
    requestQuickExpenseOpen: () => { mockNav.push(['quickAdd']); },
}));

const mockResolveLogTarget = jest.fn();
jest.mock('../lib/logEntryTarget', () => ({
    resolveLogTarget: (...args: unknown[]) => mockResolveLogTarget(...args),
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

    it('holds taps only while auth resolves, and routes them once a real user and the navigator are up', () => {
        expect(layout).toContain('const realUserId = userId && !userIsAnonymous ? userId : null;');
        expect(layout).toContain('const tapReadyUserId = isLoading ? null : realUserId;');
        expect(layout).toContain('const tapAuthPending = isLoading || sessionCheckTimedOut;');
        expect(layout).toContain('getUserId: () => tapReadyUserId,');
        expect(layout).toContain('isAuthPending: () => tapAuthPending,');
        // The flush effect must also run when auth settles signed out, so it can drop held taps.
        expect(layout).not.toMatch(/if \(!tapReadyUserId\) return;\s*if \(!tapHandlerRef\.current\)/);
    });

    it('keeps the Siri-Shortcut pickups in their own effect', () => {
        expect(depsOfEffectContaining("AsyncStorage.getItem('pending_quick_expense_open')"))
            .toBe('[openQuickExpense, openQuickSubscription]');
        expect(layout).toContain("AsyncStorage.getItem('pending_quick_subscription_open')");
    });

    it('routes "log today" through the log-entry target, never straight to the scanner', () => {
        expect(layout).not.toContain('navigateToScanExpenses');
        expect(layout).not.toMatch(/router\.push\('\/scan-expenses' as Href\)/);
        expect(layout).toContain("pushRoute('/scan-expenses?from=log' as Href, 'stashai:///scan-expenses?from=log')");
        expect(layout).toMatch(/if \(target === 'log'\) \{\s*return openLogEntry\(\);/);
        expect(layout).toContain('openLog: openLogEntry');
        expect(layout).toContain('Analytics.notificationOpened(p)');
        expect(layout).toContain("typeof Notifications.clearLastNotificationResponse === 'function'");
    });

    it('syncs the scan allowance and analytics traits once per real user, keyed on id and is_anonymous', () => {
        expect(depsOfEffectContaining('refreshScanAllowance(userId)')).toBe('[userId, userIsAnonymous]');
        expect(layout).toContain('syncAnalyticsTraits(userId)');
        expect(layout).toMatch(/if \(userIsAnonymous \|\| realUserSyncedForRef\.current === userId\) return;/);
    });

    it('gates the username form through shouldShowUsernameGate (D17), only after the server confirms the username', () => {
        expect(layout).toContain('isUsernameGateCandidate({ createdAt: user?.created_at, hasCompletedOnboarding, username })');
        expect(layout).toContain('const server = useServerUsername(candidate ? userId : null);');
        expect(layout).toMatch(/shouldShowUsernameGate\(\{[^}]*profileFieldsLoaded: server !== null,/);
        expect(layout).toContain(".from('profiles').select('username').eq('id', userId).maybeSingle()");
    });

    it('registers the log-today screen without a header', () => {
        expect(layout).toContain('<Stack.Screen name="log-today" options={{ headerShown: false }} />');
    });
});

describe('/log-today', () => {
    beforeEach(() => {
        mockNav.length = 0;
        mockCanGoBack = false;
        mockResolveLogTarget.mockReset();
    });

    const settle = () => new Promise((resolve) => setImmediate(resolve));

    it('warm: replaces itself with the scanner (from=log), keeping the screen underneath', async () => {
        mockAuth = { user: { id: 'u1' }, hasCompletedOnboarding: true };
        mockCanGoBack = true;
        mockResolveLogTarget.mockResolvedValue('scanner');
        render(React.createElement(LogTodayScreen));
        await waitFor(() => expect(mockNav).toEqual([['replace', '/scan-expenses?from=log']]));
        expect(mockResolveLogTarget).toHaveBeenCalledWith('u1');
    });

    it('cold deep link: puts Home underneath and pushes the scanner over it, so its back button works', async () => {
        mockAuth = { user: { id: 'u1' }, hasCompletedOnboarding: true };
        mockCanGoBack = false;
        mockResolveLogTarget.mockResolvedValue('scanner');
        render(React.createElement(LogTodayScreen));
        await waitFor(() => expect(mockNav).toEqual([
            ['replace', '/(tabs)'],
            ['push', '/scan-expenses?from=log'],
        ]));
    });

    it('warm: pops back to the screen underneath with quick add open (no second copy of the tabs)', async () => {
        mockAuth = { user: { id: 'u2' }, hasCompletedOnboarding: true };
        mockCanGoBack = true;
        mockResolveLogTarget.mockResolvedValue('quick_add');
        render(React.createElement(LogTodayScreen));
        await waitFor(() => expect(mockNav).toEqual([['back'], ['quickAdd']]));
    });

    it('cold deep link: lands on Home with quick add open', async () => {
        mockAuth = { user: { id: 'u2' }, hasCompletedOnboarding: true };
        mockCanGoBack = false;
        mockResolveLogTarget.mockResolvedValue('quick_add');
        render(React.createElement(LogTodayScreen));
        await waitFor(() => expect(mockNav).toEqual([['replace', '/(tabs)'], ['quickAdd']]));
    });

    it('still routes when the onboarding status stays unknown (profile read failed, nothing cached)', async () => {
        mockAuth = { user: { id: 'u3' }, hasCompletedOnboarding: null };
        mockResolveLogTarget.mockResolvedValue('quick_add');
        render(React.createElement(LogTodayScreen));
        await waitFor(() => expect(mockNav).toEqual([['replace', '/(tabs)'], ['quickAdd']]));
        expect(mockResolveLogTarget).toHaveBeenCalledWith('u3');
    });

    it.each([
        ['signed out', { user: null, hasCompletedOnboarding: null }],
        ['anonymous', { user: { id: 'anon', is_anonymous: true }, hasCompletedOnboarding: null }],
        ['not onboarded', { user: { id: 'u4' }, hasCompletedOnboarding: false }],
    ])('leaves a %s session to the route guard', async (_label, auth) => {
        mockAuth = auth as typeof mockAuth;
        render(React.createElement(LogTodayScreen));
        await settle();
        expect(mockResolveLogTarget).not.toHaveBeenCalled();
        expect(mockNav).toEqual([]);
    });

    it('does not navigate after it unmounts', async () => {
        mockAuth = { user: { id: 'u5' }, hasCompletedOnboarding: true };
        let resolve!: (t: string) => void;
        mockResolveLogTarget.mockReturnValue(new Promise((r) => { resolve = r; }));
        const view = render(React.createElement(LogTodayScreen));
        view.unmount();
        resolve('scanner');
        await settle();
        expect(mockNav).toEqual([]);
    });

    it('navigates once when an unknown onboarding status resolves to true mid-flight', async () => {
        mockAuth = { user: { id: 'u6' }, hasCompletedOnboarding: null };
        mockResolveLogTarget.mockResolvedValue('quick_add');
        const view = render(React.createElement(LogTodayScreen));
        mockAuth = { user: { id: 'u6' }, hasCompletedOnboarding: true };
        view.rerender(React.createElement(LogTodayScreen));
        await settle();
        expect(mockResolveLogTarget).toHaveBeenCalledTimes(1);
        expect(mockNav).toEqual([['replace', '/(tabs)'], ['quickAdd']]);
    });

    it('shows no text', () => {
        mockAuth = { user: null, hasCompletedOnboarding: null };
        mockResolveLogTarget.mockResolvedValue('quick_add');
        const view = render(React.createElement(LogTodayScreen));
        expect(view.toJSON()).not.toBeNull();
        const source = fs.readFileSync(path.join(__dirname, '..', 'app', 'log-today.tsx'), 'utf8');
        expect(source).not.toMatch(/<Text\b/);
    });
});
