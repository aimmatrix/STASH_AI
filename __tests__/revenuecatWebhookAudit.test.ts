const mockState = jest.fn();
const mockCreatorConfirm = jest.fn();
const mockWrites: { table: string; value: unknown }[] = [];
let mockDbFailure = false;
jest.mock('../supabase/functions/_shared/revenueCatState', () => ({ fetchRevenueCatState: (...args: unknown[]) => mockState(...args) }));
jest.mock('../supabase/functions/_shared/email', () => ({ sendProductEmail: jest.fn() }));
jest.mock('https://esm.sh/@supabase/supabase-js@2', () => ({
    createClient: () => ({
        rpc: (...args: unknown[]) => ({ throwOnError: () => mockCreatorConfirm(...args) }),
        from: (table: string) => {
            const q: any = {
                update: (value: unknown) => { mockWrites.push({ table, value }); return q; },
                upsert: (value: unknown) => { mockWrites.push({ table, value }); return q; },
                delete: () => q, eq: () => q,
                throwOnError: async () => { if (mockDbFailure) throw new Error('DB unavailable'); return { error: null }; },
            };
            return q;
        },
        auth: { admin: { getUserById: async () => ({ data: { user: null } }) } },
    }),
}), { virtual: true });

(globalThis as any).Deno = { env: { get: (key: string) => key === 'REVENUECAT_WEBHOOK_SECRET' ? 'secret' : undefined }, serve: jest.fn() };
const { handleRevenueCatWebhook } = require('../supabase/functions/revenuecat-webhook/index');
const from = '11111111-1111-4111-8111-111111111111';
const to = '22222222-2222-4222-8222-222222222222';
const request = (event: object) => new Request('https://example.com', { method: 'POST', headers: { Authorization: 'Bearer secret' }, body: JSON.stringify({ event }) });
beforeEach(() => { mockWrites.length = 0; mockState.mockReset(); mockCreatorConfirm.mockReset(); mockCreatorConfirm.mockResolvedValue({data:true}); mockDbFailure = false; });

test('old monthly expiration cannot revoke a currently owned lifetime purchase', async () => {
    mockState.mockResolvedValue({ isPro: true, productId: 'stash_ai_pro_lifetime', expiresAt: null });
    const response = await handleRevenueCatWebhook(request({ type: 'EXPIRATION', app_user_id: from, product_id: 'stash_ai_pro_monthly' }));
    expect(response.status).toBe(200);
    expect(mockWrites.find(w => w.table === 'profiles')?.value).toMatchObject({ is_pro: true, pro_plan: 'lifetime', subscription_current_period_end: null });
    expect(mockWrites.some(w => w.table === 'recurring_payments')).toBe(false);
});

test('TRANSFER works without app_user_id and resolves both owners separately', async () => {
    mockState.mockImplementation(async (id: string) => id === from
        ? { isPro: false, expiresAt: null, productId: null }
        : { isPro: true, expiresAt: null, productId: 'stash_ai_pro_lifetime' });
    const response = await handleRevenueCatWebhook(request({ type: 'TRANSFER', transferred_from: [from, '$RCAnonymousID:a'], transferred_to: [to] }));
    expect(response.status).toBe(200);
    expect(mockState.mock.calls.map(c => c[0])).toEqual([from, to]);
    expect(mockWrites.filter(w => w.table === 'profiles').map(w => w.value)).toMatchObject([
        { is_pro: false, pro_plan: null }, { is_pro: true, pro_plan: 'lifetime' },
    ]);
});

test('refunded lifetime access is revoked when RevenueCat confirms no current entitlement', async () => {
    mockState.mockResolvedValue({ isPro: false, productId: null, expiresAt: null });
    expect((await handleRevenueCatWebhook(request({ type: 'CANCELLATION', app_user_id: from, product_id: 'stash_ai_pro_lifetime' }))).status).toBe(200);
    expect(mockWrites.find(w => w.table === 'profiles')?.value).toMatchObject({ is_pro: false, pro_plan: null });
});

test('lookup or database failure returns retryable 503', async () => {
    mockState.mockRejectedValueOnce(new Error('RC unavailable'));
    const event = { type: 'RENEWAL', app_user_id: from };
    expect((await handleRevenueCatWebhook(request(event))).status).toBe(503);
    expect(mockWrites).toEqual([]);
    mockState.mockResolvedValue({ isPro: true, expiresAt: null, productId: 'stash_ai_pro_lifetime' });
    mockDbFailure = true;
    expect((await handleRevenueCatWebhook(request(event))).status).toBe(503);
});

test('wrong bearer never reads RevenueCat or changes data', async () => {
    expect((await handleRevenueCatWebhook(new Request('https://example.com', { method: 'POST', body: '{}' }))).status).toBe(401);
    expect(mockState).not.toHaveBeenCalled();
    expect(mockWrites).toEqual([]);
});

test('creator confirmation is receipt-backed and persistence failures request a webhook retry', async () => {
    const start = Date.now();
    mockState.mockResolvedValue({ isPro:true, productId:'stash_ai_pro_monthly', expiresAt:new Date(start+30*86400000).toISOString() });
    const event = { type:'INITIAL_PURCHASE',app_user_id:from, product_id:'stash_ai_pro_monthly',
        environment:'PRODUCTION',store:'APP_STORE',price:0,offer_code:'CREATOR1M',
        id:'event1',transaction_id:'tx1',purchased_at_ms:start,expiration_at_ms:start+30*86400000,
        entitlement_ids:['stash_ai_pro'] };
    expect((await handleRevenueCatWebhook(request(event))).status).toBe(200);
    expect(mockCreatorConfirm).toHaveBeenCalledWith('confirm_creator_store_promo', expect.objectContaining({p_user_id:from,p_offer:'CREATOR1M'}));
    mockCreatorConfirm.mockRejectedValueOnce(new Error('ledger unavailable'));
    expect((await handleRevenueCatWebhook(request(event))).status).toBe(503);
});
