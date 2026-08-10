// lib/debtProjection.ts
//
// Client-side "debt-free by <Month Year>" projection for the dashboard tile.
//
// WHY A LOCAL COPY: the authoritative payoff plan lives in the
// `calculate-debt-payoff` edge function, but that endpoint is Pro-gated (402
// for free accounts) and costs a round-trip. The dashboard tile renders for
// EVERY user on EVERY load, so it cannot call it.
//
// The loop below is a deliberate line-for-line port of `runSimulation` in
// supabase/functions/calculate-debt-payoff/index.ts with
// `monthlyExtraPayment = 0`. That is the case the tile shows — minimums only,
// no extra contribution — so the month this returns is the SAME month the
// server's plan reports when the user opens it with no extra payment set.
// Keeping them identical is the whole point: a tile that says "Mar 2027" and a
// plan that says "Apr 2027" is worse than no tile.
//
// If you change the server simulation, change this too (and vice versa).
// __tests__/debtProjection.test.ts asserts the two agree on shared fixtures.

/** Minimal shape needed to simulate — maps from `DebtRow` at the call site. */
export interface ProjectionDebt {
    id: string;
    /** Remaining principal, major units. */
    balance: number;
    /** Annual interest rate as a percentage, e.g. 23.49. */
    interestRate: number;
    /** Lender's monthly minimum, major units. */
    minimumPayment: number;
}

export type ProjectionStrategy = 'avalanche' | 'snowball';

export interface DebtProjection {
    /**
     * Localised "Mar 2027", or null when the debts never amortise under
     * minimums alone (a minimum of 0, or one below the monthly interest).
     * Null means "no honest date to give" — render nothing, never a guess.
     */
    debtFreeLabel: string | null;
    /** Months from now until the last debt clears, or null. See above. */
    monthsToDebtFree: number | null;
}

/** Safety cap, mirrors the server's default: 50 years. */
const MAX_MONTHS = 600;

function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

/**
 * Project the month the user's last debt clears, paying minimums only.
 *
 * @param debts     Remaining debts. Not mutated.
 * @param strategy  Which debt soaks up minimums freed by cleared debts.
 * @param now       Injectable for tests; defaults to the current date.
 */
export function projectDebtFree(
    debts: ProjectionDebt[],
    strategy: ProjectionStrategy,
    now: Date = new Date(),
): DebtProjection {
    if (debts.length === 0) {
        return { debtFreeLabel: null, monthsToDebtFree: null };
    }

    // Clone — callers pass live dashboard state.
    const sim = debts.map(d => ({
        id: d.id,
        balance: Number(d.balance) || 0,
        annualRate: Number(d.interestRate) || 0,
        monthlyRate: (Number(d.interestRate) || 0) / 100 / 12,
        minPayment: Number(d.minimumPayment) || 0,
        isPaidOff: false,
    }));

    let freedMinimums = 0;
    let lastPayoffMonth = -1;
    let month = 0;

    for (; month < MAX_MONTHS; month++) {
        const active = sim.filter(d => !d.isPaidOff);
        if (active.length === 0) break;

        // Re-sort every month, with the server's explicit tie-breaks: equal
        // APRs (very common — every 0% debt ties with every other) must not
        // fall back to array order, or the same inputs produce different dates.
        active.sort((a, b) =>
            strategy === 'snowball'
                ? (a.balance - b.balance) || (b.annualRate - a.annualRate)
                : (b.annualRate - a.annualRate) || (a.balance - b.balance)
        );

        // Minimums released by already-cleared debts. A POOL, not a per-debt
        // allowance — leftovers cascade to the next debt in strategy order.
        let extraPool = freedMinimums;

        for (const debt of active) {
            const interest = round2(debt.balance * debt.monthlyRate);
            debt.balance = round2(debt.balance + interest);

            const actualMin = Math.min(debt.minPayment, debt.balance);
            debt.balance = round2(debt.balance - actualMin);

            if (extraPool > 0 && debt.balance > 0) {
                const applied = Math.min(extraPool, debt.balance);
                debt.balance = round2(debt.balance - applied);
                extraPool = round2(extraPool - applied);
            }

            if (debt.balance <= 0.005) {
                debt.balance = 0;
                debt.isPaidOff = true;
                lastPayoffMonth = month;
                freedMinimums = round2(freedMinimums + debt.minPayment);
            }
        }
    }

    const allCleared = sim.every(d => d.isPaidOff);
    if (!allCleared || lastPayoffMonth < 0) {
        return { debtFreeLabel: null, monthsToDebtFree: null };
    }

    // Date of the month the LAST debt cleared, so the tile agrees with the
    // final row of the server's payoff schedule (the server had a bug here
    // once: it used the loop's exit month, one past the last payoff).
    const absoluteMonth = now.getMonth() + lastPayoffMonth;
    const payoffDate = new Date(
        now.getFullYear() + Math.floor(absoluteMonth / 12),
        absoluteMonth % 12,
        1,
    );

    return {
        debtFreeLabel: payoffDate.toLocaleDateString('en-US', {
            month: 'short',
            year: 'numeric',
        }),
        monthsToDebtFree: lastPayoffMonth + 1,
    };
}
