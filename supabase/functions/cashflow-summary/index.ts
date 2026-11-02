import {
    AuthError,
    authErrorResponse,
    requireAuthenticatedUser,
} from '../_shared/auth.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

const CANONICAL_CATEGORIES = [
    'Food',
    'Transport',
    'Housing',
    'Bills',
    'Shopping',
    'Entertainment',
    'Health',
    'Subscriptions',
    'Savings',
    'Other',
] as const;

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DEFAULT_MONTHLY_PAY_DAY = 25;
// Mirrors utils/payCycle.ts MAX_MONTHLY_ANCHOR_DAYS.
const MAX_MONTHLY_ANCHOR_DAYS = 35;
// Mirrors utils/payCycle.ts MAX_SHIFT_DAYS_BEFORE_INTENDED.
const MAX_SHIFT_DAYS_BEFORE_INTENDED = 4;
// Mirrors utils/payCycle.ts MAX_ROLL_STEPS.
const MAX_ROLL_STEPS = 5000;

type CycleRequest = 'current' | 'previous';

interface RequestBody {
    cycle?: CycleRequest;
}

interface ProfileRow {
    id: string;
    pay_day: number | string | null;
    next_payday: string | null;
    working_days_only: boolean | null;
    pay_frequency: string | null;
    monthly_income: number | string | null;
    stretch_horizon_days: number | null;
    currency_code: string | null;
    /** IANA zone. Server day math for the goal reservation resolves the user's
     *  calendar day through this (see dayNumberInZone) — this function runs in
     *  UTC, the user does not. */
    timezone: string | null;
    /** Whether targets may hold money back out of the daily number.
     *  NULL/absent = reserve, matching the column default and the behaviour
     *  before the column existed. The identical gate lives in
     *  lib/safeToSpend.ts (`reserveForTargets`); change one, change both. */
    sts_reserve_basis: boolean | null;
    /** profiles.last_credited_payday — the NOMINAL date of the last payday the
     *  income processor credited (mirrors utils/payCycle.ts). Read with its OWN
     *  error-tolerant select, never in the main profile select: a database that
     *  predates the migration would otherwise 500 this whole function. */
    last_credited_payday?: string | null;
}

interface TransactionRow {
    id: string;
    amount: number | string;
    category: string | null;
    merchant: string | null;
    description: string | null;
    created_at: string;
    bank_account_id: string | null;
    currency?: string | null;
    exclude_from_budget?: boolean | null;
}

// Internal transfers (Manual Stash / Goal contributions) live in the
// transactions table for audit but are already accounted for via
// pots.amount_locked / goals.current_amount. Counting them as expenses here
// double-deducts the same move from the cashflow view.
const INTERNAL_TRANSFER_CATEGORIES = new Set(['Manual Stash', 'Goal']);

function isInternalTransfer(category: string | null | undefined): boolean {
    if (!category) return false;
    return INTERNAL_TRANSFER_CATEGORIES.has(category);
}

// Mirrors lib/transactionFilters.ts (isLinkedCreditCardRepayment,
// isCountableSpend, isCountableIncome) so these totals agree with the
// dashboard's. Balance check-in 'Adjustment' rows, rows the user kept out of
// budgets, and card repayments between linked accounts are not spending or
// income; counting them handed Atlas a cycle spend several times the user's
// income (2 Nov 2026 audit). Parity: __tests__/cashflowCountableParity.test.ts.
function isLinkedCreditCardRepayment(tx: TransactionRow): boolean {
    if (!tx.bank_account_id) return false;
    const text = `${tx.category ?? ''} ${tx.merchant ?? ''} ${tx.description ?? ''}`;
    return /\bcredit[\s-]*card\s+(payment|repayment)\b|\bcard\s+repayment\b|\bpayment\s+to\s+(my\s+)?credit[\s-]*card\b/i.test(text);
}

function isCountableSpend(tx: TransactionRow): boolean {
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt >= 0) return false;
    if (tx.exclude_from_budget === true) return false;
    if (tx.category === 'Adjustment') return false;
    return !isInternalTransfer(tx.category) && !isLinkedCreditCardRepayment(tx);
}

function isCountableIncome(tx: TransactionRow): boolean {
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt <= 0) return false;
    if (tx.exclude_from_budget === true) return false;
    if (isInternalTransfer(tx.category)) return false;
    if (isLinkedCreditCardRepayment(tx)) return false;
    if (tx.category === 'Adjustment') return false;
    return true;
}

interface SubscriptionRow {
    id: string;
    name: string | null;
    merchant: string | null;
    amount: number | string | null;
    billing_day: number | null;
    next_billing_date: string | null;
}

/** The extra columns the upcoming-bill reserve needs. Mirrors
 *  SafeToSpendSubscription in lib/safeToSpend.ts. */
interface ReserveSubscriptionRow extends SubscriptionRow {
    cycle: string | null;
    is_sample: boolean | null;
    currency_code: string | null;
    is_bnpl: boolean | null;
    bnpl_installment_count: number | null;
    bnpl_installments_paid: number | null;
}

interface RecurringPaymentRow {
    amount: number | string | null;
    frequency: string | null;
    source: string | null;
}

interface BankAccountCurrencyRow {
    id: string;
    currency: string | null;
}

interface SubscriptionsSummary {
    monthlyEstMinor: number;
    /** Committed subscription/BNPL charges still due between today and the next
     *  payday — reserved off the top of safeToSpendPerDayMinor (see
     *  sumUpcomingBillsMinor). */
    upcomingReserveMinor: number;
    dueThisCycle: {
        id: string;
        name: string;
        amountMinor: number;
        nextBillingDate: string;
        billingDay: number | null;
    }[];
}

interface PayCycleResult {
    cycleStart: Date;
    nextPayday: Date;
    daysRemaining: number;
    /** Which cycle math produced the window — 'monthly' also covers irregular
     *  and the legacy fallback for weekly users with no next_payday anchor.
     *  Mirrors utils/payCycle.ts PayCadence. */
    cadence: 'monthly' | 'weekly' | 'biweekly';
}

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

function json(body: unknown, status: number, req: Request): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
}

/** Whole LOCAL calendar days from `from` to `to` — mirrors utils/calendarDays.ts. */
function calendarDaysBetween(from: Date, to: Date): number {
    const dayNumber = (d: Date) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / MS_PER_DAY);
    return dayNumber(to) - dayNumber(from);
}

function startOfLocalDay(value: Date): Date {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function parseDateOnly(value: string | Date | null | undefined): Date | null {
    if (!value) return null;
    if (value instanceof Date) return startOfLocalDay(value);

    const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (dateOnly) {
        const [, year, month, day] = dateOnly;
        return new Date(Number(year), Number(month) - 1, Number(day));
    }

    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : startOfLocalDay(parsed);
}

/** The calendar day an instant falls on in an IANA zone, as a local Date, or
 *  null when the zone is unknown/invalid. */
function calendarDayInZone(instant: Date, timeZone: string | null): Date | null {
    if (!timeZone) return null;
    try {
        const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).formatToParts(instant);
        const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
        const y = get('year');
        const m = get('month');
        const d = get('day');
        return Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d) ? new Date(y, m - 1, d) : null;
    } catch {
        return null;
    }
}

/** Mirrors utils/payCycle.ts parseStoredDate for profiles.next_payday.
 *
 *  ~20% of stored values are timestamptz written from a device's LOCAL midnight
 *  ('2026-07-19T23:00:00+00:00' is Mon 20 Jul in London), so the leading date is
 *  a day early. Date-only strings and exact-UTC-midnight values ARE the day they
 *  spell; any other instant means the day it falls on in the USER'S zone.
 *
 *  THIS FUNCTION RUNS IN UTC — the client's "local day" is the device zone. We
 *  have it only when profiles.timezone is set (2 of 229 profiles). Without it we
 *  keep the leading date (the pre-existing behaviour), which is one day early
 *  for a UTC+ user's non-midnight instant. */
function parseStoredDate(value: string | Date | null | undefined, timeZone: string | null): Date | null {
    if (!value) return null;
    if (value instanceof Date) return startOfLocalDay(value);
    const text = value.trim();
    const stamp = text.match(
        /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i,
    );
    if (stamp) {
        const [, year, month, day, hh, mm, ss, frac, offset] = stamp;
        const leading = new Date(Number(year), Number(month) - 1, Number(day));
        const isUtc = !offset || /^(Z|[+-]00(:?00)?)$/i.test(offset);
        const isMidnight = Number(hh) === 0 && Number(mm) === 0 && Number(ss ?? 0) === 0 && Number(frac ?? 0) === 0;
        if ((isMidnight && isUtc) || !offset) return leading;
        const normalised = offset.toUpperCase() === 'Z'
            ? 'Z'
            : offset.length === 3
                ? `${offset}:00`
                : offset.length === 5
                    ? `${offset.slice(0, 3)}:${offset.slice(3)}`
                    : offset;
        const instant = new Date(`${year}-${month}-${day}T${hh}:${mm}:${ss ?? '00'}${frac ? `.${frac}` : ''}${normalised}`);
        if (Number.isNaN(instant.getTime())) return leading;
        return calendarDayInZone(instant, timeZone) ?? leading;
    }
    return parseDateOnly(text);
}

function normalizePayDay(value: number | string | null | undefined): number | null {
    // null / undefined / '' mean "no pay_day configured" (Number(null) is 0 →
    // clamped to the 1st, which disabled the next_payday fallback). Mirrors
    // utils/payCycle.ts.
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
function moveToPreviousWorkingDay(date: Date): Date {
    const result = new Date(date);
    while (result.getDay() === 0 || result.getDay() === 6) {
        result.setDate(result.getDate() - 1);
    }
    return result;
}

function addDays(date: Date, days: number): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function paydayForMonth(year: number, month: number, payDay: number, workingDaysOnly: boolean): Date {
    const intended = new Date(year, month, Math.min(payDay, lastDayOfMonth(year, month)));
    return workingDaysOnly ? moveToPreviousWorkingDay(intended) : intended;
}

function addMonths(year: number, month: number, offset: number): { year: number; month: number } {
    const date = new Date(year, month + offset, 1);
    return { year: date.getFullYear(), month: date.getMonth() };
}

function intendedDayOfMonth(year: number, month: number, payDay: number): Date {
    return new Date(year, month, Math.min(payDay, lastDayOfMonth(year, month)));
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
function nominalMonthOf(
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
function matchedNominalMonth(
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
function anchorPaidDate(stored: Date, payDay: number, workingDaysOnly: boolean): Date {
    const day = startOfLocalDay(stored);
    if (!workingDaysOnly) return day;
    const month = matchedNominalMonth(day, payDay, true);
    if (!month) return day;
    const nominalPaid = paydayForMonth(month.year, month.month, payDay, true);
    return nominalPaid.getTime() < day.getTime() ? nominalPaid : day;
}

/** The NOMINAL (unshifted, intended) payday of a payroll month — mirrors
 *  utils/payCycle.ts nominalPaydayForMonth. */
function nominalPaydayForMonth(year: number, month: number, payDay: number): Date {
    return intendedDayOfMonth(year, month, payDay);
}

function daysUntilPayday(fromDate: Date, nextPayday: Date): number {
    // Integer calendar-day difference (mirrors utils/calendarDays.ts) — never
    // (ms difference) / 86400000, which is off by one across a DST change.
    return Math.max(1, calendarDaysBetween(fromDate, nextPayday));
}

function isIrregularFrequency(value: string | null | undefined): boolean {
    const normalized = (value ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    return normalized === 'irregular' ||
        normalized === 'ondemand' ||
        normalized === 'on_demand' ||
        normalized === 'other';
}

/** Mirrors utils/payCycle.ts short-cycle detection (weekly = 7 days,
 *  biweekly = 14). Returns null for monthly/irregular/unknown. */
function shortCycleStepDays(value: string | null | undefined): number | null {
    const normalized = (value ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (normalized === 'weekly') return 7;
    if (normalized === 'biweekly' || normalized === 'bi_weekly') return 14;
    return null;
}

function getPayCycle(profile: ProfileRow, now = new Date()): PayCycleResult {
    const today = startOfLocalDay(now);

    if (isIrregularFrequency(profile.pay_frequency)) {
        const cycleStart = new Date(today.getFullYear(), today.getMonth(), 1);
        const nextPayday = new Date(today.getFullYear(), today.getMonth() + 1, 1);
        return {
            cycleStart,
            nextPayday,
            daysRemaining: daysUntilPayday(today, nextPayday),
            cadence: 'monthly',
        };
    }

    // Weekly / bi-weekly: 7/14-day cadence anchored on next_payday, rolling a
    // stale anchor forward in whole steps. Mirrors utils/payCycle.ts exactly —
    // no anchor falls through to the monthly math below (legacy behaviour).
    const stepDays = shortCycleStepDays(profile.pay_frequency);
    if (stepDays) {
        const anchor = parseStoredDate(profile.next_payday, profile.timezone);
        if (anchor && !Number.isNaN(anchor.getTime())) {
            const shift = (d: Date) => (profile.working_days_only === true ? moveToPreviousWorkingDay(d) : d);
            let next = anchor;
            // Both roll loops are bounded (MAX_ROLL_STEPS); mirrors utils/payCycle.ts.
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
                cadence: stepDays === 7 ? 'weekly' : 'biweekly',
            };
        }
    }

    const rawNextPayday = parseStoredDate(profile.next_payday, profile.timezone);
    const configuredPayDay = normalizePayDay(profile.pay_day);
    const workingDaysOnly = profile.working_days_only === true;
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
    // Mirrors utils/payCycle.ts exactly.
    const creditedMarker = parseStoredDate(profile.last_credited_payday, profile.timezone);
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

function asNumber(value: number | string | null | undefined): number {
    const parsed = Number(value ?? 0);
    return Number.isFinite(parsed) ? parsed : 0;
}

function roundOneDecimal(value: number): number {
    return Math.round(value * 10) / 10;
}

function dateIso(value: Date): string {
    return value.toISOString().slice(0, 10);
}

function userLogPrefix(userId: string | null | undefined): string {
    return userId ? userId.slice(0, 8) : 'unknown';
}

function errorMessage(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

function logCashflowWarning(userId: string, label: string, err: unknown): void {
    console.warn(`[cashflow-summary] ${label}: ${errorMessage(err)} user=${userLogPrefix(userId)}`);
}

function userIdFromAuthHeader(req: Request): string | null {
    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace(/^Bearer\s+/i, '');
    const payload = token.split('.')[1];
    if (!payload) return null;

    try {
        const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
        const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
        const parsed = JSON.parse(atob(padded)) as { sub?: unknown };
        return typeof parsed.sub === 'string' ? parsed.sub : null;
    } catch {
        return null;
    }
}

function normalizeCurrency(value: string | null | undefined): string | null {
    const currency = (value ?? '').trim().toUpperCase();
    return /^[A-Z]{3}$/.test(currency) ? currency : null;
}

function pickPrimaryCurrency(profile: ProfileRow, transactions: TransactionRow[]): string {
    const currencyCounts = new Map<string, number>();
    for (const tx of transactions) {
        const key = normalizeCurrency(tx.currency);
        if (!key) continue;
        currencyCounts.set(key, (currencyCounts.get(key) ?? 0) + 1);
    }
    return Array.from(currencyCounts.entries())
        .sort((a, b) => b[1] - a[1])[0]?.[0] ??
        normalizeCurrency(profile.currency_code) ??
        'GBP';
}

function clampToDay(value: Date): Date {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function inclusiveDayDiff(start: Date, end: Date): number {
    const startDay = clampToDay(start).getTime();
    const endDay = clampToDay(end).getTime();
    return Math.max(1, Math.floor((endDay - startDay) / MS_PER_DAY) + 1);
}

function categoryLabel(rawCategory: string | null | undefined): string {
    const normalized = (rawCategory ?? '').trim().toLowerCase();
    const canonical = CANONICAL_CATEGORIES.find((c) => c.toLowerCase() === normalized);
    return canonical ?? 'Other';
}

function txEffectiveDate(tx: TransactionRow): Date {
    return new Date(tx.created_at);
}

function merchantLabel(tx: TransactionRow): string {
    return tx.merchant?.trim() ||
        tx.description?.trim() ||
        'Unknown merchant';
}

function buildCategoryBreakdown(
    expenseTransactions: TransactionRow[],
    totalExpenseMinor: number,
): Array<{ category: string; spendMinor: number; pct: number }> {
    if (totalExpenseMinor <= 0 || expenseTransactions.length === 0) return [];

    const byCategory = new Map<string, number>();
    for (const tx of expenseTransactions) {
        const category = categoryLabel(tx.category);
        const spendMinor = Math.round(Math.abs(asNumber(tx.amount)) * 100);
        byCategory.set(category, (byCategory.get(category) ?? 0) + spendMinor);
    }

    const named = Array.from(byCategory.entries())
        .filter(([category]) => category !== 'Other')
        .sort((a, b) => b[1] - a[1]);

    const topNamed = named.slice(0, 5);
    const overflowNamed = named.slice(5).reduce((sum, [, value]) => sum + value, 0);
    const otherTotal = (byCategory.get('Other') ?? 0) + overflowNamed;

    const result = topNamed.map(([category, spendMinor]) => ({
        category,
        spendMinor,
        pct: roundOneDecimal((spendMinor / totalExpenseMinor) * 100),
    }));

    if (otherTotal > 0) {
        result.push({
            category: 'Other',
            spendMinor: otherTotal,
            pct: roundOneDecimal((otherTotal / totalExpenseMinor) * 100),
        });
    }

    return result.sort((a, b) => b.spendMinor - a.spendMinor);
}

function buildLargestMerchants(expenseTransactions: TransactionRow[]) {
    const byMerchant = new Map<string, { spendMinor: number; count: number }>();
    for (const tx of expenseTransactions) {
        const merchant = merchantLabel(tx);
        const spendMinor = Math.round(Math.abs(asNumber(tx.amount)) * 100);
        const current = byMerchant.get(merchant) ?? { spendMinor: 0, count: 0 };
        current.spendMinor += spendMinor;
        current.count += 1;
        byMerchant.set(merchant, current);
    }

    return Array.from(byMerchant.entries())
        .map(([name, value]) => ({
            name,
            spendMinor: value.spendMinor,
            count: value.count,
        }))
        .sort((a, b) => b.spendMinor - a.spendMinor || b.count - a.count)
        .slice(0, 5);
}

async function attachTransactionCurrencies(
    serviceClient: ReturnType<typeof import('https://esm.sh/@supabase/supabase-js@2').createClient>,
    userId: string,
    transactions: TransactionRow[],
): Promise<TransactionRow[]> {
    const accountIds = Array.from(new Set(
        transactions
            .map((tx) => tx.bank_account_id)
            .filter((id): id is string => typeof id === 'string' && id.length > 0),
    ));

    if (accountIds.length === 0) return transactions;

    const { data, error } = await serviceClient
        .from('bank_accounts')
        .select('id, currency')
        .eq('user_id', userId)
        .in('id', accountIds);

    if (error) {
        logCashflowWarning(userId, 'bank account currency lookup failed', error);
        return transactions;
    }

    const currencyByAccount = new Map<string, string>();
    for (const row of (data ?? []) as BankAccountCurrencyRow[]) {
        const currency = normalizeCurrency(row.currency);
        if (currency) currencyByAccount.set(row.id, currency);
    }

    return transactions.map((tx) => ({
        ...tx,
        currency: tx.bank_account_id ? currencyByAccount.get(tx.bank_account_id) ?? null : null,
    }));
}

async function fetchWindowTransactions(
    serviceClient: ReturnType<typeof import('https://esm.sh/@supabase/supabase-js@2').createClient>,
    userId: string,
    rangeStart: Date,
    rangeEndInclusive: Date,
): Promise<TransactionRow[]> {
    const createdStart = new Date(rangeStart.getTime() - 3 * MS_PER_DAY);
    const createdEndExclusive = new Date(rangeEndInclusive.getTime() + 1 * MS_PER_DAY);

    const fromCreated = await serviceClient
        .from('transactions')
        .select('id, amount, category, merchant, description, created_at, bank_account_id, exclude_from_budget')
        .eq('user_id', userId)
        .gte('created_at', createdStart.toISOString())
        .lt('created_at', createdEndExclusive.toISOString());

    if (fromCreated.error) {
        throw new Error(`Failed to fetch transactions by created_at: ${fromCreated.error.message}`);
    }

    const all = (fromCreated.data ?? []) as TransactionRow[];
    const deduped = new Map<string, TransactionRow>();
    for (const tx of all) deduped.set(tx.id, tx);

    const filtered = Array.from(deduped.values()).filter((tx) => {
        const d = txEffectiveDate(tx);
        return d >= rangeStart && d <= rangeEndInclusive;
    });

    return attachTransactionCurrencies(serviceClient, userId, filtered);
}

function monthlyMinorFromLegacy(amount: number, frequency: string | null): number {
    const f = (frequency ?? 'monthly').toLowerCase();
    if (f === 'yearly') return Math.round((amount / 12) * 100);
    if (f === 'weekly') return Math.round((amount * 52 / 12) * 100);
    if (f === 'biweekly') return Math.round((amount * 26 / 12) * 100);
    return Math.round(amount * 100);
}

async function fetchSubscriptionsMonthlyEstimateMinor(
    serviceClient: ReturnType<typeof import('https://esm.sh/@supabase/supabase-js@2').createClient>,
    userId: string,
): Promise<number> {
    // Live recurring_payments has amount + frequency + source only. An earlier
    // version probed for monthly_amount_minor/is_active first and fell back
    // here on error; those columns never existed, so every call paid a failed
    // query (42703 in postgres_logs on each summary). Query the real shape.
    const result = await serviceClient
        .from('recurring_payments')
        .select('amount, frequency, source')
        .eq('user_id', userId);

    if (result.error) {
        throw new Error(`Failed to fetch recurring_payments: ${result.error.message}`);
    }

    const rows = (result.data ?? []) as RecurringPaymentRow[];
    return rows.reduce((sum, row) => {
        if ((row.source ?? '').toLowerCase() === 'inactive') return sum;
        const amount = asNumber(row.amount);
        if (amount <= 0) return sum;
        return sum + monthlyMinorFromLegacy(amount, row.frequency);
    }, 0);
}

const KNOWN_SUB_CYCLES = new Set(['weekly', 'biweekly', 'monthly', 'yearly']);

/** Mirrors getNextCycleDate in lib/subscriptionCycle.ts. */
function nextCycleDate(from: Date, cycle: string, billingDay: number): Date {
    const next = new Date(from);
    if (cycle === 'weekly') {
        next.setDate(next.getDate() + 7);
    } else if (cycle === 'biweekly') {
        next.setDate(next.getDate() + 14);
    } else if (cycle === 'yearly') {
        next.setFullYear(next.getFullYear() + 1);
    } else {
        const nextMonth = next.getMonth() + 1;
        const nextYear = nextMonth > 11 ? next.getFullYear() + 1 : next.getFullYear();
        const lastDayOfNextMonth = new Date(nextYear, nextMonth % 12 + 1, 0).getDate();
        next.setFullYear(nextYear, nextMonth % 12, Math.min(billingDay, lastDayOfNextMonth));
    }
    return next;
}

/**
 * Committed subscription/BNPL charges due in [from, untilExclusive), in minor
 * units. A line-for-line mirror of listUpcomingBills (summed by sumUpcomingBills)
 * in lib/safeToSpend.ts —
 * same eligibility rules (no inactive, no first-run sample rows, no
 * foreign-currency rows, finite BNPL plans capped at their remaining
 * installments) and the same in-window cycle roll-forward, so the server and
 * the app can never disagree about what a bill reserve is.
 *
 * WHY the per-day figure needs this (2026-07-29): without a reserve, a
 * subscription is invisible until the day it charges, then lands entirely in
 * totalExpense — so the per-day figure dropped by the full bill on charge day
 * even though the money was always committed. Reserving it up front makes the
 * handoff a no-op: before the charge the bill is in the reserve, after it the
 * SAME amount is in totalExpense and out of the reserve, so
 * (expected − expense − reserve) is unchanged across the boundary.
 *
 * Unlike the client, no charge-day exclusion pass is needed here: this endpoint
 * spreads whole-cycle spend and has no separate "today's spend" drain, so a
 * posted charge is only ever subtracted once.
 */
async function sumUpcomingBillsMinor(
    serviceClient: ReturnType<typeof import('https://esm.sh/@supabase/supabase-js@2').createClient>,
    userId: string,
    from: Date,
    untilExclusive: Date,
    homeCurrency: string | null,
): Promise<number> {
    if (untilExclusive <= from) return 0;

    // No date filter: a stale next_billing_date in the past still has billing
    // dates inside the window once rolled forward (a weekly sub untouched for a
    // month), exactly as the client handles it.
    const { data, error } = await serviceClient
        .from('subscriptions')
        .select('id, name, merchant, amount, billing_day, next_billing_date, cycle, is_sample, currency_code, is_bnpl, bnpl_installment_count, bnpl_installments_paid')
        .eq('user_id', userId)
        .eq('is_active', true);

    if (error) throw new Error(`Failed to fetch subscriptions for reserve: ${error.message}`);

    let total = 0;
    for (const sub of (data ?? []) as ReserveSubscriptionRow[]) {
        if (sub.is_sample === true) continue;
        if (homeCurrency && sub.currency_code
            && sub.currency_code.toUpperCase() !== homeCurrency.toUpperCase()) continue;

        const amount = asNumber(sub.amount);
        if (amount <= 0) continue;

        let due = parseDateOnly(sub.next_billing_date);
        if (!due) continue;

        const rawCycle = String(sub.cycle ?? 'monthly').toLowerCase();
        const cycle = KNOWN_SUB_CYCLES.has(rawCycle) ? rawCycle : 'monthly';
        const billingDayNum = Number(sub.billing_day);
        const billingDay = Number.isFinite(billingDayNum) && billingDayNum >= 1
            ? Math.min(31, Math.floor(billingDayNum))
            : due.getDate();

        const installmentsLeft = sub.is_bnpl === true && Number.isFinite(Number(sub.bnpl_installment_count))
            ? Math.max(0, Number(sub.bnpl_installment_count) - (Number(sub.bnpl_installments_paid) || 0))
            : Infinity;

        let counted = 0;
        for (let guard = 0; due < untilExclusive && counted < installmentsLeft && guard < 120; guard++) {
            if (due >= from) {
                total += Math.round(amount * 100);
                counted++;
            }
            due = startOfLocalDay(nextCycleDate(due, cycle, billingDay));
        }
    }
    return total;
}

// ── Priority-weighted target reservation ─────────────────────────────────────
//
// A line-for-line MIRROR of lib/goalReserve.ts. Both sides are a known drift
// hazard, so __tests__/goalReserve.test.ts reads THIS FILE as text and asserts
// the three constants below are byte-identical to the client's. If you change a
// weight or the cap, change it in lib/goalReserve.ts in the same commit.
//
// Rationale for the weights (full version in lib/goalReserve.ts): HIGH reserves
// the deadline's full required daily pace, MEDIUM — the default band — half of
// it so an unconsidered target can never dominate the day, LOW a token fifth.
//
// Guardrails mirrored here too: reservation is derived from REMAINING
// (target − current) ONLY so money already moved into a goal is never charged
// twice; a fully funded, undated, overdue or foreign-currency target reserves
// nothing; and the total can never exceed GOAL_RESERVE_MAX_FRACTION of the
// pre-reservation allowance.
const PRIORITY_RESERVE_WEIGHTS: Record<string, number> = {
    high: 1,
    medium: 0.5,
    low: 0.2,
};
const DEFAULT_GOAL_PRIORITY = 'medium';
const GOAL_RESERVE_MAX_FRACTION = 0.5;

interface ReserveGoalRow {
    id: string;
    name: string | null;
    target_amount: number | string | null;
    current_amount: number | string | null;
    target_date: string | null;
    is_shared: boolean | null;
    completed_at: string | null;
    archived_at: string | null;
    currency_code: string | null;
    priority?: string | null;
    /** The user's accepted plan (public.goal_plans), attached after the fetch. */
    plan?: { amount: number | string | null; cadence: string | null } | null;
}

/**
 * Mirrors lib/goalCoach/schedule.ts cadenceDays. An accepted plan REPLACES the
 * deadline-derived, priority-weighted reservation for its goal with the plan's
 * amount spread over its cadence, at full weight, never more than remaining.
 * 'when_paid' (irregular income) has no schedule and reserves nothing.
 */
const PLAN_CADENCE_DAYS: Record<string, number> = {
    weekly: 7,
    fortnightly: 14,
    monthly: 365.2425 / 12,
};

interface GoalReserveResult {
    requestedMinor: number;
    appliedMinor: number;
    capMinor: number;
    capped: boolean;
}

const EMPTY_GOAL_RESERVE: GoalReserveResult = {
    requestedMinor: 0,
    appliedMinor: 0,
    capMinor: 0,
    capped: false,
};

/** Mirrors coerceGoalPriority in lib/goalPriority.ts. */
function coerceGoalPriority(value: unknown): string {
    return value === 'high' || value === 'medium' || value === 'low'
        ? value
        : DEFAULT_GOAL_PRIORITY;
}

/** Mirrors resolveGoalPriority: a SHARED goal's priority is per-viewer and
 *  lives in goal_member_prefs, never on the goal row. */
function resolveGoalPriority(goal: ReserveGoalRow, viewerPrefs: Map<string, string>): string {
    if (goal.is_shared) {
        const pref = viewerPrefs.get(goal.id);
        if (pref === 'high' || pref === 'medium' || pref === 'low') return pref;
    }
    return coerceGoalPriority(goal.priority);
}

/**
 * Which calendar day an instant falls on, IN THE USER'S TIMEZONE, as a
 * days-since-epoch integer.
 *
 * THIS FUNCTION RUNS IN UTC. The client runs wherever the user is. Both must
 * agree on the deadline's calendar day or the reservation drifts by a day —
 * and `goals.target_date` is a TIMESTAMPTZ written as the user's LOCAL
 * midnight, so a BST "30 July" is stored `2026-07-29T23:00:00+00:00` and a UTC
 * reader sees the 29th. On this project that is the majority of dated targets,
 * not an edge case, and for a target due tomorrow it collapses daysLeft to 0 →
 * null → the server silently reserves NOTHING while the client reserves fully.
 *
 * So the day is resolved in `timeZone` (profiles.timezone) via Intl, matching
 * how the rest of the app's server-side day math resolves a user's "today".
 * Falls back to the runtime's own day when the profile has no timezone — the
 * pre-existing behaviour, and no worse than it was.
 *
 * Returning a day NUMBER rather than a Date makes the subtraction exact: whole
 * calendar days, immune to the 23/25-hour days a DST transition produces.
 */
function dayNumberInZone(instant: Date, timeZone: string | null): number {
    if (timeZone) {
        try {
            // 'en-CA' formats as YYYY-MM-DD, so the parts come back unambiguous.
            const parts = new Intl.DateTimeFormat('en-CA', {
                timeZone,
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
            }).formatToParts(instant);
            const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
            const y = get('year');
            const m = get('month');
            const d = get('day');
            if (Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)) {
                return Math.floor(Date.UTC(y, m - 1, d) / MS_PER_DAY);
            }
        } catch {
            // Invalid/unknown IANA zone — fall through to the runtime's day.
        }
    }
    return Math.floor(
        Date.UTC(instant.getFullYear(), instant.getMonth(), instant.getDate()) / MS_PER_DAY,
    );
}

/**
 * Recover the calendar day a `target_date` was MEANT to be, without knowing the
 * user's timezone — by rounding the stored instant to the nearest UTC midnight.
 *
 * Why this exists: `profiles.timezone` is populated for 2 of 229 profiles, so
 * dayNumberInZone above almost always falls back to the runtime's day, which on
 * this platform is UTC — reintroducing the exact off-by-one it was added to fix.
 *
 * But the row already carries the answer. The date picker writes the user's
 * LOCAL midnight, so the stored instant sits exactly `offset` hours from a UTC
 * midnight, and the nearest one is the day the user chose:
 *
 *     BST      +1     30 Jul local → 2026-07-29T23:00Z → nearest midnight 30 Jul ✓
 *     JST      +9     30 Jul local → 2026-07-29T15:00Z → nearest midnight 30 Jul ✓
 *     IST    +5:30    30 Jul local → 2026-07-29T18:30Z → nearest midnight 30 Jul ✓
 *     EDT      −4     30 Jul local → 2026-07-30T04:00Z → nearest midnight 30 Jul ✓
 *     HST     −10     30 Jul local → 2026-07-30T10:00Z → nearest midnight 30 Jul ✓
 *
 * Every real offset (−11…+14) is within 14h of the intended midnight, so the
 * nearest is always the right one; the +12 tie rounds up, which is also right.
 * A row genuinely stored AT UTC midnight is unchanged.
 *
 * Used only when the timezone is unknown — a known timezone is more principled
 * (it is also correct for rows not written by the picker) and takes precedence.
 */
function intendedDayFromLocalMidnight(instant: Date): number {
    return Math.round(instant.getTime() / MS_PER_DAY);
}

/**
 * The user's UTC offset in milliseconds, recovered from their OWN dated goals.
 *
 * `daysLeft` is (deadline day − today). intendedDayFromLocalMidnight fixes the
 * deadline, but "today" was still the UTC day — so a Tokyo user at 08:00 on the
 * 30th (23:00Z on the 29th) had the server counting one day MORE than they do,
 * under-reserving every target. Same bug, other operand.
 *
 * There is no data trick for "now" on its own — but there is for the offset.
 * Every picker-written `target_date` IS a local midnight, so its distance from
 * the nearest UTC midnight is exactly the user's offset at that moment. And this
 * only has to work when it matters: the reservation only ever runs over dated
 * goals, so if there is anything to reserve for, there is a row to read the
 * offset from.
 *
 * Accuracy: a row written in winter and read in summer is off by the DST hour,
 * which changes "today" only in the hour around local midnight. That is a far
 * smaller error than the fixed 9–15 hours it replaces, and `profiles.timezone`
 * takes precedence whenever it is set.
 */
function inferUtcOffsetMs(goals: ReserveGoalRow[]): number | null {
    for (const goal of goals) {
        const raw = goal.target_date;
        // A bare date carries no offset information — skip it.
        if (!raw || /^\d{4}-\d{2}-\d{2}$/.test(raw)) continue;
        const parsed = new Date(raw);
        if (Number.isNaN(parsed.getTime())) continue;

        const intoDay = ((parsed.getTime() % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY;
        // Stored = local midnight = UTC midnight − offset. So a value late in the
        // UTC day means a POSITIVE offset (23:00Z → +1h), and one early in the
        // day means a negative one (04:00Z → −4h).
        // `|| 0` normalises the -0 that `-intoDay` produces at exactly UTC midnight.
        return (intoDay > MS_PER_DAY / 2 ? MS_PER_DAY - intoDay : -intoDay) || 0;
    }
    return null;
}

/** The user's "today" as a day number: their timezone when known, otherwise
 *  shifted by the offset inferred from their own targets, otherwise the
 *  runtime's day (UTC) as before. */
function todayDayNumber(now: Date, timeZone: string | null, offsetMs: number | null): number {
    if (timeZone) return dayNumberInZone(now, timeZone);
    if (offsetMs != null) return Math.floor((now.getTime() + offsetMs) / MS_PER_DAY);
    return dayNumberInZone(now, null);
}

/**
 * Mirrors daysUntilTarget in lib/goalReserve.ts: whole days to the deadline,
 * null when the target is undated, unparseable, due today or already overdue
 * (an overdue target would otherwise try to reserve its entire remaining
 * balance in a single day).
 *
 * A bare 'YYYY-MM-DD' is read from parts — it carries no zone to honour, and
 * Date.parse would treat it as UTC midnight. Anything with a time is a real
 * instant and is resolved to the user's calendar day (see dayNumberInZone).
 */
function daysUntilTarget(
    targetDate: string | null,
    now: Date,
    timeZone: string | null,
    /** Pre-resolved via todayDayNumber so every goal in one request is measured
     *  against the SAME "today" — recomputing per goal could straddle midnight. */
    todayNumber: number = todayDayNumber(now, timeZone, null),
): number | null {
    if (!targetDate) return null;

    let dueDayNumber: number;
    const dateOnly = targetDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnly) {
        dueDayNumber = Math.floor(
            Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])) / MS_PER_DAY,
        );
    } else {
        const parsed = new Date(targetDate);
        if (Number.isNaN(parsed.getTime())) return null;
        dueDayNumber = timeZone
            ? dayNumberInZone(parsed, timeZone)
            : intendedDayFromLocalMidnight(parsed);
    }

    const days = dueDayNumber - todayNumber;
    return days >= 1 ? days : null;
}

/**
 * Total priority-weighted daily target reservation, in minor units.
 *
 * `allowanceMinor` is the pre-reservation daily figure the reservation is taken
 * from; the cap is applied against it and `capped` reports whether it bound.
 */
function deriveGoalReserveMinor(
    goals: ReserveGoalRow[],
    viewerPrefs: Map<string, string>,
    now: Date,
    homeCurrency: string | null,
    allowanceMinor: number,
    /** profiles.timezone — the zone the deadline's calendar day is resolved in
     *  so a UTC runtime can't disagree with the user's client. */
    timeZone: string | null,
): GoalReserveResult {
    if (goals.length === 0) return EMPTY_GOAL_RESERVE;

    // Resolve "today" ONCE for the whole request: the user's timezone when set,
    // otherwise the offset read off their own dated targets (see inferUtcOffsetMs).
    const todayNumber = todayDayNumber(now, timeZone, timeZone ? null : inferUtcOffsetMs(goals));

    let requestedMinor = 0;
    for (const goal of goals) {
        if (goal.completed_at || goal.archived_at) continue;
        if (homeCurrency && goal.currency_code
            && goal.currency_code.toUpperCase() !== homeCurrency.toUpperCase()) continue;

        const target = asNumber(goal.target_amount);
        if (target <= 0) continue;
        // REMAINING only — never the full target. current_amount has already
        // left the spendable wallet, so reserving against it would charge the
        // user a second time for money they've already moved.
        const remaining = Math.max(0, target - asNumber(goal.current_amount));
        if (remaining <= 0) continue;

        if (goal.plan) {
            const days = PLAN_CADENCE_DAYS[goal.plan.cadence ?? ''];
            const amount = asNumber(goal.plan.amount);
            if (days && amount > 0) requestedMinor += Math.round(Math.min(amount, remaining) * 100) / days;
            continue;
        }

        const daysLeft = daysUntilTarget(goal.target_date, now, timeZone, todayNumber);
        if (daysLeft == null) continue;

        const weight = PRIORITY_RESERVE_WEIGHTS[resolveGoalPriority(goal, viewerPrefs)]
            ?? PRIORITY_RESERVE_WEIGHTS[DEFAULT_GOAL_PRIORITY];
        requestedMinor += Math.round(remaining * 100) / daysLeft * weight;
    }

    requestedMinor = Math.round(requestedMinor);
    const capMinor = Math.max(0, allowanceMinor) * GOAL_RESERVE_MAX_FRACTION;
    const appliedMinor = Math.round(Math.min(requestedMinor, capMinor));

    return {
        requestedMinor,
        appliedMinor,
        capMinor: Math.round(capMinor),
        // Sub-penny overshoot is float noise, not a cap the user would see.
        capped: requestedMinor - capMinor > 0.5,
    };
}

/**
 * Goals the reservation applies to: the ones the user OWNS plus the shared ones
 * they've JOINED (goal_contributors) — mirrors lib/aiGoalsFetch.ts. Filtering on
 * user_id alone would drop shared goals the user helped fund, so a shared HIGH
 * target would silently reserve nothing here while the client reserved for it.
 *
 * Fails OPEN (empty list = no reservation): a missing goal fetch should give the
 * old, slightly generous figure, never drop the whole summary.
 */
async function fetchGoalReserveInputs(
    serviceClient: ReturnType<typeof import('https://esm.sh/@supabase/supabase-js@2').createClient>,
    userId: string,
): Promise<{ goals: ReserveGoalRow[]; viewerPrefs: Map<string, string> }> {
    const empty = { goals: [] as ReserveGoalRow[], viewerPrefs: new Map<string, string>() };

    try {
        const [ownedRes, joinedRes, prefsRes] = await Promise.all([
            serviceClient
                .from('goals')
                .select('id, name, target_amount, current_amount, target_date, is_shared, completed_at, archived_at, currency_code, priority')
                .eq('user_id', userId)
                .is('parent_goal_id', null),
            serviceClient.from('goal_contributors').select('goal_id').eq('user_id', userId),
            serviceClient.from('goal_member_prefs').select('goal_id, priority').eq('user_id', userId),
        ]);

        if (ownedRes.error) throw new Error(ownedRes.error.message);

        const goals = (ownedRes.data ?? []) as ReserveGoalRow[];
        const seen = new Set(goals.map((g) => g.id));

        const joinedIds = ((joinedRes.data ?? []) as { goal_id: string }[])
            .map((r) => r.goal_id)
            .filter((id) => !seen.has(id));

        if (joinedIds.length > 0) {
            const joinedGoals = await serviceClient
                .from('goals')
                .select('id, name, target_amount, current_amount, target_date, is_shared, completed_at, archived_at, currency_code, priority')
                .in('id', joinedIds)
                .is('parent_goal_id', null);
            if (!joinedGoals.error) goals.push(...((joinedGoals.data ?? []) as ReserveGoalRow[]));
        }

        const viewerPrefs = new Map<string, string>();
        for (const row of ((prefsRes.data ?? []) as { goal_id: string; priority: string }[])) {
            viewerPrefs.set(row.goal_id, row.priority);
        }

        // Accepted plans for goals the user can still see (owned or joined).
        // A missing table (pre-migration) or failed read leaves every goal on
        // its deadline-derived reservation — the old behaviour.
        if (goals.length > 0) {
            const plansRes = await serviceClient
                .from('goal_plans')
                .select('goal_id, amount, cadence')
                .eq('user_id', userId)
                .eq('status', 'active')
                .in('goal_id', goals.map((g) => g.id));
            if (!plansRes.error) {
                const byGoal = new Map<string, { amount: number | string | null; cadence: string | null }>();
                for (const row of ((plansRes.data ?? []) as { goal_id: string; amount: number | string | null; cadence: string | null }[])) {
                    byGoal.set(row.goal_id, { amount: row.amount, cadence: row.cadence });
                }
                for (const goal of goals) goal.plan = byGoal.get(goal.id) ?? null;
            }
        }

        return { goals, viewerPrefs };
    } catch (err) {
        logCashflowWarning(userId, 'goal reserve inputs failed', err);
        return empty;
    }
}

async function fetchSubscriptionsSummary(
    serviceClient: ReturnType<typeof import('https://esm.sh/@supabase/supabase-js@2').createClient>,
    userId: string,
    windowStart: Date,
    windowEnd: Date,
    reserveFrom: Date,
    reserveUntilExclusive: Date,
    homeCurrency: string | null,
): Promise<SubscriptionsSummary> {
    let monthlyEstMinor = 0;
    let upcomingReserveMinor = 0;
    let dueThisCycle: SubscriptionsSummary['dueThisCycle'] = [];

    try {
        upcomingReserveMinor = await sumUpcomingBillsMinor(
            serviceClient, userId, reserveFrom, reserveUntilExclusive, homeCurrency,
        );
    } catch (err) {
        // Fail OPEN to the pre-reserve behaviour: a missing reserve is the old,
        // slightly generous figure; a thrown error would drop the whole summary.
        logCashflowWarning(userId, 'upcoming-bill reserve failed', err);
        upcomingReserveMinor = 0;
    }

    try {
        monthlyEstMinor = await fetchSubscriptionsMonthlyEstimateMinor(serviceClient, userId);
    } catch (err) {
        logCashflowWarning(userId, 'subscriptions monthly estimate failed', err);
    }

    try {
        const dueSubscriptionsRes = await serviceClient
            .from('subscriptions')
            .select('id, name, merchant, amount, next_billing_date, billing_day')
            .eq('user_id', userId)
            .eq('is_active', true)
            .gte('next_billing_date', dateIso(windowStart))
            .lte('next_billing_date', dateIso(windowEnd))
            .order('next_billing_date', { ascending: true });

        if (dueSubscriptionsRes.error) {
            throw new Error(`Failed to fetch subscriptions due this cycle: ${dueSubscriptionsRes.error.message}`);
        }

        dueThisCycle = ((dueSubscriptionsRes.data ?? []) as SubscriptionRow[]).map((row) => ({
            id: row.id,
            name: row.name ?? row.merchant ?? 'Subscription',
            amountMinor: Math.round(asNumber(row.amount) * 100),
            nextBillingDate: (row.next_billing_date ?? '').slice(0, 10),
            billingDay: row.billing_day ?? null,
        }));
    } catch (err) {
        logCashflowWarning(userId, 'subscriptions due lookup failed', err);
        monthlyEstMinor = 0;
        dueThisCycle = [];
    }

    return { monthlyEstMinor, upcomingReserveMinor, dueThisCycle };
}

// deno-lint-ignore no-explicit-any
async function readLastCreditedPayday(client: any, userId: string): Promise<string | null> {
    try {
        const res = await client
            .from('profiles')
            .select('last_credited_payday')
            .eq('id', userId)
            .maybeSingle();
        if (!res || res.error) return null;
        const raw = res.data?.last_credited_payday;
        return typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : null;
    } catch {
        return null;
    }
}

function toCycleRequest(value: unknown): CycleRequest {
    return value === 'previous' ? 'previous' : 'current';
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    let userIdForLog: string | null = null;

    try {
        // Auth only — safe-to-spend is a free-tier number (the dashboard shows it
        // to everyone); the Pro gate here made every server consumer of the same
        // math (Atlas context, summer-day) 402 for free users.
        const ctx = await requireAuthenticatedUser(req);
        userIdForLog = ctx.user.id;

        let body: RequestBody = {};
        try {
            body = await req.json();
        } catch {
            // optional body
        }
        const cycle = toCycleRequest(body.cycle);

        const { data: profile, error: profileErr } = await ctx.serviceClient
            .from('profiles')
            .select(
                'id, pay_day, next_payday, working_days_only, pay_frequency, monthly_income, stretch_horizon_days, currency_code, timezone, sts_reserve_basis',
            )
            .eq('id', ctx.user.id)
            .maybeSingle();

        if (profileErr) throw new Error(`Failed to fetch profile: ${profileErr.message}`);
        if (!profile) throw new Error('Profile not found');

        // The credited-payday marker is its OWN select (never in the list above):
        // this function can deploy before the migration is applied, and a missing
        // column (42703), a stale schema cache (PGRST204), a grant gap (42501) or
        // any other failure must mean "no marker", never a 500.
        (profile as ProfileRow).last_credited_payday = await readLastCreditedPayday(ctx.serviceClient, ctx.user.id);

        const now = new Date();
        const payCycle = getPayCycle(profile as ProfileRow, now);
        const currentStart = startOfLocalDay(payCycle.cycleStart);
        const currentToday = startOfLocalDay(now);
        const fullCycleLengthDays = Math.max(1, Math.round((payCycle.nextPayday.getTime() - currentStart.getTime()) / MS_PER_DAY));

        const previousStart = new Date(currentStart);
        previousStart.setDate(previousStart.getDate() - fullCycleLengthDays);
        const previousEnd = new Date(currentStart);
        previousEnd.setDate(previousEnd.getDate() - 1);

        const windowStart = cycle === 'current' ? currentStart : previousStart;
        const windowEnd = cycle === 'current' ? currentToday : previousEnd;

        const previousWindowStart = previousStart;
        const previousWindowEnd = previousEnd;

        const [windowTxs, previousTxs, subscriptions, goalReserveInputs] = await Promise.all([
            fetchWindowTransactions(ctx.serviceClient, ctx.user.id, windowStart, windowEnd),
            cycle === 'current'
                ? fetchWindowTransactions(ctx.serviceClient, ctx.user.id, previousWindowStart, previousWindowEnd)
                : Promise.resolve([] as TransactionRow[]),
            fetchSubscriptionsSummary(
                ctx.serviceClient, ctx.user.id, windowStart, windowEnd,
                // Reserve window: today → next payday (exclusive), matching
                // lib/safeToSpend.ts. A charge due ON payday is paid from the
                // NEXT cycle's income, so it must not be reserved from this one.
                currentToday, payCycle.nextPayday,
                normalizeCurrency((profile as ProfileRow).currency_code),
            ),
            fetchGoalReserveInputs(ctx.serviceClient, ctx.user.id),
        ]);

        const incomeTxs = windowTxs.filter(isCountableIncome);
        const expenseTxs = windowTxs.filter(isCountableSpend);
        const primaryCurrency = pickPrimaryCurrency(profile as ProfileRow, [...windowTxs, ...previousTxs]);

        const actualIncomeMinor = incomeTxs.reduce((sum, tx) => sum + Math.round(asNumber(tx.amount) * 100), 0);
        const totalExpenseMinor = expenseTxs.reduce((sum, tx) => sum + Math.round(Math.abs(asNumber(tx.amount)) * 100), 0);

        // Weekly/bi-weekly cycles expect one week's (fortnight's) share of the
        // monthly income — divisors mirror the client's getNormalizedMonthly
        // (×4.333 / ×2.166) so expected-vs-actual stays coherent per cycle.
        const expectedBase = asNumber(profile.monthly_income ?? 0) / (
            payCycle.cadence === 'weekly' ? 4.333 : payCycle.cadence === 'biweekly' ? 2.166 : 1
        );
        const expectedMinor = Math.round(Math.max(0, expectedBase) * 100);

        const byCategory = buildCategoryBreakdown(expenseTxs, totalExpenseMinor);
        const largestMerchants = buildLargestMerchants(expenseTxs);

        const daysElapsed = inclusiveDayDiff(windowStart, windowEnd);
        const daysRemaining = cycle === 'current'
            ? Math.max(0, payCycle.daysRemaining)
            : 0;

        const prevIncomeMinor = previousTxs
            .filter(isCountableIncome)
            .reduce((sum, tx) => sum + Math.round(asNumber(tx.amount) * 100), 0);
        const prevExpenseMinor = previousTxs
            .filter(isCountableSpend)
            .reduce((sum, tx) => sum + Math.round(Math.abs(asNumber(tx.amount)) * 100), 0);

        const comparison = cycle === 'previous' || previousTxs.length === 0
            ? null
            : (() => {
                const currByCategory = new Map<string, number>();
                const prevByCategory = new Map<string, number>();
                for (const tx of expenseTxs) {
                    const key = categoryLabel(tx.category);
                    currByCategory.set(key, (currByCategory.get(key) ?? 0) + Math.round(Math.abs(asNumber(tx.amount)) * 100));
                }
                for (const tx of previousTxs.filter(isCountableSpend)) {
                    const key = categoryLabel(tx.category);
                    prevByCategory.set(key, (prevByCategory.get(key) ?? 0) + Math.round(Math.abs(asNumber(tx.amount)) * 100));
                }

                let topGrowingCategory: { category: string; deltaPct: number } | null = null;
                for (const category of CANONICAL_CATEGORIES) {
                    const prev = prevByCategory.get(category) ?? 0;
                    const curr = currByCategory.get(category) ?? 0;
                    if (prev <= 0 || curr <= prev) continue;

                    const deltaPct = roundOneDecimal(((curr - prev) / prev) * 100);
                    if (!topGrowingCategory || deltaPct > topGrowingCategory.deltaPct) {
                        topGrowingCategory = { category, deltaPct };
                    }
                }

                return {
                    previousIncomeMinor: prevIncomeMinor,
                    previousExpensesMinor: prevExpenseMinor,
                    expensesDeltaPct: prevExpenseMinor > 0
                        ? roundOneDecimal(((totalExpenseMinor - prevExpenseMinor) / prevExpenseMinor) * 100)
                        : null,
                    topGrowingCategory,
                };
            })();

        // Committed bills are reserved off the top before spreading, exactly as
        // lib/safeToSpend.ts does — so the figure never offers money a known
        // subscription will claim later in the cycle, and stays CONSTANT through
        // a subscription charge (the bill simply moves from the reserve into
        // totalExpenseMinor; the difference is unchanged).
        const preGoalPerDayMinor = cycle === 'current' && expectedMinor > 0 && daysRemaining > 0
            ? Math.max(0, Math.round(
                (expectedMinor - totalExpenseMinor - subscriptions.upcomingReserveMinor) / daysRemaining,
            ))
            : null;

        // Priority-weighted target reservation — the server half of
        // lib/goalReserve.ts. Applied to the SAME pre-reservation allowance the
        // client uses, capped at the same fraction, and floored at 0 so the
        // figure can never render as a negative daily number.
        const goalReserve = preGoalPerDayMinor == null
            ? EMPTY_GOAL_RESERVE
            : deriveGoalReserveMinor(
                goalReserveInputs.goals,
                goalReserveInputs.viewerPrefs,
                now,
                normalizeCurrency((profile as ProfileRow).currency_code),
                preGoalPerDayMinor,
                (profile as ProfileRow).timezone ?? null,
            );

        // Gates only the SUBTRACTION, never the computation. The client mirror is
        // `reserveForTargets` on deriveSafeToSpend (lib/safeToSpend.ts), fed by
        // loadGoalReserveInputs (lib/goalReserveLoader.ts) from the same
        // profiles.sts_reserve_basis column. Keep the two in step. Anything other
        // than an explicit false reserves, so a missing column or an older row
        // can never quietly inflate the number this endpoint reports.
        const reserveForTargets = (profile as ProfileRow).sts_reserve_basis !== false;
        const goalReserveAppliedMinor = reserveForTargets ? goalReserve.appliedMinor : 0;

        const safeToSpendPerDayMinor = preGoalPerDayMinor == null
            ? null
            : Math.max(0, preGoalPerDayMinor - goalReserveAppliedMinor);

        return json({
            cycle,
            currency: primaryCurrency,
            cycleStart: dateIso(windowStart),
            cycleEnd: dateIso(windowEnd),
            daysElapsed,
            daysRemaining,
            income: {
                expectedMinor,
                actualMinor: actualIncomeMinor,
                deltaMinor: actualIncomeMinor - expectedMinor,
            },
            expenses: {
                totalMinor: totalExpenseMinor,
                byCategory,
                dailyAvgMinor: Math.round(totalExpenseMinor / Math.max(1, daysElapsed)),
                largestMerchants,
            },
            subscriptions: {
                monthlyEstMinor: subscriptions.monthlyEstMinor,
                upcomingReserveMinor: subscriptions.upcomingReserveMinor,
                dueThisCycle: subscriptions.dueThisCycle,
            },
            comparison,
            safeToSpendPerDayMinor,
            // Surfaced, not silently clamped: when `capped` is true the user's
            // targets asked for more per day than half the allowance, and the
            // client can say so instead of quietly under-reserving.
            goalReserve: {
                // What was ACTUALLY subtracted — 0 when the user has opted out.
                // Reconcile safeToSpendPerDayMinor against this, never against
                // wouldApplyPerDayMinor. Mirrors goalReservePerDay on the client.
                perDayMinor: goalReserveAppliedMinor,
                // What the reservation WOULD hold back if switched back on, so
                // the choice can be presented with its price attached.
                wouldApplyPerDayMinor: goalReserve.appliedMinor,
                applied: reserveForTargets && goalReserve.appliedMinor > 0,
                requestedPerDayMinor: goalReserve.requestedMinor,
                capPerDayMinor: goalReserve.capMinor,
                capped: goalReserve.capped,
            },
        }, 200, req);
    } catch (err) {
        const logUserId = userIdForLog ?? userIdFromAuthHeader(req);
        console.error(`[cashflow-summary] ${errorMessage(err)} user=${userLogPrefix(logUserId)}`);
        if (err instanceof AuthError) {
            if (err.status === 402) {
                // Surface as 402 + pro_required so the client paywall handler
                // (hooks/useEdgeFunctionError) routes the user to /upgrade.
                return json({
                    error: 'This is a Pro feature. Upgrade to Stash Pro to see your cashflow summary.',
                    code: 'pro_required',
                }, 402, req);
            }
            if (err.status === 401) {
                return json({
                    error: err.message || 'Please sign in again.',
                    code: 'auth_error',
                }, 401, req);
            }
            if (err.status >= 500) {
                return json({
                    error: err.message || 'Internal error',
                    code: 'internal_error',
                }, 500, req);
            }
            return authErrorResponse(err, cors);
        }
        return json({
            error: 'Internal error',
            code: 'internal_error',
        }, 500, req);
    }
});
