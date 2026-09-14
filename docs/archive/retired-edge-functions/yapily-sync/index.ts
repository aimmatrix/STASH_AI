// supabase/functions/yapily-sync/index.ts
// Fetches accounts + 90 days of transactions from Yapily using stored consent token.
// Can be triggered by yapily-callback (background) or directly by the client (manual refresh).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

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

const YAPILY_BASE = 'https://api.yapily.com';

async function yapilyGet(path: string, consentToken: string, appUuid: string, secret: string): Promise<any> {
    const res = await fetch(`${YAPILY_BASE}${path}`, {
        headers: {
            Authorization: `Basic ${btoa(`${appUuid}:${secret}`)}`,
            Consent: consentToken,
            'Content-Type': 'application/json',
        },
    });
    if (!res.ok) {
        const err = await res.text();
        throw new Error(`Yapily API ${res.status} on ${path}: ${err}`);
    }
    const json = await res.json();
    return json.data ?? json;
}

function mapCategory(tx: any): string {
    const cat =
        tx.enrichment?.categorisation?.categories?.[0] ??
        tx.transactionInformation ??
        null;
    if (!cat) return 'General';
    return String(cat)
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c: string) => c.toUpperCase());
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

    try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
        const appUuid = Deno.env.get('YAPILY_APP_UUID')!;
        const secret = Deno.env.get('YAPILY_SECRET')!;

        const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

        let userId: string;

        const authHeader = req.headers.get('Authorization');
        const body = await req.json().catch(() => ({}));

        if (body.user_id) {
            // Internal call from yapily-callback
            userId = body.user_id;
        } else if (authHeader) {
            // Client-initiated manual refresh
            const userClient = createClient(supabaseUrl, supabaseAnonKey, {
                global: { headers: { Authorization: authHeader } },
            });
            const { data: { user }, error: authError } = await userClient.auth.getUser();
            if (authError || !user) {
                return new Response(JSON.stringify({ error: 'Invalid session' }), {
                    status: 401, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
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
                    status: 403, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
                });
            }
        } else {
            return new Response(JSON.stringify({ error: 'Unauthorized' }), {
                status: 401, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
            });
        }

        // Load stored consent token
        const { data: tokenRow, error: tokenError } = await serviceClient
            .from('yapily_tokens')
            .select('*')
            .eq('user_id', userId)
            .single();

        if (tokenError || !tokenRow) {
            return new Response(JSON.stringify({ error: 'No bank connection found. Please reconnect your bank.' }), {
                status: 404, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
            });
        }

        const consentToken: string = tokenRow.consent_token;

        // Fetch all accounts
        const accounts = await yapilyGet('/accounts', consentToken, appUuid, secret);

        if (!accounts || accounts.length === 0) {
            return new Response(JSON.stringify({ success: true, count: 0, message: 'No accounts found.' }), {
                status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
            });
        }

        // 90 days back
        const fromDate = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

        let allFormatted: any[] = [];

        for (const account of accounts) {
            try {
                const accountId = account.id ?? account.accountId;
                const transactions = await yapilyGet(
                    `/accounts/${accountId}/transactions?from=${fromDate}`,
                    consentToken,
                    appUuid,
                    secret,
                );

                const txArray = Array.isArray(transactions) ? transactions : [];

                const formatted = txArray.map((tx: any) => {
                    const rawAmount = parseFloat(tx.amount ?? tx.value ?? '0');
                    // Yapily: creditDebitIndicator = 'DEBIT' | 'CREDIT'
                    const isDebit =
                        tx.creditDebitIndicator === 'DEBIT' ||
                        tx.transactionAmount?.amount < 0 ||
                        rawAmount < 0;

                    const absAmount = Math.abs(rawAmount);

                    return {
                        user_id: userId,
                        amount: isDebit ? -absAmount : absAmount,
                        type: isDebit ? 'expense' : 'income',
                        merchant:
                            tx.merchant?.name ??
                            tx.proprietaryBankTransactionCode?.code ??
                            tx.reference ??
                            tx.transactionInformation ??
                            'Unknown',
                        description: tx.reference ?? tx.transactionInformation ?? '',
                        category: mapCategory(tx),
                        is_verified: false,
                        external_id: `yapily_${tx.id}`,
                        created_at: new Date(
                            tx.bookingDateTime ?? tx.date ?? Date.now()
                        ).toISOString(),
                    };
                });

                allFormatted = allFormatted.concat(formatted);
            } catch (e: any) {
                console.error(`yapily-sync: failed transactions for account ${account.id}:`, e.message);
            }
        }

        if (allFormatted.length === 0) {
            return new Response(JSON.stringify({ success: true, count: 0, message: 'No transactions found.' }), {
                status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
            });
        }

        // Upsert with deduplication on external_id
        const { error: insertError, count } = await serviceClient
            .from('transactions')
            .upsert(allFormatted, {
                onConflict: 'user_id,external_id',
                ignoreDuplicates: true,
                count: 'exact',
            });

        if (insertError) throw new Error(`Failed to save transactions: ${insertError.message}`);

        return new Response(
            JSON.stringify({ success: true, count: count ?? allFormatted.length }),
            { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } },
        );

    } catch (err: any) {
        console.error('yapily-sync error:', err.message);
        return new Response(JSON.stringify({ error: err.message || 'Internal server error' }), {
            status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        });
    }
});
