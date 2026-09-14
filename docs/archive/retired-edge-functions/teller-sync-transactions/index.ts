// supabase/functions/teller-sync-transactions/index.ts
// Syncs transactions from Teller.io enrolled bank accounts (Pro only)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const TELLER_BASE_URL = 'https://api.teller.io';

async function tellerFetch(path: string, accessToken: string) {
    const credentials = btoa(`${accessToken}:`);
    const res = await fetch(`${TELLER_BASE_URL}${path}`, {
        headers: {
            'Authorization': `Basic ${credentials}`,
            'Content-Type': 'application/json',
        },
    });
    if (!res.ok) {
        const err = await res.text();
        throw new Error(`Teller API error ${res.status}: ${err}`);
    }
    return res.json();
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

    try {
        const authHeader = req.headers.get('Authorization');
        if (!authHeader) {
            return new Response(JSON.stringify({ error: 'Missing Authorization header' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }

        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

        const userClient = createClient(supabaseUrl, supabaseAnonKey, { global: { headers: { Authorization: authHeader } } });
        const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

        const { data: { user }, error: authError } = await userClient.auth.getUser();
        if (authError || !user) {
            return new Response(JSON.stringify({ error: 'Invalid or expired session' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }

        // Pro gatekeeper
        const { data: profile } = await serviceClient.from('profiles').select('is_pro').eq('id', user.id).single();
        if (!profile?.is_pro) {
            return new Response(JSON.stringify({ error: 'Pro subscription required.' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }

        const body = await req.json().catch(() => ({}));
        const { access_token, enrollment_id } = body;
        if (!access_token) {
            return new Response(JSON.stringify({ error: 'access_token is required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }

        // Fetch all accounts for this enrollment
        const accounts = await tellerFetch('/accounts', access_token);

        if (!accounts || accounts.length === 0) {
            return new Response(JSON.stringify({ success: true, count: 0, message: 'No accounts found.' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }

        let allFormatted: any[] = [];

        for (const account of accounts) {
            try {
                const transactions = await tellerFetch(`/accounts/${account.id}/transactions`, access_token);

                const formatted = transactions.map((tx: any) => {
                    const rawAmount = parseFloat(tx.amount ?? '0');
                    const category = tx.details?.category
                        ? tx.details.category.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase())
                        : 'General';

                    return {
                        user_id: user.id,
                        amount: rawAmount,
                        type: rawAmount < 0 ? 'expense' : 'income',
                        merchant: tx.details?.counterparty?.name || tx.description || 'Unknown',
                        description: tx.description || '',
                        category,
                        is_verified: false,
                        external_id: `teller_${tx.id}`,
                        created_at: new Date(tx.date).toISOString(),
                    };
                });

                allFormatted = allFormatted.concat(formatted);
            } catch (e: any) {
                console.error(`Failed to fetch transactions for account ${account.id}:`, e.message);
            }
        }

        if (allFormatted.length === 0) {
            return new Response(JSON.stringify({ success: true, count: 0, message: 'No transactions found.' }), { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }

        // Upsert with deduplication
        const { error: insertError, count } = await serviceClient
            .from('transactions')
            .upsert(allFormatted, { onConflict: 'user_id,external_id', ignoreDuplicates: true, count: 'exact' });

        if (insertError) throw new Error(`Failed to save transactions: ${insertError.message}`);

        // Store enrollment ID on profile for future re-syncs
        if (enrollment_id) {
            await serviceClient
                .from('profiles')
                .update({ teller_enrollment_id: enrollment_id })
                .eq('id', user.id);
        }

        return new Response(
            JSON.stringify({ success: true, count: count ?? allFormatted.length, message: `Imported ${count ?? allFormatted.length} transaction(s).` }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );

    } catch (err: any) {
        console.error('teller-sync-transactions error:', err.message);
        return new Response(JSON.stringify({ error: err.message || 'Internal server error' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
});