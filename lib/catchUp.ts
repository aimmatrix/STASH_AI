/**
 * Catch-up helpers (logging habit plan, docs/strategy/logging-habit-plan-2026-11-03.md).
 *
 * Everything here sits behind `isLoggingCatchUpEnabled()`: with the flag off no
 * function reads or writes a check-in, so the app behaves exactly as before.
 * Nothing here throws into a caller; a failed check-in write or read must never
 * affect a saved expense or a money figure (it just leaves the old assumption).
 *
 * - Pure: which facts qualify as "today's catch-up", counts, the Home status.
 * - Data: the declared no-spend days handed to the calculations, the expense
 *   credit (`expense_saved`, keyed by the transaction id so a retry reconciles
 *   instead of double counting) and its undo.
 */
import { calendarDaysBetween, dayNumberFromKey } from '../utils/calendarDays';
import type { CheckInFact, CheckInKind, RecordCheckInInput } from './checkIns';
import { localDayKey } from './firstDaysGate';
import { emitDashboardInvalidate } from './offlineEvents';
import { AUTO_BILLED_MARKER } from './unloggedDays';

// This module is imported by shared code (the safe-to-spend loader, the runway store, the dashboard
// hook, afterExpenseLogged, the toast, auth). It must stay light: nothing native, no Supabase client and
// no expo-constants at import. The flag and the check-in store load on first use, and only when needed,
// so with the flag off none of them is ever touched. A module that cannot load reads as flag OFF.
/* eslint-disable @typescript-eslint/no-require-imports */
const checkInsModule = () => require('./checkIns') as typeof import('./checkIns');
const reminderModule = () => require('./loggingReminder') as typeof import('./loggingReminder');
/* eslint-enable @typescript-eslint/no-require-imports */

/** The logging habit pilot flag (isLoggingCatchUpEnabled). False when it, or its config, cannot be read. */
export function catchUpEnabled(): boolean {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return (require('./featureFlags') as typeof import('./featureFlags')).isLoggingCatchUpEnabled();
    } catch {
        return false;
    }
}

/** lib/balanceCheckIn.ts CHECK_IN_MERCHANT, copied so this module stays light (a test keeps them equal). */
export const BALANCE_CHECK_IN_MERCHANT = 'Balance check-in';

/** Kinds that count as a day's catch-up. A balance observation is a separate thing (plan section 2). */
export function isCatchUpKind(kind: CheckInKind): boolean {
    return kind !== 'balance_checked';
}

/** The newest non-undone catch-up fact performed on local `day`, or null. */
export function latestCatchUpOn(facts: readonly CheckInFact[], day: string): CheckInFact | null {
    let best: CheckInFact | null = null;
    for (const f of facts) {
        if (f.undoneAt || f.creditDay !== day || !isCatchUpKind(f.kind)) continue;
        if (!best || f.capturedAt >= best.capturedAt) best = f;
    }
    return best;
}

/** True when a qualifying (non-undone, non-balance) check-in was performed on `day`. */
export function hasCatchUpOn(facts: readonly CheckInFact[], day: string): boolean {
    return latestCatchUpOn(facts, day) !== null;
}

/** How many separate expenses were saved on `day` (each expense is its own fact). */
export function expensesSavedOn(facts: readonly CheckInFact[], day: string): number {
    return facts.filter((f) => !f.undoneAt && f.creditDay === day && f.kind === 'expense_saved').length;
}

/** 'YYYY-MM-DD' keys to day numbers, dropping anything that does not parse. */
export function dayNumbersFromKeys(keys: Iterable<string>): Set<number> {
    const out = new Set<number>();
    for (const key of keys) {
        const n = dayNumberFromKey(key);
        if (n !== null) out.add(n);
    }
    return out;
}

/** The declared no-spend days in `facts` as day numbers (what the calculations take). */
export function declaredDayNumbersFromFacts(facts: readonly CheckInFact[]): Set<number> {
    const keys: string[] = [];
    for (const f of facts) {
        // Same rule as lib/checkIns declaredNoSpendDays: a non-undone no_spend, by its exact declared date.
        if (f.kind === 'no_spend' && !f.undoneAt && f.targetDay) keys.push(f.targetDay);
    }
    return dayNumbersFromKeys(keys);
}

interface SpendRow {
    amount?: number | string | null;
    created_at?: string | null;
    merchant?: string | null;
    description?: string | null;
}

/**
 * True when a real spend (an outflow the person or their bank logged, not a
 * balance check-in or an auto-billed subscription of ours) falls on local `day`.
 * Conservative on purpose: if in doubt the sheet offers "All spending added"
 * rather than a zero-spend claim.
 */
export function hasRealSpendOnDay(rows: readonly SpendRow[] | null | undefined, day: string): boolean {
    for (const row of rows ?? []) {
        if (Number(row.amount) >= 0 || !Number.isFinite(Number(row.amount))) continue;
        if (row.merchant === BALANCE_CHECK_IN_MERCHANT) continue;
        if (AUTO_BILLED_MARKER.test(row.description ?? '')) continue;
        if (!row.created_at) continue;
        const at = new Date(row.created_at);
        if (Number.isNaN(at.getTime())) continue;
        if (localDayKey(at) === day) return true;
    }
    return false;
}

/**
 * The declared no-spend days from `fromDay` to today, as day numbers for
 * `declaredNoSpendDays` on the calculation inputs. Undefined (no effect, no
 * read) when the flag is off, and undefined when the read throws, which keeps
 * the existing assumption. Never throws.
 */
export async function loadDeclaredNoSpendDayNumbers(
    userId: string | null | undefined,
    fromDay: string,
    now: Date = new Date(),
): Promise<ReadonlySet<number> | undefined> {
    if (!catchUpEnabled() || !userId || !fromDay) return undefined;
    try {
        const facts = await checkInsModule().loadCheckInFacts(userId, { fromDay, toDay: localDayKey(now) });
        const days = declaredDayNumbersFromFacts(facts);
        return days.size > 0 ? days : undefined;
    } catch {
        return undefined;
    }
}

/** Local 'YYYY-MM-DD' key of a Date (the calculations' window starts are Dates). */
export function dayKeyOf(d: Date): string {
    return localDayKey(d);
}

/** Today's reminder has nothing left to ask once a catch-up is recorded. Never throws. */
async function standDownTodaysReminder(userId: string): Promise<void> {
    try {
        await reminderModule().cancelTodaysLoggingReminder(userId);
    } catch {
        // best effort
    }
}

/**
 * Record a catch-up check-in, then stand down today's reminder. Flag off or any
 * failure resolves null: a check-in problem must never reach the caller's save.
 */
export async function recordCatchUp(input: RecordCheckInInput): Promise<CheckInFact | null> {
    if (!catchUpEnabled()) return null;
    try {
        const fact = await checkInsModule().recordCheckIn(input);
        if (isCatchUpKind(fact.kind)) void standDownTodaysReminder(input.userId);
        // A declared no-spend day changes the figures, so Home refreshes them. Other kinds change no calculation.
        if (fact.kind === 'no_spend') emitDashboardInvalidate('catch-up');
        return fact;
    } catch {
        return null;
    }
}

/**
 * Undo a catch-up check-in the sheet recorded. Resolves true when the local undo landed; the
 * server undo is queued by undoCheckIn when offline. Takes the declared day back out of the
 * figures. Never throws.
 */
export async function undoCatchUp(userId: string, opId: string, kind: CheckInKind): Promise<boolean> {
    try {
        const fact = await checkInsModule().undoCheckIn(userId, opId);
        if (kind === 'no_spend') emitDashboardInvalidate('catch-up');
        return fact !== null;
    } catch {
        return false;
    }
}

/** Credit a durable expense save. The transaction id is the op id, so a retry reconciles. Never throws. */
export async function recordExpenseSavedCheckIn(userId: string | null | undefined, transactionId: string): Promise<void> {
    if (!catchUpEnabled() || !userId || !transactionId) return;
    await recordCatchUp({ userId, kind: 'expense_saved', opId: transactionId });
}

/** Take back the credit of an expense that was undone. Never throws. */
export async function undoExpenseSavedCheckIn(userId: string | null | undefined, transactionId: string): Promise<void> {
    if (!catchUpEnabled() || !userId || !transactionId) return;
    try {
        await checkInsModule().undoCheckIn(userId, transactionId);
    } catch {
        // the expense undo already happened; the credit simply stays
    }
}

/** What Home's "Catch up today" row shows. */
export type CatchUpRowState = 'open' | 'done';

export function catchUpRowState(facts: readonly CheckInFact[], today: string): CatchUpRowState {
    return hasCatchUpOn(facts, today) ? 'done' : 'open';
}

/** A balance not looked at for this many calendar days earns the quiet freshness line (plan 12D). */
export const BALANCE_STALE_DAYS = 7;

/**
 * The local day the balance was last checked, when that is long enough ago to say so; null
 * otherwise (never checked, unparseable, a future stamp, or recent). Calendar days, so the clock
 * change cannot move it. Never "everything is up to date": this only ever names the balance.
 */
export function staleBalanceCheckedOn(lastCheckInAt: string | null | undefined, now: Date = new Date()): Date | null {
    if (!lastCheckInAt) return null;
    const at = new Date(lastCheckInAt);
    if (Number.isNaN(at.getTime())) return null;
    return calendarDaysBetween(at, now) >= BALANCE_STALE_DAYS ? at : null;
}

/** Subscribe to check-in changes for one account. A no-op (no store loaded) with the flag off. */
export function subscribeCheckInChanges(userId: string | null | undefined, listener: () => void): () => void {
    if (!catchUpEnabled() || !userId) return () => {};
    try {
        return checkInsModule().onCheckInChanged((event) => {
            if (event.userId === userId) listener();
        });
    } catch {
        return () => {};
    }
}

/** The facts for [fromDay, toDay]. Local view on a failed server read; empty when the flag is off. Never throws. */
export async function loadCatchUpFacts(userId: string | null | undefined, fromDay: string, toDay: string): Promise<CheckInFact[]> {
    if (!catchUpEnabled() || !userId) return [];
    try {
        return await checkInsModule().loadCheckInFacts(userId, { fromDay, toDay });
    } catch {
        return [];
    }
}

/** Replay this account's queued check-ins and undos (sign-in, app foreground). Flag off: no-op. Never throws. */
export async function flushCatchUpCheckIns(userId: string): Promise<void> {
    if (!catchUpEnabled() || !userId) return;
    try {
        await checkInsModule().flushPendingCheckIns(userId);
    } catch {
        // retried at the next foreground
    }
}

/** Forget this account's local check-ins when it signs out. Flag off: no-op. Never throws. */
export async function clearCatchUpCheckIns(userId: string): Promise<void> {
    if (!catchUpEnabled() || !userId) return;
    try {
        await checkInsModule().clearCheckInsForUser(userId);
    } catch {
        // nothing useful to do
    }
}

/** The balance's last check-in timestamp (read-only, lib/balanceCheckIn). Null when the flag is off or unreadable. */
export async function lastBalanceCheckInAt(userId: string | null | undefined): Promise<string | null> {
    if (!catchUpEnabled() || !userId) return null;
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return await (require('./balanceCheckIn') as typeof import('./balanceCheckIn')).fetchLastCheckInAt(userId);
    } catch {
        return null;
    }
}
