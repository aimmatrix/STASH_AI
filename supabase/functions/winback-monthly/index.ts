// supabase/functions/winback-monthly/index.ts
//
// Monthly "why did you stop?" email to dormant users, run by pg_cron at
// 10:00 UTC on the 1st (job `winback-monthly`, migration 20260907150000).
//
// Shape of the run:
//   1. get_winback_cohort() returns users dormant 30+ days who still consent to
//      lifecycle email, are not payers, are not suppressed, and have had fewer
//      than 3 asks this dormancy episode. The cap and the consent live in SQL
//      so a bug here cannot mail someone a fourth time.
//   2. Each user gets the next send in the ladder (1 → 2 → 3), carrying an
//      HMAC-signed link to winback-feedback.
//   3. sendRawProductEmail is the ONLY transport: suppression, marketing
//      consent, unsubscribe header and the lifecycle_messages claim all come
//      from that one gate, exactly as the lifecycle drip does.
//
// Auth: Bearer, per-function derived (see _shared/cronAuth.ts).
// Deployed with verify_jwt = false — the bearer is a cron token, not a JWT.

import { assertCronAuth, readMasterFromDb } from '../_shared/cronAuth.ts';
import { createServiceClient, sendRawProductEmail, type SendResult } from '../_shared/email.ts';
import { getWinbackCopy, winbackTouchKey, type WinbackSend } from '../_shared/winbackCopy.ts';
import { buildWinbackUrl, signWinbackToken } from '../_shared/winbackLink.ts';

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

function optionalEnv(name: string): string | null {
    const v = Deno.env.get(name);
    return v && v.length > 0 ? v : null;
}

interface CohortRow {
    user_id: string;
    email: string | null;
    language: string | null;
    full_name: string | null;
    nickname: string | null;
    days_inactive: number;
    sends_so_far: number;
}

/** Prefer the name they chose over the one they were assigned. */
function displayName(row: CohortRow): string | null {
    const nick = (row.nickname ?? '').trim();
    if (nick.length > 0) return nick;
    const full = (row.full_name ?? '').trim();
    if (full.length === 0) return null;
    return full.split(/\s+/)[0] ?? null;
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok');
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

    const authFail = await assertCronAuth(req, 'LIFECYCLE_CRON_SECRET', 'winback-monthly');
    if (authFail) return authFail;

    // Dry run support: `{"dry_run": true}` reports who WOULD be mailed without
    // sending. A 196-recipient bulk send is not something to fire blind.
    let dryRun = false;
    try {
        const body = await req.json();
        dryRun = body?.dry_run === true;
    } catch {
        // No body is the normal cron case.
    }

    const supabase = createServiceClient();
    const now = new Date();

    const { data, error } = await supabase.rpc('get_winback_cohort', { p_now: now.toISOString() });
    if (error) {
        console.error('[winback-monthly] cohort fetch failed:', error.message);
        return json({ error: 'cohort_failed', detail: error.message }, 500);
    }

    const cohort = (data ?? []) as CohortRow[];

    const secret = optionalEnv('LIFECYCLE_UNSUB_SECRET') ?? await readMasterFromDb();
    const supabaseUrl = optionalEnv('SUPABASE_URL');
    const functionsBase = optionalEnv('SUPABASE_FUNCTIONS_BASE_URL')
        ?? (supabaseUrl !== null ? `${supabaseUrl}/functions/v1` : null);

    // No signable link means the CTA would lead nowhere and the grant could not
    // be claimed. Refuse the whole run rather than send 196 broken emails.
    if (!secret || !functionsBase) {
        const missing = !secret ? 'LIFECYCLE_UNSUB_SECRET (or database cron_master)' : 'SUPABASE_URL';
        console.error(`[winback-monthly] refusing run: cannot sign feedback links — missing ${missing}`);
        return json({ error: 'no_signing_secret', missing }, 500);
    }

    const counts: Record<string, number> = {};
    const bump = (k: string) => { counts[k] = (counts[k] ?? 0) + 1; };

    if (dryRun) {
        for (const row of cohort) bump(`would_send_${Math.min(row.sends_so_far + 1, 3)}`);
        return json({ ok: true, dry_run: true, cohort: cohort.length, counts });
    }

    for (const row of cohort) {
        // sends_so_far is 0-based history; the ladder rung is the next one up.
        // SQL already excluded >= 3, so this cannot exceed 3 — clamped anyway
        // because a copy lookup must never be able to return undefined.
        const send = Math.min(row.sends_so_far + 1, 3) as WinbackSend;
        const touchKey = winbackTouchKey(send);
        const copy = getWinbackCopy(send, displayName(row));

        let sig: string;
        try {
            sig = await signWinbackToken(row.user_id, secret, touchKey);
        } catch (err) {
            console.error('[winback-monthly] link signing failed:', err instanceof Error ? err.message : String(err));
            bump('sign_failed');
            continue;
        }

        let result: SendResult;
        try {
            result = await sendRawProductEmail({
                supabase,
                userId: row.user_id,
                email: row.email,
                subject: copy.subject,
                heading: copy.heading,
                paragraphs: copy.paragraphs,
                cta: copy.cta,
                ctaUrl: buildWinbackUrl(functionsBase, row.user_id, sig, touchKey),
                touchKey,
                emailClass: 'marketing',
                // The ladder rung is the dedupe key: a re-run in the same month
                // (a retry, a manual invoke) must not double-send.
                once: true,
            });
        } catch (err) {
            // sendRawProductEmail documents that it returns rather than throws;
            // guarded anyway so one bad row cannot abort the remaining cohort.
            console.error('[winback-monthly] unexpected send error:', err instanceof Error ? err.message : String(err));
            bump('send_failed');
            continue;
        }

        bump(result);
    }

    console.log('[winback-monthly] run complete', JSON.stringify({ cohort: cohort.length, ...counts }));
    return json({ ok: true, cohort: cohort.length, counts });
});
