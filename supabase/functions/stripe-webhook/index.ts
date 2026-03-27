// supabase/functions/stripe-webhook/index.ts
// Handles Stripe webhook events for Stash Pro subscription lifecycle

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import Stripe from 'stripe';

// Deno-compatible crypto provider for Stripe signature verification
const cryptoProvider = Stripe.createSubtleCryptoProvider();

// ── Status mapping ─────────────────────────────────────────────────────────
// profiles.subscription_status CHECK only allows these 5 values.
// Stripe may emit additional statuses ('incomplete', 'incomplete_expired',
// 'unpaid', 'paused') — map them to 'inactive' to avoid a constraint violation.
const ALLOWED_STATUSES = ['active', 'trialing', 'past_due', 'canceled', 'inactive'] as const;
type DbStatus = typeof ALLOWED_STATUSES[number];

function toDbStatus(stripeStatus: string): DbStatus {
    if ((ALLOWED_STATUSES as readonly string[]).includes(stripeStatus)) {
        return stripeStatus as DbStatus;
    }
    console.log(`Mapping unmapped Stripe status "${stripeStatus}" → "inactive"`);
    return 'inactive';
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', {
            headers: {
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
            },
        });
    }

    const stripeSecretKey    = Deno.env.get('STRIPE_SECRET_KEY')!;
    const webhookSecret      = Deno.env.get('STRIPE_WEBHOOK_SECRET')!;
    const supabaseUrl        = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const stripe        = new Stripe(stripeSecretKey, { apiVersion: '2023-10-16' });
    const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

    // ── 1. Read raw body BEFORE any JSON parsing ────────────────────────────
    const body      = await req.text();
    const signature = req.headers.get('stripe-signature');

    if (!signature) {
        return new Response(
            JSON.stringify({ error: 'Missing stripe-signature header' }),
            { status: 400, headers: { 'Content-Type': 'application/json' } },
        );
    }

    // ── 2. Verify webhook signature (failure → 400, do NOT retry) ──────────
    let event: Stripe.Event;
    try {
        event = await stripe.webhooks.constructEventAsync(
            body,
            signature,
            webhookSecret,
            undefined,
            cryptoProvider,
        );
    } catch (sigErr: any) {
        console.error('Webhook signature verification failed:', sigErr.message);
        return new Response(
            JSON.stringify({ error: `Signature verification failed: ${sigErr.message}` }),
            { status: 400, headers: { 'Content-Type': 'application/json' } },
        );
    }

    // ── 3. Process event (processing errors → 500 so Stripe retries) ────────
    try {
        switch (event.type) {

            // ── checkout.session.completed ───────────────────────────────
            case 'checkout.session.completed': {
                const session = event.data.object as Stripe.Checkout.Session;
                if (session.mode !== 'subscription') break;

                const customerId     = session.customer as string;
                const subscriptionId = session.subscription as string;

                // Prefer metadata set by stripe-create-checkout; fall back to customer table
                let userId: string | null = session.metadata?.supabase_user_id ?? null;
                if (!userId) {
                    const { data } = await serviceClient
                        .from('stripe_customers')
                        .select('user_id')
                        .eq('stripe_customer_id', customerId)
                        .single();
                    userId = data?.user_id ?? null;
                }

                if (!userId) {
                    console.error('checkout.session.completed: no user found for customer', customerId);
                    break;
                }

                // Fetch full subscription for accurate status & period end
                const subscription = await stripe.subscriptions.retrieve(subscriptionId);
                const dbStatus     = toDbStatus(subscription.status);
                const isPro        = ['active', 'trialing', 'past_due'].includes(subscription.status);

                await serviceClient
                    .from('profiles')
                    .update({
                        is_pro:                           isPro,
                        stripe_subscription_id:           subscriptionId,
                        subscription_status:              dbStatus,
                        subscription_current_period_end:  new Date(subscription.current_period_end * 1000).toISOString(),
                    })
                    .eq('id', userId);

                // Record payment as a transaction (idempotent via external_id unique index)
                if ((session.amount_total ?? 0) > 0) {
                    const { error: txErr } = await serviceClient
                        .from('transactions')
                        .insert({
                            user_id:      userId,
                            merchant:     'Stash Pro',
                            amount:       session.amount_total! / 100,
                            type:         'expense',
                            category:     'Subscriptions',
                            external_id:  session.id,
                            currency_code: (session.currency ?? 'gbp').toUpperCase(),
                        });

                    // 23505 = unique_violation — duplicate Stripe replay, safe to ignore
                    if (txErr && txErr.code !== '23505') {
                        console.error('Failed to insert subscription transaction:', txErr.message);
                    }
                }

                console.log(`✅ checkout.session.completed → user=${userId} status=${dbStatus} is_pro=${isPro}`);
                break;
            }

            // ── customer.subscription.updated ────────────────────────────
            case 'customer.subscription.updated': {
                const subscription = event.data.object as Stripe.Subscription;
                const dbStatus     = toDbStatus(subscription.status);
                const isPro        = ['active', 'trialing', 'past_due'].includes(subscription.status);

                // Update directly via stripe_subscription_id — no extra customer lookup needed
                await serviceClient
                    .from('profiles')
                    .update({
                        is_pro:                           isPro,
                        subscription_status:              dbStatus,
                        subscription_current_period_end:  new Date(subscription.current_period_end * 1000).toISOString(),
                    })
                    .eq('stripe_subscription_id', subscription.id);

                console.log(`✅ subscription.updated → sub=${subscription.id} status=${dbStatus} is_pro=${isPro}`);
                break;
            }

            // ── customer.subscription.deleted ────────────────────────────
            case 'customer.subscription.deleted': {
                const subscription = event.data.object as Stripe.Subscription;

                // Clear subscription fields and revoke Pro access
                await serviceClient
                    .from('profiles')
                    .update({
                        is_pro:                  false,
                        subscription_status:     'canceled',
                        stripe_subscription_id:  null,
                    })
                    .eq('stripe_subscription_id', subscription.id);

                console.log(`✅ subscription.deleted → sub=${subscription.id} is_pro=false`);
                break;
            }

            // ── invoice.payment_failed ───────────────────────────────────
            case 'invoice.payment_failed': {
                const invoice        = event.data.object as Stripe.Invoice;
                const subscriptionId = typeof invoice.subscription === 'string'
                    ? invoice.subscription
                    : (invoice.subscription as Stripe.Subscription | null)?.id ?? null;

                if (!subscriptionId) {
                    console.error('invoice.payment_failed: no subscription id on invoice', invoice.id);
                    break;
                }

                // Grace period — keep Pro access but flag as past_due
                await serviceClient
                    .from('profiles')
                    .update({ subscription_status: 'past_due' })
                    .eq('stripe_subscription_id', subscriptionId);

                console.log(`⚠️ invoice.payment_failed → sub=${subscriptionId} status=past_due (grace period)`);
                break;
            }

            default:
                console.log(`Unhandled event type: ${event.type}`);
        }

        return new Response(JSON.stringify({ received: true }), {
            status:  200,
            headers: { 'Content-Type': 'application/json' },
        });

    } catch (err: any) {
        // Processing error — 500 tells Stripe to retry delivery
        console.error('stripe-webhook processing error:', err.message, err.stack);
        return new Response(
            JSON.stringify({ error: err.message || 'Webhook handler failed' }),
            { status: 500, headers: { 'Content-Type': 'application/json' } },
        );
    }
});
