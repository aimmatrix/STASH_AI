// lib/balanceCheckInEvents.ts
//
// Opens the root-mounted BalanceCheckInModal from anywhere (the plan card, a
// reminder tap, /log-today). Same shape as lib/quickExpenseEvents.ts: a request
// made before the root layout subscribes (a cold-start notification tap) is
// kept and delivered on subscribe.

import type { CheckInSource } from './balanceCheckIn';

type Listener = (source: CheckInSource) => void;

const listeners = new Set<Listener>();
let pending: CheckInSource | null = null;

export function requestBalanceCheckInOpen(source: CheckInSource) {
    pending = source;
    for (const listener of Array.from(listeners)) {
        listener(source);
    }
}

export function clearBalanceCheckInOpenRequest() {
    pending = null;
}

export function subscribeToBalanceCheckInRequests(listener: Listener) {
    listeners.add(listener);

    if (pending) {
        const source = pending;
        setTimeout(() => listener(source), 0);
    }

    return () => {
        listeners.delete(listener);
    };
}
