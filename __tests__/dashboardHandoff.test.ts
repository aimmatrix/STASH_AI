/**
 * __tests__/dashboardHandoff.test.ts
 *
 * Which ONE thing Home opens for an account that was handed something while it
 * was signed out (lib/dashboardHandoff.ts): a split invite, a challenge invite
 * or a website money check. The bug these pin: with a split invite AND a web
 * audit pending when onboarding finished, three independent effects raced, the
 * invite key was erased before its join screen had handled it, and Money Scan
 * could land on top of the join screen, so closing it lost the invite for good.
 *
 * Storage is a real in-memory map (shared by every module copy, so a cold start
 * under jest.isolateModules still sees what the last session left stored).
 * supabase and analytics are faked for the one integration test that runs the
 * real consumePendingWebAudit behind the web-audit opener.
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

function makeDeps(overrides: Partial<DashboardHandoffDeps['open']> = {}): DashboardHandoffDeps & {
    open: { split: jest.Mock; challenge: jest.Mock; webAudit: jest.Mock };
} {
    return {
        keys: KEYS,
        open: {
            split: jest.fn(),
            challenge: jest.fn(),
            webAudit: jest.fn(async () => {}),
            ...overrides,
        } as { split: jest.Mock; challenge: jest.Mock; webAudit: jest.Mock },
    };
}

/** The join screen handling its invite: it clears the key itself (accepted, declined, already in). */
function joinScreenHandled(invite: 'split' | 'challenge') {
    mockStore.delete(KEYS[invite]);
}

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

    it('with all three pending, hands them over one at a time as each is handled', async () => {
        mockStore.set(KEYS.split, SPLIT);
        mockStore.set(KEYS.challenge, CHALLENGE);
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        const deps = makeDeps();
        const opened = () => [deps.open.split, deps.open.challenge, deps.open.webAudit].map((fn) => fn.mock.calls.length);

        // 1. the split invite, alone.
        expect((await runDashboardHandoff(deps)).kind).toBe('invite');
        expect(opened()).toEqual([1, 0, 0]);

        // The split screen is still up (its key is still stored): nothing else is pushed over it.
        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'held', invite: 'split', code: SPLIT });
        expect(opened()).toEqual([1, 0, 0]);

        // 2. split handled and dismissed: the challenge is next.
        joinScreenHandled('split');
        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'invite', invite: 'challenge', code: CHALLENGE });
        expect(opened()).toEqual([1, 1, 0]);

        // The challenge screen is up now: the audit still waits.
        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'held', invite: 'challenge', code: CHALLENGE });
        expect(opened()).toEqual([1, 1, 0]);

        // 3. both handled: only now the web audit, and its pending code was never dropped.
        joinScreenHandled('challenge');
        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'web_audit' });
        expect(opened()).toEqual([1, 1, 1]);
        expect(mockStore.get(PENDING_WEB_AUDIT_KEY)).toBe(AUDIT);
    });

    it('holds the web audit while ANY invite is stored, even one pushed earlier this session', async () => {
        mockStore.set(KEYS.split, SPLIT);
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        const deps = makeDeps();
        await runDashboardHandoff(deps);
        // The person backed out of the join screen without deciding: the key is still stored.
        for (let i = 0; i < 3; i += 1) {
            expect((await runDashboardHandoff(deps)).kind).toBe('held');
        }
        expect(deps.open.webAudit).not.toHaveBeenCalled();
    });
});

describe('the session latch', () => {
    it('does not push the same stored code twice when the effect re-runs or Home remounts', async () => {
        mockStore.set(KEYS.split, SPLIT);
        const deps = makeDeps();

        const outcomes = [];
        for (let i = 0; i < 4; i += 1) outcomes.push((await runDashboardHandoff(deps)).kind);

        expect(outcomes).toEqual(['invite', 'held', 'held', 'held']);
        expect(deps.open.split).toHaveBeenCalledTimes(1);
    });

    it('does not push it twice from two overlapping runs', async () => {
        mockStore.set(KEYS.split, SPLIT);
        const deps = makeDeps();

        const outcomes = await Promise.all([runDashboardHandoff(deps), runDashboardHandoff(deps)]);

        expect(outcomes.map((o) => o.kind).sort()).toEqual(['held', 'invite']);
        expect(deps.open.split).toHaveBeenCalledTimes(1);
    });

    it('redeems a code that is still pending on the NEXT cold start (fresh module state)', async () => {
        mockStore.set(KEYS.split, SPLIT);
        const first = makeDeps();
        await runDashboardHandoff(first);
        expect(first.open.split).toHaveBeenCalledTimes(1);
        // Same process: latched.
        expect((await runDashboardHandoff(first)).kind).toBe('held');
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
    });

    it('is only set once the push returned: a push that throws is retried, not lost', async () => {
        mockStore.set(KEYS.split, SPLIT);
        const failing = makeDeps({ split: jest.fn(() => { throw new Error('router not ready'); }) });
        expect(await runDashboardHandoff(failing)).toEqual({ kind: 'error' });
        expect(failing.open.webAudit).not.toHaveBeenCalled();

        const working = makeDeps();
        expect(await runDashboardHandoff(working)).toEqual({ kind: 'invite', invite: 'split', code: SPLIT });
        expect(working.open.split).toHaveBeenCalledTimes(1);
    });

    it('a cancelled run pushes nothing and latches nothing: the next run still redeems the code', async () => {
        mockStore.set(KEYS.split, SPLIT);
        const cancelled = { ...makeDeps(), isCancelled: () => true };
        expect(await runDashboardHandoff(cancelled)).toEqual({ kind: 'cancelled' });
        expect(cancelled.open.split).not.toHaveBeenCalled();

        const next = makeDeps();
        expect((await runDashboardHandoff(next)).kind).toBe('invite');
        expect(next.open.split).toHaveBeenCalledTimes(1);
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
        await runDashboardHandoff({ ...makeDeps(), isCancelled: () => true });
        await runDashboardHandoff(makeDeps({ split: jest.fn(() => { throw new Error('boom'); }) }));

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

    it('does not cancel the web-audit claim: it was never cancellable and stays that way', async () => {
        const deps = { ...makeDeps(), isCancelled: () => true };
        expect(await runDashboardHandoff(deps)).toEqual({ kind: 'web_audit' });
        expect(deps.open.webAudit).toHaveBeenCalledTimes(1);
    });

    it('a web-audit opener that throws is swallowed (a missed handoff is retried next launch)', async () => {
        const deps = makeDeps({ webAudit: jest.fn(async () => { throw new Error('claim blew up'); }) });
        await expect(runDashboardHandoff(deps)).resolves.toEqual({ kind: 'web_audit' });
    });
});

describe('with the real web-audit claim behind the opener', () => {
    const OK_ROW = {
        status: 'ok',
        payload: { v: 1, analysis: { subscriptions: [], itemized_transactions: [] }, closing_balance: null, currency_code: 'GBP' },
        expires_at: '2026-10-07T12:00:00Z',
    };

    it('a pending split invite keeps Money Scan from opening, and the audit opens once the invite is handled', async () => {
        supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u-real', is_anonymous: false } } } });
        supabase.rpc.mockResolvedValue({ data: OK_ROW, error: null });
        const openMoneyScan = jest.fn();

        mockStore.set(KEYS.split, SPLIT);
        mockStore.set(PENDING_WEB_AUDIT_KEY, AUDIT);
        const deps = makeDeps({
            webAudit: async () => { await consumePendingWebAudit({ open: openMoneyScan }); },
        });

        // Onboarding has just finished with both pending: only the invite opens.
        expect((await runDashboardHandoff(deps)).kind).toBe('invite');
        expect(deps.open.split).toHaveBeenCalledWith(SPLIT);
        expect(supabase.rpc).not.toHaveBeenCalled();
        expect(openMoneyScan).not.toHaveBeenCalled();
        expect(mockStore.get(PENDING_WEB_AUDIT_KEY)).toBe(AUDIT);

        // Money Scan cannot land over the join screen however often Home re-runs.
        expect((await runDashboardHandoff(deps)).kind).toBe('held');
        expect(openMoneyScan).not.toHaveBeenCalled();

        // The invite was accepted: the join screen cleared its own key. The audit is next.
        joinScreenHandled('split');
        expect((await runDashboardHandoff(deps)).kind).toBe('web_audit');
        expect(supabase.rpc).toHaveBeenCalledTimes(1);
        expect(openMoneyScan).toHaveBeenCalledTimes(1);
        // ...and its code stays until Money Scan has loaded it.
        expect(mockStore.get(PENDING_WEB_AUDIT_KEY)).toBe(AUDIT);
    });
});
