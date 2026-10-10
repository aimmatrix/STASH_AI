/**
 * Replaying the same RevenueCat event id must not double-grant or double-count.
 *
 * Two layers, both pinned here:
 *   1. The entitlement write is derived from a fresh RevenueCat read, never from
 *      the event, so replaying it writes the SAME columns (no additive "days",
 *      no second grant) - even with no ledger at all (migration not applied).
 *   2. Side effects (PostHog events, emails, creator ledger) are claimed once per
 *      event id via claim_revenuecat_webhook_event; a duplicate does nothing,
 *      an in-flight one asks RevenueCat to retry, an abandoned one is retried.
 * The SQL of the claim itself is exercised against a real Postgres in
 * scripts/audit/billing-truth-smoke.mjs.
 */
const mockState = jest.fn();
const mockEmail = jest.fn();
const mockWrites: { table: string; op: string; value: unknown }[] = [];
const mockRpcCalls: { fn: string; args: any }[] = [];
let mockRpcImpl: (fn: string, args: any) => { data: unknown; error: unknown } = () => ({ data: null, error: null });
let mockDbFailure = false;
let mockEnv: Record<string, string> = {};

jest.mock('../supabase/functions/_shared/revenueCatState', () => ({
    ...jest.requireActual('../supabase/functions/_shared/revenueCatState'),
    fetchRevenueCatState: (...args: unknown[]) => mockState(...args),
}));
jest.mock('../supabase/functions/_shared/email', () => ({ sendProductEmail: (...args: unknown[]) => mockEmail(...args) }));
jest.mock('https://esm.sh/@supabase/supabase-js@2', () => ({
    createClient: () => ({
        rpc: (fn: string, args: any) => {
            mockRpcCalls.push({ fn, args });
            const builder: any = Promise.resolve().then(() => mockRpcImpl(fn, args));
            builder.throwOnError = () => builder;
            return builder;
        },
        from: (table: string) => {
            const q: any = {
                update: (value: unknown) => { mockWrites.push({ table, op: 'update', value }); return q; },
                upsert: (value: unknown) => { mockWrites.push({ table, op: 'upsert', value }); return q; },
                delete: () => { mockWrites.push({ table, op: 'delete', value: null }); return q; },
                eq: () => q, select: () => q,
                maybeSingle: async () => ({ data: { full_name: 'Test' }, error: null }),
                throwOnError: async () => { if (mockDbFailure) throw new Error('DB unavailable'); return { error: null }; },
            };
            return q;
        },
        auth: { admin: { getUserById: async () => ({ data: { user: { email: 'payer@example.com' } } }) } },
    }),
}), { virtual: true });

(globalThis as any).Deno = { env: { get: (key: string) => key === 'REVENUECAT_WEBHOOK_SECRET' ? 'secret' : mockEnv[key] }, serve: jest.fn() };
const posthogBodies: any[] = [];
const realFetch = globalThis.fetch;
const { handleRevenueCatWebhook } = require('../supabase/functions/revenuecat-webhook/index');

const user = '11111111-1111-4111-8111-111111111111';
const START = Date.parse('2026-10-01T00:00:00Z');
const DAY = 86400000;
const purchase = {
    id: 'rc-event-1', type: 'INITIAL_PURCHASE', app_user_id: user, product_id: 'stash_ai_pro_monthly',
    environment: 'PRODUCTION', store: 'APP_STORE', period_type: 'NORMAL', currency: 'GBP',
    price_in_purchased_currency: 6.99, price: 9.2, event_timestamp_ms: START, purchased_at_ms: START,
    expiration_at_ms: START + 31 * DAY, transaction_id: 'tx-1', original_transaction_id: 'orig-1',
};
const request = (event: object) => new Request('https://example.com', {
    method: 'POST', headers: { Authorization: 'Bearer secret' }, body: JSON.stringify({ event }),
});
const proState = { isPro: true, productId: 'stash_ai_pro_monthly', expiresAt: new Date(START + 31 * DAY).toISOString(), lifetime: false, evidence: null };

/** A faithful in-memory copy of the SQL claim state machine (see the migration). */
function ledger() {
    const rows = new Map<string, { processed: boolean; startedAt: number }>();
    let now = 0;
    const impl = (fn: string, args: any) => {
        if (fn === 'claim_revenuecat_webhook_event') {
            const id = args.p.event_id as string;
            const row = rows.get(id);
            if (!row) { rows.set(id, { processed: false, startedAt: now }); return { data: 'new', error: null }; }
            if (!row.processed && now - row.startedAt >= 60_000) { row.startedAt = now; return { data: 'retry', error: null }; }
            return { data: row.processed ? 'duplicate' : 'in_flight', error: null };
        }
        if (fn === 'complete_revenuecat_webhook_event') {
            const row = rows.get(args.p_event_id);
            if (row) row.processed = true;
        }
        return { data: null, error: null };
    };
    return { impl, rows, advance: (ms: number) => { now += ms; } };
}

const profileWrites = () => mockWrites.filter(w => w.table === 'profiles');
const sideEffects = () => ({
    analytics: posthogBodies.map(b => b.event),
    emails: mockEmail.mock.calls.length,
    creatorRpc: mockRpcCalls.filter(c => /creator|store_offer/.test(c.fn)).length,
});

beforeEach(() => {
    mockWrites.length = 0; mockRpcCalls.length = 0; posthogBodies.length = 0;
    mockState.mockReset(); mockEmail.mockReset();
    mockState.mockResolvedValue(proState);
    mockRpcImpl = () => ({ data: null, error: null });
    mockDbFailure = false;
    mockEnv = { POSTHOG_PROJECT_API_KEY: 'phc_test' };
    globalThis.fetch = jest.fn(async (_url: string, init: any) => {
        posthogBodies.push(JSON.parse(init.body));
        return { ok: true, text: async () => '' };
    }) as any;
});
afterAll(() => { globalThis.fetch = realFetch; });

describe('replay with the event ledger', () => {
    test('the second delivery of one event id changes nothing and answers 200', async () => {
        const l = ledger();
        mockRpcImpl = l.impl;

        const first = await handleRevenueCatWebhook(request(purchase));
        expect(first.status).toBe(200);
        const afterFirst = { profile: profileWrites().length, effects: sideEffects() };
        expect(afterFirst.profile).toBe(1);
        expect(afterFirst.effects.analytics).toEqual(['subscription_started']);
        expect(afterFirst.effects.emails).toBe(1);

        const second = await handleRevenueCatWebhook(request(purchase));
        expect(second.status).toBe(200);
        expect(await second.json()).toEqual({ received: true, duplicate: true });
        // No second profile write, PostHog event, email or creator-ledger call.
        expect(profileWrites()).toHaveLength(afterFirst.profile);
        expect(sideEffects()).toEqual(afterFirst.effects);
        expect(mockState).toHaveBeenCalledTimes(1);
    });

    test('a different event id for the same purchase is a different event (a renewal still counts)', async () => {
        const l = ledger();
        mockRpcImpl = l.impl;
        await handleRevenueCatWebhook(request(purchase));
        await handleRevenueCatWebhook(request({ ...purchase, id: 'rc-event-2', type: 'RENEWAL' }));
        expect(posthogBodies.map(b => b.event)).toEqual(['subscription_started', 'subscription_renewed']);
    });

    test('an event being processed right now asks RevenueCat to retry (503) and does nothing', async () => {
        const l = ledger();
        mockRpcImpl = l.impl;
        l.rows.set(purchase.id, { processed: false, startedAt: 0 });
        l.advance(5_000);
        const res = await handleRevenueCatWebhook(request(purchase));
        expect(res.status).toBe(503);
        expect(profileWrites()).toHaveLength(0);
        expect(sideEffects()).toEqual({ analytics: [], emails: 0, creatorRpc: 0 });
    });

    test('a failed attempt is retried and then completes exactly once', async () => {
        const l = ledger();
        mockRpcImpl = l.impl;
        mockDbFailure = true;
        const failed = await handleRevenueCatWebhook(request(purchase));
        expect(failed.status).toBe(503);
        expect(l.rows.get(purchase.id)?.processed).toBe(false);

        mockDbFailure = false;
        l.advance(5 * 60_000); // RevenueCat's retry comes minutes later
        const retried = await handleRevenueCatWebhook(request(purchase));
        expect(retried.status).toBe(200);
        expect(l.rows.get(purchase.id)?.processed).toBe(true);
        expect(sideEffects().analytics).toEqual(['subscription_started']);

        const third = await handleRevenueCatWebhook(request(purchase));
        expect(await third.json()).toMatchObject({ duplicate: true });
        expect(sideEffects().analytics).toEqual(['subscription_started']);
    });

    test('the claim carries the event facts and no secrets', async () => {
        const l = ledger();
        mockRpcImpl = l.impl;
        await handleRevenueCatWebhook(request(purchase));
        const claim = mockRpcCalls.find(c => c.fn === 'claim_revenuecat_webhook_event')!.args.p;
        expect(claim).toEqual({
            event_id: 'rc-event-1', event_type: 'INITIAL_PURCHASE', app_user_id_kind: 'uuid', user_id: user,
            product_id: 'stash_ai_pro_monthly', store: 'APP_STORE', environment: 'production', period_type: 'NORMAL',
            currency: 'GBP', price_in_purchased_currency: 6.99, event_at_ms: START,
        });
    });
});

describe('replay without the ledger (migration not applied, or the claim fails)', () => {
    test.each([
        ['function missing', { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }],
        ['database error', { data: null, error: { code: '57014', message: 'statement timeout' } }],
    ])('%s: processes as before, never 503s billing', async (_label, outcome) => {
        mockRpcImpl = (fn) => fn === 'claim_revenuecat_webhook_event' ? outcome : { data: null, error: null };
        const res = await handleRevenueCatWebhook(request(purchase));
        expect(res.status).toBe(200);
        expect(profileWrites()).toHaveLength(1);
    });

    test('replaying writes the SAME entitlement (derived from RevenueCat, not additive) and the same PostHog uuid', async () => {
        mockRpcImpl = (fn) => fn === 'claim_revenuecat_webhook_event'
            ? { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }
            : { data: null, error: null };
        await handleRevenueCatWebhook(request(purchase));
        await handleRevenueCatWebhook(request(purchase));
        const [a, b] = profileWrites().map(w => w.value);
        expect(a).toEqual(b);
        expect(a).toEqual({
            is_pro: true, subscription_status: 'active', subscription_current_period_end: proState.expiresAt,
            pro_plan: 'monthly', subscription_tier: 'pro',
        });
        // Two deliveries, one PostHog event as far as PostHog is concerned.
        expect(posthogBodies).toHaveLength(2);
        expect(posthogBodies[0].uuid).toBe(posthogBodies[1].uuid);
        expect(posthogBodies[0].uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
        expect(posthogBodies[0].timestamp).toBe(new Date(START).toISOString());
    });

    test('a replayed expiry cannot revoke a newer purchase either (state is re-read, not replayed)', async () => {
        mockState.mockResolvedValue(proState); // the user has since renewed
        await handleRevenueCatWebhook(request({ ...purchase, id: 'old-expiry', type: 'EXPIRATION' }));
        await handleRevenueCatWebhook(request({ ...purchase, id: 'old-expiry', type: 'EXPIRATION' }));
        for (const w of profileWrites()) expect(w.value).toMatchObject({ is_pro: true, pro_plan: 'monthly' });
    });
});

describe('a subscription that ends by refund (the pre-September webhook left its bill row behind)', () => {
    test('CANCELLATION with the state no longer Pro clears Pro AND the bill rows, and reports a refund once', async () => {
        mockState.mockResolvedValue({ isPro: false, productId: null, expiresAt: new Date(START - DAY).toISOString(), lifetime: false, evidence: null });
        const res = await handleRevenueCatWebhook(request({
            ...purchase, id: 'rc-refund', type: 'CANCELLATION', cancel_reason: 'CUSTOMER_SUPPORT', expiration_at_ms: START - DAY,
        }));
        expect(res.status).toBe(200);
        expect(profileWrites()[0].value).toEqual({
            is_pro: false, subscription_status: 'inactive', subscription_current_period_end: new Date(START - DAY).toISOString(),
            pro_plan: null, subscription_tier: 'free',
        });
        expect(mockWrites.filter(w => w.op === 'delete').map(w => w.table)).toEqual(['recurring_payments']);
        expect(mockWrites.filter(w => w.table === 'subscriptions' && w.op === 'update')[0].value).toEqual({ is_active: false });
        expect(posthogBodies.map(b => b.event)).toEqual(['subscription_refunded']);
        expect(posthogBodies[0].properties).toMatchObject({ cancel_reason: 'CUSTOMER_SUPPORT', environment: 'production', plan: 'monthly' });
    });
});
