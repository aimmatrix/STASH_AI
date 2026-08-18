// supabase/functions/enablebanking-sync/index.ts
//
// On-demand refresh for Enable Banking connections. For each active account it
// re-fetches balances (app-level JWT + the stored account uid — no per-user
// token needed), self-heals the stored account_type, and imports booked
// transactions into the `transactions` table (deduped on external_id).
//
// WALLET SAFETY: writing to `transactions` is safe here. transactions.type
// ('income'|'expense') drives the AFTER-INSERT update_balance_on_transaction
// trigger, but that trigger only writes profiles.current_account_balance — a
// DEAD column nothing in the app reads. The VISIBLE wallet is
// profiles.manual_wallet_balance, which this function never touches (it only
// updates bank_accounts + bank_connections). So imported bank transactions
// cannot move the user's spendable wallet. is_verified is set true because the
// bank already confirmed the transaction exists.
//
// Dedupe uses the SELECT-then-INSERT pattern (the unique index on
// transactions(user_id, external_id) is PARTIAL, so supabase-js .upsert cannot
// target it — it 42P10s). Mirrors truelayer-cron-sync. Only BOOK(ed)
// transactions are imported; PDNG ones change identity when they settle.

import {
    getAccountDetails,
    getBalances,
    getTransactions,
    mapAccountType,
    pickBalances,
    toMinor,
} from '../_shared/enableBankingClient.ts';
import {
    type EbTransactionRow,
    mapEbTransactionToRow,
} from '../_shared/ebTransactionImport.ts';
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

const REQUIRED_ENV: ReadonlyArray<string> = [
    'ENABLEBANKING_APP_ID',
    'ENABLEBANKING_PRIVATE_KEY',
];

function findMissingEnv(): string[] {
    return REQUIRED_ENV.filter((name) => !Deno.env.get(name));
}

interface SyncResult {
    synced: number;
    failed: number;
    errors: Array<{ connectionId: string; message: string }>;
    totals: { accounts: number; transactions: number };
}

// Per-account import bounds so one sync never runs away on a huge history.
const MAX_PAGES_PER_ACCOUNT = 10;
const MAX_TXNS_PER_ACCOUNT = 1000;
// Overlap window when re-syncing so we don't miss transactions booked with an
// earlier date than the newest we already stored (banks backfill/re-date).
const RESYNC_OVERLAP_DAYS = 5;
const INITIAL_LOOKBACK_DAYS = 90;
// Chunk size for the SELECT-then-INSERT dedupe .in() lookup, keeping the URL a
// sane length. Mirrors truelayer-cron-sync's SELECT-then-INSERT dedupe pattern.
const EXTERNAL_ID_CHUNK = 200;

function toDateOnly(d: Date): string {
    return d.toISOString().slice(0, 10);
}

// SELECT-then-INSERT dedupe. The unique index on transactions(user_id, external_id)
// is PARTIAL (WHERE external_id IS NOT NULL), so supabase-js .upsert({ onConflict })
// cannot infer it (42P10). Pre-filter against existing keys instead. Mirrors
// truelayer-cron-sync's insertNewTransactions. Returns rows actually inserted.
async function insertNewEbTransactions(
    serviceClient: SupabaseClient,
    userId: string,
    rows: EbTransactionRow[],
): Promise<number> {
    if (rows.length === 0) return 0;

    const seen = new Set<string>();
    const externalIds = rows.map((r) => r.external_id);
    for (let i = 0; i < externalIds.length; i += EXTERNAL_ID_CHUNK) {
        const chunk = externalIds.slice(i, i + EXTERNAL_ID_CHUNK);
        const { data: existing, error: selErr } = await serviceClient
            .from('transactions')
            .select('external_id')
            .eq('user_id', userId)
            .in('external_id', chunk);
        if (selErr) {
            console.error('[enablebanking-sync] existing-txn lookup failed:', selErr.message);
            return 0;
        }
        for (const r of (existing ?? []) as Array<{ external_id: string | null }>) {
            if (r.external_id) seen.add(r.external_id);
        }
    }

    // De-dupe within the batch too (a paginated fetch could repeat a row).
    const byId = new Map<string, EbTransactionRow>();
    for (const r of rows) {
        if (!seen.has(r.external_id) && !byId.has(r.external_id)) byId.set(r.external_id, r);
    }
    const toInsert = [...byId.values()];
    if (toInsert.length === 0) return 0;

    const { error: insertErr } = await serviceClient.from('transactions').insert(toInsert);
    if (insertErr) {
        // Unique violation = a concurrent sync (dashboard focus-sync vs the
        // manual button) won the SELECT→INSERT race. The partial unique index
        // already guarantees no duplicates; the losing batch retries next sync.
        // Don't flip the connection to error over it.
        if ((insertErr as { code?: string }).code === '23505') {
            console.warn('[enablebanking-sync] concurrent sync race, batch skipped:', insertErr.message);
            return 0;
        }
        // Anything else surfaces — a failed import should mark the connection
        // errored, not silently report a successful sync with missing rows.
        throw new Error(`transaction insert failed: ${insertErr.message}`);
    }
    return toInsert.length;
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const missing = findMissingEnv();
        if (missing.length > 0) {
            console.error('[enablebanking-sync] missing env:', missing);
            return new Response(
                JSON.stringify({ error: `Enable Banking is not configured on the server. Missing: ${missing.join(', ')}.` }),
                { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        const ctx = await requireProUser(req);

        let connectionId: string | undefined;
        try {
            const body = await req.json();
            if (body && typeof body.connectionId === 'string') connectionId = body.connectionId;
        } catch {
            // body optional — sync all of the user's connections
        }

        let query = ctx.serviceClient
            .from('bank_connections')
            .select('id, consent_expires_at')
            .eq('user_id', ctx.user.id)
            .eq('provider', 'enable_banking')
            // Include 'error' so a transient failure (or a historical bug that
            // flipped the row to error) retries instead of stranding the
            // connection — the success path below resets it to 'active'.
            .in('status', ['active', 'error']);
        if (connectionId) query = query.eq('id', connectionId);

        const { data: connections, error: connErr } = await query;
        if (connErr) {
            console.error('[enablebanking-sync] failed to load connections:', connErr);
            throw new AuthError(500, 'Failed to load connections');
        }

        const result: SyncResult = {
            synced: 0,
            failed: 0,
            errors: [],
            totals: { accounts: 0, transactions: 0 },
        };

        // The user's own account display names — used to classify transfers
        // between the user's own accounts as internal ('Manual Stash'), so they
        // are excluded from spend totals. Mirrors truelayer-cron-sync.
        const { data: ownAccounts } = await ctx.serviceClient
            .from('bank_accounts')
            .select('account_name')
            .eq('user_id', ctx.user.id);
        const ownAccountNames = ((ownAccounts ?? []) as Array<{ account_name: string | null }>)
            .map((r) => r.account_name)
            .filter((n): n is string => !!n);

        for (const conn of connections ?? []) {
            // Consent expired? Mark it and skip — the user must re-link.
            if (conn.consent_expires_at && new Date(conn.consent_expires_at).getTime() < Date.now()) {
                await ctx.serviceClient
                    .from('bank_connections')
                    .update({ status: 'expired', last_error: 'consent_expired', last_error_at: new Date().toISOString() })
                    .eq('id', conn.id);
                result.failed += 1;
                result.errors.push({ connectionId: conn.id, message: 'Consent expired — please reconnect.' });
                continue;
            }

            await ctx.serviceClient
                .from('bank_connections')
                .update({ sync_in_progress: true })
                .eq('id', conn.id);

            try {
                const { data: accounts, error: accErr } = await ctx.serviceClient
                    .from('bank_accounts')
                    .select('id, external_account_id, currency, last_transaction_at')
                    .eq('connection_id', conn.id);
                if (accErr) throw new Error(accErr.message);

                for (const acc of accounts ?? []) {
                    const uid = acc.external_account_id as string;

                    const balances = await getBalances(uid);
                    const picked = pickBalances(balances);
                    const currency = picked.currency ?? acc.currency;
                    const balanceMinor = picked.current
                        ? toMinor(picked.current.balance_amount.amount, currency)
                        : null;
                    const availableMinor = picked.available
                        ? toMinor(picked.available.balance_amount.amount, currency)
                        : null;

                    // Self-heal the stored account_type from the account details
                    // resource. This corrects rows written before CARD→TRANSACTION
                    // (a debit Visa mis-stored as CREDIT_CARD). Non-fatal: a
                    // failure here must not abort balance/transaction sync.
                    let healedAccountType: string | null = null;
                    try {
                        const details = await getAccountDetails(uid);
                        // Only heal when the details resource actually carries a
                        // cash_account_type — mapAccountType(undefined) falls back
                        // to TRANSACTION, which would silently downgrade a stored
                        // SAVINGS/LOAN whenever an ASPSP omits the field.
                        if (details.cash_account_type) {
                            healedAccountType = mapAccountType(details.cash_account_type);
                        }
                    } catch (e) {
                        console.error('[enablebanking-sync] account details fetch failed for', uid, e);
                    }

                    // Import booked transactions. date_from overlaps the newest
                    // stored txn by RESYNC_OVERLAP_DAYS (banks re-date/backfill),
                    // else falls back to INITIAL_LOOKBACK_DAYS.
                    const sinceAnchor = acc.last_transaction_at
                        ? new Date(new Date(acc.last_transaction_at).getTime() - RESYNC_OVERLAP_DAYS * 86400_000)
                        : new Date(Date.now() - INITIAL_LOOKBACK_DAYS * 86400_000);
                    const dateFrom = toDateOnly(sinceAnchor);

                    let newestBookedDate: string | null = null;
                    const rows: EbTransactionRow[] = [];
                    try {
                        let continuationKey: string | undefined;
                        let pages = 0;
                        while (pages < MAX_PAGES_PER_ACCOUNT && rows.length < MAX_TXNS_PER_ACCOUNT) {
                            const { transactions, continuation_key } = await getTransactions(uid, {
                                dateFrom,
                                continuationKey,
                            });
                            pages += 1;
                            for (const txn of transactions) {
                                const row = mapEbTransactionToRow({
                                    userId: ctx.user.id,
                                    bankAccountId: acc.id as string,
                                    accountUid: uid,
                                    txn,
                                    ownAccountNames,
                                });
                                if (row) {
                                    rows.push(row);
                                    // created_at is ISO midnight-UTC of the booked date.
                                    if (!newestBookedDate || row.created_at > newestBookedDate) {
                                        newestBookedDate = row.created_at;
                                    }
                                }
                                if (rows.length >= MAX_TXNS_PER_ACCOUNT) break;
                            }
                            if (!continuation_key) break;
                            continuationKey = continuation_key;
                        }
                    } catch (e) {
                        console.error('[enablebanking-sync] txn fetch failed for', uid, e);
                    }

                    const inserted = await insertNewEbTransactions(ctx.serviceClient, ctx.user.id, rows);
                    result.totals.transactions += inserted;

                    await ctx.serviceClient
                        .from('bank_accounts')
                        .update({
                            balance_minor: balanceMinor,
                            available_balance_minor: availableMinor,
                            currency,
                            last_balance_at: new Date().toISOString(),
                            ...(healedAccountType ? { account_type: healedAccountType } : {}),
                            ...(newestBookedDate ? { last_transaction_at: newestBookedDate } : {}),
                        })
                        .eq('id', acc.id);

                    result.totals.accounts += 1;
                }

                await ctx.serviceClient
                    .from('bank_connections')
                    .update({
                        sync_in_progress: false,
                        status: 'active',
                        last_synced_at: new Date().toISOString(),
                        last_error: null,
                        last_error_at: null,
                    })
                    .eq('id', conn.id);
                result.synced += 1;
            } catch (e) {
                const msg = e instanceof Error ? e.message : String(e);
                console.error('[enablebanking-sync] connection sync failed', conn.id, msg);
                await ctx.serviceClient
                    .from('bank_connections')
                    .update({
                        sync_in_progress: false,
                        status: 'error',
                        last_error: msg.slice(0, 200),
                        last_error_at: new Date().toISOString(),
                    })
                    .eq('id', conn.id);
                result.failed += 1;
                result.errors.push({ connectionId: conn.id, message: msg });
            }
        }

        return new Response(JSON.stringify(result), {
            status: 200,
            headers: { ...cors, 'Content-Type': 'application/json' },
        });
    } catch (err) {
        console.error('[enablebanking-sync] error:', err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: 'Enable Banking sync failed. Please try again.' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});
