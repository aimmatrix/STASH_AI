/**
 * A one-shot prefill for the global Quick Expense sheet
 * (components/QuickExpenseModal.tsx, opened via lib/quickExpenseEvents.ts).
 *
 * A caller that knows what the user is about to log (the AI Whisper's
 * "log_expense" button) sets it right before requestQuickExpenseOpen(); the
 * sheet takes it once, as it opens. It expires quickly, so a request the sheet
 * never consumed (it was already open) cannot leak into a later, unrelated
 * open. Values are hints: the sheet still validates the category.
 */

export interface QuickExpensePrefill {
    amount?: number;
    description?: string;
    category?: string;
    /** Open with "Yesterday" already chosen in the When row (the morning-after check-in
     *  for a planned day: "How much did the night out cost?"). */
    yesterday?: boolean;
}

const PREFILL_TTL_MS = 10_000;

let pending: { prefill: QuickExpensePrefill; at: number } | null = null;

/** Set (or clear, with null) the prefill for the next Quick Expense open. */
export function setQuickExpensePrefill(prefill: QuickExpensePrefill | null, now = Date.now()): void {
    pending = prefill && Object.keys(prefill).length > 0 ? { prefill: { ...prefill }, at: now } : null;
}

/** The pending prefill, at most once, and only while it is fresh. */
export function takeQuickExpensePrefill(now = Date.now()): QuickExpensePrefill | null {
    const current = pending;
    pending = null;
    if (!current || now - current.at > PREFILL_TTL_MS) return null;
    return current.prefill;
}
