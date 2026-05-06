import { isIrregularFrequency } from '../utils/paydayLogic';
import { schedulePaydayMidnightNotification, schedulePaydayNotification } from './notificationService';
import { supabase } from './supabase';

export type PaydayResult =
    | { status: 'success'; amount: number; currencySymbol: string }
    | { status: 'not_payday' }
    | { status: 'already_processed' }
    | { status: 'error'; message: string };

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
            .select('next_payday, monthly_income, currency_symbol, last_income_processed_at, pay_day, working_days_only, pay_frequency')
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
        const nextPayday = new Date(profile.next_payday);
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
        const amount = Number(profile.monthly_income);
        const currencySymbol = profile.currency_symbol || '$';

        // 1. Calculate next month's payday
        const nextMonth = paydayDate.getMonth() + 1;
        const nextYear = nextMonth > 11 ? paydayDate.getFullYear() + 1 : paydayDate.getFullYear();
        const payDay = profile.pay_day || paydayDate.getDate();
        const nextMonthLastDay = new Date(nextYear, (nextMonth % 12) + 1, 0).getDate();
        let newNextPayday = new Date(nextYear, nextMonth % 12, Math.min(payDay, nextMonthLastDay));

        // Adjust for working days if configured
        if (profile.working_days_only) {
            while (newNextPayday.getDay() === 0 || newNextPayday.getDay() === 6) {
                newNextPayday.setDate(newNextPayday.getDate() + 1);
            }
        }

        // 2. Prepare Balance Update
        const { data: currentProfile } = await supabase
            .from('profiles')
            .select('manual_wallet_balance, wallet_balance')
            .eq('id', user.id)
            .single();

        const currentWallet = Number(currentProfile?.manual_wallet_balance) || Number(currentProfile?.wallet_balance) || 0;
        const newBalance = currentWallet + amount;

        // 3. ATOMIC UPDATE first: balance + timestamp + next_payday
        // Must happen BEFORE inserting the transaction so that when the realtime
        // subscription fires fetchData(), the profile already has the new balance.
        const { error: updateError } = await supabase
            .from('profiles')
            .update({
                manual_wallet_balance: newBalance,
                wallet_balance: newBalance, // Sync legacy column
                last_income_processed_at: now.toISOString(),
                next_payday: newNextPayday.toISOString(),
            })
            .eq('id', user.id);

        if (updateError) {
            if (__DEV__) console.error('[PaydayTrigger] Atomic update failed:', updateError);
            return { status: 'error', message: updateError.message };
        }

        // 4. Insert income transaction AFTER balance is committed.
        // The realtime subscription in useDashboardData will call fetchData() on INSERT,
        // and by this point the updated profile balance is already persisted.
        const { error: txError } = await supabase
            .from('transactions')
            .insert({
                user_id: user.id,
                amount: amount,
                description: 'Monthly Income - Payday',
                merchant: 'Income',
                category: 'Income',
                source: 'payday',
                is_one_off: false,
            });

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

        if (__DEV__) console.log(`[PaydayTrigger] ✅ Payday processed: ${currencySymbol}${amount}`);

        // 5a. Fire an immediate confirmation toast so the user who just opened
        //     the app sees "your money has landed" even though the OS-level
        //     midnight notification already did its job at 00:00.
        schedulePaydayNotification(amount, currencySymbol).catch(() => {});

        // 5b. Schedule the NEXT month's payday notification at OS level so it
        //     fires at midnight automatically, even if the app isn't opened.
        schedulePaydayMidnightNotification(newNextPayday, amount, currencySymbol).catch(() => {});

        return { status: 'success', amount, currencySymbol };
    } catch (err: any) {
        if (__DEV__) console.error('[PaydayTrigger] Unexpected error:', err);
        return { status: 'error', message: err?.message || 'Unknown error' };
    }
}
