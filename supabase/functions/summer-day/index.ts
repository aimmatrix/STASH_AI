// supabase/functions/summer-day/index.ts
//
// Summer Challenge — today's state, lazily generated.
//
// POST {}                          → today: budget + tasks + points + redos
// POST {action:'claim', task_id}   → claim an `action` task (no photo; verified
//                                    against the caller's own app data)
//
// Generation is LAZY: the first call after London midnight creates the
// summer_days row and the day's tasks. The budget spin is deterministic
// (hash(user|day) → point in the configured band), so whichever request wins
// the day-row INSERT race, the budget is identical; the insert winner is also
// the task-generation lock. Daily safe-to-spend comes from `cashflow-summary`
// invoked with the CALLER'S OWN JWT (ungated 2026-08-15 — free users get real
// budgets); any failure there degrades to a free-day (£0, free tasks only),
// never an error — the budget must never hard-fail the feature.
//
// Scoring writes (claims) go through the summer_submit_award RPC so caps and
// idempotency live in one transaction. Clients never write scores.

import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';
import {
    addDaysToKey,
    isWithinSeason,
    londonDayKey,
    londonDayStartIso,
    parseSummerConfig,
    seasonWeekNumber,
    spinBudgetMinor,
    squadSpecialFor,
    staticFallbackSquadTasks,
    staticFallbackTasks,
    validateGeneratedTasks,
    weekKeyFor,
    type GeneratedTask,
    type SummerConfig,
} from '../_shared/summerLogic.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    // Legacy host — kept so links already shared keep resolving.
    'https://stash.astraai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

// Pinned Gemini models retire silently — always the -latest alias.
const GEMINI_MODEL = 'gemini-flash-latest';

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

interface RequestBody {
    action?: 'today' | 'claim';
    task_id?: string;
}

// ── Safe-to-spend via cashflow-summary (caller's JWT) ────────────────────────

async function fetchDailyStsMinor(req: Request): Promise<number | null> {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const auth = req.headers.get('Authorization');
    if (!supabaseUrl || !anonKey || !auth) return null;
    try {
        const res = await fetch(`${supabaseUrl}/functions/v1/cashflow-summary`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: auth,
                apikey: anonKey,
            },
            body: JSON.stringify({}),
        });
        if (!res.ok) {
            console.error(`[summer-day] cashflow-summary ${res.status}`);
            return null;
        }
        const data = await res.json();
        const sts = data?.safeToSpendPerDayMinor;
        return typeof sts === 'number' && Number.isFinite(sts) ? sts : null;
    } catch (err) {
        console.error('[summer-day] cashflow-summary fetch failed:', err instanceof Error ? err.message : String(err));
        return null;
    }
}

// ── Gemini task generation (static fallback on ANY failure) ──────────────────

// Squad prompt: budget-FREE by contract (member budgets are private — a shared
// task must never encode one) and photo/selfie only (claims check personal app
// data, wrong for shared tasks).
function buildSquadTaskPrompt(cfg: SummerConfig, weekNo: number, dailyMax: number): string {
    return [
        'You generate daily coordination tasks for a SQUAD (2-4 friends) in a money-saving summer competition.',
        `Season week ${weekNo} of 5. Every member completes each task individually and submits their own photo.`,
        `Return STRICT JSON only: an array of exactly ${cfg.tasksPerDay} tasks, each`,
        '{"title": string (imperative, fun, ≤90 chars), "emoji": one emoji, "kind": "photo"|"selfie",',
        ' "difficulty": 1|2|3, "max_points": int, "area_hint": short string or null,',
        ' "band_lo_minor": null, "band_hi_minor": null, "rule": null}.',
        'Rules:',
        `- max_points across the array must sum to ${dailyMax}.`,
        '- Every task must be FREE — no spending, no purchases, band fields always null.',
        '- Tasks should feel coordinated (same theme for the squad) but each member can do them alone in their own town.',
        '- kind "selfie": the member must be in frame. kind "photo": a scene/object shot.',
        '- Doable in a UK town on an ordinary day, outdoors-leaning, safe, verifiable from a single photo.',
        '- No tasks involving strangers, alcohol, driving, or anything unsafe.',
        'JSON array only. No markdown, no commentary.',
    ].join('\n');
}

function buildTaskPrompt(
    cfg: SummerConfig,
    budgetMinor: number,
    currency: string,
    weekNo: number,
    dailyMax: number,
): string {
    const budget = budgetMinor > 0
        ? `${(budgetMinor / 100).toFixed(2)} ${currency} (minor units: ${budgetMinor})`
        : 'ZERO — free day, no spending tasks allowed';
    return [
        'You generate daily challenge tasks for a money-saving summer competition in a personal-finance app.',
        `Today's private challenge budget: ${budget}. Season week ${weekNo} of 5.`,
        `Return STRICT JSON only: an array of exactly ${cfg.tasksPerDay} tasks, each`,
        '{"title": string (imperative, fun, ≤90 chars), "emoji": one emoji, "kind": "photo"|"selfie"|"action",',
        ' "difficulty": 1|2|3, "max_points": int, "area_hint": short string or null,',
        ' "band_lo_minor": int|null, "band_hi_minor": int|null, "rule": {"type":"txn_count","min":int}|null}.',
        'Rules:',
        `- max_points across the array must sum to ${dailyMax}.`,
        '- kind "photo": verifiable with one photo of a scene/object. kind "selfie": the participant must be in frame.',
        '- kind "action": in-app behaviour only (logging transactions); set rule.txn_count.min 3-5 and band_* null.',
        budgetMinor > 0
            ? `- 1-2 tasks may involve spending WITHIN the budget: set band_lo_minor/band_hi_minor ≤ ${budgetMinor}. The rest are free.`
            : '- Every task must be free: band_lo_minor and band_hi_minor must be null.',
        '- Tasks must be doable in a UK town on an ordinary day, outdoors-leaning, safe, and verifiable from a single photo.',
        '- No tasks involving strangers, alcohol, driving, or anything unsafe.',
        'JSON array only. No markdown, no commentary.',
    ].join('\n');
}

async function generateTasksWithGemini(
    cfg: SummerConfig,
    budgetMinor: number,
    currency: string,
    weekNo: number,
    dailyMax: number,
    mode: 'solo' | 'squad' = 'solo',
): Promise<GeneratedTask[] | null> {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) return null;
    try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
        const prompt = mode === 'squad'
            ? buildSquadTaskPrompt(cfg, weekNo, dailyMax)
            : buildTaskPrompt(cfg, budgetMinor, currency, weekNo, dailyMax);
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{
                    role: 'user',
                    parts: [{ text: prompt }],
                }],
                generationConfig: {
                    temperature: 0.9,
                    // flash JSON gotcha: thinking off + generous cap, or the
                    // budget is burned reasoning and the JSON never arrives.
                    thinkingConfig: { thinkingBudget: 0 },
                    maxOutputTokens: 2048,
                    responseMimeType: 'application/json',
                },
            }),
        });
        if (!res.ok) {
            console.error(`[summer-day] gemini http ${res.status}`);
            return null;
        }
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        const parsed = JSON.parse(text);
        return validateGeneratedTasks(parsed, cfg, dailyMax, budgetMinor, mode);
    } catch (err) {
        console.error('[summer-day] gemini task-gen failed:', err instanceof Error ? err.message : String(err));
        return null;
    }
}

// ── Day assembly ─────────────────────────────────────────────────────────────

interface DayRow {
    user_id: string;
    day_key: string;
    budget_minor: number;
    spent_logged_minor: number;
    redos_used: number;
    generated_at: string;
}

// deno-lint-ignore no-explicit-any
type ServiceClient = any;

async function ensureDay(
    req: Request,
    serviceClient: ServiceClient,
    userId: string,
    dayKey: string,
    cfg: SummerConfig,
    dailyMax: number,
    mode: 'solo' | 'squad',
): Promise<DayRow> {
    const { data: existing } = await serviceClient
        .from('summer_days')
        .select('user_id, day_key, budget_minor, spent_logged_minor, redos_used, generated_at')
        .eq('user_id', userId)
        .eq('day_key', dayKey)
        .maybeSingle();

    let day: DayRow | null = existing ?? null;
    let wonInsert = false;

    if (!day) {
        const sts = await fetchDailyStsMinor(req);
        const budget = spinBudgetMinor(userId, dayKey, sts, cfg.budgetBand);
        const { data: inserted } = await serviceClient
            .from('summer_days')
            .upsert(
                { user_id: userId, day_key: dayKey, budget_minor: budget },
                { onConflict: 'user_id,day_key', ignoreDuplicates: true },
            )
            .select('user_id, day_key, budget_minor, spent_logged_minor, redos_used, generated_at')
            .maybeSingle();
        if (inserted) {
            day = inserted;
            wonInsert = true;
        } else {
            // Lost the race — the concurrent winner's row is authoritative.
            const { data: after } = await serviceClient
                .from('summer_days')
                .select('user_id, day_key, budget_minor, spent_logged_minor, redos_used, generated_at')
                .eq('user_id', userId)
                .eq('day_key', dayKey)
                .maybeSingle();
            day = after ?? null;
        }
    }
    if (!day) throw new Error('summer_days row unavailable after upsert');

    // The first call of a NEW day is also when prior days settle: any past day
    // the user stayed inside budget earns the under-budget bonus (lazy, like
    // everything else — no cron). A bounded catch-up loop means a skipped day
    // no longer loses the bonus for the day before it. Only the day-insert
    // winner evaluates, so the sweep runs once per new day.
    if (wonInsert) {
        await settlePendingBudgetBonuses(serviceClient, userId, dayKey, cfg, dailyMax);
    }

    // Squad members share the SQUAD task set (ensureSquadTasks) — the personal
    // day row above still carries their private budget + redo pool.
    if (mode === 'squad') return day;

    // Task generation: the insert winner generates; a stale empty day (winner
    // crashed mid-generation >2 min ago) may be repaired by any caller.
    const { count } = await serviceClient
        .from('summer_tasks')
        .select('id', { count: 'exact', head: true })
        .eq('owner_user_id', userId)
        .eq('day_key', dayKey);

    const stale = Date.now() - Date.parse(day.generated_at) > 2 * 60_000;
    if ((count ?? 0) === 0 && (wonInsert || stale)) {
        const { data: profile } = await serviceClient
            .from('profiles')
            .select('currency_code')
            .eq('id', userId)
            .maybeSingle();
        const currency = (profile?.currency_code ?? 'GBP').toUpperCase();
        const weekNo = seasonWeekNumber(dayKey, cfg);

        const fromGemini = await generateTasksWithGemini(cfg, day.budget_minor, currency, weekNo, dailyMax);
        const generated = fromGemini ?? staticFallbackTasks(userId, dayKey, day.budget_minor, cfg, dailyMax);
        const generatedBy = fromGemini ? 'gemini' : 'static';

        const rows = generated.map((t) => ({
            day_key: dayKey,
            owner_user_id: userId,
            title: t.title,
            emoji: t.emoji,
            kind: t.kind,
            difficulty: t.difficulty,
            max_points: t.max_points,
            area_hint: t.area_hint,
            budget_band_minor: t.band_lo_minor !== null && t.band_hi_minor !== null
                ? `[${t.band_lo_minor},${t.band_hi_minor}]`
                : null,
            generated_by: generatedBy,
            meta: t.rule ? { rule: t.rule } : {},
        }));
        const { error: insErr } = await serviceClient.from('summer_tasks').insert(rows);
        if (insErr) console.error('[summer-day] task insert failed:', insErr.message);
    }

    return day;
}

// ── Under-budget bonus (settled lazily; bounded catch-up over past days) ─────
//
// Budget "shapes generation + bonus, never hard-fails" (spec): staying at or
// under a day's spun budget earns budget_bonus_points into THAT day/week,
// still under the daily cap. Spend is the user's logged expenses in the day's
// London window, transport excluded, converted at 2dp (the competition is
// GBP-centric; a 0dp-currency user would need a factor here). Free days
// (budget 0) earn nothing — there was no budget to beat.
//
// Each day is evaluated EXACTLY ONCE, stamped via summer_days.bonus_settled_at:
// a skipped day no longer silently loses the previous day's bonus (the sweep
// catches up, bounded to the last SETTLE_LOOKBACK_DAYS), and a day that FAILED
// the check is never re-evaluated — re-evaluation would let later transaction
// edits flip a settled overspent day into a bonus.

const SETTLE_LOOKBACK_DAYS = 7;

async function settlePendingBudgetBonuses(
    serviceClient: ServiceClient,
    userId: string,
    todayKey: string,
    cfg: SummerConfig,
    dailyMax: number,
): Promise<void> {
    try {
        const oldest = addDaysToKey(todayKey, -SETTLE_LOOKBACK_DAYS);
        const { data: pendingDays } = await serviceClient
            .from('summer_days')
            .select('day_key, budget_minor')
            .eq('user_id', userId)
            .lt('day_key', todayKey)
            .gte('day_key', oldest)
            .is('bonus_settled_at', null)
            .order('day_key', { ascending: true });

        for (const pending of pendingDays ?? []) {
            await settleOneBudgetBonus(serviceClient, userId, pending, cfg, dailyMax);
        }
    } catch (err) {
        // A missed bonus must never break the day load.
        console.error('[summer-day] budget bonus sweep failed:', err instanceof Error ? err.message : String(err));
    }
}

async function settleOneBudgetBonus(
    serviceClient: ServiceClient,
    userId: string,
    day: { day_key: string; budget_minor: number },
    cfg: SummerConfig,
    dailyMax: number,
): Promise<void> {
    const yKey = day.day_key;

    const { data: txns } = await serviceClient
        .from('transactions')
        .select('amount, category')
        .eq('user_id', userId)
        .eq('type', 'expense')
        .gte('created_at', londonDayStartIso(yKey))
        .lt('created_at', londonDayStartIso(addDaysToKey(yKey, 1)));
    const loggedExpenses = (txns ?? []).length;
    const spentMinor = Math.round(
        (txns ?? [])
            .filter((t: { category: string | null }) => (t.category ?? '').toLowerCase() !== 'transport')
            .reduce((s: number, t: { amount: number | string }) => s + Math.abs(Number(t.amount) || 0), 0) * 100,
    );

    // Stamp FIRST — whatever the outcome, this day is settled and never
    // re-evaluated (see header). The stamp doubles as the idempotency guard.
    await serviceClient
        .from('summer_days')
        .update({ spent_logged_minor: spentMinor, bonus_settled_at: new Date().toISOString() })
        .eq('user_id', userId)
        .eq('day_key', yKey);

    if (day.budget_minor <= 0) return;

    // Belt-and-braces: one bonus row per day, ever (pre-marker rows).
    const { count: already } = await serviceClient
        .from('summer_points_ledger')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('day_key', yKey)
        .eq('source', 'budget_bonus');
    if ((already ?? 0) > 0) return;

    // Anti-abuse: the bonus rewards TRACKING spending and staying under
    // budget. A day with nothing logged is non-engagement, not budgeting —
    // otherwise a user who never opens the app banks +bonus/day passively.
    if (loggedExpenses === 0) return;

    if (spentMinor > day.budget_minor) return;

    // Bonus respects the day's daily cap, same rule as every award. The cap is
    // the regular daily bucket, so the weekly squad_special (which sits ON TOP
    // of the daily cap) must not count against it.
    const { data: yLedger } = await serviceClient
        .from('summer_points_ledger')
        .select('points')
        .eq('user_id', userId)
        .eq('day_key', yKey)
        .not('source', 'in', '(referral,squad_special)');
    const yAwarded = (yLedger ?? []).reduce((s: number, r: { points: number }) => s + (r.points ?? 0), 0);
    const award = Math.min(cfg.budgetBonusPoints, Math.max(dailyMax - yAwarded, 0));
    if (award <= 0) return;

    const { data: participant } = await serviceClient
        .from('summer_participants')
        .select('squad_id')
        .eq('user_id', userId)
        .maybeSingle();

    const { error } = await serviceClient.from('summer_points_ledger').insert({
        user_id: userId,
        squad_id: participant?.squad_id ?? null,
        day_key: yKey,
        week_key: weekKeyFor(yKey),
        source: 'budget_bonus',
        points: award,
    });
    if (error) console.error('[summer-day] budget bonus insert failed:', error.message);
}

// ── Squad task set (shared rows; first member after midnight generates) ──────

async function ensureSquadTasks(
    serviceClient: ServiceClient,
    squadId: string,
    dayKey: string,
    weekKey: string,
    cfg: SummerConfig,
    memberDailyMax: number,
): Promise<void> {
    const { data: lockRow } = await serviceClient
        .from('summer_squad_days')
        .upsert(
            { squad_id: squadId, day_key: dayKey },
            { onConflict: 'squad_id,day_key', ignoreDuplicates: true },
        )
        .select('squad_id, generated_at')
        .maybeSingle();
    const wonInsert = !!lockRow;

    const { count } = await serviceClient
        .from('summer_tasks')
        .select('id', { count: 'exact', head: true })
        .eq('squad_id', squadId)
        .eq('day_key', dayKey)
        .neq('kind', 'squad_special');

    let stale = false;
    if (!wonInsert) {
        const { data: existing } = await serviceClient
            .from('summer_squad_days')
            .select('generated_at')
            .eq('squad_id', squadId).eq('day_key', dayKey)
            .maybeSingle();
        stale = existing ? Date.now() - Date.parse(existing.generated_at) > 2 * 60_000 : false;
    }

    if ((count ?? 0) === 0 && (wonInsert || stale)) {
        const weekNo = seasonWeekNumber(dayKey, cfg);
        const fromGemini = await generateTasksWithGemini(cfg, 0, 'GBP', weekNo, memberDailyMax, 'squad');
        const generated = fromGemini ?? staticFallbackSquadTasks(squadId, dayKey, cfg, memberDailyMax);
        const rows = generated.map((t) => ({
            day_key: dayKey,
            squad_id: squadId,
            title: t.title,
            emoji: t.emoji,
            kind: t.kind,
            difficulty: t.difficulty,
            max_points: t.max_points,
            area_hint: t.area_hint,
            budget_band_minor: null,
            generated_by: fromGemini ? 'gemini' : 'static',
            meta: {},
        }));
        const { error: insErr } = await serviceClient.from('summer_tasks').insert(rows);
        if (insErr) console.error('[summer-day] squad task insert failed:', insErr.message);
    }

    // Weekly squad special — one per squad per week, deterministic static pick
    // so a Gemini outage can never cost the 120-point ritual. Doable all week.
    const weekEnd = addDaysToKey(weekKey, 6);
    const { count: specialCount } = await serviceClient
        .from('summer_tasks')
        .select('id', { count: 'exact', head: true })
        .eq('squad_id', squadId)
        .eq('kind', 'squad_special')
        .gte('day_key', weekKey)
        .lte('day_key', weekEnd);
    if ((specialCount ?? 0) === 0 && (wonInsert || stale)) {
        const special = squadSpecialFor(squadId, weekKey);
        const { error: spErr } = await serviceClient.from('summer_tasks').insert({
            day_key: dayKey,
            squad_id: squadId,
            title: special.title,
            emoji: special.emoji,
            kind: 'squad_special',
            difficulty: 3,
            max_points: cfg.squadSpecialPoints,
            area_hint: special.area_hint,
            budget_band_minor: null,
            generated_by: 'static',
            meta: {},
        });
        // A concurrent caller may win the squad-special uniqueness index
        // (squad_id, day_key); that 23505 is expected and benign, not an error.
        if (spErr && spErr.code !== '23505') console.error('[summer-day] squad special insert failed:', spErr.message);
    }
}

// ── Handler ──────────────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    try {
        const ctx = await requireAuthenticatedUser(req);
        const { user, serviceClient } = ctx;

        let body: RequestBody = {};
        try { body = await req.json(); } catch { /* optional body */ }

        const { data: cfgRows } = await serviceClient.from('summer_config').select('key, value');
        const cfg = parseSummerConfig(cfgRows);
        if (!cfg.active) return json({ active: false }, 200, req);

        const dayKey = londonDayKey();
        if (!isWithinSeason(dayKey, cfg)) {
            return json({
                active: true,
                in_season: false,
                season_start: cfg.seasonStart,
                season_end: cfg.seasonEnd,
            }, 200, req);
        }

        const { data: participant } = await serviceClient
            .from('summer_participants')
            .select('user_id, mode, squad_id, banned_until')
            .eq('user_id', user.id)
            .maybeSingle();
        if (!participant) return json({ active: true, in_season: true, joined: false }, 200, req);

        if (participant.banned_until && Date.parse(participant.banned_until) > Date.now()) {
            return json({
                active: true,
                in_season: true,
                joined: true,
                banned_until: participant.banned_until,
            }, 200, req);
        }

        const isSquad = participant.mode === 'squad' && !!participant.squad_id;
        const dailyMax = isSquad ? cfg.dailyMaxSquadMember : cfg.dailyMaxSolo;
        const mode: 'solo' | 'squad' = isSquad ? 'squad' : 'solo';

        const day = await ensureDay(req, serviceClient, user.id, dayKey, cfg, dailyMax, mode);
        const weekKey = weekKeyFor(dayKey);
        if (isSquad) {
            await ensureSquadTasks(serviceClient, participant.squad_id, dayKey, weekKey, cfg, dailyMax);
        }

        if (body.action === 'claim') {
            return await handleClaim(req, serviceClient, user.id, body.task_id, day, dayKey, weekKey, participant, dailyMax);
        }

        // Solo: personal set. Squad: today's shared set + this week's special
        // (the special stays submittable all week, whatever day it was minted).
        const taskQuery = serviceClient
            .from('summer_tasks')
            .select('id, title, emoji, kind, difficulty, max_points, area_hint, budget_band_minor, meta');
        const { data: taskRows } = isSquad
            ? await taskQuery
                .eq('squad_id', participant.squad_id)
                .or(`and(day_key.eq.${dayKey},kind.neq.squad_special),and(kind.eq.squad_special,day_key.gte.${weekKey},day_key.lte.${addDaysToKey(weekKey, 6)})`)
                .order('max_points', { ascending: true })
            : await taskQuery
                .eq('owner_user_id', user.id)
                .eq('day_key', dayKey)
                .order('max_points', { ascending: true });
        const tasksRes = { data: taskRows };

        const [subsRes, dayPointsRes, weekPointsRes, seasonPointsRes, referralPointsRes, profileRes] = await Promise.all([
            serviceClient
                .from('summer_submissions')
                .select('task_id, attempt_no, points, status')
                .eq('user_id', user.id)
                .in('task_id', (taskRows ?? []).map((t: { id: string }) => t.id))
                .order('created_at', { ascending: true }),
            serviceClient
                .from('summer_points_ledger')
                .select('points')
                .eq('user_id', user.id)
                .eq('day_key', dayKey)
                .neq('source', 'referral'),
            serviceClient
                .from('summer_points_ledger')
                .select('points')
                .eq('user_id', user.id)
                .eq('week_key', weekKey),
            // Season total — the hero card's biggest number. No week filter;
            // the ledger only ever holds this season's rows.
            serviceClient
                .from('summer_points_ledger')
                .select('points')
                .eq('user_id', user.id),
            serviceClient
                .from('summer_points_ledger')
                .select('points')
                .eq('user_id', user.id)
                .eq('week_key', weekKey)
                .eq('source', 'referral'),
            serviceClient
                .from('profiles')
                .select('referral_code')
                .eq('id', user.id)
                .maybeSingle(),
        ]);

        const taskIds = new Set((tasksRes.data ?? []).map((t: { id: string }) => t.id));
        const byTask: Record<string, { attempts: number; best_points: number; last_status: string }> = {};
        for (const s of subsRes.data ?? []) {
            if (!taskIds.has(s.task_id)) continue;
            const cur = byTask[s.task_id] ?? { attempts: 0, best_points: 0, last_status: 'none' };
            cur.attempts += 1;
            cur.best_points = Math.max(cur.best_points, s.points ?? 0);
            cur.last_status = s.status;
            byTask[s.task_id] = cur;
        }

        const sum = (rows: { points: number }[] | null | undefined) =>
            (rows ?? []).reduce((s, r) => s + (r.points ?? 0), 0);

        return json({
            active: true,
            in_season: true,
            joined: true,
            mode: participant.mode,
            // Season framing for the hub header ("Week 3 of 5 · 19 days left").
            // The client can derive week ranges from week_key alone, but not
            // where the season starts or how long it runs.
            season_start: cfg.seasonStart,
            season_end: cfg.seasonEnd,
            week_no: seasonWeekNumber(dayKey, cfg),
            weeks_total: seasonWeekNumber(cfg.seasonEnd, cfg),
            day: {
                day_key: dayKey,
                week_key: weekKey,
                budget_minor: day.budget_minor,
                free_day: day.budget_minor === 0,
                redos_used: day.redos_used,
                redos_left: Math.max(0, cfg.redoPool - day.redos_used),
                daily_max: dailyMax,
            },
            tasks: (tasksRes.data ?? []).map((t: Record<string, unknown>) => ({
                ...t,
                progress: byTask[t.id as string] ?? { attempts: 0, best_points: 0, last_status: 'none' },
            })),
            points_today: sum(dayPointsRes.data),
            points_week: sum(weekPointsRes.data),
            points_season: sum(seasonPointsRes.data),
            referral: {
                code: profileRes.data?.referral_code ?? null,
                points_each: cfg.referralPoints,
                week_cap: cfg.referralWeekCap,
                week_earned: sum(referralPointsRes.data),
            },
        }, 200, req);
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, getCorsHeaders(req));
        console.error('[summer-day] error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});

// ── Action-task claim (no photo — verified against the caller's app data) ────

async function handleClaim(
    req: Request,
    serviceClient: ServiceClient,
    userId: string,
    taskId: string | undefined,
    day: DayRow,
    dayKey: string,
    weekKey: string,
    participant: { mode: string; squad_id: string | null },
    dailyMax: number,
): Promise<Response> {
    const id = taskId?.trim();
    if (!id) return json({ error: 'Missing task_id' }, 400, req);

    const { data: task } = await serviceClient
        .from('summer_tasks')
        .select('id, owner_user_id, squad_id, day_key, kind, max_points, meta')
        .eq('id', id)
        .maybeSingle();
    const ownsTask = !!task && (
        task.owner_user_id === userId ||
        (task.owner_user_id === null && !!task.squad_id && task.squad_id === participant.squad_id)
    );
    if (!ownsTask) return json({ error: 'Task not found' }, 404, req);
    if (task.day_key !== dayKey) return json({ error: 'Task is not from today' }, 409, req);
    if (task.kind !== 'action') return json({ error: 'Only action tasks can be claimed — submit a photo instead' }, 400, req);

    const { count: priorApproved } = await serviceClient
        .from('summer_submissions')
        .select('id', { count: 'exact', head: true })
        .eq('task_id', id)
        .eq('user_id', userId)
        .eq('status', 'approved');
    if ((priorApproved ?? 0) > 0) return json({ error: 'Already claimed' }, 409, req);

    // The only M2 rule type: N+ EXPENSES logged during the London day. The
    // theme is spending awareness, so income rows don't satisfy a "log every
    // penny you spend" task (matches the budget-bonus expense filter).
    const rule = task.meta?.rule;
    const minTxns = rule?.type === 'txn_count' ? Math.max(1, Number(rule.min) || 1) : 3;
    const dayStart = londonDayStartIso(dayKey);
    const dayEnd = londonDayStartIso(addDaysToKey(dayKey, 1));
    const { data: txnRows } = await serviceClient
        .from('transactions')
        .select('id')
        .eq('user_id', userId)
        .eq('type', 'expense')
        .gte('created_at', dayStart)
        .lt('created_at', dayEnd);
    const txnIds = (txnRows ?? []).map((t: { id: string }) => t.id);
    const txnCount = txnIds.length;

    if (txnCount < minTxns) {
        return json({
            claimed: false,
            progress: { logged: txnCount, needed: minTxns },
        }, 200, req);
    }

    const { data: award, error: rpcErr } = await serviceClient.rpc('summer_submit_award', {
        p_user_id: userId,
        p_task_id: id,
        p_attempt_no: 1,
        p_photo_path: null,
        p_lat: null,
        p_lng: null,
        p_captured_at: new Date().toISOString(),
        p_confidence: 100,
        // Store the counted expense ids so the winner audit can detect the
        // insert-claim-delete trick: self-logged transactions that no longer
        // exist at audit time disqualify the claim (winner audit is the gate).
        p_checks: { claim: { type: 'txn_count', logged: txnCount, needed: minTxns, txn_ids: txnIds } },
        p_points: task.max_points,
        p_status: 'approved',
        p_day_key: dayKey,
        p_week_key: weekKey,
        p_squad_id: participant.mode === 'squad' ? participant.squad_id : null,
        p_is_redo: false,
        p_daily_cap: dailyMax,
        p_source: 'task',
    });
    if (rpcErr) {
        console.error('[summer-day] award rpc failed:', rpcErr.message);
        return json({ error: 'Could not record the claim — try again' }, 500, req);
    }
    if (award?.error) return json({ error: award.error }, 409, req);

    return json({
        claimed: true,
        points_awarded: award?.awarded ?? 0,
        points_today: award?.day_total ?? null,
        redos_left: Math.max(0, (award?.redos_left ?? 0)),
    }, 200, req);
}
