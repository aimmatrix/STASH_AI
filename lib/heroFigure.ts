// lib/heroFigure.ts
//
// THE one place that decides which safe-to-spend figure the hero shows, so the
// hero and the home-screen widget can never disagree (audit B5, 2026-09-29).
//
// An active Runway ("make your money last") overrides the budget-derived
// figure: the hero then shows the runway's own today figure / allowance /
// tomorrow. The widget used to be written from useDashboardData (which knows
// nothing about the runway) and so mirrored the budget figure while the hero
// showed the runway's. app/(tabs)/index.tsx resolves the figure here for the
// hero and hands the same object to the widget.

import type { HeroZeroState } from './safeToSpendBreakdown';
import type { RunwayState } from './runway';

export interface HeroFigure {
    safeToSpend: number;
    dailyAllowance: number;
    /** Tomorrow's allowance, or null when tomorrow starts a new pay cycle. */
    projectedTomorrowAllowance: number | null;
    /** Where the figure came from. */
    source: 'runway' | 'unavailable' | 'budget';
}

export interface HeroFigureData {
    safeToSpend: number;
    /** The budget-derived total when a pager is shown (equals safeToSpend). */
    safeToSpendDisplayTotal?: number;
    dailyAllowance?: number;
    monthlyBudget: number;
    payCycleDaysRemaining?: number;
    projectedTomorrowAllowance?: number | null;
}

export function resolveHeroFigure(opts: {
    runway: Pick<RunwayState, 'todaySafeToSpend' | 'dailyAllowance' | 'tomorrowAllowance'> | null | undefined;
    /** The runway read failed: the hero says "Allowance unavailable". */
    runwayUnavailable?: boolean;
    /** The offline cache handed back yesterday's snapshot (audit B8c). */
    stale?: boolean;
    /** The dashboard data, or null before the first load. */
    data: HeroFigureData | null | undefined;
    /** True when the hero renders the pager's TOTAL page. */
    pagerShowsTotal?: boolean;
    now?: Date;
}): HeroFigure {
    const { runway, data } = opts;
    if (runway) {
        return {
            safeToSpend: runway.todaySafeToSpend,
            dailyAllowance: runway.dailyAllowance,
            projectedTomorrowAllowance: runway.tomorrowAllowance,
            source: 'runway',
        };
    }
    if (opts.runwayUnavailable || opts.stale) {
        return { safeToSpend: 0, dailyAllowance: 0, projectedTomorrowAllowance: null, source: 'unavailable' };
    }
    if (!data) {
        return { safeToSpend: 0, dailyAllowance: 0, projectedTomorrowAllowance: null, source: 'budget' };
    }
    const now = opts.now ?? new Date();
    const fallbackMonthDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return {
        safeToSpend: opts.pagerShowsTotal ? data.safeToSpendDisplayTotal ?? 0 : data.safeToSpend ?? 0,
        dailyAllowance: data.dailyAllowance
            ?? data.monthlyBudget / Math.max(1, data.payCycleDaysRemaining ?? fallbackMonthDays),
        projectedTomorrowAllowance: data.projectedTomorrowAllowance ?? null,
        source: 'budget',
    };
}

/**
 * Why an active runway's hero reads 0: the pool left to spread is spent (or
 * held by bills) and no allowance remains for the rest of the stretch. Without
 * this a runway hero showed a bare 0 with no reason (the budget hero has had a
 * reason line since audit B6). null = a positive figure, or a day that is only
 * spent out (the "From tomorrow" note already says that).
 */
export function runwayZeroState(
    runway: Pick<RunwayState, 'todaySafeToSpend' | 'dailyAllowance' | 'daysLeft' | 'currency'> | null | undefined,
): HeroZeroState | null {
    if (!runway || runway.daysLeft <= 0) return null;
    if (runway.todaySafeToSpend > 0 || runway.dailyAllowance > 0) return null;
    return { kind: 'runway_spent', daysLeft: runway.daysLeft };
}
