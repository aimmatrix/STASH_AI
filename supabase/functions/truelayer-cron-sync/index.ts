// supabase/functions/truelayer-cron-sync/index.ts
//
// System-mode TrueLayer sync entry point for pg_cron.
// Public HTTP endpoint, protected by:
//   Authorization: Bearer ${TRUELAYER_CRON_SECRET}
//
// Unlike truelayer-sync, this function has no user JWT context. It uses the
// service role client to iterate every active/error bank connection and keeps
// per-connection failures isolated so one bad consent does not abort the run.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
    getAccountBalance,
    listAccounts,
    listTransactions,
    refreshAccessToken,
} from '../_shared/trueLayerClient.ts';
import { decryptToken, encryptToken } from '../_shared/cryptoTokens.ts';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { minorUnitFactor } from '../_shared/minorUnits.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

const RECENT_SYNC_NOOP_MS = 60_000;
const CONNECTION_PAGE_SIZE = 500;

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

const json = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

interface ConnectionRow {
    id: string;
    user_id: string;
    access_token_ciphertext: string | null;
    refresh_token_ciphertext: string | null;
    token_expires_at: string | null;
    consent_expires_at: string | null;
    status: string;
    last_synced_at: string | null;
    sync_in_progress: boolean;
}

interface SyncResult {
    accounts: number;
    transactions: number;
    skipped: boolean;
}

interface TransactionInsertRow {
    user_id: string;
    bank_account_id: string;
    external_id: string;
    amount: number;
    type: 'income' | 'expense';
    currency_code: string;
    merchant: string;
    description: string;
    category: string | null;
    created_at: string;
    is_verified: boolean;
}

// Mirrors classifyInternalTransfer in truelayer-sync. Detects Monzo-style pot
// transfers (description = destination account/pot name) so they get the
// 'Manual Stash' category and are excluded from spend totals + review queue.
function classifyInternalTransfer(
    description: string | null | undefined,
    merchant: string | null | undefined,
    userAccountNamesLower: ReadonlySet<string>,
): boolean {
    const d = description?.trim().toLowerCase();
    const m = merchant?.trim().toLowerCase();
    if (d && userAccountNamesLower.has(d)) return true;
    if (m && userAccountNamesLower.has(m)) return true;
    return false;
}

// SELECT-then-INSERT pattern: the unique index on transactions(user_id, external_id)
// is PARTIAL (`WHERE external_id IS NOT NULL`), so supabase-js .upsert({ onConflict: ... })
// cannot infer it and silently 400s with 42P10. Pre-filter against the existing keys instead.
async function insertNewTransactions(
    serviceClient: SupabaseClient,
    userId: string,
    rows: TransactionInsertRow[],
    logTag: string,
): Promise<number> {
    if (rows.length === 0) return 0;

    const externalIds = rows.map((r) => r.external_id);
    const { data: existing, error: selErr } = await serviceClient
        .from('transactions')
        .select('external_id')
        .eq('user_id', userId)
        .in('external_id', externalIds);

    if (selErr) {
        console.error(`${logTag} existing-txn lookup failed:`, selErr);
        return 0;
    }

    const seen = new Set((existing ?? []).map((r: { external_id: string | null }) => r.external_id));
    const toInsert = rows.filter((r) => !seen.has(r.external_id));
    if (toInsert.length === 0) return 0;

    const { error: insertErr } = await serviceClient
        .from('transactions')
        .insert(toInsert);

    if (insertErr) {
        console.error(`${logTag} txn insert failed:`, insertErr);
        return 0;
    }

    return toInsert.length;
}

function requireEnv(name: string): string {
    const value = Deno.env.get(name);
    if (!value) throw new Error(`${name} env var not set`);
    return value;
}

function createServiceClient(): SupabaseClient {
    return createClient(
        requireEnv('SUPABASE_URL'),
        requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
        {
            auth: {
                persistSession: false,
                autoRefreshToken: false,
            },
        },
    );
}

function getErrorMessage(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

function wasSyncedRecently(conn: ConnectionRow): boolean {
    if (conn.sync_in_progress) return true;
    if (!conn.last_synced_at) return false;
    const lastSyncedAt = new Date(conn.last_synced_at).getTime();
    return Number.isFinite(lastSyncedAt) && Date.now() - lastSyncedAt < RECENT_SYNC_NOOP_MS;
}

async function ensureFreshToken(
    serviceClient: SupabaseClient,
    conn: ConnectionRow,
): Promise<string> {
    if (!conn.access_token_ciphertext || !conn.refresh_token_ciphertext) {
        throw new Error('Missing encrypted TrueLayer OAuth tokens');
    }

    const expiresAt = conn.token_expires_at ? new Date(conn.token_expires_at) : null;
    const within60s = !expiresAt || expiresAt.getTime() - Date.now() < 60_000;

    const accessToken = await decryptToken(conn.access_token_ciphertext);
    if (!within60s) return accessToken;

    const refreshToken = await decryptToken(conn.refresh_token_ciphertext);
    const tokens = await refreshAccessToken(refreshToken);

    const newAccessEnc = await encryptToken(tokens.access_token);
    const newRefreshEnc = await encryptToken(tokens.refresh_token);
    const newExpiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();

    const { error } = await serviceClient
        .from('bank_connections')
        .update({
            access_token_ciphertext: newAccessEnc,
            refresh_token_ciphertext: newRefreshEnc,
            token_expires_at: newExpiresAt,
        })
        .eq('id', conn.id);

    if (error) {
        console.error('[cron-sync-failed] token update failed:', error);
        throw new Error(`Token persistence failed: ${error.message}`);
    }

    return tokens.access_token;
}

async function markConnectionFailed(
    serviceClient: SupabaseClient,
    conn: ConnectionRow,
    err: unknown,
): Promise<void> {
    const msg = getErrorMessage(err);
    const isAuthError = msg.includes('401') ||
        msg.includes('refresh_token') ||
        msg.includes('invalid_grant');
    const newStatus = isAuthError ? 'expired' : 'error';

    const { error } = await serviceClient
        .from('bank_connections')
        .update({
            sync_in_progress: false,
            last_error: msg.slice(0, 500),
            last_error_at: new Date().toISOString(),
            status: newStatus,
        })
        .eq('id', conn.id);

    if (error) {
        console.error('[cron-sync-failed] failed to persist connection error:', {
            connectionId: conn.id,
            error,
        });
    }
}

async function syncOne(
    serviceClient: SupabaseClient,
    conn: ConnectionRow,
): Promise<SyncResult> {
    if (wasSyncedRecently(conn)) {
        return { accounts: 0, transactions: 0, skipped: true };
    }

    const { error: progressErr } = await serviceClient
        .from('bank_connections')
        .update({ sync_in_progress: true })
        .eq('id', conn.id);

    if (progressErr) {
        console.error('[cron-sync-failed] failed to mark sync in progress:', {
            connectionId: conn.id,
            error: progressErr,
        });
        throw new Error(`Failed to mark sync in progress: ${progressErr.message}`);
    }

    try {
        const accessToken = await ensureFreshToken(serviceClient, conn);
        const accounts = await listAccounts(accessToken);
        const fromIso = new Date(Date.now() - 90 * 86400 * 1000).toISOString().slice(0, 10);
        let txnTotal = 0;

        // Build a set of the user's own bank/card account display names so
        // pot-transfer-style transactions (description = pot name) can be
        // classified as internal at insert time. Mirrors truelayer-sync.
        const { data: existingAccounts } = await serviceClient
            .from('bank_accounts')
            .select('account_name')
            .eq('user_id', conn.user_id);
        const userAccountNamesLower = new Set<string>(
            [
                ...accounts.map((a) => a.display_name),
                ...(existingAccounts ?? []).map((r: { account_name: string | null }) => r.account_name),
            ]
                .filter((n): n is string => !!n)
                .map((n) => n.trim().toLowerCase()),
        );

        for (const account of accounts) {
            const { data: accountRow, error: accErr } = await serviceClient
                .from('bank_accounts')
                .upsert({
                    connection_id: conn.id,
                    user_id: conn.user_id,
                    external_account_id: account.account_id,
                    account_name: account.display_name,
                    account_type: account.account_type,
                    currency: account.currency,
                    account_number_last4: account.account_number?.number?.slice(-4) ?? null,
                    sort_code_last2: account.account_number?.sort_code?.slice(-2) ?? null,
                }, { onConflict: 'connection_id,external_account_id' })
                .select('id')
                .single();

            if (accErr || !accountRow) {
                console.error('[cron-sync-failed] account upsert failed:', {
                    connectionId: conn.id,
                    externalAccountId: account.account_id,
                    error: accErr,
                });
                continue;
            }

            try {
                const balance = await getAccountBalance(accessToken, account.account_id);
                if (balance) {
                    const { error: balanceErr } = await serviceClient
                        .from('bank_accounts')
                        .update({
                            // Per-currency minor-unit factor (audit 2026-08-27):
                            // this path had drifted from truelayer-sync's and
                            // hardcoded ×100, mis-scaling 3-decimal (OMR) and
                            // 0-decimal (JPY) currency accounts on every cron run.
                            balance_minor: Math.round(balance.current * minorUnitFactor(account.currency)),
                            available_balance_minor: Math.round(balance.available * minorUnitFactor(account.currency)),
                            overdraft_minor: balance.overdraft != null
                                ? Math.round(balance.overdraft * minorUnitFactor(account.currency))
                                : null,
                            last_balance_at: balance.update_timestamp ?? new Date().toISOString(),
                        })
                        .eq('id', accountRow.id);

                    if (balanceErr) {
                        console.error('[cron-sync-failed] balance update failed:', {
                            connectionId: conn.id,
                            accountId: accountRow.id,
                            error: balanceErr,
                        });
                    }
                }
            } catch (err) {
                console.error('[cron-sync-failed] balance fetch failed:', {
                    connectionId: conn.id,
                    externalAccountId: account.account_id,
                    error: getErrorMessage(err),
                });
            }

            try {
                const txns = await listTransactions(accessToken, account.account_id, fromIso);

                if (txns.length > 0) {
                    const formatted: TransactionInsertRow[] = txns.map((txn) => {
                        const signedAmount = txn.transaction_type === 'DEBIT'
                            ? -Math.abs(txn.amount)
                            : Math.abs(txn.amount);
                        const merchant = txn.merchant_name ?? txn.description ?? 'Unknown';
                        const isInternal = classifyInternalTransfer(
                            txn.description, txn.merchant_name, userAccountNamesLower,
                        );

                        return {
                            user_id: conn.user_id,
                            bank_account_id: accountRow.id,
                            external_id: `tl_${txn.transaction_id}`,
                            amount: signedAmount,
                            type: signedAmount < 0 ? 'expense' : 'income',
                            currency_code: txn.currency,
                            merchant,
                            description: txn.description,
                            // Pot/account transfers between the user's own accounts use
                            // 'Manual Stash' so they're excluded from spend math.
                            category: isInternal
                                ? 'Manual Stash'
                                : (txn.transaction_classification?.[0] ??
                                    txn.transaction_category ??
                                    null),
                            created_at: txn.timestamp,
                            // Bank already verified the txn exists — user should not
                            // need to manually approve every imported row.
                            is_verified: true,
                        };
                    });

                    const inserted = await insertNewTransactions(
                        serviceClient,
                        conn.user_id,
                        formatted,
                        '[cron-sync-failed]',
                    );
                    txnTotal += inserted;

                    const newest = txns.reduce(
                        (latest, txn) => txn.timestamp > latest ? txn.timestamp : latest,
                        '1970-01-01',
                    );
                    const { error: newestErr } = await serviceClient
                        .from('bank_accounts')
                        .update({ last_transaction_at: newest })
                        .eq('id', accountRow.id);

                    if (newestErr) {
                        console.error('[cron-sync-failed] last_transaction_at update failed:', {
                            connectionId: conn.id,
                            accountId: accountRow.id,
                            error: newestErr,
                        });
                    }
                }
            } catch (err) {
                console.error('[cron-sync-failed] transaction fetch failed:', {
                    connectionId: conn.id,
                    externalAccountId: account.account_id,
                    error: getErrorMessage(err),
                });
            }
        }

        const { error: successErr } = await serviceClient
            .from('bank_connections')
            .update({
                sync_in_progress: false,
                last_synced_at: new Date().toISOString(),
                last_error: null,
                last_error_at: null,
                status: 'active',
            })
            .eq('id', conn.id);

        if (successErr) {
            console.error('[cron-sync-failed] success status update failed:', {
                connectionId: conn.id,
                error: successErr,
            });
            throw new Error(`Failed to persist sync success: ${successErr.message}`);
        }

        return { accounts: accounts.length, transactions: txnTotal, skipped: false };
    } catch (err) {
        console.error('[cron-sync-failed] connection sync failed:', {
            connectionId: conn.id,
            error: getErrorMessage(err),
        });
        await markConnectionFailed(serviceClient, conn, err);
        throw err;
    }
}

async function fetchConnections(serviceClient: SupabaseClient): Promise<ConnectionRow[]> {
    const rows: ConnectionRow[] = [];
    let from = 0;

    while (true) {
        const to = from + CONNECTION_PAGE_SIZE - 1;
        const { data, error } = await serviceClient
            .from('bank_connections')
            .select(
                'id, user_id, access_token_ciphertext, refresh_token_ciphertext, token_expires_at, consent_expires_at, status, last_synced_at, sync_in_progress',
            )
            .in('status', ['active', 'error'])
            // TrueLayer connections only — enable_banking rows have NULL token
            // ciphertexts and their own sync fn; sweeping them here "refreshes"
            // a token that doesn't exist and flips the connection to error.
            .eq('provider', 'truelayer')
            .order('created_at', { ascending: true })
            .range(from, to);

        if (error) {
            console.error('[cron-sync-failed] connection fetch failed:', error);
            throw new Error(`Failed to fetch connections: ${error.message}`);
        }

        const page = (data ?? []) as ConnectionRow[];
        rows.push(...page);

        if (page.length < CONNECTION_PAGE_SIZE) break;
        from += CONNECTION_PAGE_SIZE;
    }

    return rows;
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: getCorsHeaders(req) });
    }
    if (req.method !== 'POST') {
        return json({ error: 'Method not allowed' }, 405, req);
    }

    try {
        const unauthorized = await assertCronAuth(req, 'TRUELAYER_CRON_SECRET', 'truelayer-cron-sync');
        if (unauthorized) return unauthorized;

        const serviceClient = createServiceClient();
        const conns = await fetchConnections(serviceClient);

        let synced = 0;
        let failed = 0;
        let skipped = 0;
        let totalAccounts = 0;
        let totalTransactions = 0;
        const errors: Array<{ connectionId: string; message: string }> = [];

        for (const conn of conns) {
            try {
                const result = await syncOne(serviceClient, conn);
                if (result.skipped) {
                    skipped++;
                } else {
                    synced++;
                    totalAccounts += result.accounts;
                    totalTransactions += result.transactions;
                }
            } catch (err) {
                failed++;
                errors.push({
                    connectionId: conn.id,
                    message: getErrorMessage(err),
                });
            }
        }

        return json({
            synced,
            failed,
            skipped,
            totalAccounts,
            totalTransactions,
            errors,
        }, 200, req);
    } catch (err) {
        console.error('[cron-sync-failed] cron sync run failed:', getErrorMessage(err));
        return json({ error: getErrorMessage(err) }, 500, req);
    }
});
