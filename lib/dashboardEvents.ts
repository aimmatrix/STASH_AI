type Listener = () => void;

const listeners = new Set<Listener>();
let pendingOpen = false;

export function requestImportHistoryOpen() {
    pendingOpen = true;
    for (const listener of Array.from(listeners)) {
        listener();
    }
}

export function clearImportHistoryOpenRequest() {
    pendingOpen = false;
}

export function subscribeToImportHistoryRequests(listener: Listener) {
    listeners.add(listener);
    if (pendingOpen) {
        setTimeout(listener, 0);
    }
    return () => {
        listeners.delete(listener);
    };
}
