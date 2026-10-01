/**
 * __tests__/dashboardHandoff.test.ts
 *
 * Which ONE thing Home opens for an account that was handed something while it
 * was signed out (lib/dashboardHandoff.ts): a split invite, a challenge invite
 * or a website money check. Home runs it on every focus. The bugs these pin:
 *
 *  1. with a split invite AND a web audit pending when onboarding finished, three
 *     independent effects raced, the invite key was erased before its join screen
 *     had handled it, and Money Scan could land on top of the join screen, so
 *     closing it lost the invite for good;
 *  2. holding the audit for as long as an invite key was stored starved it when
 *     the person backed out of the join screen (the key stays) or declined it
 *     (the key is cleared but nothing re-ran), and audit codes expire in 7 days;
 *  3. a slow claim started before a quick blur and refocus was judged by the run
 *     that started it, so it threw when it landed into a Home that was focused
 *     again, and nothing retried; the guard now judges live state at landing;
 *  4. running on every focus could exhaust claim_web_audit's 20 claims an hour,
 *     so failed attempts back off, per account, on an injectable clock.
 *
 * Storage is a real in-memory map (shared by every module copy, so a cold start
 * under jest.isolateModules still sees what the last session left stored).
 * supabase and analytics are faked for the integration tests that run the real
 * consumePendingWebAudit behind the web-audit opener.
 */

const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (key: string) => (mockStore.has(key) ? mockStore.get(key)! : null)),
        setItem: jest.fn(async (key: string, value: string) => { mockStore.set(key, value); }),
        removeItem: jest.fn(async (key: string) => { mockStore.delete(key); }),
    },
}));
jest.mock('../lib/supabase', () => ({
    supabase: { rpc: jest.fn(), auth: { getSession: jest.fn() } },
}));
jest.mock('../lib/analytics', () => ({ Analytics: { webAudit: jest.fn() } }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    INVITE_PRIORITY,
    __resetDashboardHandoffState,
    guardWebAuditOpen,
    runDashboardHandoff,
    type DashboardHandoffDeps,
} from '../lib/dashboardHandoff';
import { PENDING_WEB_AUDIT_KEY, __resetWebAuditState, consumePendingWebAudit } from '../lib/webAudit';

const { supabase } = require('../lib/supabase') as {
    supabase: { rpc: jest.Mock; auth: { getSession: jest.Mock } };
};

const KEYS = { split: 'test_pending_split', challenge: 'test_pending_challenge' } as const;
const SPLIT = 'SPLIT123';
const CHALLENGE = 'CHAL4567';
const AUDIT = 'ABCDE23456';
const USER_A = 'user-a';
const USER_B = 'user-b';

type TestDeps = DashboardHandoffDeps & {
    open: { split: jest.Mock; challenge: jest.Mock; webAudit: jest.Mock };
};

function makeDeps(
    overrides: Partial<DashboardHandoffDeps['open']> = {},
    extra: Partial<Omit<DashboardHandoffDeps, 'open'>> = {},
): TestDeps {
    return {
        userId: USER_A,
        keys: KEYS,
        open: {
            split: jest.fn(),
            challenge: jest.fn(),
            webAudit: jest.fn(async () => {}),
            ...overrides,
        } as { split: jest.Mock; challenge: jest.Mock; webAudit: jest.Mock },
        ...extra,
    };
}

/** The join screen handling its invite: it clears the key itself (accepted, declined, already in). */
function joinScreenHandled(invite: 'split' | 'challenge') {
    mockStore.delete(KEYS[invite]);
}

const flushIo = () => new Promise<void>((resolve) => setImmediate(resolve));

beforeEach(() => {
    mockStore.clear();
    jest.clearAllMocks();
    __resetDashboardHandoffState();
    __resetWebAuditState();
});

describe('one destination per run, in a fixed order', () => {
    it('opens the split invite first when a split invite and a web audit are both pending', async () => {
        mockStore.set(KEYS.split, SPLIT);
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        const deps = makeDeps();

        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'invite', invite: 'split', code: SPLIT });

        expect(deps.open.split).toHaveBeenCalledTimes(1);
        expect(deps.open.split).toHaveBeenCalledWith(SPLIT);
        expect(deps.open.challenge).not.toHaveBeenCalled();
        expect(deps.open.webAudit).not.toHaveBeenCalled();
        // Neither pending code was touched.
        expect(mockStore.get(KEYS.split)).toBe(SPLIT);
        expect(mockStore.get(PENDING_WEB_AUDIT_KEY)).toBe(AUDIT);
    });

    it('opens the web audit when it is the only thing pending', async () => {
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        const deps = makeDeps();

        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'web_audit' });

        expect(deps.open.webAudit).toHaveBeenCalledTimes(1);
        expect(deps.open.split).not.toHaveBeenCalled();
        expect(deps.open.challenge).not.toHaveBeenCalled();
    });

    it('still runs the web-audit claim when nothing at all is stored (it reads its own key and stops)', async () => {
        const deps = makeDeps();
        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'web_audit' });
        expect(deps.open.webAudit).toHaveBeenCalledTimes(1);
    });

    it('opens a challenge invite on its own, and a split invite before a challenge invite', async () => {
        expect(INVITE_PRIORITY).toEqual(['split', 'challenge']);

        mockStore.set(KEYS.challenge, CHALLENGE);
        const alone = makeDeps();
        expect(await runDashboardHandoff(alone)).toEqual({ kind: 'invite', invite: 'challenge', code: CHALLENGE });
        expect(alone.open.challenge).toHaveBeenCalledWith(CHALLENGE);
        expect(alone.open.split).not.toHaveBeenCalled();

        __resetDashboardHandoffState();
        mockStore.set(KEYS.split, SPLIT);
        const both = makeDeps();
        expect(await runDashboardHandoff(both)).toEqual({ kind: 'invite', invite: 'split', code: SPLIT });
        expect(both.open.split).toHaveBeenCalledWith(SPLIT);
        expect(both.open.challenge).not.toHaveBeenCalled();
    });
});

describe('backing out or declining lets the next destination open on the next run', () => {
    it('Back out of a split (its key stays stored): the next run opens the audit and does not re-push the split', async () => {
        mockStore.set(KEYS.split, SPLIT);
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        const deps = makeDeps();

        expect((await runDashboardHandoff(deps)).kind).toBe('invite');
        // Back to Home: the split screen was dismissed without a decision.
        expect(mockStore.get(KEYS.split)).toBe(SPLIT);
        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'web_audit' });

        expect(deps.open.split).toHaveBeenCalledTimes(1);
        expect(deps.open.webAudit).toHaveBeenCalledTimes(1);
        expect(mockStore.get(KEYS.split)).toBe(SPLIT);
    });

    it('declining a split (its key is cleared): the next run opens the audit', async () => {
        mockStore.set(KEYS.split, SPLIT);
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        const deps = makeDeps();

        expect((await runDashboardHandoff(deps)).kind).toBe('invite');
        joinScreenHandled('split');
        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'web_audit' });

        expect(deps.open.split).toHaveBeenCalledTimes(1);
        expect(deps.open.webAudit).toHaveBeenCalledTimes(1);
    });

    it('split and challenge both stored, Back each time: split, then challenge, then the audit across runs', async () => {
        mockStore.set(KEYS.split, SPLIT);
        mockStore.set(KEYS.challenge, CHALLENGE);
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        const deps = makeDeps();
        const opened = () => [deps.open.split, deps.open.challenge, deps.open.webAudit].map((fn) => fn.mock.calls.length);

        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'invite', invite: 'split', code: SPLIT });
        expect(opened()).toEqual([1, 0, 0]);

        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'invite', invite: 'challenge', code: CHALLENGE });
        expect(opened()).toEqual([1, 1, 0]);

        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'web_audit' });
        expect(opened()).toEqual([1, 1, 1]);

        // Every later focus leaves both invites alone, and nothing was erased.
        await runDashboardHandoff(deps);
        await runDashboardHandoff(deps);
        expect(opened()).toEqual([1, 1, 3]);
        expect(mockStore.get(KEYS.split)).toBe(SPLIT);
        expect(mockStore.get(KEYS.challenge)).toBe(CHALLENGE);
        expect(mockStore.get(PENDING_WEB_AUDIT_KEY)).toBe(AUDIT);
    });

    it('split accepted (key cleared), challenge declined (key cleared), then the audit', async () => {
        mockStore.set(KEYS.split, SPLIT);
        mockStore.set(KEYS.challenge, CHALLENGE);
        const deps = makeDeps();

        expect((await runDashboardHandoff(deps)).kind).toBe('invite');
        joinScreenHandled('split');
        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'invite', invite: 'challenge', code: CHALLENGE });
        joinScreenHandled('challenge');
        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'web_audit' });
        expect(deps.open.split).toHaveBeenCalledTimes(1);
        expect(deps.open.challenge).toHaveBeenCalledTimes(1);
    });
});

describe('each invite is offered once per session', () => {
    it('does not push the same stored code twice when Home is focused again or remounts', async () => {
        mockStore.set(KEYS.split, SPLIT);
        const deps = makeDeps();

        const outcomes = [];
        for (let i = 0; i < 4; i += 1) outcomes.push((await runDashboardHandoff(deps)).kind);

        expect(outcomes).toEqual(['invite', 'web_audit', 'web_audit', 'web_audit']);
        expect(deps.open.split).toHaveBeenCalledTimes(1);
    });

    it('does not push it twice from two overlapping runs, and the second never opens the audit over it', async () => {
        mockStore.set(KEYS.split, SPLIT);
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        const deps = makeDeps();

        const outcomes = await Promise.all([runDashboardHandoff(deps), runDashboardHandoff(deps)]);

        expect(outcomes.map((o) => o.kind).sort()).toEqual(['cancelled', 'invite']);
        expect(deps.open.split).toHaveBeenCalledTimes(1);
        expect(deps.open.challenge).not.toHaveBeenCalled();
        expect(deps.open.webAudit).not.toHaveBeenCalled();
    });

    it('overlapping runs with a second invite waiting still open only one', async () => {
        mockStore.set(KEYS.split, SPLIT);
        mockStore.set(KEYS.challenge, CHALLENGE);
        const deps = makeDeps();

        await Promise.all([runDashboardHandoff(deps), runDashboardHandoff(deps)]);

        expect(deps.open.split).toHaveBeenCalledTimes(1);
        expect(deps.open.challenge).not.toHaveBeenCalled();
    });

    it('offers a code that is still stored on the NEXT cold start again (fresh module state), once', async () => {
        mockStore.set(KEYS.split, SPLIT);
        const first = makeDeps();
        await runDashboardHandoff(first);
        expect(first.open.split).toHaveBeenCalledTimes(1);
        // Same process: offered already.
        expect((await runDashboardHandoff(first)).kind).toBe('web_audit');
        expect(first.open.split).toHaveBeenCalledTimes(1);

        // The app was killed before the invite was handled: nothing was erased.
        expect(mockStore.get(KEYS.split)).toBe(SPLIT);

        let coldStart!: typeof import('../lib/dashboardHandoff');
        jest.isolateModules(() => {
            coldStart = require('../lib/dashboardHandoff');
        });
        const second = makeDeps();
        expect(await coldStart.runDashboardHandoff(second)).toEqual({ kind: 'invite', invite: 'split', code: SPLIT });
        expect(second.open.split).toHaveBeenCalledWith(SPLIT);
        expect((await coldStart.runDashboardHandoff(second)).kind).toBe('web_audit');
        expect(second.open.split).toHaveBeenCalledTimes(1);
    });

    it('is remembered only after the push returned: a push that throws is retried, not lost', async () => {
        mockStore.set(KEYS.split, SPLIT);
        const failing = makeDeps({ split: jest.fn(() => { throw new Error('router not ready'); }) });
        expect(await runDashboardHandoff(failing)).toEqual({ kind: 'error' });
        expect(failing.open.webAudit).not.toHaveBeenCalled();

        const working = makeDeps();
        expect(await runDashboardHandoff(working)).toEqual({ kind: 'invite', invite: 'split', code: SPLIT });
        expect(working.open.split).toHaveBeenCalledTimes(1);
    });

    it('a cancelled run pushes nothing and remembers nothing: the next run still offers the code', async () => {
        mockStore.set(KEYS.split, SPLIT);
        const cancelled = makeDeps({}, { isCancelled: () => true });
        expect(await runDashboardHandoff(cancelled)).toEqual({ kind: 'cancelled' });
        expect(cancelled.open.split).not.toHaveBeenCalled();

        const next = makeDeps();
        expect((await runDashboardHandoff(next)).kind).toBe('invite');
        expect(next.open.split).toHaveBeenCalledTimes(1);
    });
});

describe('the memory is per account and per outstanding code', () => {
    it('account A offered a code, account B signs in with it still stored: B is offered it', async () => {
        mockStore.set(KEYS.split, SPLIT);
        const asA = makeDeps();
        await runDashboardHandoff(asA);
        expect((await runDashboardHandoff(asA)).kind).toBe('web_audit');

        const asB = makeDeps({}, { userId: USER_B });
        expect(await runDashboardHandoff(asB)).toEqual({ kind: 'invite', invite: 'split', code: SPLIT });
        expect(asB.open.split).toHaveBeenCalledWith(SPLIT);
        expect((await runDashboardHandoff(asB)).kind).toBe('web_audit');

        // And A, signing back in, is not offered it a second time.
        expect((await runDashboardHandoff(asA)).kind).toBe('web_audit');
        expect(asA.open.split).toHaveBeenCalledTimes(1);
    });

    it('a different code stored for the same kind is offered fresh', async () => {
        mockStore.set(KEYS.split, 'FIRST111');
        const deps = makeDeps();
        await runDashboardHandoff(deps);
        mockStore.set(KEYS.split, 'SECOND22');

        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'invite', invite: 'split', code: 'SECOND22' });
        expect(deps.open.split.mock.calls).toEqual([['FIRST111'], ['SECOND22']]);
    });

    it('a key that disappears drops the entry, so the same code stashed again is offered again', async () => {
        mockStore.set(KEYS.split, SPLIT);
        const deps = makeDeps();
        await runDashboardHandoff(deps);
        joinScreenHandled('split');
        expect((await runDashboardHandoff(deps)).kind).toBe('web_audit');

        mockStore.set(KEYS.split, SPLIT); // the same link opened signed out again
        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'invite', invite: 'split', code: SPLIT });
        expect(deps.open.split).toHaveBeenCalledTimes(2);
    });

    it('splits and challenges are remembered separately, even with the same code', async () => {
        mockStore.set(KEYS.split, 'SAME1234');
        mockStore.set(KEYS.challenge, 'SAME1234');
        const deps = makeDeps();
        await runDashboardHandoff(deps);
        await runDashboardHandoff(deps);
        expect(deps.open.split).toHaveBeenCalledTimes(1);
        expect(deps.open.challenge).toHaveBeenCalledTimes(1);
    });
});

describe('nothing starts once the effect that asked is gone', () => {
    it('a run cancelled before it starts opens no invite and no audit', async () => {
        mockStore.set(KEYS.split, SPLIT);
        const withInvite = makeDeps({}, { isCancelled: () => true });
        expect(await runDashboardHandoff(withInvite)).toEqual({ kind: 'cancelled' });
        expect(withInvite.open.split).not.toHaveBeenCalled();

        mockStore.clear();
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        const noInvite = makeDeps({}, { isCancelled: () => true });
        expect(await runDashboardHandoff(noInvite)).toEqual({ kind: 'cancelled' });
        expect(noInvite.open.webAudit).not.toHaveBeenCalled();
    });

    it('focus lost during the storage reads on the no-invite path: no audit claim is started', async () => {
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        let blurred = false;
        const deps = makeDeps({}, { isCancelled: () => blurred });
        const getItem = AsyncStorage.getItem as jest.Mock;
        const read = async (key: string) => { blurred = true; return mockStore.has(key) ? mockStore.get(key)! : null; };
        getItem.mockImplementationOnce(read).mockImplementationOnce(read);

        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'cancelled' });
        expect(deps.open.webAudit).not.toHaveBeenCalled();
    });

    it('focus lost during the storage reads with an invite waiting: it is not pushed or remembered', async () => {
        mockStore.set(KEYS.split, SPLIT);
        let blurred = false;
        const deps = makeDeps({}, { isCancelled: () => blurred });
        const getItem = AsyncStorage.getItem as jest.Mock;
        const read = async (key: string) => { blurred = true; return mockStore.has(key) ? mockStore.get(key)! : null; };
        getItem.mockImplementationOnce(read).mockImplementationOnce(read);

        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'cancelled' });
        expect(deps.open.split).not.toHaveBeenCalled();

        const later = makeDeps();
        expect((await runDashboardHandoff(later)).kind).toBe('invite');
    });
});

describe('invite keys are never removed by the dashboard path', () => {
    it('leaves every key exactly as it found it, whatever happens', async () => {
        mockStore.set(KEYS.split, SPLIT);
        mockStore.set(KEYS.challenge, CHALLENGE);
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        const before = new Map(mockStore);

        const deps = makeDeps();
        await runDashboardHandoff(deps);
        await runDashboardHandoff(deps);
        await runDashboardHandoff(deps);
        await runDashboardHandoff(makeDeps({}, { isCancelled: () => true }));
        await runDashboardHandoff(makeDeps({ split: jest.fn(() => { throw new Error('boom'); }) }, { userId: USER_B }));

        expect(AsyncStorage.removeItem).not.toHaveBeenCalled();
        expect(AsyncStorage.setItem).not.toHaveBeenCalled();
        expect(mockStore).toEqual(before);
    });
});

describe('what is read from storage', () => {
    it('opens nothing, web audit included, when an invite key cannot be read', async () => {
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('storage down'));
        const deps = makeDeps();

        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'error' });

        expect(deps.open.split).not.toHaveBeenCalled();
        expect(deps.open.challenge).not.toHaveBeenCalled();
        expect(deps.open.webAudit).not.toHaveBeenCalled();
    });

    it('ignores a stored value that is not an invite code instead of pushing it into a route', async () => {
        mockStore.set(KEYS.split, '../../settings');
        mockStore.set(KEYS.challenge, '');
        const deps = makeDeps();

        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'web_audit' });
        expect(deps.open.split).not.toHaveBeenCalled();
        expect(deps.open.challenge).not.toHaveBeenCalled();
    });

    it('pushes the stored code exactly as stored (the join screens compare against it)', async () => {
        mockStore.set(KEYS.split, 'AB12CD');
        const deps = makeDeps();
        await runDashboardHandoff(deps);
        expect(deps.open.split).toHaveBeenCalledWith('AB12CD');
    });

    it('a web-audit opener that throws is swallowed, and counts as a failed attempt (backoff)', async () => {
        const deps = makeDeps({ webAudit: jest.fn(async () => { throw new Error('claim blew up'); }) });
        await expect(runDashboardHandoff(deps)).resolves.toEqual({ kind: 'web_audit' });
        await expect(runDashboardHandoff(deps)).resolves.toEqual({ kind: 'backoff' });
        expect(deps.open.webAudit).toHaveBeenCalledTimes(1);
    });
});

describe('guardWebAuditOpen', () => {
    it('navigates while it can, and throws instead of navigating once it cannot (live, not per run)', () => {
        let canOpen = true;
        const navigate = jest.fn();
        const open = guardWebAuditOpen(() => canOpen, navigate);

        open({ code: 'one' });
        expect(navigate).toHaveBeenCalledTimes(1);
        expect(navigate).toHaveBeenCalledWith({ code: 'one' });

        canOpen = false;
        expect(() => open({ code: 'two' })).toThrow();
        expect(navigate).toHaveBeenCalledTimes(1);

        // Focus came back before the next landing: the same guard opens again.
        canOpen = true;
        open({ code: 'three' });
        expect(navigate).toHaveBeenCalledTimes(2);
    });
});

/**
 * A stand-in for the dashboard's focus effect: each focus() is one run with its
 * own cancelled flag; blur() is the cleanup (cancels that run, and the live
 * account ref the guard reads goes null). The claim is the REAL
 * consumePendingWebAudit, so its busy / error handling is the real contract.
 */
function simulateHome(navigate: jest.Mock, clock: { t: number }, userId = USER_A) {
    let live: string | null = null;
    let cleanup = () => {};
    return {
        focus() {
            cleanup();
            let cancelled = false;
            live = userId;
            cleanup = () => { cancelled = true; live = null; };
            const deps = makeDeps(
                { webAudit: () => consumePendingWebAudit({ open: guardWebAuditOpen(() => live === userId, navigate) }) },
                { userId, isCancelled: () => cancelled, now: () => clock.t },
            );
            return runDashboardHandoff(deps);
        },
        blur() {
            cleanup();
            cleanup = () => {};
        },
    };
}

describe('with the real web-audit claim behind the opener', () => {
    const OK_ROW = {
        status: 'ok',
        payload: { v: 1, analysis: { subscriptions: [], itemized_transactions: [] }, closing_balance: null, currency_code: 'GBP' },
        expires_at: '2026-10-07T12:00:00Z',
    };
    const realSession = { data: { session: { user: { id: USER_A, is_anonymous: false } } } };

    beforeEach(() => {
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
    });

    const deferredClaim = () => {
        let resolve!: (value: unknown) => void;
        supabase.rpc.mockReturnValueOnce(new Promise((r) => { resolve = r; }));
        return (row: unknown = OK_ROW) => resolve({ data: row, error: null });
    };
    const claimInFlight = async () => { while (supabase.rpc.mock.calls.length === 0) await flushIo(); };

    it('Back out of a pending split: Money Scan opens on the next run, and the audit code stays until Money Scan loads it', async () => {
        const navigate = jest.fn();
        const clock = { t: 0 };
        const home = simulateHome(navigate, clock);
        mockStore.set(KEYS.split, SPLIT);
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        const pushSplit = jest.fn();

        // Onboarding has just finished with both pending: only the invite opens.
        const first = makeDeps({ split: pushSplit }, { isCancelled: () => false });
        expect((await runDashboardHandoff(first)).kind).toBe('invite');
        expect(supabase.rpc).not.toHaveBeenCalled();
        expect(navigate).not.toHaveBeenCalled();

        // Back to Home (the key stays): the audit is next, not starved until a cold start.
        expect((await home.focus()).kind).toBe('web_audit');
        expect(supabase.rpc).toHaveBeenCalledTimes(1);
        expect(navigate).toHaveBeenCalledTimes(1);
        expect(mockStore.get(PENDING_WEB_AUDIT_KEY)).toBe(AUDIT);
        expect(mockStore.get(KEYS.split)).toBe(SPLIT);

        // Focused again with Money Scan not yet settled: it is not opened a second time.
        await home.focus();
        expect(navigate).toHaveBeenCalledTimes(1);
    });

    it('blur then refocus while the claim is in flight: it lands into a focused Home and opens Money Scan', async () => {
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        const navigate = jest.fn();
        const home = simulateHome(navigate, { t: 0 });
        const land = deferredClaim();

        const run1 = home.focus();
        await claimInFlight();
        home.blur();
        const run2 = home.focus(); // a claim is already running: it is busy and ends
        expect(await run2).toEqual({ kind: 'web_audit' });
        expect(supabase.rpc).toHaveBeenCalledTimes(1);
        expect(navigate).not.toHaveBeenCalled();

        land();
        expect(await run1).toEqual({ kind: 'web_audit' });

        // The old run's claim opened it, once, because Home is focused again.
        expect(navigate).toHaveBeenCalledTimes(1);
        expect(mockStore.get(PENDING_WEB_AUDIT_KEY)).toBe(AUDIT);
        // And nothing is owed afterwards: the next focus neither claims nor opens again.
        await home.focus();
        expect(supabase.rpc).toHaveBeenCalledTimes(1);
        expect(navigate).toHaveBeenCalledTimes(1);
    });

    it('the claim lands while Home is blurred: it throws, keeps the pending code, and the next focus after the backoff retries', async () => {
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        const navigate = jest.fn();
        const clock = { t: 0 };
        const home = simulateHome(navigate, clock);
        const land = deferredClaim();

        const run1 = home.focus();
        await claimInFlight();
        home.blur(); // the person left Home while the claim was on the wire
        land();
        expect(await run1).toEqual({ kind: 'web_audit' });
        expect(navigate).not.toHaveBeenCalled();
        expect(mockStore.get(PENDING_WEB_AUDIT_KEY)).toBe(AUDIT);

        // Back on Home 10 s later: the failed attempt is still backing off, no claim.
        clock.t = 10_000;
        expect(await home.focus()).toEqual({ kind: 'backoff' });
        expect(supabase.rpc).toHaveBeenCalledTimes(1);

        // The first focus after the wait retries through the normal path and opens it
        // (the code was never marked as handed over).
        home.blur();
        clock.t = 31_000;
        expect(await home.focus()).toEqual({ kind: 'web_audit' });
        expect(supabase.rpc).toHaveBeenCalledTimes(2);
        expect(navigate).toHaveBeenCalledTimes(1);
        expect(mockStore.get(PENDING_WEB_AUDIT_KEY)).toBe(AUDIT);
    });

    it('a claim for one account landing after another account took Home throws instead of navigating', async () => {
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        const navigate = jest.fn();
        const clock = { t: 0 };
        const asA = simulateHome(navigate, clock, USER_A);
        const asB = simulateHome(navigate, clock, USER_B);
        const land = deferredClaim();

        const run1 = asA.focus();
        await claimInFlight();
        asA.blur();
        const run2 = asB.focus(); // account B now owns a focused Home; A's claim is still on the wire
        await run2;
        land();
        await run1;

        expect(navigate).not.toHaveBeenCalled();
        expect(mockStore.get(PENDING_WEB_AUDIT_KEY)).toBe(AUDIT);
    });
});

describe('the audit attempt throttle (injectable clock, no timers)', () => {
    const clock = { t: 0 };
    const at = (seconds: number) => { clock.t = seconds * 1000; };
    const outcomeOpener = (kinds: (string | undefined)[]) => {
        let i = 0;
        return jest.fn(async () => {
            const kind = kinds[Math.min(i, kinds.length - 1)];
            i += 1;
            return kind === undefined ? undefined : { kind };
        });
    };
    const depsFor = (opener: jest.Mock, userId = USER_A) => makeDeps({ webAudit: opener }, { userId, now: () => clock.t });
    const run = async (deps: TestDeps, seconds: number) => {
        at(seconds);
        return (await runDashboardHandoff(deps)).kind;
    };

    beforeEach(() => { clock.t = 0; });

    it('backs off 30 s, 60 s, 120 s, 240 s, 480 s, then 600 s from when each failed attempt began', async () => {
        const opener = outcomeOpener(['error']);
        const deps = depsFor(opener);

        expect(await run(deps, 0)).toBe('web_audit'); // attempt 1
        expect(await run(deps, 29)).toBe('backoff');
        expect(opener).toHaveBeenCalledTimes(1);
        expect(await run(deps, 31)).toBe('web_audit'); // attempt 2 began at 31 -> not before 91
        expect(await run(deps, 90)).toBe('backoff');
        expect(await run(deps, 91)).toBe('web_audit'); // attempt 3 -> not before 211
        expect(await run(deps, 210)).toBe('backoff');
        expect(await run(deps, 211)).toBe('web_audit'); // attempt 4 -> not before 451
        expect(await run(deps, 450)).toBe('backoff');
        expect(await run(deps, 451)).toBe('web_audit'); // attempt 5 -> not before 931
        expect(await run(deps, 930)).toBe('backoff');
        expect(await run(deps, 931)).toBe('web_audit'); // attempt 6 -> capped: not before 1531
        expect(await run(deps, 1530)).toBe('backoff');
        expect(await run(deps, 1531)).toBe('web_audit'); // attempt 7 -> still 600 s
        expect(await run(deps, 2130)).toBe('backoff');
        expect(await run(deps, 2131)).toBe('web_audit');
        expect(opener).toHaveBeenCalledTimes(8);
    });

    it.each(['error', 'rate_limited', 'account_changed'])(
        'rapid focus churn against a %s claim stays well under 20 attempts an hour (exactly 10)',
        async (kind) => {
            const opener = outcomeOpener([kind]);
            const deps = depsFor(opener);
            const began: number[] = [];

            // Home focused (a fresh run) every second for an hour.
            for (let s = 0; s < 3600; s += 1) {
                const before = opener.mock.calls.length;
                await run(deps, s);
                if (opener.mock.calls.length > before) began.push(s);
            }

            expect(began).toEqual([0, 30, 90, 210, 450, 930, 1530, 2130, 2730, 3330]);
            expect(opener).toHaveBeenCalledTimes(10);
        },
    );

    it('many focus runs at the same instant start one claim', async () => {
        const opener = outcomeOpener(['rate_limited']);
        const deps = depsFor(opener);
        const kinds = [];
        for (let i = 0; i < 25; i += 1) kinds.push(await run(deps, 0));
        expect(opener).toHaveBeenCalledTimes(1);
        expect(kinds.filter((k) => k === 'backoff')).toHaveLength(24);
    });

    it.each(['none', 'opened', 'already_opened', 'not_found', undefined])(
        'outcome %s resets the backoff: the next failure starts again at 30 s',
        async (ended) => {
            const opener = outcomeOpener(['error', ended, 'error']);
            const deps = depsFor(opener);

            expect(await run(deps, 0)).toBe('web_audit'); // fails: not before 30
            expect(await run(deps, 31)).toBe('web_audit'); // ends (reset)
            expect(await run(deps, 32)).toBe('web_audit'); // allowed at once; fails: first failure again, not before 62
            expect(opener).toHaveBeenCalledTimes(3);
            expect(await run(deps, 61)).toBe('backoff'); // 30 s, not the 90 s a kept count would give
            expect(await run(deps, 62)).toBe('web_audit');
            expect(opener).toHaveBeenCalledTimes(4);
        },
    );

    it.each(['busy', 'signed_out'])(
        'outcome %s made no claim: it does not count as an attempt and does not extend the wait',
        async (noClaim) => {
            const opener = outcomeOpener(['error', noClaim, 'error', 'error']);
            const deps = depsFor(opener);

            expect(await run(deps, 0)).toBe('web_audit'); // fails: not before 30
            expect(await run(deps, 31)).toBe('web_audit'); // busy: state untouched
            // Untouched: still allowed straight away (a counted busy would back off here).
            expect(await run(deps, 32)).toBe('web_audit'); // fails: second failure, not before 92
            expect(opener).toHaveBeenCalledTimes(3);
            expect(await run(deps, 91)).toBe('backoff'); // 60 s, not 120 s from a counted busy
            expect(await run(deps, 92)).toBe('web_audit');
            expect(opener).toHaveBeenCalledTimes(4);
        },
    );

    it('a busy answer on fresh state starts no wait', async () => {
        const opener = outcomeOpener(['busy', 'busy']);
        const deps = depsFor(opener);
        expect(await run(deps, 0)).toBe('web_audit');
        expect(await run(deps, 1)).toBe('web_audit');
        expect(opener).toHaveBeenCalledTimes(2);
    });

    it('is per account: B is not backed off by A, and each keeps its own wait', async () => {
        const openerA = outcomeOpener(['rate_limited']);
        const openerB = outcomeOpener(['rate_limited']);
        const asA = depsFor(openerA, USER_A);
        const asB = depsFor(openerB, USER_B);

        expect(await run(asA, 0)).toBe('web_audit'); // A: not before 30
        expect(await run(asB, 1)).toBe('web_audit'); // B starts its own: not before 31
        expect(openerB).toHaveBeenCalledTimes(1);
        expect(await run(asA, 10)).toBe('backoff');
        expect(await run(asB, 10)).toBe('backoff');
        expect(await run(asA, 30)).toBe('web_audit'); // A's wait is over
        expect(await run(asB, 30)).toBe('backoff'); // B's is not (31)
        expect(await run(asB, 31)).toBe('web_audit');
        expect(openerA).toHaveBeenCalledTimes(2);
        expect(openerB).toHaveBeenCalledTimes(2);
    });

    it('a cancelled run starts no claim, whatever the throttle says', async () => {
        const opener = outcomeOpener(['error']);
        const deps = { ...depsFor(opener), isCancelled: () => true };
        expect(await run(deps, 0)).toBe('cancelled');
        expect(opener).not.toHaveBeenCalled();
    });

    it('a wait further away than the longest one is a clock that moved back: it does not block', async () => {
        const opener = outcomeOpener(['error']);
        const deps = depsFor(opener);
        expect(await run(deps, 100_000)).toBe('web_audit'); // not before 100_030
        expect(await run(deps, 0)).toBe('web_audit'); // the clock went back by a day
        expect(opener).toHaveBeenCalledTimes(2);
    });

    it('the throttle never delays an invite', async () => {
        mockStore.set(KEYS.split, SPLIT);
        const opener = outcomeOpener(['error']);
        const deps = depsFor(opener);
        // The audit fails first (nothing stored under these keys), then an invite shows up: the wait is the audit's only.
        expect(await run({ ...deps, keys: { split: 'unused_a', challenge: 'unused_b' } }, 0)).toBe('web_audit');
        expect(await run(deps, 1)).toBe('invite');
    });
});
