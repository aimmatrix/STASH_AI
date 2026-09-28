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
import { canonicalizeTransactionCategory, foldBudgetLinesToCanonical } from './budgetCategories';
import { roundMoney } from '../constants/Currencies';
import type { SpendingForecast } from '../supabase/functions/_shared/spendingForecast';


export interface BaselineLite {
    category: string;
    mean_monthly: number;
    /** Complete observed months; zero identifies a provisional partial month. */
    sample_count?: number;
    /** Predicted category spending for the current target month, before budget constraints. */
    forecast?: SpendingForecast | null;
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
    /** Bills-category obligations (legacy callers supply their total). */
    monthlyBillsNeed: number;
    /** Keep known rent in Housing rather than also reserving it under Bills. */
    monthlyObligationFloors?: Partial<Record<'Housing' | 'Bills', number>>;
    /** Sum of monthly contributions needed to hit deadline goals on time. */
    monthlyGoalsNeed: number;
    /** Signed-up monthly spending per category (lib/budgetCommitments). */
    committedMonthly?: Partial<Record<string, number>>;
    currencySymbol?: string;
    currencyCode?: string;
    /** ISO 'now' — validates the forecast month and computes goal contributions. */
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

/** Every sentence a proposal can explain itself with. Fixed English sources:
 *  screens translate them, then fill `{amount}` (see fillReasonPart). */
export const REBALANCE_REASONS = {
    noIncome: 'Built from how you spend. Add your monthly income to check this plan fits.',
    overIncome: 'Your essentials and signed-up costs are {amount} a month more than your income. Look at those before saving this plan.',
    goalsShort: 'This covers your bills, but your goal deadlines need {amount} more a month. Move a deadline or lower a target first.',
    noBudget: 'Built from how you spend, with room for your bills and goals.',
    drift: 'Your spending has changed. This plan fits how you spend now and still covers your bills and goals.',
    underReserved: 'Your budget left too little for your bills and goals. This plan fixes that.',
    shifted: 'Your spending has moved away from your budget. This plan fits how you spend now and still covers your bills and goals.',
    spareToSavings: 'Your budget leaves {amount} a month spare. This plan saves it.',
    belowUsual: 'Some limits are below what you usually spend, so you would need to spend less there.',
} as const;

/** One sentence of the proposal's explanation: a fixed English source, with
 *  `tokens` filled in after translation (a filled-in string never matches a
 *  translation key). */
export interface ReasonPart {
    text: (typeof REBALANCE_REASONS)[keyof typeof REBALANCE_REASONS];
    tokens?: Record<string, string>;
}

/** The English sentence, tokens filled. Callers that show it translate `text` first. */
export function fillReasonPart(part: ReasonPart, text: string = part.text): string {
    return Object.entries(part.tokens ?? {}).reduce((s, [token, value]) => s.split(token).join(value), text);
}

export interface RestructureProposal {
    warranted: boolean;
    /** The user has no budget yet, so every proposed limit is new. */
    noBudget: boolean;
    /** Income is known and the plan's bills and commitments cost more than it. */
    overIncome: boolean;
    /** English explanation for logs and tests; screens translate `reasonParts`. */
    reason: string;
    reasonParts: ReasonPart[];
    proposals: CategoryProposal[]; // sorted by |delta| desc
    proposedLimits: Record<string, number>; // canonical → monthly limit (seeds EditBudgetModal)
    spendableTotal: number; // sum excl Savings (becomes profile.monthly_budget)
    proposedSavings: number;
    billsCovered: boolean;
    goalsCovered: boolean;
}

/** Obligation rows have no category; classify only clearly named housing. */
export function obligationBudgetCategory(name: string | null | undefined): 'Housing' | 'Bills' {
    return /\b(rent|mortgage)\b/i.test(name ?? '') ? 'Housing' : 'Bills';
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
        noBudget: false,
        overIncome: false,
        reason: '',
        reasonParts: [],
        proposals: [],
        proposedLimits: {},
        spendableTotal: 0,
        proposedSavings: 0,
        billsCovered: false,
        goalsCovered: false,
    };
}

/** Cached/server forecast payloads must not turn stale or malformed predictions into limits. */
function currentForecast(baseline: BaselineLite, targetMonth: string | null): SpendingForecast | null {
    const value = baseline.forecast;
    if (!value || !targetMonth || value.target_month !== targetMonth) return null;
    if (![value.expected_amount, value.lower_amount, value.upper_amount].every(amount => Number.isFinite(amount) && amount >= 0)) return null;
    if (value.lower_amount > value.expected_amount || value.expected_amount > value.upper_amount) return null;
    if (!['level', 'trend', 'seasonal'].includes(value.method) || !['low', 'medium', 'high'].includes(value.confidence)) return null;
    if (!Number.isInteger(value.sample_months) || value.sample_months < 1) return null;
    if (value.backtest_mae !== null && (!Number.isFinite(value.backtest_mae) || value.backtest_mae < 0)) return null;
    return value;
}

/**
 * The amount a forecast predicts, or the observed average when a level or
 * trend forecast misses by more than it predicts: a falling trend clamped to
 * £0, with a £68 average miss, said Subscriptions would cost nothing next
 * month. The forecast's confidence and months still count as evidence.
 * Seasonal forecasts keep their amount: outside the peak month their average
 * miss includes the spike months, and the plain average would be the inflated one.
 */
function expectedAmount(baseline: BaselineLite, forecast: SpendingForecast | null): number {
    if (!forecast) return baseline.mean_monthly;
    const missesMoreThanItSays = forecast.method !== 'seasonal'
        && forecast.backtest_mae !== null && forecast.backtest_mae > forecast.expected_amount;
    return missesMoreThanItSays ? baseline.mean_monthly : forecast.expected_amount;
}

export function buildRestructureProposal(input: RestructureInput): RestructureProposal {
    const cs = input.currencySymbol || '$';
    const currencyCode = input.currencyCode || 'GBP';
    const round = (n: number): number => Number.isFinite(n) ? Math.max(0, roundMoney(n, currencyCode)) : 0;
    const income = Math.max(0, input.monthlyIncome || 0);
    const billsNeed = Math.max(0, input.monthlyBillsNeed || 0);
    const goalsNeed = Math.max(0, input.monthlyGoalsNeed || 0);

    const now = new Date(input.now ?? Date.now());
    const targetMonth = Number.isFinite(now.getTime()) ? now.toISOString().slice(0, 7) : null;
    const learned = input.baselines.map(baseline => {
        const forecast = currentForecast(baseline, targetMonth);
        const expected = expectedAmount(baseline, forecast);
        return { baseline, forecast, expected: Number.isFinite(expected) ? Math.max(0, expected) : 0 };
    });
    const baselineTotal = learned.reduce((sum, row) => sum + row.expected, 0);
    // Not enough learned spending to ground a proposal on.
    if (baselineTotal <= 0) return emptyProposal();

    // Predict spending first, then apply affordability and commitment floors.
    // Older payloads still use their rolling averages until a forecast arrives.
    const averages = learned
        .filter(row => row.expected > 0)
        .map(row => ({ category: row.baseline.category, monthly_average: row.expected }));
    // Use the same needs-first engine as Edit Budget and statement import.
    // Fixed bills are real commitments: never invent cheaper rent to make a
    // recommendation appear affordable. Surface the shortfall below instead.
    // A week of provisional spending must not overwrite an established plan
    // as though we had three complete months of evidence. Legacy callers that
    // only provide averages retain their established-history interpretation.
    const sampleCounts = learned
        .filter(row => row.expected > 0)
        // A seasonal model may have years of evidence even when the recent
        // rolling window is empty. Its validated history count is authoritative.
        .map(row => row.forecast && row.forecast.confidence !== 'low'
            ? row.forecast.sample_months : row.baseline.sample_count ?? row.forecast?.sample_months)
        .filter((count): count is number => typeof count === 'number' && Number.isFinite(count))
        .map(count => Math.max(0, count));
    const monthsCovered = sampleCounts.length > 0 ? Math.min(...sampleCounts) : 3;
    const audit = auditFromCategoryAverages(averages, { income, monthsCovered, currencySymbol: cs });
    if (monthsCovered < 2 || learned.some(row => row.forecast?.confidence === 'low')) {
        audit.confidence = 'low';
        audit.hasSufficientData = false;
    }
    const budget = buildBudgetFromAudit(audit, {
        currencySymbol: cs,
        currencyCode,
        currentBudgets: input.currentBudgets,
        monthlyBillsNeed: billsNeed,
        monthlyObligationFloors: input.monthlyObligationFloors,
        monthlyGoalsNeed: Math.min(goalsNeed, income * 0.25),
        committedMonthly: input.committedMonthly,
        keepSavedLimits: true,
    });
    const proposed = foldBudgetLinesToCanonical(
        [...budget.needs.breakdown, ...budget.wants.breakdown, ...budget.savings.breakdown],
        { excludeSavings: false, currencyCode },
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
    const obligationFloors = {
        Housing: Math.max(0, input.monthlyObligationFloors?.Housing || 0),
        Bills: Math.max(billsNeed, input.monthlyObligationFloors?.Bills || 0),
    };
    const billsCovered = affordable && Object.entries(obligationFloors)
        .every(([category, amount]) => (proposed[category] ?? 0) + 0.01 >= amount);
    const goalsCovered = affordable && proposedSavings + 0.01 >= goalsNeed;

    // Only worth surfacing if we can actually offer a BETTER budget. An
    // under-reserved plan that already equals the best we can build (e.g. a goal
    // that's simply unaffordable on this income) produces no material change —
    // re-applying the same numbers helps nobody, so don't nag.
    const warranted = baselineTotal > 0 && (noBudget || materialChange);

    // What the budget editor shows above the plan: one plain sentence for the
    // state that matters most, plus a warning when a limit sits below what the
    // person usually spends. Forecast ranges and model names stay out; they
    // give nobody anything to act on.
    // Whole units: a sentence reads "£602 a month", not "£601.08". A shortfall
    // rounds up (40p short is never "£0"); money to spare rounds down.
    const money = (amount: number, up = true) => `${cs}${(up ? Math.ceil : Math.floor)(round(amount)).toLocaleString('en-GB')}`;
    // Nothing moves but Savings: the plan only saves money the budget left spare.
    const visibleChanges = proposals.filter(c => Math.round(c.proposed) !== Math.round(c.current));
    const savingsOnly = visibleChanges.length > 0
        && visibleChanges.every(c => c.category === 'Savings' && c.delta > 0);
    const reasonParts: ReasonPart[] = [];
    if (income <= 0) {
        reasonParts.push({ text: REBALANCE_REASONS.noIncome });
    } else if (!affordable) {
        reasonParts.push({
            text: REBALANCE_REASONS.overIncome,
            tokens: { '{amount}': money(spendableTotal + proposedSavings - income) },
        });
    } else if (!goalsCovered) {
        reasonParts.push({
            text: REBALANCE_REASONS.goalsShort,
            tokens: { '{amount}': money(Math.max(0, goalsNeed - proposedSavings)) },
        });
    } else if (noBudget) {
        reasonParts.push({ text: REBALANCE_REASONS.noBudget });
    } else if (savingsOnly) {
        const spare = visibleChanges.reduce((sum, c) => sum + c.delta, 0);
        reasonParts.push({ text: REBALANCE_REASONS.spareToSavings, tokens: { '{amount}': money(spare, false) } });
    } else if (input.driftDetected) {
        reasonParts.push({ text: REBALANCE_REASONS.drift });
    } else if (currentUnderReserved) {
        reasonParts.push({ text: REBALANCE_REASONS.underReserved });
    } else {
        reasonParts.push({ text: REBALANCE_REASONS.shifted });
    }
    // Only once the plan fits does a limit under usual spending matter: it is
    // the plan asking them to spend less there to reach their savings.
    if (affordable) {
        const expectedByCategory = new Map<string, number>();
        for (const row of learned) {
            // The audit files spending with the transaction canonicaliser; match it.
            const category = canonicalizeTransactionCategory(row.baseline.category);
            expectedByCategory.set(category, (expectedByCategory.get(category) ?? 0) + row.expected);
        }
        if ([...expectedByCategory].some(([category, expected]) => category !== 'Savings' && expected > (proposed[category] ?? 0) + 0.01)) {
            reasonParts.push({ text: REBALANCE_REASONS.belowUsual });
        }
    }
    const reason = reasonParts.map(part => fillReasonPart(part)).join(' ');

    return {
        warranted,
        noBudget,
        overIncome: income > 0 && !affordable,
        reason,
        reasonParts,
        proposals,
        proposedLimits: proposed,
        spendableTotal: round(spendableTotal),
        proposedSavings,
        billsCovered,
        goalsCovered,
    };
}
