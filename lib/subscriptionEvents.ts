type SubscriptionChangeListener = () => void;

const listeners = new Set<SubscriptionChangeListener>();

export function subscribeToSubscriptionChanges(listener: SubscriptionChangeListener) {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

export function notifySubscriptionsChanged() {
    for (const listener of Array.from(listeners)) {
        listener();
    }
}
