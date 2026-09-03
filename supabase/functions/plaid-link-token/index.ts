// supabase/functions/plaid-link-token/index.ts
//
// Mints a Plaid **Hosted Link** token for the calling user. Two POST modes:
//   { probe: true } → resolved env + which required secrets are unset
//                     (still needs the app JWT; returns no secret VALUES)
//   {}       (default) → creates the link token and returns the hosted URL
//
// Sibling of enablebanking-auth-url / truelayer-auth-url — same shape (probe
// path, missing-env surfacing, Pro gate), adapted to Plaid's Hosted Link model.
//
// Why Hosted Link and not the React Native SDK: hosted_link hands back a plain
// https URL we open with expo-web-browser, so the flow stays OTA-updatable.
// The native SDK would need an EAS rebuild — see lib/featureFlags.ts:112-121.

import {
    createHostedLinkToken,
    findMissingPlaidEnv,
    PlaidError,
    PLAID_ENV,
} from '../_shared/plaidClient.ts';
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

// Where Plaid sends the browser when Hosted Link finishes, and where it POSTs
// item/transaction events. Both default to this project's own edge functions so
// a fresh environment works without extra secrets, but stay overridable.
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';

function completionRedirectUri(): string {
    return Deno.env.get('PLAID_REDIRECT_URI') ?? `${SUPABASE_URL}/functions/v1/plaid-redirect`;
}

function webhookUrl(): string {
    return Deno.env.get('PLAID_WEBHOOK_URL') ?? `${SUPABASE_URL}/functions/v1/plaid-webhook`;
}

// Sandbox institutions are US-only, so linking anything at all in sandbox needs
// 'US' in country_codes. Production for this app is UK-first. Overridable so we
// don't need a redeploy to widen coverage.
function countryCodes(): string[] {
    const raw = Deno.env.get('PLAID_COUNTRY_CODES');
    if (raw) {
        const parsed = raw.split(',').map((c) => c.trim().toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c));
        if (parsed.length > 0) return parsed;
    }
    return PLAID_ENV === 'sandbox' ? ['US'] : ['GB'];
}

function products(): string[] {
    const raw = Deno.env.get('PLAID_PRODUCTS');
    if (raw) {
        const parsed = raw.split(',').map((p) => p.trim().toLowerCase()).filter(Boolean);
        if (parsed.length > 0) return parsed;
    }
    return ['transactions'];
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const missing = findMissingPlaidEnv();

        let body: Record<string, unknown> = {};
        try {
            body = (await req.json()) ?? {};
        } catch {
            // body optional
        }

        // Everything here is Pro-gated, including the probe — the probe leaks
        // no secret values, but there's no reason to expose config shape wider.
        const { user } = await requireProUser(req);

        // ── Probe: config diagnosis, no secret VALUES ───────────────────────
        if (body.probe === true) {
            return new Response(
                JSON.stringify({
                    env: PLAID_ENV,
                    missing_env: missing,
                    // client_id is a public identifier (it ships in Link URLs);
                    // PLAID_SECRET is never returned.
                    client_id: Deno.env.get('PLAID_CLIENT_ID') ?? null,
                    redirect_uri: completionRedirectUri(),
                    webhook: webhookUrl(),
                    country_codes: countryCodes(),
                    products: products(),
                }),
                { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        if (missing.length > 0) {
            console.error('[plaid-link-token] missing env:', missing);
            return new Response(
                JSON.stringify({
                    error: `Plaid is not configured on the server. Missing: ${missing.join(', ')}. Ask the admin to set these Supabase project secrets.`,
                }),
                { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        const result = await createHostedLinkToken({
            clientUserId: user.id,
            countryCodes: countryCodes(),
            products: products(),
            webhook: webhookUrl(),
            completionRedirectUri: completionRedirectUri(),
        });

        return new Response(
            JSON.stringify({
                linkToken: result.link_token,
                hostedLinkUrl: result.hosted_link_url,
                expiration: result.expiration,
                env: PLAID_ENV,
            }),
            { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    } catch (err) {
        console.error('[plaid-link-token] error:', err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        if (err instanceof PlaidError) {
            // INVALID_FIELD on redirect_uri is by far the most common setup
            // failure — the URI must be allow-listed in the Plaid dashboard.
            return new Response(
                JSON.stringify({ error: `Plaid rejected the link request (${err.errorCode ?? 'unknown'}). ${err.message}` }),
                { status: 502, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }
        return new Response(
            JSON.stringify({ error: 'Plaid link prep failed. Please try again.' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});
