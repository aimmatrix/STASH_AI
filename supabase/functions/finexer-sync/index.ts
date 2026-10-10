// BEST-KNOWN SOURCE, NOT VERIFIED against production (2026-10-10): the deployed bundle of "finexer-sync" v5 (deployed 2026-09-28T15:38:46Z)
// could not be fetched (Supabase MCP get_edge_function error -32603). This is feat/finexer-sandbox @4e1ba9dc, committed ~1 min after that deploy.
// Do NOT redeploy from this file without first diffing it against the live function.
// supabase/functions/finexer-sync/index.ts
//
// Refresh for Finexer connections: consent status, balances, and booked
// transactions imported into `transactions` (deduped on external_id fx_trn_…).
//
// Two kinds of read, deliberately separated:
//   - POST /bank_accounts/{id}/sync asks the BANK for fresh data. Finexer allows
//     one per account per hour, and UK banks commonly allow only ~4
//     customer-not-present accesses a day. The dashboard syncs on every
//     pull-to-refresh, so a bank refresh is only requested when the last one is
//     older than BANK_REFRESH_MIN_HOURS (tracked in bank_connections.
//     last_sync_cursor as an ISO timestamp). A 429 is expected and ignored.
//   - GET balance / transactions read what Finexer already stored: free, and
//     done on every call.
//
// WALLET SAFETY (same as enablebanking-sync): writing `transactions` only fires
// the update_balance_on_transaction trigger, which writes the dead
// profiles.current_account_balance column. The visible wallet
// (profiles.manual_wallet_balance) is never touched here.
//
// Dedupe is SELECT-then-INSERT: the unique index on transactions(user_id,
// external_id) is PARTIAL, so supabase-js .upsert cannot target it (42P10).
//
// Transaction paging: booked trn_ ids are stable, and Finexer lists newest-
// CREATED first, so after the first import we page until a page contains an id
// we already hold (no date filter — a late-booking card payment or a backfill
// that lands after the first sync still gets imported). Only the very first
// import is limited to INITIAL_LOOKBACK_DAYS.
//
// Accounts are re-listed from the consent on every run (one request), so an
// account Finexer had not surfaced at callback time still attaches.
//
// Finexer rate limits / outages (429, 5xx, network) skip the affected account
// or connection for this run WITHOUT flipping it to 'error'; only real
// failures are stored, as short codes, in last_error.

import {
    FinexerError,
    getBalances,
    getConsent,
    listBankAccountsForConsent,
    listTransactionsPage,
    syncBankAccount,
} from '../_shared/finexerClient.ts';
import { attachConsentAccounts } from '../_shared/finexerAccounts.ts';
import {
    type FxTransactionRow,
    mapFinexerTransactionToRow,
    pickFinexerBalances,
} from '../_shared/finexerMapping.ts';
import {
    AuthError,
    authErrorResponse,
    requireProUser,
} from '../_shared/auth.ts';
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

function json(body: unknown, status: number, cors: Record<string, string>): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...cors, 'Content-Type': 'application/json' },
    });
}

interface SyncResult {
    synced: number;
    failed: number;
    errors: Array<{ connectionId: string; message: string }>;
    totals: { accounts: number; transactions: number };
}

const BANK_REFRESH_MIN_HOURS = 6;
const INITIAL_LOOKBACK_DAYS = 90;
const MAX_PAGES_PER_ACCOUNT = 10; // × 100 per page
const EXTERNAL_ID_CHUNK = 200;

function isTransient(e: unknown): boolean {
    return e instanceof FinexerError && e.isTransient;
}

function shortError(e: unknown): string {
    if (e instanceof FinexerError) return e.shortCode;
    const msg = e instanceof Error ? e.message : String(e);
    return msg.slice(0, 120);
}

async function existingExternalIds(
    serviceClient: SupabaseClient,
    userId: string,
    externalIds: string[],
): Promise<Set<string>> {
    const seen = new Set<string>();
    for (let i = 0; i < externalIds.length; i += EXTERNAL_ID_CHUNK) {
        const chunk = externalIds.slice(i, i + EXTERNAL_ID_CHUNK);
        const { data, error } = await serviceClient
            .from('transactions')
            .select('external_id')
            .eq('user_id', userId)
            .in('external_id', chunk);
        if (error) throw new Error(`existing-txn lookup failed: ${error.message}`);
        for (const r of (data ?? []) as Array<{ external_id: string | null }>) {
            if (r.external_id) seen.add(r.external_id);
        }
    }
    return seen;
}

// Walk newest-created-first pages, collecting rows we don't hold yet. Stops at
// the first page that contains an already-imported id (everything older was
// imported by an earlier sync), at the end of the list, or at the page cap.
async function collectNewRows(args: {
    serviceClient: SupabaseClient;
    userId: string;
    bankAccountId: string;
    baId: string;
    ownAccountNames: string[];
    firstImport: boolean;
}): Promise<FxTransactionRow[]> {
    const { serviceClient, userId, bankAccountId, baId, ownAccountNames, firstImport } = args;
    const cutoff = Date.now() - INITIAL_LOOKBACK_DAYS * 86400_000;
    const out = new Map<string, FxTransactionRow>();
    let offset = 0;
    for (let page = 0; page < MAX_PAGES_PER_ACCOUNT; page++) {
        const { data, total } = await listTransactionsPage(baId, offset);
        if (data.length === 0) break;
        offset += data.length;

        const rows: FxTransactionRow[] = [];
        for (const txn of data) {
            const row = mapFinexerTransactionToRow({ userId, bankAccountId, txn, ownAccountNames });
            if (!row) continue;
            if (firstImport && new Date(row.created_at).getTime() < cutoff) continue;
            rows.push(row);
        }
        const known = await existingExternalIds(serviceClient, userId, rows.map((r) => r.external_id));
        for (const r of rows) {
            if (!known.has(r.external_id) && !out.has(r.external_id)) out.set(r.external_id, r);
        }
        if (known.size > 0) break;
        if (total != null && offset >= total) break;
    }
    return [...out.values()];
}

// Rows are already filtered against existing external_ids by collectNewRows.
async function insertRows(serviceClient: SupabaseClient, rows: FxTransactionRow[]): Promise<number> {
    if (rows.length === 0) return 0;
    const { error } = await serviceClient.from('transactions').insert(rows);
    if (error) {
        // 23505: a concurrent sync won the SELECT→INSERT race; the partial
        // unique index prevents duplicates and the next sync picks up any
        // row that lost out (it is still "new" then).
        if ((error as { code?: string }).code === '23505') {
            console.warn('[finexer-sync] concurrent sync race, batch skipped:', error.message);
            return 0;
        }
        throw new Error(`transaction insert failed: ${error.message}`);
    }
    return rows.length;
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        if (!Deno.env.get('FINEXER_SECRET_KEY')) {
            console.error('[finexer-sync] missing env: FINEXER_SECRET_KEY');
            return json({ error: 'Finexer is not configured on the server. Missing: FINEXER_SECRET_KEY.' }, 500, cors);
        }

        const ctx = await requireProUser(req);

        let connectionId: string | undefined;
        try {
            const body = await req.json();
            if (body && typeof body.connectionId === 'string') connectionId = body.connectionId;
        } catch {
            // body optional — sync all of the user's Finexer connections
        }

        let query = ctx.serviceClient
            .from('bank_connections')
            .select('id, provider_connection_id, consent_expires_at, last_sync_cursor')
            .eq('user_id', ctx.user.id)
            .eq('provider', 'finexer')
            .in('status', ['active', 'error']);
        if (connectionId) query = query.eq('id', connectionId);

        const { data: connections, error: connErr } = await query;
        if (connErr) {
            console.error('[finexer-sync] failed to load connections:', connErr);
            throw new AuthError(500, 'Failed to load connections');
        }

        const result: SyncResult = { synced: 0, failed: 0, errors: [], totals: { accounts: 0, transactions: 0 } };

        const { data: ownAccounts } = await ctx.serviceClient
            .from('bank_accounts')
            .select('account_name')
            .eq('user_id', ctx.user.id);
        const ownAccountNames = ((ownAccounts ?? []) as Array<{ account_name: string | null }>)
            .map((r) => r.account_name)
            .filter((n): n is string => !!n);

        for (const conn of connections ?? []) {
            const nowIso = new Date().toISOString();

            // Consent state is authoritative at Finexer (the user can revoke at
            // their bank; Finexer cancels a consent whose accounts moved to a
            // newer one).
            let consentStatus: string;
            try {
                consentStatus = (await getConsent(conn.provider_connection_id as string)).status;
            } catch (e) {
                result.failed += 1;
                result.errors.push({ connectionId: conn.id, message: 'Could not reach Finexer. Try again shortly.' });
                if (!isTransient(e)) {
                    await ctx.serviceClient
                        .from('bank_connections')
                        .update({ status: 'error', last_error: shortError(e), last_error_at: nowIso })
                        .eq('id', conn.id);
                }
                continue;
            }
            const expiredLocally = conn.consent_expires_at
                && new Date(conn.consent_expires_at).getTime() < Date.now();
            if (consentStatus === 'expired' || expiredLocally) {
                await ctx.serviceClient
                    .from('bank_connections')
                    .update({ status: 'expired', last_error: 'consent_expired', last_error_at: nowIso })
                    .eq('id', conn.id);
                result.failed += 1;
                result.errors.push({ connectionId: conn.id, message: 'Consent expired — please reconnect.' });
                continue;
            }
            if (consentStatus === 'canceled' || consentStatus === 'failed') {
                await ctx.serviceClient
                    .from('bank_connections')
                    .update({ status: 'revoked', last_error: `consent_${consentStatus}`, last_error_at: nowIso })
                    .eq('id', conn.id);
                result.failed += 1;
                result.errors.push({ connectionId: conn.id, message: 'Bank access was withdrawn — please reconnect.' });
                continue;
            }

            const lastBankRefresh = conn.last_sync_cursor ? new Date(conn.last_sync_cursor).getTime() : 0;
            const wantBankRefresh = !Number.isFinite(lastBankRefresh)
                || Date.now() - lastBankRefresh >= BANK_REFRESH_MIN_HOURS * 3600_000;

            await ctx.serviceClient.from('bank_connections').update({ sync_in_progress: true }).eq('id', conn.id);

            try {
                // Attach any account Finexer lists for this consent that we
                // don't hold yet. Non-fatal: existing accounts still sync.
                try {
                    const listed = await listBankAccountsForConsent(conn.provider_connection_id as string);
                    await attachConsentAccounts(ctx.serviceClient, ctx.user.id, conn.id, listed);
                } catch (e) {
                    console.error('[finexer-sync] account re-list failed for', conn.id, shortError(e));
                }

                const { data: accounts, error: accErr } = await ctx.serviceClient
                    .from('bank_accounts')
                    .select('id, external_account_id, currency, account_type, last_transaction_at')
                    .eq('connection_id', conn.id)
                    .eq('is_hidden', false);
                if (accErr) throw new Error(accErr.message);

                let refreshedAny = false;
                let accountFailures = 0;
                let lastAccountError: unknown = null;
                for (const acc of accounts ?? []) {
                    const baId = acc.external_account_id as string;
                    try {
                        if (wantBankRefresh) {
                            try {
                                await syncBankAccount(baId);
                                refreshedAny = true;
                            } catch (e) {
                                // 429 = inside Finexer's 60-min window (e.g. its
                                // own post-consent auto-sync). Stored data is
                                // still read below.
                                if (e instanceof FinexerError && e.isRateLimited) refreshedAny = true;
                                else console.error('[finexer-sync] bank refresh failed for', baId, shortError(e));
                            }
                        }

                        const picked = pickFinexerBalances(
                            await getBalances(baId),
                            acc.currency as string,
                            acc.account_type as string,
                        );

                        const rows = await collectNewRows({
                            serviceClient: ctx.serviceClient,
                            userId: ctx.user.id,
                            bankAccountId: acc.id as string,
                            baId,
                            ownAccountNames,
                            firstImport: !acc.last_transaction_at,
                        });
                        const inserted = await insertRows(ctx.serviceClient, rows);
                        result.totals.transactions += inserted;

                        let newest: string | null = null;
                        for (const r of rows) if (!newest || r.created_at > newest) newest = r.created_at;
                        const advance = inserted > 0 && newest
                            && (!acc.last_transaction_at || newest > (acc.last_transaction_at as string));

                        await ctx.serviceClient
                            .from('bank_accounts')
                            .update({
                                balance_minor: picked.balanceMinor,
                                available_balance_minor: picked.availableMinor,
                                overdraft_minor: picked.overdraftMinor,
                                currency: picked.currency,
                                last_balance_at: nowIso,
                                // Set once transactions exist; until then every
                                // run is a "first import" (90-day cutoff), which
                                // the consent's retro_date bounds anyway.
                                ...(advance ? { last_transaction_at: newest } : {}),
                            })
                            .eq('id', acc.id);

                        result.totals.accounts += 1;
                    } catch (e) {
                        accountFailures += 1;
                        lastAccountError = e;
                        console.error('[finexer-sync] account sync failed for', baId, shortError(e));
                    }
                }

                const total = (accounts ?? []).length;
                const allFailed = total > 0 && accountFailures === total;
                if (allFailed && !isTransient(lastAccountError)) throw lastAccountError;

                await ctx.serviceClient
                    .from('bank_connections')
                    .update({
                        sync_in_progress: false,
                        ...(allFailed ? {} : { status: 'active', last_synced_at: nowIso, last_error: null, last_error_at: null }),
                        ...(refreshedAny ? { last_sync_cursor: nowIso } : {}),
                    })
                    .eq('id', conn.id);
                if (allFailed) {
                    result.failed += 1;
                    result.errors.push({ connectionId: conn.id, message: 'Could not reach Finexer. Try again shortly.' });
                } else {
                    result.synced += 1;
                }
            } catch (e) {
                const code = shortError(e);
                console.error('[finexer-sync] connection sync failed', conn.id, code);
                await ctx.serviceClient
                    .from('bank_connections')
                    .update({
                        sync_in_progress: false,
                        status: 'error',
                        last_error: code,
                        last_error_at: new Date().toISOString(),
                    })
                    .eq('id', conn.id);
                result.failed += 1;
                result.errors.push({ connectionId: conn.id, message: 'Bank sync failed. Try again later.' });
            }
        }

        return json(result, 200, cors);
    } catch (err) {
        console.error('[finexer-sync] error:', err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return json({ error: 'Finexer sync failed. Please try again.' }, 500, cors);
    }
});
