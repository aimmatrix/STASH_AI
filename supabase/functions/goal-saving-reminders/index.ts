// supabase/functions/goal-saving-reminders/index.ts
//
// Hourly cron: one phone reminder per user per LOCAL day to record a planned saving.
//
// WHAT IT SENDS. For every active goal plan that is due today in the user's own calendar
// (weekly / fortnightly / monthly from first_due_date; when_paid only on a known payday),
// bundles ALL due goals into ONE push: "Time to record your savings". The lock screen shows
// no goal names and no amounts. Data: { type: 'goal_saving_reminder', goalIds, periodKey }.
// A tap opens review in the app; it never records money.
//
// SCOPE (v1). Personal AND shared goals: a plan is the user's own commitment either way.
// For a shared goal the user must still own it or still be a contributor (membership loss
// stops the reminder). The recorded-already check reads only the user's own contributions.
//
// SHIPPED DORMANT. GOAL_SAVING_REMINDERS_ENABLED must be exactly 'true'. Anything else
// (unset included) makes every invocation a no-op returning 200 { skipped: 'flag_off' }, so
// the client can introduce reminders visibly before the first push goes out.
//
// THE CRON RUNS HOURLY (5 * * * *), so two guards keep it to one push a day:
//   - HOUR GATE: a user is only considered in the run that lands in their local 09:00-09:59
//     (profiles.timezone; none or invalid = Europe/London).
//   - CLAIM: goal_reminder_deliveries has UNIQUE (user_id, period_key) with period_key = the
//     user's local date. The row is claimed with INSERT ... ON CONFLICT DO NOTHING BEFORE any
//     send, and only a successful claim sends. Afterwards the row becomes sent / failed /
//     uncertain. Nothing ever resends a claimed, failed or uncertain row: Expo gives no
//     exactly-once guarantee, so a lost response is recorded as uncertain and left alone.
//     If the log table or a column is missing the function sends NOTHING (fail closed).
//
// ACCESS. A reminder promises a one-tap record, so an account the access pilot would refuse
// (no entitlement, enforced) gets no reminder. Everyone else is unaffected. If that check
// fails the job carries on: the database still refuses the write itself.
//
// Auth: Authorization: Bearer <cron_bearer('goal-saving-reminders')>, via assertCronAuth.
// Deploy with verify_jwt=false (declared in supabase/config.toml, like every cron function).

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { enforcedUsers } from '../_shared/accessGate.ts';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { sendPushAndReconcile, type ExpoPushMessage } from '../_shared/expoPush.ts';
import {
    bundleDueGoals,
    buildReminderPayload,
    classifySendOutcome,
    CONTRIBUTION_LOOKBACK_DAYS,
    goalReminderCopy,
    isGoalReminderHour,
    isPaydayToday,
    isPeriodRecorded,
    localClock,
    precheckPlan,
    resolveTimeZone,
    type ContributionRow,
    type DeliveryStatus,
    type GoalInput,
    type PaydayProfile,
    type PlanInput,
} from '../_shared/goalSavingReminders.ts';

const FN_NAME = 'goal-saving-reminders';
/** Cap on plans read per run: a runaway table must not time the function out. */
const MAX_PLANS_PER_RUN = 20000;
/** Cap on pushes per run. */
const MAX_USERS_PER_RUN = 1000;
const PAGE_SIZE = 1000;
const IN_CHUNK = 100;
const DAY_MS = 24 * 60 * 60 * 1000;

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    return {
        'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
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

const errMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));

function isMissingSchema(err: { code?: string; message?: string } | null): boolean {
    if (!err) return false;
    if (err.code === '42P01' || err.code === '42703' || err.code === 'PGRST204' || err.code === 'PGRST205') return true;
    const msg = (err.message ?? '').toLowerCase();
    return msg.includes('does not exist') || msg.includes('schema cache');
}

class SchemaMissing extends Error {}

function chunk<T>(items: T[], size: number): T[][] {
    const out: T[][] = [];
    for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
    return out;
}

type PageResult<T> = PromiseLike<{ data: T[] | null; error: { code?: string; message: string } | null }>;

/** PostgREST caps a response at 1000 rows; read every page so no row is silently dropped. */
async function fetchAllPages<T>(label: string, build: (from: number, to: number) => PageResult<T>, maxRows = Infinity): Promise<T[]> {
    const rows: T[] = [];
    for (let from = 0; from < maxRows; from += PAGE_SIZE) {
        const { data, error } = await build(from, from + PAGE_SIZE - 1);
        if (error) {
            if (isMissingSchema(error)) throw new SchemaMissing(`${label}: ${error.message}`);
            throw new Error(`${label} fetch failed: ${error.message}`);
        }
        const page = data ?? [];
        rows.push(...page);
        if (page.length < PAGE_SIZE) break;
    }
    return rows;
}

/** Read an .in() filter in chunks, each fully paged. */
async function fetchInChunks<T>(
    label: string,
    ids: string[],
    build: (idChunk: string[], from: number, to: number) => PageResult<T>,
): Promise<T[]> {
    const rows: T[] = [];
    for (const idChunk of chunk(ids, IN_CHUNK)) {
        rows.push(...await fetchAllPages<T>(label, (from, to) => build(idChunk, from, to)));
    }
    return rows;
}

interface PlanRow extends PlanInput {
    id: string;
    goal_id: string;
    user_id: string;
}
interface GoalRow extends GoalInput {
    id: string;
    user_id: string;
}
interface ProfileRow extends PaydayProfile {
    id: string;
    language: string | null;
    timezone: string | null;
}
interface ContributionFetchRow extends ContributionRow {
    goal_id: string;
    contributor_id: string;
    withdrawn_amount: number | string | null;
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

    const authFailure = await assertCronAuth(req, 'GOAL_SAVING_REMINDERS_CRON_SECRET', FN_NAME);
    if (authFailure) return authFailure;

    // Dormant switch. Checked AFTER auth so an unauthorised caller cannot probe it.
    if (Deno.env.get('GOAL_SAVING_REMINDERS_ENABLED') !== 'true') {
        return json({ ok: true, skipped: 'flag_off', sent: 0 }, 200, req);
    }

    try {
        const service = createServiceClient();
        const now = new Date();
        const summary = { ok: true, plans: 0, users_in_window: 0, no_access: 0, due_users: 0, claimed: 0, sent: 0, failed: 0, uncertain: 0, duplicates: 0 };

        // 1. Candidate plans: active, reminders on, push on. Each later rule re-checks.
        const plans = await fetchAllPages<PlanRow>('goal_plans', (from, to) =>
            service
                .from('goal_plans')
                .select('id, goal_id, user_id, amount, cadence, first_due_date, snoozed_until, status, reminders, push_reminders, accepted_at')
                .eq('status', 'active')
                .neq('reminders', 'off')
                .eq('push_reminders', true)
                .order('id')
                .range(from, to), MAX_PLANS_PER_RUN);
        summary.plans = plans.length;
        if (plans.length === 0) return json(summary, 200, req);

        const userIds = [...new Set(plans.map((p) => p.user_id))];

        // 2. Profiles: language, timezone and the pay settings that define "payday".
        const profiles = await fetchInChunks<ProfileRow>('profiles', userIds, (ids, from, to) =>
            service
                .from('profiles')
                .select('id, language, timezone, next_payday, pay_day, pay_frequency, working_days_only')
                .in('id', ids)
                .order('id')
                .range(from, to));
        const profileById = new Map(profiles.map((p) => [p.id, p]));

        // 3. HOUR GATE first: only users whose local clock is 09:xx right now go further.
        const windowUsers = new Map<string, { tz: string; todayKey: string }>();
        for (const userId of userIds) {
            const tz = resolveTimeZone(profileById.get(userId)?.timezone);
            if (!isGoalReminderHour(now, tz)) continue;
            const clock = localClock(now, tz);
            if (clock) windowUsers.set(userId, { tz, todayKey: clock.dateKey });
        }
        summary.users_in_window = windowUsers.size;
        if (windowUsers.size === 0) return json(summary, 200, req);

        // 4. Master switch. A missing prefs row means "on". Fail closed if the column is missing.
        const prefRows = await fetchInChunks<{ user_id: string; notify_goal_reminders: boolean | null }>(
            'user_notification_prefs',
            [...windowUsers.keys()],
            (ids, from, to) =>
                service
                    .from('user_notification_prefs')
                    .select('user_id, notify_goal_reminders')
                    .in('user_id', ids)
                    .order('user_id')
                    .range(from, to),
        );
        for (const row of prefRows) {
            if (row.notify_goal_reminders === false) windowUsers.delete(row.user_id);
        }

        // 5. Push tokens: no token, no work.
        const tokenRows = await fetchInChunks<{ user_id: string; token: string }>(
            'push_tokens',
            [...windowUsers.keys()],
            (ids, from, to) =>
                service.from('push_tokens').select('user_id, token').in('user_id', ids).order('id').range(from, to),
        );
        const tokensByUser = new Map<string, string[]>();
        for (const row of tokenRows) {
            const list = tokensByUser.get(row.user_id) ?? [];
            list.push(row.token);
            tokensByUser.set(row.user_id, list);
        }
        for (const userId of [...windowUsers.keys()]) {
            if (!tokensByUser.get(userId)?.length) windowUsers.delete(userId);
        }

        // 5b. Access: never promise a record the database would refuse.
        const refusedUsers = await enforcedUsers(service, [...windowUsers.keys()]);
        for (const userId of refusedUsers) {
            if (windowUsers.delete(userId)) summary.no_access += 1;
        }

        const windowPlans = plans.filter((p) => windowUsers.has(p.user_id));
        if (windowPlans.length === 0) return json(summary, 200, req);

        // 6. Goals (archived / complete) and membership (shared goals).
        const goalIds = [...new Set(windowPlans.map((p) => p.goal_id))];
        const goals = await fetchInChunks<GoalRow>('goals', goalIds, (ids, from, to) =>
            service
                .from('goals')
                .select('id, user_id, archived_at, completed_at, current_amount, target_amount')
                .in('id', ids)
                .order('id')
                .range(from, to));
        const goalById = new Map(goals.map((g) => [g.id, g]));

        const contributors = await fetchInChunks<{ goal_id: string; user_id: string }>('goal_contributors', goalIds, (ids, from, to) =>
            service.from('goal_contributors').select('goal_id, user_id').in('goal_id', ids).order('goal_id').order('user_id').range(from, to));
        const contributorKeys = new Set(contributors.map((c) => `${c.goal_id}:${c.user_id}`));

        // 7. Eligibility without contribution history -> the plans that are due today.
        interface DuePlan { plan: PlanRow; periodStartKey: string }
        const duePlans: DuePlan[] = [];
        for (const plan of windowPlans) {
            const ctx = windowUsers.get(plan.user_id);
            if (!ctx) continue;
            const goal = goalById.get(plan.goal_id) ?? null;
            const isMember = !!goal && (goal.user_id === plan.user_id || contributorKeys.has(`${plan.goal_id}:${plan.user_id}`));
            const paydayToday = plan.cadence === 'when_paid'
                ? isPaydayToday(profileById.get(plan.user_id), ctx.todayKey, ctx.tz)
                : false;
            const pre = precheckPlan({
                plan: { ...plan, amount: Number(plan.amount) },
                goal,
                isMember,
                todayKey: ctx.todayKey,
                paydayToday,
                tz: ctx.tz,
            });
            if (pre.ok) duePlans.push({ plan, periodStartKey: pre.periodStartKey });
        }
        if (duePlans.length === 0) return json(summary, 200, req);

        // 8. Suppress plans whose period already has at least the planned amount recorded.
        const dueGoalIds = [...new Set(duePlans.map((d) => d.plan.goal_id))];
        const since = new Date(now.getTime() - CONTRIBUTION_LOOKBACK_DAYS * DAY_MS).toISOString();
        const contributionRows = await fetchInChunks<ContributionFetchRow>('goal_contributions', dueGoalIds, (ids, from, to) =>
            service
                .from('goal_contributions')
                .select('goal_id, contributor_id, amount, withdrawn_amount, created_at')
                .in('goal_id', ids)
                .gt('amount', 0)
                .gte('created_at', since)
                .order('created_at')
                .order('id')
                .range(from, to));
        const contributionsByKey = new Map<string, ContributionRow[]>();
        for (const row of contributionRows) {
            const key = `${row.goal_id}:${row.contributor_id}`;
            const list = contributionsByKey.get(key) ?? [];
            list.push({ amount: Number(row.amount) - (Number(row.withdrawn_amount) || 0), created_at: row.created_at });
            contributionsByKey.set(key, list);
        }

        const dueGoalsByUser = new Map<string, string[]>();
        for (const { plan, periodStartKey } of duePlans) {
            const ctx = windowUsers.get(plan.user_id);
            if (!ctx) continue;
            const recorded = isPeriodRecorded({
                planAmount: Number(plan.amount),
                contributions: contributionsByKey.get(`${plan.goal_id}:${plan.user_id}`) ?? [],
                periodStartKey,
                todayKey: ctx.todayKey,
                tz: ctx.tz,
            });
            if (recorded) continue;
            const list = dueGoalsByUser.get(plan.user_id) ?? [];
            list.push(plan.goal_id);
            dueGoalsByUser.set(plan.user_id, list);
        }
        summary.due_users = dueGoalsByUser.size;

        // 9. One bundle per user: claim (user, local date), send, record the outcome.
        let processed = 0;
        for (const [userId, dueGoalIdsForUser] of dueGoalsByUser) {
            if (processed >= MAX_USERS_PER_RUN) {
                // This hour is their only window today, so being over the cap means a missed
                // reminder. Say so loudly rather than dropping it quietly.
                console.warn(`[${FN_NAME}] over MAX_USERS_PER_RUN: ${dueGoalsByUser.size - processed} users not reminded this run`);
                break;
            }
            const ctx = windowUsers.get(userId);
            const bundle = bundleDueGoals(dueGoalIdsForUser);
            if (!ctx || !bundle) continue;
            processed += 1;

            // CLAIM first. ON CONFLICT DO NOTHING: an empty result means a row for this
            // (user, local date) already exists (an earlier run, a retry, an overlap) and
            // whatever state it is in, we send nothing.
            const { data: claim, error: claimErr } = await service
                .from('goal_reminder_deliveries')
                .upsert(
                    { user_id: userId, period_key: ctx.todayKey, goal_ids: bundle.goalIds, status: 'claimed' },
                    { onConflict: 'user_id,period_key', ignoreDuplicates: true },
                )
                .select('id');
            if (claimErr) {
                if (isMissingSchema(claimErr)) return json({ ok: true, skipped: 'schema', sent: 0 }, 200, req);
                console.error(`[${FN_NAME}] claim failed:`, claimErr.message);
                continue; // could not claim: do not send
            }
            const claimId = (claim as { id: string }[] | null)?.[0]?.id;
            if (!claimId) {
                summary.duplicates += 1;
                continue;
            }
            summary.claimed += 1;

            const copy = goalReminderCopy(profileById.get(userId)?.language, bundle.count);
            const data = buildReminderPayload(bundle.goalIds, ctx.todayKey);
            const messages: ExpoPushMessage[] = (tokensByUser.get(userId) ?? []).map((token) => ({
                to: token,
                sound: 'default',
                title: copy.title,
                body: copy.body,
                data: { ...data },
            }));

            let status: DeliveryStatus;
            try {
                const result = await sendPushAndReconcile(service, messages, FN_NAME);
                status = classifySendOutcome({ threw: false, okCount: result.okCount, errorCount: result.errorCount });
            } catch (err) {
                console.error(`[${FN_NAME}] send threw:`, errMessage(err));
                status = classifySendOutcome({ threw: true, okCount: 0, errorCount: 0 });
            }
            summary[status] += 1;

            // Best effort. If this update fails the row stays 'claimed', which also blocks a
            // resend, so the worst case is a log that says "claimed" instead of "sent".
            const { error: updateErr } = await service
                .from('goal_reminder_deliveries')
                .update({ status, updated_at: new Date().toISOString() })
                .eq('id', claimId);
            if (updateErr) console.error(`[${FN_NAME}] status update failed:`, updateErr.message);
        }

        return json(summary, 200, req);
    } catch (err) {
        if (err instanceof SchemaMissing) {
            console.error(`[${FN_NAME}] schema missing, sent nothing:`, err.message);
            return json({ ok: true, skipped: 'schema', sent: 0 }, 200, req);
        }
        console.error(`[${FN_NAME}] failed:`, errMessage(err));
        return json({ error: errMessage(err) }, 500, req);
    }
});
