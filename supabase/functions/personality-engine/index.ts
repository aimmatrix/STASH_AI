// supabase/functions/personality-engine/index.ts
//
// Computes + persists each user's financial PERSONALITY (Phase 1: understanding).
// Three invocation modes:
//   1. Cron (Bearer PERSONALITY_CRON_SECRET, daily) → recompute for every active
//      Pro user. See 20260622000002_personality_engine_cron.sql.
//   2. Client (authenticated JWT) → recompute the caller's own profile on demand
//      (Pro-gated via requireProUser). Used when the user opens the
//      "Money Personality" card and no/stale row exists.
//   3. Score preview (authenticated JWT) → return only the headline Money Form
//      score. The result is cached for a day; all breakdown data stays Pro-only.
//
// All heavy lifting lives in the pure, unit-tested _shared/personality.ts. This
// file is just data plumbing: fetch → buildPersonality → upsert.

import {
    AuthError,
    authErrorResponse,
    requireAuthenticatedUser,
    requireProUser,
} from '../_shared/auth.ts';
import { assertCronAuth } from '../_shared/cronAuth.ts';
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { sendPushAndReconcile } from '../_shared/expoPush.ts';
import { buildPersonality, type RawTxn } from '../_shared/personality.ts';
import {
    currentMonthSpendByCategory,
    detectDrift,
    driftPeriodKey,
    monthElapsedFraction,
} from '../_shared/drift.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

// How far back we read transactions to learn the baseline (covers a 3 complete
// month window + the current partial month with headroom).
const LOOKBACK_DAYS = 130;
const MAX_TXNS = 6000;
const MAX_CRON_USERS = 1000;
const SCORE_PREVIEW_CACHE_MS = 24 * 60 * 60 * 1000;

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

function json(body: unknown, status: number, req?: Request): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
}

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

/* ── Expo push (drift alerts, cron-only) ─────────────────────────────────── */

interface ExpoPushMessage {
    to: string;
    sound: 'default';
    title: string;
    body: string;
    data: Record<string, unknown>;
}

function severityRank(s: string): number {
    return s === 'high' ? 3 : s === 'watch' ? 2 : 1;
}

/**
 * Cron-only: if the user has a fresh, material UP-drift this period and hasn't
 * opted out / has a device token, send ONE "your spending shifted" push and
 * flip the period's new up-drifts to 'notified' (the dedupe). Best-effort:
 * leaves status 'new' on failure so the next run retries.
 */
async function maybeSendDriftPush(
    service: SupabaseClient,
    userId: string,
    periodKey: string,
): Promise<void> {
    const { data: pref } = await service
        .from('user_notification_prefs')
        .select('notify_personality_drift')
        .eq('user_id', userId)
        .maybeSingle();
    if (pref && (pref as { notify_personality_drift?: boolean }).notify_personality_drift === false) return;

    const { data: events } = await service
        .from('personality_drift_events')
        .select('id, category, severity, message')
        .eq('user_id', userId)
        .eq('period_key', periodKey)
        .eq('status', 'new')
        .eq('direction', 'up')
        .in('severity', ['watch', 'high']);
    const list = (events ?? []) as { id: string; category: string; severity: string; message: string | null }[];
    if (list.length === 0) return;

    const { data: tokRows } = await service.from('push_tokens').select('token').eq('user_id', userId);
    const tokens = ((tokRows ?? []) as { token: string }[]).map((r) => r.token).filter(Boolean);
    if (tokens.length === 0) return; // no device yet — keep 'new', still shown in-app

    list.sort((a, b) => severityRank(b.severity) - severityRank(a.severity));
    const top = list[0];
    const title = list.length > 1 ? '📊 Your spending shifted' : '📊 Heads up on your spending';
    const body = top.message ?? `Your ${top.category} spending is running above your usual this month.`;
    const messages: ExpoPushMessage[] = tokens.map((t) => ({
        to: t,
        sound: 'default',
        title,
        body,
        data: { type: 'personality_drift', drift_id: top.id, aspect: top.category, target: 'money-personality' },
    }));

    try {
        const result = await sendPushAndReconcile(service, messages, 'personality-engine');
        if (result.okCount === 0) {
            // Nothing accepted (all dead tokens / ticket errors): leave status
            // 'new' so the next run retries instead of burning the dedupe.
            console.error(`[personality-engine] drift push: no ticket accepted (${result.deadTokens.length} dead token(s))`);
            return;
        }
        await service
            .from('personality_drift_events')
            .update({ status: 'notified', notified_at: new Date().toISOString() })
            .in('id', list.map((e) => e.id));
    } catch (e) {
        console.error('[personality-engine] drift push failed:', e instanceof Error ? e.message : e);
    }
}

/** Cron requests authenticate with the dedicated cron secret, not a user JWT. */
function isCronRequest(req: Request): boolean {
    return assertCronAuth(req, 'PERSONALITY_CRON_SECRET') === null;
}

interface ProfileRow {
    id: string;
    monthly_income: number | null;
    pay_day: number | null;
    currency_symbol: string | null;
    language: string | null;
}

/**
 * Compute + persist one user's personality. `service` MUST be a service-role
 * client (bypasses RLS) since financial_personality / spending_baselines have
 * no client-write policy.
 */
async function refreshForUser(
    service: SupabaseClient,
    userId: string,
    profile?: ProfileRow | null,
    opts?: { sendPush?: boolean },
): Promise<{ personality: Record<string, unknown>; baselines: Record<string, unknown>[]; drift: unknown[] }> {
    const sinceIso = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000).toISOString();

    // Profile context (may be passed in by the cron batch to save a round-trip).
    let prof = profile ?? null;
    if (!prof) {
        const { data } = await service
            .from('profiles')
            .select('id, monthly_income, pay_day, currency_symbol, language')
            .eq('id', userId)
            .maybeSingle();
        prof = (data as ProfileRow | null) ?? null;
    }

    const { data: txRows, error: txErr } = await service
        .from('transactions')
        .select('amount, category, merchant, created_at')
        .eq('user_id', userId)
        .gte('created_at', sinceIso)
        .order('created_at', { ascending: false })
        .limit(MAX_TXNS);
    if (txErr) throw new Error(`transactions read failed: ${txErr.message}`);

    // Impulse signal — best-effort; never block the compute if the table/shape
    // differs.
    let impulseFlagCount30d = 0;
    try {
        const since30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
        const { count } = await service
            .from('solon_flags')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', userId)
            .gte('created_at', since30);
        impulseFlagCount30d = count ?? 0;
    } catch (_e) {
        impulseFlagCount30d = 0;
    }

    const result = buildPersonality({
        transactions: (txRows ?? []) as RawTxn[],
        monthlyIncome: prof?.monthly_income ?? 0,
        payDay: prof?.pay_day ?? null,
        impulseFlagCount30d,
        currencySymbol: prof?.currency_symbol ?? '$',
        now: new Date().toISOString(),
    });

    const nowIso = new Date().toISOString();

    const personalityRow = {
        user_id: userId,
        archetype: result.archetype,
        archetype_confidence: result.archetype_confidence,
        money_form_score: result.money_form_score,
        money_form_components: result.money_form_components,
        summary: result.summary,
        top_category: result.top_category,
        top_category_monthly: result.top_category_monthly,
        savings_rate: result.savings_rate,
        savings_discipline: result.savings_discipline,
        income_volatility: result.income_volatility,
        overspend_triggers: result.overspend_triggers,
        traits: result.traits,
        data_points: result.data_points,
        months_observed: result.months_observed,
        currency_symbol: prof?.currency_symbol ?? '$',
        computed_at: nowIso,
        updated_at: nowIso,
    };

    const { error: upErr } = await service
        .from('financial_personality')
        .upsert(personalityRow, { onConflict: 'user_id' });
    if (upErr) throw new Error(`personality upsert failed: ${upErr.message}`);

    // Replace baselines (delete + insert is simplest and keeps stale categories
    // from lingering).
    await service.from('spending_baselines').delete().eq('user_id', userId);
    const baselineRows = result.baselines.map((b) => ({
        user_id: userId,
        category: b.category,
        mean_monthly: b.mean_monthly,
        stddev_monthly: b.stddev_monthly,
        last_month_amount: b.last_month_amount,
        sample_count: b.sample_count,
        trend: b.trend,
        trend_pct: b.trend_pct,
        computed_at: nowIso,
    }));
    if (baselineRows.length > 0) {
        const { error: blErr } = await service.from('spending_baselines').insert(baselineRows);
        if (blErr) throw new Error(`baselines insert failed: ${blErr.message}`);
    }

    // ── Drift detection (Phase 2): diff the current month vs the baselines. ──
    const periodKey = driftPeriodKey(nowIso);
    const findings = detectDrift({
        baselines: result.baselines,
        currentByCategory: currentMonthSpendByCategory((txRows ?? []) as RawTxn[], nowIso),
        periodFraction: monthElapsedFraction(nowIso),
        currencySymbol: prof?.currency_symbol ?? '$',
    });

    if (findings.length > 0) {
        // status OMITTED on purpose: INSERT uses the table default 'new'; on
        // conflict the UPDATE touches only the metric columns, preserving an
        // existing notified/seen/dismissed status (so we never re-push).
        const driftRows = findings.map((f) => ({
            user_id: userId,
            category: f.category,
            period_key: periodKey,
            direction: f.direction,
            severity: f.severity,
            baseline_monthly: f.baseline_monthly,
            projected_monthly: f.projected_monthly,
            current_to_date: f.current_to_date,
            pct_change: f.pct_change,
            message: f.message,
            updated_at: nowIso,
        }));
        const { error: dErr } = await service
            .from('personality_drift_events')
            .upsert(driftRows, { onConflict: 'user_id,category,period_key' });
        if (dErr) console.error('[personality-engine] drift upsert failed:', dErr.message);
    }

    // Clear this-period drifts that have RESOLVED (no longer in findings) and
    // that the user hasn't engaged with yet, so the in-app surface stays current.
    const activeCats = new Set(findings.map((f) => f.category));
    const { data: existingDrift } = await service
        .from('personality_drift_events')
        .select('id, category')
        .eq('user_id', userId)
        .eq('period_key', periodKey)
        .in('status', ['new', 'notified']);
    const staleIds = ((existingDrift ?? []) as { id: string; category: string }[])
        .filter((e) => !activeCats.has(e.category))
        .map((e) => e.id);
    if (staleIds.length > 0) {
        await service.from('personality_drift_events').delete().in('id', staleIds);
    }

    if (opts?.sendPush) {
        await maybeSendDriftPush(service, userId, periodKey);
    }

    return { personality: personalityRow, baselines: baselineRows, drift: findings };
}

async function runNightlyBatch(service: SupabaseClient): Promise<{ processed: number; errors: number }> {
    const { data: users, error } = await service
        .from('profiles')
        .select('id, monthly_income, pay_day, currency_symbol, language')
        .eq('is_pro', true)
        .limit(MAX_CRON_USERS);
    if (error) throw new Error(`pro-user fetch failed: ${error.message}`);

    let processed = 0;
    let errors = 0;
    for (const u of (users ?? []) as ProfileRow[]) {
        try {
            await refreshForUser(service, u.id, u, { sendPush: true });
            processed += 1;
        } catch (e) {
            errors += 1;
            console.error(`[personality-engine] user ${u.id} failed:`, e instanceof Error ? e.message : e);
        }
    }
    return { processed, errors };
}

async function scorePreviewForUser(
    service: SupabaseClient,
    userId: string,
): Promise<{ money_form_score: number | null }> {
    const { data: cached, error } = await service
        .from('financial_personality')
        .select('money_form_score, computed_at')
        .eq('user_id', userId)
        .maybeSingle();
    if (error) throw new Error(`score preview read failed: ${error.message}`);

    const computedAt = cached?.computed_at ? Date.parse(String(cached.computed_at)) : Number.NaN;
    const cacheIsFresh = Number.isFinite(computedAt)
        && Date.now() - computedAt >= 0
        && Date.now() - computedAt < SCORE_PREVIEW_CACHE_MS;

    if (cached && cacheIsFresh) {
        return {
            money_form_score: cached.money_form_score == null
                ? null
                : Math.round(Number(cached.money_form_score)),
        };
    }

    const refreshed = await refreshForUser(service, userId);
    const rawScore = refreshed.personality.money_form_score;
    return {
        money_form_score: rawScore == null ? null : Math.round(Number(rawScore)),
    };
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    try {
        if (isCronRequest(req)) {
            const service = createServiceClient();
            const summary = await runNightlyBatch(service);
            return json({ ok: true, ...summary }, 200, req);
        }

        const body = await req.json().catch(() => ({})) as { mode?: unknown };
        if (body.mode === 'score_preview') {
            const ctx = await requireAuthenticatedUser(req);
            const preview = await scorePreviewForUser(ctx.serviceClient, ctx.user.id);
            return json(preview, 200, req);
        }

        // Client mode — Pro-gated, refresh only the caller.
        const ctx = await requireProUser(req);
        const out = await refreshForUser(ctx.serviceClient, ctx.user.id);
        return json(out, 200, req);
    } catch (err) {
        if (err instanceof AuthError) {
            if (err.status === 402) {
                return json(
                    {
                        error: 'Your Money Personality is a Pro feature. Upgrade to Stash Pro to unlock it.',
                        code: 'pro_required',
                    },
                    402,
                    req,
                );
            }
            return authErrorResponse(err, cors);
        }
        console.error('[personality-engine]', err instanceof Error ? err.message : err);
        return json({ error: err instanceof Error ? err.message : 'Internal error' }, 500, req);
    }
});
