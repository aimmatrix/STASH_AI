// lib/catchUpFreshness.ts
//
// The one quiet freshness line under Home's money summary (brief §11 and §12D):
//
//   Balance checked Mon · Spending logged to Sat
//
// Two different facts, shown separately, never merged and never implying the
// records are complete:
//   - when the BALANCE was last observed (a balance check-in, nothing else);
//   - the latest day spending was logged, or explicitly declared "nothing spent".
// A recent upload of last month's statement moves neither: dates are the
// transaction's own day, not when it was added. "Nothing today" updates the
// spending date for that day only, never the balance date.
//
// Pure. The component formats the day keys with the existing day-label helper.

import { AUTO_BILLED_MARKER } from './unloggedDays';
import { localDayKey } from './catchUp/days';

export interface FreshnessRow {
    amount: number;
    type?: string | null;
    description?: string | null;
    created_at: string | null;
}

/** An expense the person logged: a real outgoing row, not our own biller's, not an account's opening line. */
export function isUserLoggedSpend(row: FreshnessRow): boolean {
    if (!(row.amount < 0) || row.type !== 'expense') return false;
    const text = row.description ?? '';
    if (text === 'Starting Balance') return false;
    return !AUTO_BILLED_MARKER.test(text);
}

/** The local day keys of the person's logged spending. */
export function spendDayKeys(rows: readonly FreshnessRow[]): string[] {
    const keys = new Set<string>();
    for (const row of rows) {
        if (!isUserLoggedSpend(row) || !row.created_at) continue;
        const at = new Date(row.created_at);
        if (Number.isNaN(at.getTime())) continue;
        keys.add(localDayKey(at));
    }
    return [...keys].sort();
}

function newest(keys: readonly string[], todayKey: string): string | null {
    let best: string | null = null;
    for (const key of keys) {
        if (key > todayKey) continue; // a future date is not "logged to"
        if (best === null || key > best) best = key;
    }
    return best;
}

export interface FreshnessInput {
    /** ISO time of the latest balance check-in, or null when there is none. */
    balanceAt: string | null;
    /** Day keys of logged spending. */
    spendDays: readonly string[];
    /** Day keys the person declared "nothing spent" (still standing). */
    noSpendDays: readonly string[];
    todayKey: string;
}

export interface FreshnessDays {
    /** Day key of the latest balance check, or null. */
    balanceDay: string | null;
    /** Day key spending is logged to (or declared empty through), or null. */
    spendDay: string | null;
}

/** The two dates, separately. Null for a part nobody has set; both null = no line at all. */
export function freshnessDays(input: FreshnessInput): FreshnessDays {
    let balanceDay: string | null = null;
    if (input.balanceAt) {
        const at = new Date(input.balanceAt);
        if (!Number.isNaN(at.getTime())) balanceDay = localDayKey(at);
    }
    if (balanceDay !== null && balanceDay > input.todayKey) balanceDay = input.todayKey;
    const spendDay = newest([...input.spendDays, ...input.noSpendDays], input.todayKey);
    return { balanceDay, spendDay };
}

/** English sources (filled and translated by the component). */
export const FRESHNESS_COPY = {
    balance: 'Balance checked {day}',
    spend: 'Spending logged to {day}',
    open: 'Add spending',
} as const;
