// review-ask-email — one-shot broadcast asking recently-active users to rate
// Stash AI on the App Store. Sibling to promo-announce-email: same contract,
// same guard shape, different audience (get_review_ask_cohort instead of
// "everyone").
//
// Deliberately NOT a cron: fired once, by a human, with the cron secret.
//   Authorization: Bearer ${LIFECYCLE_CRON_SECRET}
//
// Body (all optional):
//   { "dry_run": true }            → report recipient count, send nothing
//   { "only_user_id": "<uuid>" }   → send ONLY to that user (preview to your
//                                    own inbox before the broadcast)
//   { "force": true }              → re-run a broadcast already marked sent
//                                    (per-user dedupe below still applies, so
//                                    this only reaches users who errored last time)
//   { "days": 30 }                 → override the "active in the last N days"
//                                    window (default 30)
//
// Compliance lives in _shared/email.ts, not here: suppression-list check,
// notify_lifecycle_email consent, and a signed unsubscribe link are all
// enforced inside sendRawProductEmail. This function only decides WHO to ask
// and WHAT to say. Per-user dedupe rides on the lifecycle_messages guard
// (touchKey below, channel 'email', once:true) — this is a one-time ask, so
// no one should ever get it twice even if the broadcast is re-run.

import { assertCronAuth } from '../_shared/cronAuth.ts';
import { createServiceClient, sendRawProductEmail, type SendResult } from '../_shared/email.ts';

const TOUCH_KEY = 'review_ask:app_store_v1';
const BROADCAST_LOG_ID = 'email_review_ask_app_store_v1';

// action=write-review drops straight into Apple's rating sheet instead of
// just the app page — the same URL lib/reviewPrompt.ts uses for its in-app
// fallback prompt. Keep the two in sync if the App Store ID ever changes.
const IOS_REVIEW_URL = 'https://apps.apple.com/app/id6760971684?action=write-review';

// Resend's hard cap is 10 requests/second. A Promise.all batch of 10 fires
// all 10 in the same instant — measured 2026-09-14: the first real broadcast
// (56 recipients) hit 25× 429 rate_limit_exceeded because a burst that size
// lands right on the boundary of the per-second window, with no margin for
// jitter or overlap with the tail of the previous batch. Sequential sends
// with a fixed delay make the request rate a hard ceiling by construction
// instead of a probabilistic one.
const SEND_DELAY_MS = 550; // ≈1.8 req/s, under Resend's live 2/s cap
// Well inside the 150s edge-function wall clock (free plan), with room for the log write.
const SEND_BUDGET_MS = 110_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function buildCopy(firstName: string | null) {
    const greeting = firstName ? `Hey ${firstName},` : 'Hey,';
    return {
        subject: 'Got 15 seconds? We could really use your help ⭐',
        heading: 'Quick favor?',
        paragraphs: [
            `${greeting} you've been using Stash a fair bit lately — thank you, genuinely. We're a tiny team building this, and it means a lot.`,
            "App Store ratings are one of the biggest things that decide whether new people ever find us. If Stash has been useful for you, would you leave us a quick rating? Takes about 15 seconds — tap below and your review screen opens right up.",
            "If something's been bugging you instead, just hit reply — we read every message and would much rather fix it than get a lower rating.",
        ],
        cta: '⭐ Rate Stash AI',
        ctaUrl: IOS_REVIEW_URL,
    };
}

type Body = { dry_run?: boolean; only_user_id?: string; force?: boolean; days?: number };
type CohortRow = {
    user_id: string;
    email: string | null;
    language: string | null;
    full_name: string | null;
    nickname: string | null;
};

Deno.serve(async (req) => {
    const authFail = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', 'review-ask-email');
    if (authFail) return authFail;

    let payload: Body = {};
    try {
        payload = await req.json();
    } catch {
        // empty body = full broadcast, default 30-day window
    }
    const days = payload.days ?? 30;

    const serviceClient = createServiceClient();

    // ── Recipients ──────────────────────────────────────────────────────────
    const { data: cohort, error: cohortError } = await serviceClient.rpc('get_review_ask_cohort', {
        p_now: new Date().toISOString(),
        p_days: days,
    });
    if (cohortError) {
        console.error('[review-ask-email] cohort RPC failed:', cohortError);
        return new Response(JSON.stringify({ error: 'cohort RPC failed', detail: cohortError.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }
    let recipients = (cohort ?? []) as CohortRow[];
    if (payload.only_user_id) recipients = recipients.filter((r) => r.user_id === payload.only_user_id);

    // ── Dry run: report shape, send nothing ──────────────────────────────────
    // Suppression / consent / dedupe are re-checked LIVE inside
    // sendRawProductEmail for the real run — duplicating that filter logic
    // here would just give the dry-run count a chance to drift from reality.
    if (payload.dry_run) {
        return new Response(
            JSON.stringify({
                dry_run: true,
                days,
                total_recipients: recipients.length,
                sample_copy: buildCopy(null),
            }),
            { headers: { 'Content-Type': 'application/json' } },
        );
    }

    // ── Broadcast-level double-send guard (previews are repeatable) ─────────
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
    // on. Without this, sendRawProductEmail's per-user dedupe would see the
    // row from the LAST preview and silently return 'already_sent' for a
    // second one. Only ever clears the one account passed in only_user_id;
    // the real broadcast's per-recipient dedupe is untouched.
    if (payload.only_user_id) {
        await serviceClient
            .from('lifecycle_messages')
            .delete()
            .eq('user_id', payload.only_user_id)
            .eq('touch_key', TOUCH_KEY)
            .eq('channel', 'email');
    }

    // ── Send, sequentially, paced under Resend's rate limit ─────────────────
    const results: Partial<Record<SendResult, number>> = {};
    const tally = (r: SendResult) => { results[r] = (results[r] ?? 0) + 1; };
    // Paced at ~0.55s each, a few hundred recipients would outrun the edge
    // function's wall clock and be cut off mid-list with no log. Stop inside a
    // budget instead and report what is left: re-invoking resumes, because
    // `once` dedupe answers 'already_sent' for everyone already reached.
    const startedAt = Date.now();
    let remaining = 0;

    for (let i = 0; i < recipients.length; i++) {
        if (Date.now() - startedAt > SEND_BUDGET_MS) {
            remaining = recipients.length - i;
            break;
        }
        const r = recipients[i];
        let reachedResend = false;
        if (!r.email) {
            tally('unsendable');
        } else {
            const firstName = (r.nickname || r.full_name || '').trim().split(/\s+/)[0] || null;
            const copy = buildCopy(firstName);
            const outcome = await sendRawProductEmail({
                supabase: serviceClient,
                userId: r.user_id,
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
            tally(outcome);
            reachedResend = outcome === 'sent' || outcome === 'send_failed';
        }
        // Only a real Resend call needs pacing, so a resumed run skips past the
        // already-sent prefix instead of sleeping through it again.
        if (reachedResend && i < recipients.length - 1) await sleep(SEND_DELAY_MS);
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
