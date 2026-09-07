import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { sendProductEmail } from '../_shared/email.ts';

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
        .eq('source', 'stash_pro');
    await supabase.from('subscriptions')
        .update({ is_active: false })
        .eq('user_id', userId)
        .eq('merchant', 'Stash AI Pro');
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
        }).eq('id', userId);
        await clearStashProRecurringRows(supabase, userId);
        return;
    }

    await supabase.from('profiles').update({
        is_pro: true,
        subscription_status: 'active',
        subscription_current_period_end: expiresAt,
        pro_plan: plan,
    }).eq('id', userId);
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
    const proAmount = (rcPrice != null && Number.isFinite(rcPrice) && rcPrice > 0)
        ? Math.round(rcPrice * 100) / 100
        : (isAnnual ? 49.99 : 4.99);

    if (productId) {
        await supabase.from('recurring_payments').upsert({
            user_id: userId,
            name: 'Stash AI Pro',
            amount: proAmount,
            frequency,
            next_due_date: nextDueDate,
            source: 'stash_pro',
        }, { onConflict: 'user_id,name', ignoreDuplicates: false });
    }
}

async function clearTransferredFromEntitlement(
    supabase: SupabaseClient,
    userId: string,
): Promise<void> {
    await supabase.from('profiles').update({
        is_pro: false,
        subscription_status: null,
    }).eq('id', userId);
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

Deno.serve(async (req) => {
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

    const event = await req.json();

    const supabase = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const eventPayload = event.event ?? {};
    const userId = eventPayload.app_user_id as string | undefined;
    const eventType = eventPayload.type as string | undefined;

    if (!userId || !eventType) {
        return new Response('Missing fields', { status: 400 });
    }

    // NON_RENEWING_PURCHASE is what RevenueCat sends for a non-consumable
    // (the Lifetime plan). It carries no expiration_at_ms.
    const activeEvents = [
        'INITIAL_PURCHASE', 'RENEWAL', 'PRODUCT_CHANGE',
        'UNCANCELLATION', 'NON_RENEWING_PURCHASE',
    ];
    const lifetimeProduct = isLifetimeProduct(productIdOf(eventPayload));

    const expiresAt = typeof eventPayload.expiration_at_ms === 'number'
        ? new Date(eventPayload.expiration_at_ms).toISOString()
        : null;
    const accessStillActive = expiresAt
        ? new Date(expiresAt).getTime() > Date.now()
        : false;

    if (eventType === 'TRANSFER') {
        const fromIds = Array.isArray(eventPayload.transferred_from)
            ? eventPayload.transferred_from as string[]
            : [];
        const toIds = Array.isArray(eventPayload.transferred_to)
            ? eventPayload.transferred_to as string[]
            : [];

        for (const fromId of fromIds) {
            if (!isSupabaseUserId(fromId)) continue;
            await clearTransferredFromEntitlement(supabase, fromId);
        }
        for (const toId of toIds) {
            if (!isSupabaseUserId(toId)) continue;
            await applyActiveEntitlement(supabase, toId, eventPayload);
        }
    } else if (activeEvents.includes(eventType)) {
        if (isSupabaseUserId(userId)) {
            await applyActiveEntitlement(supabase, userId, eventPayload);
            await fireSubscriptionAnalytics(eventType, userId, eventPayload);
            // Only the first purchase warrants a thank-you. RENEWAL,
            // PRODUCT_CHANGE and UNCANCELLATION must stay silent — a monthly
            // "thanks for subscribing" is an unsubscribe generator.
            if (eventType === 'INITIAL_PURCHASE' || eventType === 'NON_RENEWING_PURCHASE') {
                await sendSubscriptionEmail(supabase, userId, 'pro_thanks', expiresAt);
            }
        }

    } else if (eventType === 'CANCELLATION') {
        if (isSupabaseUserId(userId)) {
            // A refunded Lifetime purchase arrives here with no expiry: access
            // ends now, and the "your subscription was cancelled" mail does not
            // fit a one-time purchase (Apple sends the refund confirmation).
            await supabase.from('profiles').update({
                is_pro: accessStillActive,
                subscription_status: accessStillActive ? 'active' : 'inactive',
                subscription_current_period_end: expiresAt,
                ...(accessStillActive ? {} : { pro_plan: null }),
            }).eq('id', userId);
            if (lifetimeProduct) {
                await clearStashProRecurringRows(supabase, userId);
            } else {
                await sendSubscriptionEmail(supabase, userId, 'subscription_cancelled', expiresAt);
            }
        }

    } else if (eventType === 'BILLING_ISSUE') {
        if (isSupabaseUserId(userId)) {
            await supabase.from('profiles').update({
                is_pro: true,
                subscription_status: 'past_due',
                subscription_current_period_end: expiresAt,
            }).eq('id', userId);
            await fireSubscriptionAnalytics(eventType, userId, eventPayload);
        }

    } else if (eventType === 'EXPIRATION') {
        if (isSupabaseUserId(userId)) {
            await supabase.from('profiles').update({
                is_pro: false,
                subscription_status: 'inactive',
                subscription_current_period_end: expiresAt,
                pro_plan: null,
            }).eq('id', userId);

            await supabase.from('recurring_payments')
                .delete()
                .eq('user_id', userId)
                .eq('name', 'Stash AI Pro')
                .eq('source', 'stash_pro');

            await fireSubscriptionAnalytics(eventType, userId, eventPayload);
        }

    } else if (eventType === 'SUBSCRIBER_ALIAS') {
        console.log('Ignoring SUBSCRIBER_ALIAS for entitlement state');
    }

    return new Response(JSON.stringify({ received: true }), {
        headers: { 'Content-Type': 'application/json' },
    });
});
