// promo-announce-email — one-shot broadcast EMAIL for the Sept 2026 "all Pro,
// free" promo + giveaway teaser. Sibling to promo-announce (same thing over
// push): same contract, same guard shape, different channel.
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
//
// Compliance lives in _shared/email.ts, not here: suppression-list check,
// notify_lifecycle_email consent, and a signed unsubscribe link are all
// enforced inside sendRawProductEmail. This function only decides WHO to
// call it for and WHAT to say.
//
// Per-user dedupe rides on the existing lifecycle_messages guard inside
// sendRawProductEmail (touchKey below, channel 'email', once:true) — no new
// table needed there. A second, broadcast-level guard reuses promo_announce_log
// (the same table promo-announce's push broadcast logs to, under a distinct
// id) so a repeat invocation of the whole run is refused up front, matching
// the push sibling's behaviour.
//
// English-only, deliberately: emailTemplates.ts's six existing product emails
// have no per-language copy either (only the push/UI strings are localised),
// so this one-off follows the same convention rather than inventing a new one.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { createServiceClient, sendRawProductEmail, type SendResult } from '../_shared/email.ts';

// Bump this if the copy changes materially after some sends have already gone
// out — a new key starts dedupe fresh instead of silently skipping everyone
// under the old key.
const TOUCH_KEY = 'promo:sep2026_giveaway_teaser';
const BROADCAST_LOG_ID = 'email_promo_sep2026_giveaway_teaser';

const STASH_INSTAGRAM_URL = 'https://www.instagram.com/stashai.app/';
const FOUNDER_INSTAGRAM_URL = 'https://www.instagram.com/ammad.mt/';

const BATCH_SIZE = 2; // Resend's live cap is 2 req/s, account-wide
const BATCH_PAUSE_MS = 1100; // gap between batches keeps us under 2/s
// Well inside the 150s edge-function wall clock (free plan), with room for the log write.
const SEND_BUDGET_MS = 110_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function buildCopy() {
    return {
        subject: "Everything's free till 30 September",
        heading: "Everything's free till 30 September.",
        paragraphs: [
            "Hi there, summer's winding down and term's about to start, so every Stash Pro feature is free for everyone through 30 September — unlimited Atlas chat, Solon voice, cashflow forecasting and net worth tracking, all of it.",
            'Get your budget sorted before the new term hits: scan a statement, set a goal, ask Atlas anything — no Pro wall in the way.',
            `One more thing: we're about to announce a giveaway. Follow along so you don't miss it — and if you want to see how Stash gets built, our founder posts behind the scenes at ${FOUNDER_INSTAGRAM_URL}`,
        ],
        cta: 'Follow @stashai.app',
        ctaUrl: STASH_INSTAGRAM_URL,
    };
}

type Body = { dry_run?: boolean; only_user_id?: string; force?: boolean };

Deno.serve(async (req) => {
    const authFail = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', 'promo-announce-email');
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
    // goes through the Admin Auth API rather than a table select. 245 users
    // total today — one page comfortably covers it; bump perPage if that
    // number ever gets close to 1000.
    const admin = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    ).auth.admin;
    const { data: userPage, error: usersError } = await admin.listUsers({ page: 1, perPage: 1000 });
    if (usersError) {
        console.error('[promo-announce-email] listUsers failed:', usersError);
        return new Response(JSON.stringify({ error: 'listUsers failed' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
        });
    }
    let recipients = userPage.users.map((u) => ({ id: u.id, email: u.email ?? null }));
    if (payload.only_user_id) recipients = recipients.filter((r) => r.id === payload.only_user_id);

    // ── Dry run: report shape, send nothing ──────────────────────────────────
    // Suppression / consent / unsubscribe are re-checked LIVE inside
    // sendRawProductEmail for the real run — duplicating that filter logic
    // here would just give the dry-run count a chance to drift from reality.
    // This reports the input side only: how many users exist and how many of
    // them have an email at all.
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
    // on. Without this, sendRawProductEmail's per-user dedupe (keyed on
    // user_id + touch_key + channel, unconditional on `once`) would see the
    // row from the LAST preview and silently return 'already_sent' for a
    // second one — which looks exactly like the email vanished, not like a
    // guard doing its job. Only ever clears the one account passed in
    // only_user_id; the real broadcast's per-recipient dedupe is untouched.
    if (payload.only_user_id) {
        await serviceClient
            .from('lifecycle_messages')
            .delete()
            .eq('user_id', payload.only_user_id)
            .eq('touch_key', TOUCH_KEY)
            .eq('channel', 'email');
    }

    // ── Send, in small concurrent batches ────────────────────────────────────
    const results: Partial<Record<SendResult, number>> = {};
    const tally = (r: SendResult) => { results[r] = (results[r] ?? 0) + 1; };
    // Stop inside the wall clock rather than be cut off mid-list; re-invoking
    // resumes because `once` dedupe answers 'already_sent' for those reached.
    const startedAt = Date.now();
    let remaining = 0;
    let lastBatchReachedResend = false;

    for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
        if (Date.now() - startedAt > SEND_BUDGET_MS) {
            remaining = recipients.length - i;
            break;
        }
        // Only real Resend calls need pacing, so a resume skips the sent prefix fast.
        if (lastBatchReachedResend) await sleep(BATCH_PAUSE_MS);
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
