// lib/catchUp/derive.ts
//
// Everything the app shows about check-ins is DERIVED from facts here. There is
// no incremented streak anywhere. Pure.
//
// Rules (logging-habit plan §2, §4):
//  • A day earns at most ONE credit however many facts share it.
//  • Only deliberate kinds earn credit (the closed CATCHUP_KINDS list). A balance
//    check or an automatic/background import has no kind, so it cannot.
//  • An undone fact earns nothing; a rejected one (server permanently refused it)
//    earns nothing. A superseded no-spend KEEPS its day's credit.
//  • Weekly progress is Monday–Sunday over the captured local days. Reminder day
//    and today's zone never move a stored day.

import { addDaysToKey, isDayKey, weekDayKeys } from './days';
import type {
    CatchUpFact,
    CatchUpKind,
    CatchUpTodayState,
    LocalFact,
    WeekProgress,
} from './types';

type FactLike = Pick<LocalFact, 'kind' | 'local_day' | 'undone_at' | 'superseded_at' | 'sync' | 'no_spend_date' | 'operation_id'>;

/** Counts for credit: not undone, not refused by the server. */
export function isCreditingFact(f: Pick<LocalFact, 'undone_at' | 'sync'>): boolean {
    return f.undone_at == null && f.sync !== 'rejected';
}

/** A still-valid zero-spend claim: credited, and not ended by later spending. */
export function isActiveNoSpendClaim(f: FactLike): boolean {
    return f.kind === 'no_spend' && isCreditingFact(f) && f.superseded_at == null;
}

/** Every local day with at least one credited fact, ascending, one entry per day. */
export function creditedDays(facts: readonly LocalFact[]): string[] {
    const days = new Set<string>();
    for (const f of facts) {
        if (isCreditingFact(f) && isDayKey(f.local_day)) days.add(f.local_day);
    }
    return [...days].sort();
}

/** The number of days credited. One per local day, whatever the row count. */
export function creditedDayCount(facts: readonly LocalFact[]): number {
    return creditedDays(facts).length;
}

/**
 * Monday–Sunday progress for the week containing `todayKey`. `habitMet` is the
 * weekly habit (any one completed catch-up in the week) and is independent of
 * how many days were completed. Future days are never completed.
 */
export function weekProgress(facts: readonly LocalFact[], todayKey: string): WeekProgress {
    const keys = weekDayKeys(todayKey);
    if (keys.length !== 7) {
        return { weekStart: todayKey, weekEnd: todayKey, days: [], completedDays: [], completedCount: 0, habitMet: false };
    }
    const credited = new Set(creditedDays(facts));
    const days = keys.map(day => ({
        day,
        completed: credited.has(day),
        isToday: day === todayKey,
        isFuture: day > todayKey,
    }));
    const completedDays = days.filter(d => d.completed).map(d => d.day);
    return {
        weekStart: keys[0],
        weekEnd: keys[6],
        days,
        completedDays,
        completedCount: completedDays.length,
        habitMet: completedDays.length > 0,
    };
}

/**
 * Today's state. Precedence among today's credited facts: a synced real record
 * of spending, then a synced valid no-spend claim, then a synced superseded
 * no-spend (credit kept, claim gone), then facts that exist only on this phone
 * ("queued"). Actual spending beats a zero-spend claim.
 */
export function todayState(
    facts: readonly LocalFact[],
    todayKey: string,
    knownSpendDates?: ReadonlySet<string>,
): CatchUpTodayState {
    const today = facts.filter(f => f.local_day === todayKey && isCreditingFact(f));
    const synced = today.filter(f => f.sync === 'synced');
    const none: CatchUpTodayState = { status: 'none', kind: null, operationId: null, noSpendSuperseded: false };

    const real = synced.find(f => f.kind !== 'no_spend');
    if (real) return { status: 'checked_in', kind: real.kind, operationId: real.operation_id, noSpendSuperseded: false };

    const claim = synced.find(f => isActiveNoSpendClaim(f));
    if (claim) {
        // Spending from another source (Siri, another device, the bank) already landed today: it beats the claim on
        // display even before the supersede write reaches this phone. The day keeps its credit.
        if (knownSpendDates?.has(todayKey)) {
            return { status: 'checked_in', kind: 'no_spend', operationId: claim.operation_id, noSpendSuperseded: true };
        }
        return { status: 'no_spend', kind: 'no_spend', operationId: claim.operation_id, noSpendSuperseded: false };
    }

    const superseded = synced.find(f => f.kind === 'no_spend');
    if (superseded) {
        return { status: 'checked_in', kind: 'no_spend', operationId: superseded.operation_id, noSpendSuperseded: true };
    }

    const queued = today.find(f => f.kind !== 'no_spend') ?? today[0];
    if (queued) {
        return {
            status: 'queued',
            kind: queued.kind,
            operationId: queued.operation_id,
            noSpendSuperseded: queued.kind === 'no_spend' && (queued.superseded_at != null || knownSpendDates?.has(todayKey) === true),
        };
    }
    return none;
}

/**
 * The dates the person has validly declared as no spending: active claims whose
 * date has no known spending. `knownSpendDates` (every date with a recorded
 * transaction, from any device or bank feed) wins over a claim, which is how
 * "incoming spending supersedes no-spend" holds even when no supersede write has
 * reached this phone yet. An offline (queued) claim is included; it is a local
 * estimate until synced.
 */
export function declaredNoSpendDates(
    facts: readonly LocalFact[],
    knownSpendDates?: ReadonlySet<string>,
): string[] {
    const dates = new Set<string>();
    for (const f of facts) {
        if (!isActiveNoSpendClaim(f) || !f.no_spend_date) continue;
        if (knownSpendDates?.has(f.no_spend_date)) continue;
        dates.add(f.no_spend_date);
    }
    return [...dates].sort();
}

/**
 * Whether "Nothing today" may be offered for `dateKey`. With known spending on
 * that date the UI shows "All spending added" instead; offering a zero-spend
 * claim there would contradict the ledger.
 */
export function isNoSpendOfferable(dateKey: string, knownSpendDates: ReadonlySet<string>): boolean {
    return isDayKey(dateKey) && !knownSpendDates.has(dateKey);
}

/**
 * Whether a reviewed import / scan outcome is a completion, and which kind.
 * Opening the sheet, cancelling the picker, a scan with no rows and a failed
 * write are NOT completions. Unresolved rows never get "all caught up".
 *
 *  savedRows       — rows durably saved (live or queued on this phone).
 *  duplicateRows   — rows the person confirmed already exist.
 *  unresolvedRows  — rows still needing an answer (nothing was written for them).
 *  foundRows       — rows the scan/import found at all.
 *
 * One batch = one credit, whatever the counts; counts never multiply anything.
 */
export function classifyReviewOutcome(input: {
    foundRows: number;
    savedRows: number;
    duplicateRows: number;
    unresolvedRows: number;
}): { kind: Exclude<CatchUpKind, 'no_spend'> | null; allCaughtUp: boolean } {
    const { foundRows, savedRows, duplicateRows, unresolvedRows } = input;
    if (!(foundRows > 0)) return { kind: null, allCaughtUp: false };
    const allCaughtUp = !(unresolvedRows > 0);
    if (savedRows > 0) return { kind: 'reviewed_import', allCaughtUp };
    // A duplicate-only review is an explicit "already up to date", never a new expense save.
    if (duplicateRows > 0 && !(unresolvedRows > 0)) return { kind: 'up_to_date', allCaughtUp: true };
    return { kind: null, allCaughtUp: false };
}

/**
 * Active no-spend claims that real spending dated `spendDate` ends. Pure helper
 * for callers deciding whether a supersede write is needed.
 */
export function claimsEndedBySpending(facts: readonly LocalFact[], spendDate: string): CatchUpFact[] {
    return facts.filter(f => isActiveNoSpendClaim(f) && f.no_spend_date === spendDate);
}

/** Days from `todayKey` back `n` days (inclusive of today), newest first. Handy for cut-offs. */
export function recentDayKeys(todayKey: string, n: number): string[] {
    const out: string[] = [];
    for (let i = 0; i < n; i++) {
        const k = addDaysToKey(todayKey, -i);
        if (k) out.push(k);
    }
    return out;
}
