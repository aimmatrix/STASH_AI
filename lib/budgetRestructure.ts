// lib/budgetRestructure.ts
//
// Money Personality — Phase 3: propose-and-approve budget restructure.
//
// When a user's spending has drifted from their budget (or they never set one,
// or the budget no longer leaves room for bills + goals), this builds a
// REBALANCED budget grounded in how they ACTUALLY spend — reusing the tested
// spending-audit engine (income-scaling + 15% savings floor) — then adds floors
// that PROTECT their bills (obligations) and deadline goals. It returns a
// proposal; nothing is written. The caller seeds EditBudgetModal with the
// proposed limits so the user reviews + approves before anything changes.
//
// Pure given its inputs → unit-tested in __tests__/budgetRestructure.test.ts.

import { auditFromCategoryAverages, buildBudgetFromAudit } from './spendingAudit';
import { foldBudgetLinesToCanonical } from './budgetCategories';

const SAVINGS_FLOOR_PCT = 0.15;
// Fixed costs that may be paid outside the app (rent via standing order, an
// unlinked account) so they often have a budget but NO transaction baseline.
// We carry their current budget into the proposal so a rebalance never wipes
// them to £0.
const ESSENTIAL_CATEGORIES = new Set(['Housing', 'Bills', 'Health']);

export interface BaselineLite {
    category: string;
    mean_monthly: number;
}

export interface GoalLite {
    target_amount: number;
    current_amount: number;
    target_date?: string | null;
}

export interface RestructureInput {
    /** Per-category learned monthly baseline (spending_baselines). */
    baselines: BaselineLite[];
    /** Current per-category monthly limits (canonical), 0/absent if unset. */
    currentBudgets: Record<string, number>;
    monthlyIncome: number;
    /** obligations: total_monthly_needed (sinking funds + recurring bills). */
    monthlyBillsNeed: number;
    /** Sum of monthly contributions needed to hit deadline goals on time. */
    monthlyGoalsNeed: number;
    currencySymbol?: string;
    /** ISO 'now' — only used by callers that also compute goal contributions. */
    now?: string;
    /** True when the engine has flagged a habit drift this month — colours the
     *  proposal's reason ("your habits changed…"). */
    driftDetected?: boolean;
}

export interface CategoryProposal {
    category: string;
    current: number;
    proposed: number;
    delta: number; // proposed - current
}

export interface RestructureProposal {
    warranted: boolean;
    reason: string;
    proposals: CategoryProposal[]; // sorted by |delta| desc
    proposedLimits: Record<string, number>; // canonical → monthly limit (seeds EditBudgetModal)
    spendableTotal: number; // sum excl Savings (becomes profile.monthly_budget)
    proposedSavings: number;
    billsCovered: boolean;
    goalsCovered: boolean;
}

function round(n: number): number {
    return Math.max(0, Math.round(n));
}

/** Monthly amount needed to hit a goal by its target_date (0 if no deadline / overdue). */
export function computeMonthlyGoalContribution(goal: GoalLite, nowIso: string): number {
    if (!goal.target_date) return 0;
    const now = new Date(nowIso);
    const target = new Date(goal.target_date);
    if (Number.isNaN(now.getTime()) || Number.isNaN(target.getTime())) return 0;
    const monthsRemaining = Math.max(
        0,
        (target.getUTCFullYear() - now.getUTCFullYear()) * 12 + (target.getUTCMonth() - now.getUTCMonth()),
    );
    if (monthsRemaining <= 0) return 0;
    const remaining = Math.max(0, (goal.target_amount || 0) - (goal.current_amount || 0));
    return remaining / monthsRemaining;
}

/** Sum monthly contributions across all deadline goals. */
export function sumMonthlyGoalsNeed(goals: GoalLite[], nowIso: string): number {
    return goals.reduce((s, g) => s + computeMonthlyGoalContribution(g, nowIso), 0);
}

// Budgeting priority order. NEEDS are funded first and never cut to feed
// savings/goals; WANTS absorb whatever's left.
const NEED_CATEGORIES = ['Housing', 'Bills', 'Food', 'Transport', 'Health'];
const WANT_CATEGORIES = ['Shopping', 'Entertainment', 'Subscriptions', 'Other'];

/**
 * Re-fit the plan with a real budgeting PRIORITY:
 *   1. NEEDS first — rent/food/transport/health + Bills floored to cover
 *      obligations. If needs alone exceed income, scale needs to fit.
 *   2. SAVINGS from what's left after needs (aim for the floor, but capped by
 *      the remaining pool — we never starve rent/food to hit a savings target).
 *   3. WANTS share whatever remains.
 * Always returns a plan whose total <= income (when income is known).
 */
function applyProtectedFit(
    proposed: Record<string, number>,
    income: number,
    billsFloor: number,
    savingsFloor: number,
): Record<string, number> {
    const src: Record<string, number> = {};
    for (const [c, v] of Object.entries(proposed)) src[c] = round(v);

    // 1. Needs (Bills floored to the obligations need — a fixed commitment).
    const needs: Record<string, number> = {};
    let needsTotal = 0;
    for (const c of NEED_CATEGORIES) {
        let v = round(src[c] ?? 0);
        if (c === 'Bills') v = Math.max(v, round(billsFloor));
        if (v > 0) { needs[c] = v; needsTotal += v; }
    }

    const savingsAim = Math.max(round(savingsFloor), round(src.Savings ?? 0));

    if (income <= 0) {
        const out = { ...needs };
        for (const c of WANT_CATEGORIES) if ((src[c] ?? 0) > 0) out[c] = round(src[c]);
        if (savingsAim > 0) out.Savings = savingsAim;
        return out;
    }

    // If needs alone blow the income, scale needs to fit — nothing else.
    if (needsTotal > income) {
        const scale = income / needsTotal;
        const out: Record<string, number> = {};
        for (const [c, v] of Object.entries(needs)) out[c] = round(v * scale);
        return out;
    }

    // 2. Savings from the post-needs pool.
    const afterNeeds = income - needsTotal;
    const savings = Math.min(savingsAim, afterNeeds);

    // 3. Wants share the remainder.
    const afterSavings = afterNeeds - savings;
    let wantsTotal = 0;
    for (const c of WANT_CATEGORIES) wantsTotal += round(src[c] ?? 0);
    const wantsScale = wantsTotal > 0 ? Math.min(1, afterSavings / wantsTotal) : 0;

    const out: Record<string, number> = { ...needs };
    for (const c of WANT_CATEGORIES) {
        const v = round((src[c] ?? 0) * wantsScale);
        if (v > 0) out[c] = v;
    }
    if (savings > 0) out.Savings = round(savings);
    return out;
}

function emptyProposal(): RestructureProposal {
    return {
        warranted: false,
        reason: '',
        proposals: [],
        proposedLimits: {},
        spendableTotal: 0,
        proposedSavings: 0,
        billsCovered: false,
        goalsCovered: false,
    };
}

export function buildRestructureProposal(input: RestructureInput): RestructureProposal {
    const cs = input.currencySymbol || '$';
    const income = Math.max(0, input.monthlyIncome || 0);
    const billsNeed = Math.max(0, input.monthlyBillsNeed || 0);
    const goalsNeed = Math.max(0, input.monthlyGoalsNeed || 0);

    const baselineTotal = input.baselines.reduce((s, b) => s + Math.max(0, b.mean_monthly || 0), 0);
    // Not enough learned spending to ground a proposal on.
    if (baselineTotal <= 0) return emptyProposal();

    // Ground a budget in how the user ACTUALLY spends (real baselines), with the
    // audit engine's income-scaling + 15% savings floor.
    const averages = input.baselines
        .filter((b) => b.mean_monthly > 0)
        .map((b) => ({ category: b.category, monthly_average: b.mean_monthly }));
    const haveBaseline = new Set(averages.map((a) => a.category));
    // Carry over budgeted ESSENTIALS that have no spending baseline (e.g. rent
    // paid from an unlinked account) so the rebalance never wipes a fixed cost.
    for (const [cat, limit] of Object.entries(input.currentBudgets)) {
        if (limit > 0 && ESSENTIAL_CATEGORIES.has(cat) && !haveBaseline.has(cat)) {
            averages.push({ category: cat, monthly_average: limit });
        }
    }
    const audit = auditFromCategoryAverages(averages, { income, monthsCovered: 3, currencySymbol: cs });
    const budget = buildBudgetFromAudit(audit, { currencySymbol: cs });
    let proposed = foldBudgetLinesToCanonical(
        [...budget.needs.breakdown, ...budget.wants.breakdown, ...budget.savings.breakdown],
        { excludeSavings: false },
    );

    // Savings aims for 15% of income, nudged up toward deadline-goal needs but
    // CAPPED at 25% — an aggressive goal deadline must never dominate the budget
    // or starve the essentials. applyProtectedFit funds needs first.
    const savingsFloor = Math.max(income * SAVINGS_FLOOR_PCT, Math.min(goalsNeed, income * 0.25));
    proposed = applyProtectedFit(proposed, income, billsNeed, savingsFloor);

    // Per-category before/after.
    const cats = new Set([...Object.keys(input.currentBudgets), ...Object.keys(proposed)]);
    const proposals: CategoryProposal[] = [];
    for (const c of cats) {
        const current = round(input.currentBudgets[c] ?? 0);
        const prop = round(proposed[c] ?? 0);
        if (current === 0 && prop === 0) continue;
        proposals.push({ category: c, current, proposed: prop, delta: prop - current });
    }
    proposals.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

    const proposedSavings = round(proposed.Savings ?? 0);
    const spendableTotal = Object.entries(proposed)
        .filter(([c]) => c !== 'Savings')
        .reduce((s, [, v]) => s + (v || 0), 0);

    const currentTotal = Object.values(input.currentBudgets).reduce((s, v) => s + (v || 0), 0);
    const currentSpendable = Object.entries(input.currentBudgets)
        .filter(([c]) => c !== 'Savings')
        .reduce((s, [, v]) => s + (v || 0), 0);

    const totalAbsDelta = proposals.reduce((s, p) => s + Math.abs(p.delta), 0);
    const noBudget = currentTotal <= 0;
    // Current plan can't reserve bills + goals within income.
    const currentUnderReserved = income > 0 && currentSpendable + goalsNeed > income + 1;
    const materialChange = totalAbsDelta >= Math.max(income * 0.12, 60);

    const billsCovered = (proposed.Bills ?? 0) + 1 >= round(billsNeed);
    const goalsCovered = proposedSavings + 1 >= round(goalsNeed);

    // Only worth surfacing if we can actually offer a BETTER budget. An
    // under-reserved plan that already equals the best we can build (e.g. a goal
    // that's simply unaffordable on this income) produces no material change —
    // re-applying the same numbers helps nobody, so don't nag.
    const warranted = baselineTotal > 0 && (noBudget || materialChange);

    let reason: string;
    if (noBudget) {
        reason = "You don't have a budget yet — here's one built from how you actually spend, with room kept for your bills and goals.";
    } else if (input.driftDetected) {
        reason = "Your spending habits have changed — here's a rebalanced budget that fits your new pattern and still protects your bills and goals.";
    } else if (currentUnderReserved) {
        reason = "Your current budget doesn't leave enough for your bills and goals — here's a rebalance that does.";
    } else {
        reason = "Your spending's shifted from your budget — here's a rebalance that fits your new pattern and still protects your bills and goals.";
    }

    return {
        warranted,
        reason,
        proposals,
        proposedLimits: proposed,
        spendableTotal: round(spendableTotal),
        proposedSavings,
        billsCovered,
        goalsCovered,
    };
}
