import { webcrypto } from 'crypto';
import { signWinbackToken, verifyWinbackToken } from '../supabase/functions/_shared/winbackLink';
import { assertUserRateLimit } from '../supabase/functions/_shared/userRateLimit';
import { fetchRevenueCatState, RevenueCatUnverifiableError, sandboxAllowedFor } from '../supabase/functions/_shared/revenueCatState';

Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

test('winback tokens expire and bind the user, touch and secret', async () => {
    const now = Date.UTC(2026, 8, 8);
    const token = await signWinbackToken('u1', 'secret', 'winback_monthly:1', now);
    expect(await verifyWinbackToken('u1', token, 'secret', 'winback_monthly:1', now)).toBe(true);
    expect(await verifyWinbackToken('u2', token, 'secret', 'winback_monthly:1', now)).toBe(false);
    expect(await verifyWinbackToken('u1', token, 'secret', 'winback_monthly:2', now)).toBe(false);
    expect(await verifyWinbackToken('u1', token, 'rotated', 'winback_monthly:1', now)).toBe(false);
    expect(await verifyWinbackToken('u1', token, 'secret', 'winback_monthly:1', now + 30 * 86400000)).toBe(false);
    expect(await verifyWinbackToken('u1', 'a'.repeat(64), 'secret', 'winback_monthly:1', now)).toBe(false);
});

test.each([null, undefined, 'true', 1])('malformed rate-limit result %p fails closed', async (data) => {
    const result = await assertUserRateLimit({ rpc: async () => ({ data, error: null }) }, 'u', [{ bucket: 'test', limit: 2, windowSecs: 60 }]);
    expect(result?.status).toBe(503);
});

test.each([true, false])('valid rate-limit result %p is respected', async (data) => {
    const result = await assertUserRateLimit({ rpc: async () => ({ data, error: null }) }, 'u', [{ bucket: 'test', limit: 2, windowSecs: 60 }]);
    expect(result?.status ?? null).toBe(data ? null : 429);
});

function response(entitlements: object, subscriptions: object = {}, non_subscriptions: object = {}) {
    globalThis.fetch = jest.fn(async () => new Response(JSON.stringify({ subscriber: { entitlements, subscriptions, non_subscriptions } })));
}
const DAY = 86400000;
const iso = (offset: number) => new Date(Date.now() + offset).toISOString();
const sub = (extra: object = {}) => ({ store: 'app_store', is_sandbox: false, period_type: 'normal',
    original_purchase_date: '2026-09-01T10:00:00Z', purchase_date: iso(-DAY), expires_date: iso(20 * DAY), ...extra });

test('current lifetime entitlement is permanent even alongside old subscription events', async () => {
    response({ stash_ai_pro: { product_identifier: 'stash_ai_pro_lifetime', expires_date: null } },
        { stash_ai_pro_monthly: sub({ expires_date: iso(-30 * DAY) }) },
        { stash_ai_pro_lifetime: [{ store: 'app_store', is_sandbox: false, purchase_date: iso(-DAY) }] });
    expect(await fetchRevenueCatState('u', 'key')).toMatchObject({ isPro: true, expiresAt: null, productId: 'stash_ai_pro_lifetime', lifetime: true });
});

test('missing entitlement is free, but missing configuration, failed requests and malformed data are unknown', async () => {
    response({});
    expect((await fetchRevenueCatState('u', 'key')).isPro).toBe(false);
    await expect(fetchRevenueCatState('u', undefined)).rejects.toThrow();
    globalThis.fetch = jest.fn(async () => new Response('{}', { status: 503 }));
    await expect(fetchRevenueCatState('u', 'key')).rejects.toThrow();
    globalThis.fetch = jest.fn(async () => new Response('{}'));
    await expect(fetchRevenueCatState('u', 'key')).rejects.toThrow();
    // An entitlement with no purchase record behind it: environment unknowable.
    response({ stash_ai_pro: { product_identifier: 'stash_ai_pro_monthly', expires_date: iso(DAY) } });
    await expect(fetchRevenueCatState('u', 'key')).rejects.toBeInstanceOf(RevenueCatUnverifiableError);
});

test('a record with an unparsable date is unusable, never read as "no expiry"', async () => {
    response({ stash_ai_pro: { product_identifier: 'stash_ai_pro_monthly', expires_date: iso(DAY) } },
        { stash_ai_pro_monthly: sub({ expires_date: 'not-a-date' }) });
    await expect(fetchRevenueCatState('u', 'key')).rejects.toBeInstanceOf(RevenueCatUnverifiableError);
    // Next to a valid production record, the bad one is skipped, not fatal.
    response({ stash_ai_pro: { product_identifier: 'stash_ai_pro_monthly', expires_date: iso(DAY) } },
        { stash_ai_pro_monthly: sub({ expires_date: 'not-a-date' }), stash_ai_pro_yearly: sub() });
    expect(await fetchRevenueCatState('u', 'key')).toMatchObject({ isPro: true, productId: 'stash_ai_pro_yearly' });
});

test('a sandbox-only subscriber is not production Pro unless allowed', async () => {
    response({ stash_ai_pro: { product_identifier: 'stash_ai_pro_monthly', expires_date: iso(DAY) } },
        { stash_ai_pro_monthly: sub({ is_sandbox: true, expires_date: iso(DAY) }) });
    const denied = await fetchRevenueCatState('u', 'key');
    expect(denied).toMatchObject({ isPro: false, sandboxIgnored: true, evidence: null });
    expect(await fetchRevenueCatState('u', 'key', { allowSandbox: true })).toMatchObject({ isPro: true, environment: 'sandbox', evidence: null });
});

test('mixed environments: a sandbox record neither grants nor hides a real paid one', async () => {
    response({ stash_ai_pro: { product_identifier: 'stash_ai_pro_monthly', expires_date: iso(60 * DAY) } }, {
        stash_ai_pro_monthly: sub({ is_sandbox: true, expires_date: iso(60 * DAY) }),
        stash_ai_pro_yearly: sub({ expires_date: iso(200 * DAY) }),
    });
    const state = await fetchRevenueCatState('u', 'key');
    expect(state).toMatchObject({ isPro: true, environment: 'production', productId: 'stash_ai_pro_yearly', sandboxIgnored: true });
    expect(state.evidence).toMatchObject({ product_id: 'stash_ai_pro_yearly', paid: true, store: 'app_store' });
    // Sandbox lifetime next to a production monthly: production monthly wins, not lifetime.
    response({ stash_ai_pro: { product_identifier: 'stash_ai_pro_lifetime', expires_date: null } },
        { stash_ai_pro_monthly: sub() },
        { stash_ai_pro_lifetime: [{ store: 'app_store', is_sandbox: true, purchase_date: iso(-DAY) }] });
    expect(await fetchRevenueCatState('u', 'key')).toMatchObject({ isPro: true, lifetime: false, productId: 'stash_ai_pro_monthly' });
});

test('evidence: trial is unpaid, refunds and family sharing are not evidence, promotional grants Pro but is not a purchase', async () => {
    const ent = { stash_ai_pro: { product_identifier: 'stash_ai_pro_monthly', expires_date: iso(DAY) } };
    response(ent, { stash_ai_pro_monthly: sub({ period_type: 'trial', expires_date: iso(7 * DAY) }) });
    expect((await fetchRevenueCatState('u', 'key')).evidence).toMatchObject({ period_type: 'trial', paid: false });
    response(ent, { stash_ai_pro_monthly: sub({ refunded_at: iso(-DAY) }) });
    expect(await fetchRevenueCatState('u', 'key')).toMatchObject({ isPro: false, evidence: null });
    response(ent, { stash_ai_pro_monthly: sub({ ownership_type: 'FAMILY_SHARED' }) });
    expect(await fetchRevenueCatState('u', 'key')).toMatchObject({ isPro: true, evidence: null });
    response({ stash_ai_pro: { product_identifier: 'rc_promo_stash_ai_pro_monthly', expires_date: iso(DAY) } },
        { rc_promo_stash_ai_pro_monthly: sub({ store: 'promotional' }) });
    expect(await fetchRevenueCatState('u', 'key')).toMatchObject({ isPro: true, environment: 'promotional', evidence: null });
});

test('evidence key is stable across renewals of one subscription', async () => {
    const ent = { stash_ai_pro: { product_identifier: 'stash_ai_pro_monthly', expires_date: iso(DAY) } };
    response(ent, { stash_ai_pro_monthly: sub({ purchase_date: iso(-40 * DAY) }) });
    const a = (await fetchRevenueCatState('u', 'key')).evidence!.subscription_key;
    response(ent, { stash_ai_pro_monthly: sub({ purchase_date: iso(-DAY), expires_date: iso(29 * DAY) }) });
    expect((await fetchRevenueCatState('u', 'key')).evidence!.subscription_key).toBe(a);
});

test('sandbox policy: env allowlist only (never a self-selectable profile flag), explicit allow/deny', () => {
    const env = (vars: Record<string, string>) => (k: string) => vars[k];
    expect(sandboxAllowedFor('u1', env({}))).toBe(false);
    expect(sandboxAllowedFor('u1', env({ REVENUECAT_SANDBOX_ALLOWED_USER_IDS: 'u0, u1' }))).toBe(true);
    expect(sandboxAllowedFor('u1', env({ REVENUECAT_SANDBOX_POLICY: 'deny', REVENUECAT_SANDBOX_ALLOWED_USER_IDS: 'u1' }))).toBe(false);
    expect(sandboxAllowedFor.length).toBe(2);
    expect(sandboxAllowedFor('u1', env({ REVENUECAT_SANDBOX_POLICY: 'allow' }))).toBe(true);
});

test('grace period remains active and expired purchases do not', async () => {
    const expires_date = new Date(Date.now() - 1000).toISOString();
    const grace_period_expires_date = new Date(Date.now() + 86400000).toISOString();
    response({ stash_ai_pro: { product_identifier: 'monthly', expires_date, grace_period_expires_date } },
        { monthly: sub({ expires_date, grace_period_expires_date }) });
    expect(await fetchRevenueCatState('u', 'key')).toMatchObject({ isPro: true, expiresAt: grace_period_expires_date });
    response({ stash_ai_pro: { product_identifier: 'monthly', expires_date } }, { monthly: sub({ expires_date }) });
    expect((await fetchRevenueCatState('u', 'key')).isPro).toBe(false);
});
