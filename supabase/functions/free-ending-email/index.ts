// free-ending-email — one-shot EMAIL telling existing free accounts that Stash
// Free is ending and that they get 14 days of Stash Pro first (DECISIONS D27,
// docs/implementation/stash-experience/EXISTING-ACCOUNTS.md). Sibling of
// promo-announce-email: same contract, same guards, different audience.
//
// Deliberately NOT a cron: fired once, by a human, with the cron bearer.
//   Authorization: Bearer <public.cron_bearer('free-ending-email')>
//
// Body (all optional):
//   { "dry_run": true }            → report the audience, send nothing
//   { "only_user_id": "<uuid>" }   → send ONLY to that user (preview), skipping
//                                    the audience filter
//   { "force": true }              → re-run a broadcast already marked sent
//                                    (per-user dedupe still applies)
//
// Audience = accounts the 14-day clock can actually start for, so nobody is
// told about free days the app will not give them:
//   - real (non-anonymous) accounts with an email, created before the pilot's
//     eligible_after (the existing / new boundary);
//   - not internal, not Pro, not on Android (the Android build has the pilot
//     off; those few get their own note with the next Android build);
//   - access_state_for(...).eligibility = 'eligible' (verified email, no paid /
//     promo / referral access, no earlier subscription or grant).
// Suppression, consent, the unsubscribe link and per-user dedupe are enforced
// inside sendRawProductEmail, as for every product email.
//
// English-only, like the other product emails.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { createServiceClient, sendRawProductEmail, type SendResult } from '../_shared/email.ts';
import { FOUNDER_SIGNATURE } from '../_shared/emailLayout.ts';

// Bump if the copy changes materially after some sends have gone out.
const TOUCH_KEY = 'promo:oct2026_free_ending';
const BROADCAST_LOG_ID = 'email_oct2026_free_ending';

const APP_STORE_URL = 'https://apps.apple.com/gb/app/id6760971684';

const BATCH_SIZE = 2; // Resend's live cap is 2 req/s, account-wide
const BATCH_PAUSE_MS = 1100;
const SEND_BUDGET_MS = 110_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function firstNameFrom(fullName: string | null | undefined): string | null {
    const first = (fullName ?? '').trim().split(/\s+/)[0] ?? '';
    // Only a plausible given name: letters (any script), apostrophes, hyphens.
    if (!/^[\p{L}][\p{L}'’-]{0,29}$/u.test(first)) return null;
    return first.charAt(0).toUpperCase() + first.slice(1);
}

export function buildCopy(firstName: string | null) {
    return {
        subject: "Stash Free is ending, so here's 14 days of Pro on us",
        heading: "Stash Free is ending. Here's 14 days of Pro on us.",
        paragraphs: [
            `Hi ${firstName ?? 'there'},`,
            "Stash Free is ending. Before it does, we're giving you every Stash Pro feature for 14 days, completely free. No card, nothing to pay.",
            // Corrected 2 Nov 2026 (stream I) for future sends only; the 28 Oct
            // send promised the days start "right away", which is not true on the
            // first open after an update (the 2.3.5 store build carries the pilot
            // only in the OTA, which applies on the NEXT launch). TOUCH_KEY is kept
            // on purpose: nobody who already had the email gets it again.
            "To get it, update Stash from the App Store and open it. Your 14 days start when Stash shows you the screen that says so, with the exact day they end. If you don't see it, close Stash and open it again.",
            '1. Ask Stash AI about your money. By chat or by call, any time.',
            '2. Screenshot your bank app. Your spending is logged in seconds.',
            '3. Plans, bills and goals. Plus a weekly recap of how you did.',
            "After day 14, nothing is charged. Everything you've logged stays yours: you can still see it, edit it, delete it and export it. Adding anything new (expenses, scans, plans, bills and goals) will need Stash Pro. We'll remind you 3 days before the end and show you the price. You only pay if you choose to.",
            "Why we're doing this: Stash costs real money to run, and Pro is how we keep it going and keep making it better. We'd rather tell you straight than surprise you later.",
            'If you have questions, just reply to this email. It comes straight to me.',
            FOUNDER_SIGNATURE,
        ],
        cta: 'Update Stash',
        ctaUrl: APP_STORE_URL,
    };
}

type Body = { dry_run?: boolean; only_user_id?: string; force?: boolean };
type Recipient = { id: string; email: string | null; firstName: string | null };

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
    const authFail = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', 'free-ending-email');
    if (authFail) return authFail;

    let payload: Body = {};
    try {
        payload = await req.json();
    } catch {
        // empty body = full broadcast
    }

    const serviceClient = createServiceClient();
    const admin = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    ).auth.admin;

    const { data: userPage, error: usersError } = await admin.listUsers({ page: 1, perPage: 1000 });
    if (usersError) {
        console.error('[free-ending-email] listUsers failed:', usersError);
        return json({ error: 'listUsers failed' }, 500);
    }

    const { data: profiles, error: profilesError } = await serviceClient
        .from('profiles')
        .select('id, full_name, is_internal, is_pro, platform, currency_code');
    if (profilesError) {
        console.error('[free-ending-email] profiles read failed:', profilesError);
        return json({ error: 'profiles read failed' }, 500);
    }
    const profileById = new Map((profiles ?? []).map((p) => [p.id as string, p]));

    let recipients: Recipient[] = [];
    const skipped: Record<string, number> = {};
    const skip = (why: string) => { skipped[why] = (skipped[why] ?? 0) + 1; };

    if (payload.only_user_id) {
        const u = userPage.users.find((x) => x.id === payload.only_user_id);
        if (!u) return json({ error: 'user not found' }, 404);
        recipients = [{ id: u.id, email: u.email ?? null, firstName: firstNameFrom(profileById.get(u.id)?.full_name) }];
    } else {
        const { data: cfg, error: cfgError } = await serviceClient
            .from('access_pilot_config')
            .select('eligible_after, include_existing_accounts')
            .eq('id', 1)
            .maybeSingle();
        if (cfgError || !cfg?.eligible_after) return json({ error: 'pilot config unreadable' }, 500);
        // Telling people about free days the server will not give them is worse than not sending.
        if (!cfg.include_existing_accounts) return json({ error: 'include_existing_accounts is off' }, 409);
        const boundary = Date.parse(cfg.eligible_after as string);

        for (const u of userPage.users) {
            const p = profileById.get(u.id);
            if (u.is_anonymous) { skip('anonymous'); continue; }
            if (!u.email) { skip('no_email'); continue; }
            if (!(Date.parse(u.created_at) < boundary)) { skip('new_account'); continue; }
            if (!p) { skip('no_profile'); continue; }
            if (p.is_internal) { skip('internal'); continue; }
            if (p.is_pro) { skip('pro'); continue; }
            if (p.platform === 'android') { skip('android'); continue; }
            // The pilot only admits GBP App Store storefronts, and the server has no
            // store country for an account that has not opened a pilot build. The
            // profile currency is the best signal it has: checking everyone as
            // GBR/GBP promised free Pro to NGN/USD/EUR accounts the app then refuses.
            const currency = String(p.currency_code ?? '').trim().toUpperCase();
            if (currency !== 'GBP') { skip(`non_gbp_currency:${currency || 'none'}`); continue; }
            const { data: state, error: stateError } = await serviceClient.rpc('access_state_for', {
                p_user: u.id, p_storefront: 'GBR', p_currency: currency,
            });
            if (stateError) { skip('state_error'); continue; }
            const eligibility = (state as { eligibility?: string } | null)?.eligibility ?? 'unknown';
            if (eligibility !== 'eligible') { skip(`not_eligible:${eligibility}`); continue; }
            recipients.push({ id: u.id, email: u.email, firstName: firstNameFrom(p.full_name as string | null) });
        }
    }

    if (payload.dry_run) {
        return json({
            dry_run: true,
            recipients: recipients.length,
            with_first_name: recipients.filter((r) => !!r.firstName).length,
            skipped,
            sample_copy: buildCopy('Alex'),
        });
    }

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

    // Previews stay repeatable: clear only that one account's dedupe row.
    if (payload.only_user_id) {
        await serviceClient
            .from('lifecycle_messages')
            .delete()
            .eq('user_id', payload.only_user_id)
            .eq('touch_key', TOUCH_KEY)
            .eq('channel', 'email');
    }

    const results: Partial<Record<SendResult, number>> = {};
    const tally = (r: SendResult) => { results[r] = (results[r] ?? 0) + 1; };
    const startedAt = Date.now();
    let remaining = 0;
    let lastBatchReachedResend = false;

    for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
        if (Date.now() - startedAt > SEND_BUDGET_MS) {
            remaining = recipients.length - i;
            break;
        }
        if (lastBatchReachedResend) await sleep(BATCH_PAUSE_MS);
        const batch = recipients.slice(i, i + BATCH_SIZE);
        const outcomes = await Promise.all(batch.map((r): Promise<SendResult> => {
            if (!r.email) return Promise.resolve('unsendable');
            const copy = buildCopy(r.firstName);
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
                replyTo: 'Stash AI <support@stashai.co.uk>',
            });
        }));
        for (const outcome of outcomes) tally(outcome);
        lastBatchReachedResend = outcomes.some((o) => o === 'sent' || o === 'send_failed');
    }

    if (remaining > 0) {
        return json({ results, total: recipients.length, partial: true, remaining, skipped, preview: !!payload.only_user_id });
    }

    if (!payload.only_user_id) {
        await serviceClient.from('promo_announce_log').upsert({
            id: BROADCAST_LOG_ID,
            sent_at: new Date().toISOString(),
            recipients: results.sent ?? 0,
        });
    }

    return json({ results, total: recipients.length, skipped, preview: !!payload.only_user_id });
});
