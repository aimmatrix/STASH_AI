/**
 * Sign-out and queued catch-up check-ins (lib/safeSignOut.ts): with the pilot on, queued facts are sent inside the same
 * budget before the clear, and any still queued are counted in the existing "not synced yet" warning. With the pilot off
 * nothing of the catch-up stack is loaded, read or sent.
 */
const mockClear = jest.fn();
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: { clear: (...a: unknown[]) => mockClear(...a), getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() },
}));
const mockQueued = { expenses: 0 };
jest.mock('../lib/offlineQueue', () => ({
    flushQueueSafe: jest.fn(async () => ({ synced: 0, failed: 0, parked: 0, started: true })),
    countUnsyncedForUser: async () => mockQueued.expenses,
    waitForLiveSaves: async () => true,
    beginSignOut: () => {},
    measureOfflineDiscard: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ supabase: { __client: true } }));

const mockPilot = { on: true };
const mockLoaded = jest.fn();
jest.mock('../lib/catchUpPilotFlag', () => { mockLoaded('flag'); return { catchUpPilotOn: () => mockPilot.on }; });
const mockFlushCatchUp = jest.fn();
jest.mock('../lib/catchUp/sync', () => { mockLoaded('sync'); return { flushCatchUpQueue: (...a: unknown[]) => mockFlushCatchUp(...a) }; });
jest.mock('../lib/catchUp/runtime', () => { mockLoaded('runtime'); return { runtimeDeps: { __deps: true } }; });
const mockLoadState = jest.fn();
jest.mock('../lib/catchUp/storage', () => { mockLoaded('storage'); return { loadState: (...a: unknown[]) => mockLoadState(...a) }; });
jest.mock('../lib/catchUp/storeModel', () => ({
    pendingOpCount: (state: { ops: { user_id: string }[]; user_id: string }) => state.ops.filter((o) => o.user_id === state.user_id).length,
}));

import { guardedSignOut } from '../lib/safeSignOut';

const U = 'aaaaaaaa-0000-4000-8000-000000000001';
const ops = (n: number) => ({ user_id: U, ops: Array.from({ length: n }, () => ({ user_id: U })) });
let order: string[];

beforeEach(() => {
    jest.clearAllMocks();
    order = [];
    mockPilot.on = true;
    mockQueued.expenses = 0;
    mockLoadState.mockResolvedValue(ops(0));
    mockFlushCatchUp.mockImplementation(async () => { order.push('flush-catchup'); return { sent: 1, remaining: 0, rejected: 0 }; });
    mockClear.mockImplementation(async () => { order.push('clear'); });
});

it('sends queued check-ins before the clear, and signs out without a prompt when they all went', async () => {
    mockLoadState.mockResolvedValue(ops(0));
    const confirmDiscard = jest.fn(async () => false);
    const outcome = await guardedSignOut({ signOut: async () => { order.push('signout'); }, userId: U, confirmDiscard, flushTimeoutMs: 500 });
    expect(outcome).toBe('signed_out');
    expect(mockFlushCatchUp).toHaveBeenCalledWith(U, { __deps: true }, { force: true });
    expect(confirmDiscard).not.toHaveBeenCalled();
    expect(order).toEqual(['flush-catchup', 'signout', 'clear']);
});

it('check-ins that could not be sent are counted in the same warning, with any queued expenses', async () => {
    mockQueued.expenses = 1;
    mockLoadState.mockResolvedValue(ops(2));
    mockFlushCatchUp.mockResolvedValue({ sent: 0, remaining: 2, rejected: 0 });
    const confirmDiscard = jest.fn(async () => false);
    const outcome = await guardedSignOut({ signOut: jest.fn(), userId: U, confirmDiscard, flushTimeoutMs: 500 });
    expect(confirmDiscard).toHaveBeenCalledWith(3);
    expect(outcome).toBe('kept');
    expect(mockClear).not.toHaveBeenCalled();
});

it('only check-ins waiting: the warning still appears and "Sign out anyway" proceeds', async () => {
    mockLoadState.mockResolvedValue(ops(1));
    const confirmDiscard = jest.fn(async () => true);
    const outcome = await guardedSignOut({ signOut: async () => undefined, userId: U, confirmDiscard, flushTimeoutMs: 500 });
    expect(confirmDiscard).toHaveBeenCalledWith(1);
    expect(outcome).toBe('signed_out');
    expect(mockClear).toHaveBeenCalledTimes(1);
});

it('a flush that never answers is abandoned at the budget and the leftover is counted', async () => {
    mockFlushCatchUp.mockImplementation(() => new Promise(() => undefined));
    mockLoadState.mockResolvedValue(ops(1));
    const confirmDiscard = jest.fn(async () => false);
    const started = Date.now();
    await guardedSignOut({ signOut: jest.fn(), userId: U, confirmDiscard, flushTimeoutMs: 60 });
    expect(Date.now() - started).toBeLessThan(2000);
    expect(confirmDiscard).toHaveBeenCalledWith(1);
});

it('a storage failure reading the queue never blocks sign-out', async () => {
    mockLoadState.mockRejectedValue(new Error('disk'));
    const outcome = await guardedSignOut({ signOut: async () => undefined, userId: U, confirmDiscard: jest.fn(), flushTimeoutMs: 200 });
    expect(outcome).toBe('signed_out');
});

describe('flag off', () => {
    it('reads nothing, sends nothing and adds nothing to the count', async () => {
        mockPilot.on = false;
        mockQueued.expenses = 2;
        const confirmDiscard = jest.fn(async () => false);
        await guardedSignOut({ signOut: jest.fn(), userId: U, confirmDiscard, flushTimeoutMs: 200 });
        expect(confirmDiscard).toHaveBeenCalledWith(2);
        expect(mockFlushCatchUp).not.toHaveBeenCalled();
        expect(mockLoadState).not.toHaveBeenCalled();
        expect(mockLoaded.mock.calls.map((c) => c[0])).not.toContain('sync');
        expect(mockLoaded.mock.calls.map((c) => c[0])).not.toContain('storage');
        expect(mockLoaded.mock.calls.map((c) => c[0])).not.toContain('runtime');
    });
});
