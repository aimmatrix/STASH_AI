import { isIrregularFrequency, parseLocalDate, toAppPayFrequency, toDateString } from '../utils/paydayLogic';
import { schedulePaydayMidnightNotification, schedulePaydayNotification } from './notificationService';
import { supabase } from './supabase';

export type PaydayResult =
    | { status: 'success'; amount: number; currencySymbol: string }
    | { status: 'not_payday' }
    | { status: 'already_processed' }
    | { status: 'error'; message: string };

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
            .select('next_payday, monthly_income, income_amount, currency_symbol, last_income_processed_at, pay_day, working_days_only, pay_frequency')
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

        // No payday configured
        if (!profile.next_payday || !profile.monthly_income) {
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
        const amount = stepDays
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
        const { missed, finalNextPayday } = computeMissedPaydays(paydayDate, now, {
            payDay,
            workingDaysOnly: !!profile.working_days_only,
            stepDays,
        });

        // Guard: should be unreachable since `today >= paydayDate` was already
        // checked above, but keep the function total in case of a race.
        if (missed.length === 0) {
            return { status: 'not_payday' };
        }

        const totalAmount = amount * missed.length;
        const newNextPayday = finalNextPayday;

        // 2. Prepare Balance Update
        const { data: currentProfile } = await supabase
            .from('profiles')
            .select('manual_wallet_balance, wallet_balance')
            .eq('id', user.id)
            .single();

        const currentWallet = Number(currentProfile?.manual_wallet_balance) || Number(currentProfile?.wallet_balance) || 0;
        const newBalance = currentWallet + totalAmount;

        // 3. ATOMIC UPDATE first: balance + timestamp + next_payday
        // Must happen BEFORE inserting the transaction so that when the realtime
        // subscription fires fetchData(), the profile already has the new balance.
        const { error: updateError } = await supabase
            .from('profiles')
            .update({
                manual_wallet_balance: newBalance,
                wallet_balance: newBalance, // Sync legacy column
                last_income_processed_at: now.toISOString(),
                // Local calendar date, NOT toISOString(): serializing a local-
                // midnight Date through UTC shifts it to the previous day for
                // every UTC+ timezone (UK BST), silently moving payday
                // (audit F10). Readers take the leading YYYY-MM-DD as a local
                // day (utils/payCycle.ts parseDateOnly), so store exactly that.
                next_payday: toDateString(newNextPayday),
            })
            .eq('id', user.id);

        if (updateError) {
            if (__DEV__) console.error('[PaydayTrigger] Atomic update failed:', updateError);
            return { status: 'error', message: updateError.message };
        }

        // 4. Insert one income transaction PER missed cycle, dated at that
        // cycle's payday, AFTER balance is committed. The realtime subscription
        // in useDashboardData will call fetchData() on INSERT, and by this
        // point the updated profile balance is already persisted.
        const cycleWord = stepDays === 7 ? 'Weekly' : stepDays === 14 ? 'Bi-weekly' : 'Monthly';
        const description = missed.length > 1 ? `${cycleWord} Income - Payday (catch-up ${missed.length}x)` : `${cycleWord} Income - Payday`;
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
                })),
            );

        if (txError) {
            if (__DEV__) console.error('[PaydayTrigger] Transaction insert error:', txError);
            // Rollback: revert balance since the audit record failed to persist
            await supabase
                .from('profiles')
                .update({
                    manual_wallet_balance: currentWallet,
                    wallet_balance: currentWallet,
                    last_income_processed_at: profile.last_income_processed_at,
                    next_payday: profile.next_payday,
                })
                .eq('id', user.id);
            return { status: 'error', message: 'Failed to record income transaction' };
        }

        if (__DEV__) console.log(`[PaydayTrigger] ✅ Payday processed: ${currencySymbol}${totalAmount} (${missed.length} cycle${missed.length > 1 ? 's' : ''})`);

        // 5a. Fire an immediate confirmation toast so the user who just opened
        //     the app sees "your money has landed" even though the OS-level
        //     midnight notification already did its job at 00:00. Shows the
        //     total credited across all caught-up cycles.
        schedulePaydayNotification(totalAmount, currencySymbol).catch(() => {});

        // 5b. Schedule the NEXT month's payday notification at OS level so it
        //     fires at midnight automatically, even if the app isn't opened.
        schedulePaydayMidnightNotification(newNextPayday, amount, currencySymbol).catch(() => {});

        return { status: 'success', amount: totalAmount, currencySymbol };
    } catch (err: any) {
        if (__DEV__) console.error('[PaydayTrigger] Unexpected error:', err);
        return { status: 'error', message: err?.message || 'Unknown error' };
    }
}
