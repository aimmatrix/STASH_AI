/**
 * __tests__/profileSignOutAnalytics.test.ts
 *
 * Profile sign-out and account deletion wipe AsyncStorage, which also destroys
 * any unsynced offline expenses (backlog B1). They are now measured, with no
 * change to what is cleared, the order, or the alerts (final_design.md §D.1):
 *   - `measureOfflineDiscard(...)` is started (never awaited) on the line
 *     immediately before each `await AsyncStorage.clear();`: its queue reads
 *     reach native AsyncStorage before the clear does;
 *   - nothing is awaited before the clear in `_doSignOut` (analytics never
 *     delays a sign-out);
 *   - `sign_out{surface, clears_local_data}` and the identity-reset cause note
 *     come first; `account_deletion_result` comes before the local cleanup.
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
    const lines = codeLines(body);

    it('starts measureOfflineDiscard on the line immediately before the clear, not awaited', () => {
        expect(lines.filter((l) => l === 'await AsyncStorage.clear();')).toHaveLength(1);
        expect(lineBefore(lines, 'await AsyncStorage.clear();')).toBe("safeEmit(() => measureOfflineDiscard('sign_out'));");
        expect(body).not.toMatch(/await[^\n;]*measureOfflineDiscard/);
    });

    it('awaits nothing before AsyncStorage.clear() (the sign-out is never delayed by analytics)', () => {
        const beforeClear = body.slice(0, body.indexOf('await AsyncStorage.clear();'));
        expect(beforeClear).not.toMatch(/\bawait\b/);
    });

    it('sends sign_out{surface, clears_local_data: true} and notes the reset cause first, all guarded', () => {
        const tryAt = lines.indexOf('try {');
        expect(lines[tryAt + 1]).toBe('safeEmit(() => Analytics.signOut({ surface, clears_local_data: true }));');
        expect(lines[tryAt + 2]).toBe("safeEmit(() => noteIdentityResetCause('user_sign_out'));");
    });

    it('keeps the product order: reset the Pro cache, clear, sign out, the same alerts', () => {
        const order = ['resetProSyncState();', 'await AsyncStorage.clear();', 'const { error } = await supabase.auth.signOut();'];
        const at = order.map((l) => lines.indexOf(l));
        expect(at.every((i) => i > -1)).toBe(true);
        expect([...at].sort((a, b) => a - b)).toEqual(at);
        expect(body).toContain("Alert.alert('Something went wrong', 'Sign out failed. Please try again.');");
        expect(body).toContain("Alert.alert('Error', 'An unexpected error occurred');");
    });

    it('the delete flow’s "sign out instead" passes its own surface', () => {
        expect(SRC).toContain("void _doSignOut('delete_save_step');");
        expect(SRC).toMatch(/onPress: \(\) => _doSignOut\(\),/);
        expect(SRC).toMatch(/const _doSignOut = async \(surface: 'profile' \| 'delete_save_step' = 'profile'\) =>/);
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
