// supabase/functions/lifecycle-unsubscribe/index.ts
//
// One-click unsubscribe target for the lifecycle EMAIL arm (growth plan §6).
// Linked from every lifecycle email's footer and the List-Unsubscribe header.
//
// Security: the URL carries ?u=<user_id>&sig=<hmac>, where sig = HMAC-SHA256 of
// the user_id under LIFECYCLE_UNSUB_SECRET (falls back to TRUELAYER_CRON_SECRET,
// matching lifecycle-push). The signature stops anyone unsubscribing another
// user by guessing their id. No auth header required (it's a public mail link),
// so this function is deployed with verify_jwt = false.
//
// On success it flips user_notification_prefs.notify_lifecycle_email = false.
// Idempotent. Supports GET (human click → HTML page) and POST (RFC 8058
// one-click List-Unsubscribe-Post).

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

function requireEnv(name: string): string {
    const value = Deno.env.get(name);
    if (!value) throw new Error(`${name} env var not set`);
    return value;
}

function optionalEnv(name: string): string | null {
    const v = Deno.env.get(name);
    return v && v.length > 0 ? v : null;
}

function createServiceClient(): SupabaseClient {
    return createClient(
        requireEnv('SUPABASE_URL'),
        requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
        { auth: { persistSession: false, autoRefreshToken: false } },
    );
}

function htmlPage(message: string, ok: boolean): Response {
    const color = ok ? '#10B981' : '#EF4444';
    const body = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Stash</title></head>
<body style="margin:0;background:#f3f4f6;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" height="100%" cellpadding="0" cellspacing="0"><tr><td align="center" valign="middle" style="padding:48px 24px">
<table role="presentation" style="max-width:420px;background:#fff;border-radius:16px;padding:36px;text-align:center">
<tr><td>
<div style="font-size:22px;font-weight:700;color:${color};margin-bottom:16px">Stash</div>
<p style="font-size:16px;line-height:1.6;color:#111827;margin:0">${message}</p>
</td></tr></table></td></tr></table></body></html>`;
    return new Response(body, {
        status: ok ? 200 : 400,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
}

/** Constant-time-ish hex compare. */
function timingSafeEqualHex(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
}

async function verifySignature(userId: string, sig: string, secret: string): Promise<boolean> {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
        'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
    );
    const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(userId));
    const expected = [...new Uint8Array(sigBuf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    return timingSafeEqualHex(expected, sig.toLowerCase());
}

async function optOut(serviceClient: SupabaseClient, userId: string): Promise<void> {
    // Upsert so a user who has no prefs row yet still gets opted out.
    const { error } = await serviceClient
        .from('user_notification_prefs')
        .upsert(
            { user_id: userId, notify_lifecycle_email: false },
            { onConflict: 'user_id' },
        );
    if (error) {
        console.error('[lifecycle-unsubscribe] opt-out write failed:', error);
        throw new Error(error.message);
    }
}

Deno.serve(async (req: Request) => {
    if (req.method !== 'GET' && req.method !== 'POST') {
        return new Response('Method not allowed', { status: 405 });
    }
    try {
        const url = new URL(req.url);
        const userId = url.searchParams.get('u') ?? '';
        const sig = url.searchParams.get('sig') ?? '';
        if (!userId || !sig) {
            return htmlPage('This unsubscribe link is missing information. Please use the link from your email.', false);
        }

        const secret = optionalEnv('LIFECYCLE_UNSUB_SECRET') ?? requireEnv('TRUELAYER_CRON_SECRET');
        const valid = await verifySignature(userId, sig, secret);
        if (!valid) {
            return htmlPage('This unsubscribe link is invalid or has expired.', false);
        }

        await optOut(createServiceClient(), userId);

        if (req.method === 'POST') {
            // RFC 8058 one-click — no body needed.
            return new Response(JSON.stringify({ ok: true }), {
                status: 200, headers: { 'Content-Type': 'application/json' },
            });
        }
        return htmlPage("You're unsubscribed from emails like this from Stash. You'll still get important account notifications. You can re-enable anytime in the app.", true);
    } catch (err) {
        console.error('[lifecycle-unsubscribe] failed:', err instanceof Error ? err.message : String(err));
        return htmlPage('Something went wrong. Please try again later.', false);
    }
});
