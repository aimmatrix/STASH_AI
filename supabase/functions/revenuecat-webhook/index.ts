// Deno resolves URL imports; the Node ESLint resolver does not.
// eslint-disable-next-line import/no-unresolved
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { sendProductEmail } from '../_shared/email.ts';
import {
    entitlementProfilePatch,
    fetchRevenueCatState,
    isLifetimeProduct,
    proPlanFor,
    RevenueCatUnverifiableError,
    sandboxAllowedFor,
    YEARLY_PATTERNS,
} from '../_shared/revenueCatState.ts';
import { captureBody, ledgerPayload, subscriptionAnalyticsEvents, type AnalyticsEvent } from '../_shared/revenueCatAnalytics.ts';
import { creatorPromoConfirmation, creatorLifecycleEvent, storeOfferEvent } from '../_shared/creatorPromoWebhook.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isSupabaseUserId(id: string): boolean {
    return UUID_RE.test(id) && !id.startsWith('$RC');
}

const POSTHOG_CAPTURE_TIMEOUT_MS = 3000;
let warnedMissingPosthogKey = false;

/**
 * Server-side PostHog capture. Never throws and never holds the webhook for
 * long: a PostHog outage must not turn a billing event into a retry. The body
 * carries a deterministic uuid + the store event's timestamp (see
 * _shared/revenueCatAnalytics.ts), so a retried or replayed event is the same
 * PostHog event, not a second one.
 */
async function captureAnalytics(
    event: AnalyticsEvent,
    distinctId: string,
    eventPayload: Record<string, unknown>,
): Promise<void> {
    const apiKey = Deno.env.get('POSTHOG_PROJECT_API_KEY');
    if (!apiKey) {
        // Once per instance: a silently missing key is how billing analytics go dark unnoticed.
        if (!warnedMissingPosthogKey) {
            warnedMissingPosthogKey = true;
            console.warn('[revenuecat-webhook] POSTHOG_PROJECT_API_KEY is not set; billing analytics are off');
        }
        return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), POSTHOG_CAPTURE_TIMEOUT_MS);
    try {
        const res = await fetch('https://eu.posthog.com/capture/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(captureBody(apiKey, event, distinctId, eventPayload)),
            signal: controller.signal,
        });
        if (!res.ok) {
            const body = await res.text();
            console.warn('[revenuecat-webhook] PostHog capture failed:', event.name, res.status, body);
        }
    } catch (e) {
        console.warn('[revenuecat-webhook] PostHog capture error (continuing):', event.name,
            e instanceof Error ? e.message : e);
    } finally {
        clearTimeout(timer);
    }
}

// Plan detection lives in _shared/revenueCatState.ts (shared with the
// sync-entitlement backfill); the webhook keeps its old local names.
const planFor = proPlanFor;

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
        await supabase.from('profiles').update(
            entitlementProfilePatch({ isPro: true, expiresAt: null, productId }),
        ).eq('id', userId).throwOnError();
        await clearStashProRecurringRows(supabase, userId);
        return;
    }

    await supabase.from('profiles').update(
        entitlementProfilePatch({ isPro: true, expiresAt, productId }),
    ).eq('id', userId).throwOnError();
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
 * An UNVERIFIABLE one (Pro with no usable purchase record) returns null:
 * nothing is written, and retrying could never change the answer.
 */
async function syncCurrentEntitlement(supabase: SupabaseClient, userId: string, event: Record<string, unknown>) {
    const allowSandbox = sandboxAllowedFor(userId, (k) => Deno.env.get(k));
    let state;
    try {
        state = await fetchRevenueCatState(userId, Deno.env.get('REVENUECAT_SECRET_API_KEY'), { allowSandbox });
    } catch (e) {
        if (!(e instanceof RevenueCatUnverifiableError)) throw e;
        console.warn('[revenuecat-webhook] entitlement environment unverifiable; nothing written', userId);
        return null;
    }
    if (state.sandboxIgnored) console.warn('[revenuecat-webhook] sandbox purchase ignored for a non-tester account', userId);
    if (state.isPro) {
        await applyActiveEntitlement(supabase, userId, {
            // A transfer or delayed event may describe another product entirely.
            ...(state.productId === productIdOf(event) ? event : {}),
            product_id: state.productId,
            expiration_at_ms: state.expiresAt ? Date.parse(state.expiresAt) : null,
        });
    } else {
        await supabase.from('profiles').update(
            entitlementProfilePatch({ isPro: false, expiresAt: state.expiresAt, productId: null }),
        ).eq('id', userId).throwOnError();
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
    for (const event of subscriptionAnalyticsEvents(eventType, eventPayload)) {
        await captureAnalytics(event, userId, eventPayload);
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

type LedgerClaim = 'new' | 'retry' | 'duplicate' | 'in_flight' | 'untracked';

/**
 * Exactly-once guard for side effects (analytics, emails, creator ledgers).
 * The entitlement write is re-read from RevenueCat and idempotent, so a replay
 * can never double-grant; what a replay CAN do is count or email twice. The
 * claim (migration 20261010152555) lets exactly one delivery of an event id
 * through. Like every ledger here it must not take billing down: a missing
 * function (migration not applied yet) or any other claim failure degrades to
 * 'untracked', which behaves exactly as the webhook did before the ledger.
 */
async function claimEvent(supabase: SupabaseClient, eventPayload: Record<string, unknown>): Promise<LedgerClaim> {
    const payload = ledgerPayload(eventPayload);
    if (!payload) return 'untracked';
    try {
        const { data, error } = await supabase.rpc('claim_revenuecat_webhook_event', { p: payload });
        if (error) {
            console.warn('[revenuecat-webhook] event ledger unavailable; processing without the replay guard:', error.code, error.message);
            return 'untracked';
        }
        return data === 'new' || data === 'retry' || data === 'duplicate' || data === 'in_flight' ? data : 'untracked';
    } catch (e) {
        console.warn('[revenuecat-webhook] event ledger threw; processing without the replay guard:', e instanceof Error ? e.message : e);
        return 'untracked';
    }
}

async function completeEvent(supabase: SupabaseClient, eventPayload: Record<string, unknown>): Promise<void> {
    const eventId = typeof eventPayload.id === 'string' ? eventPayload.id : null;
    if (!eventId) return;
    try {
        const { error } = await supabase.rpc('complete_revenuecat_webhook_event', { p_event_id: eventId });
        if (error) console.warn('[revenuecat-webhook] event not marked processed:', error.code, error.message);
    } catch (e) {
        console.warn('[revenuecat-webhook] event completion threw (continuing):', e instanceof Error ? e.message : e);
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

        // Replay guard. A duplicate delivery changes nothing and answers 200; one
        // being processed right now answers 503 so RevenueCat retries after it.
        const claim = await claimEvent(supabase, eventPayload);
        if (claim === 'duplicate') {
            console.log('[revenuecat-webhook] duplicate event ignored', eventType, eventPayload.id);
            return new Response(JSON.stringify({ received: true, duplicate: true }), {
                headers: { 'Content-Type': 'application/json' },
            });
        }
        if (claim === 'in_flight') {
            return new Response('Event is being processed', { status: 503 });
        }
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
                if (typeof id !== 'string' || !isSupabaseUserId(id)) {
                    // Not one of our accounts (an anonymous RevenueCat id, or a transfer
                    // endpoint). Nothing to sync, but say so: the ledger row records it.
                    console.warn('[revenuecat-webhook] event for a non-user app_user_id skipped', eventType, eventPayload.id);
                    continue;
                }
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
                if ((eventType === 'INITIAL_PURCHASE' || eventType === 'NON_RENEWING_PURCHASE') && state?.isPro && !creatorGiftConfirmed) {
                    await sendSubscriptionEmail(supabase, id, 'pro_thanks', state.expiresAt);
                } else if (state && eventType === 'CANCELLATION' && !isLifetimeProduct(productIdOf(eventPayload)) &&
                    state.productId === productIdOf(eventPayload)) {
                    await sendSubscriptionEmail(supabase, id, 'subscription_cancelled', state.expiresAt);
                }
            }
        }

        // Every event, once, after all processing above has succeeded. Never throws.
        await recordStoreOfferEvent(supabase, eventPayload);
        await completeEvent(supabase, eventPayload);

        return new Response(JSON.stringify({ received: true }), {
            headers: { 'Content-Type': 'application/json' },
        });
    } catch (error) {
        console.error('[revenuecat-webhook] reconciliation failed:', error instanceof Error ? error.message : 'Unknown error');
        return new Response('Reconciliation unavailable', { status: 503 });
    }
}

Deno.serve(handleRevenueCatWebhook);
