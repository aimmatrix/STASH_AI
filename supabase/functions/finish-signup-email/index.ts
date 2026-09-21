// finish-signup-email — one-shot email to accounts that never got past the
// first onboarding screen.
//
// Deliberately NOT a cron: fired once, by a human, with the cron secret.
//   Authorization: Bearer ${LIFECYCLE_CRON_SECRET}
//
// Body (all optional):
//   { "dry_run": true }            → report the cohort, send nothing
//   { "only_user_id": "<uuid>" }   → send ONLY to that user (preview first)
//   { "force": true }              → re-run a broadcast already marked sent
//
// Why these users: 59 profiles carry has_completed_onboarding = false with
// NO real progress behind it (0 have income, age, living situation or a goal).
// They did not abandon a half-finished setup — a route guard bounced them off
// the first screen, fixed 2026-09-15 in 0ca91616. No account created after
// that date is stuck, which is why the copy below owns the fault rather than
// nudging them about something they "forgot".
//
// Compliance lives in _shared/email.ts, not here: suppression-list check,
// notify_lifecycle_email consent and a signed unsubscribe link are all
// enforced inside sendRawProductEmail. Class is 'marketing' deliberately —
// these addresses are months cold, so the unsubscribe link is mandatory even
// though the subject is the recipient's own account.
//
// Per-user dedupe rides the lifecycle_messages guard inside sendRawProductEmail
// (TOUCH_KEY, channel 'email', once:true). A broadcast-level guard reuses
// promo_announce_log under a distinct id, matching promo-announce-email.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { createServiceClient, sendRawProductEmail, type SendResult } from '../_shared/email.ts';

const TOUCH_KEY = 'finish_signup:2026-09';
const BROADCAST_LOG_ID = 'email_finish_signup_2026_09';
const APP_URL = 'https://stashai.co.uk';
// Resend's default limit is 2 requests/second. The first run of this send used
// 10 (copied from promo-announce-email, whose comment claims it is "well under"
// the limit — it is not) and 11 of 48 came back send_failed. Two per batch with
// a pause between them keeps the whole run inside the documented budget.
const BATCH_SIZE = 2;
const BATCH_PAUSE_MS = 1100;

// Seeded QA/internal accounts. They sit in the same stuck state as real users,
// so the cohort query cannot tell them apart — match them by address instead.
const INTERNAL_PATTERNS = [
    /@example\.com$/i,
    /@stashai-qa\.test$/i,
    /^simverify/i,
    /^aimmatrix/i,
];

const isInternal = (email: string) => INTERNAL_PATTERNS.some((re) => re.test(email));

function buildCopy() {
    return {
        subject: 'Your Stash AI setup got stuck',
        heading: 'That one was our fault.',
        paragraphs: [
            "You signed up for Stash AI but never got past the first screen. That wasn't you — a bug held some accounts there. It's fixed now.",
            'Your account is still here. Setup takes about a minute: tell Stash what you earn, and it works out what you can safely spend each day.',
        ],
        cta: 'Finish setting up',
        ctaUrl: APP_URL,
    };
}

type Body = { dry_run?: boolean; only_user_id?: string; force?: boolean };

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
    const authFail = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', 'finish-signup-email');
    if (authFail) return authFail;

    let payload: Body = {};
    try {
        payload = await req.json();
    } catch {
        // empty body = full broadcast
    }

    const serviceClient = createServiceClient();

    // ── Cohort: stuck profiles, then their addresses ────────────────────────
    // Email lives only on auth.users, so the id set comes from profiles and the
    // addresses come from the Admin Auth API, same as promo-announce-email.
    const { data: stuckRows, error: stuckError } = await serviceClient
        .from('profiles')
        .select('id')
        .not('has_completed_onboarding', 'is', true);
    if (stuckError) {
        console.error('[finish-signup-email] cohort query failed:', stuckError.message);
        return json({ error: 'cohort query failed' }, 500);
    }
    const stuckIds = new Set((stuckRows ?? []).map((r) => r.id as string));

    const admin = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    ).auth.admin;
    const { data: userPage, error: usersError } = await admin.listUsers({ page: 1, perPage: 1000 });
    if (usersError) {
        console.error('[finish-signup-email] listUsers failed:', usersError);
        return json({ error: 'listUsers failed' }, 500);
    }

    // A preview deliberately bypasses BOTH the cohort and the internal-address
    // filter: the point of only_user_id is to put the real email in a real
    // inbox before the broadcast, and the inbox you'd use for that is your own
    // seeded account — which the cohort filter would otherwise drop.
    let recipients = payload.only_user_id
        ? userPage.users
            .filter((u) => u.id === payload.only_user_id)
            .map((u) => ({ id: u.id, email: u.email ?? null }))
            .filter((r) => !!r.email)
        : userPage.users
            .filter((u) => stuckIds.has(u.id))
            .map((u) => ({ id: u.id, email: u.email ?? null }))
            .filter((r) => !!r.email && !isInternal(r.email!));

    // ── Dry run: report shape, send nothing ─────────────────────────────────
    // Suppression / consent are re-checked LIVE inside sendRawProductEmail, so
    // this reports the input side only rather than duplicating that logic.
    if (payload.dry_run) {
        return json({
            dry_run: true,
            stuck_profiles: stuckIds.size,
            recipients: recipients.length,
            apple_relay: recipients.filter((r) => r.email!.endsWith('privaterelay.appleid.com')).length,
            sample_copy: buildCopy(),
        });
    }

    // ── Broadcast-level double-send guard (previews are repeatable) ─────────
    if (!payload.only_user_id) {
        const { data: existing } = await serviceClient
            .from('promo_announce_log')
            .select('id, sent_at, recipients')
            .eq('id', BROADCAST_LOG_ID)
            .maybeSingle();
        if (existing && !payload.force) {
            return json({ error: 'already_sent', sent_at: existing.sent_at, recipients: existing.recipients }, 409);
        }
    }

    // Previews must stay repeatable while copy is being iterated on — without
    // this, the per-user dedupe would see the last preview's row and return
    // 'already_sent', which looks exactly like the mail vanishing.
    if (payload.only_user_id) {
        await serviceClient
            .from('lifecycle_messages')
            .delete()
            .eq('user_id', payload.only_user_id)
            .eq('touch_key', TOUCH_KEY)
            .eq('channel', 'email');
    }

    // ── Send, in small concurrent batches ───────────────────────────────────
    const results: Partial<Record<SendResult, number>> = {};
    const tally = (r: SendResult) => { results[r] = (results[r] ?? 0) + 1; };

    for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
        const batch = recipients.slice(i, i + BATCH_SIZE);
        const outcomes = await Promise.all(batch.map((r): Promise<SendResult> => {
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
        // Pace the next batch. Skipped after the final one so a run does not
        // idle for a second before returning.
        if (i + BATCH_SIZE < recipients.length) {
            await new Promise((resolve) => setTimeout(resolve, BATCH_PAUSE_MS));
        }
    }

    if (!payload.only_user_id) {
        await serviceClient.from('promo_announce_log').upsert({
            id: BROADCAST_LOG_ID,
            sent_at: new Date().toISOString(),
            recipients: results.sent ?? 0,
        });
    }

    return json({ results, total: recipients.length, preview: !!payload.only_user_id });
});
