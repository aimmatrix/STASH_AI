/**
 * __tests__/profileSignOutAnalytics.test.ts
 *
 * Profile sign-out and account deletion wipe AsyncStorage, which also destroys
 * any unsynced offline expenses (backlog B1). The wipe is measured, with the
 * analytics contract of final_design.md §D.1:
 *   - `measureOfflineDiscard(...)` is started (never awaited) on the line
 *     immediately before each `await AsyncStorage.clear();`: its queue reads
 *     reach native AsyncStorage before the clear does;
 *   - sign-out no longer clears first: Profile calls lib/safeSignOut.ts, which
 *     syncs, asks, signs out and only then clears (behaviour is covered in
 *     safeSignOut.test.ts), and routes through AuthContext.signOut, which sends
 *     `sign_out{surface, clears_local_data}` and notes the reset cause first;
 *   - `account_deletion_result` comes before the local cleanup.
 * The app screen is far too heavy to render here, so the order is pinned on the
 * source, and the event shape on the real builder.
 */
import fs from 'fs';
import path from 'path';

jest.mock('../lib/posthog', () => ({
    posthog: { capture: jest.fn(), identify: jest.fn(), reset: jest.fn(), screen: jest.fn() },
}));

import { Analytics } from '../lib/analytics';

const { posthog } = require('../lib/posthog') as { posthog: { capture: jest.Mock } };

const SRC = fs.readFileSync(path.join(__dirname, '..', 'app', '(tabs)', 'profile.tsx'), 'utf8');

/** The source of `const <name> = async (...) => { ... };`, by brace matching. */
function functionBody(name: string): string {
    const start = SRC.indexOf(`const ${name} = async`);
    expect(start).toBeGreaterThan(-1);
    const open = SRC.indexOf('{', SRC.indexOf('=>', start));
    let depth = 0;
    for (let i = open; i < SRC.length; i += 1) {
        if (SRC[i] === '{') depth += 1;
        else if (SRC[i] === '}') {
            depth -= 1;
            if (depth === 0) return SRC.slice(open, i + 1);
        }
    }
    throw new Error(`unbalanced body for ${name}`);
}

/** Trimmed, non-empty, non-comment lines. */
function codeLines(body: string): string[] {
    return body
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l !== '' && !l.startsWith('//'));
}

function lineBefore(lines: string[], target: string): string {
    const i = lines.indexOf(target);
    expect(i).toBeGreaterThan(0);
    return lines[i - 1];
}

describe('Profile sign-out (_doSignOut)', () => {
    const body = functionBody('_doSignOut');

    it('goes through the guarded sign-out and AuthContext.signOut, with its own surface', () => {
        expect(body).toContain('await guardedSignOut({');
        expect(body).toContain('signOut: () => signOut({ surface, clearsLocalData: true }),');
        expect(SRC).toContain("import { guardedSignOut } from '../../lib/safeSignOut';");
        expect(SRC).toMatch(/const \{[^}]*\bsignOut\b[^}]*\} = useAuth\(\);/);
    });

    it('never clears storage or signs out of Supabase itself any more', () => {
        expect(body).not.toContain('AsyncStorage.clear');
        expect(body).not.toContain('supabase.auth.signOut');
        expect(body).not.toContain('measureOfflineDiscard');
    });

    it('keeps the same alerts, and stays on the screen unless the sign-out happened', () => {
        expect(body).toContain("Alert.alert('Something went wrong', 'Sign out failed. Please try again.');");
        expect(body).toContain("Alert.alert('Error', 'An unexpected error occurred');");
        expect(body).toContain("if (outcome !== 'signed_out') setLoggingOut(false);");
    });

    it('the delete flow’s "sign out instead" passes its own surface', () => {
        expect(SRC).toContain("void _doSignOut('delete_save_step');");
        expect(SRC).toMatch(/onPress: \(\) => _doSignOut\(\),/);
        expect(SRC).toMatch(/const _doSignOut = async \(surface: 'profile' \| 'delete_save_step' = 'profile'\) =>/);
    });
});

describe('lib/safeSignOut.ts (the clear)', () => {
    const GUARD = fs.readFileSync(path.join(__dirname, '..', 'lib', 'safeSignOut.ts'), 'utf8');
    const start = GUARD.indexOf('export async function guardedSignOut');
    const lines = codeLines(GUARD.slice(start));

    it('starts measureOfflineDiscard on the line immediately before the clear, not awaited', () => {
        expect(lines.filter((l) => l === 'await AsyncStorage.clear().catch(() => {});')).toHaveLength(1);
        expect(lineBefore(lines, 'await AsyncStorage.clear().catch(() => {});')).toBe("safeEmit(() => measureOfflineDiscard('sign_out'));");
        expect(GUARD).not.toMatch(/await[^\n;]*measureOfflineDiscard/);
    });

    it('signs out first and clears only after a successful sign-out', () => {
        const order = ['const result = await deps.signOut();', 'if (result?.error) return \'failed\';', 'await AsyncStorage.clear().catch(() => {});'];
        const at = order.map((l) => lines.indexOf(l));
        expect(at.every((i) => i > -1)).toBe(true);
        expect([...at].sort((a, b) => a - b)).toEqual(at);
    });
});

describe('AuthContext.signOut (analytics, RevenueCat, notifications)', () => {
    const AUTH = fs.readFileSync(path.join(__dirname, '..', 'context', 'AuthContext.tsx'), 'utf8');
    const at = AUTH.indexOf('const signOut = useCallback(async');
    const body = AUTH.slice(at, AUTH.indexOf('}, []);', at));

    it('sends sign_out{surface, clears_local_data} and notes the reset cause first', () => {
        expect(body.indexOf('Analytics.signOut({')).toBeGreaterThan(-1);
        expect(body).toContain("surface: opts?.surface ?? 'username_gate',");
        expect(body).toContain('clears_local_data: opts?.clearsLocalData ?? false,');
        expect(body.indexOf("noteIdentityResetCause('user_sign_out');")).toBeGreaterThan(body.indexOf('Analytics.signOut({'));
        expect(body.indexOf('Analytics.signOut({')).toBeLessThan(body.indexOf('cancelAllScheduledNotificationsAsync'));
    });

    it('logs out of RevenueCat, cancels notifications, then signs out with the offline fallback', () => {
        const order = ['cancelAllScheduledNotificationsAsync', 'logOutRevenueCat()', 'return signOutWithLocalFallback();'];
        const idx = order.map((l) => body.indexOf(l));
        expect(idx.every((i) => i > -1)).toBe(true);
        expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    });
});

describe('Account deletion', () => {
    it('finalizeLocalCleanup starts measureOfflineDiscard on the line immediately before its clear', () => {
        const lines = codeLines(functionBody('finalizeLocalCleanup'));
        expect(lineBefore(lines, 'await AsyncStorage.clear();')).toBe("safeEmit(() => measureOfflineDiscard('account_delete'));");
        expect(lines.indexOf('resetProSyncState();')).toBeLessThan(lines.indexOf('await AsyncStorage.clear();'));
    });

    it('account_deletion_result (and the cause note) come before every local cleanup', () => {
        const lines = codeLines(functionBody('performAccountDeletion'));
        const cleanups = lines.map((l, i) => (l === 'await finalizeLocalCleanup();' ? i : -1)).filter((i) => i > -1);
        expect(cleanups).toHaveLength(2);
        expect(lines[cleanups[0] - 2]).toBe("safeEmit(() => Analytics.accountDeletionResult({ outcome: 'deleted' }));");
        expect(lines[cleanups[0] - 1]).toBe("safeEmit(() => noteIdentityResetCause('account_deleted'));");
        expect(lines[cleanups[1] - 2]).toBe("safeEmit(() => Analytics.accountDeletionResult({ outcome: 'unconfirmed_timeout' }));");
        expect(lines[cleanups[1] - 1]).toBe("safeEmit(() => noteIdentityResetCause('account_deleted'));");
    });

    it('a failed deletion sends the closed error code of the parsed error, never its message', () => {
        const body = functionBody('performAccountDeletion');
        const failed = body.match(/Analytics\.accountDeletionResult\(\{ outcome: 'failed', \.\.\.errorCode\(parsedError\) \}\)/g) ?? [];
        expect(failed).toHaveLength(2);
        expect(body).not.toMatch(/accountDeletionResult\([^)]*message/);
    });
});

describe('the sign_out event itself', () => {
    beforeEach(() => posthog.capture.mockClear());

    it('Analytics.signOut({ surface: "profile", clears_local_data: true }) captures exactly those props', () => {
        Analytics.signOut({ surface: 'profile', clears_local_data: true });
        expect(posthog.capture).toHaveBeenCalledTimes(1);
        const [event, props] = posthog.capture.mock.calls[0] as [string, Record<string, unknown>];
        const { feature: _f, feature_area: _a, ...own } = props;
        expect(event).toBe('sign_out');
        expect(own).toEqual({ surface: 'profile', clears_local_data: true });
    });

    it('the delete flow surface', () => {
        Analytics.signOut({ surface: 'delete_save_step', clears_local_data: true });
        const [, props] = posthog.capture.mock.calls[0] as [string, Record<string, unknown>];
        expect(props).toMatchObject({ surface: 'delete_save_step', clears_local_data: true });
        expect(props).not.toHaveProperty('policy_edits');
    });
});
