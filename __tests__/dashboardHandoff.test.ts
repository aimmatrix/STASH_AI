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
 *     (the key is cleared but nothing re-ran), and audit codes expire in 7 days.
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

    it('a web-audit opener that throws is swallowed (a missed handoff is retried next run)', async () => {
        const deps = makeDeps({ webAudit: jest.fn(async () => { throw new Error('claim blew up'); }) });
        await expect(runDashboardHandoff(deps)).resolves.toEqual({ kind: 'web_audit' });
    });
});

describe('guardWebAuditOpen', () => {
    it('navigates while the run is current, and throws instead of navigating once it is not', () => {
        let cancelled = false;
        const navigate = jest.fn();
        const open = guardWebAuditOpen(() => cancelled, navigate);

        open({ code: 'one' });
        expect(navigate).toHaveBeenCalledTimes(1);
        expect(navigate).toHaveBeenCalledWith({ code: 'one' });

        cancelled = true;
        expect(() => open({ code: 'two' })).toThrow();
        expect(navigate).toHaveBeenCalledTimes(1);
    });
});

describe('with the real web-audit claim behind the opener', () => {
    const OK_ROW = {
        status: 'ok',
        payload: { v: 1, analysis: { subscriptions: [], itemized_transactions: [] }, closing_balance: null, currency_code: 'GBP' },
        expires_at: '2026-10-07T12:00:00Z',
    };
    const realSession = { data: { session: { user: { id: USER_A, is_anonymous: false } } } };

    /** What the dashboard passes: the real claim, its navigation guarded by the focus flag. */
    const dashboardAudit = (isCancelled: () => boolean, navigate: jest.Mock) => async () => {
        await consumePendingWebAudit({ open: guardWebAuditOpen(isCancelled, navigate) });
    };

    beforeEach(() => {
        supabase.auth.getSession.mockResolvedValue(realSession);
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
    });

    it('Back out of a pending split: Money Scan opens on the next run, and the audit code stays until Money Scan loads it', async () => {
        const navigate = jest.fn();
        mockStore.set(KEYS.split, SPLIT);
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        const deps = makeDeps({ webAudit: dashboardAudit(() => false, navigate) });

        // Onboarding has just finished with both pending: only the invite opens.
        expect((await runDashboardHandoff(deps)).kind).toBe('invite');
        expect(supabase.rpc).not.toHaveBeenCalled();
        expect(navigate).not.toHaveBeenCalled();

        // Back to Home (the key stays): the audit is next, not starved until a cold start.
        expect((await runDashboardHandoff(deps)).kind).toBe('web_audit');
        expect(supabase.rpc).toHaveBeenCalledTimes(1);
        expect(navigate).toHaveBeenCalledTimes(1);
        expect(deps.open.split).toHaveBeenCalledTimes(1);
        expect(mockStore.get(PENDING_WEB_AUDIT_KEY)).toBe(AUDIT);
        expect(mockStore.get(KEYS.split)).toBe(SPLIT);

        // Focused again with Money Scan not yet settled: it is not opened a second time.
        await runDashboardHandoff(deps);
        expect(navigate).toHaveBeenCalledTimes(1);
    });

    it('a claim that lands after Home lost focus throws instead of navigating, and the pending code survives', async () => {
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        let resolveClaim!: (value: unknown) => void;
        supabase.rpc.mockReturnValueOnce(new Promise((resolve) => { resolveClaim = resolve; }));
        let blurred = false;
        const navigate = jest.fn();
        const deps = makeDeps({ webAudit: dashboardAudit(() => blurred, navigate) }, { isCancelled: () => blurred });

        const run = runDashboardHandoff(deps);
        while (supabase.rpc.mock.calls.length === 0) await flushIo(); // the claim is in flight
        blurred = true; // the person left Home while it was
        resolveClaim({ data: OK_ROW, error: null });
        expect(await run).toEqual({ kind: 'web_audit' });

        expect(navigate).not.toHaveBeenCalled();
        expect(mockStore.get(PENDING_WEB_AUDIT_KEY)).toBe(AUDIT);

        // Back on Home: it is claimed and opened now (it was not marked as handed over).
        const refocused = makeDeps({ webAudit: dashboardAudit(() => false, navigate) });
        expect((await runDashboardHandoff(refocused)).kind).toBe('web_audit');
        expect(supabase.rpc).toHaveBeenCalledTimes(2);
        expect(navigate).toHaveBeenCalledTimes(1);
        expect(mockStore.get(PENDING_WEB_AUDIT_KEY)).toBe(AUDIT);
    });
});
