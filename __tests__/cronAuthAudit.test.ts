import { webcrypto } from 'crypto';
let mockMaster: string | null = 'current-master';
jest.mock('https://esm.sh/@supabase/supabase-js@2', () => ({ createClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: mockMaster ? { value: mockMaster } : null, error: null }) }) }) }) }) }), { virtual: true });
Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
(globalThis as any).Deno = { env: { get: (key: string) => ({ SUPABASE_URL: 'https://example.com', SUPABASE_SERVICE_ROLE_KEY: 'service', TRUELAYER_CRON_SECRET: 'retired-master', LIFECYCLE_CRON_SECRET: 'retired-master' })[key] } };
const { assertCronAuth } = require('../supabase/functions/_shared/cronAuth');

async function token(name: string) {
    const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode('current-master'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return Buffer.from(await webcrypto.subtle.sign('HMAC', key, new TextEncoder().encode(name))).toString('hex');
}
const request = (bearer: string) => new Request('https://example.com/promo-expiry', { headers: { Authorization: `Bearer ${bearer}` } });

test('only the endpoint-specific derived bearer is accepted', async () => {
    expect(await assertCronAuth(request(await token('promo-expiry')), 'LIFECYCLE_CRON_SECRET', 'promo-expiry')).toBeNull();
    for (const bearer of [await token('payday-autosave'), 'current-master', 'retired-master']) {
        expect((await assertCronAuth(request(bearer), 'LIFECYCLE_CRON_SECRET', 'promo-expiry'))?.status).toBe(401);
    }
});

test('database failure after cache expiry never restores retired environment credentials', async () => {
    const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 61000);
    mockMaster = null;
    try { expect((await assertCronAuth(request('retired-master'), 'LIFECYCLE_CRON_SECRET', 'promo-expiry'))?.status).toBe(401); }
    finally { mockMaster = 'current-master'; clock.mockRestore(); }
});
