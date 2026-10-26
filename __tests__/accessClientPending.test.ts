/**
 * __tests__/accessClientPending.test.ts
 *
 * An access answer that is "not decided yet" (storefront_unknown, profile_pending,
 * verification_required) is never cached and never stands in for the network
 * (lib/access/accessClient.ts; P2, GAP P-G04). A cached "storefront_unknown" used
 * to decide the account's phase for up to 72 hours.
 */
import { fetchAccessState, prepareAccessOffer, readCachedAccess, startAccessPeriod } from '../lib/access/accessClient';

const store: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => store[k] ?? null),
        setItem: jest.fn(async (k: string, v: string) => { store[k] = v; }),
        multiRemove: jest.fn(async (keys: string[]) => { keys.forEach(k => delete store[k]); }),
        removeItem: jest.fn(async (k: string) => { delete store[k]; }),
    },
}));
jest.mock('uuid', () => ({ v4: () => 'uuid-1' }));
const mockRpc = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));

const raw = (over: Record<string, unknown> = {}) => ({
    server_now: '2026-10-24T09:00:00Z', policy_version: 'fourteen_day_v1', member: false, eligibility: 'eligible',
    starts_enabled: true, enforcement_enabled: true, grant_hours: 336, grant: null, experiment: null,
    entitled: false, independent_entitlement: false, core_enforced: false, ...over,
});
const KEY = 'access:state:v1:u1';
const HINT = { storefront: 'GBR', currency: 'GBP' };

beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k];
    mockRpc.mockReset();
});

describe('what is cached', () => {
    it.each(['storefront_unknown', 'profile_pending', 'verification_required'])('%s is returned but never written to the cache', async eligibility => {
        mockRpc.mockResolvedValue({ data: raw({ eligibility }), error: null });
        const res = await fetchAccessState('u1', HINT);
        expect(res).toMatchObject({ ok: true, fromCache: false });
        expect(store[KEY]).toBeUndefined();
    });

    it('a decided answer is cached as before', async () => {
        mockRpc.mockResolvedValue({ data: raw({ eligibility: 'eligible' }), error: null });
        await fetchAccessState('u1', HINT);
        expect(store[KEY]).toBeDefined();
    });
});

describe('what stands in for the network', () => {
    const cache = (eligibility: string) => { store[KEY] = JSON.stringify({ raw: raw({ eligibility }), savedAt: Date.now() - 60_000 }); };

    it('a cached pending answer (written by an earlier build) is ignored', async () => {
        cache('storefront_unknown');
        expect(await readCachedAccess('u1')).toBeNull();
    });

    it('offline with only a cached pending answer is "offline", not "storefront unknown"', async () => {
        cache('storefront_unknown');
        mockRpc.mockResolvedValue({ data: null, error: { message: 'Network request failed' } });
        expect(await fetchAccessState('u1', HINT)).toEqual({ ok: false, reason: 'offline' });
    });

    it('offline with a cached decided answer still uses it', async () => {
        cache('eligible');
        mockRpc.mockResolvedValue({ data: null, error: { message: 'Network request failed' } });
        expect(await fetchAccessState('u1', HINT)).toMatchObject({ ok: true, fromCache: true });
    });
});


describe('an older answer never replaces a newer one in the cache (F5)', () => {
    const deferredRpc = () => {
        let resolve!: (v: { data: unknown; error: null }) => void;
        const promise = new Promise<{ data: unknown; error: null }>(r => { resolve = r; });
        return { promise, resolve };
    };
    const started = (over: Record<string, unknown> = {}) => raw({
        member: true, eligibility: 'member', entitled: true,
        grant: { id: 'g1', started_at: '2026-10-24T08:00:00Z', ends_at: '2026-11-07T08:00:00Z' }, ...over,
    });

    it('a read that began before start_access_period was cached does not write its older answer over the grant', async () => {
        const slow = deferredRpc();
        mockRpc.mockReturnValueOnce(slow.promise);
        const read = fetchAccessState('u1', HINT);
        // The start lands and caches the grant while the read is still on the wire...
        mockRpc.mockResolvedValueOnce({ data: { status: 'started', state: started() }, error: null });
        expect(await startAccessPeriod('u1')).toMatchObject({ ok: true, status: 'started' });
        expect(JSON.parse(store[KEY]).raw.grant.id).toBe('g1');
        // ...then the old answer (no grant) comes back. It is returned to its caller, but not cached.
        slow.resolve({ data: raw({ eligibility: 'eligible' }), error: null });
        expect(await read).toMatchObject({ ok: true, fromCache: false });
        expect(JSON.parse(store[KEY]).raw.grant.id).toBe('g1');
    });

    it('the same for a prepare, which is also a write', async () => {
        const slow = deferredRpc();
        mockRpc.mockReturnValueOnce(slow.promise);
        const read = fetchAccessState('u1', HINT);
        mockRpc.mockResolvedValueOnce({ data: raw({ member: true, eligibility: 'member' }), error: null });
        await prepareAccessOffer('u1', HINT);
        expect(JSON.parse(store[KEY]).raw.member).toBe(true);
        slow.resolve({ data: raw({ eligibility: 'eligible' }), error: null });
        await read;
        expect(JSON.parse(store[KEY]).raw.member).toBe(true);
    });

    it('a read that begins after the write caches normally', async () => {
        mockRpc.mockResolvedValueOnce({ data: { status: 'started', state: started() }, error: null });
        await startAccessPeriod('u1');
        mockRpc.mockResolvedValueOnce({ data: started({ server_now: '2026-10-24T10:00:00Z' }), error: null });
        await fetchAccessState('u1', HINT);
        expect(JSON.parse(store[KEY]).raw.server_now).toBe('2026-10-24T10:00:00Z');
    });

    it('two plain reads do not block each other', async () => {
        mockRpc.mockResolvedValueOnce({ data: raw({ server_now: '2026-10-24T09:00:00Z' }), error: null });
        await fetchAccessState('u1', HINT);
        mockRpc.mockResolvedValueOnce({ data: raw({ server_now: '2026-10-24T09:05:00Z' }), error: null });
        await fetchAccessState('u1', HINT);
        expect(JSON.parse(store[KEY]).raw.server_now).toBe('2026-10-24T09:05:00Z');
    });
});
