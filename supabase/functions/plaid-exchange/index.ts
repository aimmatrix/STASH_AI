// supabase/functions/plaid-exchange/index.ts
//
// Completes a Plaid Hosted Link flow. The client re-presents the SAME
// link_token it opened Hosted Link with; we then:
//   1. GET /link/token/get         → find the finished session's public_token
//   2. POST /item/public_token/exchange → access_token + item_id
//   3. GET /accounts/get           → the accounts inside that item
//   4. persist bank_connections (+ bank_accounts), access_token encrypted
//
// The public_token NEVER touches the client. That's the whole reason we look
// the session up server-side instead of having Hosted Link hand the token back
// through the redirect — a deep link is not a confidential channel.
//
// Sibling of enablebanking-callback — same shape (Pro gate, service-role
// persistence, per-account best-effort balance seeding).

import {
    exchangePublicToken,
    firstFinishedItemAdd,
    getAccounts,
    getInstitution,
    getLinkToken,
    findMissingPlaidEnv,
    PlaidError,
    PLAID_ENV,
    type PlaidAccount,
} from '../_shared/plaidClient.ts';
import {
    AuthError,
    authErrorResponse,
    requireProUser,
} from '../_shared/auth.ts';
import { encryptToken } from '../_shared/cryptoTokens.ts';
import { minorUnitFactor } from '../_shared/minorUnits.ts';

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

/** Plaid returns decimal major units (12.34). Our columns are BIGINT minor
 *  units. Round rather than truncate — 0.1+0.2 style float drift otherwise
 *  loses a penny on some values. */
function toMinor(amount: number | null | undefined, currency: string): number | null {
    if (typeof amount !== 'number' || !Number.isFinite(amount)) return null;
    return Math.round(amount * minorUnitFactor(currency));
}

/** Map Plaid's type/subtype onto the repo's account_type vocabulary
 *  ('TRANSACTION' | 'SAVINGS' | 'CREDIT_CARD' | 'LOAN'). */
function mapAccountType(type: string | null | undefined, subtype: string | null | undefined): string {
    const t = (type ?? '').toLowerCase();
    const s = (subtype ?? '').toLowerCase();
    if (t === 'credit') return 'CREDIT_CARD';
    if (t === 'loan') return 'LOAN';
    if (t === 'depository' && (s === 'savings' || s === 'cd' || s === 'money market')) return 'SAVINGS';
    return 'TRANSACTION';
}

function accountCurrency(a: PlaidAccount): string {
    return a.balances?.iso_currency_code
        ?? a.balances?.unofficial_currency_code
        ?? 'GBP';
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const missing = findMissingPlaidEnv();
        if (missing.length > 0) {
            console.error('[plaid-exchange] missing env:', missing);
            return new Response(
                JSON.stringify({ error: `Plaid is not configured on the server. Missing: ${missing.join(', ')}.` }),
                { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        let body: Record<string, unknown> = {};
        try {
            body = (await req.json()) ?? {};
        } catch {
            // handled by the validation below
        }

        const linkToken = body.linkToken;
        if (typeof linkToken !== 'string' || linkToken.length === 0) {
            return new Response(
                JSON.stringify({ error: 'Expected { linkToken: string }.' }),
                { status: 400, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        const ctx = await requireProUser(req);

        // ── 1. Find the finished Link session ───────────────────────────────
        const session = await getLinkToken(linkToken);
        const itemAdd = firstFinishedItemAdd(session);
        if (!itemAdd?.public_token) {
            // User backed out, or the browser returned before Plaid finalised.
            // Not an error — the client shows "not finished" and lets them retry.
            return new Response(
                JSON.stringify({ ok: false, pending: true }),
                { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        // ── 2. Exchange for the long-lived access token ─────────────────────
        const exchanged = await exchangePublicToken(itemAdd.public_token);

        // ── 3. Institution metadata (best effort — never block the link) ────
        const institutionId = itemAdd.institution?.institution_id ?? null;
        let institutionName = itemAdd.institution?.name ?? 'Connected Bank';
        if (institutionId) {
            try {
                const countries = PLAID_ENV === 'sandbox' ? ['US'] : ['GB'];
                const inst = await getInstitution(institutionId, countries);
                institutionName = inst.institution.name ?? institutionName;
            } catch (e) {
                console.error('[plaid-exchange] institution lookup failed:', e);
            }
        }
        // institution_logo_url stays NULL: every other provider stores an https
        // URL there, but Plaid only returns the logo as base64 PNG bytes. Inlining
        // a ~10-50KB data URI into a column that list queries select would bloat
        // every connected-accounts read. Enable Banking already ships NULL here,
        // so the UI handles it. Revisit with a Storage upload if logos matter.

        // ── 4. Persist the connection ───────────────────────────────────────
        // item_id is Plaid's stable connection handle and is NOT a bearer
        // credential on its own — safe as provider_connection_id. The
        // access_token is the credential, and only ever lands encrypted.
        const accessCiphertext = await encryptToken(exchanged.access_token);

        const { data: connection, error: insertErr } = await ctx.serviceClient
            .from('bank_connections')
            .insert({
                user_id: ctx.user.id,
                provider: 'plaid',
                provider_connection_id: exchanged.item_id,
                institution_id: institutionId,
                institution_name: institutionName,
                institution_logo_url: null,
                status: 'active',
                access_token_ciphertext: accessCiphertext,
                // Plaid access tokens do not expire and there is no refresh
                // token — re-auth happens via ITEM_LOGIN_REQUIRED + update mode.
                refresh_token_ciphertext: null,
                token_expires_at: null,
                consent_expires_at: null,
            })
            .select('id')
            .single();

        if (insertErr || !connection) {
            console.error('[plaid-exchange] insert failed:', insertErr);
            throw new AuthError(500, 'Failed to persist connection');
        }

        // ── 5. Seed accounts ────────────────────────────────────────────────
        let accountCount = 0;
        try {
            const { accounts } = await getAccounts(exchanged.access_token);
            for (const a of accounts) {
                const currency = accountCurrency(a);
                const { error: acctErr } = await ctx.serviceClient.from('bank_accounts').upsert({
                    connection_id: connection.id,
                    user_id: ctx.user.id,
                    external_account_id: a.account_id,
                    account_name: a.name ?? a.official_name ?? 'Account',
                    account_type: mapAccountType(a.type, a.subtype),
                    currency,
                    balance_minor: toMinor(a.balances?.current, currency),
                    available_balance_minor: toMinor(a.balances?.available, currency),
                    account_number_last4: a.mask ?? null,
                    last_balance_at: new Date().toISOString(),
                }, { onConflict: 'connection_id,external_account_id' });

                if (acctErr) {
                    console.error('[plaid-exchange] account upsert failed for', a.account_id, acctErr);
                    continue;
                }
                accountCount += 1;
            }
        } catch (e) {
            // The connection row already exists and is usable — a later sync can
            // backfill accounts. Surfacing a hard error here would strand the
            // user with a linked-but-invisible bank.
            console.error('[plaid-exchange] accounts fetch failed:', e);
        }

        return new Response(
            JSON.stringify({
                ok: true,
                connectionId: connection.id,
                institutionName,
                accounts: accountCount,
            }),
            { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    } catch (err) {
        console.error('[plaid-exchange] error:', err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        if (err instanceof PlaidError) {
            return new Response(
                JSON.stringify({ error: `Plaid rejected the exchange (${err.errorCode ?? 'unknown'}). ${err.message}` }),
                { status: 502, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }
        return new Response(
            JSON.stringify({ error: 'Could not finish linking your bank. Please try again.' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});
