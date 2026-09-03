// The single gate every PRODUCT email passes through.
//
// Order is load-bearing: suppression first (never retry a dead address, this
// is what stops the Supabase bounce warning recurring), then consent, then
// send, then log. Auth emails (password reset, email change, confirmation)
// do NOT come through here — Supabase Auth sends those over SMTP directly.
//
// Mirrors the _shared/expoPush.ts pattern: one helper owns the transport so
// every caller inherits the same guarantees.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
    EMAIL_TEMPLATES, renderTemplate,
    type EmailClass, type EmailTemplateKey, type TemplateVars,
} from './emailTemplates.ts';
import { isSendableAddress } from './emailValidation.ts';

const RESEND_API_URL = 'https://api.resend.com/emails';
const DEFAULT_EMAIL_FROM = 'Stash AI <hello@stashai.co.uk>';
const APP_BASE_URL = 'https://stashai.co.uk';

// 'unsendable' means the ADDRESS is the problem and retrying it is pointless.
// 'send_failed' means the transport failed (HTTP error or network) and the
// address may well be fine — safe for a future retry to key off.
// 'no_unsubscribe' means a MARKETING send was REFUSED because no unsubscribe
// link could be built. Not a transport error and not a bad address: it is a
// configuration fault, and the mail is fine to retry once the secret is set.
export type SendResult =
    | 'sent'
    | 'suppressed'
    | 'opted_out'
    | 'unsendable'
    | 'send_failed'
    | 'no_unsubscribe'
    | 'disabled'
    | 'already_sent';

function optionalEnv(name: string): string | null {
    const v = Deno.env.get(name);
    return v && v.length > 0 ? v : null;
}

function requireEnv(name: string): string {
    const value = Deno.env.get(name);
    if (!value) throw new Error(`${name} env var not set`);
    return value;
}

function escapeHtml(s: string): string {
    return s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function renderEmailHtml(args: {
    heading: string;
    paragraphs: string[];
    cta: string;
    ctaUrl: string;
    unsubscribeUrl: string | null;
}): string {
    const paras = args.paragraphs
        .map((p) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#374151">${escapeHtml(p)}</p>`)
        .join('');
    // href values are escaped too: the unsubscribe URL carries `?u=…&sig=…`,
    // and a bare `&` in an attribute is an invalid character reference that
    // some mail clients mangle. `&amp;` is the correct encoding and every
    // parser decodes it back to `&` before the request is made. The plain-text
    // part and the List-Unsubscribe header keep the raw URL — neither is HTML.
    const footer = args.unsubscribeUrl
        ? `<p style="margin:28px 0 0;font-size:12px;line-height:1.5;color:#9ca3af">You're getting this because you signed up for Stash AI. <a href="${escapeHtml(args.unsubscribeUrl)}" style="color:#9ca3af">Unsubscribe from these emails</a>.</p>`
        : `<p style="margin:28px 0 0;font-size:12px;line-height:1.5;color:#9ca3af">This is an account notification about your Stash AI account.</p>`;
    return `<!doctype html><html><body style="margin:0;background:#f3f4f6;padding:24px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:480px;background:#ffffff;border-radius:16px;padding:32px">
<tr><td>
<div style="font-size:20px;font-weight:700;color:#10B981;margin-bottom:20px">Stash AI</div>
<h1 style="margin:0 0 16px;font-size:22px;color:#111827">${escapeHtml(args.heading)}</h1>
${paras}
<a href="${escapeHtml(args.ctaUrl)}" style="display:inline-block;background:#10B981;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 24px;border-radius:12px;margin-top:8px">${escapeHtml(args.cta)}</a>
${footer}
</td></tr></table></td></tr></table></body></html>`;
}

/** HMAC-signed unsubscribe URL. Identical scheme to lifecycle-unsubscribe's verifier. */
async function buildUnsubscribeUrl(baseUrl: string, userId: string, secret: string): Promise<string> {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
        'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
    );
    const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(userId));
    const sig = [...new Uint8Array(sigBuf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    return `${baseUrl}/lifecycle-unsubscribe?u=${encodeURIComponent(userId)}&sig=${sig}`;
}

export function createServiceClient(): SupabaseClient {
    return createClient(
        requireEnv('SUPABASE_URL'),
        requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
        { auth: { persistSession: false, autoRefreshToken: false } },
    );
}

async function isSuppressed(supabase: SupabaseClient, email: string): Promise<boolean> {
    const { data, error } = await supabase
        .from('email_suppressions')
        .select('email')
        .eq('email', email.toLowerCase())
        .maybeSingle();
    if (error) {
        // Fail CLOSED: if we cannot prove an address is safe, do not send.
        // A missed email is recoverable; a bounce against a warned project is not.
        console.error('[email] suppression check failed, refusing to send:', error.message);
        return true;
    }
    return data !== null;
}

async function hasMarketingConsent(supabase: SupabaseClient, userId: string): Promise<boolean> {
    const { data, error } = await supabase
        .from('user_notification_prefs')
        .select('notify_lifecycle_email')
        .eq('user_id', userId)
        .maybeSingle();
    if (error) {
        console.error('[email] consent check failed, refusing to send:', error.message);
        return false;
    }
    // No row means defaults apply, and the column default is true.
    return data === null ? true : data.notify_lifecycle_email === true;
}

/**
 * Transport-level send for callers that supply their own copy — the lifecycle
 * drip builds copy from EMAIL_COPY rather than emailTemplates.ts, so it enters
 * here. Everything else should go through sendProductEmail below.
 *
 * Returns why it did not send rather than throwing, so callers embedded in
 * webhooks never fail their main job over an email.
 */
export async function sendRawProductEmail(args: {
    supabase: SupabaseClient;
    userId: string;
    email: string | null | undefined;
    subject: string;
    heading: string;
    paragraphs: string[];
    cta: string;
    ctaUrl: string;
    /** Logged to lifecycle_messages.touch_key; also the dedupe key when once is set. */
    touchKey: string;
    emailClass: EmailClass;
    once?: boolean;
}): Promise<SendResult> {
    const apiKey = optionalEnv('RESEND_API_KEY');
    if (!apiKey) {
        console.warn(`[email] RESEND_API_KEY unset — skipping ${args.touchKey}`);
        return 'disabled';
    }

    if (!isSendableAddress(args.email)) {
        console.warn(`[email] unsendable address for ${args.touchKey}`);
        return 'unsendable';
    }
    const to = args.email!.trim().toLowerCase();

    if (await isSuppressed(args.supabase, to)) return 'suppressed';

    if (args.emailClass === 'marketing' && !(await hasMarketingConsent(args.supabase, args.userId))) {
        return 'opted_out';
    }

    if (args.once) {
        const { data: prior } = await args.supabase
            .from('lifecycle_messages')
            .select('id')
            .eq('user_id', args.userId)
            .eq('touch_key', args.touchKey)
            .eq('channel', 'email')
            .maybeSingle();
        if (prior) return 'already_sent';
    }

    const from = optionalEnv('LIFECYCLE_EMAIL_FROM') ?? DEFAULT_EMAIL_FROM;
    // Same precedence as lifecycle-push: when the drip is migrated onto this
    // gate, its unsubscribe links must not silently change host. Resolved via
    // optionalEnv, NOT requireEnv — a missing SUPABASE_URL must not throw out
    // of a function that documents that it never throws.
    const supabaseUrl = optionalEnv('SUPABASE_URL');
    const functionsBase = optionalEnv('SUPABASE_FUNCTIONS_BASE_URL')
        ?? (supabaseUrl !== null ? `${supabaseUrl}/functions/v1` : null);
    const unsubSecret = optionalEnv('LIFECYCLE_UNSUB_SECRET') ?? optionalEnv('TRUELAYER_CRON_SECRET');

    // Transactional mail carries no unsubscribe link — you cannot opt out of
    // being told your password changed or your account was deleted.
    let unsubscribeUrl: string | null = null;
    if (args.emailClass === 'marketing' && unsubSecret && functionsBase) {
        try {
            unsubscribeUrl = await buildUnsubscribeUrl(functionsBase, args.userId, unsubSecret);
        } catch (err) {
            // A signing failure must not throw out of the gate; it falls
            // through to the refusal below instead.
            console.error('[email] unsubscribe link build failed:', err instanceof Error ? err.message : String(err));
        }
    }

    // Marketing mail with no working unsubscribe link is not sendable. Dropping
    // List-Unsubscribe degrades bulk placement at exactly the providers this
    // project is rebuilding standing with, and UK PECR/GDPR require an opt-out
    // on marketing mail. Refusing is loud and diagnosable in logs; sending
    // non-compliant mail is neither. Transactional mail is unaffected.
    if (args.emailClass === 'marketing' && !unsubscribeUrl) {
        const missing = !unsubSecret
            ? 'LIFECYCLE_UNSUB_SECRET (or TRUELAYER_CRON_SECRET)'
            : !functionsBase
                ? 'SUPABASE_FUNCTIONS_BASE_URL (or SUPABASE_URL)'
                : 'a signable unsubscribe link (signing failed above)';
        console.error(
            `[email] refusing marketing send ${args.touchKey}: no unsubscribe link — missing ${missing}`,
        );
        return 'no_unsubscribe';
    }

    const html = renderEmailHtml({
        heading: args.heading,
        paragraphs: args.paragraphs,
        cta: args.cta,
        ctaUrl: args.ctaUrl,
        unsubscribeUrl,
    });
    const text = [args.heading, '', ...args.paragraphs, '', `${args.cta}: ${args.ctaUrl}`]
        .concat(unsubscribeUrl ? ['', `Unsubscribe: ${unsubscribeUrl}`] : [])
        .join('\n');

    const headers: Record<string, string> = {};
    if (unsubscribeUrl) {
        headers['List-Unsubscribe'] = `<${unsubscribeUrl}>`;
        headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
    }

    // Guarded like expoPush.ts's fetch. A throw here would surface as a 500 in
    // webhook callers (RevenueCat retries a 500, which would re-process the
    // entitlement write) so transport failure must come back as a value.
    let res: Response;
    try {
        res = await fetch(RESEND_API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                from,
                to: [to],
                subject: args.subject,
                html,
                text,
                ...(Object.keys(headers).length > 0 ? { headers } : {}),
            }),
        });
    } catch (err) {
        console.error(`[email] Resend network error for ${args.touchKey}:`, err instanceof Error ? err.message : String(err));
        return 'send_failed';
    }

    if (!res.ok) {
        const detail = await res.text().catch(() => '<body unreadable>');
        console.error(`[email] Resend send failed for ${args.touchKey}:`, res.status, detail);
        return 'send_failed';
    }

    const { error: logError } = await args.supabase.from('lifecycle_messages').insert({
        user_id: args.userId,
        touch_key: args.touchKey,
        channel: 'email',
    });
    if (logError) console.error('[email] send log failed (mail was sent):', logError.message);

    return 'sent';
}

/** Send one of the six named product emails. */
export async function sendProductEmail(args: {
    supabase: SupabaseClient;
    userId: string;
    email: string | null | undefined;
    template: EmailTemplateKey;
    vars: TemplateVars;
    /** When true, a second send of the same template to the same user is skipped. */
    once?: boolean;
}): Promise<SendResult> {
    const rendered = renderTemplate(args.template, args.vars);
    return await sendRawProductEmail({
        supabase: args.supabase,
        userId: args.userId,
        email: args.email,
        subject: rendered.subject,
        heading: rendered.heading,
        paragraphs: rendered.paragraphs,
        cta: rendered.cta,
        ctaUrl: `${APP_BASE_URL}${rendered.ctaPath}`,
        touchKey: `email:${args.template}`,
        emailClass: EMAIL_TEMPLATES[args.template].class,
        once: args.once,
    });
}
