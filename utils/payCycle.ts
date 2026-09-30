import { calendarDaysBetween } from './calendarDays';
import { isIrregularFrequency, toAppPayFrequency } from './paydayLogic';

// A configured next_payday further out than this is treated as bad data (a
// monthly payday is never more than ~31 days away; +wdo shift + slack = 35).
const MAX_MONTHLY_ANCHOR_DAYS = 35;
// A payday is only ever moved EARLIER than its intended day by a weekend (2
// days) — 4 leaves slack for a holiday-shifted value written by an older build.
const MAX_SHIFT_DAYS_BEFORE_INTENDED = 4;
// Upper bound on cadence roll steps (weekly: ~96 years) — a guard, not a rule.
const MAX_ROLL_STEPS = 5000;

export interface PaydayProfile {
    next_payday?: string | Date | null;
    pay_day?: number | string | null;
    working_days_only?: boolean | null;
    pay_frequency?: string | null;
    /** profiles.last_credited_payday — the NOMINAL date of the last payday the
     *  income processor credited. Optional: when the caller selects it, a MONTHLY
     *  cycle skips a payday that is already credited (a working-days toggle after
     *  a Friday-shifted credit would otherwise report the just-paid Sunday
     *  payday as still ahead). Absent = the schedule alone decides. */
    last_credited_payday?: string | Date | null;
}

/** Which cycle math produced this window. 'monthly' also covers the synthetic
 *  calendar-month cycle used for irregular users and the legacy fallback for
 *  weekly/biweekly users with no next_payday anchor — consumers prorating a
 *  monthly budget must key off THIS, never off pay_frequency alone. */
export type PayCadence = 'monthly' | 'weekly' | 'biweekly';

export interface PayCycle {
    cycleStart: Date;
    nextPayday: Date;
    daysRemaining: number;
    cadence: PayCadence;
}

function startOfLocalDay(value: Date): Date {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

/** True for an offset that means UTC: none, Z, +00, +0000, +00:00, -00:00. */
function isUtcOffset(offset: string | undefined): boolean {
    return !offset || /^(Z|[+-]00(:?00)?)$/i.test(offset);
}

/**
 * Parses a STORED payday/billing date (profiles.next_payday and friends) to a
 * local calendar day.
 *
 * The column is not uniform in production: most rows are date-only
 * ('2026-10-01'), but ~20% are timestamptz written from a device's LOCAL
 * midnight — a BST Monday 20 Jul is '2026-07-19T23:00:00+00:00'. Reading the
 * leading date of that string gives SUNDAY the 19th: one day early, the wrong
 * weekday (a weekly working-days user is then shifted to Friday), daysRemaining
 * one too few and the daily figure inflated.
 *
 * Rule: a date-only string, or a datetime at EXACTLY 00:00:00 UTC, IS the
 * calendar day it spells (a bare date has no zone; a UTC midnight is a date
 * stored as UTC). Any other datetime is an instant, and the day it means is its
 * LOCAL Y/M/D — Europe/London turns 2026-07-19T23:00Z into 20 Jul, Lagos (+01)
 * turns 2026-07-19T23:00Z into 20 Jul too.
 */
export function parseStoredDate(value: string | Date | null | undefined): Date | null {
    if (!value) return null;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : startOfLocalDay(value);

    const text = value.trim();
    const dateOnly = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnly) {
        const [, year, month, day] = dateOnly;
        return new Date(Number(year), Number(month) - 1, Number(day));
    }

    const stamp = text.match(
        /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i,
    );
    if (stamp) {
        const [, year, month, day, hh, mm, ss, frac, offset] = stamp;
        const leading = new Date(Number(year), Number(month) - 1, Number(day));
        const isMidnight = Number(hh) === 0 && Number(mm) === 0 && Number(ss ?? 0) === 0 && Number(frac ?? 0) === 0;
        if (isMidnight && isUtcOffset(offset)) return leading;
        // No offset = a wall-clock time, which JS already reads as local.
        if (!offset) return leading;
        // Normalise Postgres short offsets ('+00', '+0100') for the JS parser.
        const normalised = offset.toUpperCase() === 'Z'
            ? 'Z'
            : offset.length === 3
                ? `${offset}:00`
                : offset.length === 5
                    ? `${offset.slice(0, 3)}:${offset.slice(3)}`
                    : offset;
        const instant = new Date(`${year}-${month}-${day}T${hh}:${mm}:${ss ?? '00'}${frac ? `.${frac}` : ''}${normalised}`);
        return Number.isNaN(instant.getTime()) ? leading : startOfLocalDay(instant);
    }

    const parsed = new Date(text);
    return Number.isNaN(parsed.getTime()) ? null : startOfLocalDay(parsed);
}

/** The local calendar day of a timestamp such as profiles.last_income_processed_at
 *  (an ISO instant — always the LOCAL day it was written, never its UTC date). */
export function parseLastRunDay(value: string | Date | null | undefined): Date | null {
    if (!value) return null;
    const at = value instanceof Date ? value : new Date(value);
    return Number.isNaN(at.getTime()) ? null : startOfLocalDay(at);
}

function parseDateOnly(value: string | Date | null | undefined): Date | null {
    return parseStoredDate(value);
}

function normalizePayDay(value: PaydayProfile['pay_day']): number | null {
    // null / undefined / '' mean "no pay_day configured". Number(null) is 0,
    // which clamped to the 1st and silently disabled the next_payday fallback.
    if (value === null || value === undefined) return null;
    if (typeof value === 'string' && value.trim() === '') return null;
    const day = Number(value);
    if (!Number.isFinite(day)) return null;
    return Math.min(31, Math.max(1, Math.floor(day)));
}

function lastDayOfMonth(year: number, month: number): number {
    return new Date(year, month + 1, 0).getDate();
}

/** UK payroll convention: a payday landing on a weekend is paid on the
 *  preceding Friday. Weekends only (getDay 0/6) — no bank holidays here. */
export function moveToPreviousWorkingDay(date: Date): Date {
    const result = new Date(date);
    while (result.getDay() === 0 || result.getDay() === 6) {
        result.setDate(result.getDate() - 1);
    }
    return result;
}

function addDays(date: Date, days: number): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function paydayForMonth(year: number, month: number, payDay: number, workingDaysOnly: boolean): Date {
    const intended = new Date(year, month, Math.min(payDay, lastDayOfMonth(year, month)));
    return workingDaysOnly ? moveToPreviousWorkingDay(intended) : intended;
}

export function addMonths(year: number, month: number, offset: number): { year: number; month: number } {
    const date = new Date(year, month + offset, 1);
    return { year: date.getFullYear(), month: date.getMonth() };
}

function intendedDayOfMonth(year: number, month: number, payDay: number): Date {
    return new Date(year, month, Math.min(payDay, lastDayOfMonth(year, month)));
}

/** The NOMINAL (unshifted, intended) payday of a payroll month — the calendar
 *  day pay_day names, before any weekend shift. This is the date that identifies
 *  WHICH payday was credited, independent of the working_days_only setting (Sun
 *  1 Nov is November's payday whether it is paid on Sunday or on Fri 30 Oct). */
export function nominalPaydayForMonth(year: number, month: number, payDay: number): Date {
    return intendedDayOfMonth(year, month, payDay);
}

/** The PRE-2026-09-29 working-day rule: a weekend payday rolled FORWARD to
 *  Monday. Only used to recognise legacy stored next_payday values. */
function legacyMoveToNextWorkingDay(date: Date): Date {
    const result = new Date(date);
    while (result.getDay() === 0 || result.getDay() === 6) {
        result.setDate(result.getDate() + 1);
    }
    return result;
}

/** The month (of `date`'s own, the one before or the one after) whose payday
 *  `date` EXACTLY is: its intended day, its working-days-adjusted payday, or —
 *  legacy rows written before the preceding-working-day rule — its
 *  FORWARD-shifted Monday. Null when it matches none. */
function exactNominalMonth(
    date: Date,
    payDay: number,
    workingDaysOnly: boolean,
    offsets: readonly number[],
): { year: number; month: number } | null {
    for (const offset of offsets) {
        const k = addMonths(date.getFullYear(), date.getMonth(), offset);
        const intended = intendedDayOfMonth(k.year, k.month, payDay);
        if (
            calendarDaysBetween(intended, date) === 0 ||
            calendarDaysBetween(paydayForMonth(k.year, k.month, payDay, workingDaysOnly), date) === 0 ||
            (workingDaysOnly && calendarDaysBetween(legacyMoveToNextWorkingDay(intended), date) === 0)
        ) return k;
    }
    return null;
}

/** Which NOMINAL payroll month a stored next_payday represents — the single
 *  rule every payday calculation shares (getPayCycle below AND the income
 *  processor lib/paydayTrigger.ts). The app stores the ADJUSTED (paid) date, so
 *  Fri 30 Oct is NOVEMBER's payday when pay_day = 1 (1 Nov is a Sunday) but
 *  OCTOBER's when pay_day = 31. Advancing a payday must move the NOMINAL month
 *  and re-apply the shift; advancing from the adjusted date's own month is what
 *  double-credited (Fri 30 Oct → "October" → 1 Nov → …).
 *
 *  A date matches a month when it is that month's intended day, its
 *  working-days-adjusted payday, or (legacy rows written before the
 *  preceding-working-day rule) its FORWARD-shifted Monday: Mon 2 Nov with
 *  pay_day 31 is October's payday. Falls back to the date's own month when it
 *  matches nothing.
 *
 *  A stored date that matches NO month's intended/shifted/legacy day (a stale
 *  value, or one written by an older build that shifted around bank holidays:
 *  Thu 31 Dec for pay_day 1 when Fri 1 Jan was a holiday) used to fall to its
 *  own month — December — so the processor credited 31 Dec as December's payday
 *  and then 1 Jan as January's: two salaries for one payday. It now resolves to
 *  the nearest month whose intended day falls 1–4 days AFTER the stored date (a
 *  preceding-day shift never moves a payday earlier than that), and only then to
 *  the date's own month. A date more than 4 days from any intended day (15 Jun
 *  for pay_day 25) is a genuinely disagreeing value and keeps its own month. */
export function nominalMonthOf(
    date: Date,
    payDay: number,
    workingDaysOnly: boolean,
): { year: number; month: number } {
    return matchedNominalMonth(date, payDay, workingDaysOnly) ?? {
        year: date.getFullYear(),
        month: date.getMonth(),
    };
}

/** nominalMonthOf without the own-month fallback: the month whose payday `date`
 *  is (exactly, or near-earlier as documented above), or null when the date is a
 *  stale value that agrees with no month of pay_day. */
export function matchedNominalMonth(
    date: Date,
    payDay: number,
    workingDaysOnly: boolean,
): { year: number; month: number } | null {
    const exact = exactNominalMonth(date, payDay, workingDaysOnly, [0, 1, -1]);
    if (exact) return exact;
    let nearest: { year: number; month: number } | null = null;
    let nearestGap = Infinity;
    for (const offset of [0, 1, -1]) {
        const k = addMonths(date.getFullYear(), date.getMonth(), offset);
        const gap = calendarDaysBetween(date, intendedDayOfMonth(k.year, k.month, payDay));
        if (gap >= 1 && gap <= MAX_SHIFT_DAYS_BEFORE_INTENDED && gap < nearestGap) {
            nearest = k;
            nearestGap = gap;
        }
    }
    return nearest;
}

/**
 * The day a stored MONTHLY next_payday is actually PAID — the one date the cycle
 * (getPayCycle) and the income processor (lib/paydayTrigger.ts) must both use,
 * so the cycle turns over and the salary lands on the SAME day.
 *
 * Normally the stored date itself. Two stored forms are not yet the paid day:
 *  - a legacy row written under the old forward-Monday rule (Mon 2 Nov,
 *    pay_day 31 — October's payday) is paid on its nominal month's PRECEDING
 *    working day, Fri 30 Oct, like every new row;
 *  - a weekday-shifted date that has since lost its shift (working_days_only
 *    just turned on over a stored Sunday) likewise moves to the Friday.
 * A stored date already EARLIER than the nominal payday (a holiday-shifted
 * Thu 31 Dec for pay_day 1) is kept: it is the day the user was told.
 * Returns the stored date unchanged when it agrees with no month of pay_day.
 */
export function anchorPaidDate(stored: Date, payDay: number, workingDaysOnly: boolean): Date {
    const day = startOfLocalDay(stored);
    if (!workingDaysOnly) return day;
    const month = matchedNominalMonth(day, payDay, true);
    if (!month) return day;
    const nominalPaid = paydayForMonth(month.year, month.month, payDay, true);
    return nominalPaid.getTime() < day.getTime() ? nominalPaid : day;
}

/** What the profile already holds, as needed to decide what to store next. */
export interface StoredPaydayState {
    /** profiles.next_payday, parsed. */
    nextPayday: Date | null;
    /** profiles.pay_day as stored. The stored date only constrains the answer
     *  while the user has NOT changed pay_day. */
    payDay: number | string | null;
    /** The local day of profiles.last_income_processed_at (the last income RUN,
     *  not the last payday credited — see the collision note below). */
    lastProcessedDate: Date | null;
    /** profiles.pay_frequency as it is stored. When present and NOT monthly, the
     *  stored next_payday is a weekly/bi-weekly ANCHOR, never a monthly payday:
     *  a monthly save derives its schedule fresh instead of trusting it. */
    frequency?: string | null;
    /** profiles.last_credited_payday parsed — the NOMINAL date of the last
     *  payday the processor credited (null/undefined on rows that predate it).
     *  Exact where present; lastProcessedDate is the fallback. */
    lastCreditedPayday?: Date | null;
}

/**
 * The last-income-run day the income screen may hold a payday against. Hourly
 * pay is exempt — the same rule lib/paydayTrigger.ts applies: it credits ONE
 * cycle per run, after the user confirms hours, so a late catch-up legitimately
 * leaves the NEXT payday dated on/before the run that paid the previous one.
 * Holding it against the last run would jump next_payday past a payday whose
 * hours were never asked for.
 */
export function lastRunForPaydaySave(isHourly: boolean, lastProcessedDate: Date | null): Date | null {
    return isHourly ? null : lastProcessedDate;
}

/**
 * The NOMINAL date of a stored next_payday: the date that identifies WHICH
 * payday it is, independent of any weekend shift (Fri 30 Oct is November's
 * payday for pay_day 1 — its nominal date is Sun 1 Nov). Weekly / bi-weekly
 * anchors are their own nominal date. This is what profiles.last_credited_payday
 * records and what "already credited" is judged against, so a working-days
 * toggle around a weekend can neither re-credit nor drop a payday.
 */
export function nominalOfStoredPayday(
    stored: Date,
    payDay: number,
    workingDaysOnly: boolean,
    stepDays?: number | null,
): Date {
    const day = startOfLocalDay(stored);
    if (stepDays) return day;
    const month = nominalMonthOf(day, payDay, workingDaysOnly);
    return nominalPaydayForMonth(month.year, month.month, payDay);
}

/**
 * The next_payday the income screen should STORE for a monthly user.
 *
 * Recomputing it from scratch (calculateNextPayday: "first payday >= today")
 * ignored what the income processor had already done, which double-credited in
 * three ways — this function is the write-side half of the fix; the processor's
 * credited-payday marker (profiles.last_credited_payday, lib/paydayTrigger.ts)
 * is the read-side half that also protects against a stale screen:
 *
 *  1. SAVE ON PAYDAY AFTER THE CREDIT. Payday is today, the processor credited
 *     it this morning and rolled next_payday to next month; the screen then
 *     stored "first payday >= today" = today again, and tomorrow's open credited
 *     the same payday twice. Now: a payday on/before the last income run is
 *     already credited and skipped.
 *  2. working_days_only ON -> OFF after a Friday credit (pay_day 1, 1 Nov = Sun,
 *     credited Fri 30 Oct, stored Tue 1 Dec). Recomputing gave Sun 1 Nov: credited
 *     twice. Now: never earlier than the stored payday's nominal month.
 *  3. OFF -> ON before the nominal payday when the new Friday has already
 *     passed (stored Sun 1 Nov, today Sat 31 Oct, toggled on: Fri 30 Oct is in
 *     the past, so "first payday >= today" jumped to December and the November
 *     salary was never credited). Now: the stored payday's own month is returned
 *     even when its date is in the past — the processor credits it once on the
 *     next open (a stored past date is exactly how a missed payday looks). That
 *     holds even when the new Friday is on/before the last run day: the
 *     processor judges "credited" by the payday's nominal date, not the run day.
 *
 * The stored date only constrains the answer while it is a payday of THIS
 * schedule: pay_day unchanged, frequency still monthly, within
 * MAX_MONTHLY_ANCHOR_DAYS ahead, and one of pay_day's own paydays
 * (matchedNominalMonth). A weekly anchor the trigger rolled (Fri 29 Jan) is
 * NOT a monthly payday: trusting it credited a phantom monthly salary on the
 * anchor date AND the real one on the 15th. Anything else derives a fresh
 * schedule: "first payday >= today", skipping paydays on/before the last run.
 *
 * Weekends only — pass no bank holidays; this must be the same rule
 * getPayCycle and computeMissedPaydays apply.
 */
export function resolveNextPaydayForSave(opts: {
    payDay: number;
    workingDaysOnly: boolean;
    today?: Date;
    stored?: Partial<StoredPaydayState> | null;
}): Date {
    const today = startOfLocalDay(opts.today ?? new Date());
    const payDay = normalizePayDay(opts.payDay) ?? DEFAULT_MONTHLY_PAY_DAY;
    const lastRun = opts.stored?.lastProcessedDate ? startOfLocalDay(opts.stored.lastProcessedDate) : null;
    const marker = opts.stored?.lastCreditedPayday ? startOfLocalDay(opts.stored.lastCreditedPayday) : null;
    const rawStored = opts.stored?.nextPayday ? startOfLocalDay(opts.stored.nextPayday) : null;
    const storedPayDay = normalizePayDay(opts.stored?.payDay ?? null);
    const storedFrequency = opts.stored?.frequency;
    const storedWasMonthly = !storedFrequency || toAppPayFrequency(storedFrequency) === 'monthly';

    // `true`: recognise the intended, shifted and legacy forms whichever rule
    // wrote it (a weekday payday is the same under both).
    const storedMonth =
        rawStored &&
        storedWasMonthly &&
        storedPayDay === payDay &&
        calendarDaysBetween(today, rawStored) <= MAX_MONTHLY_ANCHOR_DAYS
            ? matchedNominalMonth(rawStored, payDay, true)
            : null;
    const stored = storedMonth ? rawStored : null;
    const monthIndex = (k: { year: number; month: number }) => k.year * 12 + k.month;

    const previous = addMonths(today.getFullYear(), today.getMonth(), -1);
    const start = storedMonth && monthIndex(storedMonth) < monthIndex(previous) ? storedMonth : previous;

    for (let i = 0; i < 36; i++) {
        const k = addMonths(start.year, start.month, i);
        const isStoredMonth = storedMonth != null && monthIndex(k) === monthIndex(storedMonth);
        if (storedMonth && monthIndex(k) < monthIndex(storedMonth)) continue;

        const paid = paydayForMonth(k.year, k.month, payDay, opts.workingDaysOnly);
        if (isStoredMonth && stored) {
            // The stored payday is the FIRST UNCREDITED one: keep its month, on
            // its (possibly already past) paid day, unless the profile itself
            // says it was credited — a stale/rewound date on/before the last
            // credited payday (marker) or, without a marker, on/before the last
            // run.
            const credited = marker
                ? nominalPaydayForMonth(k.year, k.month, payDay).getTime() <= marker.getTime()
                : !!lastRun && stored.getTime() <= lastRun.getTime();
            if (credited) continue;
            return paid;
        }
        if (lastRun && paid.getTime() <= lastRun.getTime()) continue;
        // A NEW schedule (pay_day just edited) never re-pays the marker's own
        // nominal month: 25 -> 28 after the 25 Sep credit starts at October.
        if (marker && monthIndex(k) <= monthIndex({ year: marker.getFullYear(), month: marker.getMonth() })) continue;
        if (paid.getTime() >= today.getTime()) return paid;
    }
    return paydayForMonth(today.getFullYear(), today.getMonth() + 1, payDay, opts.workingDaysOnly);
}

/**
 * The anchor a weekly / bi-weekly income save should STORE. The stored anchor is
 * the FIRST UNCREDITED payday (the processor advances it as it credits), so it
 * is kept as it is — even when it is already past: a paycheck the processor has
 * not credited yet (hourly hours still to confirm, an app that has not been
 * opened) must not be skipped by a save. Only a payday that is already
 * CREDITED — on/before the last credited payday (marker) or, without a marker,
 * on/before the last income run — is stepped over: re-storing it made
 * tomorrow's open credit it again.
 *
 * (The screen's date picker has minimumDate = today, so a user-picked anchor is
 * never in the past.)
 */
export function resolveAnchorForSave(
    anchor: Date,
    stepDays: number,
    _today: Date,
    lastProcessedDate: Date | null,
    lastCreditedPayday: Date | null = null,
): Date {
    const lastRun = lastProcessedDate ? startOfLocalDay(lastProcessedDate) : null;
    const marker = lastCreditedPayday ? startOfLocalDay(lastCreditedPayday) : null;
    const d = startOfLocalDay(anchor);
    for (let n = 0; n < MAX_ROLL_STEPS; n++) {
        const credited = marker ? d.getTime() <= marker.getTime() : !!lastRun && d.getTime() <= lastRun.getTime();
        if (!credited) break;
        d.setDate(d.getDate() + stepDays);
    }
    return d;
}

/**
 * The next_payday the income screen stores on Save — ONE resolver for both the
 * on-screen preview and the write, so what the user is shown is what is saved.
 * `stored` must be what the profile holds RIGHT NOW (the screen refetches it
 * immediately before saving): a snapshot taken when the screen mounted goes
 * stale the moment the income processor credits a payday.
 *
 * Weekly / bi-weekly (`stepDays` 7/14) saves keep the anchor unless it is
 * already credited (resolveAnchorForSave); everything else is a monthly
 * schedule (resolveNextPaydayForSave). Hourly pay is exempt from the
 * last-run hold (lastRunForPaydaySave) but not from the exact credited-payday
 * marker.
 */
export function resolvePaydayForIncomeSave(opts: {
    /** 7 or 14 for a weekly / bi-weekly save, null for monthly. */
    stepDays: number | null;
    /** The date the screen shows for a short-cycle user (the stored anchor until
     *  the picker is used). */
    anchor: Date | null;
    payDay: number;
    workingDaysOnly: boolean;
    hourly: boolean;
    today: Date;
    stored: StoredPaydayState | null;
}): Date {
    const lastRun = lastRunForPaydaySave(opts.hourly, opts.stored?.lastProcessedDate ?? null);
    if (opts.stepDays && opts.anchor) {
        return resolveAnchorForSave(
            opts.anchor,
            opts.stepDays,
            opts.today,
            lastRun,
            opts.stored?.lastCreditedPayday ?? null,
        );
    }
    return resolveNextPaydayForSave({
        payDay: opts.payDay,
        workingDaysOnly: opts.workingDaysOnly,
        today: opts.today,
        stored: opts.stored ? { ...opts.stored, lastProcessedDate: lastRun } : opts.stored,
    });
}

export function daysUntilPayday(fromDate: Date, nextPayday: Date): number {
    const from = startOfLocalDay(fromDate);
    const payday = startOfLocalDay(nextPayday);
    // Integer calendar-day difference, NOT ms/86400000: a 25-hour autumn DST day
    // made Math.ceil count one day too many (12 → 13) for every cycle spanning
    // the clock change.
    return Math.max(1, calendarDaysBetween(from, payday));
}

// Default monthly payday assumed when the user has not configured one.
// Matches the default in app/(tabs)/profile.tsx (25) and is the most common
// UK monthly payday. The previous fallback (1st-of-next-month) caused
// safe-to-spend to collapse to `monthlyBudget / 1` on the last day of every
// month — see the regression tests in __tests__/payCycle.test.ts.
const DEFAULT_MONTHLY_PAY_DAY = 25;

export function getPayCycle(profile: PaydayProfile | null | undefined, now = new Date()): PayCycle {
    const today = startOfLocalDay(now);

    // Irregular users have no scheduled payday. Use a synthetic calendar-month
    // cycle (1st → 1st of next month) so daily safe-to-spend math still works
    // for those who provide a monthly estimate. Stretch-mode users (no estimate)
    // bypass cycle math entirely at the call site.
    if (isIrregularFrequency(profile?.pay_frequency)) {
        const cycleStart = new Date(today.getFullYear(), today.getMonth(), 1);
        const nextPayday = new Date(today.getFullYear(), today.getMonth() + 1, 1);
        return {
            cycleStart,
            nextPayday,
            daysRemaining: daysUntilPayday(today, nextPayday),
            cadence: 'monthly',
        };
    }

    // Weekly / bi-weekly users cycle on a 7/14-day cadence anchored on their
    // next_payday date (captured as a real date at onboarding). A stale anchor
    // rolls forward in whole steps so the weekday cadence is preserved. No
    // anchor (legacy rows saved before this existed) falls through to the
    // monthly day-of-month math below — the pre-2026-07 behaviour.
    const appFrequency = toAppPayFrequency(profile?.pay_frequency);
    if (appFrequency === 'weekly' || appFrequency === 'biweekly') {
        const anchor = parseDateOnly(profile?.next_payday);
        if (anchor && !Number.isNaN(anchor.getTime())) {
            const stepDays = appFrequency === 'weekly' ? 7 : 14;
            const shift = (d: Date) => (profile?.working_days_only === true ? moveToPreviousWorkingDay(d) : d);
            let next = anchor;
            // Both roll loops are bounded (MAX_ROLL_STEPS): an out-of-range or
            // corrupt anchor must degrade, never hang the app on a NaN compare.
            let rolls = 0;
            // <= : payday IS the first day of the NEW cycle. Leaving
            // next === today in place kept the user in the dying cycle with
            // daysRemaining=1 all payday (the audit-F10 "payday collapse").
            // Compared on the SHIFTED (paid) day so a Saturday anchor paid on
            // Friday starts its new cycle on Friday. The cadence itself keeps
            // rolling from the unshifted anchor so it can never creep.
            while (shift(next) <= today && rolls++ < MAX_ROLL_STEPS) {
                next = addDays(next, stepDays);
            }
            // An anchor more than one step ahead (e.g. keyed in 3 weeks out)
            // would otherwise stretch one week's budget over 3 weeks. Roll it
            // BACK in whole steps until it is within (today, today + step].
            for (let back = 0; back < MAX_ROLL_STEPS; back++) {
                const earlier = addDays(next, -stepDays);
                if (shift(earlier) <= today) break;
                next = earlier;
            }
            const nextPayday = shift(next);
            // The previous (paid) payday starts the cycle. Clamp to today as a
            // belt-and-braces guard so today is always inside the window.
            let cycleStart = shift(addDays(next, -stepDays));
            if (cycleStart > today) cycleStart = today;
            return {
                cycleStart,
                nextPayday,
                daysRemaining: daysUntilPayday(today, nextPayday),
                cadence: appFrequency,
            };
        }
    }

    const rawNextPayday = parseDateOnly(profile?.next_payday);
    const configuredPayDay = normalizePayDay(profile?.pay_day);
    const workingDaysOnly = profile?.working_days_only === true;
    const shift = (d: Date) => (workingDaysOnly ? moveToPreviousWorkingDay(d) : d);

    const payDay = configuredPayDay ?? rawNextPayday?.getDate() ?? DEFAULT_MONTHLY_PAY_DAY;

    // The derived schedule (from pay_day alone): seed from the PREVIOUS month's
    // (weekend-shifted) payday and roll forward past every payday <= today. A
    // shift can carry a payday into the previous month (Sun 1 Nov → Fri 30 Oct
    // pulls NOVEMBER's payday into October), so starting from this month could
    // skip or double a cycle around the month boundary. <= : when today IS
    // payday a new cycle starts today — keeping nextPayday === today left the
    // user in the old cycle with daysRemaining=1 (audit F10).
    //
    // `monthIdx` is the NOMINAL month whose (shifted) payday `nextPayday` IS. It
    // is tracked explicitly, never re-derived from nextPayday.getMonth(): a
    // weekend shift moves a payday across a month boundary in EITHER direction,
    // and the previous cycle boundary is the payday of the month BEFORE monthIdx.
    //
    // A payday the processor already CREDITED (its nominal date on/before
    // last_credited_payday) is over even when its date is still ahead: Fri 30 Oct
    // was paid for Sun 1 Nov, the user then turned working days OFF, and the
    // schedule alone says "1 Nov, 2 days" while the processor waits for 1 Dec.
    const creditedMarker = parseDateOnly(profile?.last_credited_payday);
    // ...and so is any later day of the marker's OWN nominal month (pay_day edited
    // 25 -> 28 after the 25 Sep credit): one salary per nominal month.
    const isCredited = (k: { year: number; month: number }) =>
        !!creditedMarker && (
            nominalPaydayForMonth(k.year, k.month, payDay).getTime() <= creditedMarker.getTime() ||
            (k.year === creditedMarker.getFullYear() && k.month === creditedMarker.getMonth())
        );
    let monthIdx = addMonths(today.getFullYear(), today.getMonth(), -1);
    let nextPayday = paydayForMonth(monthIdx.year, monthIdx.month, payDay, workingDaysOnly);
    let skippedCredited = false;
    for (let i = 0; i < 24 && (nextPayday <= today || isCredited(monthIdx)); i++) {
        if (nextPayday > today) skippedCredited = true;
        monthIdx = addMonths(monthIdx.year, monthIdx.month, 1);
        nextPayday = paydayForMonth(monthIdx.year, monthIdx.month, payDay, workingDaysOnly);
    }

    // The stored anchor refines the derived schedule ONLY when it is one of
    // pay_day's own paydays (matchedNominalMonth — its intended day, backward
    // shift, legacy Monday, or a holiday-shifted day just before the intended
    // one) AND it is the very next one. An anchor that disagrees with pay_day, or
    // is LATER than the first payday pay_day derives, is stale/typo'd data: used
    // as the cycle end it skipped a real payday, made a 50-day cycle, or clamped
    // cycleStart to today so it moved every day and the headline rose with it —
    // it is ignored here (a LAPSED disagreeing anchor, a payday that really
    // happened, is handled below). A far-future anchor is ignored either way.
    const anchorMonth = rawNextPayday ? matchedNominalMonth(rawNextPayday, payDay, workingDaysOnly) : null;
    // A credited month's anchor (a stale rewind, or pay_day edited inside the paid
    // month) is over: the derived schedule already skipped it.
    if (rawNextPayday && anchorMonth && !isCredited(anchorMonth)) {
        // Paid day, not the raw stored one: a legacy Monday turns the cycle over
        // on the new Friday, the same day the processor credits.
        const anchorPaid = anchorPaidDate(rawNextPayday, payDay, workingDaysOnly);
        const before = addMonths(anchorMonth.year, anchorMonth.month, -1);
        if (
            anchorPaid > today &&
            calendarDaysBetween(today, anchorPaid) <= MAX_MONTHLY_ANCHOR_DAYS &&
            anchorPaid <= nextPayday &&
            paydayForMonth(before.year, before.month, payDay, workingDaysOnly) <= today
        ) {
            monthIdx = anchorMonth;
            nextPayday = anchorPaid;
        }
    }

    const previous = addMonths(monthIdx.year, monthIdx.month, -1);
    let cycleStart = paydayForMonth(previous.year, previous.month, payDay, workingDaysOnly);

    if (cycleStart >= nextPayday) {
        const fallback = addMonths(previous.year, previous.month, -1);
        cycleStart = paydayForMonth(fallback.year, fallback.month, payDay, workingDaysOnly);
    }

    // A lapsed next_payday that DISAGREES with pay_day (e.g. next_payday 15 Jun,
    // pay_day 25) is still a real payday that already happened: the new cycle
    // starts there, so spend since it is not also counted in the old cycle.
    // "Disagrees" is the SAME predicate the anchor block above accepts by: an
    // anchor that matchedNominalMonth resolved to one of pay_day's own months
    // (10 Oct for pay_day 11 = the 11th, a day early) is that month's payday, not
    // a separate cycle boundary — treating it as one cut a 1-day 10 -> 11 Oct cycle.
    if (rawNextPayday && configuredPayDay != null && !anchorMonth) {
        const lapsed = shift(rawNextPayday);
        if (lapsed <= today && lapsed > cycleStart) {
            cycleStart = lapsed;
        }
    }

    // The credited payday that skipped a still-future date was PAID on its
    // preceding working day (that is how it can be credited before its nominal
    // date): the cycle started there, not on the nominal Sunday.
    if (skippedCredited && cycleStart > today) cycleStart = moveToPreviousWorkingDay(cycleStart);

    // Never let the window start in the future (the weekly branch clamps too).
    if (cycleStart > today) cycleStart = today;

    return {
        cycleStart,
        nextPayday,
        daysRemaining: daysUntilPayday(today, nextPayday),
        cadence: 'monthly',
    };
}

/**
 * The share of a MONTHLY budget that one pay cycle of the given cadence
 * spreads. Divisors mirror utils/paydayLogic.getNormalizedMonthly's
 * multipliers (weekly ×4.333, biweekly ×2.166) so income normalization and
 * budget proration can never disagree. Key off `PayCycle.cadence` — NOT
 * pay_frequency — so a weekly user with no next_payday anchor (legacy
 * monthly-fallback cycle) keeps the full monthly figure their month-long
 * window needs.
 */
export function cycleBudgetFromMonthly(monthlyBudget: number, cadence: PayCadence): number {
    if (cadence === 'weekly') return monthlyBudget / 4.333;
    if (cadence === 'biweekly') return monthlyBudget / 2.166;
    return monthlyBudget;
}

/**
 * Today's FULL daily allowance, before subtracting anything spent today:
 * what's left of the budget (excluding today's spending, minus any committed
 * upcoming bills still due this cycle) spread across the remaining days of the
 * pay cycle. This is the denominator the safe-to-spend ring drains against —
 * NOT monthlyBudget / days, which ignores everything already spent earlier in
 * the cycle.
 *
 * `upcomingBills` is the sum of known committed charges (subscriptions/BNPL)
 * due between today and the next payday. They are reserved OFF the top before
 * spreading, so the daily figure never offers money that a bill will claim
 * later in the cycle. Defaults to 0 (legacy behaviour).
 */
export function calculateDailyAllowance(
    monthlyBudget: number,
    totalSpentInCycle: number,
    todaySpending: number,
    daysRemaining: number,
    upcomingBills = 0,
): number {
    const spentBeforeToday = Math.max(0, totalSpentInCycle - todaySpending);
    const remainingBeforeToday = monthlyBudget - spentBeforeToday - Math.max(0, upcomingBills);

    if (remainingBeforeToday <= 0) return 0;

    return remainingBeforeToday / Math.max(1, daysRemaining);
}

export function calculateDailySafeToSpend(
    monthlyBudget: number,
    totalSpentInCycle: number,
    todaySpending: number,
    daysRemaining: number,
    upcomingBills = 0,
): number {
    const dailyAllowance = calculateDailyAllowance(monthlyBudget, totalSpentInCycle, todaySpending, daysRemaining, upcomingBills);
    if (dailyAllowance <= 0) return 0;
    return Math.max(0, dailyAllowance - todaySpending);
}
