// lib/debtEvents.ts
//
// Debts are now written from two places — the dashboard's own "+ Debt" sheet
// and the pushed /debts screen — but read through two different hooks with
// two different caches (hooks/useDashboardData.ts and hooks/useDebtSummary.ts).
// Without a signal between them, adding or paying a debt on /debts leaves the
// dashboard's debt tile showing the old figure for up to DASHBOARD_FRESHNESS_MS.
//
// Same shape as lib/subscriptionEvents.ts on purpose: one module-level set of
// listeners, fired after any write to a debt pot.

type DebtChangeListener = () => void;

const listeners = new Set<DebtChangeListener>();

export function subscribeToDebtChanges(listener: DebtChangeListener) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/** Call after any insert/update/delete on a `pots` row with goal_type='debt_payoff'. */
export function notifyDebtsChanged() {
    for (const listener of Array.from(listeners)) {
        listener();
    }
}
