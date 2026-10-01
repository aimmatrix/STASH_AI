import { localDayNumber } from '../utils/calendarDays';
import {
    addMonths,
    anchorPaidDate,
    moveToPreviousWorkingDay,
    nominalMonthOf,
    nominalOfStoredPayday,
    nominalPaydayForMonth,
    parseLastRunDay,
    parseStoredDate,
    paydayForMonth,
    type StoredPaydayState,
} from '../utils/payCycle';
import { isIrregularFrequency, toAppPayFrequency, toDateString } from '../utils/paydayLogic';
import { calculateConfirmedHourlyPay, hoursPromptDate, isHourlyPayType } from './hourlyPay';
import { suppressesPaydayFeatures } from './incomeMode';
import { CREDITED_MARKER_COLUMN, isMarkerColumnError } from './paydayMarker';
import {
    scheduleHourlyHoursNotification,
    schedulePaydayMidnightNotification,
    schedulePaydayNotification,
} from './notificationService';
import { emitDashboardInvalidate } from './offlineEvents';
import { supabase } from './supabase';
import { currencyCodeField } from './walletCurrency';

export type PaydayResult =
    | {
        status: 'success';
        amount: number;
        currencySymbol: string;
        /** The local calendar day (YYYY-MM-DD) the LATEST credited payday was PAID
         *  (its transaction row is dated this day) — not the day this ran. */
        paidOn?: string;
        /** True when the credit is not "today's pay": the paid day is before today,
         *  or more than one payday was credited. Callers must not announce it as
         *  landing today (live: 1 Oct, the missed 25 Sep payday). */
        catchUp?: boolean;
        /** How many paydays this open credited (all passes). */
        cycles?: number;
    }
    | {
        status: 'hours_required';
        paydayDate: string;
        hourlyRate: number;
        suggestedHours: number;
        currencySymbol: string;
    }
    | { status: 'not_payday' }
    | { status: 'already_processed' }
    | { status: 'error'; message: string };

export type HourlyHoursSubmissionResult = PaydayResult | {
    status: 'hours_saved';
    amount: number;
    hours: number;
    paydayDate: string;
    currencySymbol: string;
};

/** Runaway guard: never credit more than this many missed cycles in one pass. */
const MAX_CATCH_UP_CYCLES = 12;
/** A capped pass is followed by further passes in the SAME open (each one a
 *  separate atomic claim) until every owed payday is credited — bounded, so a
 *  corrupt far-past next_payday cannot loop forever. */
const MAX_CATCH_UP_PASSES = 10;
// The marker column name lives with the pure "did a credit land today" helper
// (lib/paydayMarker.ts), which the Audit tab imports without this file's graph.
export { CREDITED_MARKER_COLUMN };

/** Column added by supabase/migrations/20260728120000_income_mode.sql. */
const INCOME_MODE_COLUMN = 'income_mode';

/** A read that failed because `column` does not exist (42703 / PostgREST PGRST204). */
function isMissingColumnError(error: { code?: string | null; message?: string | null }, column: string): boolean {
    const code = String(error.code ?? '');
    return (code === '42703' || code === 'PGRST204') && String(error.message ?? '').includes(column);
}

/** A write that failed because the credited-payday marker column is missing
 *  (42703 / PostgREST PGRST204) or not writable by this role (42501). The same
 *  classification as a read failure: see isMarkerColumnError. */
export function isMarkerWriteError(error: { code?: string | null; message?: string | null }): boolean {
    return isMarkerColumnError(error);
}

/**
 * Pure function: given the currently-stored next_payday and "now", returns
 * one Date per missed cycle (in chronological order) plus the resulting
 * next_payday that is guaranteed to be in the future relative to `now`.
 *
 * Mirrors the catch-up loop in `catchUpBnpl` (lib/bnpl.ts) — if the app was
 * closed across multiple paydays, every missed cycle is credited instead of
 * just the most recent one, and next_payday is advanced until it's ahead of
 * `now` (bounded by MAX_CATCH_UP_CYCLES as a runaway guard).
 *
 * ONE SOURCE OF TRUTH for "the Nth payday": this shares utils/payCycle.ts
 * (paydayForMonth / nominalMonthOf / moveToPreviousWorkingDay) with getPayCycle
 * and paydayLogic. A weekend payday is paid on the PRECEDING working day.
 *
 * MONTHLY: the stored date is the ADJUSTED (paid) date, so it is first mapped
 * back to the NOMINAL payroll month it stands for (Fri 30 Oct is November's
 * payday for pay_day 1), and every later payday advances that nominal month and
 * re-applies the backward shift. Advancing from the adjusted date's own month
 * (the old rule) re-derived the same payday and credited it twice. The stored
 * date itself is credited first on its PAID day (utils/payCycle.ts
 * anchorPaidDate: the stored date, except a legacy row written under the old
 * forward-Monday rule — Mon 2 Nov, pay_day 31 — which is credited once, on
 * Fri 30 Oct, and then self-heals onto the new rule). `payDay` falls back to the stored date's day
 * of month when the profile has none (a shifted stored date then can't be
 * traced back to its nominal month — configure pay_day to avoid that).
 *
 * WEEKLY / BI-WEEKLY: the cadence steps the UNSHIFTED anchor by 7/14 days; a
 * working-days shift only moves the day it is PAID (same rule as getPayCycle),
 * so a Saturday anchor is credited on Friday and the cadence can never creep.
 */
export function computeMissedPaydays(
    nextPayday: Date,
    now: Date,
    options: {
        payDay: number;
        workingDaysOnly: boolean;
        /** 7 (weekly) or 14 (bi-weekly): advance in fixed day steps so the
         *  weekday cadence is preserved — advancing a weekly anchor by one
         *  MONTH both destroyed the cadence and under-counted paydays
         *  (review B1). Omit/null = monthly day-of-month advance. */
        stepDays?: number | null;
    },
): {
    missed: Date[];
    /** The NOMINAL (unshifted) date of each entry of `missed`, same order — what
     *  profiles.last_credited_payday records. */
    nominals: Date[];
    finalNextPayday: Date;
    /** True when MAX_CATCH_UP_CYCLES stopped the loop with paydays still due:
     *  `finalNextPayday` is then the first UNCREDITED one. */
    capped: boolean;
} {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const stored = new Date(nextPayday.getFullYear(), nextPayday.getMonth(), nextPayday.getDate());
    const missed: Date[] = [];
    const nominals: Date[] = [];
    const { workingDaysOnly, stepDays } = options;

    if (stepDays) {
        // Fixed-step cadence rolls from the unshifted anchor; the PAID day is
        // the (optionally shifted) anchor.
        const paidOn = (d: Date) => (workingDaysOnly ? moveToPreviousWorkingDay(d) : d);
        let cursor = stored;
        for (let i = 0; i < MAX_CATCH_UP_CYCLES && paidOn(cursor).getTime() <= today.getTime(); i++) {
            missed.push(paidOn(cursor));
            nominals.push(new Date(cursor));
            cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + stepDays);
        }
        return { missed, nominals, finalNextPayday: cursor, capped: paidOn(cursor).getTime() <= today.getTime() };
    }

    const payDay = options.payDay || stored.getDate();
    let nominal = nominalMonthOf(stored, payDay, workingDaysOnly);
    // The first payday is credited on its PAID day (anchorPaidDate): the stored
    // date itself, except a legacy forward-Monday row (Mon 2 Nov, pay_day 31)
    // which is paid on its nominal month's preceding Friday — the same day
    // getPayCycle turns the cycle over, and it self-heals onto the new rule.
    let cursor = anchorPaidDate(stored, payDay, workingDaysOnly);
    for (let i = 0; i < MAX_CATCH_UP_CYCLES && cursor.getTime() <= today.getTime(); i++) {
        missed.push(new Date(cursor));
        nominals.push(nominalPaydayForMonth(nominal.year, nominal.month, payDay));
        nominal = addMonths(nominal.year, nominal.month, 1);
        cursor = paydayForMonth(nominal.year, nominal.month, payDay, workingDaysOnly);
    }
    return { missed, nominals, finalNextPayday: cursor, capped: cursor.getTime() <= today.getTime() };
}

/** What the profile holds RIGHT NOW about the payday schedule. */
export interface FreshPaydayState {
    stored: StoredPaydayState;
    /** next_payday exactly as the database returned it — the value to
     *  compare-and-swap on when writing (null = no payday stored). */
    rawNextPayday: string | null;
}

/**
 * Reads next_payday, last_income_processed_at, pay_day, pay_frequency and the
 * credited-payday marker in one query. The income screen calls this immediately
 * before it saves: a screen opened before the income processor credited a
 * payday holds a snapshot that is wrong by then, and saving from it rewound
 * next_payday onto a payday already paid. Null when the read fails.
 */
export async function fetchStoredPaydayState(userId: string): Promise<FreshPaydayState | null> {
    const base = 'next_payday, last_income_processed_at, pay_day, pay_frequency';
    try {
        // Typed loosely: the column list is built at run time.
        const read = (withMarker: boolean): PromiseLike<{ data: any; error: any }> => supabase
            .from('profiles')
            .select(withMarker ? `${base}, ${CREDITED_MARKER_COLUMN}` : base)
            .eq('id', userId)
            .single();
        let { data, error } = await read(true);
        if (error) {
            // Only a missing (42703) or ungranted (42501) marker column reads without
            // it. Any other failure is transient: ask for the full projection again,
            // so a blip cannot hand the income screen a snapshot with no marker.
            ({ data, error } = await read(!isMarkerColumnError(error)));
        }
        if (error || !data) return null;
        const row = data as Record<string, any>;
        return {
            rawNextPayday: row.next_payday ? String(row.next_payday) : null,
            stored: {
                nextPayday: parseStoredDate(row.next_payday),
                payDay: row.pay_day ?? null,
                lastProcessedDate: parseLastRunDay(row.last_income_processed_at),
                frequency: row.pay_frequency ?? null,
                lastCreditedPayday: row[CREDITED_MARKER_COLUMN] ? parseStoredDate(String(row[CREDITED_MARKER_COLUMN])) : null,
            },
        };
    } catch {
        return null;
    }
}

/** True when the monthly payday of nominal month `k` is already paid: its date is
 *  on/before the credited marker, or it falls in the marker's own nominal month
 *  (two paydays in one calendar month only happen through a working-days shift
 *  across a month boundary, and those are DIFFERENT nominal months). */
function isCreditedMonthlyNominal(
    k: { year: number; month: number },
    payDay: number,
    creditedMarker: Date,
): boolean {
    if (nominalPaydayForMonth(k.year, k.month, payDay).getTime() <= creditedMarker.getTime()) return true;
    return k.year === creditedMarker.getFullYear() && k.month === creditedMarker.getMonth();
}

/**
 * The first payday whose NOMINAL date is AFTER `creditedMarker`, starting from
 * a stored next_payday that is already credited (a screen opened before a
 * credit and saved after it rewound the column onto it). Used to roll such a
 * rewound value straight forward. Same schedule rules as computeMissedPaydays;
 * weekly/bi-weekly anchors are returned UNSHIFTED (that is what is stored).
 */
export function firstUncreditedPayday(
    nextPayday: Date,
    creditedMarker: Date,
    options: { payDay: number; workingDaysOnly: boolean; stepDays?: number | null },
): Date {
    const stored = new Date(nextPayday.getFullYear(), nextPayday.getMonth(), nextPayday.getDate());
    const { workingDaysOnly, stepDays } = options;
    if (stepDays) {
        let cursor = stored;
        for (let i = 0; i < 5000 && cursor.getTime() <= creditedMarker.getTime(); i++) {
            cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + stepDays);
        }
        return cursor;
    }
    const payDay = options.payDay || stored.getDate();
    let nominal = nominalMonthOf(stored, payDay, workingDaysOnly);
    let cursor = anchorPaidDate(stored, payDay, workingDaysOnly);
    // A MONTHLY payday is one salary per NOMINAL month: a later day of the marker's
    // own nominal month (pay_day edited 25 -> 28 after the 25 Sep credit) is the
    // same month's pay, already received — skipped, not credited a second time.
    for (let i = 0; i < 1200 && isCreditedMonthlyNominal(nominal, payDay, creditedMarker); i++) {
        nominal = addMonths(nominal.year, nominal.month, 1);
        cursor = paydayForMonth(nominal.year, nominal.month, payDay, workingDaysOnly);
    }
    return cursor;
}

/** One pass of the income processor. `capped` = MAX_CATCH_UP_CYCLES stopped it
 *  with more paydays still owed. */
interface PaydayPassOutcome {
    result: PaydayResult;
    capped: boolean;
}

const PROFILE_PAYDAY_COLUMNS =
    'next_payday, monthly_income, income_amount, currency_code, currency_symbol, last_income_processed_at, pay_day, working_days_only, pay_frequency, income_pay_type, hourly_rate, average_weekly_hours, hours_prompt_enabled, hours_prompt_lead_days, pending_payday_hours, pending_payday_date';

/** The profile read, with the two optional columns this processor can live
 *  without: the credited-payday marker and the income mode. */
function profilePaydaySelect(withMarker: boolean, withIncomeMode: boolean): string {
    return [
        PROFILE_PAYDAY_COLUMNS,
        withIncomeMode ? INCOME_MODE_COLUMN : null,
        withMarker ? CREDITED_MARKER_COLUMN : null,
    ].filter(Boolean).join(', ');
}

/**
 * Checks if today is the user's payday and processes income if so.
 * Returns 'success' with amount details, or a reason why it didn't trigger.
 * Security: only runs once per day via `last_income_processed_at` timestamp.
 *
 * A run that hits MAX_CATCH_UP_CYCLES (a long-dormant app) is followed, in the
 * same open, by further passes — each its own atomic claim — until every owed
 * payday is credited, so a long absence never drops paydays.
 */
export async function checkAndProcessPayday(): Promise<PaydayResult> {
    let credited = 0;
    let cycles = 0;
    let anyCatchUp = false;
    let paidOn: string | undefined;
    let currencySymbol = '$';
    let firstOutcome: PaydayResult | null = null;
    for (let pass = 0; pass < MAX_CATCH_UP_PASSES; pass++) {
        const { result, capped } = await runPaydayPass(pass > 0);
        if (pass === 0) firstOutcome = result;
        // A later pass that finds nothing more (or fails) must not hide the
        // credit an earlier pass already made.
        if (result.status !== 'success') break;
        credited += result.amount;
        cycles += result.cycles ?? 1;
        anyCatchUp = anyCatchUp || result.catchUp === true;
        // Passes run in date order, so the last pass holds the latest payday.
        paidOn = result.paidOn ?? paidOn;
        currencySymbol = result.currencySymbol;
        if (!capped) break;
    }
    if (credited <= 0) return firstOutcome ?? { status: 'not_payday' };
    const catchUp = anyCatchUp || cycles > 1;
    // One confirmation toast for everything credited in this open. A catch-up says
    // which pay was added, not "has landed" (see schedulePaydayNotification).
    schedulePaydayNotification(credited, currencySymbol, { paidOn, catchUp, cycles }).catch(() => {});
    return { status: 'success', amount: credited, currencySymbol, paidOn, catchUp, cycles };
}

async function runPaydayPass(skipDayGate: boolean, allowHeal = true): Promise<PaydayPassOutcome> {
    const outcome = (result: PaydayResult, capped = false): PaydayPassOutcome => ({ result, capped });
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return outcome({ status: 'error', message: 'Not authenticated' });

        // Fetch profile with payday settings. The credited-payday marker is
        // requested with them; a database that predates its migration (42703
        // "column does not exist") or has not granted it yet (42501) fails this
        // read — retry without it and run on the last-run fallback (the marker is
        // then neither read nor written). ONLY those errors drop it
        // (isMarkerColumnError): after a transient failure (network, timeout) the
        // retry asks for the full projection again, because a read that quietly
        // lost the marker means the claim never writes it, a genuine same-day
        // payday shows no "landed" banner, and the credited-payday skip goes stale.
        //
        // The income mode is read here too, and dropped ONLY when the error names
        // it as a missing column: it is the gate below, so a transient failure
        // must not lose it on the retry either.
        let markerSupported = true;
        let incomeModeReadable = true;
        // Typed loosely: the column list is built at run time, which the
        // client's select-string parser cannot type.
        const readProfile = (): PromiseLike<{ data: any; error: any }> => supabase
            .from('profiles')
            .select(profilePaydaySelect(markerSupported, incomeModeReadable))
            .eq('id', user.id)
            .single();
        let { data: profile, error: profileError } = await readProfile();
        // At most: drop income_mode, drop the marker, and one transient retry.
        let transientRetried = false;
        for (let retry = 0; profileError && retry < 3; retry++) {
            if (incomeModeReadable && isMissingColumnError(profileError, INCOME_MODE_COLUMN)) incomeModeReadable = false;
            else if (markerSupported && isMarkerColumnError(profileError)) markerSupported = false;
            else if (!transientRetried) transientRetried = true;
            else break;
            ({ data: profile, error: profileError } = await readProfile());
        }

        if (profileError || !profile) {
            return outcome({ status: 'error', message: profileError?.message || 'Profile not found' });
        }

        // An income mode with no paydays ('none': no regular income; 'irregular':
        // gigs, gifts, support) is never credited one, whatever stale pay_day /
        // pay_frequency it still carries. This row is the source of truth: the UI
        // gate (BiometricVault waiting on useIncomeMode) can race the mode read and
        // see the default 'unset', which behaves as a salary — live, 1 Oct 2026, a
        // 'none' account was credited £800 that way. Before ANY write below.
        if (suppressesPaydayFeatures((profile as any).income_mode)) {
            return outcome({ status: 'not_payday' });
        }

        // The mode this run judged is part of every write's compare-and-swap (heal,
        // roll-forward, claim), exactly like next_payday and last_income_processed_at:
        // if setIncomeSources moves the account to 'none' / 'irregular' between the
        // read above and a write, that write matches 0 rows and is "someone else
        // changed it" (nothing credited, nothing notified), instead of paying an
        // account that just said it has no payday. Skipped when the row carries no
        // income_mode (a database without the column, read without it).
        const modeGuard = <Q extends { eq: (c: string, v: any) => Q; is: (c: string, v: null) => Q }>(query: Q): Q => {
            if (!incomeModeReadable || !('income_mode' in (profile as object))) return query;
            const mode = (profile as any).income_mode;
            return mode === null ? query.is(INCOME_MODE_COLUMN, null) : query.eq(INCOME_MODE_COLUMN, mode);
        };

        // Irregular-income users (freelancers, students) never receive auto
        // payday top-ups — their income arrives ad-hoc via the Add Cash flow.
        if (isIrregularFrequency((profile as any).pay_frequency)) {
            return outcome({ status: 'not_payday' });
        }

        const isHourly = isHourlyPayType((profile as any).income_pay_type);

        // The local day of the last income RUN (last_income_processed_at).
        const lastRunDay: Date | null = profile.last_income_processed_at
            ? (() => {
                const at = new Date(profile.last_income_processed_at);
                return Number.isNaN(at.getTime()) ? null : new Date(at.getFullYear(), at.getMonth(), at.getDate());
            })()
            : null;

        // The NOMINAL date of the last payday credited (null on a row that has
        // not been credited since the marker existed).
        const rawMarker = markerSupported ? (profile as any)[CREDITED_MARKER_COLUMN] : null;
        const creditedMarker: Date | null = rawMarker ? parseStoredDate(String(rawMarker)) : null;

        // No usable payday configuration. Hourly workers can still record a
        // real paycheck when their planning estimate is zero, as long as their
        // hourly rate is configured.
        if (!profile.next_payday || (isHourly ? Number((profile as any).hourly_rate) <= 0 : !profile.monthly_income)) {
            return outcome({ status: 'not_payday' });
        }

        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        // parseStoredDate, NOT new Date(): next_payday is stored as a date-only
        // 'YYYY-MM-DD' string (new Date() parses that as UTC midnight — in every
        // UTC-negative timezone the PREVIOUS local day, so the trigger would
        // credit a day early and drift the payday, review M2) or, on ~20% of
        // rows, a timestamptz written from a device's local midnight
        // ('2026-07-19T23:00:00+00:00' is Mon 20 Jul in London). parseStoredDate
        // resolves both to the intended local calendar day.
        const nextPayday = parseStoredDate(String(profile.next_payday)) ?? new Date(NaN);
        if (Number.isNaN(nextPayday.getTime())) return outcome({ status: 'not_payday' });
        const paydayDate = new Date(nextPayday.getFullYear(), nextPayday.getMonth(), nextPayday.getDate());
        const paydayDateString = toDateString(paydayDate);
        const pendingDateMatches = String((profile as any).pending_payday_date ?? '').slice(0, 10) === paydayDateString;
        const pendingHours = Number((profile as any).pending_payday_hours);
        const hasConfirmedHours = pendingDateMatches && Number.isFinite(pendingHours) && pendingHours >= 0;

        const appFrequency = toAppPayFrequency((profile as any).pay_frequency);
        const stepDays = appFrequency === 'weekly' ? 7 : appFrequency === 'biweekly' ? 14 : null;
        const configuredPayDay = Number(profile.pay_day) || paydayDate.getDate();
        // Weekly/bi-weekly users keep pay_day in step with the anchor's
        // day-of-month (the income screen writes the same), so a later switch to
        // monthly starts from the day they actually see, not a stale one.
        const paydaySyncFor = (next: Date): Record<string, unknown> => (stepDays ? { pay_day: next.getDate() } : {});

        // Weekly/bi-weekly users are paid PER CYCLE, not per month: crediting
        // the normalized monthly_income every 7/14 days would pay them ~4.3x
        // (review B1). Prefer the raw per-paycheck income_amount; fall back to
        // un-normalizing monthly_income with the same divisors
        // getNormalizedMonthly multiplies by. (Hourly pay is per confirmed hours,
        // set below.)
        const monthlyIncome = Number(profile.monthly_income);
        const rawPerPaycheck = Number((profile as any).income_amount);
        const perPaycheck = stepDays
            ? (Number.isFinite(rawPerPaycheck) && rawPerPaycheck > 0
                ? rawPerPaycheck
                : monthlyIncome / (stepDays === 7 ? 4.333 : 2.166))
            : monthlyIncome;
        const currencySymbol = profile.currency_symbol || '$';

        // A stored payday whose NOMINAL date is on/before the last credited
        // payday is already PAID: it is a stale value (a screen opened before the
        // credit, saved after it — or an older build's income screen — rewound
        // the column). Heal it NOW, before anything else can act on it: roll
        // next_payday to the first uncredited payday (compare-and-swap on the
        // stored value; no credit, no rows) and run the pass again against the
        // healed value — the first uncredited payday may itself be due. Done
        // ahead of the once-a-day gate (a rewind on payday itself would otherwise
        // sit wrong until tomorrow) and ahead of the hourly hours prompt (never
        // ask for hours twice, never ask for the wrong payday's hours).
        if (
            allowHeal &&
            creditedMarker &&
            (nominalOfStoredPayday(paydayDate, configuredPayDay, !!profile.working_days_only, stepDays).getTime()
                <= creditedMarker.getTime() ||
                (!stepDays &&
                    isCreditedMonthlyNominal(
                        nominalMonthOf(paydayDate, configuredPayDay, !!profile.working_days_only),
                        configuredPayDay,
                        creditedMarker,
                    )))
        ) {
            const healed = firstUncreditedPayday(paydayDate, creditedMarker, {
                payDay: configuredPayDay,
                workingDaysOnly: !!profile.working_days_only,
                stepDays,
            });
            let healQuery = supabase
                .from('profiles')
                .update({ next_payday: toDateString(healed), ...paydaySyncFor(healed) })
                .eq('id', user.id)
                .eq('next_payday', String(profile.next_payday));
            healQuery = profile.last_income_processed_at
                ? healQuery.eq('last_income_processed_at', profile.last_income_processed_at)
                : healQuery.is('last_income_processed_at', null);
            const { data: healedRows, error: healError } = await modeGuard(healQuery).select('id');
            if (healError) {
                if (__DEV__) console.error('[PaydayTrigger] Stale payday heal failed:', healError);
                return outcome({ status: 'error', message: healError.message });
            }
            // Someone else moved it first: nothing to do this run.
            if (!healedRows || healedRows.length === 0) return outcome({ status: 'already_processed' });
            emitDashboardInvalidate('payday');
            const healedRun = await runPaydayPass(skipDayGate, false);
            // The healed-over payday WAS already processed; "not payday" is only
            // what the next one says.
            return healedRun.result.status === 'not_payday' ? outcome({ status: 'already_processed' }) : healedRun;
        }

        // Security: only one income run per day. Checked BEFORE the hourly hours
        // prompt: nothing can be credited today, so re-asking an hourly user for
        // hours right after they were paid (or after they saved the income screen
        // on payday) is noise that also stores hours for the wrong payday. A
        // capped catch-up (skipDayGate) is the same open continuing.
        if (!skipDayGate && lastRunDay && lastRunDay >= today) {
            return outcome({ status: 'already_processed' });
        }

        // Hourly pay is never inferred from the average. During the configured
        // lead window (and on/after payday), pause and ask for this period's
        // actual hours unless they have already been confirmed.
        if (isHourly && !hasConfirmedHours) {
            const promptEnabled = (profile as any).hours_prompt_enabled !== false;
            const leadDays = Number((profile as any).hours_prompt_lead_days ?? 1);
            const promptDay = hoursPromptDate(paydayDate, promptEnabled ? leadDays : 0);
            if (today >= promptDay) {
                return outcome({
                    status: 'hours_required',
                    paydayDate: paydayDateString,
                    hourlyRate: Number((profile as any).hourly_rate),
                    suggestedHours: Math.max(0, Number((profile as any).average_weekly_hours) || 0) *
                        (toAppPayFrequency((profile as any).pay_frequency) === 'biweekly' ? 2 :
                            toAppPayFrequency((profile as any).pay_frequency) === 'monthly' ? 4.333 : 1),
                    currencySymbol: profile.currency_symbol || '$',
                });
            }
        }

        // Check if today has reached the payday. A weekly/bi-weekly anchor with
        // working_days_only is PAID on the preceding working day, so compare on
        // that day (same rule as getPayCycle); a monthly stored date is
        // already the paid date.
        const isShortCycleUser = stepDays !== null;
        const paidDate = profile.working_days_only && isShortCycleUser
            ? moveToPreviousWorkingDay(paydayDate)
            // Monthly (non-hourly): the PAID day of the stored date — a legacy
            // forward-Monday row is paid on its Friday, like getPayCycle.
            : !isShortCycleUser && !isHourly
                ? anchorPaidDate(paydayDate, configuredPayDay, !!profile.working_days_only)
                : paydayDate;
        if (today < paidDate) {
            return outcome({ status: 'not_payday' });
        }

        // --- PROCESS PAYDAY ---
        const amount = isHourly
            ? calculateConfirmedHourlyPay(Number((profile as any).hourly_rate), pendingHours)
            : perPaycheck;

        // 1. Catch up on every missed cycle (app closed across multiple
        // paydays), not just the most recent one — mirrors catchUpBnpl.
        // Weekly/bi-weekly advance in 7/14-day steps so the weekday cadence
        // survives (review B1); monthly keeps the day-of-month advance.
        const payDay = profile.pay_day || paydayDate.getDate();
        const computedCycles = computeMissedPaydays(paydayDate, isHourly ? paydayDate : now, {
            payDay,
            workingDaysOnly: !!profile.working_days_only,
            stepDays,
        });
        const finalNextPayday = computedCycles.finalNextPayday;

        // Guard: should be unreachable since `today >= paydayDate` was already
        // checked above, but keep the function total in case of a race.
        if (computedCycles.missed.length === 0) {
            return outcome({ status: 'not_payday' });
        }

        // NEVER RE-CREDIT A PAYDAY THAT WAS ALREADY CREDITED. The stored
        // next_payday is the first UNCREDITED payday; a screen opened before a
        // credit and saved after it (or an older build's income screen) can
        // rewrite it back onto a payday the processor already paid — live: 3
        // users got a second 'Monthly Income - Payday'.
        //
        // With profiles.last_credited_payday (written by every claim below) the
        // answer is exact: a cycle is credited when its NOMINAL date is on/before
        // that marker. The nominal date — not the paid day — is what survives a
        // working_days_only toggle around a weekend (Fri 30 Oct paid for Sun 1
        // Nov; toggled off, Nov is still credited) and a late catch-up: a run on
        // Fri 30 Oct that credited 1 Oct leaves 1 Nov OWED even though its
        // (later-toggled) Friday is not after the run day. Applies to hourly pay
        // too — a stale rewind must not ask for hours a second time.
        //
        // Only a row with no marker yet (before its first credit on the marker
        // build, or a database without the column) falls back to the old proxy:
        // paydays on/before the last income RUN were paid by that run. Hourly
        // pay is exempt from the proxy — it credits ONE cycle per run, only after
        // the user confirms hours, so a late hourly catch-up legitimately has its
        // next payday dated on/before the run that paid the previous one.
        const cycles = computedCycles.missed.map((paid, i) => ({ paid, nominal: computedCycles.nominals[i] }));
        const due = creditedMarker
            ? cycles.filter((cycle) => cycle.nominal.getTime() > creditedMarker.getTime())
            // A chained continuation pass (skipDayGate) continues an open whose
            // first pass already wrote last_income_processed_at = today: without
            // the marker the run-day proxy would drop every cycle beyond the
            // first pass's cap (a >12-cycle dormant user lost the rest for good).
            // next_payday only ever advances by our own claim, so nothing on a
            // continuation pass is already credited.
            : isHourly || !lastRunDay || skipDayGate
                ? cycles
                : cycles.filter((cycle) => cycle.paid.getTime() > lastRunDay.getTime());
        const missed = due.map((cycle) => cycle.paid);
        const paydaySync = paydaySyncFor(finalNextPayday);

        if (missed.length === 0) {
            // Everything due was already credited: ROLL next_payday forward only
            // (compare-and-swap on the stored value; no wallet credit, no
            // transaction rows, last_income_processed_at untouched).
            let rollQuery = supabase
                .from('profiles')
                .update({ next_payday: toDateString(finalNextPayday), ...paydaySync })
                .eq('id', user.id)
                .eq('next_payday', String(profile.next_payday));
            rollQuery = profile.last_income_processed_at
                ? rollQuery.eq('last_income_processed_at', profile.last_income_processed_at)
                : rollQuery.is('last_income_processed_at', null);
            const { data: rolledRows, error: rollError } = await modeGuard(rollQuery).select('id');
            if (rollError) {
                if (__DEV__) console.error('[PaydayTrigger] Roll-forward failed:', rollError);
                return outcome({ status: 'error', message: rollError.message });
            }
            // Someone else moved the row (or its mode changed) first: nothing was
            // rolled, so schedule nothing either.
            if (!rolledRows || rolledRows.length === 0) return outcome({ status: 'already_processed' });
            emitDashboardInvalidate('payday');
            if (isHourly) {
                if ((profile as any).hours_prompt_enabled !== false) {
                    scheduleHourlyHoursNotification(
                        finalNextPayday,
                        Number((profile as any).hours_prompt_lead_days ?? 1),
                    ).catch(() => {});
                }
            } else {
                schedulePaydayMidnightNotification(finalNextPayday, amount, currencySymbol).catch(() => {});
            }
            return outcome({ status: 'already_processed' });
        }

        const totalAmount = amount * missed.length;
        const newNextPayday = finalNextPayday;
        const lastCreditedNominal = due[due.length - 1].nominal;

        // 2. CLAIM this payday with a compare-and-swap BEFORE crediting a penny.
        // Two concurrent runs (a second device, or a fast relaunch) both read
        // the same pre-claim next_payday / last_income_processed_at above. We
        // advance the payday bookkeeping columns predicated on those PRIOR
        // values, so only the first run whose predicate still matches wins the
        // UPDATE; the loser gets zero rows back and aborts with NO credit and NO
        // transaction inserts. This replaces the old read-newBalance-then-write
        // absolute update, whose lost-update race let the second run's absolute
        // write clobber the first run's credit while both inserted income rows.
        //
        // next_payday is stored as a local 'YYYY-MM-DD' string (audit F10): the
        // local-calendar toDateString(), NOT toISOString(), which would shift a
        // local-midnight Date to the previous day in every UTC+ timezone.
        // Fallback path (no marker) with more paydays still owed after this capped
        // pass: DO NOT stamp today as the run day. The run-day proxy is the only
        // thing that separates "paid" from "owed" there, and a continuation pass
        // that fails after this claim would leave the NEXT open judging every
        // remaining owed cycle "already paid" by this pass's stamp (9 of 22
        // weekly paydays lost in the chain-failure probe). The final pass of the
        // chain stamps the day; the day gate is skipped by the continuation itself.
        const runStamp = (useMarker: boolean): string | null =>
            !useMarker && computedCycles.capped ? (profile.last_income_processed_at ?? null) : now.toISOString();
        const claimPayload: Record<string, unknown> = {
            last_income_processed_at: runStamp(markerSupported),
            next_payday: toDateString(newNextPayday),
            ...paydaySync,
        };
        // The credited-payday marker moves in the SAME atomic claim.
        if (markerSupported) claimPayload[CREDITED_MARKER_COLUMN] = toDateString(lastCreditedNominal);
        if (isHourly) {
            claimPayload.pending_payday_hours = null;
            claimPayload.pending_payday_date = null;
        }
        // What to put back if the credit or the ledger insert fails after the claim.
        const releasePayload: Record<string, unknown> = {
            last_income_processed_at: profile.last_income_processed_at,
            next_payday: profile.next_payday,
            ...(stepDays ? { pay_day: profile.pay_day } : {}),
            ...(markerSupported ? { [CREDITED_MARKER_COLUMN]: rawMarker ?? null } : {}),
            ...(isHourly ? {
                pending_payday_hours: (profile as any).pending_payday_hours,
                pending_payday_date: (profile as any).pending_payday_date,
            } : {}),
        };

        const buildClaim = (payload: Record<string, unknown>) => {
            let claimQuery = supabase
                .from('profiles')
                .update(payload)
                .eq('id', user.id)
                .eq('next_payday', String(profile.next_payday));

            // last_income_processed_at may be null (first-ever payday) — PostgREST
            // needs .is() for null and .eq() otherwise.
            claimQuery = profile.last_income_processed_at
                ? claimQuery.eq('last_income_processed_at', profile.last_income_processed_at)
                : claimQuery.is('last_income_processed_at', null);
            if (isHourly) {
                // If another device edits the hours while this run is claiming the
                // payday, do not clear or credit a stale value.
                claimQuery = claimQuery
                    .eq('pending_payday_hours', (profile as any).pending_payday_hours)
                    .eq('pending_payday_date', String((profile as any).pending_payday_date));
            }
            return modeGuard(claimQuery).select('id');
        };

        let { data: claimedRows, error: claimError } = await buildClaim(claimPayload);

        // Half-applied migration: SELECT on the marker column is granted but UPDATE
        // is not (42501), or the column vanished between the read and the write
        // (42703 / PostgREST PGRST204). Nothing was written — the UPDATE is a
        // single statement that failed as a whole — so retry the SAME compare-and-
        // swap once WITHOUT the marker (last-run fallback semantics). Still one
        // claim, still one credit: the retry's predicate is the same prior values.
        if (claimError && markerSupported && isMarkerWriteError(claimError)) {
            markerSupported = false;
            delete claimPayload[CREDITED_MARKER_COLUMN];
            delete releasePayload[CREDITED_MARKER_COLUMN];
            claimPayload.last_income_processed_at = runStamp(false);
            ({ data: claimedRows, error: claimError } = await buildClaim(claimPayload));
        }

        if (claimError) {
            if (__DEV__) console.error('[PaydayTrigger] Claim update failed:', claimError);
            return outcome({ status: 'error', message: claimError.message });
        }

        if (!claimedRows || claimedRows.length === 0) {
            // Another run advanced next_payday between our read and this write —
            // it already claimed (or is claiming) this payday. Abort cleanly.
            return outcome({ status: 'already_processed' });
        }

        // 3. Credit the wallet with an atomic DELTA (never an absolute write) so
        // a concurrent wallet mutation (round-up sweep, quick expense) can't be
        // clobbered. Runs only AFTER we've won the claim, so it fires exactly
        // once per payday.
        const { error: creditError } = await supabase.rpc('adjust_wallet_balance', {
            p_user_id: user.id,
            p_delta: totalAmount,
        });

        if (creditError) {
            if (__DEV__) console.error('[PaydayTrigger] Wallet credit failed; releasing claim:', creditError);
            // Release the claim so a later run can retry from a clean state.
            await supabase
                .from('profiles')
                .update(releasePayload)
                .eq('id', user.id);
            return outcome({ status: 'error', message: creditError.message });
        }

        // 4. Insert one income transaction PER missed cycle, dated at that
        // cycle's payday, AFTER the balance is credited.
        const cycleWord = stepDays === 7 ? 'Weekly' : stepDays === 14 ? 'Bi-weekly' : 'Monthly';
        const description = isHourly
            ? `${cycleWord} hourly pay — ${pendingHours.toLocaleString()} hours × ${currencySymbol}${Number((profile as any).hourly_rate).toLocaleString()}`
            : missed.length > 1 ? `${cycleWord} Income - Payday (catch-up ${missed.length}x)` : `${cycleWord} Income - Payday`;
        const { error: txError } = await supabase
            .from('transactions')
            .insert(
                missed.map((cycleDate) => ({
                    user_id: user.id,
                    amount: amount,
                    description,
                    merchant: 'Income',
                    category: 'Income',
                    type: 'income',
                    is_one_off: false,
                    created_at: cycleDate.toISOString(),
                    // Pay is credited in the wallet currency read above.
                    ...currencyCodeField(profile.currency_code),
                })),
            );

        if (txError) {
            if (__DEV__) console.error('[PaydayTrigger] Transaction insert error:', txError);
            // Roll back: reverse the credit with the opposite delta AND release
            // the claim, so the wallet and bookkeeping return to their pre-run
            // state and a later run can retry.
            await supabase.rpc('adjust_wallet_balance', {
                p_user_id: user.id,
                p_delta: -totalAmount,
            });
            await supabase
                .from('profiles')
                .update(releasePayload)
                .eq('id', user.id);
            return outcome({ status: 'error', message: 'Failed to record income transaction' });
        }

        if (__DEV__) console.log(`[PaydayTrigger] ✅ Payday processed: ${currencySymbol}${totalAmount} (${missed.length} cycle${missed.length > 1 ? 's' : ''})`);

        // The home ring and balance move from this; realtime alone is not guaranteed.
        emitDashboardInvalidate('payday');

        // 5. Schedule the NEXT payday notification at OS level so it fires at
        //    midnight automatically, even if the app isn't opened. (The
        //    immediate "your money has landed" toast is fired once by the caller,
        //    with the total credited across every pass of this open.)
        if (isHourly && (profile as any).hours_prompt_enabled !== false) {
            scheduleHourlyHoursNotification(
                newNextPayday,
                Number((profile as any).hours_prompt_lead_days ?? 1),
            ).catch(() => {});
        } else {
            schedulePaydayMidnightNotification(newNextPayday, amount, currencySymbol).catch(() => {});
        }

        // The latest credited payday's PAID day (its ledger row is dated this day).
        // A payday paid before today, or several at once, is a catch-up: this run
        // is not the day the money was due (live, 1 Oct: the missed 25 Sep).
        const latestPaid = missed[missed.length - 1];
        return outcome({
            status: 'success',
            amount: totalAmount,
            currencySymbol,
            paidOn: toDateString(latestPaid),
            catchUp: missed.length > 1 || localDayNumber(latestPaid) < localDayNumber(today),
            cycles: missed.length,
        }, computedCycles.capped);
    } catch (err: any) {
        if (__DEV__) console.error('[PaydayTrigger] Unexpected error:', err);
        return outcome({ status: 'error', message: err?.message || 'Unknown error' });
    }
}

/**
 * Save the actual hours for the current pay period. Before payday this creates
 * a pending, reviewable amount; on/after payday it immediately runs the normal
 * atomic payday claim and records the income transaction.
 */
export async function submitHourlyHours(actualHours: number): Promise<HourlyHoursSubmissionResult> {
    if (!Number.isFinite(actualHours) || actualHours < 0 || actualHours > 744) {
        return { status: 'error', message: 'Enter hours between 0 and 744' };
    }

    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return { status: 'error', message: 'Not authenticated' };

        const hourlyColumns = 'next_payday, income_pay_type, hourly_rate, currency_symbol';
        const readProfile = (withIncomeMode: boolean): PromiseLike<{ data: any; error: any }> => supabase
            .from('profiles')
            .select(withIncomeMode ? `${hourlyColumns}, ${INCOME_MODE_COLUMN}` : hourlyColumns)
            .eq('id', user.id)
            .single();
        let { data: profile, error } = await readProfile(true);
        // Only a database that lacks the column reads without it (see runPaydayPass).
        if (error && isMissingColumnError(error, INCOME_MODE_COLUMN)) ({ data: profile, error } = await readProfile(false));

        if (error || !profile) return { status: 'error', message: error?.message || 'Profile not found' };
        // No paydays for this income mode: hours saved now would only be credited
        // by the processor, which refuses — so do not store them either.
        if (!isHourlyPayType((profile as any).income_pay_type) || !profile.next_payday
            || suppressesPaydayFeatures((profile as any).income_mode)) {
            return { status: 'error', message: 'Hourly pay is not configured' };
        }

        const hourlyRate = Number((profile as any).hourly_rate);
        if (!Number.isFinite(hourlyRate) || hourlyRate <= 0) {
            return { status: 'error', message: 'Enter a valid hourly rate in your income settings' };
        }

        const payday = parseStoredDate(String(profile.next_payday)) ?? new Date(String(profile.next_payday));
        const paydayDate = toDateString(payday);
        const { data: savedRows, error: saveError } = await supabase
            .from('profiles')
            .update({
                pending_payday_hours: Math.round(actualHours * 100) / 100,
                pending_payday_date: paydayDate,
            })
            .eq('id', user.id)
            .eq('next_payday', String(profile.next_payday))
            .select('id');

        if (saveError) return { status: 'error', message: saveError.message };
        if (!savedRows || savedRows.length === 0) {
            return { status: 'error', message: 'That pay period changed. Please review the latest payday.' };
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const payDay = new Date(payday.getFullYear(), payday.getMonth(), payday.getDate());
        if (today >= payDay) return checkAndProcessPayday();

        return {
            status: 'hours_saved',
            amount: calculateConfirmedHourlyPay(hourlyRate, actualHours),
            hours: actualHours,
            paydayDate,
            currencySymbol: profile.currency_symbol || '$',
        };
    } catch (err: any) {
        return { status: 'error', message: err?.message || 'Could not save hours' };
    }
}
