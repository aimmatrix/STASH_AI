import { amountBand, markActivatedOnce, track } from './analytics';
import { bumpLoggingStreak } from './loggingStreak';
import { cacheCategory } from './merchantCategoryCache';
import { cancelDailyCheckInReminder } from './notificationService';
import { rememberRecentMerchant } from './recentMerchants';
import { claimReferrerRewardOnce } from './referral';
import { noteExpenseLoggedForReview } from './reviewMoments';
import { maybeSweepRoundup } from './roundupSweep';
import { evaluateTransactionForSolon } from './solonTrigger';

/**
 * Where an expense was logged from. Rides on the `transaction_logged` event so
 * logging can be split by surface (voice vs Atlas vs the typed sheets).
 */
export type ExpenseLogSurface = 'siri' | 'dictation' | 'atlas_proposal' | 'atlas_affordability';

export interface LoggedExpense {
    /** The committed transactions row id. */
    id: string;
    /** Positive magnitude, in `currency`. */
    amount: number;
    currency: string;
    merchant: string;
    category: string;
}

/**
 * The `transaction_logged` event with the surface stamped on. Same name and
 * props as Analytics.transactionLogged (exact amounts never leave the device,
 * only a band), plus `surface`.
 */
export function trackTransactionLogged(props: { category: string; amount: number; currency?: string | null; surface: ExpenseLogSurface }): void {
    track('transaction_logged', {
        category: props.category,
        amount_band: amountBand(props.amount),
        currency: props.currency ?? null,
        surface: props.surface,
    });
}

/**
 * Everything a typed Quick Expense save triggers, for an expense logged
 * anywhere else (Siri, dictation, an Atlas card). Without it those logs never
 * counted toward the streak, activation or referral reward, skipped round-ups
 * and category learning, and left today's "log your spending" reminder set.
 *
 * Call it ONLY after the row is committed, and only for expenses (income is
 * not "logging your spending"). Every step is best-effort and fire-and-forget:
 * the expense is already saved, so nothing here may throw or block the caller.
 * Dashboard refreshes stay with the caller, which knows its own timing.
 */
export function afterExpenseLogged(userId: string, expense: LoggedExpense, surface: ExpenseLogSurface): void {
    const quietly = (work: () => unknown) => {
        try { void Promise.resolve(work()).catch(() => {}); } catch { /* best effort */ }
    };
    quietly(() => rememberRecentMerchant(userId, expense.merchant, expense.category, expense.amount));
    // Category learning: the next time they type this merchant, the Quick
    // Expense sheet (and Siri) suggest the category they just confirmed.
    quietly(() => cacheCategory(expense.merchant, expense.category));
    quietly(() => trackTransactionLogged({ category: expense.category, amount: expense.amount, currency: expense.currency, surface }));
    quietly(() => markActivatedOnce('transaction_logged'));
    quietly(() => bumpLoggingStreak(userId));
    quietly(() => claimReferrerRewardOnce());
    quietly(() => maybeSweepRoundup(userId, expense.amount, expense.category));
    quietly(() => evaluateTransactionForSolon(expense.id));
    quietly(() => cancelDailyCheckInReminder());
    // 10th logged expense = a happy moment worth a review ask (delayed past the Undo toast).
    quietly(() => noteExpenseLoggedForReview(userId));
}
