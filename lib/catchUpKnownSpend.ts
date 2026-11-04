// lib/catchUpKnownSpend.ts
//
// The local day keys with known spending, as Home already sees them (its expense feed: typed, Siri, another device, the
// bank), handed to the catch-up status so real spending wins over a "Nothing spent today" claim on display and the
// claim is ended (lib/catchUp supersedeNoSpendForDate). Day keys only: never an amount, merchant or description.
// Keyed by account: a different login never sees the previous account's dates. Nothing publishes with the flag off.

import { useSyncExternalStore } from 'react';

let current: { userId: string; dates: ReadonlySet<string> } | null = null;
const listeners = new Set<() => void>();

const same = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((d) => b.has(d));

/** Home publishes the day keys of the spending it has. `null` user (signed out) clears. Returns true when it changed. */
export function setKnownSpendDates(userId: string | null, dates: readonly string[]): boolean {
    const next = userId ? { userId, dates: new Set(dates) as ReadonlySet<string> } : null;
    if (current === null && next === null) return false;
    if (current && next && current.userId === next.userId && same(current.dates, next.dates)) return false;
    current = next;
    for (const listener of Array.from(listeners)) listener();
    return true;
}

/** The known spend dates for this account, or undefined (none published, or another account's). A stable reference between changes. */
export function getKnownSpendDates(userId: string | null | undefined): ReadonlySet<string> | undefined {
    return userId && current && current.userId === userId ? current.dates : undefined;
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function useKnownSpendDates(userId: string | null | undefined): ReadonlySet<string> | undefined {
    return useSyncExternalStore(subscribe, () => getKnownSpendDates(userId), () => getKnownSpendDates(userId));
}
