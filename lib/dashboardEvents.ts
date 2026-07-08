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

export function subscribeBudgetModalOpen(listener: Listener) {
    budgetModalListeners.add(listener);
    if (budgetModalPendingOpen) {
        setTimeout(listener, 0);
    }
    return () => {
        budgetModalListeners.delete(listener);
    };
}
