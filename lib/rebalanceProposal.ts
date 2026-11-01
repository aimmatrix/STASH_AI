// lib/rebalanceProposal.ts
//
// One Rebalance proposal from fresh data: the dashboard card builds the
// proposal it offers with it, and the budget editor builds the same proposal
// again when the user saves it (a proposal can be days old by then: the card
// refreshes when the dashboard regains focus, not while it stays open).

import { supabase } from './supabase';
import { getExchangeRate } from './exchangeRates';
import { convertMajorDebt } from './splitBillConversion';
import { fetchFinancialPersonality } from './financialPersonality';
import {
    commitmentChargesByCategory,
    forecastHistoryStart,
    loadBudgetBuildInputs,
    personalGoalsMonthlyNeed,
    rebalanceCommitmentsFromInputs,
    residualSpendingForecasts,
    type UnresolvedCommitment,
} from './budgetInputs';
import { buildRestructureProposal, type GoalLite, type RestructureProposal } from './budgetRestructure';
import { currencyMinorUnitFactor } from '../constants/Currencies';

/** The complete months the learned baselines average (personality-engine's
 *  computeBaselines). History from their start is read to match each bill to its
 *  past payments: its category, and what to take back out of the baselines.
 *  With a forecast among the baselines, history from the forecasts' own start
 *  (36 months) is read instead: a yearly bill can be in a seasonal forecast
 *  with no payment in these three months (re-review S2). */
export const BASELINE_MONTHS = 3;

/** What a proposal was built from and what it concluded, besides its limits.
 *  The editor keeps it with a proposal in the form and compares a fresh one. */
export interface RebalanceCheckState {
    /** The budgets it was built against (the dashboard's saved limits). */
    currentBudgets: Record<string, number>;
    income: number;
    goalsNeed: number;
    overIncome: boolean;
    billsCovered: boolean;
    goalsCovered: boolean;
    /** Bills that could not be checked (a proposal is never offered with any). */
    unresolved: { id: string; name: string }[];
}

export type RebalanceBuild =
    /** The server has no learned spending for this user right now (or no entitlement). */
    | { kind: 'unavailable' }
    /** The caller stopped waiting (isCurrent): nothing more was read or built. */
    | { kind: 'stale' }
    /** Nothing learned to propose from. */
    | { kind: 'empty' }
    /** A bill cannot be checked: no proposal advertises bill coverage it cannot check. */
    | { kind: 'unresolved'; unresolved: UnresolvedCommitment[]; check: RebalanceCheckState }
    | { kind: 'proposal'; proposal: RestructureProposal; check: RebalanceCheckState };

/**
 * Build a Rebalance proposal from fresh baselines, bills and history. Throws
 * when a bill table, the history or (with no `monthlyIncome` given) the profile
 * cannot be read: a proposal built without them is not one.
 */
export async function buildRebalanceFromFreshData(opts: {
    userId: string;
    now: Date;
    currencyCode: string;
    currencySymbol: string;
    currentBudgets: Record<string, number>;
    /** The income to plan with. Omitted: the profile's, read with the bills. */
    monthlyIncome?: number;
    goals: () => Promise<GoalLite[]>;
    /** Whether the engine flagged a habit shift (colours the reason only). */
    driftDetected?: () => Promise<boolean>;
    /** False once the caller no longer wants the result: the next read is skipped. */
    isCurrent?: () => boolean;
}): Promise<RebalanceBuild> {
    const { now, currencyCode } = opts;
    const current = opts.isCurrent ?? (() => true);
    const bundle = await fetchFinancialPersonality();
    if (!current()) return { kind: 'stale' };
    // null = error OR not entitled server-side.
    if (!bundle) return { kind: 'unavailable' };
    const baselines = bundle.baselines;
    if (baselines.length === 0) return { kind: 'empty' };

    // Every bill the plan must leave room for, read the way Build from spending
    // reads it (lib/budgetInputs): subscriptions (a foreign one converted), the
    // user's own bills in the home currency, standalone recurring payments and
    // planned expenses, each counted once.
    // A forecast learns from up to 36 months: its bills are matched over the same months.
    const forecastFrom = baselines.some((b) => b.forecast) ? forecastHistoryStart(now) : null;
    const [inputs, goals] = await Promise.all([
        loadBudgetBuildInputs(supabase, opts.userId, {
            now,
            homeCurrency: currencyCode,
            getRate: getExchangeRate,
            historyFrom: forecastFrom ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - BASELINE_MONTHS, 1)),
            // A proposal never checks the money now: skip the balance reads.
            cash: false,
            // The learned baselines count linked rows not reviewed yet, so the
            // bill payments taken back out of them must include those too.
            includeUnreviewed: true,
        }),
        opts.goals(),
    ]);
    if (!current()) return { kind: 'stale' };
    const income = opts.monthlyIncome ?? inputs.monthlyIncome;
    if (income == null) throw new Error('profile read failed: income unknown');
    // Each bill in the category Build gives it; its payments matched over the forecasts' history too.
    const bills = rebalanceCommitmentsFromInputs(inputs);
    const goalsNeedOf = () => personalGoalsMonthlyNeed(goals, currencyCode, now.toISOString(), convertMajorDebt);
    if (bills.unresolved.length > 0) {
        // The bill stops the proposal first; a goal that cannot be converted
        // beside it does not hide that (its need is then not compared).
        const goalsNeed = await goalsNeedOf().catch(() => Number.NaN);
        return {
            kind: 'unresolved',
            unresolved: bills.unresolved,
            check: {
                currentBudgets: opts.currentBudgets, income: Math.max(0, income), goalsNeed,
                overIncome: false, billsCovered: false, goalsCovered: false,
                unresolved: bills.unresolved.map((u) => ({ id: u.id, name: u.name })),
            },
        };
    }
    // Personal dated goals, the same rule as Build (shared goals have no confirmed share).
    const goalsNeed = await goalsNeedOf();
    const state = { currentBudgets: opts.currentBudgets, income: Math.max(0, income), goalsNeed };
    const driftDetected = opts.driftDetected ? await opts.driftDetected() : false;
    if (!current()) return { kind: 'stale' };
    const proposal = buildRestructureProposal({
        baselines,
        currentBudgets: opts.currentBudgets,
        monthlyIncome: state.income,
        monthlyGoalsNeed: goalsNeed,
        committedMonthly: bills.committedMonthly,
        // The bills' own past payments in the baselines: taken out, so each bill
        // is added once, a new one included (as Build plans them).
        commitmentChargesMonthly: commitmentChargesByCategory(inputs.transactions, bills.chargeIds, now.toISOString(), BASELINE_MONTHS),
        // And what each category is forecast to cost besides them, from the
        // months its forecast learned from: its own forecast includes the
        // bills' trend and season, so it cannot lose their average.
        variableForecasts: residualSpendingForecasts(inputs.transactions, bills.chargeIds, now.toISOString()),
        // A history read only in part may hold bill payments in the months it missed.
        variableForecastsComplete: forecastFrom != null && Date.parse(inputs.historyStart) <= forecastFrom.getTime(),
        currencySymbol: opts.currencySymbol,
        currencyCode,
        now: now.toISOString(),
        driftDetected,
    });
    // No learned spending left to ground it on (every baseline now expects nothing).
    if (Object.keys(proposal.proposedLimits).length === 0) return { kind: 'empty' };
    return {
        kind: 'proposal',
        proposal,
        check: { ...state, overIncome: proposal.overIncome, billsCovered: proposal.billsCovered, goalsCovered: proposal.goalsCovered, unresolved: [] },
    };
}

/** One thing that changed for the worse (or changed an assumption) since a proposal was shown or accepted. */
export type RebalanceCheckChange =
    | { kind: 'income'; from: number; to: number }
    | { kind: 'goals'; from: number; to: number }
    /** It fitted (or covered the bills, or the goals) and now does not. */
    | { kind: 'worse' }
    | { kind: 'unresolved'; names: string[] };

/**
 * What a fresh proposal's checks say that `before`'s did not, with the same
 * tolerances as the editor's suggestion check (lib/budgetPlan planCheckChanges):
 * any income change; a goals need moved by at least one unit and 5% (it drifts
 * by pence a day); improvements need no review.
 */
export function rebalanceCheckChanges(before: RebalanceCheckState, after: RebalanceCheckState, homeCurrency: string): RebalanceCheckChange[] {
    const tolerance = 0.5 / currencyMinorUnitFactor(homeCurrency);
    const changes: RebalanceCheckChange[] = [];
    if (Math.abs(after.income - before.income) > tolerance) changes.push({ kind: 'income', from: before.income, to: after.income });
    // A need that could not be worked out (beside an unresolved bill) is not compared.
    if (Number.isFinite(after.goalsNeed) && Number.isFinite(before.goalsNeed)
        && Math.abs(after.goalsNeed - before.goalsNeed) >= Math.max(1, before.goalsNeed * 0.05)) {
        changes.push({ kind: 'goals', from: before.goalsNeed, to: after.goalsNeed });
    }
    const known = new Set(before.unresolved.map((u) => u.id));
    const added = after.unresolved.filter((u) => !known.has(u.id));
    if (added.length > 0) changes.push({ kind: 'unresolved', names: added.map((u) => u.name) });
    else if (after.unresolved.length === 0 && ((after.overIncome && !before.overIncome)
        || (!after.billsCovered && before.billsCovered) || (!after.goalsCovered && before.goalsCovered))) {
        changes.push({ kind: 'worse' });
    }
    return changes;
}
