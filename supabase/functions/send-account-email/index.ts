// supabase/functions/send-account-email/index.ts
//
// Sends the account emails that have no server-side event of their own:
//   welcome           — fired by a DB trigger when email_confirmed_at is set
//   password_changed  — fired by the client after a successful password update
//   promo_ending      — fired once, by hand, from scripts/send_promo_ending_email.sql
//
// Dual auth, because the callers are different in kind:
//   * A database trigger has no user JWT, so it presents ACCOUNT_EMAIL_SECRET
//     and may act for any user.
//   * The client has a user JWT and may only trigger password_changed, and
//     only for itself. It must never be able to fire `welcome` on demand.
// Fails CLOSED when the secret is unset, matching revenuecat-webhook.
// verify_jwt = false because the trigger cannot present a JWT.

import { sendProductEmail, createServiceClient } from '../_shared/email.ts';
import type { EmailTemplateKey } from '../_shared/emailTemplates.ts';

const ALLOWED: EmailTemplateKey[] = ['welcome', 'password_changed', 'promo_ending'];

/** Templates a user-JWT caller may fire for itself. */
const SELF_SERVE: EmailTemplateKey[] = ['password_changed'];

Deno.serve(async (req: Request) => {
    if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

    const expectedSecret = Deno.env.get('ACCOUNT_EMAIL_SECRET');
    if (!expectedSecret) {
        console.error('[send-account-email] ACCOUNT_EMAIL_SECRET unset — rejecting all calls');
        return new Response('Unauthorized', { status: 401 });
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    const supabase = createServiceClient();

    // null = trusted server caller (may act for any user).
    // non-null = a user JWT, constrained to itself.
    let callerUserId: string | null = null;
    if (authHeader !== `Bearer ${expectedSecret}`) {
        const jwt = authHeader.replace('Bearer ', '');
        if (!jwt) return new Response('Unauthorized', { status: 401 });
        const { data: caller } = await supabase.auth.getUser(jwt);
        if (!caller?.user) return new Response('Unauthorized', { status: 401 });
        callerUserId = caller.user.id;
    }

    let body: { user_id?: string; template?: string };
    try {
        body = await req.json();
    } catch {
        return new Response('Bad request', { status: 400 });
    }

    const userId = body.user_id ?? '';
    const template = body.template as EmailTemplateKey;
    if (!userId || !ALLOWED.includes(template)) {
        return new Response('Missing or invalid fields', { status: 400 });
    }

    if (callerUserId !== null) {
        if (callerUserId !== userId) return new Response('Forbidden', { status: 403 });
        if (!SELF_SERVE.includes(template)) return new Response('Forbidden', { status: 403 });
    }

    const { data: userRes, error: userErr } = await supabase.auth.admin.getUserById(userId);
    if (userErr || !userRes?.user) {
        console.error('[send-account-email] user lookup failed:', userErr?.message);
        return new Response('User not found', { status: 404 });
    }

    const { data: profile } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', userId)
        .maybeSingle();

    const result = await sendProductEmail({
        supabase,
        userId,
        email: userRes.user.email,
        template,
        vars: {
            name: profile?.full_name ?? null,
            // Must track PROMO_ALL_PRO_END (lib/promo.ts) — promo extended to 1 Oct.
            accessEndsOn: template === 'promo_ending' ? '1 October 2026' : null,
        },
        // Welcome must never send twice, and neither must the one-off promo
        // campaign — it is fired from a hand-run script against 218 addresses,
        // and a second run of that script against a project already under a
        // deliverability warning is the expensive mistake. `once` keys off
        // lifecycle_messages, which is only written on a SUCCESSFUL send, so a
        // partial run can still be safely re-run to pick up the failures.
        // A password-change notice always sends.
        once: template !== 'password_changed',
    });

    console.log(`[send-account-email] ${template} for ${userId}: ${result}`);
    return new Response(JSON.stringify({ result }), {
        headers: { 'Content-Type': 'application/json' },
    });
});
