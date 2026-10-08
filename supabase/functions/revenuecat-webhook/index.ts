// Deno resolves URL imports; the Node ESLint resolver does not.
// eslint-disable-next-line import/no-unresolved
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { sendProductEmail } from '../_shared/email.ts';
import { fetchRevenueCatState, sandboxAllowedFor } from '../_shared/revenueCatState.ts';
import { creatorPromoConfirmation, creatorLifecycleEvent, storeOfferEvent } from '../_shared/creatorPromoWebhook.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isSupabaseUserId(id: string): boolean {
    return UUID_RE.test(id) && !id.startsWith('$RC');
}

async function captureAnalytics(
    event: string,
    distinctId: string,
    props: Record<string, unknown>,
): Promise<void> {
    const apiKey = Deno.env.get('POSTHOG_PROJECT_API_KEY');
    if (!apiKey) return;

    try {
        const res = await fetch('https://eu.posthog.com/capture/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                api_key: apiKey,
                event,
                distinct_id: distinctId,
                properties: props,
            }),
        });
        if (!res.ok) {
            const body = await res.text();
            console.warn('[revenuecat-webhook] PostHog capture failed:', res.status, body);
        }
    } catch (e) {
        console.warn('[revenuecat-webhook] PostHog capture error (continuing):',
            e instanceof Error ? e.message : e);
    }
}

function analyticsProps(eventPayload: Record<string, unknown>): Record<string, unknown> {
    const props: Record<string, unknown> = {};
    if (typeof eventPayload.product_id === 'string') props.product_id = eventPayload.product_id;
    if (typeof eventPayload.period_type === 'string') props.period_type = eventPayload.period_type;
    if (typeof eventPayload.store === 'string') props.store = eventPayload.store;
    const price = typeof eventPayload.price_in_purchased_currency === 'number'
        ? eventPayload.price_in_purchased_currency
        : (typeof eventPayload.price === 'number' ? eventPayload.price : null);
    if (price != null && Number.isFinite(price)) props.price = price;
    if (typeof eventPayload.currency === 'string') props.currency = eventPayload.currency;
    const pid = productIdOf(eventPayload);
    if (pid) props.plan = planFor(pid);
    return props;
}

const YEARLY_PATTERNS = /(?:\b(?:yearly|annual)\b)|(?:[_.\-:](?:yearly|annual|y|1y|12m))(?:$|[_.\-:])|(?:[_.\-:]?12m(?:$|[_.\-:]))|(?:[_.\-]1?y$)/i;

// One-time Lifetime purchase (Apple non-consumable `stash_ai_pro_lifetime`).
// Mirrors LIFETIME_PRODUCT_MARKER / detectCycle in lib/subscription.ts.
const LIFETIME_MARKER = 'lifetime';
type ProPlan = 'monthly' | 'yearly' | 'student_annual' | 'lifetime';

function isLifetimeProduct(productId: string): boolean {
    return productId.toLowerCase().includes(LIFETIME_MARKER);
}

function planFor(productId: string): ProPlan {
    const id = productId.toLowerCase();
    if (isLifetimeProduct(id)) return 'lifetime';
    const yearly = YEARLY_PATTERNS.test(id);
    if (yearly && id.includes('student')) return 'student_annual';
    return yearly ? 'yearly' : 'monthly';
}

function productIdOf(eventPayload: Record<string, unknown>): string {
    return typeof eventPayload.product_id === 'string' ? eventPayload.product_id : '';
}

/** Remove the tracked "Stash AI Pro" recurring rows — a Lifetime owner pays nothing monthly. */
async function clearStashProRecurringRows(supabase: SupabaseClient, userId: string): Promise<void> {
    await supabase.from('recurring_payments')
        .delete()
        .eq('user_id', userId)
        .eq('name', 'Stash AI Pro')
        .eq('source', 'stash_pro').throwOnError();
    await supabase.from('subscriptions')
        .update({ is_active: false })
        .eq('user_id', userId)
        .eq('merchant', 'Stash AI Pro').throwOnError();
}

async function applyActiveEntitlement(
    supabase: SupabaseClient,
    userId: string,
    eventPayload: Record<string, unknown>,
): Promise<void> {
    const expiresAt = typeof eventPayload.expiration_at_ms === 'number'
        ? new Date(eventPayload.expiration_at_ms).toISOString()
        : null;
    const productId = productIdOf(eventPayload);
    const plan = planFor(productId);

    if (plan === 'lifetime') {
        // Paid once, never expires: period_end stays NULL (the `_shared/auth.ts`
        // gate and the protect triggers treat NULL + pro_plan='lifetime' as
        // permanent), and there is no recurring bill to bookkeep — an earlier
        // monthly/annual row would otherwise keep charging safe-to-spend.
        await supabase.from('profiles').update({
            is_pro: true,
            subscription_status: 'active',
            subscription_current_period_end: null,
            subscription_tier: 'pro',
            pro_plan: 'lifetime',
        }).eq('id', userId).throwOnError();
        await clearStashProRecurringRows(supabase, userId);
        return;
    }

    await supabase.from('profiles').update({
        is_pro: true,
        subscription_status: 'active',
        subscription_current_period_end: expiresAt,
        pro_plan: plan,
    }).eq('id', userId).throwOnError();
    const isAnnual = YEARLY_PATTERNS.test(productId);
    const frequency = isAnnual ? 'yearly' : 'monthly';

    const nextDueDate = expiresAt
        ? new Date(expiresAt).toISOString().split('T')[0]
        : (() => {
            const d = new Date();
            if (isAnnual) d.setFullYear(d.getFullYear() + 1);
            else d.setMonth(d.getMonth() + 1);
            return d.toISOString().split('T')[0];
        })();

    const rcPrice = typeof eventPayload.price_in_purchased_currency === 'number'
        ? eventPayload.price_in_purchased_currency
        : (typeof eventPayload.price === 'number' ? eventPayload.price : null);
    // Transfers and delayed events may have no price for the current product.
    // Keep the existing amount instead of inventing a GBP price for another store.
    if (rcPrice == null || !Number.isFinite(rcPrice) || rcPrice <= 0) {
        await supabase.from('recurring_payments').update({ frequency, next_due_date: nextDueDate })
            .eq('user_id', userId).eq('name', 'Stash AI Pro').eq('source', 'stash_pro').throwOnError();
        return;
    }
    const proAmount = rcPrice;

    if (productId) {
        await supabase.from('recurring_payments').upsert({
            user_id: userId,
            name: 'Stash AI Pro',
            amount: proAmount,
            frequency,
            next_due_date: nextDueDate,
            source: 'stash_pro',
        }, { onConflict: 'user_id,name', ignoreDuplicates: false }).throwOnError();
    }
}

// ─── Student pricing tripwire ────────────────────────────────────────────────
// The app only shows student packages after a live server verification, but a
// store purchase can arrive from anywhere (scripted client, lapsed student still
// renewing). Nothing is revoked here: the paid period is honoured, the case is
// recorded so support can act at the September boundary.
const STUDENT_MARKER = 'student';
const STUDENT_FLAG_EVENTS = new Set(['INITIAL_PURCHASE', 'RENEWAL', 'PRODUCT_CHANGE', 'UNCANCELLATION']);

async function flagUnverifiedStudentPurchase(
    supabase: SupabaseClient,
    userId: string,
    eventType: string,
    eventPayload: Record<string, unknown>,
): Promise<void> {
    const productId = productIdOf(eventPayload);
    if (!STUDENT_FLAG_EVENTS.has(eventType) || !productId.toLowerCase().includes(STUDENT_MARKER)) return;
    try {
        const { data, error } = await supabase.from('student_verifications')
            .select('valid_until').eq('user_id', userId).maybeSingle();
        if (error) throw error;
        const validUntil = typeof data?.valid_until === 'string' ? Date.parse(data.valid_until) : NaN;
        if (Number.isFinite(validUntil) && validUntil > Date.now()) return;
        const reason = data ? 'verification_expired' : 'never_verified';
        const environment = typeof eventPayload.environment === 'string' ? eventPayload.environment : null;
        await supabase.from('student_pricing_flags')
            .insert({ user_id: userId, product_id: productId, event_type: eventType, reason, environment }).throwOnError();
        console.warn('[revenuecat-webhook] student product without live verification:', reason, eventType, userId);
    } catch (e) {
        // A tripwire must never fail the webhook; RevenueCat would retry the whole event.
        console.warn('[revenuecat-webhook] student flag failed (continuing):', e instanceof Error ? e.message : e);
    }
}

/** Internal (owner / QA / demo) accounts may test with sandbox purchases. */
async function isInternalAccount(supabase: SupabaseClient, userId: string): Promise<boolean> {
    try {
        const { data } = await supabase.from('profiles').select('is_internal').eq('id', userId).maybeSingle();
        return data?.is_internal === true;
    } catch {
        return false;
    }
}

/**
 * Server-owned evidence of the current production store subscription (or its
 * authoritative absence). Bookkeeping for retention/referral eligibility: a
 * failure is logged, never retried through RevenueCat.
 */
async function recordStoreEvidence(supabase: SupabaseClient, userId: string, evidence: unknown): Promise<void> {
    try {
        const { error } = await supabase.rpc('record_store_subscription_evidence', { p_user: userId, p: evidence });
        if (error) console.warn('[revenuecat-webhook] store evidence not recorded:', error.code, error.message);
    } catch (e) {
        console.warn('[revenuecat-webhook] store evidence threw (continuing):', e instanceof Error ? e.message : e);
    }
}

/**
 * Re-read current ownership, so an old monthly expiry cannot revoke Lifetime.
 * Production-aware: a SANDBOX event (or a sandbox purchase on the account)
 * resolves to the account's PRODUCTION truth unless the user is an allowed
 * tester, so a test purchase can neither grant general Pro nor revoke a real
 * one. An unknown lookup throws, the handler answers 503, RevenueCat retries.
 */
async function syncCurrentEntitlement(supabase: SupabaseClient, userId: string, event: Record<string, unknown>) {
    const allowSandbox = sandboxAllowedFor(userId, (k) => Deno.env.get(k), await isInternalAccount(supabase, userId));
    const state = await fetchRevenueCatState(userId, Deno.env.get('REVENUECAT_SECRET_API_KEY'), { allowSandbox });
    if (state.sandboxIgnored) console.warn('[revenuecat-webhook] sandbox purchase ignored for a non-tester account', userId);
    if (state.isPro) {
        await applyActiveEntitlement(supabase, userId, {
            // A transfer or delayed event may describe another product entirely.
            ...(state.productId === productIdOf(event) ? event : {}),
            product_id: state.productId,
            expiration_at_ms: state.expiresAt ? Date.parse(state.expiresAt) : null,
        });
    } else {
        await supabase.from('profiles').update({
            is_pro: false, subscription_status: 'inactive',
            subscription_current_period_end: state.expiresAt,
            pro_plan: null, subscription_tier: 'free',
        }).eq('id', userId).throwOnError();
        await clearStashProRecurringRows(supabase, userId);
    }
    await recordStoreEvidence(supabase, userId, state.evidence ?? null);
    return state;
}

async function fireSubscriptionAnalytics(
    eventType: string,
    userId: string,
    eventPayload: Record<string, unknown>,
): Promise<void> {
    const props = analyticsProps(eventPayload);

    if (eventType === 'INITIAL_PURCHASE' || eventType === 'NON_RENEWING_PURCHASE') {
        // A trial signup and a straight paid purchase both arrive as
        // INITIAL_PURCHASE — period_type is RC's only signal distinguishing
        // them. Fire both events for a trial signup: trial_started lets the
        // funnel measure trial→paid (paired with the RENEWAL
        // is_trial_conversion capture below) without disturbing whatever
        // already consumes subscription_started as "new subscriber, any kind".
        if (eventPayload.period_type === 'TRIAL') {
            await captureAnalytics('trial_started', userId, props);
        }
        await captureAnalytics('subscription_started', userId, props);
    } else if (eventType === 'RENEWAL' && eventPayload.is_trial_conversion === true) {
        await captureAnalytics('trial_converted', userId, props);
    } else if (eventType === 'EXPIRATION') {
        await captureAnalytics('subscription_expired', userId, props);
    } else if (eventType === 'BILLING_ISSUE') {
        await captureAnalytics('subscription_billing_issue', userId, props);
    }
}

/**
 * Subscription emails. Best-effort: a mail failure must never make the webhook
 * return non-2xx, or RevenueCat will retry the entitlement write.
 */
async function sendSubscriptionEmail(
    supabase: SupabaseClient,
    userId: string,
    template: 'pro_thanks' | 'subscription_cancelled',
    expiresAt: string | null,
): Promise<void> {
    try {
        const { data: userRes } = await supabase.auth.admin.getUserById(userId);
        if (!userRes?.user?.email) return;

        const { data: profile } = await supabase
            .from('profiles').select('full_name').eq('id', userId).maybeSingle();

        const accessEndsOn = expiresAt
            ? new Date(expiresAt).toLocaleDateString('en-GB', {
                day: 'numeric', month: 'long', year: 'numeric',
            })
            : null;

        await sendProductEmail({
            supabase,
            userId,
            email: userRes.user.email,
            template,
            vars: { name: profile?.full_name ?? null, accessEndsOn },
            // One "thanks for going Pro" per user, however many times they resubscribe
            // within a billing cycle; cancellations should always notify.
            once: template === 'pro_thanks',
        });
    } catch (err) {
        console.error('[revenuecat-webhook] subscription email failed:', err);
    }
}

/**
 * Calls a creator-promo ledger RPC without ever taking billing down with it.
 *
 * These functions ship in a migration that MUST be applied before this function
 * is deployed. If that order is inverted, the migration is rolled back, or
 * PostgREST has not reloaded its schema cache yet, the RPC is simply missing —
 * and EVERY real subscription event flows through this handler, so letting that
 * throw would 503 the whole estate's billing traffic. RevenueCat then retries
 * for roughly two and a half hours and drops the event, losing its analytics and
 * receipt emails permanently. A missing function is therefore logged and
 * skipped, while a genuine transient database error still throws so the event is
 * retried. CREATOR_PROMOS_ENABLED=false disables the feature without a redeploy.
 */
async function callCreatorLedger<T>(
    supabase: SupabaseClient,
    fn: 'confirm_creator_store_promo' | 'record_creator_subscription_event',
    args: Record<string, unknown>,
): Promise<T | null> {
    if (Deno.env.get('CREATOR_PROMOS_ENABLED') === 'false') return null;
    const { data, error } = await supabase.rpc(fn, args);
    if (!error) return data as T;
    const missing = error.code === 'PGRST202' ||
        /could not find the function|does not exist/i.test(error.message ?? '');
    if (missing) {
        console.warn(`[creator-promo] ${fn} is not deployed; skipping. Apply the creator_promos migration.`);
        return null;
    }
    throw error;
}

const STORE_OFFER_LEDGER_TIMEOUT_MS = 5000;

/**
 * Store-only creator ledger (migration 20260928160100): App Store custom offer
 * codes redeemed from a creator's apps.apple.com/redeem link never touch the
 * app, so this is the only place they can be attributed. Pure bookkeeping,
 * after every billing write: it swallows every failure (missing function,
 * database error, bad payload, a hang past the timeout) with a warning, so it
 * can never turn a 200 into a retry or delay the answer RevenueCat waits for.
 * CREATOR_PROMOS_ENABLED=false turns it off with the rest of the program.
 */
async function recordStoreOfferEvent(supabase: SupabaseClient, eventPayload: Record<string, unknown>): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        if (Deno.env.get('CREATOR_PROMOS_ENABLED') === 'false') return;
        const payload = storeOfferEvent(eventPayload);
        if (!payload) return;
        const timeout = new Promise<'timeout'>((resolve) => {
            timer = setTimeout(() => resolve('timeout'), STORE_OFFER_LEDGER_TIMEOUT_MS);
        });
        const result = await Promise.race([supabase.rpc('record_store_offer_event', { p: payload }), timeout]);
        if (result === 'timeout') {
            console.warn('[store-offer-code] record_store_offer_event timed out; skipped', payload.event_id);
        } else if (result?.error) {
            console.warn('[store-offer-code] record_store_offer_event failed (continuing):', result.error.code, result.error.message);
        }
    } catch (e) {
        console.warn('[store-offer-code] record_store_offer_event threw (continuing):', e instanceof Error ? e.message : e);
    } finally {
        if (timer !== undefined) clearTimeout(timer);
    }
}

export async function handleRevenueCatWebhook(req: Request): Promise<Response> {
    try {
        const authHeader = req.headers.get('Authorization');
        const expectedSecret = Deno.env.get('REVENUECAT_WEBHOOK_SECRET');

        // Fail CLOSED when the secret is unset — otherwise the expected value
        // becomes the literal "Bearer undefined" and anyone sending that header
        // could forge entitlement events (grant self Pro / strip others' Pro).
        if (!expectedSecret) {
            console.error('revenuecat-webhook: REVENUECAT_WEBHOOK_SECRET is not set — rejecting all calls');
            return new Response('Unauthorized', { status: 401 });
        }

        if (!authHeader || authHeader !== `Bearer ${expectedSecret}`) {
            return new Response('Unauthorized', { status: 401 });
        }

        if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
        let event;
        try { event = await req.json(); } catch { return new Response('Invalid JSON', { status: 400 }); }

        const supabase = createClient(
            Deno.env.get('SUPABASE_URL')!,
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
        );

        const eventPayload = event?.event ?? {};
        const userId = eventPayload.app_user_id as string | undefined;
        const eventType = eventPayload.type as string | undefined;

        if (typeof eventType !== 'string' || (eventType !== 'TRANSFER' && typeof userId !== 'string')) {
            return new Response('Missing fields', { status: 400 });
        }

        if (eventType === 'TEST') return new Response(JSON.stringify({ received: true }));
        const stateEvents = new Set([
            'INITIAL_PURCHASE', 'RENEWAL', 'PRODUCT_CHANGE', 'UNCANCELLATION',
            'NON_RENEWING_PURCHASE', 'CANCELLATION', 'BILLING_ISSUE', 'EXPIRATION',
            'SUBSCRIPTION_EXTENDED', 'TEMPORARY_ENTITLEMENT_GRANT', 'TRANSFER',
        ]);
        if (stateEvents.has(eventType)) {
            const ids = eventType === 'TRANSFER'
                ? [...(Array.isArray(eventPayload.transferred_from) ? eventPayload.transferred_from : []),
                   ...(Array.isArray(eventPayload.transferred_to) ? eventPayload.transferred_to : [])]
                : [userId];
            for (const id of new Set(ids)) {
                if (typeof id !== 'string' || !isSupabaseUserId(id)) continue;
                const state = await syncCurrentEntitlement(supabase, id, eventPayload);
                const allowSandbox = Deno.env.get('CREATOR_PROMOS_ALLOW_SANDBOX') === 'true';
                const creatorConfirmation = creatorPromoConfirmation(eventPayload, allowSandbox);
                let creatorGiftConfirmed = false;
                if (creatorConfirmation && id === creatorConfirmation.p_user_id) {
                    // A real DB failure still returns 503 so RevenueCat retries;
                    // the unique transaction and per-user ledger make retries safe.
                    const mode = await callCreatorLedger<string | null>(supabase, 'confirm_creator_store_promo', creatorConfirmation);
                    // Only a gift is "not a purchase". A renewing trial IS the start
                    // of a subscription and keeps its normal purchase email.
                    creatorGiftConfirmed = mode === 'gift';
                }
                const creatorEvent = creatorLifecycleEvent(eventPayload, allowSandbox);
                if (creatorEvent && id === creatorEvent.p_user_id) {
                    await callCreatorLedger(supabase, 'record_creator_subscription_event', creatorEvent);
                }
                await fireSubscriptionAnalytics(eventType, id, eventPayload);
                await flagUnverifiedStudentPurchase(supabase, id, eventType, eventPayload);
                if ((eventType === 'INITIAL_PURCHASE' || eventType === 'NON_RENEWING_PURCHASE') && state.isPro && !creatorGiftConfirmed) {
                    await sendSubscriptionEmail(supabase, id, 'pro_thanks', state.expiresAt);
                } else if (eventType === 'CANCELLATION' && !isLifetimeProduct(productIdOf(eventPayload)) &&
                    state.productId === productIdOf(eventPayload)) {
                    await sendSubscriptionEmail(supabase, id, 'subscription_cancelled', state.expiresAt);
                }
            }
        }

        // Every event, once, after all processing above has succeeded. Never throws.
        await recordStoreOfferEvent(supabase, eventPayload);

        return new Response(JSON.stringify({ received: true }), {
            headers: { 'Content-Type': 'application/json' },
        });
    } catch (error) {
        console.error('[revenuecat-webhook] reconciliation failed:', error instanceof Error ? error.message : 'Unknown error');
        return new Response('Reconciliation unavailable', { status: 503 });
    }
}

Deno.serve(handleRevenueCatWebhook);
