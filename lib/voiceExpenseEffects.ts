import { amountBand, track } from './analytics';
import { afterExpenseLogged, type ExpenseLoggedContext, type LoggedExpense } from './afterExpenseLogged';

export type VoiceExpenseSource = 'siri' | 'dictation';

export type LoggedVoiceExpense = LoggedExpense;

/**
 * Everything a typed Quick Expense save triggers, for a spoken one: the shared
 * afterExpenseLogged side effects (streak, activation, referral reward,
 * round-ups, recents, category learning, today's reminder) under the voice
 * surface name, plus the voice-only event. Every step is best-effort: the
 * expense is already committed. The dashboard refresh is fired by
 * performSiriAction itself, before its final identity check.
 */
export function afterVoiceExpenseLogged(
    userId: string,
    expense: LoggedVoiceExpense,
    source: VoiceExpenseSource,
    ctx?: ExpenseLoggedContext,
): void {
    afterExpenseLogged(userId, expense, source, ctx);
    try {
        track('voice_expense_logged', {
            source,
            category: expense.category,
            amount_band: amountBand(expense.amount),
            // Schema 2 (additive): the journey it belongs to. Never summed with transaction_logged.
            ...(ctx?.journeyId ? { journey_id: ctx.journeyId } : {}),
        });
    } catch { /* best effort */ }
}
