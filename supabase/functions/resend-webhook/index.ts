// supabase/functions/resend-webhook/index.ts
//
// Receives Resend delivery events and records permanent failures in
// email_suppressions so _shared/email.ts never sends to that address again.
//
// It also records engagement: email.opened / email.clicked set
// lifecycle_messages.opened_at / clicked_at (first event wins) on the row whose
// provider_message_id is the event's data.email_id. _shared/email.ts stores
// that id at send time (migration 20260923100400 added the columns). Opens
// need Resend's open tracking (a pixel, D9); clicks need click tracking.
//
// Auth: Resend signs every webhook with Svix and offers NO custom-header field
// in its dashboard, so the shared-secret-in-Authorization design this function
// originally shipped with would have rejected 100% of real callbacks. The
// secret is therefore the webhook's SIGNING SECRET (whsec_...), copied from
// Resend → Webhooks → the endpoint, and verified over the raw body.
//
// A plain `Authorization: Bearer <secret>` is still accepted so the endpoint
// stays curl-testable, but no Resend traffic ever takes that path.
//
// Fails CLOSED when unset — matching revenuecat-webhook, whose guard exists
// because an unset secret turned the expected value into "Bearer undefined".
//
// Deployed with verify_jwt = false (Resend cannot present a Supabase JWT).

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

/** Reject replays. Svix's own tolerance is 5 minutes; match it. */
const SIGNATURE_TOLERANCE_SECONDS = 300;

function timingSafeEqual(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
}

/**
 * Svix key material is the base64 body of the `whsec_...` secret. Copy-paste
 * reality is messier than the spec: values arrive wrapped in quotes, with a
 * trailing newline, base64url-encoded, or stripped of `=` padding, and a bare
 * `atob` throws on every one of those. Normalise first, then fall back to hex
 * and finally to raw UTF-8 bytes so a secret that is merely oddly encoded still
 * verifies — while a genuinely WRONG secret still fails the HMAC below.
 */
function decodeSecret(secret: string): Uint8Array | null {
    let raw = secret.trim().replace(/^["']|["']$/g, '');
    if (raw.startsWith('whsec_')) raw = raw.slice('whsec_'.length);
    if (!raw) return null;

    const b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    try {
        return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    } catch {
        // fall through
    }

    if (/^[0-9a-f]+$/i.test(raw) && raw.length % 2 === 0) {
        const out = new Uint8Array(raw.length / 2);
        for (let i = 0; i < out.length; i++) out[i] = parseInt(raw.slice(i * 2, i * 2 + 2), 16);
        console.warn('[resend-webhook] secret decoded as hex, not base64 — check it is the whsec_ signing secret');
        return out;
    }

    console.warn('[resend-webhook] secret is neither base64 nor hex; using raw bytes');
    return new TextEncoder().encode(raw);
}

/**
 * Verifies a Svix signature: base64 HMAC-SHA256 of `${id}.${timestamp}.${body}`
 * keyed by the base64-decoded secret. The header carries a space-separated list
 * of versioned signatures ("v1,xxx v1,yyy") because Svix supports key rotation,
 * so any one matching v1 entry authenticates the call.
 */
async function verifySvixSignature(
    req: Request,
    rawBody: string,
    secret: string,
): Promise<boolean> {
    const id = req.headers.get('svix-id') ?? req.headers.get('webhook-id');
    const timestamp = req.headers.get('svix-timestamp') ?? req.headers.get('webhook-timestamp');
    const signatures = req.headers.get('svix-signature') ?? req.headers.get('webhook-signature');
    if (!id || !timestamp || !signatures) return false;

    const sent = Number(timestamp);
    if (!Number.isFinite(sent)) return false;
    if (Math.abs(Date.now() / 1000 - sent) > SIGNATURE_TOLERANCE_SECONDS) {
        console.warn('[resend-webhook] rejecting: signature timestamp outside tolerance');
        return false;
    }

    const keyBytes = decodeSecret(secret);
    if (!keyBytes) return false;

    const key = await crypto.subtle.importKey(
        'raw',
        keyBytes,
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign'],
    );
    const mac = await crypto.subtle.sign(
        'HMAC',
        key,
        new TextEncoder().encode(`${id}.${timestamp}.${rawBody}`),
    );
    const expected = btoa(String.fromCharCode(...new Uint8Array(mac)));

    return signatures.split(' ').some((entry) => {
        const [version, value] = entry.split(',');
        return version === 'v1' && !!value && timingSafeEqual(value, expected);
    });
}

function serviceClient(): SupabaseClient {
    return createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
        { auth: { persistSession: false, autoRefreshToken: false } },
    );
}

/** Engagement events → the lifecycle_messages column they stamp. */
const ENGAGEMENT_COLUMNS: Record<string, 'opened_at' | 'clicked_at'> = {
    'email.opened': 'opened_at',
    'email.clicked': 'clicked_at',
};

/** The event's own time (top-level created_at), else now. Always a valid ISO string. */
function eventTimestamp(event: Record<string, unknown>): string {
    const raw = event.created_at;
    if (typeof raw === 'string') {
        const ms = Date.parse(raw);
        if (Number.isFinite(ms)) return new Date(ms).toISOString();
    }
    return new Date().toISOString();
}

/**
 * Stamps opened_at / clicked_at once (coalesce semantics: only while NULL).
 * Measurement only, so a failure is logged and acknowledged with 200 rather
 * than handed back to Resend as a 500 retry loop.
 */
async function recordEngagement(
    type: string,
    column: 'opened_at' | 'clicked_at',
    event: Record<string, unknown>,
): Promise<Response> {
    const data = (event.data ?? {}) as Record<string, unknown>;
    const emailId = typeof data.email_id === 'string' ? data.email_id.trim() : '';
    if (!emailId) {
        console.warn(`[resend-webhook] ${type} without data.email_id — ignoring`);
        return new Response(JSON.stringify({ received: true, recorded: false }), {
            headers: { 'Content-Type': 'application/json' },
        });
    }
    const { error } = await serviceClient()
        .from('lifecycle_messages')
        .update({ [column]: eventTimestamp(event) })
        .eq('provider_message_id', emailId)
        .is(column, null);
    if (error) {
        console.error(`[resend-webhook] ${column} write failed:`, error.message);
        return new Response(JSON.stringify({ received: true, recorded: false }), {
            headers: { 'Content-Type': 'application/json' },
        });
    }
    return new Response(JSON.stringify({ received: true, recorded: true }), {
        headers: { 'Content-Type': 'application/json' },
    });
}

/** Only permanent failures suppress. A soft bounce is a transient mailbox-full type error. */
const SUPPRESSING_EVENTS: Record<string, 'hard_bounce' | 'complaint'> = {
    'email.bounced': 'hard_bounce',
    'email.complained': 'complaint',
};

Deno.serve(async (req: Request) => {
    if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

    const expectedSecret = Deno.env.get('RESEND_WEBHOOK_SECRET');
    if (!expectedSecret) {
        console.error('[resend-webhook] RESEND_WEBHOOK_SECRET unset — rejecting all calls');
        return new Response('Unauthorized', { status: 401 });
    }
    // Read the body ONCE, as text: the signature covers the exact bytes sent, so
    // re-serialising parsed JSON would change them and never verify.
    const rawBody = await req.text();

    const bearerOk = req.headers.get('Authorization') === `Bearer ${expectedSecret}`;
    if (!bearerOk && !(await verifySvixSignature(req, rawBody, expectedSecret))) {
        return new Response('Unauthorized', { status: 401 });
    }

    let event: Record<string, unknown>;
    try {
        event = JSON.parse(rawBody);
    } catch {
        return new Response('Bad request', { status: 400 });
    }

    const type = String(event.type ?? '');

    const engagementColumn = ENGAGEMENT_COLUMNS[type];
    if (engagementColumn) return await recordEngagement(type, engagementColumn, event);

    const reason = SUPPRESSING_EVENTS[type];
    if (!reason) {
        // Deliveries and everything else — acknowledge and ignore.
        return new Response(JSON.stringify({ received: true, suppressed: false }), {
            headers: { 'Content-Type': 'application/json' },
        });
    }

    const data = (event.data ?? {}) as Record<string, unknown>;
    const bounce = (data.bounce ?? {}) as Record<string, unknown>;

    // Normalise once, here: lower-cased to match the table's lower-cased PK and
    // the lookup in _shared/email.ts, then deduped. A repeated address in
    // data.to would make the upsert below hit Postgres 21000 ("ON CONFLICT DO
    // UPDATE command cannot affect row a second time"), which returns 500 and
    // puts Resend into a retry loop on a payload that can never succeed.
    const emails = [...new Set(
        (Array.isArray(data.to) ? data.to as unknown[] : [])
            .filter((e): e is string => typeof e === 'string')
            .map((e) => e.trim().toLowerCase())
            .filter((e) => e.length > 0),
    )];
    if (emails.length === 0) {
        console.warn('[resend-webhook] suppressing event with no recipient:', type);
        return new Response(JSON.stringify({ received: true, suppressed: false }), {
            headers: { 'Content-Type': 'application/json' },
        });
    }

    // Resend classifies a bounce at data.bounce.type as "Permanent" or
    // "Temporary" (its normalisation of SES's "Transient"). Only a permanent
    // failure may suppress: a temporary one — full mailbox, greylisting,
    // deferral — must never irreversibly kill a real customer's account email.
    //
    // The test is an ALLOW-list, so an absent or unrecognised classification
    // falls through to "do not suppress" and is logged. The cost of a missed
    // suppression is one more bounce; the cost of a wrong one is a user who
    // silently stops receiving password resets. Complaints are unaffected —
    // they carry no bounce object and always suppress.
    const bounceType = String(bounce.type ?? data.bounce_type ?? data.bounceType ?? '').toLowerCase();
    const bounceSubType = String(bounce.subType ?? bounce.sub_type ?? '');
    const isPermanent = bounceType === 'permanent' || bounceType === 'hard';

    if (reason === 'hard_bounce' && !isPermanent) {
        console.log(
            `[resend-webhook] not suppressing ${type}: bounce.type=${bounceType || '(absent)'} ` +
            `subType=${bounceSubType || '(absent)'}`,
        );
        return new Response(JSON.stringify({ received: true, suppressed: false }), {
            headers: { 'Content-Type': 'application/json' },
        });
    }

    const supabase = serviceClient();

    // Resend's human-readable diagnostic is at data.bounce.message; subType
    // ("Suppressed" vs "MessageRejected" vs "General") is the distinction that
    // actually matters when triaging a suppression months later.
    const detail = [
        String(bounce.message ?? data.reason ?? type),
        bounceSubType ? `[${bounceSubType}]` : '',
    ].filter(Boolean).join(' ').slice(0, 500);

    const rows = emails.map((email) => ({ email, reason, detail }));

    const { error } = await supabase
        .from('email_suppressions')
        .upsert(rows, { onConflict: 'email' });

    if (error) {
        console.error('[resend-webhook] suppression write failed:', error.message);
        return new Response('Server error', { status: 500 });
    }

    console.log(`[resend-webhook] suppressed ${rows.length} address(es) for ${reason}`);
    return new Response(JSON.stringify({ received: true, suppressed: true }), {
        headers: { 'Content-Type': 'application/json' },
    });
});
