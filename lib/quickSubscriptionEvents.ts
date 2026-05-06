type QuickSubscriptionListener = () => void;

const listeners = new Set<QuickSubscriptionListener>();
let pendingOpen = false;

export function requestQuickSubscriptionOpen() {
    pendingOpen = true;
    for (const listener of Array.from(listeners)) {
        listener();
    }
}

export function clearQuickSubscriptionOpenRequest() {
    pendingOpen = false;
}

export function subscribeToQuickSubscriptionRequests(listener: QuickSubscriptionListener) {
    listeners.add(listener);

    if (pendingOpen) {
        setTimeout(listener, 0);
    }

    return () => {
        listeners.delete(listener);
    };
}
