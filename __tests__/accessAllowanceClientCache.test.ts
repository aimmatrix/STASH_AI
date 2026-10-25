/**
 * __tests__/accessAllowanceClientCache.test.ts
 *
 * `expired_allowance` rides in access_state's answer and is cached WITH the state (lib/access/accessClient.ts,
 * DECISIONS D26), so an expired member who opens the app offline still sees how many free expenses they had left
 * this week (and can queue one). An older server's answer, or a cache written before this build, simply has no
 * allowance (null): today's strict behaviour.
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

const ALLOWANCE = {
    enabled: true, per_week: 5, applies: true, used_this_week: 2, remaining: 3,
    week_start: '2026-10-19', resets_at: '2026-10-26T00:00:00+00:00',
};
const raw = (over: Record<string, unknown> = {}) => ({
    server_now: '2026-10-24T09:00:00Z', policy_version: 'fourteen_day_v1', member: true, eligibility: 'member',
    starts_enabled: true, enforcement_enabled: true, grant_hours: 336,
    grant: { id: 'g1', started_at: '2026-10-09T09:00:00Z', ends_at: '2026-10-23T09:00:00Z' }, experiment: null,
    entitled: false, independent_entitlement: false, core_enforced: true, ...over,
});
const KEY = 'access:state:v1:u1';
const HINT = { storefront: 'GBR', currency: 'GBP' };
const EXPECTED = { enabled: true, perWeek: 5, applies: true, usedThisWeek: 2, remaining: 3, resetsAt: Date.parse('2026-10-26T00:00:00Z') };

beforeEach(() => {
    for (const k of Object.keys(store)) delete store[k];
    mockRpc.mockReset();
});

it('the answer carries the allowance, parsed (the server\'s +00:00 timestamp becomes ms)', async () => {
    mockRpc.mockResolvedValue({ data: raw({ expired_allowance: ALLOWANCE }), error: null });
    const res = await fetchAccessState('u1', HINT);
    expect(res).toMatchObject({ ok: true, fromCache: false });
    expect(res.ok && res.state.expiredAllowance).toEqual(EXPECTED);
});

it('it is cached with the state, and offline the cached answer still has it', async () => {
    mockRpc.mockResolvedValue({ data: raw({ expired_allowance: ALLOWANCE }), error: null });
    await fetchAccessState('u1', HINT);
    expect(JSON.parse(store[KEY]).raw.expired_allowance).toEqual(ALLOWANCE);

    mockRpc.mockResolvedValue({ data: null, error: { message: 'Network request failed' } });
    const offline = await fetchAccessState('u1', HINT);
    expect(offline).toMatchObject({ ok: true, fromCache: true });
    expect(offline.ok && offline.state.expiredAllowance).toEqual(EXPECTED);
    expect((await readCachedAccess('u1'))?.state.expiredAllowance).toEqual(EXPECTED);
});

it('an older server (no key) and a cache written before this build have no allowance: today\'s rules', async () => {
    mockRpc.mockResolvedValue({ data: raw(), error: null });
    const res = await fetchAccessState('u1', HINT);
    expect(res.ok && res.state.expiredAllowance).toBeNull();

    store[KEY] = JSON.stringify({ raw: raw(), savedAt: Date.now() - 60_000 });
    expect((await readCachedAccess('u1'))?.state.expiredAllowance).toBeNull();
});

it('a malformed allowance does not poison the rest of the answer', async () => {
    mockRpc.mockResolvedValue({ data: raw({ expired_allowance: { enabled: true, per_week: 'many' } }), error: null });
    const res = await fetchAccessState('u1', HINT);
    expect(res).toMatchObject({ ok: true });
    expect(res.ok && res.state.expiredAllowance).toBeNull();
    expect(res.ok && res.state.member).toBe(true);
});
