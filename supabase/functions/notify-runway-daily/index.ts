// supabase/functions/notify-runway-daily/index.ts
//
// Morning reminder to open the live money plan. No cached spending figure.
//
// SHIPPED DORMANT — ON PURPOSE. RUNWAY_DAILY_PUSH_ENABLED must be exactly 'true'.
// Anything else (unset included) makes every invocation a no-op that returns 200
// with { skipped: 'flag_off' }. The cron entry exists and runs hourly (10 * * * *),
// which is why the two send guards below exist BEFORE the flag is ever flipped:
//   - HOUR GATE: a user is only pushed in runs that land in their LOCAL 08:00-10:59
//     window (profiles.timezone; none stored = UTC). _shared/runwayDailyPush.ts.
//   - DEDUPE: one push per user per local day, claimed in runway_daily_push_log
//     (unique user_id + local_date) before sending. If the log table is missing the
//     function sends NOTHING (fail closed). A claim is released only when Expo
//     rejected every message, so the next hourly run inside the window can retry.
// One runway per user: a user with several active runways gets the newest one.
//
// The flag lives in an env var rather than a profiles column because there is
// nothing per-user to decide yet: this is a channel that hasn't been validated,
// not a preference. When it graduates, replace the env check with a
// profiles.runway_daily_push_enabled column (+ the GRANT UPDATE that any
// client-writable profiles column needs) and a settings toggle.
//
// Day boundaries follow each user's profiles.timezone (IANA name). A user with no
// timezone written yet falls back to UTC — the pre-timezone behaviour. See the
// header of _shared/runwayMath.ts.
//
// Because "today" is per-user, the candidate query below is deliberately widened
// by a day on each side (UTC±14 covers every zone); the loop checks the local window.
//
// ENDED RUNWAYS (same flag, runs before the push logic and never affects it): an
// active runway whose end date is MORE THAN 7 DAYS behind its owner's own local
// today (a grace period: a missing timezone falls back to UTC, and an app that opens
// within the week resolves the runway and shows its finale itself) is marked
// status 'completed' with outcome NULL. The server never writes made_it or ran_out:
// it cannot tell a quiet stretch from an unlogged one, and success or failure is
// never inferred from inactivity. The app resolves the outcome (only with complete
// evidence) and shows "Your stretch ended" the next time the person opens it.
// See _shared/runwayClose.ts.
//
// Auth: Authorization: Bearer ${NOTIFY_RUNWAY_DAILY_CRON_SECRET}
// Deploy with verify_jwt=false (cron-secret protected, like every notify-* fn).

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { sendPushAndReconcile, type ExpoPushMessage } from '../_shared/expoPush.ts';
import { localDateString, type RunwayRow } from '../_shared/runwayMath.ts';
import { isRunwayPushHour, pickOneRunwayPerUser } from '../_shared/runwayDailyPush.ts';
import { ENDED_RUNWAY_PATCH, RUNWAY_CLOSE_GRACE_DAYS, pickEndedRunwayIds } from '../_shared/runwayClose.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

/** Cap per run — protects against an unexpectedly large eligible set. */
const MAX_USERS_PER_RUN = 1000;

// ─── Localized copy (8 langs, same set as the other notify-* functions) ──────
//
// Placeholders: {day}, {total}. Tone matches the in-app runway copy:
// ally, not lecture. No "careful" / "watch out".

interface PushCopy { title: string; body: string }

const RUNWAY_PUSH_COPY: Record<string, PushCopy> = {
    en: { title: 'Your money plan', body: 'Day {day} of {total}. Open your plan to check today’s money after bills.' },
    ar: { title: 'خطتك المالية', body: 'اليوم {day} من {total}. افتح خطتك للتحقق من ميزانية اليوم بعد الفواتير.' },
    de: { title: 'Dein Geldplan', body: 'Tag {day} von {total}. Öffne deinen Plan für dein heutiges Budget nach Rechnungen.' },
    es: { title: 'Tu plan de dinero', body: 'Día {day} de {total}. Abre tu plan para consultar el presupuesto de hoy después de las facturas.' },
    fr: { title: 'Ton budget', body: 'Jour {day} sur {total}. Ouvre ton budget pour voir le montant disponible après les factures.' },
    it: { title: 'Il tuo piano', body: 'Giorno {day} di {total}. Apri il piano per controllare il budget di oggi dopo le bollette.' },
    nl: { title: 'Je geldplan', body: 'Dag {day} van {total}. Open je plan voor je budget van vandaag na de rekeningen.' },
    tr: { title: 'Para planın', body: '{total} günün {day}. günü. Faturalardan sonra bugünkü bütçeni görmek için planını aç.' },
};

function interpolate(template: string, vars: Record<string, string>): string {
    return template.replace(/\{(\w+)\}/g, (whole, key: string) => vars[key] ?? whole);
}

// ─── Helpers (same shape as the other notify-* functions) ────────────────────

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

function isMissingSchema(err: { code?: string; message?: string } | null): boolean {
    if (!err) return false;
    if (err.code === '42P01' || err.code === '42703') return true;
    const msg = (err.message ?? '').toLowerCase();
    return msg.includes('does not exist') || msg.includes('schema cache');
}

// ─── Close ended runways ─────────────────────────────────────────────────────

/**
 * Mark active runways that ended more than the grace period ago in their owner's calendar as completed with
 * NO outcome. Best-effort: any failure is logged and swallowed so it can never
 * stop the daily push that follows. Rows are only touched while still 'active'.
 */
async function closeEndedRunways(client: SupabaseClient, now: Date): Promise<{ closed: number }> {
    try {
        const MS = 24 * 60 * 60 * 1000;
        // A user's local today is at most one calendar day ahead of UTC's, and the
        // runway must be more than the grace period behind it, so a candidate has
        // end_date before UTC today + 1 - grace. pickEndedRunwayIds decides exactly.
        const latestTodayIso = new Date(now.getTime() + MS - RUNWAY_CLOSE_GRACE_DAYS * MS)
            .toISOString().slice(0, 10);
        const { data: rows, error } = await client
            .from('runways')
            .select('id, user_id, end_date, status')
            .eq('status', 'active')
            .lt('end_date', latestTodayIso)
            .order('end_date', { ascending: true })
            .limit(MAX_USERS_PER_RUN);
        if (error) {
            if (!isMissingSchema(error)) console.error('[notify-runway-daily] ended-runway fetch failed:', error.message);
            return { closed: 0 };
        }
        const ended = (rows ?? []) as { id: string; user_id: string; end_date: string; status: string }[];
        if (ended.length === 0) return { closed: 0 };

        const timezoneByUser = new Map<string, string | null>();
        const userIds = [...new Set(ended.map((r) => r.user_id))];
        for (let i = 0; i < userIds.length; i += 100) {
            const { data: profiles, error: profErr } = await client
                .from('profiles')
                .select('id, timezone')
                .in('id', userIds.slice(i, i + 100));
            // Without the timezone we cannot tell whose calendar has moved on: skip, retry next hour.
            if (profErr) {
                console.error('[notify-runway-daily] ended-runway profiles fetch failed:', profErr.message);
                return { closed: 0 };
            }
            for (const p of (profiles ?? []) as { id: string; timezone: string | null }[]) {
                timezoneByUser.set(p.id, p.timezone);
            }
        }

        const ids = pickEndedRunwayIds(ended, timezoneByUser, now);
        let closed = 0;
        for (let i = 0; i < ids.length; i += 100) {
            const { data: done, error: updErr } = await client
                .from('runways')
                .update(ENDED_RUNWAY_PATCH)
                .in('id', ids.slice(i, i + 100))
                .eq('status', 'active')
                .select('id');
            if (updErr) {
                console.error('[notify-runway-daily] ended-runway close failed:', updErr.message);
                continue;
            }
            closed += (done ?? []).length;
        }
        return { closed };
    } catch (err) {
        console.error('[notify-runway-daily] ended-runway step threw:', getErrorMessage(err));
        return { closed: 0 };
    }
}

// ─── Handler ─────────────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: getCorsHeaders(req) });
    }

    const authFailure = await assertCronAuth(req, 'NOTIFY_RUNWAY_DAILY_CRON_SECRET', 'notify-runway-daily');
    if (authFailure) return authFailure;

    // Switch 1 — see the file header. Checked AFTER auth so an unauthorized
    // caller can't probe whether the feature is live.
    if (Deno.env.get('RUNWAY_DAILY_PUSH_ENABLED') !== 'true') {
        return json({ ok: true, skipped: 'flag_off', sent: 0 }, 200, req);
    }

    try {
        const serviceClient = createServiceClient();
        const now = new Date();
        // Independent of the push: never blocks or changes it.
        const { closed: endedClosed } = await closeEndedRunways(serviceClient, now);
        const todayIso = now.toISOString().slice(0, 10);
        // A day of slack on each side so no timezone's "today" is filtered out
        // before runwayDailyFigure gets to judge it in the user's own calendar.
        const MS_PER_DAY = 24 * 60 * 60 * 1000;
        const earliestTodayIso = new Date(now.getTime() - MS_PER_DAY).toISOString().slice(0, 10);
        const latestTodayIso = new Date(now.getTime() + MS_PER_DAY).toISOString().slice(0, 10);

        // 1. Active runways whose window could cover today in SOME timezone.
        const { data: runwayRows, error: runwayErr } = await serviceClient
            .from('runways')
            .select('id, user_id, starting_amount, currency, start_date, end_date, reason, status, topups')
            .eq('status', 'active')
            .lte('start_date', latestTodayIso)
            .gte('end_date', earliestTodayIso)
            .limit(MAX_USERS_PER_RUN);
        if (runwayErr) throw new Error(`runways fetch failed: ${runwayErr.message}`);

        const runways = (runwayRows ?? []) as RunwayRow[];
        if (runways.length === 0) return json({ ok: true, sent: 0, eligible: 0 }, 200, req);

        const userIds = [...new Set(runways.map((r) => r.user_id))];

        // 2. Push tokens — no token, no work.
        const { data: tokenRows, error: tokErr } = await serviceClient
            .from('push_tokens')
            .select('user_id, token')
            .in('user_id', userIds);
        if (tokErr) throw new Error(`push_tokens fetch failed: ${tokErr.message}`);

        const tokensByUser = new Map<string, string[]>();
        for (const row of (tokenRows ?? []) as { user_id: string; token: string }[]) {
            const list = tokensByUser.get(row.user_id) ?? [];
            list.push(row.token);
            tokensByUser.set(row.user_id, list);
        }

        const targetIds = userIds.filter((id) => (tokensByUser.get(id)?.length ?? 0) > 0);
        if (targetIds.length === 0) return json({ ok: true, sent: 0, eligible: 0 }, 200, req);

        // 3. Language + currency symbol + timezone (the day boundary).
        const { data: profileRows, error: profErr } = await serviceClient
            .from('profiles')
            .select('id, language, currency_symbol, timezone')
            .in('id', targetIds);
        if (profErr) throw new Error(`profiles fetch failed: ${profErr.message}`);

        interface ProfileLite { language: string | null; currency_symbol: string | null; timezone: string | null }
        const profileMap = new Map<string, ProfileLite>();
        for (const p of (profileRows ?? []) as ({ id: string } & ProfileLite)[]) {
            profileMap.set(p.id, { language: p.language, currency_symbol: p.currency_symbol, timezone: p.timezone });
        }

        // 4. Runways that are live TODAY in the user's own calendar. The candidate
        //    query above is widened by a day on each side, so re-check the window in
        //    the user's OWN calendar before saying anything — "today's number" for a
        //    runway that has not started yet is noise.
        interface LiveRunway {
            user_id: string;
            start_date: string;
            runway: RunwayRow;
            tz: string | null;
            localToday: string;
            lang: string;
        }
        const live: LiveRunway[] = [];
        for (const runway of runways) {
            if (!tokensByUser.get(runway.user_id)?.length) continue;
            const profile = profileMap.get(runway.user_id);
            const tz = profile?.timezone ?? null;
            const localToday = localDateString(now, tz);
            if (localToday < runway.start_date.slice(0, 10) || localToday > runway.end_date.slice(0, 10)) continue;
            const lang = profile?.language && RUNWAY_PUSH_COPY[profile.language] ? profile.language : 'en';
            live.push({ user_id: runway.user_id, start_date: runway.start_date, runway, tz, localToday, lang });
        }

        // 5. HOUR GATE + one runway per user. The cron is hourly; a user is only
        //    pushed by runs inside their local 08:00-10:59 window.
        const due = pickOneRunwayPerUser(live).filter((l) => isRunwayPushHour(now, l.tz));
        if (due.length === 0) return json({ ok: true, sent: 0, eligible: targetIds.length, due: 0 }, 200, req);

        // 6. DEDUPE: claim (user, local day) before sending. Fail closed: no log, no push.
        const messages: ExpoPushMessage[] = [];
        const claimed: string[] = [];
        for (const l of due) {
            const { data: claim, error: claimErr } = await serviceClient
                .from('runway_daily_push_log')
                .insert({ user_id: l.user_id, local_date: l.localToday })
                .select('id')
                .maybeSingle();
            if (claimErr) {
                if (claimErr.code === '23505') continue; // already pushed today
                if (isMissingSchema(claimErr)) {
                    return json({ ok: true, skipped: 'schema', sent: 0 }, 200, req);
                }
                console.error('[notify-runway-daily] claim failed:', claimErr.message);
                continue;
            }
            if (claim?.id) claimed.push(claim.id as string);

            // The live app reserves rent and bills. A push must not quote an
            // unreserved or stale allowance while the account is changing.
            const start = new Date(`${l.runway.start_date.slice(0, 10)}T00:00:00Z`).getTime();
            const end = new Date(`${l.runway.end_date.slice(0, 10)}T00:00:00Z`).getTime();
            const today = new Date(`${l.localToday}T00:00:00Z`).getTime();
            const template = RUNWAY_PUSH_COPY[l.lang];
            const vars = { day: String(Math.round((today - start) / MS_PER_DAY) + 1), total: String(Math.round((end - start) / MS_PER_DAY) + 1) };

            for (const token of tokensByUser.get(l.user_id) ?? []) {
                messages.push({
                    to: token,
                    sound: 'default',
                    title: interpolate(template.title, vars),
                    body: interpolate(template.body, vars),
                    data: { type: 'runway_daily', runway_id: l.runway.id, target: '/runway' },
                });
            }
        }

        if (messages.length === 0) return json({ ok: true, sent: 0, eligible: targetIds.length, due: due.length }, 200, req);

        const result = await sendPushAndReconcile(serviceClient, messages, 'notify-runway-daily');
        // Expo rejected everything: give the claims back so the next hourly run
        // (still inside the user's local window) can retry.
        if (result.okCount === 0 && result.errorCount > 0) {
            for (const id of claimed) {
                await serviceClient.from('runway_daily_push_log').delete().eq('id', id);
            }
        }
        return json({
            ok: true,
            eligible: targetIds.length,
            due: due.length,
            sent: result.okCount,
            errors: result.errorCount,
            ended_closed: endedClosed,
        }, 200, req);
    } catch (err) {
        console.error('[notify-runway-daily] failed:', getErrorMessage(err));
        return json({ error: getErrorMessage(err) }, 500, req);
    }
});
