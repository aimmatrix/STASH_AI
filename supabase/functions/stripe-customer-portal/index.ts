// supabase/functions/stripe-customer-portal/index.ts
// Creates a Stripe Customer Portal session for subscription management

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

        // ── 2. Look up Stripe customer ────────────────────────────────────
        const { data: customerRow } = await serviceClient
            .from('stripe_customers')
            .select('stripe_customer_id')
            .eq('user_id', user.id)
            .single();

        if (!customerRow?.stripe_customer_id) {
            return new Response(
                JSON.stringify({ error: 'No Stripe customer found. Please subscribe first.' }),
                { status: 404, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
            );
        }

        // ── 3. Create portal session ──────────────────────────────────────
        const stripe = new Stripe(stripeSecretKey, { apiVersion: '2023-10-16' });

        const portalSession = await stripe.billingPortal.sessions.create({
            customer: customerRow.stripe_customer_id,
            return_url: 'stashai://profile',
        });

        return new Response(
            JSON.stringify({ url: portalSession.url }),
            { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
        );

    } catch (err: any) {
        console.error('stripe-customer-portal error:', err.message);
        return new Response(
            JSON.stringify({ error: err.message || 'Internal server error' }),
            { status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
        );
    }
});
