// supabase/functions/_shared/summerLogic.ts
//
// Summer Challenge — pure logic shared by summer-day / summer-submit (and
// jest: __tests__/summerLogic.test.ts imports this directly, so NOTHING in
// this file may touch Deno, fetch, or supabase-js).
//
// The two money-adjacent rules that live here and nowhere else:
//
//   • Budget spin is DETERMINISTIC: hash(user_id|day_key) → a fixed point in
//     the configured band. Re-running generation for the same user+day always
//     lands on the same budget, which is what makes lazy generation safe (no
//     re-spin exploit, no midnight cron).
//   • Scoring: hard gates zero the attempt and flag it; otherwise points are
//     round(scene_match% × max), with scene_match below the confidence floor
//     forcing a redo. GPS distance is computed HERE, in code — the model is
//     never asked to judge location.
//
// All tunables arrive via SummerConfig (parsed from the summer_config table);
// the defaults below only cover a missing row, they are not the place to tune.

export interface BudgetBand {
    min_pct: number;
    max_pct: number;
    floor_minor: number;
}

export interface SummerConfig {
    active: boolean;
    seasonStart: string;          // day key 'YYYY-MM-DD' (Europe/London)
    seasonEnd: string;
    dailyMaxSolo: number;
    dailyMaxSquadMember: number;
    tasksPerDay: number;
    redoPool: number;
    budgetBand: BudgetBand;
    confidenceFloor: number;      // scene_match below this → forced redo
    aiSuspicionThreshold: number; // ai_generated_suspicion above this → flagged
    captureWindowMinutes: number;
    gpsRadiusMeters: number;
    squadSpecialPoints: number;
    referralPoints: number;
    referralWeekCap: number;
    budgetBonusPoints: number;
}

export const SUMMER_CONFIG_DEFAULTS: SummerConfig = {
    active: false,
    seasonStart: '2026-09-07',
    seasonEnd: '2026-10-11',
    dailyMaxSolo: 200,
    dailyMaxSquadMember: 100,
    tasksPerDay: 5,
    redoPool: 3,
    budgetBand: { min_pct: 30, max_pct: 80, floor_minor: 300 },
    confidenceFloor: 50,
    aiSuspicionThreshold: 60,
    captureWindowMinutes: 10,
    gpsRadiusMeters: 150,
    squadSpecialPoints: 120,
    referralPoints: 8,
    referralWeekCap: 40,
    budgetBonusPoints: 20,
};

/** Rows straight from `select key, value from summer_config`. */
export function parseSummerConfig(
    rows: { key: string; value: unknown }[] | null | undefined,
): SummerConfig {
    const map = new Map<string, unknown>();
    for (const r of rows ?? []) map.set(r.key, r.value);

    const num = (key: string, fallback: number): number => {
        const v = map.get(key);
        return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
    };
    const str = (key: string, fallback: string): string => {
        const v = map.get(key);
        return typeof v === 'string' && v ? v : fallback;
    };

    const d = SUMMER_CONFIG_DEFAULTS;
    const bandRaw = map.get('budget_band') as Partial<BudgetBand> | undefined;
    const band: BudgetBand = {
        min_pct: typeof bandRaw?.min_pct === 'number' ? bandRaw.min_pct : d.budgetBand.min_pct,
        max_pct: typeof bandRaw?.max_pct === 'number' ? bandRaw.max_pct : d.budgetBand.max_pct,
        floor_minor: typeof bandRaw?.floor_minor === 'number' ? bandRaw.floor_minor : d.budgetBand.floor_minor,
    };

    return {
        active: map.get('active') === true,
        seasonStart: str('season_start', d.seasonStart),
        seasonEnd: str('season_end', d.seasonEnd),
        dailyMaxSolo: num('daily_max_solo', d.dailyMaxSolo),
        dailyMaxSquadMember: num('daily_max_squad_member', d.dailyMaxSquadMember),
        tasksPerDay: num('tasks_per_day', d.tasksPerDay),
        redoPool: num('redo_pool', d.redoPool),
        budgetBand: band,
        confidenceFloor: num('confidence_floor', d.confidenceFloor),
        aiSuspicionThreshold: num('ai_suspicion_threshold', d.aiSuspicionThreshold),
        captureWindowMinutes: num('capture_window_minutes', d.captureWindowMinutes),
        gpsRadiusMeters: num('gps_radius_meters', d.gpsRadiusMeters),
        squadSpecialPoints: num('squad_special_points', d.squadSpecialPoints),
        referralPoints: num('referral_points', d.referralPoints),
        referralWeekCap: num('referral_week_cap', d.referralWeekCap),
        budgetBonusPoints: num('budget_bonus_points', d.budgetBonusPoints),
    };
}

/**
 * The week's squad-special task, deterministically rotated per squad+week.
 * Static by design: the special is the squad's shared ritual, and a Gemini
 * outage must never cost a squad its 120-point week.
 */
const SQUAD_SPECIALS: { title: string; emoji: string; area_hint: string | null }[] = [
    { title: 'Whole squad in one frame at a local landmark', emoji: '🏛️', area_hint: 'a landmark you all know' },
    { title: 'Squad picnic on a blanket — everyone in shot', emoji: '🧺', area_hint: 'any park' },
    { title: 'All of you mid-jump in front of something green', emoji: '🦘', area_hint: 'outdoors' },
    { title: 'Squad sunset watch — every face visible', emoji: '🌇', area_hint: 'a good horizon' },
    { title: 'Group shot with the best free view in town', emoji: '🌆', area_hint: 'viewpoint' },
];

export function squadSpecialFor(squadId: string, weekKey: string): { title: string; emoji: string; area_hint: string | null } {
    const idx = hashSeed(`${squadId}|${weekKey}|special`) % SQUAD_SPECIALS.length;
    return SQUAD_SPECIALS[idx];
}

// ── Day / week keys (Europe/London, competition-wide) ────────────────────────
// Unlike challengeEval's per-member timezones, the Summer Challenge runs on ONE
// clock for everyone: resets daily 00:00 / weekly Mon 00:00 Europe/London.

const londonFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

export function londonDayKey(date: Date = new Date()): string {
    return londonFormatter.format(date); // en-CA → YYYY-MM-DD
}

/** Monday of the week `dayKey` falls in — the ledger's week bucket. */
export function weekKeyFor(dayKey: string): string {
    const [y, m, d] = dayKey.split('-').map(Number);
    // Noon UTC dodges any DST edge while we only need the weekday + date math.
    const dt = new Date(Date.UTC(y, m - 1, d, 12));
    const dow = dt.getUTCDay(); // 0=Sun … 6=Sat
    const back = dow === 0 ? 6 : dow - 1;
    dt.setUTCDate(dt.getUTCDate() - back);
    return dt.toISOString().slice(0, 10);
}

export function isWithinSeason(dayKey: string, cfg: SummerConfig): boolean {
    return dayKey >= cfg.seasonStart && dayKey <= cfg.seasonEnd;
}

/** `dayKey` shifted by whole calendar days (no DST exposure — date math only). */
export function addDaysToKey(dayKey: string, days: number): string {
    const [y, m, d] = dayKey.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 12));
    dt.setUTCDate(dt.getUTCDate() + days);
    return dt.toISOString().slice(0, 10);
}

/**
 * The UTC instant of 00:00 Europe/London on `dayKey` — the day's lower bound
 * for `created_at` range queries. Tries BST (UTC+1) first since the season is
 * summer, verifies against the formatter either way.
 */
export function londonDayStartIso(dayKey: string): string {
    const base = Date.parse(`${dayKey}T00:00:00Z`);
    for (const offMin of [60, 0]) {
        const t = base - offMin * 60_000;
        if (londonDayKey(new Date(t)) === dayKey && londonDayKey(new Date(t - 1)) !== dayKey) {
            return new Date(t).toISOString();
        }
    }
    return new Date(base).toISOString();
}

/** 1-based week number inside the season (clamped ≥ 1) — used for prompts. */
export function seasonWeekNumber(dayKey: string, cfg: SummerConfig): number {
    const start = weekKeyFor(cfg.seasonStart);
    const cur = weekKeyFor(dayKey);
    const days = (Date.parse(cur) - Date.parse(start)) / 86_400_000;
    return Math.max(1, Math.floor(days / 7) + 1);
}

// ── Deterministic budget spin ────────────────────────────────────────────────

/** FNV-1a 32-bit — stable, dependency-free, plenty for a budget spin. */
export function hashSeed(input: string): number {
    let h = 0x811c9dc5;
    for (let i = 0; i < input.length; i++) {
        h ^= input.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
}

/**
 * Daily challenge budget in minor units. 0 = free-day (STS missing/≤0 →
 * free tasks only). Otherwise a deterministic point in
 * [min_pct, max_pct]% of daily safe-to-spend, floored at floor_minor —
 * the floor wins over the band so a tiny STS still yields a playable £3.
 */
export function spinBudgetMinor(
    userId: string,
    dayKey: string,
    stsMinor: number | null | undefined,
    band: BudgetBand,
): number {
    if (typeof stsMinor !== 'number' || !Number.isFinite(stsMinor) || stsMinor <= 0) return 0;
    const roll = hashSeed(`${userId}|${dayKey}`) / 0xffffffff; // [0, 1]
    const pct = band.min_pct + roll * (band.max_pct - band.min_pct);
    const spun = Math.round((stsMinor * pct) / 100);
    return Math.max(band.floor_minor, spun);
}

// ── GPS (computed in code, never by the model) ───────────────────────────────

export interface LatLng {
    lat: number;
    lng: number;
}

export function haversineMeters(a: LatLng, b: LatLng): number {
    const R = 6_371_000;
    const rad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);
    const s =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
}

// ── Scoring ──────────────────────────────────────────────────────────────────

export type SummerTaskKind = 'photo' | 'selfie' | 'action' | 'squad_special';
export type SubmissionStatus = 'approved' | 'rejected' | 'flagged';

/** The strict-JSON verdict summer-submit asks Gemini for. */
export interface VisionVerdict {
    scene_match: number;             // 0–100
    selfie_present: boolean;
    screen_recapture: boolean;
    ai_generated_suspicion: number;  // 0–100
    people_count: number;
    notes?: string;
}

export interface ScoreInput {
    kind: SummerTaskKind;
    maxPoints: number;
    verdict: VisionVerdict;
    /** Shutter GPS from the client. */
    gps: LatLng | null;
    /** Optional pinned location on the task (meta.target). */
    target: (LatLng & { radius_m?: number }) | null;
    /** People required in frame. Defaults to 1 for selfie-gated kinds;
     *  squad_special passes the squad's accepted head-count so "all members
     *  in one photo" is enforced by arithmetic, not the model's judgement. */
    minPeople?: number;
}

export interface ScoreResult {
    status: SubmissionStatus;
    points: number;
    confidence: number;
    forcedRedo: boolean;
    checks: Record<string, unknown>;
}

export function scoreSubmission(input: ScoreInput, cfg: SummerConfig): ScoreResult {
    const { verdict, kind, maxPoints, gps, target } = input;
    const sceneMatch = clamp0to100(verdict.scene_match);
    const suspicion = clamp0to100(verdict.ai_generated_suspicion);

    const selfieRequired = kind === 'selfie' || kind === 'squad_special';
    const needed = Math.max(1, input.minPeople ?? 1);
    const selfieOk = !selfieRequired || (verdict.selfie_present && verdict.people_count >= needed);

    let gpsCheck: 'ok' | 'no_target' | 'missing' | 'outside' = 'no_target';
    if (target) {
        if (!gps) {
            gpsCheck = 'missing';
        } else {
            const dist = haversineMeters(gps, target);
            gpsCheck = dist <= (target.radius_m ?? cfg.gpsRadiusMeters) ? 'ok' : 'outside';
        }
    }

    const checks: Record<string, unknown> = {
        scene_match: sceneMatch,
        selfie_present: verdict.selfie_present,
        people_count: verdict.people_count,
        people_needed: selfieRequired ? needed : undefined,
        screen_recapture: verdict.screen_recapture,
        ai_generated_suspicion: suspicion,
        gps: gpsCheck,
        notes: typeof verdict.notes === 'string' ? verdict.notes.slice(0, 300) : undefined,
    };

    // Hard gates — 0 points, flagged for the founder review queue.
    if (
        verdict.screen_recapture ||
        suspicion > cfg.aiSuspicionThreshold ||
        !selfieOk ||
        gpsCheck === 'outside' ||
        gpsCheck === 'missing'
    ) {
        return { status: 'flagged', points: 0, confidence: sceneMatch, forcedRedo: false, checks };
    }

    // Below the confidence floor: not fraud, just not convincing — forced redo.
    if (sceneMatch < cfg.confidenceFloor) {
        return { status: 'rejected', points: 0, confidence: sceneMatch, forcedRedo: true, checks };
    }

    const points = Math.round((sceneMatch / 100) * maxPoints);
    return { status: 'approved', points, confidence: sceneMatch, forcedRedo: false, checks };
}

function clamp0to100(n: unknown): number {
    if (typeof n !== 'number' || !Number.isFinite(n)) return 0;
    return Math.min(100, Math.max(0, Math.round(n)));
}

// ── Generated-task validation (Gemini output → rows) ─────────────────────────

export interface GeneratedTask {
    title: string;
    emoji: string;
    kind: SummerTaskKind;
    difficulty: number;
    max_points: number;
    area_hint: string | null;
    /** Spend band in minor units, null for free tasks. */
    band_lo_minor: number | null;
    band_hi_minor: number | null;
    /** Machine-checkable rule for `action` tasks (claimed, not photographed). */
    rule: { type: 'txn_count'; min: number } | null;
}

/**
 * Validates a parsed Gemini task array. Returns null on ANY structural
 * problem — the caller falls back to the static list rather than trusting a
 * half-valid generation. Point totals are rescaled to exactly `dailyMax`.
 *
 * `mode` 'squad' is the group coordination set: photo/selfie only (claims are
 * personal app-data checks, wrong for shared tasks) and always budget-free —
 * member budgets are PRIVATE, so shared tasks must never encode one.
 */
export function validateGeneratedTasks(
    parsed: unknown,
    cfg: SummerConfig,
    dailyMax: number,
    budgetMinor: number,
    mode: 'solo' | 'squad' = 'solo',
): GeneratedTask[] | null {
    if (!Array.isArray(parsed) || parsed.length !== cfg.tasksPerDay) return null;
    if (mode === 'squad') budgetMinor = 0;
    const KINDS: SummerTaskKind[] = mode === 'squad' ? ['photo', 'selfie'] : ['photo', 'selfie', 'action'];
    const out: GeneratedTask[] = [];

    for (const raw of parsed) {
        if (!raw || typeof raw !== 'object') return null;
        const t = raw as Record<string, unknown>;
        const title = typeof t.title === 'string' ? t.title.trim().slice(0, 120) : '';
        const kind = t.kind as SummerTaskKind;
        if (!title || !KINDS.includes(kind)) return null;
        const maxPoints = typeof t.max_points === 'number' ? Math.round(t.max_points) : NaN;
        if (!Number.isFinite(maxPoints) || maxPoints <= 0) return null;

        let lo = typeof t.band_lo_minor === 'number' ? Math.max(0, Math.round(t.band_lo_minor)) : null;
        let hi = typeof t.band_hi_minor === 'number' ? Math.max(0, Math.round(t.band_hi_minor)) : null;
        // Free-day: no spend tasks allowed at all.
        if (budgetMinor <= 0) { lo = null; hi = null; }
        if (lo !== null && hi !== null && lo > hi) [lo, hi] = [hi, lo];
        // A spend band can never exceed the day's budget.
        if (hi !== null && hi > budgetMinor) hi = budgetMinor;
        if (lo !== null && lo > budgetMinor) lo = null;

        let rule: GeneratedTask['rule'] = null;
        if (kind === 'action') {
            const r = t.rule as Record<string, unknown> | undefined;
            const min = typeof r?.min === 'number' ? Math.round(r.min) : 1;
            rule = { type: 'txn_count', min: Math.min(10, Math.max(1, min)) };
        }

        const difficulty = typeof t.difficulty === 'number'
            ? Math.min(3, Math.max(1, Math.round(t.difficulty)))
            : 1;

        out.push({
            title,
            emoji: typeof t.emoji === 'string' && t.emoji ? t.emoji.slice(0, 8) : '☀️',
            kind,
            difficulty,
            max_points: maxPoints,
            area_hint: typeof t.area_hint === 'string' ? t.area_hint.slice(0, 80) : null,
            band_lo_minor: lo,
            band_hi_minor: hi,
            rule,
        });
    }

    return rescalePoints(out, dailyMax);
}

/** Rescale max_points proportionally so the day sums to exactly dailyMax. */
export function rescalePoints(tasks: GeneratedTask[], dailyMax: number): GeneratedTask[] {
    const sum = tasks.reduce((s, t) => s + t.max_points, 0);
    if (sum <= 0) return tasks.map((t, i) => ({ ...t, max_points: splitEven(dailyMax, tasks.length)[i] }));
    let allocated = 0;
    const out = tasks.map((t, i) => {
        const isLast = i === tasks.length - 1;
        const pts = isLast
            ? dailyMax - allocated
            : Math.max(1, Math.round((t.max_points / sum) * dailyMax));
        allocated += pts;
        return { ...t, max_points: pts };
    });
    // Rounding can leave the last task ≤ 0 in pathological cases — reflow evenly.
    return out.some((t) => t.max_points <= 0)
        ? tasks.map((t, i) => ({ ...t, max_points: splitEven(dailyMax, tasks.length)[i] }))
        : out;
}

function splitEven(total: number, n: number): number[] {
    const base = Math.floor(total / n);
    return Array.from({ length: n }, (_, i) => (i === n - 1 ? total - base * (n - 1) : base));
}

// ── Static fallback tasks (Gemini down ≠ day lost) ───────────────────────────
// Deterministically rotated by hash(user|day) so the set is stable within a
// day but varies across users/days. Spend tasks only appear when there is a
// budget; the day always sums to dailyMax.

interface StaticTaskDef {
    title: string;
    emoji: string;
    kind: SummerTaskKind;
    difficulty: number;
    weight: number;              // relative share of the day's points
    needsBudget: boolean;
    area_hint: string | null;
    rule: { type: 'txn_count'; min: number } | null;
}

const STATIC_FREE: StaticTaskDef[] = [
    { title: 'Log every penny you spend today', emoji: '🪙', kind: 'action', difficulty: 1, weight: 3, needsBudget: false, area_hint: null, rule: { type: 'txn_count', min: 3 } },
    { title: 'Snap the best free view near you', emoji: '🌇', kind: 'photo', difficulty: 1, weight: 3, needsBudget: false, area_hint: 'anywhere outdoors', rule: null },
    { title: 'Selfie on a walk — no spending en route', emoji: '🚶', kind: 'selfie', difficulty: 1, weight: 3, needsBudget: false, area_hint: 'your neighbourhood', rule: null },
    { title: 'Photograph a home-made lunch', emoji: '🥪', kind: 'photo', difficulty: 2, weight: 4, needsBudget: false, area_hint: 'your kitchen', rule: null },
    { title: 'Find and photograph a free water refill spot', emoji: '🚰', kind: 'photo', difficulty: 2, weight: 4, needsBudget: false, area_hint: 'town centre', rule: null },
    { title: 'Selfie with a library book or free event', emoji: '📚', kind: 'selfie', difficulty: 2, weight: 4, needsBudget: false, area_hint: 'library / community space', rule: null },
    { title: 'Log 5 transactions to keep your books straight', emoji: '📒', kind: 'action', difficulty: 2, weight: 4, needsBudget: false, area_hint: null, rule: { type: 'txn_count', min: 5 } },
];

const STATIC_SPEND: StaticTaskDef[] = [
    { title: 'Coffee out — but under budget', emoji: '☕', kind: 'photo', difficulty: 1, weight: 4, needsBudget: true, area_hint: 'a local café', rule: null },
    { title: 'Market haul: one photo, receipt in shot', emoji: '🧺', kind: 'photo', difficulty: 2, weight: 5, needsBudget: true, area_hint: 'a market or grocer', rule: null },
    { title: 'Treat a friend for less than half your budget', emoji: '🍦', kind: 'selfie', difficulty: 3, weight: 5, needsBudget: true, area_hint: 'anywhere social', rule: null },
    { title: 'Find the best value snack in town — prove it', emoji: '🥐', kind: 'photo', difficulty: 2, weight: 4, needsBudget: true, area_hint: 'high street', rule: null },
];

/** Squad coordination fallback: budget-free photo/selfie tasks only. */
export function staticFallbackSquadTasks(
    squadId: string,
    dayKey: string,
    cfg: SummerConfig,
    dailyMax: number,
): GeneratedTask[] {
    const pool = STATIC_FREE.filter((t) => t.kind !== 'action');
    const seed = hashSeed(`${squadId}|${dayKey}|squad-static`);
    const start = seed % pool.length;
    const rotated = [...pool.slice(start), ...pool.slice(0, start)];
    const tasks: GeneratedTask[] = rotated.slice(0, cfg.tasksPerDay).map((t) => ({
        title: t.title,
        emoji: t.emoji,
        kind: t.kind,
        difficulty: t.difficulty,
        max_points: t.weight,
        area_hint: t.area_hint,
        band_lo_minor: null,
        band_hi_minor: null,
        rule: null,
    }));
    // The free pool holds more non-action tasks than tasksPerDay today; if it
    // ever shrinks below, rescale still normalises whatever was picked.
    return rescalePoints(tasks, dailyMax);
}

export function staticFallbackTasks(
    userId: string,
    dayKey: string,
    budgetMinor: number,
    cfg: SummerConfig,
    dailyMax: number,
): GeneratedTask[] {
    const pool = budgetMinor > 0 ? [...STATIC_FREE, ...STATIC_SPEND] : [...STATIC_FREE];
    const seed = hashSeed(`${userId}|${dayKey}|static`);
    // Seeded rotation, then take N — stable per user+day, no RNG.
    const start = seed % pool.length;
    const rotated = [...pool.slice(start), ...pool.slice(0, start)];
    const picked: StaticTaskDef[] = [];
    // Guarantee at least one spend task on budget days, at least one action task always.
    if (budgetMinor > 0) {
        const spend = rotated.find((t) => t.needsBudget);
        if (spend) picked.push(spend);
    }
    const action = rotated.find((t) => t.kind === 'action' && !picked.includes(t));
    if (action) picked.push(action);
    for (const t of rotated) {
        if (picked.length >= cfg.tasksPerDay) break;
        if (!picked.includes(t)) picked.push(t);
    }

    const tasks: GeneratedTask[] = picked.slice(0, cfg.tasksPerDay).map((t) => ({
        title: t.title,
        emoji: t.emoji,
        kind: t.kind,
        difficulty: t.difficulty,
        max_points: t.weight, // placeholder weight — rescaled below
        area_hint: t.area_hint,
        band_lo_minor: t.needsBudget ? Math.min(100, budgetMinor) : null,
        band_hi_minor: t.needsBudget ? budgetMinor : null,
        rule: t.rule,
    }));
    return rescalePoints(tasks, dailyMax);
}
