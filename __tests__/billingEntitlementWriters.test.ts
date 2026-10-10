/**
 * The profile columns every server writer leaves behind for a RevenueCat-confirmed
 * state, and the store-evidence hand-off to SQL.
 *
 * Found in the 10 Oct 2026 billing reconciliation: real payers read
 * subscription_tier='free' (nothing ever set 'pro' for a monthly/yearly payer) and
 * the sync-entitlement / Pro-gate backfill never wrote pro_plan, so an account
 * reached only by that path (06230bf29f, yearly) kept pro_plan=null. Both writers
 * now share entitlementProfilePatch. docs/ops/billing-entitlement-writers-2026-10.md
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const mockUpdates: Record<string, unknown>[] = [];
const mockRpc = jest.fn();
let mockProfile: Record<string, unknown> = { is_pro: false };
let mockEnv: Record<string, string | undefined> = {};

jest.mock('https://esm.sh/@supabase/supabase-js@2', () => ({ createClient: jest.fn() }), { virtual: true });
(globalThis as any).Deno = { env: { get: (k: string) => mockEnv[k] } };

const { reconcileProEntitlementDetailed } = require('../supabase/functions/_shared/auth');
const { entitlementProfilePatch, proPlanFor, resolveRevenueCatSubscriber } = require('../supabase/functions/_shared/revenueCatState');

const client: any = {
    from: () => {
        const q: any = {
            select: () => q, eq: () => q,
            maybeSingle: async () => ({ data: mockProfile, error: null }),
            update: (value: Record<string, unknown>) => { mockUpdates.push(value); return { eq: async () => ({ error: null }) }; },
        };
        return q;
    },
    rpc: (...args: unknown[]) => mockRpc(...args),
};
const DAY = 86400000;
const iso = (offset: number) => new Date(Date.now() + offset).toISOString();
const originalFetch = globalThis.fetch;
const rc = (body: object | null, status = 200) => {
    globalThis.fetch = jest.fn(async () => new Response(JSON.stringify(body ?? {}), { status })) as any;
};
const subscriber = (productId: string, record: object = {}) => ({ subscriber: {
    entitlements: { stash_ai_pro: { product_identifier: productId, expires_date: iso(20 * DAY) } },
    subscriptions: { [productId]: { store: 'app_store', is_sandbox: false, period_type: 'normal',
        original_purchase_date: '2026-07-29T00:00:00Z', expires_date: iso(20 * DAY), ...record } },
} });

beforeEach(() => {
    mockUpdates.length = 0; mockRpc.mockReset(); mockRpc.mockResolvedValue({ data: null, error: null });
    mockProfile = { is_pro: false }; mockEnv = { REVENUECAT_SECRET_API_KEY: 'sk_test_fixture' };
    globalThis.fetch = originalFetch;
});
afterAll(() => { globalThis.fetch = originalFetch; });

describe('entitlementProfilePatch', () => {
    const end = '2026-11-03T00:00:00.000Z';
    test.each([
        ['stash_ai_pro_monthly', 'monthly', end],
        ['stash_ai_pro_yearly', 'yearly', end],
        ['stash_ai_pro_student_annual', 'student_annual', end],
        ['stash_ai_pro:annual', 'yearly', end],
        ['stash_ai_pro_lifetime', 'lifetime', null],
    ])('%s -> plan %s, tier pro, period end %s', (productId, plan, periodEnd) => {
        expect(entitlementProfilePatch({ isPro: true, expiresAt: end, productId })).toEqual({
            is_pro: true, subscription_status: 'active', subscription_current_period_end: periodEnd,
            pro_plan: plan, subscription_tier: 'pro',
        });
        expect(proPlanFor(productId)).toBe(plan);
    });

    test('not Pro: everything cleared, the end of access kept as history', () => {
        expect(entitlementProfilePatch({ isPro: false, expiresAt: end, productId: null })).toEqual({
            is_pro: false, subscription_status: 'inactive', subscription_current_period_end: end,
            pro_plan: null, subscription_tier: 'free',
        });
    });
});

describe('the sync-entitlement / Pro-gate backfill writes the same columns as the webhook', () => {
    test('a yearly payer reached only by sync gets plan=yearly and tier=pro (06230bf29f pattern)', async () => {
        mockProfile = { is_pro: false };
        rc(subscriber('stash_ai_pro_yearly'));
        const out = await reconcileProEntitlementDetailed(client, 'u1', { alwaysAskRevenueCat: true });
        expect(out).toEqual({ isPro: true, revenuecat: 'ok', evidence: 'recorded', backfilled: true });
        expect(mockUpdates).toHaveLength(1);
        expect(mockUpdates[0]).toMatchObject({ is_pro: true, subscription_status: 'active', pro_plan: 'yearly', subscription_tier: 'pro' });
    });

    test('a lifetime owner keeps a NULL period end', async () => {
        rc({ subscriber: {
            entitlements: { stash_ai_pro: { product_identifier: 'stash_ai_pro_lifetime', expires_date: null } },
            non_subscriptions: { stash_ai_pro_lifetime: [{ store: 'app_store', is_sandbox: false, purchase_date: '2026-09-09T00:00:00Z' }] },
        } });
        await reconcileProEntitlementDetailed(client, 'u1', { alwaysAskRevenueCat: true });
        expect(mockUpdates[0]).toMatchObject({ pro_plan: 'lifetime', subscription_current_period_end: null, subscription_tier: 'pro' });
    });
});

describe('what a reconcile reports (sync-entitlement response)', () => {
    test('fast path: DB already says Pro, RevenueCat not asked', async () => {
        mockProfile = { is_pro: true, subscription_status: 'active', subscription_current_period_end: iso(DAY) };
        expect(await reconcileProEntitlementDetailed(client, 'u1')).toEqual({
            isPro: true, revenuecat: 'skipped', evidence: 'not_attempted', backfilled: false,
        });
    });

    test('RevenueCat unreachable: DB verdict kept, and it says RevenueCat was unknown', async () => {
        mockProfile = { is_pro: true, subscription_status: 'active', subscription_current_period_end: iso(DAY) };
        rc(null, 503);
        expect(await reconcileProEntitlementDetailed(client, 'u1', { alwaysAskRevenueCat: true })).toEqual({
            isPro: true, revenuecat: 'unknown', evidence: 'not_attempted', backfilled: false,
        });
    });

    test('a missing RevenueCat key is the same "unknown", not a crash', async () => {
        mockEnv = {};
        mockProfile = { is_pro: false };
        expect((await reconcileProEntitlementDetailed(client, 'u1', { alwaysAskRevenueCat: true })).revenuecat).toBe('unknown');
    });

    test('free user with no subscription: absence is recorded (clears stale evidence), not Pro', async () => {
        rc({ subscriber: { entitlements: {} } });
        expect(await reconcileProEntitlementDetailed(client, 'u1', { alwaysAskRevenueCat: true })).toEqual({
            isPro: false, revenuecat: 'ok', evidence: 'absent', backfilled: false,
        });
        expect(mockRpc).toHaveBeenCalledWith('record_store_subscription_evidence', { p_user: 'u1', p: null });
    });

    test('a failing evidence write is reported as failed but never fails the request or the grant', async () => {
        mockProfile = { is_pro: false };
        rc(subscriber('stash_ai_pro_monthly'));
        mockRpc.mockResolvedValue({ data: null, error: { code: '42883', message: 'function does not exist' } });
        const out = await reconcileProEntitlementDetailed(client, 'u1', { alwaysAskRevenueCat: true });
        expect(out).toMatchObject({ isPro: true, evidence: 'failed', backfilled: true });
    });

    test('a thrown evidence write is reported as failed too', async () => {
        mockProfile = { is_pro: false };
        rc(subscriber('stash_ai_pro_monthly'));
        mockRpc.mockRejectedValue(new Error('network'));
        expect((await reconcileProEntitlementDetailed(client, 'u1', { alwaysAskRevenueCat: true })).evidence).toBe('failed');
    });
});

describe('store evidence: the payload the code sends is the payload the SQL accepts', () => {
    const sql = readFileSync(join(__dirname, '../supabase/migrations/20261008150000_free_access_hardening.sql'), 'utf8');
    const fn = sql.slice(sql.indexOf('create or replace function public.record_store_subscription_evidence'));
    const checks = sql.slice(sql.indexOf('create table if not exists public.store_subscription_evidence'));

    test('a production App Store monthly (the 10 Oct RevenueCat pack) resolves to evidence the RPC accepts', () => {
        const state = resolveRevenueCatSubscriber(subscriber('stash_ai_pro_monthly'));
        const ev = state.evidence;
        expect(ev).toMatchObject({ store: 'app_store', product_id: 'stash_ai_pro_monthly', period_type: 'normal', paid: true });
        // Every key the SQL function reads exists, and the CHECK constraints would pass.
        for (const key of ['subscription_key', 'product_id', 'store', 'period_type', 'paid', 'active_until', 'store_started_at']) {
            expect(fn).toContain(`p->>'${key}'`);
            expect(ev).toHaveProperty(key);
        }
        expect(checks).toContain("store ~ '^[a-z_]{1,32}$'");
        expect(ev.store).toMatch(/^[a-z_]{1,32}$/);
        expect(ev.product_id.length).toBeGreaterThan(0);
        expect(ev.subscription_key).toBeTruthy();
    });

    test('Play, promotional, sandbox and family-shared records never become evidence', () => {
        expect(resolveRevenueCatSubscriber(subscriber('stash_ai_pro_monthly', { store: 'promotional' })).evidence).toBeNull();
        expect(resolveRevenueCatSubscriber(subscriber('stash_ai_pro_monthly', { is_sandbox: true }), { allowSandbox: true }).evidence).toBeNull();
        expect(resolveRevenueCatSubscriber(subscriber('stash_ai_pro_monthly', { ownership_type: 'FAMILY_SHARED' })).evidence).toBeNull();
        expect(resolveRevenueCatSubscriber(subscriber('stash_ai_pro_monthly', { store: 'play_store' })).evidence).toMatchObject({ store: 'play_store', paid: true });
    });

    test('a free trial is evidence but not "paid"', () => {
        const ev = resolveRevenueCatSubscriber(subscriber('stash_ai_pro_monthly', { period_type: 'trial' })).evidence;
        expect(ev).toMatchObject({ period_type: 'trial', paid: false });
    });
});
