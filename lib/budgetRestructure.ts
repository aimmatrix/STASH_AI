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


export interface BaselineLite {
    category: string;
    mean_monthly: number;
}

export interface GoalLite {
    is_shared?: boolean;
    currency_code?: string | null;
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
    return Number.isFinite(n) ? Math.max(0, Math.round(n * 100) / 100) : 0;
}

/** Monthly amount needed to hit a goal by its target_date (0 if no deadline / overdue). */
export function computeMonthlyGoalContribution(goal: GoalLite, nowIso: string): number {
    if (!goal.target_date) return 0;
    const now = new Date(nowIso);
    const target = new Date(goal.target_date);
    if (Number.isNaN(now.getTime()) || Number.isNaN(target.getTime())) return 0;
    // Fractional months retain same-month deadlines instead of treating an
    // urgent goal as needing zero. Compare calendar dates, not clock hours.
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    if (target <= start) return 0;
    let months = (target.getUTCFullYear() - start.getUTCFullYear()) * 12 + target.getUTCMonth() - start.getUTCMonth();
    const anchor = (offset: number) => {
        const lastDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + offset + 1, 0)).getUTCDate();
        return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + offset, Math.min(start.getUTCDate(), lastDay)));
    };
    if (anchor(months) > target) months--;
    const lower = anchor(months).getTime();
    const fraction = (target.getTime() - lower) / (anchor(months + 1).getTime() - lower);
    const remaining = Math.max(0, (goal.target_amount || 0) - (goal.current_amount || 0));
    return remaining / (months + fraction);
}

/** Sum monthly contributions across all deadline goals. */
export function sumMonthlyGoalsNeed(goals: GoalLite[], nowIso: string): number {
    return goals.reduce((s, g) => s + computeMonthlyGoalContribution(g, nowIso), 0);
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
    // Use the same needs-first engine as Edit Budget and statement import.
    // Fixed bills are real commitments: never invent cheaper rent to make a
    // recommendation appear affordable. Surface the shortfall below instead.
    const audit = auditFromCategoryAverages(averages, { income, monthsCovered: 3, currencySymbol: cs });
    const budget = buildBudgetFromAudit(audit, {
        currencySymbol: cs,
        currentBudgets: input.currentBudgets,
        monthlyBillsNeed: billsNeed,
        monthlyGoalsNeed: Math.min(goalsNeed, income * 0.25),
    });
    const proposed = foldBudgetLinesToCanonical(
        [...budget.needs.breakdown, ...budget.wants.breakdown, ...budget.savings.breakdown],
        { excludeSavings: false },
    );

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

    const affordable = income > 0 && spendableTotal + proposedSavings <= income + 0.01;
    const billsCovered = affordable && (proposed.Bills ?? 0) + 0.01 >= billsNeed;
    const goalsCovered = affordable && proposedSavings + 0.01 >= goalsNeed;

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

    if (income <= 0) {
        reason = 'Add your monthly income to check whether this spending plan is affordable. These amounts reflect your spending and existing commitments.';
    } else if (!affordable) {
        reason = `Your essential commitments exceed your income by ${cs}${round(spendableTotal + proposedSavings - income).toLocaleString()} a month. Review those costs before applying this plan; there is no spare money for savings yet.`;
    } else if (!goalsCovered) {
        reason = `This plan keeps room for your bills, but your goal deadlines need ${cs}${round(Math.max(0, goalsNeed - proposedSavings)).toLocaleString()} more a month. Adjust the deadlines or targets before relying on them.`;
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
