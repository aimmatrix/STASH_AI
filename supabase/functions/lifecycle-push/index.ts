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
//   4. Sends push via the Expo Push API. Sends email through the shared gate
//      (_shared/email.ts: suppression, consent, confirmed address, the 7-day
//      marketing cap, unsubscribe link) IFF RESEND_API_KEY is configured
//      (otherwise the email arm is inert). _shared/emailPolicy.ts decides
//      whether each gate result keeps or releases the claim.
//
// Public HTTP endpoint, protected by the per-function cron bearer:
//   Authorization: <public.cron_bearer('lifecycle-push')>
// (see _shared/cronAuth.ts and docs/CRON_SECRETS.md). Deployed verify_jwt = false.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import {
    type CohortUser,
    type LifecycleTouch,
    emailCtaPath,
    getEmailCopy,
    getPushCopy,
    selectDueTouches,
} from '../_shared/lifecycleTouches.ts';
import {
    type ExpoPushMessage,
    sendPushAndReconcile,
    sweepPushReceipts,
} from '../_shared/expoPush.ts';
import { sendRawProductEmail, type SendResult } from '../_shared/email.ts';
import { canonicalAttributionCampaign, lifecycleEmailClaimAction } from '../_shared/emailPolicy.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

const APP_OPEN_URL = 'https://stashai.co.uk';

// The CTA's page: _shared/lifecycleTouches.ts emailCtaPath (EMAIL_CTA_PATHS,
// and the sign-up date before which /log-today falls back to the site home).
function buildEmailCtaUrl(touchKey: string, accountAgeHours: number, now: Date): string {
    const params = new URLSearchParams({
        utm_source: 'lifecycle',
        utm_medium: 'email',
    });
    const campaign = canonicalAttributionCampaign(touchKey);
    if (campaign) params.set('utm_campaign', campaign);
    return `${APP_OPEN_URL}${emailCtaPath(touchKey, accountAgeHours, now)}?${params.toString()}`;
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

/**
 * The touch is spent but nothing went out (suppressed, opted out, unconfirmed,
 * unsendable). The insert trigger classified the claim 'marketing'; a NULL
 * class keeps it out of the 7-day cap and out of every send metric.
 */
async function markClaimUnsent(serviceClient: SupabaseClient, claimId: string): Promise<void> {
    const { error } = await serviceClient.from('lifecycle_messages').update({ email_class: null }).eq('id', claimId);
    if (error) console.error('[lifecycle-push] marking an unsent claim failed:', error);
}

// ─── Push ─────────────────────────────────────────────────────────────────────

// Sending goes through _shared/expoPush.ts (ticket parsing + dead-token
// pruning + receipt recording) — see that module for why res.ok alone lies.

// ─── Email ────────────────────────────────────────────────────────────────────

// Email goes through _shared/email.ts (sendRawProductEmail), the same gate as
// every other product email: suppression, consent, confirmed address, the
// marketing frequency cap, the signed unsubscribe link, Resend tags, and the
// provider message id resend-webhook matches opens and clicks against.

// ─── Orchestration ─────────────────────────────────────────────────────────────

interface RunSummary {
    cohort: number;
    push_sent: number;
    email_sent: number;
    /** Non-sent gate outcomes by result (capped, unconfirmed, opted_out, ...). */
    email_results: Partial<Record<SendResult, number>>;
    skipped: number;
    email_enabled: boolean;
    inactivity_enabled: boolean;
    receipts_checked: number;
    tokens_pruned: number;
    errors: string[];
    /**
     * Dry run only: every touch that is due, as ids and touch keys (never an
     * address). Nothing is claimed, sent or pruned. An email listed here still
     * goes through the send gate (cap, consent, suppression) on a real run.
     */
    dry_run?: boolean;
    due?: Array<{ user_id: string; channel: 'push' | 'email'; touch: string }>;
}

interface RunOptions {
    /** List what is due instead of sending it (runbook 3.3 preview). */
    dryRun?: boolean;
    /** Dry run only: the UTC hour to preview push slots for (default: now). */
    utcHour?: number;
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

async function runLifecycleJob(serviceClient: SupabaseClient, opts: RunOptions = {}): Promise<RunSummary> {
    const dryRun = opts.dryRun === true;
    const now = new Date();
    const nowUtcHour = dryRun && Number.isInteger(opts.utcHour) && opts.utcHour! >= 0 && opts.utcHour! <= 23
        ? opts.utcHour!
        : now.getUTCHours();
    const inactivityEnabled = isInactivityEnabled();
    const summary: RunSummary = {
        cohort: 0, push_sent: 0, email_sent: 0, email_results: {}, skipped: 0,
        email_enabled: false, inactivity_enabled: inactivityEnabled,
        receipts_checked: 0, tokens_pruned: 0, errors: [],
        ...(dryRun ? { dry_run: true, due: [] } : {}),
    };

    // Reconcile earlier sends before this run: fetch Expo receipts for
    // tickets ≥15 min old (from ALL notify-* functions, which record into
    // push_tickets via the shared sender) and prune DeviceNotRegistered
    // tokens. Best-effort — a sweep failure never blocks the drip. A dry run
    // changes nothing, so it skips this too.
    if (!dryRun) {
        try {
            const sweep = await sweepPushReceipts(serviceClient);
            summary.receipts_checked = sweep.checked;
            summary.tokens_pruned += sweep.pruned;
        } catch (err) {
            summary.errors.push(`receipt sweep: ${getErrorMessage(err)}`);
        }
    }

    const cohort = await fetchCohort(serviceClient, now.toISOString(), inactivityEnabled);
    summary.cohort = cohort.length;
    if (cohort.length === 0) return summary;

    const userIds = cohort.map((u) => u.user_id);
    const [pushTokensByUser, sentByUser] = await Promise.all([
        fetchPushTokens(serviceClient, userIds),
        fetchSentKeys(serviceClient, userIds),
    ]);

    // Email is inert unless a Resend key is configured (safe by default). The
    // gate re-checks the key per send; reading it here only avoids claiming
    // touches that cannot go out. A missing unsubscribe secret no longer fails
    // the whole run: the gate refuses marketing sends ('no_unsubscribe') and
    // the claim is released for a later run.
    const emailEnabled = optionalEnv('RESEND_API_KEY') !== null;
    summary.email_enabled = emailEnabled;

    for (const user of cohort) {
        const sent = sentByUser.get(user.user_id) ?? new Set<string>();
        const pushSentKeys = new Set([...sent].filter((k) => k.startsWith('push:')).map((k) => k.slice(5)));
        const emailSentKeys = new Set([...sent].filter((k) => k.startsWith('email:')).map((k) => k.slice(6)));

        // ── Push (one per run) ──────────────────────────────────────────────
        const tokens = pushTokensByUser.get(user.user_id) ?? [];
        if (user.has_push && tokens.length > 0) {
            const duePush = selectDueTouches(user, { channel: 'push', sentKeys: pushSentKeys, nowUtcHour, includeInactivity: inactivityEnabled });
            const touch = duePush[0];
            if (touch && dryRun) {
                summary.due!.push({ user_id: user.user_id, channel: 'push', touch: touch.key });
            } else if (touch) {
                await trySendPush(serviceClient, user, touch, tokens, summary);
            }
        }

        // ── Email (may be more than one, but windows make that rare) ────────
        if ((emailEnabled || dryRun) && user.email) {
            const dueEmail = selectDueTouches(user, { channel: 'email', sentKeys: emailSentKeys });
            for (const touch of dueEmail) {
                if (dryRun) summary.due!.push({ user_id: user.user_id, channel: 'email', touch: touch.key });
                else await trySendEmail(serviceClient, user, touch, summary, now);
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
        // touch_key is the lifecycle_messages key of this send, so a tap can be
        // tied to its row. `touch` stays: builds already in the field read it.
        data: { type: 'lifecycle', touch: touch.key, touch_key: touch.key, target: touch.target ?? 'dashboard' },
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
    summary: RunSummary,
    /** The run's clock: the cohort's account_age_hours is relative to it. */
    now: Date,
): Promise<void> {
    if (!user.email) return;
    const claim = await claimTouch(serviceClient, user.user_id, touch.key, 'email');
    if (!claim.claimed) {
        if (claim.error) summary.errors.push(claim.error);
        else summary.skipped += 1;
        return;
    }

    const copy = getEmailCopy(touch.key, user.language, user);
    if (!copy) {
        if (claim.claimId) await releaseClaim(serviceClient, claim.claimId);
        summary.errors.push(`email ${touch.key} for ${user.user_id}: no copy`);
        return;
    }

    let result: SendResult;
    try {
        result = await sendRawProductEmail({
            supabase: serviceClient,
            userId: user.user_id,
            email: user.email,
            subject: copy.subject,
            heading: copy.heading,
            paragraphs: copy.body,
            cta: copy.cta,
            ctaUrl: buildEmailCtaUrl(touch.key, user.account_age_hours, now),
            touchKey: touch.key,
            emailClass: 'marketing',
            // The claim row above is the dedupe; the gate refreshes it on send.
            claimed: true,
        });
    } catch (err) {
        // The gate documents that it returns rather than throws; guarded anyway
        // so one bad row cannot abort the rest of the cohort.
        result = 'send_failed';
        summary.errors.push(`email ${touch.key} for ${user.user_id}: ${getErrorMessage(err)}`);
    }

    // Keep the claim when the touch is spent (sent, or it can never go to this
    // address, marked unsent so it counts as neither a send nor toward the
    // cap); release it when a later run may succeed (transport failure,
    // missing configuration, or the frequency cap lifting).
    const claimAction = lifecycleEmailClaimAction(result);
    if (claimAction === 'release') {
        if (claim.claimId) await releaseClaim(serviceClient, claim.claimId);
    } else if (claimAction === 'keep_unsent') {
        if (claim.claimId) await markClaimUnsent(serviceClient, claim.claimId);
    }
    if (result === 'sent') {
        summary.email_sent += 1;
    } else {
        summary.email_results[result] = (summary.email_results[result] ?? 0) + 1;
        if (result === 'send_failed' || result === 'no_unsubscribe') {
            summary.errors.push(`email ${touch.key} for ${user.user_id}: ${result}`);
        }
    }
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    try {
        const unauthorized = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', 'lifecycle-push');
        if (unauthorized) return unauthorized;

        // The cron posts no options. `{"dry_run": true}` (optionally with
        // "utc_hour") lists what is due without claiming or sending anything.
        let options: RunOptions = {};
        try {
            const body = await req.json() as { dry_run?: unknown; utc_hour?: unknown } | null;
            if (body && body.dry_run === true) {
                options = { dryRun: true, utcHour: typeof body.utc_hour === 'number' ? body.utc_hour : undefined };
            }
        } catch {
            // No or non-JSON body: a normal run.
        }

        const serviceClient = createServiceClient();
        const summary = await runLifecycleJob(serviceClient, options);
        return json(summary, 200, req);
    } catch (err) {
        const message = getErrorMessage(err);
        console.error('[lifecycle-push] run failed:', message);
        return json({ cohort: 0, push_sent: 0, email_sent: 0, email_results: {}, skipped: 0, email_enabled: false, inactivity_enabled: false, receipts_checked: 0, tokens_pruned: 0, errors: [message] }, 500, req);
    }
});
