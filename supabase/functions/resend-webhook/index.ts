// supabase/functions/resend-webhook/index.ts
//
// Receives Resend delivery events and records permanent failures in
// email_suppressions so _shared/email.ts never sends to that address again.
//
// Auth: shared secret in the Authorization header, configured as the webhook's
// custom header in the Resend dashboard. Fails CLOSED when unset — matching
// revenuecat-webhook, whose guard exists because an unset secret turned the
// expected value into the literal string "Bearer undefined".
//
// Deployed with verify_jwt = false (Resend cannot present a Supabase JWT).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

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
    if (req.headers.get('Authorization') !== `Bearer ${expectedSecret}`) {
        return new Response('Unauthorized', { status: 401 });
    }

    let event: Record<string, unknown>;
    try {
        event = await req.json();
    } catch {
        return new Response('Bad request', { status: 400 });
    }

    const type = String(event.type ?? '');
    const reason = SUPPRESSING_EVENTS[type];
    if (!reason) {
        // Deliveries, opens, clicks — acknowledge and ignore.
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

    const supabase = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
        { auth: { persistSession: false, autoRefreshToken: false } },
    );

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
