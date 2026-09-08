import { webcrypto } from 'crypto';
import { signWinbackToken, verifyWinbackToken } from '../supabase/functions/_shared/winbackLink';
import { assertUserRateLimit } from '../supabase/functions/_shared/userRateLimit';
import { fetchRevenueCatState } from '../supabase/functions/_shared/revenueCatState';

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

function response(entitlements: object) {
    globalThis.fetch = jest.fn(async () => new Response(JSON.stringify({ subscriber: { entitlements } })));
}

test('current lifetime entitlement is permanent even alongside old subscription events', async () => {
    response({ stash_ai_pro: { product_identifier: 'stash_ai_pro_lifetime', expires_date: null } });
    expect(await fetchRevenueCatState('u', 'key')).toEqual({ isPro: true, expiresAt: null, productId: 'stash_ai_pro_lifetime' });
});

test('missing entitlement is free, but missing configuration, failed requests and malformed data are unknown', async () => {
    response({});
    expect((await fetchRevenueCatState('u', 'key')).isPro).toBe(false);
    await expect(fetchRevenueCatState('u', undefined)).rejects.toThrow();
    globalThis.fetch = jest.fn(async () => new Response('{}', { status: 503 }));
    await expect(fetchRevenueCatState('u', 'key')).rejects.toThrow();
    globalThis.fetch = jest.fn(async () => new Response('{}'));
    await expect(fetchRevenueCatState('u', 'key')).rejects.toThrow();
});

test('grace period remains active and expired purchases do not', async () => {
    const expires_date = new Date(Date.now() - 1000).toISOString();
    const grace_period_expires_date = new Date(Date.now() + 86400000).toISOString();
    response({ stash_ai_pro: { product_identifier: 'monthly', expires_date, grace_period_expires_date } });
    expect(await fetchRevenueCatState('u', 'key')).toMatchObject({ isPro: true, expiresAt: grace_period_expires_date });
    response({ stash_ai_pro: { product_identifier: 'monthly', expires_date } });
    expect((await fetchRevenueCatState('u', 'key')).isPro).toBe(false);
});
