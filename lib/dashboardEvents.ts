type Listener = () => void;

const importHistoryListeners = new Set<Listener>();
let importHistoryPendingOpen = false;

export function requestImportHistoryOpen() {
    importHistoryPendingOpen = true;
    for (const listener of Array.from(importHistoryListeners)) {
        listener();
    }
}

export function clearImportHistoryOpenRequest() {
    importHistoryPendingOpen = false;
}

export function subscribeToImportHistoryRequests(listener: Listener) {
    importHistoryListeners.add(listener);
    if (importHistoryPendingOpen) {
        setTimeout(listener, 0);
    }
    return () => {
        importHistoryListeners.delete(listener);
    };
}

const budgetModalListeners = new Set<Listener>();
let budgetModalPendingOpen = false;

export function requestBudgetModalOpen() {
    budgetModalPendingOpen = true;
    for (const listener of Array.from(budgetModalListeners)) {
        listener();
    }
}

export function clearBudgetModalOpenRequest() {
    budgetModalPendingOpen = false;
}

/**
 * Atomically read-and-clear the pending flag. The dashboard consumes the
 * request from a focus effect rather than presenting the moment the event
 * fires: EditBudgetModal is a NATIVE pageSheet, and presenting it while the
 * assistant screen is still on top mid-navigation is silently dropped by iOS
 * (the roast "Build me a budget" CTA landed on the dashboard with no modal).
 */
export function consumeBudgetModalOpenRequest(): boolean {
    const pending = budgetModalPendingOpen;
    budgetModalPendingOpen = false;
    return pending;
}

export function subscribeBudgetModalOpen(listener: Listener) {
    budgetModalListeners.add(listener);
    if (budgetModalPendingOpen) {
        setTimeout(listener, 0);
    }
    return () => {
        budgetModalListeners.delete(listener);
    };
}
