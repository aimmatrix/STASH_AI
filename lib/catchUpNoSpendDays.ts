// lib/catchUpNoSpendDays.ts
//
// The days the person declared "nothing spent" (catch-up check-ins), as LOCAL DAY
// NUMBERS, readable synchronously by the money calculations: the Home figure
// (hooks/useDashboardData.ts), the runway (hooks/useRunway.ts, lib/runwayStore.ts)
// and, through the same inputs, the like-for-like trend. They pass the list to
// lib/unloggedDays.ts `exemptDays`, which removes ONLY those exact days from the
// "assumed spent" set. It adds no amount and moves no balance.
//
// Fed by components/catchUp/CatchUpHomeController.tsx from the foundation's
// `declaredNoSpendDates` (queued declarations included: a local estimate until
// synced). With the flag off nothing ever populates it, so every read is
// `undefined` and the calculations are byte-for-byte what they were.
//
// Per account: a different login reads nothing of the previous account's days.

import { useSyncExternalStore } from 'react';
import { dayNumberFromKey } from '../utils/calendarDays';

let current: { userId: string; days: number[]; key: string } | null = null;
const listeners = new Set<() => void>();

/** Replace the declared days for an account. Returns true when they changed. */
export function setDeclaredNoSpendDays(userId: string | null, dayKeys: readonly string[]): boolean {
    const days = userId
        ? [...new Set(dayKeys.map((key) => dayNumberFromKey(key)).filter((n): n is number => n !== null))].sort((a, b) => a - b)
        : [];
    const key = `${userId ?? ''}|${days.join(',')}`;
    if (!userId || days.length === 0) {
        if (current === null) return false;
        current = null;
    } else {
        if (current && current.key === key) return false;
        current = { userId, days, key };
    }
    for (const listener of Array.from(listeners)) listener();
    return true;
}

/** The account's declared day numbers, or undefined when there are none (and always with the flag off). */
export function getDeclaredNoSpendDays(userId: string | null | undefined): number[] | undefined {
    return userId && current && current.userId === userId ? current.days : undefined;
}

/**
 * The signed-in account's declared day numbers, for the shared figure loaders that have no user id to hand
 * (lib/safeToSpendInputs.ts computeSafeToSpend). The controller clears the set the moment the account changes
 * or its state is not ready, so this is never another login's. undefined with the flag off.
 */
export function getCurrentDeclaredNoSpendDays(): number[] | undefined {
    return current ? current.days : undefined;
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/** Same as getDeclaredNoSpendDays, re-rendering when a declaration is made or undone. */
export function useDeclaredNoSpendDays(userId: string | null | undefined): number[] | undefined {
    return useSyncExternalStore(subscribe, () => getDeclaredNoSpendDays(userId), () => undefined);
}
