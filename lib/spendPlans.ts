// lib/spendPlans.ts
//
// Pure helpers behind "plan a bigger day" and "my comeback" (spec:
// docs/design/sts-plans-2026-10-01.md). No IO, no React: everything is derived from
// a SafeToSpendResult (lib/safeToSpend.ts) and rows from `spend_plans`, so the
// numbers a card, a sheet, Atlas and the hero print can never disagree with the
// figure the engine produced.
//
// WHAT LIVES WHERE
//   lib/safeToSpend.ts        the spread rule itself (spreadPlannedPool) — this file
//                             PREVIEWS with that same arithmetic, never a copy.
//   lib/spendPlans.ts         (here) types, previews, the comeback offer + replay,
//                             the morning-after result, the "easiest cut" tip.
//   lib/spendPlansLoader.ts   the one read of `spend_plans` (a missing table = no
//                             plans; any other failure fails CLOSED).
//   lib/spendPlanStore.ts     every write (plan, change, cancel, start, finish).
//
// DAYS. Every date here is a LOCAL calendar day, either a 'YYYY-MM-DD' key or the
// integer utils/calendarDays gives it. Never Math.ceil(ms / 86400000): the UK
// clock changes on 25 Oct 2026, a 25-hour day, and that exact subtraction has
// already put a wrong day count on the hero once (see utils/calendarDays.ts).
//
// MONEY. Amounts are major units in the home currency. Epsilons are half a minor
// unit of that currency (`minorUnitFactor`, default 100 = pence), so a figure that
// prints as "exactly on plan" is exactly on plan, in pounds and in dinars.
//
// No file here may mention the engine entry point by name: the guard test
// (__tests__/safeToSpendInputsGuard.test.ts) allows only the dashboard hook and the
// shared loader to reach it. Everything below takes a RESULT, or plain rows.

import { dayKeyFromNumber, dayNumberFromKey, localDayNumber } from '../utils/calendarDays';
import { canonicalizeTransactionCategory } from './budgetCategories';
import { localDayKey } from './localDay';
import {
    countsTowardHomeSpend,
    plannedDaysInWindow,
    spreadPlannedPool,
    sumTrackedSubscriptionCharges,
    userLoggedByDay,
    type PlannedDay,
    type SafeToSpendResult,
    type SafeToSpendSubscription,
    type SafeToSpendTxn,
} from './safeToSpend';
import { AUTO_BILLED_MARKER } from './unloggedDays';

export type { PlannedDay } from './safeToSpend';

// ── Rows ─────────────────────────────────────────────────────────────────────

export type SpendPlanKind = 'big_day' | 'comeback';
export type SpendPlanSource = 'manual' | 'atlas' | 'toast' | 'hero';
export type SpendPlanStatus = 'active' | 'done' | 'cancelled';

/** A `spend_plans` row as the app reads it (numerics already coerced to numbers). */
export interface SpendPlanRow {
    id: string;
    kind: SpendPlanKind;
    /** big_day: the planned day. comeback: its FIRST day. 'YYYY-MM-DD' (a `date` column). */
    day: string;
    /** comeback: its LAST day (the day before payday). big_day: null. */
    ends_on: string | null;
    /** big_day: what they can spend that day. comeback: how far over they went. */
    amount: number;
    /** comeback: the per-day number at start (the deal). big_day: the other days'
     *  number at creation (a copy, for display only). */
    daily_amount: number | null;
    /** The day's number before the plan (a copy, for display only). */
    normal_daily: number | null;
    label: string | null;
    /** Home currency at creation; a plan in another currency is ignored by the engine. */
    currency_code: string;
    source: SpendPlanSource;
    status: SpendPlanStatus;
    created_at?: string | null;
    updated_at?: string | null;
}

/** The columns the loader selects (one list: the loader and the store read the same). */
export const SPEND_PLAN_COLUMNS =
    'id, kind, day, ends_on, amount, daily_amount, normal_daily, label, currency_code, source, status, created_at, updated_at';

/**
 * The two write failures a sheet answers differently from a plain "couldn't save"
 * (lib/spendPlanStore.ts returns them as `{ ok: false, error }`):
 * `stale` — the plan was changed, cancelled or closed elsewhere since the caller read it, or
 * (planning a new date) another device planned that date first;
 * `past` — the plan's day is over (a big day before the local today is history).
 */
export const PLAN_WRITE_STALE = 'stale';
export const PLAN_WRITE_PAST = 'past';

export const SPEND_PLAN_LABEL_MAX = 60;
// No amount ceiling lives here: lib/spendPlanStore.ts caps a plan's money with
// proposalAmountCap (lib/api/geminiWrapper.ts), the SAME per-currency rule Atlas's
// plan_day uses (1,000,000; NGN 100,000,000), and the table's CHECK is the widest of them.
/** How far back the loader reads active rows: a comeback runs up to a pay cycle and
 *  yesterday's big day is needed for the morning-after line, so 40 days covers both. */
export const SPEND_PLANS_LOOKBACK_DAYS = 40;

/** The earliest `day` the loaders select ('YYYY-MM-DD', calendar arithmetic, DST-safe). */
export function spendPlansSinceKey(now: Date): string {
    return dayKeyFromNumber(localDayNumber(now) - SPEND_PLANS_LOOKBACK_DAYS);
}

const KINDS: ReadonlySet<string> = new Set(['big_day', 'comeback']);
const SOURCES: ReadonlySet<string> = new Set(['manual', 'atlas', 'toast', 'hero']);
const STATUSES: ReadonlySet<string> = new Set(['active', 'done', 'cancelled']);

const numOrNull = (v: unknown): number | null => {
    if (v == null || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
};

/** The leading 'YYYY-MM-DD' of a `date` value, or null when it is not a real date. */
function dateKey(v: unknown): string | null {
    if (typeof v !== 'string') return null;
    const dn = dayNumberFromKey(v);
    return dn == null ? null : dayKeyFromNumber(dn);
}

/**
 * One raw database row → SpendPlanRow, or null when it is not a usable plan
 * (unknown kind, unreadable date, non-numeric amount). PostgREST can hand numeric
 * columns back as strings, so every number is coerced here once.
 */
export function normalizeSpendPlanRow(raw: unknown): SpendPlanRow | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    const id = typeof r.id === 'string' ? r.id : null;
    const kind = typeof r.kind === 'string' && KINDS.has(r.kind) ? (r.kind as SpendPlanKind) : null;
    const day = dateKey(r.day);
    const amount = numOrNull(r.amount);
    if (!id || !kind || !day || amount == null) return null;
    const status = typeof r.status === 'string' && STATUSES.has(r.status) ? (r.status as SpendPlanStatus) : 'active';
    const source = typeof r.source === 'string' && SOURCES.has(r.source) ? (r.source as SpendPlanSource) : 'manual';
    const label = typeof r.label === 'string' && r.label.trim() ? r.label.trim() : null;
    return {
        id,
        kind,
        day,
        ends_on: dateKey(r.ends_on),
        amount,
        daily_amount: numOrNull(r.daily_amount),
        normal_daily: numOrNull(r.normal_daily),
        label,
        currency_code: typeof r.currency_code === 'string' ? r.currency_code : '',
        source,
        status,
        created_at: typeof r.created_at === 'string' ? r.created_at : null,
        updated_at: typeof r.updated_at === 'string' ? r.updated_at : null,
    };
}

/** A user-typed "What's it for?" as stored: trimmed, whitespace collapsed, ≤ 60 chars,
 *  null when empty (the generic copy is used then). */
export function cleanPlanLabel(label: string | null | undefined): string | null {
    const collapsed = String(label ?? '').replace(/\s+/g, ' ').trim();
    if (!collapsed) return null;
    return Array.from(collapsed).slice(0, SPEND_PLAN_LABEL_MAX).join('').trim() || null;
}

/**
 * The engine's `plannedDays` input from loaded rows: ACTIVE big days in the home
 * currency. A plan made in another currency is ignored (its amount means nothing
 * against a home-currency pool); an unknown home currency excludes nothing, the
 * same convention as isForeignLinkedTxn. The engine applies the window itself.
 */
export function plannedDaysFromRows(
    rows: readonly SpendPlanRow[] | null | undefined,
    homeCurrency: string | null | undefined,
): PlannedDay[] {
    const home = (homeCurrency ?? '').toUpperCase();
    const out: PlannedDay[] = [];
    for (const row of rows ?? []) {
        if (row.kind !== 'big_day' || row.status !== 'active') continue;
        if (home && row.currency_code && row.currency_code.toUpperCase() !== home) continue;
        out.push({ date: row.day, amount: row.amount, label: row.label, id: row.id });
    }
    return out;
}

/** "The" comeback: the latest ACTIVE one (newest start day, then newest created). A
 *  finished-but-not-yet-closed comeback is still returned: comebackProgress says so. */
export function latestActiveComeback(rows: readonly SpendPlanRow[] | null | undefined): SpendPlanRow | null {
    let best: SpendPlanRow | null = null;
    for (const row of rows ?? []) {
        if (row.kind !== 'comeback' || row.status !== 'active') continue;
        if (!best
            || row.day > best.day
            || (row.day === best.day && String(row.created_at ?? '') > String(best.created_at ?? ''))) {
            best = row;
        }
    }
    return best;
}

/** The active big day whose date is YESTERDAY (the morning-after line), or null. */
export function yesterdayBigDayRow(
    rows: readonly SpendPlanRow[] | null | undefined,
    now: Date,
): SpendPlanRow | null {
    const yesterday = dayKeyFromNumber(localDayNumber(now) - 1);
    return (rows ?? []).find(r => r.kind === 'big_day' && r.status === 'active' && r.day === yesterday) ?? null;
}

/**
 * The first local day whose spending the plan state needs to read: the active comeback's
 * FIRST day (its replay counts every day since) or yesterday when a big day was planned
 * for it (the morning-after result), whichever is earlier — as a Date at local midnight.
 * null when neither exists. A day that falls before a caller's usual transaction window
 * (payday or the 1st is today, so yesterday and most of the comeback belong to the last
 * cycle / month) is fetched separately from this date; ONE helper, so the dashboard and
 * the shared loader decide it identically (lib/safeToSpendInputs.ts
 * fetchPlanHistoryTransactions).
 */
export function planHistoryNeedFrom(rows: readonly SpendPlanRow[] | null | undefined, now: Date): Date | null {
    const comebackStart = dayNumberFromKey(latestActiveComeback(rows)?.day);
    const todayNum = localDayNumber(now);
    const needNum = Math.min(
        comebackStart ?? Infinity,
        yesterdayBigDayRow(rows, now) ? todayNum - 1 : Infinity,
    );
    if (!Number.isFinite(needNum)) return null;
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() - (todayNum - needNum));
}

/** The days a plan can be made for: today … the day before payday ('YYYY-MM-DD'). */
export function planWindowDayKeys(now: Date, daysRemaining: number): string[] {
    const first = localDayNumber(now);
    const n = Math.max(1, Math.floor(daysRemaining) || 1);
    return Array.from({ length: n }, (_, i) => dayKeyFromNumber(first + i));
}

// ── Engine-result shapes these helpers read ──────────────────────────────────

/** What previewPlannedDay needs from the engine result. `payCycle` is what a full
 *  result carries; `daysRemaining` lets a caller holding only the dashboard's
 *  `payCycleDaysRemaining` preview without rebuilding a result. */
export interface PlanPreviewBase {
    allowanceWithoutPlans: number;
    payCycle?: { daysRemaining: number };
    daysRemaining?: number;
    isStretchMode?: boolean;
}

export interface PlanHelperOptions {
    /** The instant "today" is read at. Default: the real now. Pass the same `now` the
     *  engine result was derived at. */
    now?: Date;
    /** currencyMinorUnitFactor(home currency): 100 for pounds, 1000 for dinars. */
    minorUnitFactor?: number;
}

const factorOf = (o?: PlanHelperOptions): number => (o?.minorUnitFactor && o.minorUnitFactor > 0 ? o.minorUnitFactor : 100);
const halfUnit = (o?: PlanHelperOptions): number => 0.5 / factorOf(o);
const daysOf = (r: PlanPreviewBase): number => Math.max(1, Math.floor(r.payCycle?.daysRemaining ?? r.daysRemaining ?? 1) || 1);

/** Round DOWN to the currency's minor unit (a "most you can plan" that always fits). */
function floorMinor(n: number, factor: number): number {
    return Math.floor(n * factor + 1e-6) / factor;
}

// ── previewPlannedDay ────────────────────────────────────────────────────────

export interface PlanPreview {
    /** What the planned day itself reads: the amount (min with the whole pool on today). */
    plannedAllowance: number;
    /** What every UNPLANNED day reads once this plan is in place. */
    otherDaily: number;
    /** How many unplanned days share what is left. */
    otherDays: number;
    /** The day's usual number: the plan-less allowance. */
    normalDaily: number;
    /** The most this day can be planned at, floored to the minor unit, so "Plan £75"
     *  always fits. 0 when the day is outside the window. */
    maxAmount: number;
    /** `amount` is within `maxAmount` (and the day is in the window). */
    fits: boolean;
    /** The date is today … the day before payday (a past day or payday itself is not). */
    inWindow: boolean;
    /** How far ALL the plans in the window (this one included) exceed the whole pool,
     *  floored at 0 and rounded to the minor unit. > 0 means the other days read 0. */
    shortfall: number;
}

/**
 * What planning `amount` on `date` would do, with `existingPlans` already in place.
 *
 * Re-planning a date that already has a plan REPLACES it in the maths (it is dropped
 * from `existingPlans` first), so changing £30 to £40 on Friday never reads as £70.
 *
 * The cap: one plan may never push another day below HALF its normal number. The
 * floor is half of the PLAN-LESS allowance (`allowanceWithoutPlans`), not half of
 * what the days read now, so stacking plans cannot ratchet the floor down. With `n`
 * days, `k` OTHER plans worth `S` (this date excluded) and base × n the pool:
 *
 *     maxAmount = max(0, base·n − S − (n − k − 1)·base ÷ 2)
 *
 * (when this is the last unplanned day nothing is left to protect, so the whole
 * remainder is available). Stretch-mode results get an inert preview: plans are not
 * supported there.
 *
 * `maxAmount` / `fits` describe the COMFORTABLE room, not a limit: the person may plan
 * more than that when they know they will spend it (an emergency, a trip already booked).
 * The engine then spreads what is left over the other days, down to 0, and `shortfall`
 * says how far the plans exceed the whole pool. Callers show that, never refuse it.
 */
export function previewPlannedDay(
    base: PlanPreviewBase,
    date: string,
    amount: number,
    existingPlans: readonly PlannedDay[] | null | undefined,
    opts?: PlanHelperOptions,
): PlanPreview {
    const factor = factorOf(opts);
    const normalDaily = Math.max(0, Number(base.allowanceWithoutPlans) || 0);
    const inert: PlanPreview = {
        plannedAllowance: 0, otherDaily: normalDaily, otherDays: 0, normalDaily, maxAmount: 0, fits: false, inWindow: false, shortfall: 0,
    };
    if (base.isStretchMode) return inert;

    const n = daysOf(base);
    const todayNum = localDayNumber(opts?.now ?? new Date());
    const targetNum = dayNumberFromKey(date);
    const inWindow = targetNum != null && targetNum >= todayNum && targetNum <= todayNum + n - 1;
    const wanted = Number.isFinite(Number(amount)) ? Math.max(0, Number(amount)) : 0;

    // Everything already planned EXCEPT this date (re-planning replaces, never adds).
    const others = plannedDaysInWindow(
        (existingPlans ?? []).filter(p => dayNumberFromKey(p?.date) !== targetNum),
        todayNum,
        n,
    );
    const pool = normalDaily * n;

    if (!inWindow || targetNum == null) {
        const spread = spreadPlannedPool(pool, n, others, todayNum);
        return {
            ...inert,
            otherDaily: others.length ? spread.shared : normalDaily,
            otherDays: Math.max(0, n - others.length),
        };
    }

    const sumOthers = others.reduce((total, p) => total + p.amount, 0);
    const maxRaw = pool - sumOthers - Math.max(0, n - others.length - 1) * normalDaily / 2;
    const maxAmount = floorMinor(Math.max(0, maxRaw), factor);

    const withThis = [...others, { dayNum: targetNum, amount: wanted }];
    const spread = spreadPlannedPool(pool, n, withThis, todayNum);
    return {
        plannedAllowance: targetNum === todayNum ? Math.min(wanted, pool) : wanted,
        otherDaily: spread.shared,
        otherDays: Math.max(0, n - withThis.length),
        normalDaily,
        maxAmount,
        fits: wanted <= maxAmount + 1e-9,
        inWindow: true,
        shortfall: Math.round(Math.max(0, sumOthers + wanted - pool) * factor) / factor,
    };
}

// ── comebackOffer ────────────────────────────────────────────────────────────

/** The slice of a SafeToSpendResult the comeback offer reads. */
export type ComebackResultInput = PlanPreviewBase & Pick<SafeToSpendResult,
    | 'dailyAllowance' | 'todaySpending' | 'projectedTomorrowAllowance'>
    & Partial<Pick<SafeToSpendResult,
        'projectedTomorrowWithoutPlans' | 'plannedToday' | 'plansAhead'>>;

export interface ComebackOffer {
    /** How far over today's number the user is (always > half a minor unit). */
    over: number;
    /** THE DEAL (stored as `daily_amount`): the plan-less pace for each of the next
     *  `days` days. The replay's pool is this × days, so a big day planned inside the
     *  comeback is subtracted cleanly and never twice. With no plan ahead it is
     *  exactly tomorrow's number. */
    dailyAmount: number;
    /** What an unplanned day will actually READ from tomorrow: equals `dailyAmount`
     *  unless a big day is planned ahead, which takes its share first. */
    unplannedDaily: number;
    /** Days in the comeback: tomorrow … the day before payday (daysRemaining − 1). */
    days: number;
    /** Tomorrow, 'YYYY-MM-DD'. */
    startDay: string;
    /** The day before payday, 'YYYY-MM-DD'. */
    endsOn: string;
    /** What an unplanned day read before today's overspend ("instead of £10"). */
    normalDaily: number;
}

/** What an unplanned day reads today: the plan-less allowance spread with today's and
 *  the coming plans in place. With no plans it is simply today's allowance. */
function unplannedDailyToday(result: ComebackResultInput, n: number, todayNum: number): number {
    const plans: PlannedDay[] = [...(result.plannedToday ? [result.plannedToday] : []), ...(result.plansAhead ?? [])];
    if (plans.length === 0) return Math.max(0, result.dailyAllowance);
    const inWindow = plannedDaysInWindow(plans, todayNum, n);
    return spreadPlannedPool(Math.max(0, result.allowanceWithoutPlans) * n, n, inWindow, todayNum).shared;
}

/**
 * The offer to get back on track after overspending today, or null.
 *
 * Null unless today is OVER (todaySpending − dailyAllowance > half a minor unit),
 * there is a tomorrow in this cycle (projectedTomorrowAllowance is null on the last
 * day) and there is still money to spread (a £0 pace is a zero state, not a deal).
 * Stretch mode has no plan entry. Today's number is the plan-aware one, so going
 * over on a planned day is "over" too — the hero decides which line to show.
 */
export function comebackOffer(result: ComebackResultInput, opts?: PlanHelperOptions): ComebackOffer | null {
    if (result.isStretchMode) return null;
    const over = result.todaySpending - result.dailyAllowance;
    if (!(over > halfUnit(opts))) return null;
    if (result.projectedTomorrowAllowance == null) return null;
    const n = daysOf(result);
    if (n < 2) return null;

    const dailyAmount = result.projectedTomorrowWithoutPlans ?? result.projectedTomorrowAllowance;
    if (!(dailyAmount > halfUnit(opts))) return null;

    const todayNum = localDayNumber(opts?.now ?? new Date());
    const ahead = plannedDaysInWindow(result.plansAhead ?? [], todayNum + 1, n - 1);
    return {
        over,
        dailyAmount,
        unplannedDaily: ahead.length
            ? spreadPlannedPool(dailyAmount * (n - 1), n - 1, ahead, todayNum + 1).shared
            : dailyAmount,
        days: n - 1,
        startDay: dayKeyFromNumber(todayNum + 1),
        endsOn: dayKeyFromNumber(todayNum + n - 1),
        normalDaily: unplannedDailyToday(result, n, todayNum),
    };
}

// ── comebackProgress ─────────────────────────────────────────────────────────

export type ComebackDot = 'kept' | 'over' | 'today' | 'ahead';

export interface ComebackProgress {
    /** Today is on/after the comeback's first day. False = "starts tomorrow". */
    started: boolean;
    /** 1-based day of the comeback today is (0 before it starts; the last day once finished). */
    dayIndex: number;
    totalDays: number;
    /** Finished days (before today) that stayed within their number. */
    kept: number;
    /** Finished days that went over. */
    missed: number;
    /** One dot per day. 'today' is the ring; it reads 'over' once today's spend has
     *  already passed the live allowance. */
    dots: ComebackDot[];
    /** Every day is behind us (today is after the last day). */
    finished: boolean;
    /** The last day was YESTERDAY: the one morning the "Comeback done" line shows. */
    finishedYesterday: boolean;
    /**
     * `false` ONLY when the replay lacked the transactions of days before the caller's
     * window (the history read failed, buildPlanState's `historyComplete: false`): kept,
     * missed and the dots are then withheld (0 / 0 / []), because a tally computed over
     * missing days would read every one of them as £0 and 'kept'. Absent = known.
     */
    tallyKnown?: boolean;
}

/**
 * A planned day as the replay reads it. `createdOn` (the LOCAL calendar day the plan was made,
 * 'YYYY-MM-DD') says from when the hero knew about it: absent = always known.
 */
export type ReplayBigDay = PlannedDay & { createdOn?: string | null };

const EMPTY_PROGRESS: ComebackProgress = {
    started: false, dayIndex: 0, totalDays: 0, kept: 0, missed: 0, dots: [], finished: false, finishedYesterday: false,
};

/**
 * Replay a comeback day by day against what the user actually spent.
 *
 * The deal is `daily_amount` for each of the plan's m days, so the pool starts at
 * pool₀ = daily_amount × m. For each PAST day d (the same rule the engine applies,
 * so a dot always agrees with what the hero showed that day):
 *
 *     allowance_d = big day ? min(its amount, pool_d)
 *                           : (pool_d − big days still ahead) ÷ unplanned days left (d included)
 *     kept        = spend_d ≤ allowance_d + half a minor unit
 *     pool_{d+1}  = pool_d − spend_d
 *
 * Overspending a day shrinks every later day (that is the point of the spread), so
 * one bad day does not mark the rest 'over' on its own. Today is NOT counted in
 * kept/missed: its dot is the ring, and it reads 'over' only when today's spend has
 * already passed `todayAllowance` (the LIVE engine figure, which wins over the
 * replay because bills and goals can move the real number mid-comeback).
 *
 * `spendByDay` is discretionarySpendByDay keyed 'YYYY-MM-DD'. A day with no key is
 * £0. `bigDays` are the active planned days (only those inside the comeback count).
 *
 * WHAT THE HERO KNEW. A day's dot must agree with the number the hero showed THAT day, so a
 * planned day still ahead of day d only takes its share of d's allowance if it existed by then
 * (`createdOn` before d). Without that, planning a night out on day 5 recomputed days 1-4
 * against a pool that already held its money and flipped "4 kept" into "4 over". The planned day
 * itself always reads its own amount. (An edit or a cancel after the fact still moves the past:
 * the table keeps no history of amounts.)
 */
export function comebackProgress(
    plan: Pick<SpendPlanRow, 'day' | 'ends_on' | 'daily_amount'>,
    spendByDay: Readonly<Record<string, number>>,
    todayKey: string,
    todayAllowance: number,
    bigDays: readonly ReplayBigDay[] | null | undefined,
    opts?: PlanHelperOptions,
): ComebackProgress {
    const startNum = dayNumberFromKey(plan.day);
    const endNum = dayNumberFromKey(plan.ends_on);
    const todayNum = dayNumberFromKey(todayKey);
    if (startNum == null || endNum == null || todayNum == null || endNum < startNum) return { ...EMPTY_PROGRESS };

    const eps = halfUnit(opts);
    const m = endNum - startNum + 1;

    // day -> amount, and from which local day the hero knew of it (null = always).
    const bigByDay = new Map<number, { amount: number; knownFrom: number | null }>();
    for (const b of bigDays ?? []) {
        const dn = dayNumberFromKey(b?.date);
        const amount = Number(b?.amount);
        if (dn == null || !Number.isFinite(amount) || amount < 0) continue;
        if (dn >= startNum && dn <= endNum) bigByDay.set(dn, { amount, knownFrom: dayNumberFromKey(b?.createdOn) });
    }

    let pool = (Number(plan.daily_amount) || 0) * m;
    const dots: ComebackDot[] = [];
    let kept = 0;
    let missed = 0;
    for (let i = 0; i < m; i++) {
        const dn = startNum + i;
        const spend = Math.max(0, Number(spendByDay[dayKeyFromNumber(dn)]) || 0);
        if (dn > todayNum) {
            dots.push('ahead');
            continue;
        }
        if (dn === todayNum) {
            dots.push(spend <= Math.max(0, todayAllowance) + eps ? 'today' : 'over');
            continue;
        }
        let allowance: number;
        const planned = bigByDay.get(dn);
        if (planned !== undefined) {
            allowance = Math.min(planned.amount, Math.max(0, pool));
        } else {
            let bigAhead = 0;
            let bigLeft = 0;
            for (const [bigNum, big] of bigByDay) {
                // Ahead of d AND already planned on the morning of d (the number the hero showed).
                if (bigNum > dn && (big.knownFrom == null || big.knownFrom < dn)) { bigAhead += big.amount; bigLeft++; }
            }
            const unplannedLeft = Math.max(1, (endNum - dn + 1) - bigLeft);
            allowance = Math.max(0, (pool - bigAhead) / unplannedLeft);
        }
        if (spend <= allowance + eps) { dots.push('kept'); kept++; } else { dots.push('over'); missed++; }
        pool -= spend;
    }

    return {
        started: todayNum >= startNum,
        dayIndex: todayNum < startNum ? 0 : Math.min(m, todayNum - startNum + 1),
        totalDays: m,
        kept,
        missed,
        dots,
        finished: todayNum > endNum,
        finishedYesterday: todayNum === endNum + 1,
    };
}

// ── bigDayResult ─────────────────────────────────────────────────────────────

export interface BigDayResult {
    /** under / over / exact: the planned day vs what was spent. 'ask' = a MANUAL user
     *  with nothing logged that day → show "How much did it cost?" instead of a result. */
    kind: 'under' | 'over' | 'exact' | 'ask';
    /** What was spent that day (discretionary, 0 for 'ask'). */
    spent: number;
    /** The ABSOLUTE gap |amount − spent| (0 for 'exact' and 'ask'): "£4 went back"
     *  for under, "£8 over" for over. */
    diff: number;
}

/**
 * How a planned day turned out. `spendThatDay` is that day's discretionary spend
 * (discretionarySpendByDay), `hasUserLoggedThatDay` whether the user themselves
 * logged anything (userLoggedSpendByDay ≥ half a minor unit) and `hasLinkedCash`
 * whether a live bank account feeds the spend. A linked user with £0 spent really
 * spent £0 (everything went back); a manual user with nothing logged has told us
 * nothing, so the answer is to ask — not to claim the whole plan "went back".
 */
export function bigDayResult(
    plan: { amount: number },
    spendThatDay: number,
    hasUserLoggedThatDay: boolean,
    hasLinkedCash: boolean,
    opts?: PlanHelperOptions,
): BigDayResult {
    const eps = halfUnit(opts);
    const spent = Math.max(0, Number(spendThatDay) || 0);
    if (spent < eps && !hasUserLoggedThatDay && !hasLinkedCash) return { kind: 'ask', spent: 0, diff: 0 };
    const gap = Math.abs((Number(plan.amount) || 0) - spent);
    if (gap <= eps) return { kind: 'exact', spent, diff: 0 };
    return { kind: spent < (Number(plan.amount) || 0) ? 'under' : 'over', spent, diff: gap };
}

// ── easiestCut ───────────────────────────────────────────────────────────────

export interface EasiestCut {
    /** A canonical category: 'Food' | 'Shopping' | 'Entertainment'. */
    category: string;
    /** How many fewer purchases of it would cover the overspend (1–3). */
    count: number;
    /** The user's typical (median) purchase there, major units. */
    typical: number;
}

/** Categories a person can cut without it being a bill. Canonical names
 *  (lib/budgetCategories): Bills, Housing, Transport, Subscriptions, Savings, Health,
 *  Other, debt payments, balance adjustments and pot/goal transfers are NOT here. */
const DISCRETIONARY: ReadonlySet<string> = new Set(['Food', 'Shopping', 'Entertainment']);

/** Groceries live inside the canonical Food category, so Food rows are told apart by
 *  text: a supermarket shop is not "one fewer takeaway". */
const GROCERY_TEXT =
    /\b(grocer(?:y|ies)|supermarkets?|tesco|sainsbury'?s?|asda|aldi|lidl|morrisons?|waitrose|co-?op|iceland|ocado|spar|costco|whole foods|kroger|walmart|m&s food|marks (?:&|and) spencer food)\b/i;

const EASIEST_CUT_DAYS = 30;
const EASIEST_CUT_MAX_COUNT = 3;

const median = (sorted: number[]): number => {
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/**
 * The one tip on the comeback sheet: "Easiest way: 1 fewer takeaway. You usually
 * spend £14 there." Looks at the last 30 local days of countable home-currency
 * spend in discretionary categories only, needs ≥ 2 purchases in a category,
 * takes the one with the biggest total, and says how many median-sized purchases
 * cover `over`. null when nothing qualifies or it would take more than 3 (a tip
 * the data does not support is not a tip).
 */
export function easiestCut(
    transactions: readonly (SafeToSpendTxn & { exclude_from_budget?: boolean | null })[] | null | undefined,
    over: number,
    now: Date,
    homeCurrency?: string | null,
): EasiestCut | null {
    if (!(over > 0)) return null;
    const sinceNum = localDayNumber(now) - EASIEST_CUT_DAYS;
    const nowNum = localDayNumber(now);

    const byCategory = new Map<string, number[]>();
    for (const t of transactions ?? []) {
        if (!countsTowardHomeSpend(t, homeCurrency)) continue;
        if (AUTO_BILLED_MARKER.test(t.description ?? '')) continue;
        const when = new Date(t.created_at);
        if (Number.isNaN(when.getTime())) continue;
        const dn = localDayNumber(when);
        if (dn < sinceNum || dn > nowNum) continue;

        const category = canonicalizeTransactionCategory(t.category ?? '');
        if (!DISCRETIONARY.has(category)) continue;
        if (category === 'Food' && GROCERY_TEXT.test(`${t.category ?? ''} ${t.merchant ?? ''} ${t.description ?? ''}`)) continue;

        const amount = Math.abs(Number(t.amount));
        if (!Number.isFinite(amount) || amount <= 0) continue;
        const list = byCategory.get(category);
        if (list) list.push(amount); else byCategory.set(category, [amount]);
    }

    let best: { category: string; total: number; amounts: number[] } | null = null;
    for (const [category, amounts] of byCategory) {
        if (amounts.length < 2) continue;
        const total = amounts.reduce((sum, a) => sum + a, 0);
        if (!best || total > best.total) best = { category, total, amounts };
    }
    if (!best) return null;

    const typical = median([...best.amounts].sort((a, b) => a - b));
    if (!(typical > 0)) return null;
    const count = Math.max(1, Math.ceil(over / typical - 1e-9));
    if (count > EASIEST_CUT_MAX_COUNT) return null;
    return { category: best.category, count, typical };
}

// ── Spend per day ────────────────────────────────────────────────────────────

/**
 * DISCRETIONARY spend per local day: countable home-currency spend minus the part
 * of that day's rows a tracked subscription absorbed — exactly the engine's own
 * `todaySpending` rule (countsTowardHomeSpend rows, minus
 * sumTrackedSubscriptionCharges anchored at that day), applied to every day, so
 * a day's figure here can never disagree with what the hero drained that day.
 *
 * Returns { 'YYYY-MM-DD': amount } for days in [fromDay, throughDay] (no upper bound
 * when `throughDay` is omitted); a day with no spend is absent.
 */
export function discretionarySpendByDay(
    transactions: readonly SafeToSpendTxn[] | null | undefined,
    subscriptions: SafeToSpendSubscription[] | null | undefined,
    homeCurrency: string | null | undefined,
    fromDay: Date,
    throughDay?: Date | null,
): Record<string, number> {
    const fromNum = localDayNumber(fromDay);
    const throughNum = throughDay ? localDayNumber(throughDay) : Infinity;
    const buckets = new Map<number, SafeToSpendTxn[]>();
    for (const t of transactions ?? []) {
        if (!countsTowardHomeSpend(t, homeCurrency)) continue;
        const when = new Date(t.created_at);
        if (Number.isNaN(when.getTime())) continue;
        const dn = localDayNumber(when);
        if (dn < fromNum || dn > throughNum) continue;
        const list = buckets.get(dn);
        if (list) list.push(t); else buckets.set(dn, [t]);
    }
    const out: Record<string, number> = {};
    for (const [dn, rows] of buckets) {
        const gross = rows.reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0);
        const first = new Date(rows[0].created_at);
        const dayStart = new Date(first.getFullYear(), first.getMonth(), first.getDate());
        const absorbed = sumTrackedSubscriptionCharges(rows, subscriptions, homeCurrency, dayStart).total;
        out[dayKeyFromNumber(dn)] = Math.max(0, gross - absorbed);
    }
    return out;
}

/**
 * What the USER logged per local day: the engine's own userLoggedByDay (countable
 * spend minus auto-billed rows and tracked-subscription charges, matched per day),
 * keyed 'YYYY-MM-DD'. Only used to tell "logged nothing" from "spent nothing" for
 * bigDayResult's 'ask'.
 */
export function userLoggedSpendByDay(
    transactions: readonly SafeToSpendTxn[] | null | undefined,
    subscriptions: SafeToSpendSubscription[] | null | undefined,
    homeCurrency: string | null | undefined,
    fromDay: Date,
    throughDay: Date,
): Record<string, number> {
    const rows = (transactions ?? []).filter(t => countsTowardHomeSpend(t, homeCurrency));
    const byNum = userLoggedByDay(rows, subscriptions, homeCurrency, fromDay, localDayNumber(throughDay));
    const out: Record<string, number> = {};
    for (const [dn, amount] of byNum) out[dayKeyFromNumber(dn)] = amount;
    return out;
}

// ── Everything the hero / Atlas need, derived once ───────────────────────────

/** The slice of the engine result buildPlanState reads. */
export type PlanStateResultInput = ComebackResultInput & Pick<SafeToSpendResult,
    | 'allowanceWithoutPlans' | 'plannedToday' | 'plansAhead' | 'planAdjustment' | 'planShortfall'>;

export interface PlanState {
    /** False for stretch mode (no payday to spread over). The caller also ANDs "no
     *  active runway": that state lives outside the engine. */
    supported: boolean;
    /** The active rows the loader read (raw). */
    rows: SpendPlanRow[];
    plannedToday: PlannedDay | null;
    plansAhead: PlannedDay[];
    allowanceWithoutPlans: number;
    planAdjustment: number;
    planShortfall: number;
    /** The latest active comeback row (may be finished: see comebackProgress.finished). */
    activeComeback: SpendPlanRow | null;
    comebackProgress: ComebackProgress | null;
    /** Yesterday's planned day, for the morning-after line. */
    yesterdayBigDay: SpendPlanRow | null;
    yesterdayBigDayResult: BigDayResult | null;
    /** Set when today is over and a comeback can be offered; `cut` is the tip (or null). */
    comebackOffer: (ComebackOffer & { cut: EasiestCut | null }) | null;
}

/**
 * Derive everything the plan UI needs from one engine result + the loaded rows and
 * transactions (shared by the dashboard hook and Atlas, so both read one story).
 * `transactions` + `olderTransactions` must together reach back to the comeback's first
 * day and to yesterday for those answers to be right: a caller whose window starts later
 * fetches the older days with planHistoryNeedFrom (lib/safeToSpendInputs.ts
 * fetchPlanHistoryTransactions) and passes them as `olderTransactions`; if that read
 * failed it passes `historyComplete: false` and the tally is withheld, never guessed.
 */
export function buildPlanState(args: {
    result: PlanStateResultInput;
    rows: readonly SpendPlanRow[] | null | undefined;
    transactions: readonly SafeToSpendTxn[] | null | undefined;
    /** Spend from days BEFORE `transactions` starts (planHistoryNeedFrom → fetchPlanHistoryTransactions):
     *  the comeback's earlier days and yesterday's big day. Read by this function only; never an
     *  engine input. */
    olderTransactions?: readonly SafeToSpendTxn[] | null;
    /** false = the older read failed: the comeback's tally and yesterday's result are withheld
     *  (never computed over missing days). Default true. */
    historyComplete?: boolean;
    subscriptions: SafeToSpendSubscription[] | null | undefined;
    homeCurrency: string | null | undefined;
    hasLinkedCash: boolean;
    now: Date;
    minorUnitFactor?: number;
}): PlanState {
    const { result, now, homeCurrency } = args;
    const opts: PlanHelperOptions = { now, minorUnitFactor: args.minorUnitFactor };
    const historyComplete = args.historyComplete !== false;
    const transactions: readonly SafeToSpendTxn[] | null | undefined = args.olderTransactions?.length
        ? [...args.olderTransactions, ...(args.transactions ?? [])]
        : args.transactions;
    const rows = [...(args.rows ?? [])];
    const todayKey = localDayKey(now);
    const todayNum = localDayNumber(now);
    const bigDays = plannedDaysFromRows(rows, homeCurrency);
    // When each plan was made (the user's LOCAL day): the replay judges a past day by what the
    // hero knew that day, not by plans made since.
    const madeOn = new Map<string, string | null>();
    for (const row of rows) {
        const made = row.created_at ? new Date(row.created_at) : null;
        madeOn.set(row.id, made && !Number.isNaN(made.getTime()) ? localDayKey(made) : null);
    }
    const replayBigDays: ReplayBigDay[] = bigDays.map(p => ({ ...p, createdOn: p.id ? madeOn.get(p.id) ?? null : null }));

    const activeComeback = latestActiveComeback(rows);
    let progress: ComebackProgress | null = null;
    if (activeComeback) {
        const startNum = dayNumberFromKey(activeComeback.day);
        const spend = startNum == null
            ? {}
            : discretionarySpendByDay(
                transactions, args.subscriptions, homeCurrency,
                new Date(now.getFullYear(), now.getMonth(), now.getDate() - (todayNum - startNum)), now);
        progress = comebackProgress(activeComeback, spend, todayKey, result.dailyAllowance, replayBigDays, opts);
        // Days the read could not reach count as £0 and 'kept': withhold the tally, keep the day count.
        if (!historyComplete) progress = { ...progress, kept: 0, missed: 0, dots: [], tallyKnown: false };
    }

    const yesterdayRow = yesterdayBigDayRow(rows, now);
    let yesterdayResult: BigDayResult | null = null;
    // Without the older rows yesterday's spend may be unread: no result rather than a wrong one.
    if (yesterdayRow && historyComplete) {
        const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
        const key = localDayKey(yesterday);
        const spent = discretionarySpendByDay(transactions, args.subscriptions, homeCurrency, yesterday, yesterday)[key] ?? 0;
        const logged = userLoggedSpendByDay(transactions, args.subscriptions, homeCurrency, yesterday, yesterday)[key] ?? 0;
        yesterdayResult = bigDayResult(yesterdayRow, spent, logged >= halfUnit(opts), args.hasLinkedCash, opts);
    }

    const offer = comebackOffer(result, opts);
    return {
        supported: !result.isStretchMode,
        rows,
        plannedToday: result.plannedToday ?? null,
        plansAhead: result.plansAhead ?? [],
        allowanceWithoutPlans: result.allowanceWithoutPlans,
        planAdjustment: result.planAdjustment,
        planShortfall: result.planShortfall,
        activeComeback,
        comebackProgress: progress,
        yesterdayBigDay: yesterdayRow,
        yesterdayBigDayResult: yesterdayResult,
        comebackOffer: offer
            ? { ...offer, cut: easiestCut(transactions as SafeToSpendTxn[], offer.over, now, homeCurrency) }
            : null,
    };
}
