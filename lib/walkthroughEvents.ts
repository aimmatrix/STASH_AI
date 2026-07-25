// lib/walkthroughEvents.ts
//
// Cross-screen request for the guided dashboard walkthrough. The tour lives on
// the dashboard (it spotlights that screen's real elements via live refs), but
// the only way to START it is now a deliberate tap from Profile — so the
// request has to cross tabs. Same shape as lib/quickExpenseEvents.ts.
//
// The `pendingStart` latch matters: Profile fires the request and THEN
// navigates, so the dashboard usually subscribes after the call. Replaying the
// pending flag on subscribe is what makes the tap work on the first try.

type WalkthroughListener = () => void;

const listeners = new Set<WalkthroughListener>();
let pendingStart = false;

export function requestDashboardWalkthrough() {
    pendingStart = true;
    for (const listener of Array.from(listeners)) {
        listener();
    }
}

export function clearDashboardWalkthroughRequest() {
    pendingStart = false;
}

export function subscribeToDashboardWalkthroughRequests(listener: WalkthroughListener) {
    listeners.add(listener);

    if (pendingStart) {
        setTimeout(listener, 0);
    }

    return () => {
        listeners.delete(listener);
    };
}
