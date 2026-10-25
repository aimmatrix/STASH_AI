/**
 * __tests__/accessClientPending.test.ts
 *
 * An access answer that is "not decided yet" (storefront_unknown, profile_pending,
 * verification_required) is never cached and never stands in for the network
 * (lib/access/accessClient.ts; P2, GAP P-G04). A cached "storefront_unknown" used
 * to decide the account's phase for up to 72 hours.
 */
import { fetchAccessState, readCachedAccess } from '../lib/access/accessClient';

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
