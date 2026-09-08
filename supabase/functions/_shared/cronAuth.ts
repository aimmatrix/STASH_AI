// Bearer auth for pg_cron-invoked edge functions.
//
// The bearer a job sends is NOT the shared secret itself — it is
// HMAC-SHA256(master, "<function-name>"), so a bearer captured in transit (a
// proxy log, an accidentally logged Authorization header, a copied job row)
// is useless against any of the other ~20 cron endpoints. Before 2026-09-06
// every job sent one identical secret, so one capture authorised promo-expiry,
// payday-autosave, family-pro-reconcile and the mass email/push senders.
//
// Only the derived, function-scoped bearer is accepted. Retired environment
// secrets and raw masters must not bypass rotation of the database master.
//
// SQL side: public.cron_bearer('<function-name>') builds the same value with
// pgcrypto (migration 20260906130000). Keep the two in sync — if you change the
// derivation here, change it there in the same commit.
//
// The master is read from system_config_secrets.cron_master, the SAME row
// cron_bearer() reads, so the caller and the verifier cannot drift apart. They
// had drifted: on 2026-09-06 the value baked into the job rows no longer matched
// the edge env var, and every scheduled job had been answering 401 — invisibly,
// because net.http_post only enqueues, so cron.job_run_details still said
// "succeeded". One source of truth removes that whole failure class, and makes
// rotation a single UPDATE with nothing to copy by hand.
//
// A failed database read fails closed; it never resurrects a retired secret.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const encoder = new TextEncoder();

/** Cached briefly: cron endpoints are low-volume, but a burst of jobs fires on
 *  the hour. Short enough that a rotation takes effect within a minute. */
let cachedMaster: { value: string; at: number } | null = null;
const MASTER_TTL_MS = 60_000;

export async function readMasterFromDb(): Promise<string | null> {
    if (cachedMaster && Date.now() - cachedMaster.at < MASTER_TTL_MS) return cachedMaster.value;

    const url = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !serviceKey) return null;

    try {
        const { data, error } = await createClient(url, serviceKey)
            .from('system_config_secrets')
            .select('value')
            .eq('name', 'cron_master')
            .maybeSingle();
        if (error || !data?.value) {
            console.error('[cronAuth] could not read cron_master', { error });
            return null;
        }
        cachedMaster = { value: data.value, at: Date.now() };
        return data.value;
    } catch (e) {
        console.error('[cronAuth] cron_master read threw', e);
        return null;
    }
}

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
 * @param primaryEnv  Legacy argument retained for callers; no longer trusted.
 * @param fnName      This function's deployed name. Falls back to the last URL
 *                    path segment, which the platform controls. Callers should pass it explicitly.
 */
export async function assertCronAuth(
    req: Request,
    _primaryEnv: string,
    fnName?: string,
): Promise<Response | null> {
    const master = await readMasterFromDb();
    if (!master) return unauthorized();

    const token = (req.headers.get('Authorization') ?? '').match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
    if (!token) return unauthorized();

    // 1. Per-function derived token — what pg_cron sends.
    const name = fnName ?? new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? '';
    if (master && name && timingSafeEqual(token, await deriveToken(master, name))) return null;

    return unauthorized();
}
