import { amountBand, Analytics, markActivatedOnce, track } from './analytics';
import { bumpLoggingStreak } from './loggingStreak';
import { cancelDailyCheckInReminder } from './notificationService';
import { rememberRecentMerchant } from './recentMerchants';
import { claimReferrerRewardOnce } from './referral';
import { maybeSweepRoundup } from './roundupSweep';
import { evaluateTransactionForSolon } from './solonTrigger';

export type VoiceExpenseSource = 'siri' | 'dictation';

export interface LoggedVoiceExpense {
    id: string;
    amount: number;
    currency: string;
    merchant: string;
    category: string;
}

/**
 * Everything a typed Quick Expense save triggers, for a spoken one. Without
 * this a voice log never counted toward the streak, activation or referral
 * reward, skipped round-ups, and left today's "log your spending" reminder set.
 * Every step is best-effort: the expense is already committed. The dashboard
 * refresh is fired by performSiriAction itself, before its final identity check.
 */
export function afterVoiceExpenseLogged(userId: string, expense: LoggedVoiceExpense, source: VoiceExpenseSource): void {
    const quietly = (work: () => unknown) => {
        try { void Promise.resolve(work()).catch(() => {}); } catch { /* best effort */ }
    };
    quietly(() => rememberRecentMerchant(userId, expense.merchant, expense.category, expense.amount));
    quietly(() => Analytics.transactionLogged({ category: expense.category, amount: expense.amount, currency: expense.currency }));
    quietly(() => track('voice_expense_logged', { source, category: expense.category, amount_band: amountBand(expense.amount) }));
    quietly(() => markActivatedOnce('transaction_logged'));
    quietly(() => bumpLoggingStreak(userId));
    quietly(() => claimReferrerRewardOnce());
    quietly(() => maybeSweepRoundup(userId, expense.amount, expense.category));
    quietly(() => evaluateTransactionForSolon(expense.id));
    quietly(() => cancelDailyCheckInReminder());
}
