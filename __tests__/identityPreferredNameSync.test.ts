const mockStore = new Map<string, string>();
const mockRpc = jest.fn();
let mockProfileRead: () => Promise<{ data: unknown; error: unknown }> = async () => ({ data: { nickname: null }, error: null });
const mockEq = jest.fn((_col: string, _id: string) => ({ maybeSingle: () => mockProfileRead() }));

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockStore.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => { mockStore.set(k, v); }),
        removeItem: jest.fn(async (k: string) => { mockStore.delete(k); }),
    },
}));
let mockSessionId: string | null = 'user-a';
const mockGetSession = jest.fn(async () => ({ data: { session: mockSessionId ? { user: { id: mockSessionId } } : null }, error: null }));
jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getSession: () => mockGetSession(), getUser: jest.fn(() => { throw new Error('getUser is a network call'); }) },
        rpc: (...args: unknown[]) => mockRpc(...args),
        from: () => ({ select: () => ({ eq: (c: string, id: string) => mockEq(c, id) }) }),
    },
}));

import {
    flushPendingPreferredName,
    pendingPreferredNameKey,
    savePreferredNameAfterSignup,
} from '../lib/preferredNameSync';

const A = 'user-a';
const B = 'user-b';
const settle = () => new Promise<void>((r) => setImmediate(r));

beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    mockStore.clear();
    mockRpc.mockReset();
    mockEq.mockClear();
    mockSessionId = A;
    mockGetSession.mockClear();
    mockRpc.mockResolvedValue({ data: { ok: true, nickname: 'Zoë' }, error: null });
    mockProfileRead = async () => ({ data: { nickname: null }, error: null });
});

describe('savePreferredNameAfterSignup', () => {
    it('parks the record first, writes via set_nickname, then clears it', async () => {
        const onWritten = jest.fn();
        let keyDuringRpc: string | undefined;
        mockRpc.mockImplementation(async () => {
            keyDuringRpc = mockStore.get(pendingPreferredNameKey(A));
            return { data: { ok: true }, error: null };
        });
        expect(await savePreferredNameAfterSignup(A, '  Zoë  Ann ', onWritten)).toBe(true);
        // The record exists as soon as the promise resolves, before the RPC finishes.
        await settle();
        expect(JSON.parse(keyDuringRpc!).name).toBe('Zoë Ann');
        expect(mockRpc).toHaveBeenCalledTimes(1);
        expect(mockRpc).toHaveBeenCalledWith('set_nickname', { p_nickname: 'Zoë Ann' });
        expect(mockStore.has(pendingPreferredNameKey(A))).toBe(false);
        expect(onWritten).toHaveBeenCalledTimes(1);
    });

    it('does not overwrite an existing nickname', async () => {
        mockProfileRead = async () => ({ data: { nickname: 'Existing' }, error: null });
        await savePreferredNameAfterSignup(A, 'Zoë');
        await settle();
        expect(mockRpc).not.toHaveBeenCalled();
        expect(mockStore.has(pendingPreferredNameKey(A))).toBe(false);
    });

    it('keeps the record when the profile read fails or throws', async () => {
        mockProfileRead = async () => ({ data: null, error: { message: 'offline' } });
        await savePreferredNameAfterSignup(A, 'Zoë');
        await settle();
        expect(mockRpc).not.toHaveBeenCalled();
        expect(mockStore.has(pendingPreferredNameKey(A))).toBe(true);
        mockProfileRead = async () => { throw new Error('boom'); };
        expect(await flushPendingPreferredName(A)).toBe(false);
        expect(mockStore.has(pendingPreferredNameKey(A))).toBe(true);
    });

    it.each([
        ['error object', { data: null, error: { message: 'Network request failed' } }],
        ['unauthenticated', { data: { ok: false, code: 'unauthenticated' }, error: null }],
        ['unknown code', { data: { ok: false, code: 'weird' }, error: null }],
    ])('keeps the record for retry on %s', async (_label, response) => {
        mockRpc.mockResolvedValue(response);
        await savePreferredNameAfterSignup(A, 'Zoë');
        await settle();
        expect(mockStore.has(pendingPreferredNameKey(A))).toBe(true);
    });

    it('keeps the record when the RPC throws, and never throws itself', async () => {
        mockRpc.mockRejectedValue(new Error('network'));
        await expect(savePreferredNameAfterSignup(A, 'Zoë')).resolves.toBe(true);
        await settle();
        expect(mockStore.has(pendingPreferredNameKey(A))).toBe(true);
    });

    it.each(['invalid_length', 'invalid_chars', 'inappropriate', 'cooldown'])('drops the record on permanent refusal %s', async (code) => {
        mockRpc.mockResolvedValue({ data: { ok: false, code }, error: null });
        await savePreferredNameAfterSignup(A, 'Zoë');
        await settle();
        expect(mockStore.has(pendingPreferredNameKey(A))).toBe(false);
    });

    it('treats "unchanged" as success', async () => {
        mockRpc.mockResolvedValue({ data: { ok: true, unchanged: true }, error: null });
        await savePreferredNameAfterSignup(A, 'Zoë');
        await settle();
        expect(mockStore.has(pendingPreferredNameKey(A))).toBe(false);
    });

    it('is a no-op for blank, too-short and too-long names', async () => {
        for (const n of ['', '   ', 'J', 'a'.repeat(31), null, undefined]) {
            expect(await savePreferredNameAfterSignup(A, n)).toBe(false);
        }
        expect(mockStore.size).toBe(0);
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('never logs or throws with the name present on failure', async () => {
        const warn = jest.mocked(console.warn);
        mockRpc.mockResolvedValue({ data: { ok: false, code: 'inappropriate' }, error: null });
        await savePreferredNameAfterSignup(A, 'SecretName');
        await settle();
        expect(JSON.stringify(warn.mock.calls)).not.toContain('SecretName');
    });
});

describe('flushPendingPreferredName', () => {
    it('applies only the record keyed by that user id', async () => {
        mockSessionId = B;
        mockStore.set(pendingPreferredNameKey(A), JSON.stringify({ name: 'Alpha', createdAt: 'x' }));
        mockStore.set(pendingPreferredNameKey(B), JSON.stringify({ name: 'Bravo', createdAt: 'x' }));
        expect(await flushPendingPreferredName(B)).toBe(true);
        expect(mockRpc).toHaveBeenCalledTimes(1);
        expect(mockRpc).toHaveBeenCalledWith('set_nickname', { p_nickname: 'Bravo' });
        expect(mockEq).toHaveBeenCalledWith('id', B);
        expect(mockStore.has(pendingPreferredNameKey(A))).toBe(true);
        expect(mockStore.has(pendingPreferredNameKey(B))).toBe(false);
    });

    it('does nothing for a user with no record', async () => {
        expect(await flushPendingPreferredName('nobody')).toBe(false);
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('is single-flight: two concurrent calls make one RPC', async () => {
        mockStore.set(pendingPreferredNameKey(A), JSON.stringify({ name: 'Zoë', createdAt: 'x' }));
        const [x, y] = await Promise.all([flushPendingPreferredName(A), flushPendingPreferredName(A)]);
        expect(x).toBe(true);
        expect(y).toBe(true);
        expect(mockRpc).toHaveBeenCalledTimes(1);
    });

    it('clears a corrupt record that can never be valid, and survives unparsable JSON', async () => {
        mockStore.set(pendingPreferredNameKey(A), JSON.stringify({ name: 'x', createdAt: 'x' }));
        expect(await flushPendingPreferredName(A)).toBe(false);
        expect(mockStore.has(pendingPreferredNameKey(A))).toBe(false);
        mockStore.set(pendingPreferredNameKey(B), '{not json');
        await expect(flushPendingPreferredName(B)).resolves.toBe(false);
        expect(mockRpc).not.toHaveBeenCalled();
    });
});

describe('account switch between park and flush', () => {
    it('does not send A\'s name when the current session is account B, and keeps A\'s record', async () => {
        mockStore.set(pendingPreferredNameKey(A), JSON.stringify({ name: 'Alpha', createdAt: 'x' }));
        mockSessionId = B; // account switched while the flush was in flight
        expect(await flushPendingPreferredName(A)).toBe(false);
        expect(mockRpc).not.toHaveBeenCalled();
        expect(mockStore.has(pendingPreferredNameKey(A))).toBe(true);
    });

    it('re-checks the session AFTER the async profile read (switch mid-flight)', async () => {
        mockStore.set(pendingPreferredNameKey(A), JSON.stringify({ name: 'Alpha', createdAt: 'x' }));
        mockProfileRead = async () => { mockSessionId = B; return { data: { nickname: null }, error: null }; };
        expect(await flushPendingPreferredName(A)).toBe(false);
        expect(mockRpc).not.toHaveBeenCalled();
        expect(mockStore.has(pendingPreferredNameKey(A))).toBe(true);
    });

    it('signed out (no session) keeps the record and makes no RPC', async () => {
        mockStore.set(pendingPreferredNameKey(A), JSON.stringify({ name: 'Alpha', createdAt: 'x' }));
        mockSessionId = null;
        expect(await flushPendingPreferredName(A)).toBe(false);
        expect(mockRpc).not.toHaveBeenCalled();
        expect(mockStore.has(pendingPreferredNameKey(A))).toBe(true);
    });

    it('a failing getSession keeps the record and never throws', async () => {
        mockStore.set(pendingPreferredNameKey(A), JSON.stringify({ name: 'Alpha', createdAt: 'x' }));
        mockGetSession.mockRejectedValueOnce(new Error('storage'));
        await expect(flushPendingPreferredName(A)).resolves.toBe(false);
        expect(mockRpc).not.toHaveBeenCalled();
        expect(mockStore.has(pendingPreferredNameKey(A))).toBe(true);
    });

    it('still applies when the session matches', async () => {
        mockStore.set(pendingPreferredNameKey(A), JSON.stringify({ name: 'Alpha', createdAt: 'x' }));
        expect(await flushPendingPreferredName(A)).toBe(true);
        expect(mockRpc).toHaveBeenCalledWith('set_nickname', { p_nickname: 'Alpha' });
    });
});
