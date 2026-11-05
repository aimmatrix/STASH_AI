// lib/goalCoach/schedule.ts
//
// Contribution schedules for goal plans: which calendar days a plan asks for
// money on, how many of those fall on or before a deadline, what that means
// per contribution, and when a chosen amount would finish the goal.
//
// Pure, and exact:
//   • Money is integer MINOR units (pence, baisa) via currencyMinorUnitFactor,
//     so a £360 goal at £60 a week is six contributions, never 5.9999.
//   • Days are 'YYYY-MM-DD' keys turned into day numbers (utils/calendarDays),
//     so a schedule never shifts across a clock change and "today" is the
//     caller's LOCAL calendar day (the caller passes the key; nothing here reads
//     a clock).
//   • Monthly means the same day of the month, clamped to the month's end and
//     re-anchored every month (31 Jan → 28/29 Feb → 31 Mar), never "4 weeks".
//
// 'when_paid' is a trigger, not a schedule: irregular income has no defensible
// set of future dates, so it produces no dates and no finish estimate.

import { currencyMinorUnitFactor } from '../../constants/Currencies';
import { dayKeyFromNumber, dayNumberFromKey } from '../../utils/calendarDays';

export type PlanCadence = 'weekly' | 'fortnightly' | 'monthly' | 'when_paid';

export const PLAN_CADENCES: readonly PlanCadence[] = ['weekly', 'fortnightly', 'monthly', 'when_paid'];

export function isPlanCadence(value: unknown): value is PlanCadence {
    return typeof value === 'string' && (PLAN_CADENCES as readonly string[]).includes(value);
}

/** True for cadences that produce real dates. */
export function isScheduledCadence(cadence: PlanCadence): cadence is Exclude<PlanCadence, 'when_paid'> {
    return cadence !== 'when_paid';
}

// ── Money ────────────────────────────────────────────────────────────────────

export function toMinor(major: number, currency: string): number {
    const n = Number(major);
    if (!Number.isFinite(n)) return 0;
    return Math.round(n * currencyMinorUnitFactor(currency));
}

export function toMajor(minor: number, currency: string): number {
    return minor / currencyMinorUnitFactor(currency);
}

// ── Dates ────────────────────────────────────────────────────────────────────

/** A local Date as its 'YYYY-MM-DD' calendar key. */
export function localDayKey(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

/**
 * A stored goal date as a calendar key. `goals.target_date` is a timestamptz,
 * so a full ISO string is parsed as an instant and read back as the LOCAL day
 * (a BST midnight stored as 23:00Z the day before is still the user's day). A
 * bare 'YYYY-MM-DD' is already a calendar day and is kept as-is.
 */
export function storedDateToKey(value: string | null | undefined): string | null {
    if (!value) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return dayNumberFromKey(value) === null ? null : value;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : localDayKey(d);
}

function daysInMonth(year: number, monthIndex: number): number {
    return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/** The n-th monthly date from an anchor key, day clamped to the month's end. */
function addMonthsClamped(anchorKey: string, n: number): string {
    const [y, m, d] = anchorKey.split('-').map(Number);
    const total = (m - 1) + n;
    const year = y + Math.floor(total / 12);
    const month = ((total % 12) + 12) % 12;
    const day = Math.min(d, daysInMonth(year, month));
    return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** The k-th (0-based) contribution date of a schedule. */
export function nthContributionDate(
    firstDueKey: string,
    cadence: Exclude<PlanCadence, 'when_paid'>,
    k: number,
): string {
    if (cadence === 'monthly') return addMonthsClamped(firstDueKey, k);
    const start = dayNumberFromKey(firstDueKey);
    if (start === null) throw new Error(`invalid date key: ${firstDueKey}`);
    return dayKeyFromNumber(start + k * (cadence === 'weekly' ? 7 : 14));
}

/**
 * Every contribution date from `firstDueKey` up to and including `untilKey`.
 * Bounded by `maxCount` so a bad input can never loop forever.
 */
export function contributionDates(
    firstDueKey: string,
    cadence: PlanCadence,
    untilKey: string,
    maxCount = 520,
): string[] {
    if (!isScheduledCadence(cadence)) return [];
    const until = dayNumberFromKey(untilKey);
    if (until === null || dayNumberFromKey(firstDueKey) === null) return [];
    const out: string[] = [];
    for (let k = 0; k < maxCount; k++) {
        const key = nthContributionDate(firstDueKey, cadence, k);
        const n = dayNumberFromKey(key) as number;
        if (n > until) break;
        out.push(key);
    }
    return out;
}

/** Dates in the half-open window [fromKey, toKeyExclusive). */
export function contributionDatesInWindow(
    firstDueKey: string,
    cadence: PlanCadence,
    fromKey: string,
    toKeyExclusive: string,
): string[] {
    const from = dayNumberFromKey(fromKey);
    const to = dayNumberFromKey(toKeyExclusive);
    if (from === null || to === null || to <= from) return [];
    return contributionDates(firstDueKey, cadence, dayKeyFromNumber(to - 1))
        .filter((key) => (dayNumberFromKey(key) as number) >= from);
}

/** The next scheduled date on or after `todayKey`, or null for 'when_paid'. */
/**
 * The first scheduled date strictly after today. This is the next date a phone
 * reminder can arrive: a plan accepted today is never reminded today, and the
 * sender only runs in the morning.
 */
export function nextDueAfter(
    firstDueKey: string | null,
    cadence: PlanCadence,
    todayKey: string,
): string | null {
    if (!firstDueKey || !isScheduledCadence(cadence)) return null;
    const today = dayNumberFromKey(todayKey);
    if (today === null) return null;
    for (let k = 0; k < 2000; k++) {
        const key = nthContributionDate(firstDueKey, cadence, k);
        if ((dayNumberFromKey(key) as number) > today) return key;
    }
    return null;
}

export function nextDueOnOrAfter(
    firstDueKey: string | null,
    cadence: PlanCadence,
    todayKey: string,
): string | null {
    if (!firstDueKey || !isScheduledCadence(cadence)) return null;
    const today = dayNumberFromKey(todayKey);
    if (today === null) return null;
    for (let k = 0; k < 2000; k++) {
        const key = nthContributionDate(firstDueKey, cadence, k);
        if ((dayNumberFromKey(key) as number) >= today) return key;
    }
    return null;
}

// ── Pace and projection ─────────────────────────────────────────────────────

export interface RequiredPace {
    /** Contribution opportunities from the first due date to the deadline, inclusive. */
    opportunities: number;
    /** Even amount per contribution to finish on time, rounded UP to a minor unit. */
    perContributionMinor: number;
    /** The deadline is before the first opportunity (today included). */
    deadlinePassed: boolean;
}

/**
 * What the requested date needs: remaining ÷ real opportunities. This is
 * arithmetic only. It says nothing about whether the amount is affordable or
 * agreed.
 */
export function requiredPace(input: {
    remainingMinor: number;
    firstDueKey: string;
    cadence: PlanCadence;
    deadlineKey: string;
}): RequiredPace | null {
    if (!isScheduledCadence(input.cadence)) return null;
    const remaining = Math.max(0, Math.round(input.remainingMinor));
    const dates = contributionDates(input.firstDueKey, input.cadence, input.deadlineKey);
    if (dates.length === 0) {
        return { opportunities: 0, perContributionMinor: remaining, deadlinePassed: true };
    }
    return {
        opportunities: dates.length,
        perContributionMinor: Math.ceil(remaining / dates.length),
        deadlinePassed: false,
    };
}

export interface FinishProjection {
    /** Number of contributions, including a smaller final one. */
    contributions: number;
    /** The last contribution's size (≤ amount). */
    finalContributionMinor: number;
    /** Date of the last contribution. */
    finishKey: string;
}

/**
 * When a chosen amount on a schedule finishes the goal. Null when there is
 * nothing to project: no schedule ('when_paid'), no amount, or nothing left.
 */
export function projectFinish(input: {
    remainingMinor: number;
    amountMinor: number;
    firstDueKey: string | null;
    cadence: PlanCadence;
}): FinishProjection | null {
    const remaining = Math.round(input.remainingMinor);
    const amount = Math.round(input.amountMinor);
    if (!input.firstDueKey || !isScheduledCadence(input.cadence)) return null;
    if (remaining <= 0 || amount <= 0) return null;
    const contributions = Math.ceil(remaining / amount);
    if (contributions > 2000) return null; // decades away: not a projection worth showing
    return {
        contributions,
        finalContributionMinor: remaining - (contributions - 1) * amount,
        finishKey: nthContributionDate(input.firstDueKey, input.cadence, contributions - 1),
    };
}

/** Average days between contributions (monthly uses the Gregorian mean). */
export function cadenceDays(cadence: PlanCadence): number | null {
    switch (cadence) {
        case 'weekly': return 7;
        case 'fortnightly': return 14;
        case 'monthly': return 365.2425 / 12;
        case 'when_paid': return null;
    }
}
