import { isIrregularFrequency, parseLocalDate, toAppPayFrequency, toDateString } from '../utils/paydayLogic';
import { calculateConfirmedHourlyPay, hoursPromptDate, isHourlyPayType } from './hourlyPay';
import {
    scheduleHourlyHoursNotification,
    schedulePaydayMidnightNotification,
    schedulePaydayNotification,
} from './notificationService';
import { emitDashboardInvalidate } from './offlineEvents';
import { supabase } from './supabase';
import { currencyCodeField } from './walletCurrency';

export type PaydayResult =
    | { status: 'success'; amount: number; currencySymbol: string }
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

/**
 * Advances a single monthly payday by exactly one cycle, honoring the
 * configured `payDay` (day-of-month, clamped to the shorter month) and, when
 * `workingDaysOnly` is set, rolling forward off weekends.
 */
function advanceOneMonthlyCycle(fromDate: Date, payDay: number, workingDaysOnly: boolean): Date {
    const nextMonth = fromDate.getMonth() + 1;
    const nextYear = nextMonth > 11 ? fromDate.getFullYear() + 1 : fromDate.getFullYear();
    const nextMonthLastDay = new Date(nextYear, (nextMonth % 12) + 1, 0).getDate();
    const advanced = new Date(nextYear, nextMonth % 12, Math.min(payDay, nextMonthLastDay));

    if (workingDaysOnly) {
        while (advanced.getDay() === 0 || advanced.getDay() === 6) {
            advanced.setDate(advanced.getDate() + 1);
        }
    }
    return advanced;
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
): { missed: Date[]; finalNextPayday: Date } {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let cursor = new Date(nextPayday.getFullYear(), nextPayday.getMonth(), nextPayday.getDate());
    const missed: Date[] = [];

    for (let i = 0; i < MAX_CATCH_UP_CYCLES && cursor.getTime() <= today.getTime(); i++) {
        missed.push(new Date(cursor));
        cursor = options.stepDays
            // Fixed-step cadence rolls from the unshifted anchor (same rule as
            // utils/payCycle.ts) — working-days shifts are display-only there.
            ? new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + options.stepDays)
            : advanceOneMonthlyCycle(cursor, options.payDay || cursor.getDate(), options.workingDaysOnly);
    }

    return { missed, finalNextPayday: cursor };
}

/**
 * Checks if today is the user's payday and processes income if so.
 * Returns 'success' with amount details, or a reason why it didn't trigger.
 * Security: only runs once per day via `last_income_processed_at` timestamp.
 */
export async function checkAndProcessPayday(): Promise<PaydayResult> {
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return { status: 'error', message: 'Not authenticated' };

        // Fetch profile with payday settings
        const { data: profile, error: profileError } = await supabase
            .from('profiles')
            .select('next_payday, monthly_income, income_amount, currency_code, currency_symbol, last_income_processed_at, pay_day, working_days_only, pay_frequency, income_pay_type, hourly_rate, average_weekly_hours, hours_prompt_enabled, hours_prompt_lead_days, pending_payday_hours, pending_payday_date')
            .eq('id', user.id)
            .single();

        if (profileError || !profile) {
            return { status: 'error', message: profileError?.message || 'Profile not found' };
        }

        // Irregular-income users (freelancers, students) never receive auto
        // payday top-ups — their income arrives ad-hoc via the Add Cash flow.
        if (isIrregularFrequency((profile as any).pay_frequency)) {
            return { status: 'not_payday' };
        }

        const isHourly = isHourlyPayType((profile as any).income_pay_type);

        // No usable payday configuration. Hourly workers can still record a
        // real paycheck when their planning estimate is zero, as long as their
        // hourly rate is configured.
        if (!profile.next_payday || (isHourly ? Number((profile as any).hourly_rate) <= 0 : !profile.monthly_income)) {
            return { status: 'not_payday' };
        }

        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        // parseLocalDate, NOT new Date(): next_payday is stored as a date-only
        // 'YYYY-MM-DD' string, which new Date() parses as UTC midnight — in
        // every UTC-negative timezone that lands on the PREVIOUS local day, so
        // the trigger would credit income a day early and drift the payday
        // (review M2).
        const nextPayday = parseLocalDate(String(profile.next_payday));
        const paydayDate = new Date(nextPayday.getFullYear(), nextPayday.getMonth(), nextPayday.getDate());
        const paydayDateString = toDateString(paydayDate);
        const pendingDateMatches = String((profile as any).pending_payday_date ?? '').slice(0, 10) === paydayDateString;
        const pendingHours = Number((profile as any).pending_payday_hours);
        const hasConfirmedHours = pendingDateMatches && Number.isFinite(pendingHours) && pendingHours >= 0;

        // Hourly pay is never inferred from the average. During the configured
        // lead window (and on/after payday), pause and ask for this period's
        // actual hours unless they have already been confirmed.
        if (isHourly && !hasConfirmedHours) {
            const promptEnabled = (profile as any).hours_prompt_enabled !== false;
            const leadDays = Number((profile as any).hours_prompt_lead_days ?? 1);
            const promptDay = hoursPromptDate(paydayDate, promptEnabled ? leadDays : 0);
            if (today >= promptDay) {
                return {
                    status: 'hours_required',
                    paydayDate: paydayDateString,
                    hourlyRate: Number((profile as any).hourly_rate),
                    suggestedHours: Math.max(0, Number((profile as any).average_weekly_hours) || 0) *
                        (toAppPayFrequency((profile as any).pay_frequency) === 'biweekly' ? 2 :
                            toAppPayFrequency((profile as any).pay_frequency) === 'monthly' ? 4.333 : 1),
                    currencySymbol: profile.currency_symbol || '$',
                };
            }
        }

        // Check if today has reached the payday
        if (today < paydayDate) {
            return { status: 'not_payday' };
        }

        // Security: Check if already processed today
        if (profile.last_income_processed_at) {
            const lastProcessed = new Date(profile.last_income_processed_at);
            const lastProcessedDate = new Date(
                lastProcessed.getFullYear(),
                lastProcessed.getMonth(),
                lastProcessed.getDate()
            );

            if (lastProcessedDate >= today) {
                return { status: 'already_processed' };
            }
        }

        // --- PROCESS PAYDAY ---
        // Weekly/bi-weekly users are paid PER CYCLE, not per month: crediting
        // the normalized monthly_income every 7/14 days would pay them ~4.3x
        // (review B1). Prefer the raw per-paycheck income_amount; fall back to
        // un-normalizing monthly_income with the same divisors
        // getNormalizedMonthly multiplies by.
        const appFrequency = toAppPayFrequency((profile as any).pay_frequency);
        const stepDays = appFrequency === 'weekly' ? 7 : appFrequency === 'biweekly' ? 14 : null;
        const monthlyIncome = Number(profile.monthly_income);
        const rawPerPaycheck = Number((profile as any).income_amount);
        const amount = isHourly
            ? calculateConfirmedHourlyPay(Number((profile as any).hourly_rate), pendingHours)
            : stepDays
                ? (Number.isFinite(rawPerPaycheck) && rawPerPaycheck > 0
                    ? rawPerPaycheck
                    : monthlyIncome / (stepDays === 7 ? 4.333 : 2.166))
                : monthlyIncome;
        const currencySymbol = profile.currency_symbol || '$';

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
        const missed = computedCycles.missed;
        const finalNextPayday = computedCycles.finalNextPayday;

        // Guard: should be unreachable since `today >= paydayDate` was already
        // checked above, but keep the function total in case of a race.
        if (missed.length === 0) {
            return { status: 'not_payday' };
        }

        const totalAmount = amount * missed.length;
        const newNextPayday = finalNextPayday;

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
        const claimPayload: Record<string, unknown> = {
            last_income_processed_at: now.toISOString(),
            next_payday: toDateString(newNextPayday),
        };
        if (isHourly) {
            claimPayload.pending_payday_hours = null;
            claimPayload.pending_payday_date = null;
        }

        let claimQuery = supabase
            .from('profiles')
            .update(claimPayload)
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

        const { data: claimedRows, error: claimError } = await claimQuery.select('id');

        if (claimError) {
            if (__DEV__) console.error('[PaydayTrigger] Claim update failed:', claimError);
            return { status: 'error', message: claimError.message };
        }

        if (!claimedRows || claimedRows.length === 0) {
            // Another run advanced next_payday between our read and this write —
            // it already claimed (or is claiming) this payday. Abort cleanly.
            return { status: 'already_processed' };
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
                .update({
                    last_income_processed_at: profile.last_income_processed_at,
                    next_payday: profile.next_payday,
                    ...(isHourly ? {
                        pending_payday_hours: (profile as any).pending_payday_hours,
                        pending_payday_date: (profile as any).pending_payday_date,
                    } : {}),
                })
                .eq('id', user.id);
            return { status: 'error', message: creditError.message };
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
                .update({
                    last_income_processed_at: profile.last_income_processed_at,
                    next_payday: profile.next_payday,
                    ...(isHourly ? {
                        pending_payday_hours: (profile as any).pending_payday_hours,
                        pending_payday_date: (profile as any).pending_payday_date,
                    } : {}),
                })
                .eq('id', user.id);
            return { status: 'error', message: 'Failed to record income transaction' };
        }

        if (__DEV__) console.log(`[PaydayTrigger] ✅ Payday processed: ${currencySymbol}${totalAmount} (${missed.length} cycle${missed.length > 1 ? 's' : ''})`);

        // The home ring and balance move from this; realtime alone is not guaranteed.
        emitDashboardInvalidate('payday');

        // 5a. Fire an immediate confirmation toast so the user who just opened
        //     the app sees "your money has landed" even though the OS-level
        //     midnight notification already did its job at 00:00. Shows the
        //     total credited across all caught-up cycles.
        schedulePaydayNotification(totalAmount, currencySymbol).catch(() => {});

        // 5b. Schedule the NEXT month's payday notification at OS level so it
        //     fires at midnight automatically, even if the app isn't opened.
        if (isHourly && (profile as any).hours_prompt_enabled !== false) {
            scheduleHourlyHoursNotification(
                newNextPayday,
                Number((profile as any).hours_prompt_lead_days ?? 1),
            ).catch(() => {});
        } else {
            schedulePaydayMidnightNotification(newNextPayday, amount, currencySymbol).catch(() => {});
        }

        return { status: 'success', amount: totalAmount, currencySymbol };
    } catch (err: any) {
        if (__DEV__) console.error('[PaydayTrigger] Unexpected error:', err);
        return { status: 'error', message: err?.message || 'Unknown error' };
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

        const { data: profile, error } = await supabase
            .from('profiles')
            .select('next_payday, income_pay_type, hourly_rate, currency_symbol')
            .eq('id', user.id)
            .single();

        if (error || !profile) return { status: 'error', message: error?.message || 'Profile not found' };
        if (!isHourlyPayType((profile as any).income_pay_type) || !profile.next_payday) {
            return { status: 'error', message: 'Hourly pay is not configured' };
        }

        const hourlyRate = Number((profile as any).hourly_rate);
        if (!Number.isFinite(hourlyRate) || hourlyRate <= 0) {
            return { status: 'error', message: 'Enter a valid hourly rate in your income settings' };
        }

        const payday = parseLocalDate(String(profile.next_payday));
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
