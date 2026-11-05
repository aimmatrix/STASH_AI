// hooks/useBalanceFreshness.ts
//
// The one quiet freshness line beside the runway card (logging habit plan, section 12D):
// "Balance checked 28 October", only when the balance was last checked a week or more ago.
// It speaks about the balance alone; it never says everything is up to date, and a catch-up of
// spending does not reset it. Flag off: no read, always null. Read-only (fetchLastCheckInAt).

import { useEffect, useState } from 'react';
import { catchUpEnabled, lastBalanceCheckInAt, staleBalanceCheckedOn, subscribeCheckInChanges } from '../lib/catchUp';

/** The date the balance was last checked when it is stale, else null. `refreshKey` re-reads. */
export function useBalanceFreshness(userId: string | null | undefined, active: boolean, refreshKey?: unknown): Date | null {
    const [checkedOn, setCheckedOn] = useState<Date | null>(null);
    const enabled = catchUpEnabled();

    useEffect(() => {
        if (!enabled || !userId || !active) {
            setCheckedOn(null);
            return;
        }
        let alive = true;
        const read = () => {
            lastBalanceCheckInAt(userId)
                .then((at) => { if (alive) setCheckedOn(staleBalanceCheckedOn(at)); })
                .catch(() => { if (alive) setCheckedOn(null); });
        };
        read();
        // A balance check-in records a `balance_checked` fact, which is what tells this line to look again.
        const off = subscribeCheckInChanges(userId, read);
        return () => { alive = false; off(); };
    }, [enabled, userId, active, refreshKey]);

    return checkedOn;
}
