// supabase/functions/winback-adhoc-7d/index.ts
//
// One-time "we miss you" email to users inactive 7+ days. Not cron'd — invoked
// manually once. No Pro incentive: every profile is comped Pro until the
// 2026-10-01 all-pro promo ends, so that offer would be worthless right now.
// winback-monthly (30-day dormancy, feedback-for-a-month-of-Pro) is the
// recurring version and fires after the promo ends.
//
// Shape of the run:
//   1. get_adhoc_winback_7d_cohort() returns users dormant 7+ days who still
//      consent to lifecycle email, are not payers, are not suppressed, and
//      have not already gotten this specific send.
//   2. sendRawProductEmail is the ONLY transport: suppression, marketing
//      consent, unsubscribe header and the lifecycle_messages claim all come
//      from that one gate, exactly as winback-monthly does.
//
// Auth: Bearer, per-function derived (see _shared/cronAuth.ts).
// Deployed with verify_jwt = false — the bearer is a cron-style token, not a JWT.

import { assertCronAuth } from '../_shared/cronAuth.ts';
import { createServiceClient, sendRawProductEmail, type SendResult } from '../_shared/email.ts';

const FN_NAME = 'winback-adhoc-7d';
const TOUCH_KEY = 'adhoc_winback_7d:2026-09';
const APP_URL = 'https://stashai.co.uk';

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

interface CohortRow {
    user_id: string;
    email: string | null;
    full_name: string | null;
    nickname: string | null;
}

function greeting(row: CohortRow): string {
    const nick = (row.nickname ?? '').trim();
    if (nick.length > 0) return `Hi ${nick},`;
    const full = (row.full_name ?? '').trim();
    if (full.length > 0) return `Hi ${full.split(/\s+/)[0]},`;
    return 'Hi there,';
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok');
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

    const authFail = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', FN_NAME);
    if (authFail) return authFail;

    // Dry run support: `{"dry_run": true}` reports who WOULD be mailed without
    // sending. A bulk send to real users is not something to fire blind.
    let dryRun = false;
    try {
        const body = await req.json();
        dryRun = body?.dry_run === true;
    } catch {
        // No body is fine — treated as a real send.
    }

    const supabase = createServiceClient();
    const now = new Date();

    const { data, error } = await supabase.rpc('get_adhoc_winback_7d_cohort', {
        p_now: now.toISOString(),
        p_touch_key: TOUCH_KEY,
    });
    if (error) {
        console.error(`[${FN_NAME}] cohort fetch failed:`, error.message);
        return json({ error: 'cohort_failed', detail: error.message }, 500);
    }

    const cohort = (data ?? []) as CohortRow[];

    if (dryRun) {
        return json({ ok: true, dry_run: true, cohort: cohort.length });
    }

    // No feedback link to sign here (no reward is being granted), so unlike
    // winback-monthly there is nothing to pre-check — sendRawProductEmail
    // resolves and validates the unsubscribe secret per-send and reports
    // 'no_unsubscribe' in counts if it is missing.
    const counts: Record<string, number> = {};
    const bump = (k: string) => { counts[k] = (counts[k] ?? 0) + 1; };

    for (const row of cohort) {
        const hi = greeting(row);
        let result: SendResult;
        try {
            result = await sendRawProductEmail({
                supabase,
                userId: row.user_id,
                email: row.email,
                subject: 'We miss you at Stash',
                heading: 'We miss you',
                paragraphs: [
                    `${hi} we noticed it's been a little while since you've opened Stash, and we wanted to check in.`,
                    "Since you've been away we've shipped a few things worth a look: ask Atlas to find restaurants and food spots that actually fit your budget, or call Solon — our voice feature — to run a purchase past someone before you buy it, so you can ask before you splurge.",
                    "If something made you stop using Stash, we'd genuinely like to know. Just hit reply and tell us — it helps us fix it.",
                ],
                cta: 'Open Stash',
                ctaUrl: APP_URL,
                touchKey: TOUCH_KEY,
                emailClass: 'marketing',
                // The dedupe key is the send: a re-run (a retry, a manual
                // re-invoke) must not double-mail the same person.
                once: true,
            });
        } catch (err) {
            console.error(`[${FN_NAME}] unexpected send error:`, err instanceof Error ? err.message : String(err));
            bump('send_failed');
            continue;
        }
        bump(result);
    }

    console.log(`[${FN_NAME}] run complete`, JSON.stringify({ cohort: cohort.length, ...counts }));
    return json({ ok: true, cohort: cohort.length, counts });
});
