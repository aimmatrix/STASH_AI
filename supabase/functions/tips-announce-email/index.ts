// tips-announce-email — one-shot broadcast EMAIL: three features people miss,
// sent while the Sept 2026 all-Pro promo still makes all three free.
//
// Structural copy of promo-announce-email (same auth, same recipient source,
// same guards, same batch size); only the copy and the two keys differ. That
// sameness is the point — a broadcast is the one place where inventing a new
// shape costs more than it saves.
//
// Fired by pg_cron ONCE, 2026-09-10 12:00Z / 13:00 BST (migration
// 20260909180000_tips_email_oneshot.sql), or by hand with the derived bearer:
//   Authorization: Bearer <public.cron_bearer('tips-announce-email')>
//
// Body (all optional):
//   { "dry_run": true }            → report recipient count, send nothing
//   { "only_user_id": "<uuid>" }   → send ONLY to that user (inbox preview)
//   { "force": true }              → re-run a broadcast already marked sent
//
// Compliance is NOT re-implemented here: suppression list, marketing consent
// (notify_lifecycle_email) and the signed one-click unsubscribe are all
// enforced inside sendRawProductEmail. This function decides WHO and WHAT.
//
// English-only, like every other product email in emailTemplates.ts.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { createServiceClient, sendRawProductEmail, type SendResult } from '../_shared/email.ts';

// Bump if the copy changes materially after some sends have gone out — a new
// key starts per-user dedupe fresh instead of silently skipping everyone.
const TOUCH_KEY = 'tips:sep2026_three_things';
const BROADCAST_LOG_ID = 'email_tips_sep2026_three_things';

const APP_URL = 'https://stashai.co.uk';

const BATCH_SIZE = 2; // Resend's live cap is 2 req/s, account-wide

function buildCopy() {
    return {
        subject: 'Three things in Stash you might have missed',
        heading: 'Hope Stash is earning its place on your phone.',
        paragraphs: [
            "Quick one from us. A few things in Stash get missed, and they're the ones people tell us they actually use — so here they are.",
            '1. Ask Atlas where to eat. Open a chat with Atlas, tap the location pin, then just ask — "cheap lunch near me", or "somewhere nice for dinner". Say you\'re skint and it puts the cheap places first; say it\'s a special occasion and it won\'t. You can set it to halal-only too.',
            '2. Let Stash do the remembering. In Profile → Notifications you can set a daily check-in at a time that suits you, get a nudge a few days before a card payment is due, and be told when a subscription quietly puts its price up.',
            '3. Talk your goal through with Atlas. Atlas can see your goals — what you\'re saving for, how much is in, when you want it by. Ask "am I on track for Japan by June?" or "how much a week do I need?" and you\'ll get a straight answer instead of a spreadsheet. In a shared goal, type @atlas in the chat and it\'ll answer everyone.',
            "That's it. If something's not clicking, hit reply — it comes to a real person.",
        ],
        cta: 'Open Stash',
        ctaUrl: APP_URL,
    };
}

type Body = { dry_run?: boolean; only_user_id?: string; force?: boolean };

Deno.serve(async (req) => {
    const authFail = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', 'tips-announce-email');
    if (authFail) return authFail;

    let payload: Body = {};
    try {
        payload = await req.json();
    } catch {
        // empty body = full broadcast
    }

    const serviceClient = createServiceClient();

    // ── Recipients ──────────────────────────────────────────────────────────
    // Email lives only on auth.users (profiles has no email column), so this
    // goes through the Admin Auth API rather than a table select. ~245 users
    // today — one page covers it; bump perPage if that gets close to 1000.
    const admin = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    ).auth.admin;
    const { data: userPage, error: usersError } = await admin.listUsers({ page: 1, perPage: 1000 });
    if (usersError) {
        console.error('[tips-announce-email] listUsers failed:', usersError);
        return new Response(JSON.stringify({ error: 'listUsers failed' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }
    let recipients = userPage.users.map((u) => ({ id: u.id, email: u.email ?? null }));
    if (payload.only_user_id) recipients = recipients.filter((r) => r.id === payload.only_user_id);

    // ── Dry run: report shape, send nothing ─────────────────────────────────
    // Suppression / consent / unsubscribe are re-checked LIVE inside
    // sendRawProductEmail for the real run; duplicating that filter here would
    // only let the dry-run count drift from reality. This reports the input
    // side: how many users exist and how many have an email at all.
    if (payload.dry_run) {
        return new Response(
            JSON.stringify({
                dry_run: true,
                total_users: recipients.length,
                with_email: recipients.filter((r) => !!r.email).length,
                sample_copy: buildCopy(),
            }),
            { headers: { 'Content-Type': 'application/json' } },
        );
    }

    // ── Broadcast-level double-send guard (previews stay repeatable) ────────
    // Also what makes the yearly re-fire of the one-shot cron job harmless:
    // '0 12 10 9 *' comes round again in 2027 and gets a 409, not a resend.
    if (!payload.only_user_id) {
        const { data: existing } = await serviceClient
            .from('promo_announce_log')
            .select('id, sent_at, recipients')
            .eq('id', BROADCAST_LOG_ID)
            .maybeSingle();
        if (existing && !payload.force) {
            return new Response(
                JSON.stringify({ error: 'already_sent', sent_at: existing.sent_at, recipients: existing.recipients }),
                { status: 409, headers: { 'Content-Type': 'application/json' } },
            );
        }
    }

    // Previews are meant to be repeatable while copy is still being iterated
    // on. Without this, sendRawProductEmail's per-user dedupe would see the row
    // from the LAST preview and silently return 'already_sent' — which looks
    // exactly like the email vanished rather than like a guard doing its job.
    // Only ever clears the one account passed in only_user_id.
    if (payload.only_user_id) {
        await serviceClient
            .from('lifecycle_messages')
            .delete()
            .eq('user_id', payload.only_user_id)
            .eq('touch_key', TOUCH_KEY)
            .eq('channel', 'email');
    }

    // ── Send, in small concurrent batches ───────────────────────────────────
    // Resend's 2 req/s cap is ACCOUNT-wide, not per-function — lifecycle-push
    // is cron'd '0 * * * *' and this one-shot lands on the same top-of-hour
    // tick, so back-to-back batches with no gap can stack with that job's own
    // traffic and clear 2/s even though each batch alone is sized to BATCH_SIZE.
    // 2026-09-09's real run took 9 of 256 sends down this way. A ~1.1s pause
    // between batches (never after the last) keeps this job's own ceiling at
    // 2 per 1.1s (under 2/s) with headroom for jitter from whatever else is running.
    const BATCH_GAP_MS = 1100;
    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    // Well inside the 150s edge-function wall clock (free plan), with room for
    // the log write. Stop there rather than be cut off mid-list; re-invoking
    // resumes because `once` dedupe answers 'already_sent' for those reached.
    const SEND_BUDGET_MS = 110_000;
    const startedAt = Date.now();
    let remaining = 0;
    let lastBatchReachedResend = false;

    const results: Partial<Record<SendResult, number>> = {};
    const tally = (r: SendResult) => { results[r] = (results[r] ?? 0) + 1; };

    for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
        if (Date.now() - startedAt > SEND_BUDGET_MS) {
            remaining = recipients.length - i;
            break;
        }
        // Only real Resend calls need pacing, so a resume skips the sent prefix fast.
        if (lastBatchReachedResend) await sleep(BATCH_GAP_MS);
        const batch = recipients.slice(i, i + BATCH_SIZE);
        const outcomes = await Promise.all(batch.map((r): Promise<SendResult> => {
            if (!r.email) return Promise.resolve('unsendable');
            const copy = buildCopy();
            return sendRawProductEmail({
                supabase: serviceClient,
                userId: r.id,
                email: r.email,
                subject: copy.subject,
                heading: copy.heading,
                paragraphs: copy.paragraphs,
                cta: copy.cta,
                ctaUrl: copy.ctaUrl,
                touchKey: TOUCH_KEY,
                emailClass: 'marketing',
                once: true,
            });
        }));
        for (const outcome of outcomes) tally(outcome);
        lastBatchReachedResend = outcomes.some((o) => o === 'sent' || o === 'send_failed');
    }

    if (remaining > 0) {
        // Not logged as sent, so the already_sent guard does not block the resume.
        return new Response(
            JSON.stringify({ results, total: recipients.length, partial: true, remaining, preview: !!payload.only_user_id }),
            { headers: { 'Content-Type': 'application/json' } },
        );
    }

    if (!payload.only_user_id) {
        await serviceClient.from('promo_announce_log').upsert({
            id: BROADCAST_LOG_ID,
            sent_at: new Date().toISOString(),
            recipients: results.sent ?? 0,
        });
    }

    return new Response(
        JSON.stringify({ results, total: recipients.length, preview: !!payload.only_user_id }),
        { headers: { 'Content-Type': 'application/json' } },
    );
});
