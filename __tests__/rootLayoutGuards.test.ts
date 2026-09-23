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

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ router: { replace: (...args: unknown[]) => mockReplace(...args) } }));

const mockRequestQuickExpenseOpen = jest.fn();
jest.mock('../lib/quickExpenseEvents', () => ({
    requestQuickExpenseOpen: () => mockRequestQuickExpenseOpen(),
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
        expect(depsOfEffectContaining('tapHandlerRef.current.flush()')).toBe('[tapReadyUserId]');
        expect(layout).toContain('createResponseHandler(forwardTapDeps(tapDepsRef))');
    });

    it('holds taps until a real user is signed in and the navigator is mounted', () => {
        expect(layout).toContain('const realUserId = userId && !userIsAnonymous ? userId : null;');
        expect(layout).toContain('const tapReadyUserId = isLoading ? null : realUserId;');
        expect(layout).toContain('getUserId: () => tapReadyUserId,');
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

    it('gates the username form through shouldShowUsernameGate (D17)', () => {
        expect(layout).toContain('shouldShowUsernameGate({ createdAt: user.created_at, hasCompletedOnboarding, username })');
    });

    it('registers the log-today screen without a header', () => {
        expect(layout).toContain('<Stack.Screen name="log-today" options={{ headerShown: false }} />');
    });
});

describe('/log-today', () => {
    beforeEach(() => {
        mockReplace.mockReset();
        mockRequestQuickExpenseOpen.mockReset();
        mockResolveLogTarget.mockReset();
    });

    it('sends a Pro or free-scan user to the scanner with from=log', async () => {
        mockAuth = { user: { id: 'u1' }, hasCompletedOnboarding: true };
        mockResolveLogTarget.mockResolvedValue('scanner');
        render(React.createElement(LogTodayScreen));
        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/scan-expenses?from=log'));
        expect(mockResolveLogTarget).toHaveBeenCalledWith('u1');
        expect(mockRequestQuickExpenseOpen).not.toHaveBeenCalled();
    });

    it('sends everyone else Home with quick add open', async () => {
        mockAuth = { user: { id: 'u2' }, hasCompletedOnboarding: true };
        mockResolveLogTarget.mockResolvedValue('quick_add');
        render(React.createElement(LogTodayScreen));
        await waitFor(() => expect(mockRequestQuickExpenseOpen).toHaveBeenCalledTimes(1));
        expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
    });

    it.each([
        ['signed out', { user: null, hasCompletedOnboarding: null }],
        ['anonymous', { user: { id: 'anon', is_anonymous: true }, hasCompletedOnboarding: null }],
        ['profile loading', { user: { id: 'u3' }, hasCompletedOnboarding: null }],
        ['not onboarded', { user: { id: 'u4' }, hasCompletedOnboarding: false }],
    ])('leaves a %s session to the route guard', async (_label, auth) => {
        mockAuth = auth as typeof mockAuth;
        render(React.createElement(LogTodayScreen));
        await new Promise((resolve) => setImmediate(resolve));
        expect(mockResolveLogTarget).not.toHaveBeenCalled();
        expect(mockReplace).not.toHaveBeenCalled();
    });

    it('does not replace the screen after it unmounts', async () => {
        mockAuth = { user: { id: 'u5' }, hasCompletedOnboarding: true };
        let resolve!: (t: string) => void;
        mockResolveLogTarget.mockReturnValue(new Promise((r) => { resolve = r; }));
        const view = render(React.createElement(LogTodayScreen));
        view.unmount();
        resolve('scanner');
        await new Promise((r) => setImmediate(r));
        expect(mockReplace).not.toHaveBeenCalled();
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
