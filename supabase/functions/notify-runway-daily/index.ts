// supabase/functions/notify-runway-daily/index.ts
//
// Morning push for users mid-runway: "Today's number: £8.40".
//
// SHIPPED DORMANT — ON PURPOSE. Two independent switches keep it off:
//   1. RUNWAY_DAILY_PUSH_ENABLED must be exactly 'true'. Anything else (unset
//      included) makes every invocation a no-op that returns 200 with
//      { skipped: 'flag_off' }, so scheduling it by accident sends nothing.
//   2. NO cron schedule ships with this function. The user schedules it.
//
// The flag lives in an env var rather than a profiles column because there is
// nothing per-user to decide yet: this is a channel that hasn't been validated,
// not a preference. When it graduates, replace the env check with a
// profiles.runway_daily_push_enabled column (+ the GRANT UPDATE that any
// client-writable profiles column needs) and a settings toggle.
//
// Day boundaries follow each user's profiles.timezone (IANA name), so the number
// in the push is the same number the app is showing them. A user with no
// timezone written yet falls back to UTC — the pre-timezone behaviour. See the
// header of _shared/runwayMath.ts.
//
// Because "today" is per-user, the candidate query below is deliberately widened
// by a day on each side (UTC±14 covers every zone); runwayDailyFigure then
// returns null for anyone whose local today is actually outside their window.
//
// Auth: Authorization: Bearer ${NOTIFY_RUNWAY_DAILY_CRON_SECRET}
// Deploy with verify_jwt=false (cron-secret protected, like every notify-* fn).

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { sendPushAndReconcile, type ExpoPushMessage } from '../_shared/expoPush.ts';
import { localDateString, runwayDailyFigure, type RunwayRow, type SpendRow } from '../_shared/runwayMath.ts';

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
// Placeholders: {amount}, {day}, {total}. Tone matches the in-app runway copy:
// ally, not lecture. No "careful" / "watch out".

interface PushCopy { title: string; body: string }

const RUNWAY_PUSH_COPY: Record<string, PushCopy> = {
    en: { title: "Today's number: {amount}", body: 'Day {day} of {total}. You have got this.' },
    ar: { title: 'رقم اليوم: {amount}', body: 'اليوم {day} من {total}. أنت قادر على ذلك.' },
    de: { title: 'Deine Zahl für heute: {amount}', body: 'Tag {day} von {total}. Du schaffst das.' },
    es: { title: 'Tu número de hoy: {amount}', body: 'Día {day} de {total}. Tú puedes.' },
    fr: { title: "Ton chiffre du jour : {amount}", body: 'Jour {day} sur {total}. Tu gères.' },
    it: { title: 'Il tuo numero di oggi: {amount}', body: 'Giorno {day} di {total}. Ce la fai.' },
    nl: { title: 'Je bedrag voor vandaag: {amount}', body: 'Dag {day} van {total}. Dit lukt je.' },
    tr: { title: 'Bugünkü rakamın: {amount}', body: '{total} günün {day}. günü. Bunu başarabilirsin.' },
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

// ─── Handler ─────────────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: getCorsHeaders(req) });
    }

    const authFailure = assertCronAuth(req, 'NOTIFY_RUNWAY_DAILY_CRON_SECRET');
    if (authFailure) return authFailure;

    // Switch 1 — see the file header. Checked AFTER auth so an unauthorized
    // caller can't probe whether the feature is live.
    if (Deno.env.get('RUNWAY_DAILY_PUSH_ENABLED') !== 'true') {
        return json({ ok: true, skipped: 'flag_off', sent: 0 }, 200, req);
    }

    try {
        const serviceClient = createServiceClient();
        const now = new Date();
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

        // 4. Spend rows from the earliest runway start, one query for everyone.
        const earliestStart = runways
            .map((r) => r.start_date)
            .filter(Boolean)
            .sort()[0] ?? todayIso;
        // Minus a day: a user ahead of UTC starts their local day up to 14 hours
        // before the UTC midnight of the same date, so rows from the day before
        // are still theirs. runwayDailyFigure filters by local day anyway.
        const spendFromIso = new Date(new Date(`${earliestStart}T00:00:00.000Z`).getTime() - MS_PER_DAY)
            .toISOString();
        const { data: spendRows, error: spendErr } = await serviceClient
            .from('transactions')
            .select('user_id, amount, category, created_at, currency_code, bank_account_id, merchant, description')
            .in('user_id', targetIds)
            .lt('amount', 0)
            .gte('created_at', spendFromIso);
        if (spendErr) throw new Error(`transactions fetch failed: ${spendErr.message}`);

        const spendByUser = new Map<string, SpendRow[]>();
        for (const row of (spendRows ?? []) as (SpendRow & { user_id: string })[]) {
            const list = spendByUser.get(row.user_id) ?? [];
            list.push(row);
            spendByUser.set(row.user_id, list);
        }

        // 5. Build one message per token.
        const messages: ExpoPushMessage[] = [];
        for (const runway of runways) {
            const tokens = tokensByUser.get(runway.user_id);
            if (!tokens?.length) continue;

            const profile = profileMap.get(runway.user_id);
            const tz = profile?.timezone ?? null;

            // The candidate query is widened by a day on each side, so re-check
            // the window in the user's OWN calendar before saying anything —
            // "today's number" for a runway that has not started yet is noise.
            const localToday = localDateString(now, tz);
            if (localToday < runway.start_date.slice(0, 10) || localToday > runway.end_date.slice(0, 10)) continue;

            const figure = runwayDailyFigure(runway, spendByUser.get(runway.user_id) ?? [], now, tz);
            // Nothing useful to say when the pot is exhausted — a "£0.00 today"
            // push is a kick while they're down, not a nudge.
            if (!figure || figure.todaySafeToSpend <= 0) continue;

            const lang = profile?.language && RUNWAY_PUSH_COPY[profile.language] ? profile.language : 'en';
            const template = RUNWAY_PUSH_COPY[lang];
            const vars = {
                amount: `${profile?.currency_symbol ?? ''}${figure.todaySafeToSpend.toFixed(2)}`,
                day: String(figure.dayIndex),
                total: String(figure.totalDays),
            };

            for (const token of tokens) {
                messages.push({
                    to: token,
                    sound: 'default',
                    title: interpolate(template.title, vars),
                    body: interpolate(template.body, vars),
                    data: { type: 'runway_daily', runway_id: runway.id, target: '/runway' },
                });
            }
        }

        if (messages.length === 0) return json({ ok: true, sent: 0, eligible: targetIds.length }, 200, req);

        const result = await sendPushAndReconcile(serviceClient, messages, 'notify-runway-daily');
        return json({
            ok: true,
            eligible: targetIds.length,
            sent: result.okCount,
            errors: result.errorCount,
        }, 200, req);
    } catch (err) {
        console.error('[notify-runway-daily] failed:', getErrorMessage(err));
        return json({ error: getErrorMessage(err) }, 500, req);
    }
});
