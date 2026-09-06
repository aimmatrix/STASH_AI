// supabase/functions/lifecycle-push/index.ts
//
// Server-driven D0–D14 lifecycle + win-back drip (growth plan §6 — "where
// 3% → 20% is won"). Layered on the EXISTING Expo-Push + pg_cron stack — the
// same pipeline the notify-* functions use — so it needs NO native rebuild and
// NO new vendor for the push arm.
//
// What it does, once per cron run (designed for an HOURLY schedule):
//   1. Pulls the lifecycle cohort (users in their first ~15 days, onboarded,
//      not opted out) via the get_lifecycle_cohort() SQL function — which also
//      computes per-user facts (age, activation, locale, email, push presence).
//   2. For each user, picks the due PUSH touch (one per run, daytime-gated,
//      windowed by account age) and the due EMAIL touches.
//   3. Claims each (user, touch, channel) in lifecycle_messages BEFORE sending
//      (unique-constraint dedupe, identical to notify-card-payments) and rolls
//      the claim back if the send fails.
//   4. Sends push via the Expo Push API; sends email via Resend IFF a
//      RESEND_API_KEY is configured (otherwise the email arm is inert — safe by
//      default until the human provisions Resend + a verified domain).
//
// Public HTTP endpoint, protected by the cron secret:
//   Authorization: Bearer ${LIFECYCLE_CRON_SECRET}
// (Falls back to TRUELAYER_CRON_SECRET during migration — see docs/CRON_SECRETS.md.)

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import {
    type CohortUser,
    type LifecycleTouch,
    getEmailCopy,
    getPushCopy,
    selectDueTouches,
} from '../_shared/lifecycleTouches.ts';
import {
    type ExpoPushMessage,
    sendPushAndReconcile,
    sweepPushReceipts,
} from '../_shared/expoPush.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

const RESEND_API_URL = 'https://api.resend.com/emails';
// Sender + reply identity for the email arm. Overridable via env so the human
// can point it at whatever sending domain they verify in Resend.
const DEFAULT_EMAIL_FROM = 'Stash AI <hello@stashai.co.uk>';
const APP_OPEN_URL = 'https://stashai.co.uk';

function buildEmailCtaUrl(touchKey: string): string {
    const params = new URLSearchParams({
        utm_source: 'lifecycle',
        utm_medium: 'email',
        utm_campaign: touchKey,
    });
    return `${APP_OPEN_URL}?${params.toString()}`;
}

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

const json = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

function requireEnv(name: string): string {
    const value = Deno.env.get(name);
    if (!value) throw new Error(`${name} env var not set`);
    return value;
}

function optionalEnv(name: string): string | null {
    const value = Deno.env.get(name);
    return value && value.length > 0 ? value : null;
}

function createServiceClient(): SupabaseClient {
    return createClient(
        requireEnv('SUPABASE_URL'),
        requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
        { auth: { persistSession: false, autoRefreshToken: false } },
    );
}

function getErrorMessage(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

function isDuplicateError(error: { code?: string | null; message?: string | null }): boolean {
    return error.code === '23505' ||
        (error.message ?? '').toLowerCase().includes('duplicate key');
}

// ─── Cohort ──────────────────────────────────────────────────────────────────

async function fetchCohort(
    serviceClient: SupabaseClient,
    nowIso: string,
    includeDormant: boolean,
): Promise<CohortUser[]> {
    const { data, error } = await serviceClient.rpc('get_lifecycle_cohort', {
        p_now: nowIso,
        p_include_dormant: includeDormant,
    });
    if (error) {
        console.error('[lifecycle-push] cohort fetch failed:', error);
        throw new Error(`Failed to fetch lifecycle cohort: ${error.message}`);
    }
    return (data ?? []) as CohortUser[];
}

async function fetchPushTokens(serviceClient: SupabaseClient, userIds: string[]): Promise<Map<string, string[]>> {
    if (userIds.length === 0) return new Map();
    const { data, error } = await serviceClient
        .from('push_tokens')
        .select('user_id, token')
        .in('user_id', userIds);
    if (error) {
        console.error('[lifecycle-push] push token fetch failed:', error);
        throw new Error(`Failed to fetch push tokens: ${error.message}`);
    }
    const byUser = new Map<string, string[]>();
    for (const row of (data ?? []) as { user_id: string; token: string }[]) {
        const tokens = byUser.get(row.user_id) ?? [];
        tokens.push(row.token);
        byUser.set(row.user_id, tokens);
    }
    return byUser;
}

async function fetchSentKeys(serviceClient: SupabaseClient, userIds: string[]): Promise<Map<string, Set<string>>> {
    if (userIds.length === 0) return new Map();
    const { data, error } = await serviceClient
        .from('lifecycle_messages')
        .select('user_id, touch_key, channel')
        .in('user_id', userIds);
    if (error) {
        console.error('[lifecycle-push] sent-key fetch failed:', error);
        throw new Error(`Failed to fetch lifecycle history: ${error.message}`);
    }
    const byUser = new Map<string, Set<string>>();
    for (const row of (data ?? []) as { user_id: string; touch_key: string; channel: string }[]) {
        const set = byUser.get(row.user_id) ?? new Set<string>();
        // Namespace by channel so a 'push' send never suppresses an 'email' touch
        // that happens to share a key (keys are distinct today, but be safe).
        set.add(`${row.channel}:${row.touch_key}`);
        byUser.set(row.user_id, set);
    }
    return byUser;
}

/**
 * Atomically claim a (user, touch, channel) send. Returns true if WE claimed it
 * (caller must send), false if it was already claimed by a prior/concurrent run.
 */
async function claimTouch(
    serviceClient: SupabaseClient,
    userId: string,
    touchKey: string,
    channel: 'push' | 'email',
): Promise<{ claimed: boolean; claimId: string | null; error: string | null }> {
    const { data, error } = await serviceClient
        .from('lifecycle_messages')
        .insert({ user_id: userId, touch_key: touchKey, channel })
        .select('id')
        .maybeSingle();
    if (error) {
        if (isDuplicateError(error)) return { claimed: false, claimId: null, error: null };
        return { claimed: false, claimId: null, error: `claim ${channel}:${touchKey} for ${userId}: ${error.message}` };
    }
    return { claimed: true, claimId: (data?.id as string) ?? null, error: null };
}

async function releaseClaim(serviceClient: SupabaseClient, claimId: string): Promise<void> {
    const { error } = await serviceClient.from('lifecycle_messages').delete().eq('id', claimId);
    if (error) console.error('[lifecycle-push] claim rollback failed:', error);
}

// ─── Push ─────────────────────────────────────────────────────────────────────

// Sending goes through _shared/expoPush.ts (ticket parsing + dead-token
// pruning + receipt recording) — see that module for why res.ok alone lies.

// ─── Email (Resend) ────────────────────────────────────────────────────────────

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
    unsubscribeUrl: string;
}): string {
    const paras = args.paragraphs
        .map((p) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#374151">${escapeHtml(p)}</p>`)
        .join('');
    return `<!doctype html><html><body style="margin:0;background:#f3f4f6;padding:24px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:480px;background:#ffffff;border-radius:16px;padding:32px">
<tr><td>
<div style="font-size:20px;font-weight:700;color:#10B981;margin-bottom:20px">Stash AI</div>
<h1 style="margin:0 0 16px;font-size:22px;color:#111827">${escapeHtml(args.heading)}</h1>
${paras}
<a href="${args.ctaUrl}" style="display:inline-block;background:#10B981;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 24px;border-radius:12px;margin-top:8px">${escapeHtml(args.cta)}</a>
<p style="margin:28px 0 0;font-size:12px;line-height:1.5;color:#9ca3af">You're getting this because you signed up for Stash AI. <a href="${args.unsubscribeUrl}" style="color:#9ca3af">Unsubscribe from these emails</a>.</p>
</td></tr></table></td></tr></table></body></html>`;
}

async function sendResendEmail(args: {
    apiKey: string;
    from: string;
    to: string;
    subject: string;
    html: string;
    text: string;
    unsubscribeUrl: string;
}): Promise<void> {
    const res = await fetch(RESEND_API_URL, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${args.apiKey}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            from: args.from,
            to: [args.to],
            subject: args.subject,
            html: args.html,
            text: args.text,
            // One-click + list unsubscribe for deliverability + compliance.
            headers: {
                'List-Unsubscribe': `<${args.unsubscribeUrl}>`,
                'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
            },
        }),
    });
    if (!res.ok) {
        const errText = await res.text();
        console.error('[lifecycle-push] Resend send failed:', errText);
        throw new Error('Resend API error');
    }
}

/**
 * Build the HMAC-signed unsubscribe URL for a user. The signature prevents one
 * user from unsubscribing another. Verified by the lifecycle-unsubscribe fn.
 */
async function buildUnsubscribeUrl(baseUrl: string, userId: string, secret: string): Promise<string> {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
        'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
    );
    const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(userId));
    const sig = [...new Uint8Array(sigBuf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    return `${baseUrl}/lifecycle-unsubscribe?u=${encodeURIComponent(userId)}&sig=${sig}`;
}

// ─── Orchestration ─────────────────────────────────────────────────────────────

interface RunSummary {
    cohort: number;
    push_sent: number;
    email_sent: number;
    skipped: number;
    email_enabled: boolean;
    inactivity_enabled: boolean;
    receipts_checked: number;
    tokens_pruned: number;
    errors: string[];
}

// Inactivity win-back ladder kill-switch. OFF by default: with this unset the
// cohort is NOT widened to dormant users and the inactivity touches are never
// selected, so behaviour is identical to the onboarding-only drip. Flip to
// 'true' only after the touchLastActive() client writer has been live long
// enough for real last_active_at data to accumulate (backfilled sign-in dates
// overstate dormancy).
function isInactivityEnabled(): boolean {
    const v = (optionalEnv('INACTIVITY_PUSH_ENABLED') ?? '').toLowerCase();
    return v === 'true' || v === '1';
}

async function runLifecycleJob(serviceClient: SupabaseClient): Promise<RunSummary> {
    const now = new Date();
    const nowUtcHour = now.getUTCHours();
    const inactivityEnabled = isInactivityEnabled();
    const summary: RunSummary = {
        cohort: 0, push_sent: 0, email_sent: 0, skipped: 0,
        email_enabled: false, inactivity_enabled: inactivityEnabled,
        receipts_checked: 0, tokens_pruned: 0, errors: [],
    };

    // Reconcile earlier sends before this run: fetch Expo receipts for
    // tickets ≥15 min old (from ALL notify-* functions, which record into
    // push_tickets via the shared sender) and prune DeviceNotRegistered
    // tokens. Best-effort — a sweep failure never blocks the drip.
    try {
        const sweep = await sweepPushReceipts(serviceClient);
        summary.receipts_checked = sweep.checked;
        summary.tokens_pruned += sweep.pruned;
    } catch (err) {
        summary.errors.push(`receipt sweep: ${getErrorMessage(err)}`);
    }

    const cohort = await fetchCohort(serviceClient, now.toISOString(), inactivityEnabled);
    summary.cohort = cohort.length;
    if (cohort.length === 0) return summary;

    const userIds = cohort.map((u) => u.user_id);
    const [pushTokensByUser, sentByUser] = await Promise.all([
        fetchPushTokens(serviceClient, userIds),
        fetchSentKeys(serviceClient, userIds),
    ]);

    // Email is inert unless a Resend key is configured (safe by default).
    const resendKey = optionalEnv('RESEND_API_KEY');
    const emailFrom = optionalEnv('LIFECYCLE_EMAIL_FROM') ?? DEFAULT_EMAIL_FROM;
    const functionsBaseUrl = optionalEnv('SUPABASE_FUNCTIONS_BASE_URL')
        ?? `${requireEnv('SUPABASE_URL')}/functions/v1`;
    const unsubSecret = optionalEnv('LIFECYCLE_UNSUB_SECRET') ?? requireEnv('TRUELAYER_CRON_SECRET');
    summary.email_enabled = !!resendKey;

    for (const user of cohort) {
        const sent = sentByUser.get(user.user_id) ?? new Set<string>();
        const pushSentKeys = new Set([...sent].filter((k) => k.startsWith('push:')).map((k) => k.slice(5)));
        const emailSentKeys = new Set([...sent].filter((k) => k.startsWith('email:')).map((k) => k.slice(6)));

        // ── Push (one per run) ──────────────────────────────────────────────
        const tokens = pushTokensByUser.get(user.user_id) ?? [];
        if (user.has_push && tokens.length > 0) {
            const duePush = selectDueTouches(user, { channel: 'push', sentKeys: pushSentKeys, nowUtcHour, includeInactivity: inactivityEnabled });
            const touch = duePush[0];
            if (touch) {
                await trySendPush(serviceClient, user, touch, tokens, summary);
            }
        }

        // ── Email (may be more than one, but windows make that rare) ────────
        if (resendKey && user.email) {
            const dueEmail = selectDueTouches(user, { channel: 'email', sentKeys: emailSentKeys });
            for (const touch of dueEmail) {
                await trySendEmail(serviceClient, user, touch, {
                    resendKey, emailFrom, functionsBaseUrl, unsubSecret,
                }, summary);
            }
        }
    }

    return summary;
}

async function trySendPush(
    serviceClient: SupabaseClient,
    user: CohortUser,
    touch: LifecycleTouch,
    tokens: string[],
    summary: RunSummary,
): Promise<void> {
    const claim = await claimTouch(serviceClient, user.user_id, touch.key, 'push');
    if (!claim.claimed) {
        if (claim.error) summary.errors.push(claim.error);
        else summary.skipped += 1;
        return;
    }
    const copy = getPushCopy(touch.key, user.language, user);
    const messages: ExpoPushMessage[] = tokens.map((token) => ({
        to: token,
        sound: 'default',
        title: copy.title,
        body: copy.body,
        data: { type: 'lifecycle', touch: touch.key, target: touch.target ?? 'dashboard' },
    }));
    try {
        const result = await sendPushAndReconcile(serviceClient, messages, 'lifecycle-push');
        if (result.okCount > 0) {
            summary.push_sent += 1;
            summary.tokens_pruned += result.deadTokens.length;
        } else {
            // Nothing accepted (dead tokens / all tickets errored): release the
            // one-shot claim so the touch can fire once the user has a live
            // token again, instead of being consumed by an undelivered send.
            if (claim.claimId) await releaseClaim(serviceClient, claim.claimId);
            summary.tokens_pruned += result.deadTokens.length;
            summary.errors.push(`push ${touch.key} for ${user.user_id}: no ticket accepted (${result.deadTokens.length} dead token(s))`);
        }
    } catch (err) {
        if (claim.claimId) await releaseClaim(serviceClient, claim.claimId);
        summary.errors.push(`push ${touch.key} for ${user.user_id}: ${getErrorMessage(err)}`);
    }
}

async function trySendEmail(
    serviceClient: SupabaseClient,
    user: CohortUser,
    touch: LifecycleTouch,
    cfg: { resendKey: string; emailFrom: string; functionsBaseUrl: string; unsubSecret: string },
    summary: RunSummary,
): Promise<void> {
    if (!user.email) return;
    const claim = await claimTouch(serviceClient, user.user_id, touch.key, 'email');
    if (!claim.claimed) {
        if (claim.error) summary.errors.push(claim.error);
        else summary.skipped += 1;
        return;
    }
    try {
        const copy = getEmailCopy(touch.key, user.language, user);
        const unsubscribeUrl = await buildUnsubscribeUrl(cfg.functionsBaseUrl, user.user_id, cfg.unsubSecret);
        const ctaUrl = buildEmailCtaUrl(touch.key);
        const html = renderEmailHtml({
            heading: copy.heading,
            paragraphs: copy.body,
            cta: copy.cta,
            ctaUrl,
            unsubscribeUrl,
        });
        const text = `${copy.heading}\n\n${copy.body.join('\n\n')}\n\n${copy.cta}: ${ctaUrl}\n\nUnsubscribe: ${unsubscribeUrl}`;
        await sendResendEmail({
            apiKey: cfg.resendKey,
            from: cfg.emailFrom,
            to: user.email,
            subject: copy.subject,
            html,
            text,
            unsubscribeUrl,
        });
        summary.email_sent += 1;
    } catch (err) {
        if (claim.claimId) await releaseClaim(serviceClient, claim.claimId);
        summary.errors.push(`email ${touch.key} for ${user.user_id}: ${getErrorMessage(err)}`);
    }
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    try {
        const unauthorized = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', 'lifecycle-push');
        if (unauthorized) return unauthorized;

        const serviceClient = createServiceClient();
        const summary = await runLifecycleJob(serviceClient);
        return json(summary, 200, req);
    } catch (err) {
        const message = getErrorMessage(err);
        console.error('[lifecycle-push] run failed:', message);
        return json({ cohort: 0, push_sent: 0, email_sent: 0, skipped: 0, email_enabled: false, inactivity_enabled: false, receipts_checked: 0, tokens_pruned: 0, errors: [message] }, 500, req);
    }
});
