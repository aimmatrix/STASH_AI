// supabase/functions/stripe-bank-connect/index.ts
// Creates a Stripe Financial Connections session for bank linking (Pro only)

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

        if (!stripeSecretKey) {
            return new Response(
                JSON.stringify({ error: 'STRIPE_SECRET_KEY not configured' }),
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

        // ── 2. Pro gatekeeper ─────────────────────────────────────────────
        const { data: profile, error: profileError } = await serviceClient
            .from('profiles')
            .select('is_pro')
            .eq('id', userId)
            .single();

        if (profileError || !profile) {
            return new Response(
                JSON.stringify({ error: 'User profile not found' }),
                { status: 404, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
            );
        }

        if (!profile.is_pro) {
            return new Response(
                JSON.stringify({ error: 'Pro subscription required to connect a bank account.' }),
                { status: 403, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
            );
        }

        // ── 3. Get or create Stripe customer ──────────────────────────────
        const stripe = new Stripe(stripeSecretKey, { apiVersion: '2023-10-16' });
        let stripeCustomerId: string;

        const { data: existingCustomer } = await serviceClient
            .from('stripe_customers')
            .select('stripe_customer_id')
            .eq('user_id', userId)
            .single();

        if (existingCustomer?.stripe_customer_id) {
            stripeCustomerId = existingCustomer.stripe_customer_id;
        } else {
            const customer = await stripe.customers.create({
                email: user.email,
                metadata: { supabase_user_id: userId },
            });
            stripeCustomerId = customer.id;

            await serviceClient
                .from('stripe_customers')
                .upsert({
                    user_id: userId,
                    stripe_customer_id: stripeCustomerId,
                }, { onConflict: 'user_id' });
        }

        // ── 4. Create Financial Connections session ───────────────────────
        const session = await stripe.financialConnections.sessions.create({
            account_holder: { type: 'customer', customer: stripeCustomerId },
            permissions: ['balances', 'transactions'],
        });

        return new Response(
            JSON.stringify({ clientSecret: session.client_secret }),
            { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
        );

    } catch (err: any) {
        console.error('stripe-bank-connect error:', err.message);
        return new Response(
            JSON.stringify({
                error: err.message || 'Internal server error',
                type: err.type || 'unknown',
                code: err.code || 'unknown',
            }),
            { status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
        );
    }
});
