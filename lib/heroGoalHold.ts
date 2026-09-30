// lib/heroGoalHold.ts
//
// The goal-hold figures the hero quotes, resolved in ONE place so the footnote
// under the ring ("Holding £X for Trip until payday") can never disagree with the
// "why this number" sheet (audit 2026-09-29).
//
// The hold is not one number. In BUDGET mode the pool the ring spreads is
// reduced by `goalReserve.appliedTotal` (the BUDGET-side hold) — unless the CASH
// cap is what binds, in which case the pool is reduced by `cashGoalHold` (the
// unfunded hold, capped against cash). The sheet already reads the right one
// (lib/safeToSpendBreakdown.ts); the footnote used to read appliedTotal always,
// so a cash-limited user saw "Holding £300 for Trip" above a sheet row of −£50.
// The footnote now reads the SAME goals row the sheet renders.

import type { SafeToSpendBreakdown } from './safeToSpendBreakdown';
import type { GoalReserveResult } from './goalReserve';
import type { SafeToSpendResult } from './safeToSpend';

/**
 * The whole-cycle amount held for goals, as the ring's pool actually applies it.
 *
 *  - null = there is no honest cycle total to quote: STRETCH mode (its hold is a
 *    per-day haircut, and there is no payday to hold "until") or an OLD-SHAPE
 *    cached snapshot with neither a breakdown nor `appliedTotal` (all it has is a
 *    per-day figure, which must never be printed as a cycle total).
 *  - 0 = nothing is held (the footnote hides).
 */
export function resolveGoalHoldTotal(opts: {
    /** The breakdown behind the sheet — present on any snapshot after audit B6. */
    breakdown?: Pick<SafeToSpendBreakdown, 'basis' | 'rows'> | null;
    /** Fallback for snapshots with no breakdown. */
    goalReserve?: Pick<GoalReserveResult, 'appliedTotal'> | null;
    isStretchMode?: boolean;
}): number | null {
    const { breakdown } = opts;
    if (breakdown) {
        if (breakdown.basis === 'stretch') return null;
        const row = breakdown.rows.find(r => r.key === 'goals');
        return row ? Math.max(0, -row.amount) : 0;
    }
    if (opts.isStretchMode) return null;
    const applied = opts.goalReserve?.appliedTotal;
    return typeof applied === 'number' && Number.isFinite(applied) ? Math.max(0, applied) : null;
}

/**
 * What goals take off TODAY's figure, per day — the engine's `goalHoldToday`
 * when it provides one, else the gap between the no-hold and the actual
 * allowance (which is exactly that by definition). Distinct from
 * `goalReservePerDay`, the STABLE pace (appliedTotal ÷ cycle days) that does not
 * move as the cycle burns down.
 */
export function goalHoldToday(
    result: Pick<SafeToSpendResult, 'dailyAllowance' | 'allowanceBeforeGoalHold'> & { goalHoldToday?: number | null },
): number {
    const direct = result.goalHoldToday;
    if (typeof direct === 'number' && Number.isFinite(direct)) return Math.max(0, direct);
    const gap = Number(result.allowanceBeforeGoalHold) - Number(result.dailyAllowance);
    return Number.isFinite(gap) ? Math.max(0, gap) : 0;
}
