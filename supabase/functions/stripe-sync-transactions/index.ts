// supabase/functions/stripe-sync-transactions/index.ts
// Syncs transactions from a connected Stripe Financial Connections account (Pro only)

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
                JSON.stringify({ error: 'Pro subscription required to sync bank transactions.' }),
                { status: 403, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
            );
        }

        // ── 3. Parse request body ─────────────────────────────────────────
        const { accountId } = await req.json();
        if (!accountId || typeof accountId !== 'string') {
            return new Response(
                JSON.stringify({ error: 'Missing or invalid accountId' }),
                { status: 400, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
            );
        }

        const stripe = new Stripe(stripeSecretKey, { apiVersion: '2023-10-16' });

        // ── 3b. Verify the FC account belongs to THIS caller (anti-IDOR) ──
        // Every Financial Connections account is bound at connect time to the
        // caller's own Stripe customer (stripe-bank-connect creates the FC
        // session with account_holder.customer = the user's stripe_customers
        // row). Without re-checking that binding, a caller could pass another
        // user's `fca_…` id and import THEIR bank transactions as their own.
        const { data: customerRow } = await serviceClient
            .from('stripe_customers')
            .select('stripe_customer_id')
            .eq('user_id', userId)
            .maybeSingle();

        if (!customerRow?.stripe_customer_id) {
            return new Response(
                JSON.stringify({ error: 'No linked bank connection for this account.' }),
                { status: 403, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
            );
        }

        let fcAccount: any;
        try {
            fcAccount = await stripe.financialConnections.accounts.retrieve(accountId);
        } catch (_e) {
            return new Response(
                JSON.stringify({ error: 'Unknown or inaccessible account.' }),
                { status: 400, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
            );
        }

        const holder = fcAccount?.account_holder?.customer;
        const ownerCustomerId = typeof holder === 'string' ? holder : (holder?.id ?? null);

        if (!ownerCustomerId || ownerCustomerId !== customerRow.stripe_customer_id) {
            return new Response(
                JSON.stringify({ error: 'This account is not linked to your profile.' }),
                { status: 403, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
            );
        }

        // ── 4. Fetch transactions from Stripe (paginated) ────────────────
        let allTransactions: any[] = [];
        let hasMore = true;
        let startingAfter: string | undefined;

        while (hasMore) {
            const params: any = { account: accountId, limit: 100 };
            if (startingAfter) params.starting_after = startingAfter;

            const page = await stripe.financialConnections.transactions.list(params);
            allTransactions = allTransactions.concat(page.data);
            hasMore = page.has_more;

            if (page.data.length > 0) {
                startingAfter = page.data[page.data.length - 1].id;
            }

            // Safety cap: max 500 transactions per sync
            if (allTransactions.length >= 500) break;
        }

        if (allTransactions.length === 0) {
            return new Response(
                JSON.stringify({ success: true, count: 0, message: 'No transactions found for this account.' }),
                { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
            );
        }

        // ── 5. Format for Supabase ────────────────────────────────────────
        const formattedTransactions = allTransactions.map((tx: any) => ({
            user_id: userId,
            amount: (tx.amount / 100) * (tx.type === 'debit' ? -1 : 1),
            type: tx.type === 'debit' ? 'expense' : 'income',
            merchant: tx.description || 'Unknown',
            description: tx.description || '',
            category: 'General',
            is_verified: false,
            external_id: tx.id,
            created_at: new Date(tx.transacted_at * 1000).toISOString(),
        }));

        // ── 6. Upsert — ignoreDuplicates prevents re-importing ───────────
        const { error: insertError, count } = await serviceClient
            .from('transactions')
            .upsert(formattedTransactions, {
                onConflict: 'user_id,external_id',
                ignoreDuplicates: true,
                count: 'exact',
            });

        if (insertError) {
            console.error('Transaction insert error:', insertError);
            throw new Error(`Failed to save transactions: ${insertError.message}`);
        }

        // ── 7. Store the FC account ID on the profile ─────────────────────
        await serviceClient
            .from('profiles')
            .update({ stripe_fc_account_id: accountId })
            .eq('id', userId);

        return new Response(
            JSON.stringify({
                success: true,
                count: count ?? formattedTransactions.length,
                message: `Imported ${count ?? formattedTransactions.length} transaction(s).`,
            }),
            { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
        );

    } catch (err: any) {
        console.error('stripe-sync-transactions error:', err.message);
        return new Response(
            JSON.stringify({ error: err.message || 'Internal server error' }),
            { status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
        );
    }
});
