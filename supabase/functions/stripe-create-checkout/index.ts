// supabase/functions/stripe-create-checkout/index.ts
// Creates a Stripe Checkout Session for Stash Pro subscription

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import Stripe from 'https://esm.sh/stripe@14.19.0?target=deno';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    };
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: getCorsHeaders(req) });
    }

    try {
        // ── 1. Validate caller JWT ────────────────────────────────────────
        const authHeader = req.headers.get('Authorization');
        if (!authHeader) {
            return new Response(
                JSON.stringify({ error: 'Missing Authorization header' }),
                { status: 401, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
            );
        }

        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
        const stripeSecretKey = Deno.env.get('STRIPE_SECRET_KEY');
        const stripePriceId = Deno.env.get('STRIPE_PRICE_ID');

        if (!stripeSecretKey) {
            return new Response(
                JSON.stringify({ error: 'STRIPE_SECRET_KEY not configured' }),
                { status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
            );
        }

        if (!stripePriceId) {
            return new Response(
                JSON.stringify({ error: 'STRIPE_PRICE_ID not configured' }),
                { status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
            );
        }

        const userClient = createClient(supabaseUrl, supabaseAnonKey, {
            global: { headers: { Authorization: authHeader } },
        });
        const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

        const { data: { user }, error: authError } = await userClient.auth.getUser();
        if (authError || !user) {
            return new Response(
                JSON.stringify({ error: 'Invalid or expired session' }),
                { status: 401, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
            );
        }

        const userId = user.id;
        const userEmail = user.email;

        // ── 2. Get or create Stripe customer ──────────────────────────────
        const stripe = new Stripe(stripeSecretKey, { apiVersion: '2023-10-16' });

        let stripeCustomerId: string;

        // Check if customer already exists
        const { data: existingCustomer } = await serviceClient
            .from('stripe_customers')
            .select('stripe_customer_id')
            .eq('user_id', userId)
            .single();

        if (existingCustomer?.stripe_customer_id) {
            stripeCustomerId = existingCustomer.stripe_customer_id;
        } else {
            // Create new Stripe customer
            const customer = await stripe.customers.create({
                email: userEmail,
                metadata: { supabase_user_id: userId },
            });
            stripeCustomerId = customer.id;

            // Store mapping
            await serviceClient
                .from('stripe_customers')
                .upsert({
                    user_id: userId,
                    stripe_customer_id: stripeCustomerId,
                }, { onConflict: 'user_id' });
        }

        // ── 3. Create Checkout Session ────────────────────────────────────
        const session = await stripe.checkout.sessions.create({
            customer: stripeCustomerId,
            mode: 'subscription',
            line_items: [{ price: stripePriceId, quantity: 1 }],
            subscription_data: {
                trial_period_days: 7,
            },
            success_url: 'stashai://subscription-success',
            cancel_url: 'stashai://subscription-cancel',
            metadata: { supabase_user_id: userId },
        });

        return new Response(
            JSON.stringify({ url: session.url }),
            { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
        );

    } catch (err: any) {
        console.error('stripe-create-checkout error:', err.message);
        return new Response(
            JSON.stringify({ error: err.message || 'Internal server error' }),
            { status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
        );
    }
});
