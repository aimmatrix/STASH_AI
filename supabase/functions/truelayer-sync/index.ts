// supabase/functions/truelayer-sync/index.ts
//
// Pulls fresh accounts + balances + transactions for one connection (or all
// active connections owned by the caller). Refreshes the access token if
// it's within 60 seconds of expiry.
//
// Body: { connectionId?: string }   // omit = sync all of caller's connections
//
// On per-connection failure, records last_error + last_error_at and continues
// with the rest. Returns a summary { synced, failed, errors[] }.

import {
    listAccounts,
    getAccountBalance,
    listTransactions,
    listCards,
    getCardBalance,
    listCardTransactions,
    refreshAccessToken,
    type TLCard,
} from '../_shared/trueLayerClient.ts';
import { encryptToken, decryptToken } from '../_shared/cryptoTokens.ts';
import { minorUnitFactor } from '../_shared/minorUnits.ts';
import {
    AuthError,
    authErrorResponse,
    requireProUser,
} from '../_shared/auth.ts';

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

interface ConnectionRow {
    id: string;
    user_id: string;
    access_token_ciphertext: string;
    refresh_token_ciphertext: string;
    token_expires_at: string | null;
    consent_expires_at: string | null;
    status: string;
}

function normaliseCardNetwork(cardNetwork: string): 'visa' | 'mastercard' | 'amex' | 'other' {
    const network = cardNetwork.toLowerCase();
    if (network.includes('visa')) return 'visa';
    if (network.includes('master')) return 'mastercard';
    if (network.includes('amex')) return 'amex';
    return 'other';
}

interface TransactionInsertRow {
    user_id: string;
    bank_account_id: string;
    external_id: string;
    amount: number;
    type: 'income' | 'expense';
    currency_code: string;
    description: string;
    merchant: string;
    category: string | null;
    created_at: string;
    is_verified: boolean;
}

// Detects whether a TrueLayer transaction is an internal pot/account transfer
// for the user (e.g., Monzo pot transactions where description is just the
// other account's name). Returns the canonical 'Manual Stash' category so
// downstream isCountableSpend / safe-to-spend math excludes it automatically.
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
    serviceClient: ReturnType<typeof import('https://esm.sh/@supabase/supabase-js@2').createClient>,
    userId: string,
    rows: TransactionInsertRow[],
    logTag: string,
): Promise<number> {
    if (rows.length === 0) return 0;

    const externalIds = rows.map(r => r.external_id);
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
    const toInsert = rows.filter(r => !seen.has(r.external_id));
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

async function ensureFreshToken(
    serviceClient: ReturnType<typeof import('https://esm.sh/@supabase/supabase-js@2').createClient>,
    conn: ConnectionRow,
): Promise<string> {
    const expiresAt = conn.token_expires_at ? new Date(conn.token_expires_at) : null;
    const within60s = !expiresAt || (expiresAt.getTime() - Date.now() < 60_000);

    const accessToken = await decryptToken(conn.access_token_ciphertext);
    if (!within60s) return accessToken;

    const refreshToken = await decryptToken(conn.refresh_token_ciphertext);
    const tokens = await refreshAccessToken(refreshToken);

    const newAccessEnc = await encryptToken(tokens.access_token);
    // TrueLayer rotates refresh tokens — always store the new one.
    const newRefreshEnc = await encryptToken(tokens.refresh_token);
    const newExpiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();

    const { error: updateErr } = await serviceClient
        .from('bank_connections')
        .update({
            access_token_ciphertext: newAccessEnc,
            refresh_token_ciphertext: newRefreshEnc,
            token_expires_at: newExpiresAt,
        })
        .eq('id', conn.id);

    if (updateErr) {
        console.error('[truelayer-sync] token update failed:', updateErr);
        throw new Error(`Token persistence failed: ${updateErr.message}`);
    }

    return tokens.access_token;
}

async function syncOne(
    serviceClient: ReturnType<typeof import('https://esm.sh/@supabase/supabase-js@2').createClient>,
    conn: ConnectionRow,
): Promise<{ accounts: number; transactions: number }> {
    // 1. Mark in-progress
    await serviceClient
        .from('bank_connections')
        .update({ sync_in_progress: true })
        .eq('id', conn.id);

    try {
        const accessToken = await ensureFreshToken(serviceClient, conn);

        // 2. Pull accounts
        const accounts = await listAccounts(accessToken);

        // Build a set of the user's own bank/card account display names. Used
        // to detect Monzo-style pot transfers (description = destination pot
        // name, e.g. "Locked", "Savings") and auto-classify them as internal.
        const { data: existingAccounts } = await serviceClient
            .from('bank_accounts')
            .select('account_name')
            .eq('user_id', conn.user_id);
        const userAccountNamesLower = new Set<string>(
            [
                ...accounts.map(a => a.display_name),
                ...(existingAccounts ?? []).map((r: { account_name: string | null }) => r.account_name),
            ]
                .filter((n): n is string => !!n)
                .map(n => n.trim().toLowerCase()),
        );

        let txnTotal = 0;

        for (const a of accounts) {
            // Upsert account row + capture local id
            const { data: accountRow, error: accErr } = await serviceClient
                .from('bank_accounts')
                .upsert({
                    connection_id: conn.id,
                    user_id: conn.user_id,
                    external_account_id: a.account_id,
                    account_name: a.display_name,
                    account_type: a.account_type,
                    currency: a.currency,
                    account_number_last4: a.account_number?.number?.slice(-4) ?? null,
                    sort_code_last2: a.account_number?.sort_code?.slice(-2) ?? null,
                }, { onConflict: 'connection_id,external_account_id' })
                .select('id')
                .single();

            if (accErr || !accountRow) {
                console.error('[truelayer-sync] account upsert failed:', accErr);
                continue;
            }

            // 3. Balance
            try {
                const bal = await getAccountBalance(accessToken, a.account_id);
                if (bal) {
                    // Scale major→minor by the ACCOUNT's own currency (3-decimal
                    // OMR = x1000, 0-decimal JPY = x1), NOT a hardcoded x100 which
                    // mis-scales those. x100 for every 2-decimal currency (GBP/EUR/…)
                    // so existing linked accounts are unchanged.
                    const factor = minorUnitFactor(a.currency);
                    await serviceClient
                        .from('bank_accounts')
                        .update({
                            balance_minor: Math.round(bal.current * factor),
                            available_balance_minor: Math.round(bal.available * factor),
                            overdraft_minor: bal.overdraft != null ? Math.round(bal.overdraft * factor) : null,
                            last_balance_at: bal.update_timestamp ?? new Date().toISOString(),
                        })
                        .eq('id', accountRow.id);

                    try {
                        await serviceClient
                            .from('bank_account_balance_snapshots')
                            .upsert({
                                bank_account_id: accountRow.id,
                                user_id: conn.user_id,
                                snapshot_date: new Date().toISOString().slice(0, 10),
                                balance_minor: Math.round(bal.current * factor),
                                available_balance_minor: Math.round(bal.available * factor),
                                credit_limit_minor: null,
                            }, { onConflict: 'bank_account_id,snapshot_date' });
                    } catch (snapshotErr) {
                        console.error('[truelayer-sync] balance snapshot upsert failed for', a.account_id, snapshotErr);
                    }
                }
            } catch (e) {
                console.error('[truelayer-sync] balance failed for', a.account_id, e);
            }

            // 4. Transactions — last 90 days
            try {
                const fromIso = new Date(Date.now() - 90 * 86400 * 1000).toISOString().slice(0, 10);
                const txns = await listTransactions(accessToken, a.account_id, fromIso);

                if (txns.length > 0) {
                    const formatted: TransactionInsertRow[] = txns.map(t => {
                        const signedAmount = t.transaction_type === 'DEBIT'
                            ? -Math.abs(t.amount)
                            : Math.abs(t.amount);
                        const isInternal = classifyInternalTransfer(
                            t.description, t.merchant_name, userAccountNamesLower,
                        );
                        return {
                            user_id: conn.user_id,
                            bank_account_id: accountRow.id,
                            external_id: `tl_${t.transaction_id}`,
                            amount: signedAmount,
                            type: signedAmount < 0 ? 'expense' : 'income',
                            currency_code: t.currency,
                            description: t.description,
                            merchant: t.merchant_name ?? t.description ?? 'Unknown',
                            // Pot/account transfers between the user's own accounts use
                            // the canonical 'Manual Stash' category (see
                            // lib/transactionFilters.ts) so they're excluded from
                            // spend totals + Atlas context everywhere downstream.
                            category: isInternal
                                ? 'Manual Stash'
                                : (t.transaction_classification?.[0] ?? t.transaction_category ?? null),
                            created_at: t.timestamp,
                            // The bank already verified that this transaction exists —
                            // the user does NOT need to manually approve every
                            // bank-imported row. Review queue only shows things that
                            // genuinely need attention (manual-entry / no-category).
                            is_verified: true,
                        };
                    });

                    const inserted = await insertNewTransactions(
                        serviceClient,
                        conn.user_id,
                        formatted,
                        '[truelayer-sync]',
                    );
                    txnTotal += inserted;

                    // Track newest transaction date for incremental future syncs
                    const newest = txns.reduce((m, t) =>
                        t.timestamp > m ? t.timestamp : m, '1970-01-01');
                    await serviceClient
                        .from('bank_accounts')
                        .update({ last_transaction_at: newest })
                        .eq('id', accountRow.id);
                }
            } catch (e) {
                console.error('[truelayer-sync] txns failed for', a.account_id, e);
            }
        }

        let cards: TLCard[] = [];
        try {
            cards = await listCards(accessToken);

            for (const c of cards) {
                // Upsert card row + capture local id
                const { data: cardRow, error: cardErr } = await serviceClient
                    .from('bank_accounts')
                    .upsert({
                        connection_id: conn.id,
                        user_id: conn.user_id,
                        external_account_id: c.account_id,
                        account_name: c.display_name,
                        account_type: 'CREDIT_CARD',
                        currency: c.currency,
                        account_number_last4: c.partial_card_number,
                        sort_code_last2: null,
                        card_network: normaliseCardNetwork(c.card_network),
                        card_name: c.name_on_card ?? c.display_name,
                    }, { onConflict: 'connection_id,external_account_id' })
                    .select('id')
                    .single();

                if (cardErr || !cardRow) {
                    console.error('[truelayer-sync] card upsert failed:', cardErr);
                    continue;
                }

                // Card balance
                try {
                    const bal = await getCardBalance(accessToken, c.account_id);
                    if (bal) {
                        // Scale major→minor by the CARD's own currency (see account
                        // balance block above) — x100 for 2-decimal currencies keeps
                        // existing cards unchanged; x1000/x1 fixes 3-/0-decimal ones.
                        const factor = minorUnitFactor(c.currency);
                        await serviceClient
                            .from('bank_accounts')
                            .update({
                                balance_minor: Math.round(bal.current * factor),
                                available_balance_minor: Math.round(bal.available * factor),
                                credit_limit_minor: Math.round(bal.credit_limit * factor),
                                available_credit_minor: Math.round(bal.available * factor),
                                last_statement_balance_minor: bal.last_statement_balance != null
                                    ? Math.round(bal.last_statement_balance * factor)
                                    : null,
                                last_statement_date: bal.last_statement_date ?? null,
                                minimum_payment_minor: bal.payment_due != null
                                    ? Math.round(bal.payment_due * factor)
                                    : null,
                                payment_due_date: bal.payment_due_date ?? null,
                                last_balance_at: bal.update_timestamp ?? new Date().toISOString(),
                            })
                            .eq('id', cardRow.id);

                        try {
                            await serviceClient
                                .from('bank_account_balance_snapshots')
                                .upsert({
                                    bank_account_id: cardRow.id,
                                    user_id: conn.user_id,
                                    snapshot_date: new Date().toISOString().slice(0, 10),
                                    balance_minor: Math.round(bal.current * factor),
                                    available_balance_minor: Math.round(bal.available * factor),
                                    credit_limit_minor: bal.credit_limit != null
                                        ? Math.round(bal.credit_limit * factor)
                                        : null,
                                }, { onConflict: 'bank_account_id,snapshot_date' });
                        } catch (snapshotErr) {
                            console.error('[truelayer-sync] card balance snapshot upsert failed for', c.account_id, snapshotErr);
                        }
                    }
                } catch (e) {
                    console.error('[truelayer-sync] card balance failed for', c.account_id, e);
                }

                // Card transactions — last 90 days
                try {
                    const fromIso = new Date(Date.now() - 90 * 86400 * 1000).toISOString().slice(0, 10);
                    const txns = await listCardTransactions(accessToken, c.account_id, fromIso);

                    if (txns.length > 0) {
                        const formatted: TransactionInsertRow[] = txns.map(t => {
                            const signedAmount = t.transaction_type === 'DEBIT'
                                ? -Math.abs(t.amount)
                                : Math.abs(t.amount);
                            const isInternal = classifyInternalTransfer(
                                t.description, t.merchant_name, userAccountNamesLower,
                            );
                            return {
                                user_id: conn.user_id,
                                bank_account_id: cardRow.id,
                                external_id: `tl_${t.transaction_id}`,
                                amount: signedAmount,
                                type: signedAmount < 0 ? 'expense' : 'income',
                                currency_code: t.currency,
                                description: t.description,
                                merchant: t.merchant_name ?? t.description ?? 'Unknown',
                                category: isInternal
                                    ? 'Manual Stash'
                                    : (t.transaction_classification?.[0] ?? t.transaction_category ?? null),
                                created_at: t.timestamp,
                                is_verified: true,
                            };
                        });

                        const inserted = await insertNewTransactions(
                            serviceClient,
                            conn.user_id,
                            formatted,
                            '[truelayer-sync card]',
                        );
                        txnTotal += inserted;

                        // Track newest transaction date for incremental future syncs
                        const newest = txns.reduce((m, t) =>
                            t.timestamp > m ? t.timestamp : m, '1970-01-01');
                        await serviceClient
                            .from('bank_accounts')
                            .update({ last_transaction_at: newest })
                            .eq('id', cardRow.id);
                    }
                } catch (e) {
                    console.error('[truelayer-sync] card txns failed for', c.account_id, e);
                }
            }
        } catch (e) {
            console.error('[truelayer-sync] cards fetch failed:', e);
        }

        // 5. Mark success
        await serviceClient
            .from('bank_connections')
            .update({
                sync_in_progress: false,
                last_synced_at: new Date().toISOString(),
                last_error: null,
                last_error_at: null,
                status: 'active',
            })
            .eq('id', conn.id);

        return { accounts: accounts.length + cards.length, transactions: txnTotal };
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error('[truelayer-sync] sync failed for', conn.id, msg);

        // Detect token / consent failures vs transient errors
        const isAuthError = msg.includes('401') || msg.includes('refresh_token')
            || msg.includes('invalid_grant');
        const newStatus = isAuthError ? 'expired' : 'error';

        await serviceClient
            .from('bank_connections')
            .update({
                sync_in_progress: false,
                last_error: msg.slice(0, 500),
                last_error_at: new Date().toISOString(),
                status: newStatus,
            })
            .eq('id', conn.id);

        throw err;
    }
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const ctx = await requireProUser(req);

        let connectionId: string | null = null;
        try {
            const body = await req.json();
            if (body && typeof body.connectionId === 'string') {
                connectionId = body.connectionId;
            }
        } catch {
            // body optional
        }

        let query = ctx.serviceClient
            .from('bank_connections')
            .select('id, user_id, access_token_ciphertext, refresh_token_ciphertext, token_expires_at, consent_expires_at, status')
            .eq('user_id', ctx.user.id)
            .in('status', ['active', 'error'])
            // TrueLayer connections only — enable_banking rows have NULL token
            // ciphertexts and their own sync fn (see truelayer-cron-sync).
            .eq('provider', 'truelayer');

        if (connectionId) query = query.eq('id', connectionId);

        const { data: conns, error: fetchErr } = await query;
        if (fetchErr) {
            console.error('[truelayer-sync] failed to fetch connections:', fetchErr);
            throw new Error('Failed to fetch connections');
        }
        if (!conns || conns.length === 0) {
            return new Response(JSON.stringify({ synced: 0, failed: 0, errors: [] }), {
                status: 200, headers: { ...cors, 'Content-Type': 'application/json' },
            });
        }

        let synced = 0, failed = 0;
        const errors: Array<{ connectionId: string; message: string }> = [];
        let totalAccounts = 0, totalTransactions = 0;

        for (const conn of conns as ConnectionRow[]) {
            try {
                const r = await syncOne(ctx.serviceClient, conn);
                synced++;
                totalAccounts += r.accounts;
                totalTransactions += r.transactions;
            } catch (e) {
                failed++;
                errors.push({
                    connectionId: conn.id,
                    message: e instanceof Error ? e.message : String(e),
                });
            }
        }

        return new Response(JSON.stringify({
            synced, failed, errors,
            totals: { accounts: totalAccounts, transactions: totalTransactions },
        }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
    } catch (err) {
        console.error('[truelayer-sync] error:', err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: 'Internal error' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});
