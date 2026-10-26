// lib/access/allowanceQueueEvents.ts
//
// How the offline queue tells the access provider that expenses saved on the free weekly allowance (DECISIONS D26) have
// left the queue because the server has them. Plain listeners, no React Native: lib/offlineQueue.ts must stay importable
// in its own test suites.
//
// A flush reports once, at its end, with the allowance-tagged rows (OfflineTransaction.allowance_save) it took off the
// queue:
//   inserted      the server took the row now. This is the row's one "allowance used" event (access_allowance_used).
//   alreadyThere  the server already had it (23505): an earlier attempt inserted it and the response was lost. The slot
//                 was taken then, so it only moves the count; no event, so a row is never reported twice.
// Rows the flush parks or leaves queued are not reported: they did not use a slot.

export interface AllowanceFlushReport {
    userId: string;
    inserted: number;
    alreadyThere: number;
}

type Listener = (report: AllowanceFlushReport) => void;

const listeners = new Set<Listener>();

/** Listen for flushes that took allowance saves off the queue. Returns the unsubscribe. */
export function subscribeToAllowanceFlush(listener: Listener): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

/** Called by lib/offlineQueue's flush. Never throws into the sync path. */
export function reportAllowanceFlush(report: AllowanceFlushReport): void {
    if (report.inserted + report.alreadyThere <= 0) return;
    for (const listener of Array.from(listeners)) {
        try {
            listener(report);
        } catch {
            // a listener must never break a flush
        }
    }
}
