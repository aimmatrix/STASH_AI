// supabase/functions/truelayer-sync/index.ts
// Fetches accounts + transactions from TrueLayer using stored tokens.
// Can be triggered by the callback (background) or directly by the client (manual refresh).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const TRUELAYER_API = 'https://api.truelayer-sandbox.com';

async function tlFetch(path: string, accessToken: string) {
    const res = await fetch(`${TRUELAYER_API}${path}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
        const err = await res.text();
        throw new Error(`TrueLayer API ${res.status}: ${err}`);
    }
    const json = await res.json();
    return json.results ?? json;
}

async function refreshAccessToken(
    refreshToken: string,
    clientId: string,
    clientSecret: string,
): Promise<{ access_token: string; refresh_token: string; expires_in: number }> {
    const res = await fetch('https://auth.truelayer-sandbox.com/connect/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'refresh_token',
            client_id: clientId,
            client_secret: clientSecret,
            refresh_token: refreshToken,
        }),
    });
    if (!res.ok) {
        const err = await res.text();
        throw new Error(`Token refresh failed: ${err}`);
    }
    return res.json();
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

    try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
        const clientId = Deno.env.get('TRUELAYER_CLIENT_ID')!;
        const clientSecret = Deno.env.get('TRUELAYER_CLIENT_SECRET')!;

        const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

        // Resolve user_id: either from JWT (client call) or from body (internal call)
        let userId: string;

        const authHeader = req.headers.get('Authorization');
        const body = await req.json().catch(() => ({}));

        if (body.user_id) {
            // Internal call from truelayer-callback
            userId = body.user_id;
        } else if (authHeader) {
            // Client-initiated manual refresh
            const userClient = createClient(supabaseUrl, supabaseAnonKey, {
                global: { headers: { Authorization: authHeader } },
            });
            const { data: { user }, error: authError } = await userClient.auth.getUser();
            if (authError || !user) {
                return new Response(JSON.stringify({ error: 'Invalid session' }), {
                    status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                });
            }
            userId = user.id;

            // Pro gatekeeper (only enforce on direct client calls)
            const { data: profile } = await serviceClient
                .from('profiles')
                .select('is_pro')
                .eq('id', userId)
                .single();
            if (!profile?.is_pro) {
                return new Response(JSON.stringify({ error: 'Pro subscription required.' }), {
                    status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                });
            }
        } else {
            return new Response(JSON.stringify({ error: 'Unauthorized' }), {
                status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        // Load stored tokens
        const { data: tokenRow, error: tokenError } = await serviceClient
            .from('truelayer_tokens')
            .select('*')
            .eq('user_id', userId)
            .single();

        if (tokenError || !tokenRow) {
            return new Response(JSON.stringify({ error: 'No bank connection found. Please reconnect.' }), {
                status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        // Refresh token if expired (with 60-second buffer)
        let accessToken = tokenRow.access_token;
        if (new Date(tokenRow.expires_at).getTime() < Date.now() + 60_000) {
            const refreshed = await refreshAccessToken(tokenRow.refresh_token, clientId, clientSecret);
            accessToken = refreshed.access_token;
            const expiresAt = new Date(Date.now() + refreshed.expires_in * 1000).toISOString();
            await serviceClient.from('truelayer_tokens').update({
                access_token: refreshed.access_token,
                refresh_token: refreshed.refresh_token,
                expires_at: expiresAt,
                updated_at: new Date().toISOString(),
            }).eq('user_id', userId);
        }

        // Fetch all accounts
        const accounts = await tlFetch('/data/v1/accounts', accessToken);
        if (!accounts || accounts.length === 0) {
            return new Response(JSON.stringify({ success: true, count: 0, message: 'No accounts found.' }), {
                status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        let allFormatted: any[] = [];

        for (const account of accounts) {
            try {
                const transactions = await tlFetch(`/data/v1/accounts/${account.account_id}/transactions`, accessToken);

                const formatted = transactions.map((tx: any) => {
                    const amount = parseFloat(tx.amount ?? '0');
                    // TrueLayer uses DEBIT/CREDIT transaction_type
                    const isExpense = tx.transaction_type === 'DEBIT' || amount < 0;

                    const category = tx.transaction_classification?.length
                        ? tx.transaction_classification[tx.transaction_classification.length - 1]
                            .replace(/_/g, ' ')
                            .replace(/\b\w/g, (c: string) => c.toUpperCase())
                        : 'General';

                    return {
                        user_id: userId,
                        amount: isExpense ? -Math.abs(amount) : Math.abs(amount),
                        type: isExpense ? 'expense' : 'income',
                        merchant: tx.merchant_name || tx.description || 'Unknown',
                        description: tx.description || '',
                        category,
                        is_verified: false,
                        external_id: `truelayer_${tx.transaction_id}`,
                        created_at: new Date(tx.timestamp ?? tx.date).toISOString(),
                    };
                });

                allFormatted = allFormatted.concat(formatted);
            } catch (e: any) {
                console.error(`Failed transactions for account ${account.account_id}:`, e.message);
            }
        }

        if (allFormatted.length === 0) {
            return new Response(JSON.stringify({ success: true, count: 0, message: 'No transactions found.' }), {
                status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            });
        }

        // Upsert with deduplication
        const { error: insertError, count } = await serviceClient
            .from('transactions')
            .upsert(allFormatted, { onConflict: 'user_id,external_id', ignoreDuplicates: true, count: 'exact' });

        if (insertError) throw new Error(`Failed to save transactions: ${insertError.message}`);

        return new Response(
            JSON.stringify({ success: true, count: count ?? allFormatted.length }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );

    } catch (err: any) {
        console.error('truelayer-sync error:', err.message);
        return new Response(JSON.stringify({ error: err.message || 'Internal server error' }), {
            status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
});
