// supabase/functions/challenge-daily-eval/index.ts
//
// The evaluator behind group challenges. Runs on a schedule, works out each
// member's day from their own transactions, and writes challenge_days.
//
// WHY THIS IS SERVER-SIDE: a friend's client cannot read your transactions, and
// must never be able to. The only party that can compute everyone's day is the
// service role. That is also the reason challenge_days.spent is written here and
// never granted to `authenticated` — see 20260728160000_challenges.sql.
//
// SHIPPED DORMANT — ON PURPOSE, same two switches as notify-runway-daily:
//   1. CHALLENGE_EVAL_ENABLED must be exactly 'true'. Anything else (unset
//      included) makes every invocation a no-op returning { skipped: 'flag_off' }.
//   2. NO cron schedule ships with this function. The user schedules it.
//
// Auth: Authorization: Bearer ${CHALLENGE_DAILY_EVAL_CRON_SECRET}
// Deploy with verify_jwt=false (cron-secret protected, like every cron fn).
//
// IDEMPOTENT AND SELF-HEALING. It re-evaluates every unevaluated day from the
// challenge's start, not just yesterday, so a missed run (or transactions that
// arrived late) backfills on the next invocation. Two rules make that safe:
//   * A self_reported day is NEVER overwritten. The member's own word wins over
//     anything we compute — the alternative is silently calling a teenager a
//     liar in front of their friends.
//   * System chat messages are only posted for the single most recent day, so a
//     backfill does not dump a week of banter into the thread at once.
//
// DAY BOUNDARIES: each member's own timezone (profiles.timezone), not UTC — see
// the header of _shared/challengeEval.ts. A challenge's roster is a group of
// friends, not a region, so the evaluable window is computed PER MEMBER: someone
// in Los Angeles at 23:30 still has today in progress while their friend in
// London is already asleep on tomorrow. Members with no timezone written yet
// fall back to UTC, which is the pre-timezone behaviour.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { sendPushAndReconcile, type ExpoPushMessage } from '../_shared/expoPush.ts';
import {
    daysBetween,
    dayNumber,
    evaluateChallengeDay,
    localDateString,
    runwayPctRemaining,
    shiftIsoDay,
    toIsoDay,
    type ChallengeRow,
    type MemberRow,
    type RunwayLite,
    type SpendRow,
} from '../_shared/challengeEval.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

/** Cap per run — protects against an unexpectedly large active set. */
const MAX_CHALLENGES_PER_RUN = 200;

// ─── Self-report push copy (same 8 langs as the other senders) ───────────────
//
// Tone: a question, not an accusation. We have no data for this member — that
// is our gap, not their failure.

interface PushCopy { title: string; body: string }

const SELF_REPORT_COPY: Record<string, PushCopy> = {
    en: { title: 'Did you make it today?', body: '{name} — Day {day}. Tap to tell the group.' },
    ar: { title: 'هل نجحت اليوم؟', body: '{name} — اليوم {day}. اضغط لتخبر المجموعة.' },
    de: { title: 'Hast du es heute geschafft?', body: '{name} — Tag {day}. Tippe, um es der Gruppe zu sagen.' },
    es: { title: '¿Lo conseguiste hoy?', body: '{name} — Día {day}. Toca para contárselo al grupo.' },
    fr: { title: "Tu as tenu aujourd'hui ?", body: '{name} — Jour {day}. Appuie pour le dire au groupe.' },
    it: { title: "Ce l'hai fatta oggi?", body: '{name} — Giorno {day}. Tocca per dirlo al gruppo.' },
    nl: { title: 'Is het je vandaag gelukt?', body: '{name} — Dag {day}. Tik om het de groep te vertellen.' },
    tr: { title: 'Bugün başardın mı?', body: '{name} — {day}. gün. Gruba söylemek için dokun.' },
};

function interpolate(template: string, vars: Record<string, string>): string {
    return template.replace(/\{(\w+)\}/g, (whole, key: string) => vars[key] ?? whole);
}

// ─── Helpers (same shape as the other cron functions) ────────────────────────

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

/**
 * System chat messages are stored as a parseable token rather than a sentence,
 * so every member reads the banter in THEIR OWN language — the group is not
 * guaranteed to share one. app/challenge-chat/[id].tsx renders these via t()
 * and falls back to showing the raw body if it cannot parse, so an unrecognised
 * token degrades to something harmless rather than a blank bubble.
 *
 *   #day|pass|3|<user_id>   →  "Sam survived Day 3 🫡"
 *   #day|fail|4|<user_id>   →  "Day 4 got Sam. It happens."
 *   #day|all|3|             →  "Everyone made Day 3. Ridiculous."
 */
function systemDayToken(kind: 'pass' | 'fail' | 'all', day: number, userId: string): string {
    return `#day|${kind}|${day}|${userId}`;
}

interface DayWrite {
    challenge_id: string;
    user_id: string;
    day: string;
    spent: number | null;
    passed: boolean;
    self_reported: boolean;
    evaluated_at: string;
}

// ─── Handler ─────────────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: getCorsHeaders(req) });
    }

    const authFailure = await assertCronAuth(req, 'CHALLENGE_DAILY_EVAL_CRON_SECRET', 'challenge-daily-eval');
    if (authFailure) return authFailure;

    // Checked AFTER auth so an unauthorized caller cannot probe whether the
    // feature is live.
    if (Deno.env.get('CHALLENGE_EVAL_ENABLED') !== 'true') {
        return json({ ok: true, skipped: 'flag_off', evaluated: 0 }, 200, req);
    }

    try {
        const service = createServiceClient();
        const now = new Date();
        const utcTodayIso = toIsoDay(now);
        // The widest "today" any timezone could be on (UTC+14). Used only to
        // decide which challenges are worth loading — every per-member decision
        // below uses that member's own local day.
        const latestTodayIso = shiftIsoDay(utcTodayIso, 1);
        const tzByUser = new Map<string, string | null>();

        // 1. Active challenges that have started somewhere.
        const { data: challengeRows, error: chErr } = await service
            .from('challenges')
            .select('id, creator_id, template, name, cap_amount, category, currency, start_date, end_date, status')
            .eq('status', 'active')
            .lte('start_date', latestTodayIso)
            .limit(MAX_CHALLENGES_PER_RUN);
        if (chErr) throw new Error(`challenges fetch failed: ${chErr.message}`);

        const challenges = (challengeRows ?? []) as ChallengeRow[];
        if (challenges.length === 0) {
            return json({ ok: true, evaluated: 0, challenges: 0 }, 200, req);
        }

        const dayWrites: DayWrite[] = [];
        const systemMessages: { challenge_id: string; kind: 'system'; body: string }[] = [];
        const selfReportTargets: { userId: string; challengeName: string; dayNo: number }[] = [];
        const pctUpdates: { challenge_id: string; user_id: string; pct: number | null }[] = [];
        const closed: string[] = [];

        for (const challenge of challenges) {
            // 2. Roster.
            const { data: memberRows, error: mErr } = await service
                .from('challenge_members')
                .select('challenge_id, user_id, status, runway_id, pct_remaining')
                .eq('challenge_id', challenge.id)
                .neq('status', 'left');
            if (mErr) {
                console.error(`[challenge-daily-eval] members fetch failed for ${challenge.id}:`, mErr.message);
                continue;
            }
            const members = (memberRows ?? []) as MemberRow[];
            if (members.length === 0) continue;
            const memberIds = members.map(m => m.user_id);

            // 2b. Each member's timezone — the thing that decides where their
            // days start and end. Cached across challenges: the same person can
            // be in several, and a group of friends often shares a zone.
            await loadTimezones(service, memberIds, tzByUser);
            const localToday = (userId: string) => localDateString(now, tzByUser.get(userId) ?? null);

            // 3. Everyone's transactions, one query. Started a day early: a
            // member ahead of UTC begins their local day up to 14 hours before
            // that date's UTC midnight, and those rows are theirs. The per-day
            // filtering is done in the member's own calendar downstream.
            let spendByUser = new Map<string, SpendRow[]>();
            const bankLinked = new Set<string>();
            {
                const { data: spendRows, error: sErr } = await service
                    .from('transactions')
                    .select('user_id, amount, category, created_at, currency_code, bank_account_id, merchant, description')
                    .in('user_id', memberIds)
                    .lt('amount', 0)
                    .gte('created_at', `${shiftIsoDay(challenge.start_date.slice(0, 10), -1)}T00:00:00.000Z`);
                if (sErr) {
                    console.error(`[challenge-daily-eval] transactions fetch failed for ${challenge.id}:`, sErr.message);
                    continue;
                }
                spendByUser = groupBy((spendRows ?? []) as SpendRow[], r => r.user_id);
                for (const row of (spendRows ?? []) as SpendRow[]) {
                    if (row.bank_account_id) bankLinked.add(row.user_id);
                }
            }

            // 4. make_it_last: each member's own runway.
            const runwayByUser = new Map<string, RunwayLite>();
            if (challenge.template === 'make_it_last') {
                const runwayIds = members.map(m => m.runway_id).filter((v): v is string => Boolean(v));
                if (runwayIds.length > 0) {
                    const { data: runwayRows } = await service
                        .from('runways')
                        .select('id, user_id, starting_amount, currency, start_date, end_date, topups')
                        .in('id', runwayIds);
                    for (const row of (runwayRows ?? []) as RunwayLite[]) {
                        runwayByUser.set(row.user_id, row);
                    }
                }
                // pct_remaining is "as of now", so it is refreshed every run —
                // it is what the live roster ranks on, not a per-day archive.
                for (const member of members) {
                    pctUpdates.push({
                        challenge_id: challenge.id,
                        user_id: member.user_id,
                        pct: runwayPctRemaining(
                            runwayByUser.get(member.user_id),
                            spendByUser.get(member.user_id) ?? [],
                            localToday(member.user_id),
                            tzByUser.get(member.user_id) ?? null,
                        ),
                    });
                }
            }

            // 5. Existing rows, so self-reports survive and we know what's new.
            const { data: existingRows } = await service
                .from('challenge_days')
                .select('user_id, day, passed, self_reported')
                .eq('challenge_id', challenge.id);
            const existing = new Map<string, { passed: boolean; self_reported: boolean }>();
            for (const row of (existingRows ?? []) as
                { user_id: string; day: string; passed: boolean; self_reported: boolean }[]) {
                existing.set(`${row.user_id}|${row.day}`, row);
            }

            for (const member of members) {
                const rows = spendByUser.get(member.user_id) ?? [];
                const hasAnySignal = rows.length > 0 || bankLinked.has(member.user_id);
                const tz = tzByUser.get(member.user_id) ?? null;

                // The evaluable window, in THIS member's calendar: from the
                // start up to their local yesterday. Their today is deliberately
                // excluded — a day still in progress cannot fail, and writing a
                // provisional ✅ that later flips to ❌ in front of the group is
                // worse than writing nothing. This is why someone in Los Angeles
                // at 23:30 is not judged while their London friend is on
                // tomorrow already.
                const memberTodayIso = localToday(member.user_id);
                const memberYesterdayIso = shiftIsoDay(memberTodayIso, -1);
                const lastEvaluable = challenge.end_date < memberYesterdayIso
                    ? challenge.end_date
                    : memberYesterdayIso;
                const window = daysBetween(challenge.start_date, lastEvaluable);
                const mostRecentDay = window.length > 0 ? window[window.length - 1] : null;

                for (const day of window) {
                    const key = `${member.user_id}|${day}`;
                    const prior = existing.get(key);
                    // The member's own word wins, always.
                    if (prior?.self_reported) continue;

                    // No bank feed and nothing logged: we genuinely do not know.
                    // Write nothing — a missing row renders as a neutral dash,
                    // and the self-report push below is how it gets filled.
                    if (!hasAnySignal) continue;

                    const verdict = evaluateChallengeDay({
                        template: challenge.template,
                        capAmount: challenge.cap_amount,
                        category: challenge.category,
                        currency: challenge.currency,
                        spendRows: rows,
                        day,
                        timezone: tz,
                        pctRemaining: challenge.template === 'make_it_last'
                            ? runwayPctRemaining(runwayByUser.get(member.user_id), rows, day, tz)
                            : null,
                    });

                    dayWrites.push({
                        challenge_id: challenge.id,
                        user_id: member.user_id,
                        day,
                        spent: challenge.template === 'make_it_last' ? null : verdict.spent,
                        passed: verdict.passed,
                        self_reported: false,
                        evaluated_at: new Date().toISOString(),
                    });

                    // Banter only for the freshest day, and only when the verdict
                    // is new — a re-evaluation that says the same thing again
                    // should not re-announce it.
                    if (day === mostRecentDay && (!prior || prior.passed !== verdict.passed)) {
                        systemMessages.push({
                            challenge_id: challenge.id,
                            kind: 'system',
                            body: systemDayToken(
                                verdict.passed ? 'pass' : 'fail',
                                dayNumber(challenge, day),
                                member.user_id,
                            ),
                        });
                    }
                }

                // 6. Nothing recorded for today and no feed to record it from →
                // ask. Once per run, for today only.
                const todayKey = `${member.user_id}|${memberTodayIso}`;
                const todayInWindow = memberTodayIso >= challenge.start_date && memberTodayIso <= challenge.end_date;
                if (todayInWindow && !hasAnySignal && !existing.has(todayKey)) {
                    selfReportTargets.push({
                        userId: member.user_id,
                        challengeName: challenge.name,
                        dayNo: dayNumber(challenge, memberTodayIso),
                    });
                }
            }

            // 7. Close a challenge whose last day has passed. Everyone still in
            // at the end is marked 'completed' — including anyone who slipped.
            //
            // A member-level 'failed' stamp is a permanent label on a person for
            // a week they had a hard time, and the podium already communicates
            // the outcome honestly (who passed how many days). The status enum
            // keeps 'failed' because the schema was specified with it, but this
            // evaluator does not assign it, and the badge deliberately rewards
            // finishing rather than perfection.
            // Closed only once the last day is over for EVERY timezone (UTC-12
            // is the latest anyone can still be on it), so nobody's final day is
            // sealed while they are still living it.
            if (challenge.end_date < shiftIsoDay(utcTodayIso, -1)) {
                const { error: closeErr } = await service
                    .from('challenges')
                    .update({ status: 'completed' })
                    .eq('id', challenge.id)
                    .eq('status', 'active');
                if (!closeErr) {
                    await service
                        .from('challenge_members')
                        .update({ status: 'completed' })
                        .eq('challenge_id', challenge.id)
                        .eq('status', 'active');
                    closed.push(challenge.id);
                }
            }
        }

        // 8. Flush. Upsert so a re-run is a no-op rather than a conflict.
        let written = 0;
        for (const batch of chunk(dayWrites, 500)) {
            const { error } = await service
                .from('challenge_days')
                .upsert(batch, { onConflict: 'challenge_id,user_id,day' });
            if (error) {
                console.error('[challenge-daily-eval] challenge_days upsert failed:', error.message);
            } else {
                written += batch.length;
            }
        }

        // "Everyone made Day N" replaces the individual passes when the whole
        // roster cleared it — one celebratory line beats five near-identical
        // ones, and it is the group, not the individual, that this feature is
        // trying to make feel like something.
        const collapsed = collapseAllPassed(systemMessages);
        for (const batch of chunk(collapsed, 200)) {
            const { error } = await service.from('challenge_messages').insert(batch);
            if (error) console.error('[challenge-daily-eval] system message insert failed:', error.message);
        }

        for (const batch of chunk(pctUpdates, 100)) {
            await Promise.all(
                batch.map(u =>
                    service
                        .from('challenge_members')
                        .update({ pct_remaining: u.pct })
                        .eq('challenge_id', u.challenge_id)
                        .eq('user_id', u.user_id),
                ),
            );
        }

        const pushed = await sendSelfReportPushes(service, selfReportTargets);

        return json({
            ok: true,
            challenges: challenges.length,
            evaluated: written,
            system_messages: collapsed.length,
            self_report_pushes: pushed,
            closed: closed.length,
        }, 200, req);
    } catch (err) {
        console.error('[challenge-daily-eval] failed:', getErrorMessage(err));
        return json({ error: getErrorMessage(err) }, 500, req);
    }
});

// ─── Small helpers ───────────────────────────────────────────────────────────

/**
 * Fill `cache` with profiles.timezone for any of `userIds` not already known.
 * Missing rows and read failures are cached as null → UTC, i.e. the behaviour
 * this evaluator had before timezones existed. Never throws: a profiles hiccup
 * must not take down a whole evaluation run.
 */
async function loadTimezones(
    service: SupabaseClient,
    userIds: string[],
    cache: Map<string, string | null>,
): Promise<void> {
    const missing = userIds.filter(id => !cache.has(id));
    if (missing.length === 0) return;
    const { data, error } = await service
        .from('profiles')
        .select('id, timezone')
        .in('id', missing);
    if (error) {
        console.error('[challenge-daily-eval] timezone fetch failed:', error.message);
    }
    for (const row of (data ?? []) as { id: string; timezone: string | null }[]) {
        cache.set(row.id, row.timezone);
    }
    for (const id of missing) if (!cache.has(id)) cache.set(id, null);
}

function groupBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
    const out = new Map<string, T[]>();
    for (const row of rows) {
        const k = key(row);
        const list = out.get(k) ?? [];
        list.push(row);
        out.set(k, list);
    }
    return out;
}

function chunk<T>(arr: T[], size: number): T[][] {
    const out: T[][] = [];
    for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
    return out;
}

/**
 * Replace a run of same-day '#day|pass|...' messages for one challenge with a
 * single '#day|all|...' when there are no failures that day. Failures are always
 * kept individually — but never alongside a group celebration, which would read
 * as pointing at the one person who missed.
 */
function collapseAllPassed(
    messages: { challenge_id: string; kind: 'system'; body: string }[],
): { challenge_id: string; kind: 'system'; body: string }[] {
    const groups = new Map<string, typeof messages>();
    for (const msg of messages) {
        const parts = msg.body.split('|');
        const groupKey = `${msg.challenge_id}|${parts[2] ?? ''}`;
        const list = groups.get(groupKey) ?? [];
        list.push(msg);
        groups.set(groupKey, list);
    }

    const out: typeof messages = [];
    for (const [groupKey, list] of groups) {
        const anyFail = list.some(m => m.body.split('|')[1] === 'fail');
        if (!anyFail && list.length > 1) {
            const [challengeId, day] = groupKey.split('|');
            out.push({ challenge_id: challengeId, kind: 'system', body: `#day|all|${day}|` });
        } else {
            out.push(...list);
        }
    }
    return out;
}

/** "Did you make it today?" for members with no data we could evaluate. */
async function sendSelfReportPushes(
    service: SupabaseClient,
    targets: { userId: string; challengeName: string; dayNo: number }[],
): Promise<number> {
    if (targets.length === 0) return 0;

    const userIds = [...new Set(targets.map(t => t.userId))];

    const { data: tokenRows } = await service
        .from('push_tokens')
        .select('user_id, token')
        .in('user_id', userIds);
    const tokensByUser = groupBy((tokenRows ?? []) as { user_id: string; token: string }[], r => r.user_id);
    if (tokensByUser.size === 0) return 0;

    const { data: profileRows } = await service
        .from('profiles')
        .select('id, language')
        .in('id', userIds);
    const langByUser = new Map<string, string>();
    for (const row of (profileRows ?? []) as { id: string; language: string | null }[]) {
        langByUser.set(row.id, row.language ?? 'en');
    }

    const messages: ExpoPushMessage[] = [];
    // One push per user per run, even if they are in several challenges: three
    // "did you make it?" notifications in a row is nagging, not a nudge.
    const seen = new Set<string>();
    for (const target of targets) {
        if (seen.has(target.userId)) continue;
        seen.add(target.userId);
        const tokens = tokensByUser.get(target.userId);
        if (!tokens?.length) continue;
        const lang = langByUser.get(target.userId) ?? 'en';
        const copy = SELF_REPORT_COPY[lang] ?? SELF_REPORT_COPY.en;
        const vars = { name: target.challengeName, day: String(target.dayNo) };
        for (const { token } of tokens) {
            messages.push({
                to: token,
                sound: 'default',
                title: interpolate(copy.title, vars),
                body: interpolate(copy.body, vars),
                data: { type: 'challenge_self_report', target: '/challenges' },
            });
        }
    }

    if (messages.length === 0) return 0;
    const result = await sendPushAndReconcile(service, messages, 'challenge-daily-eval');
    return result.okCount;
}
