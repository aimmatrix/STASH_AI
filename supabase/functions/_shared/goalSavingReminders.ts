// supabase/functions/_shared/goalSavingReminders.ts
//
// Pure rules for the goal-saving-reminders edge function: who is due today, in which
// local hour a push may go, how several goals bundle into one push, the lock-screen copy
// and how a send outcome is classified. No Deno, no network, no clock reads, so jest
// imports it directly (__tests__/goalSavingReminders.test.ts).
//
// Day maths mirrors lib/goalCoach/schedule.ts and utils/calendarDays.ts (Deno cannot
// import from lib/, so the small helpers are copied; a test pins them to the same
// answers): days are 'YYYY-MM-DD' keys turned into UTC day numbers, so nothing shifts
// across a clock change, and monthly means "the same day of the month as first_due_date,
// clamped to the month's end, re-anchored every month" (31 Jan -> 28 Feb -> 31 Mar).
//
// Privacy: the copy never contains a goal name or an amount. Specifics appear only after
// the user opens the app.

// ─── Constants ──────────────────────────────────────────────────────────────

export const GOAL_REMINDER_PUSH_TYPE = 'goal_saving_reminder';
/** The user's local hour in which a reminder may go (09:00-09:59). */
export const GOAL_REMINDER_LOCAL_HOUR = 9;
/** Used when profiles.timezone is empty or not a real IANA zone. */
export const DEFAULT_REMINDER_TIME_ZONE = 'Europe/London';
/** goalIds carried in the push payload (the copy still counts every due goal). */
export const MAX_GOALS_IN_PAYLOAD = 20;
/** How far back contributions are read; a monthly period is at most ~32 days. */
export const CONTRIBUTION_LOOKBACK_DAYS = 40;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type PlanCadence = 'weekly' | 'fortnightly' | 'monthly' | 'when_paid';

// ─── Local clock (profiles.timezone) ────────────────────────────────────────

const CLOCK_FORMATTERS = new Map<string, Intl.DateTimeFormat>();

/** A usable IANA zone: the stored one if Intl accepts it, otherwise Europe/London. */
export function resolveTimeZone(tz: string | null | undefined): string {
    const zone = typeof tz === 'string' ? tz.trim() : '';
    if (!zone) return DEFAULT_REMINDER_TIME_ZONE;
    if (CLOCK_FORMATTERS.has(zone)) return zone;
    try {
        CLOCK_FORMATTERS.set(zone, makeFormatter(zone));
        return zone;
    } catch {
        return DEFAULT_REMINDER_TIME_ZONE;
    }
}

function makeFormatter(zone: string): Intl.DateTimeFormat {
    return new Intl.DateTimeFormat('en-GB', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        hourCycle: 'h23',
    });
}

function formatterFor(zone: string): Intl.DateTimeFormat {
    let fmt = CLOCK_FORMATTERS.get(zone);
    if (!fmt) {
        fmt = makeFormatter(zone);
        CLOCK_FORMATTERS.set(zone, fmt);
    }
    return fmt;
}

export interface LocalClock {
    /** The user's calendar day as 'YYYY-MM-DD'. */
    dateKey: string;
    /** 0-23. */
    hour: number;
}

/** The instant `date` as the user's local calendar day + hour. null for an invalid date. */
export function localClock(date: Date, tz: string | null | undefined): LocalClock | null {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
    const parts = formatterFor(resolveTimeZone(tz)).formatToParts(date);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const hour = parseInt(get('hour'), 10) % 24; // some engines print 24 at midnight
    if (!Number.isInteger(hour)) return null;
    return { dateKey: `${get('year')}-${get('month')}-${get('day')}`, hour };
}

/** True when this run falls inside the user's local 09:00-09:59 send window. */
export function isGoalReminderHour(now: Date, tz: string | null | undefined): boolean {
    return localClock(now, tz)?.hour === GOAL_REMINDER_LOCAL_HOUR;
}

/** The dedupe key for the (user, reminder period) pair: the user's local date. */
export function reminderPeriodKey(now: Date, tz: string | null | undefined): string | null {
    return localClock(now, tz)?.dateKey ?? null;
}

// ─── Calendar-day helpers (copy of utils/calendarDays.ts) ───────────────────

export function dayNumberFromKey(key: string | null | undefined): number | null {
    if (typeof key !== 'string') return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(key);
    if (!m) return null;
    const year = Number(m[1]);
    const month = Number(m[2]) - 1;
    const day = Number(m[3]);
    const utc = Date.UTC(year, month, day);
    const check = new Date(utc);
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month || check.getUTCDate() !== day) return null;
    return Math.floor(utc / MS_PER_DAY);
}

export function dayKeyFromNumber(dayNum: number): string {
    return new Date(dayNum * MS_PER_DAY).toISOString().slice(0, 10);
}

function daysInMonth(year: number, monthIndex: number): number {
    return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/** The n-th monthly date from an anchor key, day clamped to the month's end. */
export function addMonthsClamped(anchorKey: string, n: number): string {
    const [y, m, d] = anchorKey.split('-').map(Number);
    const total = (m - 1) + n;
    const year = y + Math.floor(total / 12);
    const month = ((total % 12) + 12) % 12;
    const day = Math.min(d, daysInMonth(year, month));
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// ─── Is this plan due today? ────────────────────────────────────────────────

export interface DueResult {
    due: boolean;
    /**
     * First local day whose contributions count toward today's due date: the day after the
     * previous scheduled date (so saving ahead counts), or today for a first or payday
     * occurrence. null when not due.
     */
    periodStartKey: string | null;
}

const NOT_DUE: DueResult = { due: false, periodStartKey: null };

/**
 * Scheduled cadences are due on first_due_date + k periods. when_paid is due only when
 * the caller says the user's known payday is today; it never invents a date.
 */
export function dueToday(
    plan: { cadence: string; first_due_date: string | null },
    todayKey: string,
    paydayToday: boolean,
): DueResult {
    const today = dayNumberFromKey(todayKey);
    if (today === null) return NOT_DUE;

    if (plan.cadence === 'when_paid') {
        return paydayToday ? { due: true, periodStartKey: todayKey } : NOT_DUE;
    }

    const first = dayNumberFromKey(plan.first_due_date);
    if (first === null || today < first) return NOT_DUE;

    if (plan.cadence === 'weekly' || plan.cadence === 'fortnightly') {
        const step = plan.cadence === 'weekly' ? 7 : 14;
        const diff = today - first;
        if (diff % step !== 0) return NOT_DUE;
        return { due: true, periodStartKey: diff === 0 ? todayKey : dayKeyFromNumber(today - step + 1) };
    }

    if (plan.cadence === 'monthly') {
        const firstKey = dayKeyFromNumber(first);
        const [fy, fm] = firstKey.split('-').map(Number);
        const [ty, tm] = todayKey.split('-').map(Number);
        const k = (ty - fy) * 12 + (tm - fm);
        if (k < 0 || addMonthsClamped(firstKey, k) !== dayKeyFromNumber(today)) return NOT_DUE;
        if (k === 0) return { due: true, periodStartKey: todayKey };
        const previous = dayNumberFromKey(addMonthsClamped(firstKey, k - 1)) as number;
        return { due: true, periodStartKey: dayKeyFromNumber(previous + 1) };
    }

    return NOT_DUE;
}

// ─── Known payday (when_paid plans) ─────────────────────────────────────────

export interface PaydayProfile {
    next_payday?: string | null;
    pay_day?: number | string | null;
    pay_frequency?: string | null;
    working_days_only?: boolean | null;
}

/**
 * A stored payday as the user's calendar day. A bare date is that day; a timestamptz at
 * exactly 00:00:00 UTC is a date stored as UTC; any other instant is read in the USER's
 * zone (a BST midnight stored as 23:00Z is the next day). Mirrors parseStoredDate in
 * utils/payCycle.ts, with the user's zone instead of the server's.
 */
export function storedDateKey(value: string | null | undefined, tz: string | null | undefined): string | null {
    if (typeof value !== 'string') return null;
    const text = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return dayNumberFromKey(text) === null ? null : text;
    const stamp = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i.exec(text);
    if (!stamp) return null;
    const [, leading, hh, mm, ss, frac, offset] = stamp;
    if (dayNumberFromKey(leading) === null) return null;
    if (!offset) return leading; // wall-clock time with no zone: the date it spells
    const isUtc = /^(Z|[+-]00(:?00)?)$/i.test(offset);
    const isMidnight = Number(hh) === 0 && Number(mm) === 0 && Number(ss ?? 0) === 0 && Number(frac ?? 0) === 0;
    if (isMidnight && isUtc) return leading;
    const normalised = offset.toUpperCase() === 'Z' ? 'Z'
        : offset.length === 3 ? `${offset}:00`
            : offset.length === 5 ? `${offset.slice(0, 3)}:${offset.slice(3)}`
                : offset;
    const instant = new Date(`${leading}T${hh}:${mm}:${ss ?? '00'}${frac ? `.${frac}` : ''}${normalised}`);
    return localClock(instant, tz)?.dateKey ?? leading;
}

function payDayOfMonth(value: PaydayProfile['pay_day']): number | null {
    if (value === null || value === undefined) return null;
    if (typeof value === 'string' && value.trim() === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(31, Math.max(1, Math.floor(n))) : null;
}

/** The payday of a payroll month, moved to the preceding Friday when working-days-only. */
function monthlyPaydayNumber(year: number, monthIndex: number, payDay: number, workingDaysOnly: boolean): number {
    let n = dayNumberFromKey(
        `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(Math.min(payDay, daysInMonth(year, monthIndex))).padStart(2, '0')}`,
    ) as number;
    if (workingDaysOnly) {
        // 1970-01-01 was a Thursday: (n + 4) % 7 === 0 is Sunday, === 6 is Saturday.
        while (((n + 4) % 7 + 7) % 7 === 0 || ((n + 4) % 7 + 7) % 7 === 6) n -= 1;
    }
    return n;
}

/**
 * True only when the user's OWN stored pay settings say today is a payday:
 *  - weekly / biweekly: today is a whole number of 7 / 14-day steps from the next_payday anchor
 *    (cadence is preserved even when the stored date is stale; same rule as payday-autosave);
 *  - monthly (or no frequency stored): pay_day of month, clamped to the month's end and shifted
 *    to the preceding working day when working_days_only, or next_payday is exactly today;
 *  - irregular / on-demand / other: never. There is no defensible date, so no reminder.
 */
export function isPaydayToday(
    profile: PaydayProfile | null | undefined,
    todayKey: string,
    tz: string | null | undefined,
): boolean {
    if (!profile) return false;
    const today = dayNumberFromKey(todayKey);
    if (today === null) return false;
    const freq = (profile.pay_frequency ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    const anchorKey = storedDateKey(profile.next_payday, tz);
    const anchor = dayNumberFromKey(anchorKey);

    if (freq === 'weekly' || freq === 'biweekly' || freq === 'bi_weekly' || freq === 'fortnightly') {
        if (anchor === null) return false;
        const step = freq === 'weekly' ? 7 : 14;
        return (((today - anchor) % step) + step) % step === 0;
    }
    if (freq !== '' && freq !== 'monthly') return false;

    if (anchor !== null && anchor === today) return true;
    const payDay = payDayOfMonth(profile.pay_day);
    if (payDay === null) return false;
    const [y, m] = todayKey.split('-').map(Number);
    const workingDaysOnly = profile.working_days_only === true;
    // A working-days shift only ever moves a payday EARLIER, so this month's and next
    // month's paydays are the only two that can land on today.
    const next = new Date(Date.UTC(y, m, 1));
    return monthlyPaydayNumber(y, m - 1, payDay, workingDaysOnly) === today
        || monthlyPaydayNumber(next.getUTCFullYear(), next.getUTCMonth(), payDay, workingDaysOnly) === today;
}

// ─── Per-plan decision ──────────────────────────────────────────────────────

export interface PlanInput {
    amount: number;
    cadence: string;
    first_due_date: string | null;
    snoozed_until: string | null;
    status: string;
    reminders: string;
    push_reminders: boolean | null;
    accepted_at?: string | null;
}

export interface GoalInput {
    archived_at: string | null;
    completed_at: string | null;
    current_amount: number | null;
    target_amount: number | null;
}

export interface ContributionRow {
    amount: number;
    created_at: string;
}

export type SkipReason =
    | 'plan_inactive'
    | 'reminders_off'
    | 'push_off'
    | 'goal_missing'
    | 'goal_archived'
    | 'goal_complete'
    | 'accepted_today'
    | 'not_member'
    | 'snoozed'
    | 'not_due'
    | 'already_recorded';

export type Precheck =
    | { ok: true; periodStartKey: string }
    | { ok: false; reason: SkipReason };

/**
 * Every eligibility rule that needs no contribution history. A survivor is "due today";
 * the caller then fetches contributions for the survivors only and applies
 * isPeriodRecorded.
 */
export function precheckPlan(args: {
    plan: PlanInput;
    goal: GoalInput | null;
    /** The plan's user still owns the goal or is still a contributor on it. */
    isMember: boolean;
    todayKey: string;
    paydayToday: boolean;
    /** The user's zone: "accepted today" is a local-date question. */
    tz?: string | null;
}): Precheck {
    const { plan, goal, isMember, todayKey, paydayToday, tz } = args;
    if (plan.status !== 'active') return { ok: false, reason: 'plan_inactive' };
    if (plan.reminders === 'off') return { ok: false, reason: 'reminders_off' };
    if (plan.push_reminders === false) return { ok: false, reason: 'push_off' };
    if (!goal) return { ok: false, reason: 'goal_missing' };
    if (goal.archived_at) return { ok: false, reason: 'goal_archived' };
    const target = Number(goal.target_amount ?? 0);
    const current = Number(goal.current_amount ?? 0);
    if (goal.completed_at || (target > 0 && current >= target)) return { ok: false, reason: 'goal_complete' };
    if (!isMember) return { ok: false, reason: 'not_member' };
    // Snoozed through the snoozed_until day, inclusive (the in-app prompt hides until then).
    if (plan.snoozed_until && plan.snoozed_until.slice(0, 10) >= todayKey) return { ok: false, reason: 'snoozed' };
    const due = dueToday(plan, todayKey, paydayToday);
    if (!due.due || !due.periodStartKey) return { ok: false, reason: 'not_due' };
    // Set up today with a first date of today: they have just seen it, don't push minutes later.
    if (storedDateKey(plan.accepted_at, tz) === todayKey) return { ok: false, reason: 'accepted_today' };
    return { ok: true, periodStartKey: due.periodStartKey };
}

/**
 * Has the user already recorded at least the planned amount for this period? Sums the
 * user's own positive contributions whose LOCAL date falls in [periodStartKey, todayKey].
 * A tiny epsilon absorbs numeric(14,3) rounding.
 */
export function isPeriodRecorded(args: {
    planAmount: number;
    contributions: ContributionRow[];
    periodStartKey: string;
    todayKey: string;
    tz: string | null | undefined;
}): boolean {
    const start = dayNumberFromKey(args.periodStartKey);
    const end = dayNumberFromKey(args.todayKey);
    if (start === null || end === null) return false;
    let total = 0;
    for (const c of args.contributions) {
        const amount = Number(c.amount);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        const day = dayNumberFromKey(localClock(new Date(c.created_at), args.tz)?.dateKey);
        if (day !== null && day >= start && day <= end) total += amount;
    }
    return total + 0.0005 >= Number(args.planAmount);
}

/** precheckPlan + isPeriodRecorded in one call (what the tests and any single-plan caller use). */
export function decideGoalReminder(args: {
    plan: PlanInput;
    goal: GoalInput | null;
    isMember: boolean;
    todayKey: string;
    paydayToday: boolean;
    contributions: ContributionRow[];
    tz: string | null | undefined;
}): { send: true } | { send: false; reason: SkipReason } {
    const pre = precheckPlan(args);
    if (!pre.ok) return { send: false, reason: pre.reason };
    const recorded = isPeriodRecorded({
        planAmount: args.plan.amount,
        contributions: args.contributions,
        periodStartKey: pre.periodStartKey,
        todayKey: args.todayKey,
        tz: args.tz,
    });
    return recorded ? { send: false, reason: 'already_recorded' } : { send: true };
}

// ─── Bundling, payload and copy ─────────────────────────────────────────────

export interface UserBundle {
    /** Goal ids for the payload: sorted for a stable order, capped at MAX_GOALS_IN_PAYLOAD. */
    goalIds: string[];
    /** Every due goal, used in the copy. */
    count: number;
}

/** One bundle per user: all due goals together, so more goals never means more pushes. */
export function bundleDueGoals(dueGoalIds: string[]): UserBundle | null {
    const unique = [...new Set(dueGoalIds)].sort();
    if (unique.length === 0) return null;
    return { goalIds: unique.slice(0, MAX_GOALS_IN_PAYLOAD), count: unique.length };
}

export interface GoalReminderPayload {
    type: typeof GOAL_REMINDER_PUSH_TYPE;
    goalIds: string[];
    periodKey: string;
}

export function buildReminderPayload(goalIds: string[], periodKey: string): GoalReminderPayload {
    return { type: GOAL_REMINDER_PUSH_TYPE, goalIds, periodKey };
}

interface ReminderCopy { title: string; one: string; many: string }

// Lock-screen copy. No goal names, no amounts. 'Record', never 'Save' or 'Move': Stash
// tracks savings, it never moves money. The multi-goal wording avoids plural agreement
// where a language would need several forms.
const GOAL_REMINDER_COPY: Record<string, ReminderCopy> = {
    en: {
        title: 'Time to record your savings',
        one: 'You have a saving planned today. Tap to record it.',
        many: 'You have {count} savings planned today. Tap to record them.',
    },
    ar: {
        title: 'حان وقت تسجيل مدخراتك',
        one: 'لديك ادخار مخطط له اليوم. اضغط لتسجيله.',
        many: 'ادخارات مخططة لليوم: {count}. اضغط لتسجيلها.',
    },
    de: {
        title: 'Zeit, deine Ersparnisse einzutragen',
        one: 'Heute ist eine Ersparnis geplant. Tippe, um sie einzutragen.',
        many: 'Heute sind {count} Ersparnisse geplant. Tippe, um sie einzutragen.',
    },
    es: {
        title: 'Es hora de registrar tus ahorros',
        one: 'Tienes un ahorro planificado para hoy. Toca para registrarlo.',
        many: 'Tienes {count} ahorros planificados para hoy. Toca para registrarlos.',
    },
    fr: {
        title: 'C’est le moment de noter ton épargne',
        one: 'Tu as une épargne prévue aujourd’hui. Touche pour la noter.',
        many: 'Tu as {count} épargnes prévues aujourd’hui. Touche pour les noter.',
    },
    it: {
        title: 'È ora di registrare i tuoi risparmi',
        one: 'Hai un risparmio previsto per oggi. Tocca per registrarlo.',
        many: 'Hai {count} risparmi previsti per oggi. Tocca per registrarli.',
    },
    nl: {
        title: 'Tijd om je spaargeld te noteren',
        one: 'Je hebt vandaag een spaarmoment gepland. Tik om het te noteren.',
        many: 'Je hebt vandaag {count} spaarmomenten gepland. Tik om ze te noteren.',
    },
    tr: {
        title: 'Birikimini kaydetme zamanı',
        one: 'Bugün planlanmış bir birikimin var. Kaydetmek için dokun.',
        many: 'Bugün planlanmış {count} birikimin var. Kaydetmek için dokun.',
    },
};

export const GOAL_REMINDER_LANGUAGES = Object.keys(GOAL_REMINDER_COPY);

/** Title + body for the user's language (English when unknown), for `count` due goals. */
export function goalReminderCopy(language: string | null | undefined, count: number): { title: string; body: string } {
    const code = (language ?? '').trim().toLowerCase().split(/[-_]/)[0];
    const copy = GOAL_REMINDER_COPY[code] ?? GOAL_REMINDER_COPY.en;
    const body = count > 1 ? copy.many.replace('{count}', String(count)) : copy.one;
    return { title: copy.title, body };
}

// ─── Send outcome ───────────────────────────────────────────────────────────

export type DeliveryStatus = 'sent' | 'failed' | 'uncertain';

/**
 * Map what sendPushAndReconcile reported to the log status.
 *  - Expo accepted at least one ticket           -> sent
 *  - the call threw (network/HTTP failure: the answer is lost, the push may have gone) -> uncertain
 *  - Expo answered and rejected every ticket     -> failed
 *  - anything else (nothing accepted, nothing rejected) -> uncertain
 * An uncertain row is never resent.
 */
export function classifySendOutcome(outcome: { threw: boolean; okCount: number; errorCount: number }): DeliveryStatus {
    if (outcome.threw) return 'uncertain';
    if (outcome.okCount > 0) return 'sent';
    if (outcome.errorCount > 0) return 'failed';
    return 'uncertain';
}
