import { Analytics, markActivatedOnce, type ExpenseLegacyExtras } from './analytics';
import { recordExpenseSavedCheckIn } from './catchUp';
import { safeEmit } from './analyticsPolicy';
import { bumpLoggingStreak } from './loggingStreak';
import { cacheCategory } from './merchantCategoryCache';
import { cancelDailyCheckInReminder } from './notificationService';
import { rememberRecentMerchant } from './recentMerchants';
import { claimReferrerRewardOnce } from './referral';
import { noteExpenseLoggedForReview } from './reviewMoments';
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

/** The expense journey an Atlas card or the voice screen logged this under (analytics only). */
/** How far performSiriAction got (analytics only; see ExpenseLoggedContext.onStage). */
export type SiriSaveStage = 'parsing' | 'parsed' | 'save_sent';

export interface ExpenseLoggedContext {
    journeyId?: string;
    /**
     * Analytics only: how far a voice / Siri text save got before it settled, so
     * a caller can tell a failed read ('parsing' not reached) from a parser
     * rejection ('parsing' reached, 'parsed' not) and from a refused or
     * unknowable write ('save_sent' reached). performSiriAction calls it, inside
     * its own try/catch, before and after parsing and right before the RPC.
     */
    onStage?: (stage: SiriSaveStage) => void;
}

/**
 * The `transaction_logged` event with the surface stamped on: exactly
 * Analytics.transactionLogged (exact amounts never leave the device, only a
 * band; the category is clamped to the known list there), plus `surface` and
 * the schema-2 extras (journey, direction, currency, persistence).
 */
export function trackTransactionLogged(
    props: { category: string; amount: number; currency?: string | null; surface: ExpenseLogSurface },
    extras?: ExpenseLegacyExtras,
): void {
    safeEmit(() => Analytics.transactionLogged({ category: props.category, amount: props.amount, currency: props.currency ?? null, surface: props.surface }, extras));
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
export function afterExpenseLogged(
    userId: string,
    expense: LoggedExpense,
    surface: ExpenseLogSurface,
    ctx?: ExpenseLoggedContext,
): void {
    const quietly = (work: () => unknown) => {
        try { void Promise.resolve(work()).catch(() => {}); } catch { /* best effort */ }
    };
    quietly(() => rememberRecentMerchant(userId, expense.merchant, expense.category, expense.amount));
    // Category learning: the next time they type this merchant, the Quick
    // Expense sheet (and Siri) suggest the category they just confirmed.
    quietly(() => cacheCategory(expense.merchant, expense.category));
    quietly(() => trackTransactionLogged(
        { category: expense.category, amount: expense.amount, currency: expense.currency, surface },
        { journey_id: ctx?.journeyId, direction: 'expense', currency_iso: expense.currency, persistence: 'server_confirmed' },
    ));
    quietly(() => markActivatedOnce('transaction_logged'));
    quietly(() => bumpLoggingStreak(userId));
    quietly(() => claimReferrerRewardOnce());
    quietly(() => evaluateTransactionForSolon(expense.id));
    quietly(() => cancelDailyCheckInReminder());
    // Logging habit pilot (flag off = no-op): the durable save earns today's check-in credit, keyed by the transaction id.
    quietly(() => recordExpenseSavedCheckIn(userId, expense.id));
    // 10th logged expense = a happy moment worth a review ask (delayed past the Undo toast).
    quietly(() => noteExpenseLoggedForReview(userId));
}
