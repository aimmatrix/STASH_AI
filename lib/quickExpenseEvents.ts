type QuickExpenseListener = () => void;

const listeners = new Set<QuickExpenseListener>();
let pendingOpen = false;

export function requestQuickExpenseOpen() {
    pendingOpen = true;
    for (const listener of Array.from(listeners)) {
        listener();
    }
}

export function clearQuickExpenseOpenRequest() {
    pendingOpen = false;
}

export function subscribeToQuickExpenseRequests(listener: QuickExpenseListener) {
    listeners.add(listener);

    if (pendingOpen) {
        setTimeout(listener, 0);
    }

    return () => {
        listeners.delete(listener);
    };
}
