// Bearer auth for pg_cron-invoked edge functions.
//
// The bearer a job sends is NOT the shared secret itself — it is
// HMAC-SHA256(master, "<function-name>"), so a bearer captured in transit (a
// proxy log, an accidentally logged Authorization header, a copied job row)
// is useless against any of the other ~20 cron endpoints. Before 2026-09-06
// every job sent one identical secret, so one capture authorised promo-expiry,
// payday-autosave, family-pro-reconcile and the mass email/push senders.
//
// The master is still accepted as a bearer. After the 2026-09-06 job migration
// it is never transmitted, so holding it already implies env-var or database
// access — which grants strictly more than any of these endpoints. Accepting it
// is what makes the rollout safe in both directions: a function deployed before
// or after the job migration authenticates either way, so no cron can 401
// during the window.
//
// SQL side: public.cron_bearer('<function-name>') builds the same value with
// pgcrypto (migration 20260906130000). Keep the two in sync — if you change the
// derivation here, change it there in the same commit.

const encoder = new TextEncoder();

/** Length-independent compare; avoids leaking the secret via response timing. */
function timingSafeEqual(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
}

async function deriveToken(master: string, fnName: string): Promise<string> {
    const key = await crypto.subtle.importKey(
        'raw',
        encoder.encode(master),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign'],
    );
    const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(fnName));
    return Array.from(new Uint8Array(sig))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
}

const unauthorized = () =>
    new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
    });

/**
 * Returns null when the caller is an authorised cron invoker, or a 401 Response
 * to return as-is.
 *
 * @param primaryEnv  Per-function secret env var, checked if it is ever set.
 * @param fnName      This function's deployed name. Falls back to the last URL
 *                    path segment, which the platform controls, so a wrong name
 *                    can only fall through to the master — never open access.
 */
export async function assertCronAuth(
    req: Request,
    primaryEnv: string,
    fnName?: string,
): Promise<Response | null> {
    const master = Deno.env.get('CRON_MASTER_SECRET') ?? Deno.env.get('TRUELAYER_CRON_SECRET');
    const perFunction = Deno.env.get(primaryEnv);
    // Fail closed: no secret configured means nobody is authorised.
    if (!master && !perFunction) return unauthorized();

    const token = (req.headers.get('Authorization') ?? '').match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
    if (!token) return unauthorized();

    // 1. Per-function derived token — what pg_cron sends.
    const name = fnName ?? new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? '';
    if (master && name && timingSafeEqual(token, await deriveToken(master, name))) return null;

    // 2. A dedicated per-function secret, if one is configured.
    if (perFunction && timingSafeEqual(token, perFunction)) return null;

    // 3. The master itself (not transmitted by cron; see header note).
    if (master && timingSafeEqual(token, master)) return null;

    return unauthorized();
}
