/**
 * Executable tests for the shared server Pro gate (supabase/functions/_shared/auth.ts):
 * scheduled creator gifts, production-aware RevenueCat resolution, unknown vs
 * absent RevenueCat state, and server-recorded store evidence. Mocked provider:
 * this is not a live-store test.
 */
const mockProfile: { row: Record<string, unknown> | null; missingColumn?: boolean } = { row: null };
const mockUpdates: Record<string, unknown>[] = [];
const mockRpc = jest.fn();
let mockEnv: Record<string, string | undefined> = {};

jest.mock('https://esm.sh/@supabase/supabase-js@2', () => ({ createClient: jest.fn() }), { virtual: true });
(globalThis as any).Deno = { env: { get: (k: string) => mockEnv[k] } };

const { reconcileProEntitlement, creatorWindowActive } = require('../supabase/functions/_shared/auth');

const client: any = {
    from: () => {
        let columns = '';
        const q: any = {
            select: (c: string) => { columns = c; return q; }, eq: () => q,
            maybeSingle: async () => (mockProfile.missingColumn && columns.includes('creator_pro_from')
                ? { data: null, error: { message: 'column profiles.creator_pro_from does not exist' } }
                : { data: mockProfile.row, error: null }),
            update: (value: Record<string, unknown>) => { mockUpdates.push(value); return { eq: async () => ({ error: null }) }; },
        };
        return q;
    },
    rpc: (...args: unknown[]) => mockRpc(...args),
};
const DAY = 86400000;
const iso = (offset: number) => new Date(Date.now() + offset).toISOString();
const originalFetch = globalThis.fetch;
function rc(body: object | null, status = 200) {
    globalThis.fetch = jest.fn(async () => new Response(JSON.stringify(body ?? {}), { status })) as any;
}
const paidSubscriber = (extra: object = {}) => ({ subscriber: {
    entitlements: { stash_ai_pro: { product_identifier: 'stash_ai_pro_monthly', expires_date: iso(20 * DAY) } },
    subscriptions: { stash_ai_pro_monthly: { store: 'app_store', is_sandbox: false, period_type: 'normal',
        original_purchase_date: '2026-09-01T00:00:00Z', expires_date: iso(20 * DAY), ...extra } },
} });

beforeEach(() => {
    mockProfile.row = null; mockProfile.missingColumn = false; mockUpdates.length = 0; mockRpc.mockReset();
    mockRpc.mockResolvedValue({ data: null, error: null });
    mockEnv = { REVENUECAT_SECRET_API_KEY: 'sk_test_fixture' };
    globalThis.fetch = originalFetch;
});
afterAll(() => { globalThis.fetch = originalFetch; });

describe('creator gift windows', () => {
    test('a scheduled gift grants nothing before its start', async () => {
        mockProfile.row = { is_pro: false, creator_pro_from: iso(10 * DAY), creator_pro_until: iso(17 * DAY) };
        rc({ subscriber: { entitlements: {} } });
        expect(await reconcileProEntitlement(client, 'u1')).toBe(false);
        expect(mockUpdates).toEqual([]);
    });

    test('a started gift is Pro immediately and is written through for SQL gates', async () => {
        mockProfile.row = { is_pro: false, creator_pro_from: iso(-1000), creator_pro_until: iso(7 * DAY) };
        expect(await reconcileProEntitlement(client, 'u1')).toBe(true);
        expect(mockUpdates).toEqual([{ creator_pro_until: mockProfile.row.creator_pro_until }]);
    });

    test('exact boundaries: active at the start instant, inactive at the end instant', () => {
        const now = Date.parse('2026-11-01T00:00:00Z');
        const at = (from: string, until: string) => creatorWindowActive({ creator_pro_from: from, creator_pro_until: until }, now);
        expect(at('2026-11-01T00:00:00Z', '2026-11-08T00:00:00Z')).toBe(true);
        expect(at('2026-11-01T00:00:00.001Z', '2026-11-08T00:00:00Z')).toBe(false);
        expect(at('2026-10-25T00:00:00Z', '2026-11-01T00:00:00Z')).toBe(false);
        // A pre-2026-10-08 gift has no start and was active from its claim.
        expect(creatorWindowActive({ creator_pro_from: null, creator_pro_until: '2026-11-02T00:00:00Z' }, now)).toBe(true);
    });

    test('a gift that follows other access is still honoured once that access ends', async () => {
        mockProfile.row = { is_pro: true, subscription_current_period_end: iso(-1000),
            creator_pro_from: iso(-1000), creator_pro_until: iso(7 * DAY) };
        expect(await reconcileProEntitlement(client, 'u1')).toBe(true);
    });
});

describe('RevenueCat fallback', () => {
    test('sandbox-only purchase does not open server Pro for a normal account', async () => {
        mockProfile.row = { is_pro: false };
        rc(paidSubscriber({ is_sandbox: true }));
        expect(await reconcileProEntitlement(client, 'u1')).toBe(false);
        expect(mockUpdates).toEqual([]);
        expect(mockRpc).toHaveBeenCalledWith('record_store_subscription_evidence', { p_user: 'u1', p: null });
    });

    test('an allow-listed tester may use sandbox purchases', async () => {
        mockProfile.row = { is_pro: false };
        mockEnv.REVENUECAT_SANDBOX_ALLOWED_USER_IDS = 'u1';
        rc(paidSubscriber({ is_sandbox: true }));
        expect(await reconcileProEntitlement(client, 'u1')).toBe(true);
    });

    test('a real purchase ahead of the webhook is backfilled and its evidence recorded', async () => {
        mockProfile.row = { is_pro: false };
        rc(paidSubscriber());
        expect(await reconcileProEntitlement(client, 'u1')).toBe(true);
        expect(mockUpdates[0]).toMatchObject({ is_pro: true, subscription_status: 'active' });
        expect(mockRpc).toHaveBeenCalledWith('record_store_subscription_evidence',
            { p_user: 'u1', p: expect.objectContaining({ paid: true, period_type: 'normal', store: 'app_store' }) });
    });

    test('unknown RevenueCat state never grants and never revokes', async () => {
        mockProfile.row = { is_pro: false };
        rc(null, 503);
        expect(await reconcileProEntitlement(client, 'u1')).toBe(false);
        mockProfile.row = { is_pro: true, subscription_current_period_end: iso(DAY) };
        expect(await reconcileProEntitlement(client, 'u1', { alwaysAskRevenueCat: true })).toBe(true);
        expect(mockUpdates).toEqual([]);
        expect(mockRpc).not.toHaveBeenCalled();
    });

    test('sync refreshes evidence even when the DB already says Pro', async () => {
        mockProfile.row = { is_pro: true, subscription_current_period_end: iso(DAY) };
        rc(paidSubscriber());
        expect(await reconcileProEntitlement(client, 'u1', { alwaysAskRevenueCat: true })).toBe(true);
        expect(mockRpc).toHaveBeenCalledWith('record_store_subscription_evidence', expect.anything());
    });

    test('before the migration (no creator_pro_from column) DB grants still count', async () => {
        mockProfile.missingColumn = true;
        mockProfile.row = { is_pro: true, subscription_current_period_end: iso(DAY) };
        expect(await reconcileProEntitlement(client, 'u1')).toBe(true);
    });

    test('a missing secret key keeps the DB verdict', async () => {
        mockEnv = {};
        mockProfile.row = { is_pro: false };
        expect(await reconcileProEntitlement(client, 'u1')).toBe(false);
    });
});
