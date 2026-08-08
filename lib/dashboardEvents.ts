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

/**
 * Atomically read-and-clear the pending flag. The dashboard consumes the
 * request from a focus effect (deferred past the navigation transition, and
 * only while EditBudgetModal is actually mounted) rather than presenting the
 * moment the event fires: EditBudgetModal is a NATIVE pageSheet, and
 * presenting it while the assistant screen is still on top mid-navigation is
 * silently dropped by iOS (the roast "Build me a budget" CTA landed on the
 * dashboard with no modal). Consume ONLY at the point of actually presenting —
 * a consumed-but-not-presented request is lost forever.
 */
export function consumeBudgetModalOpenRequest(): boolean {
    const pending = budgetModalPendingOpen;
    budgetModalPendingOpen = false;
    return pending;
}

export function subscribeBudgetModalOpen(listener: Listener) {
    budgetModalListeners.add(listener);
    return () => {
        budgetModalListeners.delete(listener);
    };
}
