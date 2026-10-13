/**
 * __tests__/safeSignOut.test.ts
 *
 * Profile sign-out must not destroy expenses the user saved offline
 * (lib/safeSignOut.ts, backlog B1/B10):
 *   - queue empty: signs out, no prompt
 *   - queue synced by the pre-sign-out flush: no prompt
 *   - rows remain: the prompt names the count; "Keep me signed in" clears and
 *     signs out nothing; "Sign out anyway" signs out, then clears
 *   - sign-out failure (offline): storage is NOT wiped
 * and the analytics contract: `measureOfflineDiscard('sign_out')` starts right
 * before the clear, after the sign-out, and is never awaited.
 */

const mockClear = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: { clear: (...a: unknown[]) => mockClear(...a), getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() },
}));

const mockFlush = jest.fn();
const mockPending = jest.fn();
const mockParked = jest.fn();
const mockMeasure = jest.fn();
jest.mock('../lib/offlineQueue', () => ({
    flushQueueSafe: (...a: unknown[]) => mockFlush(...a),
    countUnsyncedForUser: async () => (await mockPending()) + (await mockParked()),
    waitForLiveSaves: async () => true,
    beginSignOut: () => {},
    measureOfflineDiscard: (...a: unknown[]) => mockMeasure(...a),
}));
jest.mock('../lib/supabase', () => ({ supabase: { __client: true } }));

import { Alert } from 'react-native';
import { confirmDiscardUnsynced, countUnsyncedExpenses, guardedSignOut } from '../lib/safeSignOut';

type Button = { text: string; style?: string; onPress?: () => void };
const alertSpy = jest.spyOn(Alert, 'alert');

/** Make the next Alert behave as if the user tapped the button labelled `label`. */
function tap(label: string) {
    alertSpy.mockImplementationOnce(((_t: string, _m: string, buttons: Button[]) => {
        buttons.find((b) => b.text === label)?.onPress?.();
    }) as never);
}

let queued = 0;
let parked = 0;
let calls: string[];

beforeEach(() => {
    jest.clearAllMocks();
    queued = 0;
    parked = 0;
    calls = [];
    mockPending.mockImplementation(() => Promise.resolve(queued));
    mockParked.mockImplementation(() => Promise.resolve(parked));
    mockFlush.mockImplementation(() => Promise.resolve({ synced: 0, failed: 0, parked: 0, started: true }));
    mockClear.mockImplementation(() => { calls.push('clear'); return Promise.resolve(); });
    mockMeasure.mockImplementation(() => { calls.push('measure'); });
    alertSpy.mockImplementation((() => {}) as never);
});

const okSignOut = () => jest.fn(() => { calls.push('signOut'); return Promise.resolve({ error: null }); });

describe('queue empty', () => {
    it('signs out with no prompt, then clears', async () => {
        const signOut = okSignOut();
        await expect(guardedSignOut({ signOut })).resolves.toBe('signed_out');
        expect(alertSpy).not.toHaveBeenCalled();
        expect(calls).toEqual(['signOut', 'measure', 'clear']);
    });
});

describe('queue synced by the flush', () => {
    it('does not prompt, and the flush is an immediate user-style attempt', async () => {
        queued = 2;
        mockFlush.mockImplementation(() => { queued = 0; return Promise.resolve({ synced: 2, failed: 0, parked: 0, started: true }); });
        const signOut = okSignOut();
        await expect(guardedSignOut({ signOut })).resolves.toBe('signed_out');
        expect(mockFlush).toHaveBeenCalledTimes(1);
        expect(mockFlush.mock.calls[0][2]).toEqual({ ignoreBackoff: true, trigger: 'user' });
        expect(alertSpy).not.toHaveBeenCalled();
        expect(calls).toEqual(['signOut', 'measure', 'clear']);
    });

    it('waits for a sync that already holds the lock, inside the same budget', async () => {
        queued = 1;
        mockFlush.mockImplementation(() => {
            setTimeout(() => { queued = 0; }, 30);
            return Promise.resolve({ synced: 0, failed: 0, parked: 0, started: false });
        });
        await expect(guardedSignOut({ signOut: okSignOut(), flushTimeoutMs: 2000 })).resolves.toBe('signed_out');
        expect(alertSpy).not.toHaveBeenCalled();
    });
});

describe('rows remain after the flush', () => {
    beforeEach(() => { queued = 2; });

    it('names the count and offers Keep me signed in (primary) and Sign out anyway (destructive)', async () => {
        tap('Keep me signed in');
        await guardedSignOut({ signOut: okSignOut() });
        expect(alertSpy).toHaveBeenCalledTimes(1);
        const [title, message, buttons, options] = alertSpy.mock.calls[0] as unknown as [string, string, Button[], { cancelable: boolean }];
        expect(title).toBe('Not synced yet');
        expect(message).toBe("2 expenses haven't synced yet. Sign out anyway and lose them?");
        expect(buttons.map((b) => [b.text, b.style])).toEqual([
            ['Keep me signed in', 'cancel'],
            ['Sign out anyway', 'destructive'],
        ]);
        expect(options.cancelable).toBe(true);
    });

    it('Keep me signed in clears nothing and signs nothing out', async () => {
        tap('Keep me signed in');
        const signOut = okSignOut();
        await expect(guardedSignOut({ signOut })).resolves.toBe('kept');
        expect(signOut).not.toHaveBeenCalled();
        expect(mockClear).not.toHaveBeenCalled();
        expect(mockMeasure).not.toHaveBeenCalled();
    });

    it('dismissing the dialog is the same as keeping the user signed in', async () => {
        alertSpy.mockImplementationOnce(((_t: string, _m: string, _b: Button[], opts: { onDismiss?: () => void }) => {
            opts.onDismiss?.();
        }) as never);
        const signOut = okSignOut();
        await expect(guardedSignOut({ signOut })).resolves.toBe('kept');
        expect(signOut).not.toHaveBeenCalled();
        expect(mockClear).not.toHaveBeenCalled();
    });

    it('Sign out anyway signs out first, then measures (not awaited), then clears', async () => {
        tap('Sign out anyway');
        const signOut = okSignOut();
        await expect(guardedSignOut({ signOut })).resolves.toBe('signed_out');
        expect(calls).toEqual(['signOut', 'measure', 'clear']);
        expect(mockMeasure).toHaveBeenCalledWith('sign_out');
    });

    it('counts parked (dead letter) rows too, and uses the singular copy for one', async () => {
        queued = 0;
        parked = 1;
        tap('Keep me signed in');
        await guardedSignOut({ signOut: okSignOut() });
        expect((alertSpy.mock.calls[0] as unknown[])[1]).toBe("1 expense hasn't synced yet. Sign out anyway and lose it?");
        queued = 2;
        parked = 1;
        await expect(countUnsyncedExpenses()).resolves.toBe(3);
    });

    it('a flush that never answers is abandoned after the time limit, then it asks', async () => {
        mockFlush.mockImplementation(() => new Promise(() => {}));
        tap('Keep me signed in');
        const t0 = Date.now();
        await expect(guardedSignOut({ signOut: okSignOut(), flushTimeoutMs: 60 })).resolves.toBe('kept');
        expect(Date.now() - t0).toBeLessThan(1500);
        expect(alertSpy).toHaveBeenCalledTimes(1);
    });

    it('a flush that throws is ignored and the user is still asked', async () => {
        mockFlush.mockImplementation(() => Promise.reject(new Error('boom')));
        tap('Keep me signed in');
        await expect(guardedSignOut({ signOut: okSignOut() })).resolves.toBe('kept');
        expect(alertSpy).toHaveBeenCalledTimes(1);
    });
});

describe('sign-out failure (offline)', () => {
    it('does not wipe storage or measure anything when the sign-out reports an error', async () => {
        const signOut = jest.fn(() => Promise.resolve({ error: new Error('Network request failed') }));
        await expect(guardedSignOut({ signOut })).resolves.toBe('failed');
        expect(mockClear).not.toHaveBeenCalled();
        expect(mockMeasure).not.toHaveBeenCalled();
    });

    it('does not wipe storage when the sign-out throws', async () => {
        const signOut = jest.fn(() => Promise.reject(new Error('boom')));
        await expect(guardedSignOut({ signOut })).rejects.toThrow('boom');
        expect(mockClear).not.toHaveBeenCalled();
        expect(mockMeasure).not.toHaveBeenCalled();
    });

    it('a storage clear that fails after a good sign-out still counts as signed out', async () => {
        mockClear.mockImplementation(() => Promise.reject(new Error('disk')));
        await expect(guardedSignOut({ signOut: okSignOut() })).resolves.toBe('signed_out');
    });

    it('a measure that throws never blocks the clear', async () => {
        mockMeasure.mockImplementation(() => { throw new Error('analytics down'); });
        await expect(guardedSignOut({ signOut: okSignOut() })).resolves.toBe('signed_out');
        expect(mockClear).toHaveBeenCalledTimes(1);
    });
});

describe('confirmDiscardUnsynced', () => {
    it('resolves true only for Sign out anyway', async () => {
        tap('Sign out anyway');
        await expect(confirmDiscardUnsynced(5)).resolves.toBe(true);
        expect((alertSpy.mock.calls[0] as unknown[])[1]).toBe("5 expenses haven't synced yet. Sign out anyway and lose them?");
    });
});
