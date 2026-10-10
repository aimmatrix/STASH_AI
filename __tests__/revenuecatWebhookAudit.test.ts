const mockState = jest.fn();
const mockRpc = jest.fn();
const mockEmail = jest.fn();
const mockWrites: { table: string; value: unknown }[] = [];
let mockDbFailure = false;
let mockEnv: Record<string, string> = {};
jest.mock('../supabase/functions/_shared/revenueCatState', () => ({
    fetchRevenueCatState: (...args: unknown[]) => mockState(...args),
    sandboxAllowedFor: jest.requireActual('../supabase/functions/_shared/revenueCatState').sandboxAllowedFor,
    RevenueCatUnverifiableError: jest.requireActual('../supabase/functions/_shared/revenueCatState').RevenueCatUnverifiableError,
    entitlementProfilePatch: jest.requireActual('../supabase/functions/_shared/revenueCatState').entitlementProfilePatch,
    proPlanFor: jest.requireActual('../supabase/functions/_shared/revenueCatState').proPlanFor,
    isLifetimeProduct: jest.requireActual('../supabase/functions/_shared/revenueCatState').isLifetimeProduct,
    YEARLY_PATTERNS: jest.requireActual('../supabase/functions/_shared/revenueCatState').YEARLY_PATTERNS,
}));
jest.mock('../supabase/functions/_shared/email', () => ({ sendProductEmail: (...args: unknown[]) => mockEmail(...args) }));
jest.mock('https://esm.sh/@supabase/supabase-js@2', () => ({
    createClient: () => ({
        // supabase-js returns a thenable builder from rpc(); awaiting it yields
        // { data, error } and .throwOnError() returns the same builder. Modelling
        // both means a change in how the result is unwrapped fails here too.
        rpc: (...args: unknown[]) => {
            const builder: any = Promise.resolve().then(() => mockRpc(...args));
            builder.throwOnError = () => builder;
            return builder;
        },
        from: (table: string) => {
            const q: any = {
                update: (value: unknown) => { mockWrites.push({ table, value }); return q; },
                upsert: (value: unknown) => { mockWrites.push({ table, value }); return q; },
                delete: () => q, eq: () => q, select: () => q,
                maybeSingle: async () => ({ data: { full_name: 'Test' }, error: null }),
                throwOnError: async () => { if (mockDbFailure) throw new Error('DB unavailable'); return { error: null }; },
            };
            return q;
        },
        // A real, emailable account, so the purchase-email branch is observable.
        auth: { admin: { getUserById: async () => ({ data: { user: { email: 'payer@example.com' } } }) } },
    }),
}), { virtual: true });

(globalThis as any).Deno = { env: { get: (key: string) => key === 'REVENUECAT_WEBHOOK_SECRET' ? 'secret' : mockEnv[key] }, serve: jest.fn() };
const { handleRevenueCatWebhook } = require('../supabase/functions/revenuecat-webhook/index');
const from = '11111111-1111-4111-8111-111111111111';
const to = '22222222-2222-4222-8222-222222222222';
const request = (event: object) => new Request('https://example.com', { method: 'POST', headers: { Authorization: 'Bearer secret' }, body: JSON.stringify({ event }) });
beforeEach(() => {
    mockWrites.length = 0; mockState.mockReset(); mockEmail.mockReset(); mockRpc.mockReset();
    mockRpc.mockResolvedValue({ data: null, error: null });
    mockDbFailure = false; mockEnv = {};
});

const START = Date.parse('2026-10-01T00:00:00Z');
const MONTH_MS = 31 * 86400000;
/** An ordinary paying customer's renewal: no creator anything about it. */
const payerRenewal = {
    type: 'RENEWAL', app_user_id: from, product_id: 'stash_ai_pro_monthly',
    environment: 'PRODUCTION', store: 'APP_STORE', price: 6.99, id: 'ev-payer',
    transaction_id: 'tx-payer', original_transaction_id: 'orig-payer',
    event_timestamp_ms: START, purchased_at_ms: START, expiration_at_ms: START + MONTH_MS,
    entitlement_ids: ['stash_ai_pro'],
};
const creatorPurchase = {
    ...payerRenewal, type: 'INITIAL_PURCHASE', price: 0, offer_code: 'CREATOR1M',
    id: 'ev-creator', transaction_id: 'tx-creator', original_transaction_id: 'orig-creator',
};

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
    mockState.mockResolvedValue({ isPro: true, productId: 'stash_ai_pro_monthly', expiresAt: new Date(START + MONTH_MS).toISOString() });
    mockRpc.mockResolvedValue({ data: 'gift', error: null });
    expect((await handleRevenueCatWebhook(request(creatorPurchase))).status).toBe(200);
    expect(mockRpc).toHaveBeenCalledWith('confirm_creator_store_promo', expect.objectContaining({ p_user_id: from, p_offer: 'CREATOR1M' }));
    // The lifecycle ledger feeds conversion reporting and is the more consequential call.
    expect(mockRpc).toHaveBeenCalledWith('record_creator_subscription_event', expect.objectContaining({ p_user_id: from, p_type: 'INITIAL_PURCHASE' }));
    // Store evidence is bookkeeping and is called first; only the creator ledger fails here.
    mockRpc.mockImplementation(async (fn: string) => {
        if (fn === 'confirm_creator_store_promo') throw new Error('ledger unavailable');
        return { data: 'gift', error: null };
    });
    expect((await handleRevenueCatWebhook(request(creatorPurchase))).status).toBe(503);
});

test('sandbox purchases resolve to production truth unless the account is an allowed tester', async () => {
    mockState.mockResolvedValue({ isPro: false, productId: null, expiresAt: null, sandboxIgnored: true, evidence: null });
    const sandboxEvent = { ...payerRenewal, environment: 'SANDBOX' };
    expect((await handleRevenueCatWebhook(request(sandboxEvent))).status).toBe(200);
    expect(mockState).toHaveBeenLastCalledWith(from, undefined, { allowSandbox: false });
    // No general Pro from a sandbox-only account, and its evidence is an authoritative absence.
    expect(mockWrites.find(w => w.table === 'profiles')?.value).toMatchObject({ is_pro: false });
    expect(mockRpc).toHaveBeenCalledWith('record_store_subscription_evidence', { p_user: from, p: null });
    mockEnv = { REVENUECAT_SANDBOX_ALLOWED_USER_IDS: from };
    await handleRevenueCatWebhook(request(sandboxEvent));
    expect(mockState).toHaveBeenLastCalledWith(from, undefined, { allowSandbox: true });
    mockEnv = { REVENUECAT_SANDBOX_POLICY: 'deny', REVENUECAT_SANDBOX_ALLOWED_USER_IDS: from };
    await handleRevenueCatWebhook(request(sandboxEvent));
    expect(mockState).toHaveBeenLastCalledWith(from, undefined, { allowSandbox: false });
});

test('an unverifiable entitlement writes nothing and is not retried', async () => {
    const { RevenueCatUnverifiableError } = jest.requireActual('../supabase/functions/_shared/revenueCatState');
    mockState.mockRejectedValue(new RevenueCatUnverifiableError('no usable purchase record'));
    expect((await handleRevenueCatWebhook(request(payerRenewal))).status).toBe(200);
    expect(mockWrites.filter(w => w.table === 'profiles')).toEqual([]);
    expect(mockRpc).not.toHaveBeenCalledWith('record_store_subscription_evidence', expect.anything());
    expect(mockEmail).not.toHaveBeenCalled();
});

test('production store evidence is recorded, and its failure never fails billing', async () => {
    const evidence = { store: 'app_store', product_id: 'stash_ai_pro_monthly', period_type: 'normal', paid: true,
        active_until: new Date(START + MONTH_MS).toISOString(), subscription_key: 'app_store:stash_ai_pro_monthly:x', store_started_at: null };
    mockState.mockResolvedValue({ isPro: true, productId: 'stash_ai_pro_monthly', expiresAt: evidence.active_until, evidence });
    mockRpc.mockImplementation(async (fn: string) => fn === 'record_store_subscription_evidence'
        ? { data: null, error: { code: 'PGRST202', message: 'missing' } } : { data: null, error: null });
    expect((await handleRevenueCatWebhook(request(payerRenewal))).status).toBe(200);
    expect(mockRpc).toHaveBeenCalledWith('record_store_subscription_evidence', { p_user: from, p: evidence });
});

test('a real payer keeps working when the creator migration has not been applied yet', async () => {
    // The creator RPCs live in a migration that must land BEFORE this function is
    // deployed. Inverting that order used to 503 every billing event in the
    // estate; RevenueCat then retries for ~2.5h and drops the event, losing its
    // analytics and receipt email for good.
    mockState.mockResolvedValue({ isPro: true, productId: 'stash_ai_pro_monthly', expiresAt: new Date(START + MONTH_MS).toISOString() });
    mockRpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.record_creator_subscription_event' } });
    expect((await handleRevenueCatWebhook(request(payerRenewal))).status).toBe(200);
    expect(mockWrites.some(w => w.table === 'profiles')).toBe(true);
    // A genuine transient database fault must still be retried, not swallowed.
    mockRpc.mockResolvedValue({ data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } });
    expect((await handleRevenueCatWebhook(request(payerRenewal))).status).toBe(503);
    // And the whole feature can be switched off without redeploying the function.
    mockEnv = { CREATOR_PROMOS_ENABLED: 'false' };
    expect((await handleRevenueCatWebhook(request(payerRenewal))).status).toBe(200);
});

test('only a gift suppresses the purchase email; a creator trial is a real subscription', async () => {
    mockState.mockResolvedValue({ isPro: true, productId: 'stash_ai_pro_monthly', expiresAt: new Date(START + MONTH_MS).toISOString() });
    mockRpc.mockResolvedValue({ data: 'gift', error: null });
    await handleRevenueCatWebhook(request(creatorPurchase));
    expect(mockEmail).not.toHaveBeenCalled();

    mockEmail.mockReset();
    mockRpc.mockResolvedValue({ data: 'renewing_trial', error: null });
    await handleRevenueCatWebhook(request(creatorPurchase));
    expect(mockEmail).toHaveBeenCalledTimes(1);

    // Control: an ordinary paid purchase is unaffected by any of this.
    mockEmail.mockReset();
    mockRpc.mockResolvedValue({ data: null, error: null });
    await handleRevenueCatWebhook(request({ ...payerRenewal, type: 'INITIAL_PURCHASE' }));
    expect(mockEmail).toHaveBeenCalledTimes(1);
});

describe('store offer code ledger (record_store_offer_event)', () => {
    const storeCalls = () => mockRpc.mock.calls.filter(c => c[0] === 'record_store_offer_event');
    const sara = { ...payerRenewal, type: 'INITIAL_PURCHASE', price: 0, offer_code: 'SARA', id: 'ev-sara',
        transaction_id: 'tx-sara', original_transaction_id: 'orig-sara' };
    beforeEach(() => {
        mockState.mockResolvedValue({ isPro: true, productId: 'stash_ai_pro_monthly', expiresAt: new Date(START + MONTH_MS).toISOString() });
    });

    test('every store event is offered once, after all existing processing', async () => {
        expect((await handleRevenueCatWebhook(request(sara))).status).toBe(200);
        expect(storeCalls()).toEqual([['record_store_offer_event', { p: expect.objectContaining({
            event_id: 'ev-sara', offer_code: 'SARA', original_transaction_id: 'orig-sara', environment: 'PRODUCTION' }) }]]);
        // Only the replay-guard completion marker may come after it.
        expect(mockRpc.mock.calls.filter(c => c[0] !== 'complete_revenuecat_webhook_event').at(-1)?.[0]).toBe('record_store_offer_event');
        // A payer with no code is offered too: the database keeps it only for a tracked subscription.
        mockRpc.mockClear();
        await handleRevenueCatWebhook(request(payerRenewal));
        expect(storeCalls()).toEqual([['record_store_offer_event', { p: expect.objectContaining({ event_id: 'ev-payer', offer_code: null }) }]]);
        // Non-state events and anonymous RevenueCat ids are offered as well.
        mockRpc.mockClear();
        await handleRevenueCatWebhook(request({ ...payerRenewal, type: 'SUBSCRIPTION_PAUSED', app_user_id: '$RCAnonymousID:x', id: 'ev-anon' }));
        expect(storeCalls()).toEqual([['record_store_offer_event', { p: expect.objectContaining({ app_user_id: '$RCAnonymousID:x' }) }]]);
        expect(mockState).toHaveBeenCalledTimes(2);
    });

    test('a failing, missing or throwing ledger never changes the response', async () => {
        for (const outcome of [
            () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.record_store_offer_event' } }),
            () => ({ data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } }),
            () => { throw new Error('socket hang up'); },
        ]) {
            mockRpc.mockImplementation((fn: string) => fn === 'record_store_offer_event' ? outcome() : { data: null, error: null });
            const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
            const response = await handleRevenueCatWebhook(request(sara));
            expect(response.status).toBe(200);
            expect(await response.json()).toEqual({ received: true });
            expect(warn.mock.calls.map(c => String(c[0]))).toEqual([expect.stringContaining('[store-offer-code]')]);
            warn.mockRestore();
        }
    });

    test('a hung ledger call is abandoned after the timeout and still answers 200', async () => {
        jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] });
        try {
            mockRpc.mockImplementation((fn: string) => fn === 'record_store_offer_event' ? new Promise(() => {}) : { data: null, error: null });
            const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
            let settled = false;
            const pending = handleRevenueCatWebhook(request(sara)).then((r: Response) => { settled = true; return r; });
            await jest.advanceTimersByTimeAsync(4999);
            expect(settled).toBe(false);
            await jest.advanceTimersByTimeAsync(1);
            expect((await pending).status).toBe(200);
            expect(warn).toHaveBeenCalledWith(expect.stringContaining('timed out'), 'ev-sara');
            warn.mockRestore();
        } finally {
            jest.useRealTimers();
        }
    });

    test('nothing is offered when the event already failed, or the program is switched off', async () => {
        mockDbFailure = true;
        expect((await handleRevenueCatWebhook(request(sara))).status).toBe(503);
        expect(storeCalls()).toEqual([]);
        mockDbFailure = false;
        mockEnv = { CREATOR_PROMOS_ENABLED: 'false' };
        expect((await handleRevenueCatWebhook(request(sara))).status).toBe(200);
        expect(storeCalls()).toEqual([]);
    });
});
