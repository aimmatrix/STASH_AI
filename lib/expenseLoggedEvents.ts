// lib/expenseLoggedEvents.ts
//
// "An expense just landed": the Quick Expense sheet closes the moment Save is
// tapped and commits in the background, so the confirmation (and its Undo)
// lives at the root, in components/ExpenseLoggedToast.tsx. Emitted only after
// the row AND its balance change are both committed, so Undo always has a real
// row to remove and a real balance change to reverse.

import { DeviceEventEmitter } from 'react-native';
import type { LogSheetEntry } from './analytics';

export const EXPENSE_LOGGED_EVENT = 'expense:logged';

export interface ExpenseLoggedEvent {
    /** The committed transactions row. */
    id: string;
    userId: string;
    /** Positive magnitude, in the wallet currency. */
    amount: number;
    currencySymbol: string;
    entry: LogSheetEntry;
    /** The expense journey that saved it (analytics: Undo and the feedback prompt carry it). */
    journeyId?: string;
    /**
     * Set only when this expense used one of an expired member's free weekly expenses (DECISIONS D26): how many are left
     * after it (0 = that was the last). The toast says so; absent for every other save.
     */
    allowanceRemaining?: number;
}

export function emitExpenseLogged(event: ExpenseLoggedEvent): void {
    DeviceEventEmitter.emit(EXPENSE_LOGGED_EVENT, event);
}
