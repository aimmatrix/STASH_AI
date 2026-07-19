// lib/moneyFormPulse.ts — pure math for the Money Profile screen's live
// signals: the "Today" day score (how the current day is holding up against
// the user's daily allowance) and the goals-momentum summary.
//
// The day score deliberately reuses the dashboard's own reference figures
// (deriveSafeToSpend's todaySpending/dailyAllowance) so the Money Profile
// never disagrees with the safe-to-spend ring. When no allowance exists
// (no budget/income set, or the cycle is already overdrawn) it falls back to
// the personality engine's learned typical daily spend; with neither, the
// score is null and the UI shows spend only.

import type { SpendingBaseline } from './financialPersonality';
import type { Goal } from './goals';

export type DayPulseStatus = 'fresh' | 'onTrack' | 'stretched' | 'over';

export interface DayPulseInput {
    /** Real spend since local midnight (deriveSafeToSpend().todaySpending). */
    todaySpending: number;
    /** Full per-day allowance (deriveSafeToSpend().dailyAllowance). */
    dailyAllowance: number;
    /** Fallback reference when no allowance: learned typical spend per day. */
    typicalDailySpend: number;
}

export interface DayPulse {
    /** 0..100 day score; null when there is no reference to score against. */
    score: number | null;
    status: DayPulseStatus;
    /** Fraction of the reference used (can exceed 1); null without reference. */
    pctUsed: number | null;
    /** Amount left of the reference today (never negative); null without one. */
    remaining: number | null;
    spent: number;
    /** Which reference produced the score. */
    reference: 'allowance' | 'typical' | null;
}

function clamp(n: number, lo: number, hi: number): number {
    return Math.min(hi, Math.max(lo, n));
}

function sanitizeAmount(n: number): number {
    return Number.isFinite(n) ? Math.max(0, n) : 0;
}

/**
 * Piecewise-linear day score: spending nothing is 100, exactly the reference
 * is 70 (using your allowance is fine, not a failure), 1.5x the reference is
 * 40, and 2.5x or worse bottoms out at 0.
 */
function dayScoreFromPct(pctUsed: number): number {
    if (pctUsed <= 1) return Math.round(100 - pctUsed * 30);
    if (pctUsed <= 1.5) return Math.round(70 - (pctUsed - 1) * 60);
    return Math.round(clamp(40 - (pctUsed - 1.5) * 40, 0, 40));
}

export function computeDayPulse(input: DayPulseInput): DayPulse {
    const spent = sanitizeAmount(input.todaySpending);
    const allowance = sanitizeAmount(input.dailyAllowance);
    const typical = sanitizeAmount(input.typicalDailySpend);

    const reference = allowance > 0 ? 'allowance' as const
        : typical > 0 ? 'typical' as const
            : null;
    const ref = reference === 'allowance' ? allowance : reference === 'typical' ? typical : 0;

    if (reference == null) {
        return {
            score: null,
            status: spent <= 0 ? 'fresh' : 'onTrack',
            pctUsed: null,
            remaining: null,
            spent,
            reference: null,
        };
    }

    const pctUsed = spent / ref;
    const status: DayPulseStatus = spent <= 0 ? 'fresh'
        : pctUsed <= 1 ? 'onTrack'
            : pctUsed <= 1.5 ? 'stretched'
                : 'over';

    return {
        score: dayScoreFromPct(pctUsed),
        status,
        pctUsed,
        remaining: Math.max(0, ref - spent),
        spent,
        reference,
    };
}

/** Learned typical spend per day from the engine's monthly baselines. */
export function typicalDailyFromBaselines(
    baselines: Pick<SpendingBaseline, 'mean_monthly'>[],
): number {
    const monthly = baselines.reduce((sum, b) => sum + sanitizeAmount(b.mean_monthly), 0);
    return monthly / 30.44;
}

export interface GoalsMomentum {
    /** Active (not completed) goals counted in the totals. */
    activeCount: number;
    totalSaved: number;
    totalTarget: number;
    /** 0..1 overall progress across counted goals. */
    pct: number;
    topGoal: { name: string; emoji: string; pct: number } | null;
    /** Active goals left out of the sums because they hold another currency. */
    otherCurrencyCount: number;
}

type MomentumGoal = Pick<
    Goal,
    'name' | 'emoji' | 'target_amount' | 'current_amount' | 'is_top_goal' | 'completed_at' | 'currency_code'
>;

/**
 * Progress across active goals. Goals in a different currency than the user's
 * home currency are excluded from the money sums (adding £ to € would be
 * nonsense) but surfaced via otherCurrencyCount so the UI can stay honest.
 */
export function computeGoalsMomentum(
    goals: MomentumGoal[],
    homeCurrency: string | null | undefined,
): GoalsMomentum | null {
    const active = goals.filter((g) => !g.completed_at && sanitizeAmount(g.target_amount) > 0);
    if (active.length === 0) return null;

    const home = (homeCurrency ?? '').toUpperCase();
    const counted = active.filter((g) => {
        const cur = (g.currency_code ?? '').toUpperCase();
        return !cur || !home || cur === home;
    });
    const otherCurrencyCount = active.length - counted.length;
    // Every active goal in another currency → no sums worth showing; a
    // "0 of 0 across 0 goals" card would be worse than no card.
    if (counted.length === 0) return null;

    const totalSaved = counted.reduce((sum, g) => sum + sanitizeAmount(g.current_amount), 0);
    const totalTarget = counted.reduce((sum, g) => sum + sanitizeAmount(g.target_amount), 0);
    const goalPct = (g: MomentumGoal) => clamp(sanitizeAmount(g.current_amount) / sanitizeAmount(g.target_amount), 0, 1);
    const top = counted.find((g) => g.is_top_goal)
        ?? [...counted].sort((a, b) => goalPct(b) - goalPct(a))[0];

    return {
        activeCount: counted.length,
        totalSaved,
        totalTarget,
        pct: totalTarget > 0 ? clamp(totalSaved / totalTarget, 0, 1) : 0,
        topGoal: top ? { name: top.name, emoji: top.emoji, pct: goalPct(top) } : null,
        otherCurrencyCount,
    };
}
