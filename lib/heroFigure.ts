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
import { accountPagerPages } from './accountPagerPages';

export interface HeroFigure {
    safeToSpend: number;
    dailyAllowance: number;
    /** Tomorrow's allowance, or null when tomorrow starts a new pay cycle. */
    projectedTomorrowAllowance: number | null;
    /** Where the figure came from. */
    source: 'runway' | 'unavailable' | 'budget' | 'plan';
    /** Only a weekly-plan figure supplies its own zero reason. */
    zeroState?: HeroZeroState | null;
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

/** The server-derived weekly plan; no component recomputes its daily number. */
export interface HeroFigurePlan {
    status: 'loading' | 'none' | 'ready' | 'expired' | 'error';
    isPlanAccount?: boolean;
    daily: number | null;
    kind: 'estimate' | 'shortfall' | 'missing';
    shortBy: number;
    /** ISO YYYY-MM-DD the money has to reach. Used to word a plan shortfall. */
    endDate?: string;
    /** Counted bills contribute to the gap, or only protected money does. */
    shortfallCause?: 'bills' | 'protected_money' | null;
    /** 'vnext': the plan's own figure stays the hero even once a budget is set (its budget step). */
    flow?: 'vnext' | null;
    /** The plan's kept-aside money and the part of it covered (usePlanWeek). */
    keptAside?: number;
    keptAsideCovered?: number;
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
    /** Fallback only: an active runway or a positive monthly budget wins. */
    plan?: HeroFigurePlan | null;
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
    // A cash/stretch figure with no monthly budget is not a budget envelope.
    // Keep runway > real budget > weekly plan, including a budget spent to zero.
    // A vNext plan is the exception: its budget is a split OF the plan (the budget
    // step at sign-up), so Home keeps the number the reveal promised.
    if (opts.plan && opts.plan.isPlanAccount !== false && (opts.plan.flow === 'vnext' || !(Number(data?.monthlyBudget) > 0))) {
        const plan = opts.plan;
        if (plan.status === 'error' || plan.status === 'loading') {
            return { safeToSpend: 0, dailyAllowance: 0, projectedTomorrowAllowance: null, source: 'unavailable' };
        }
        if (plan.status === 'expired') {
            // No allowance beyond the chosen end date. The quiet date row explains it.
            return { safeToSpend: 0, dailyAllowance: 0, projectedTomorrowAllowance: null, source: 'plan', zeroState: null };
        }
        if (plan.status === 'ready') {
            if (plan.kind === 'shortfall') {
                // shortBy is (protected + counted bills) − balance, not "bills − cash".
                // Reusing covering_bills would claim the wallet is short of upcoming
                // bills even when it covers them and reserved money is the rest of the gap.
                return { safeToSpend: 0, dailyAllowance: 0, projectedTomorrowAllowance: null,
                    source: 'plan', zeroState: plan.shortfallCause === 'protected_money'
                        ? { kind: 'no_cash' }
                        : { kind: 'plan_shortfall', shortBy: plan.shortBy, until: plan.endDate ?? '' } };
            }
            if (plan.kind !== 'estimate' || plan.daily === null || !Number.isFinite(plan.daily) || plan.daily < 0) {
                return { safeToSpend: 0, dailyAllowance: 0, projectedTomorrowAllowance: null, source: 'unavailable' };
            }
            // £0 because the kept-aside money holds what the bills leave (it shrinks
            // to fit on Home): say so, as the regular figure does.
            const keptAside = Math.max(0, plan.keptAside ?? 0);
            const covered = Math.max(0, plan.keptAsideCovered ?? 0);
            const zeroState = plan.daily === 0 && keptAside > 0 && covered > 0
                ? { kind: 'kept_aside' as const, covered, amount: keptAside }
                : null;
            return { safeToSpend: plan.daily, dailyAllowance: plan.daily,
                projectedTomorrowAllowance: null, source: 'plan', zeroState };
        }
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
 * The pager pages the hero may show under a resolved figure. Only a weekly-plan
 * figure changes them: the pager's TOTAL page then carries the plan's amount and
 * every account page is left alone.
 *
 * A pager with no total page (one linked current account and a zero manual
 * wallet, so the dashboard builds just that account's page) would show the
 * account's own balance and days instead of the plan's figure, while the widget
 * shows the plan's. There the pager is dropped (undefined), and the header shows
 * the plain hero from the resolved figure, the same as a main account alone.
 *
 * The check runs on the pages BalanceHeader actually renders: it drops the
 * total page next to a lone current account (cached data from before that rule),
 * so a stale [total, account] payload must not slip through either.
 *
 * The total page also loses its cash-engine explanation (basis / spreadDays):
 * the plan's daily figure is not "cash after bills ÷ N days", so the pager
 * footnote shows nothing under a plan figure rather than a false divisor.
 *
 * Non-plan figures get the pages back untouched (same reference).
 */
export function planPagerPages<T extends { kind?: string; accountType?: string; amount: number; basis?: string; spreadDays?: number }>(
    pages: T[] | undefined,
    figure: Pick<HeroFigure, 'source' | 'safeToSpend'>,
): T[] | undefined {
    if (figure.source !== 'plan') return pages;
    if (!accountPagerPages(pages)?.some(page => page.kind === 'total')) return undefined;
    return pages?.map(page => {
        if (page.kind !== 'total') return page;
        // basis / spreadDays describe how the CASH ENGINE made the old amount
        // ("Cash after bills ÷ N days" under the pager dots). The plan's figure is
        // made differently, so the keys go with the amount they explained and the
        // footnote has nothing false to say.
        const next = { ...page, amount: figure.safeToSpend };
        delete next.basis;
        delete next.spreadDays;
        return next;
    });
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
