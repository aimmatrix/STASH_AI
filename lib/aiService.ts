import { invokeAuthedFunction } from './functionAuth';
import { auditFromCategoryAverages, buildBudgetFromAudit } from './spendingAudit';
import { isProRequiredError } from './functionsErrorInfo';
import { canonicalizeBudgetCategory } from './budgetCategories';

export interface StashBudgetRequest {
    age: number;
    occupation: string;
    income: number;
    living_situation: string;
    currency_symbol: string;
    currency_code?: string;
    primary_goal: string;
    dependents: boolean;
    /**
     * The user's REAL average monthly spend per category (last N months), when
     * known — from their tracked transactions or an imported bank statement.
     * When present, the budget is built from how they actually spend (and the
     * AI prompt is grounded in it) rather than from demographics alone.
     */
    recent_spending?: { category: string; monthly_average: number }[];
    /** Number of months the recent_spending was averaged over. */
    months_analyzed?: number;
}

export interface StashBudgetResponse {
    needs: {
        amount: number;
        percentage: number; // 50
        breakdown: { category: string; amount: number }[];
    };
    wants: {
        amount: number;
        percentage: number; // 30
        breakdown: { category: string; amount: number }[];
    };
    savings: {
        amount: number;
        percentage: number; // 20
        breakdown: { category: string; amount: number }[];
    };
    advice: string;
}

const BUDGET_BUCKETS = ['needs', 'wants', 'savings'] as const;

/**
 * Validate an untrusted model response and fold its free-form category labels
 * onto the app's canonical category set. Model JSON is data, not a trusted
 * StashBudgetResponse: reject type coercions, negative/NaN values, arithmetic
 * contradictions and plans that promise to allocate more than the income.
 */
export function validateAndNormalizeBudgetResponse(
    value: unknown,
    profile: StashBudgetRequest,
): StashBudgetResponse | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const input = value as Record<string, unknown>;
    const income = Number(profile.income);
    if (!Number.isFinite(income) || income < 0) return null;

    const normalized: Partial<StashBudgetResponse> = {};
    let planTotal = 0;
    let positiveLines = 0;

    for (const bucket of BUDGET_BUCKETS) {
        const rawSection = input[bucket];
        if (!rawSection || typeof rawSection !== 'object' || Array.isArray(rawSection)) return null;
        const section = rawSection as Record<string, unknown>;
        const amount = section.amount;
        const percentage = section.percentage;
        const rawBreakdown = section.breakdown;

        if (
            typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 ||
            typeof percentage !== 'number' || !Number.isFinite(percentage) || percentage < 0 || percentage > 100 ||
            !Array.isArray(rawBreakdown) || rawBreakdown.length === 0 || rawBreakdown.length > 50
        ) return null;

        const folded = new Map<string, number>();
        let breakdownTotal = 0;
        for (const rawLine of rawBreakdown) {
            if (!rawLine || typeof rawLine !== 'object' || Array.isArray(rawLine)) return null;
            const line = rawLine as Record<string, unknown>;
            if (typeof line.category !== 'string' || !line.category.trim()) return null;
            if (typeof line.amount !== 'number' || !Number.isFinite(line.amount) || line.amount < 0) return null;

            const category = canonicalizeBudgetCategory(line.category);
            folded.set(category, (folded.get(category) ?? 0) + line.amount);
            breakdownTotal += line.amount;
            if (line.amount > 0) positiveLines += 1;
        }

        // Permit only tiny representation/rounding drift. Larger disagreement
        // means the headline and editable category limits describe two plans.
        const amountTolerance = Math.max(0.01, amount * 0.001);
        if (Math.abs(breakdownTotal - amount) > amountTolerance) return null;

        const expectedPercentage = income > 0 ? (amount / income) * 100 : 0;
        if (Math.abs(percentage - expectedPercentage) > 1) return null;

        normalized[bucket] = {
            amount,
            // Derive this value after validation so the UI always displays the
            // same arithmetic it will use when the user edits the plan.
            percentage: Math.round(expectedPercentage),
            breakdown: Array.from(folded, ([category, lineAmount]) => ({
                category,
                amount: lineAmount,
            })),
        };
        planTotal += amount;
    }

    if (positiveLines === 0) return null;
    if (planTotal > income + 0.01) return null;
    if (typeof input.advice !== 'string' || !input.advice.trim()) return null;

    return {
        needs: normalized.needs!,
        wants: normalized.wants!,
        savings: normalized.savings!,
        advice: input.advice.trim(),
    };
}

/**
 * Deterministic 50/30/20 budget from profile fields. Used as a fallback when
 * the Gemini edge function is unavailable (free users without Pro entitlement,
 * or transient server errors) so onboarding never dead-ends on "Could not
 * generate plan". The user can still edit every category before saving.
 */
export const buildFallbackBudget = (profile: StashBudgetRequest): StashBudgetResponse => {
    // Spending-grounded path: if we know how the user actually spends, build the
    // budget from that (essentials kept, discretionary trimmed toward a savings
    // floor) instead of a generic 50/30/20 template. Works with no AI call.
    if (profile.recent_spending && profile.recent_spending.length > 0) {
        const audit = auditFromCategoryAverages(profile.recent_spending, {
            income: Math.max(0, Number(profile.income) || 0),
            monthsCovered: profile.months_analyzed,
            currencySymbol: profile.currency_symbol,
        });
        if (audit.hasData) {
            return buildBudgetFromAudit(audit, {
                currencySymbol: profile.currency_symbol,
                currencyCode: profile.currency_code,
            });
        }
    }

    const income = Math.max(0, Number(profile.income) || 0);
    const needsTotal = Math.round(income * 0.50);
    const wantsTotal = Math.round(income * 0.30);
    const savingsTotal = income - needsTotal - wantsTotal; // absorb rounding

    // Living-situation-aware split for needs so the defaults look sensible
    // (a homeowner gets a mortgage line, a student gets rent, etc.).
    const ls = (profile.living_situation || '').toLowerCase();
    const housingShare = ls.includes('outright')
        ? 0.15                   // no rent/mortgage — utilities/upkeep only
        : ls.includes('family')
            ? 0.25               // smaller share, still meaningful
            : 0.60;              // rent/mortgage dominates needs

    const needsHousing = Math.round(needsTotal * housingShare);
    const needsUtilities = Math.round(needsTotal * 0.15);
    // Groceries + dining out both map to canonical 'Food' — sum them here
    const needsFood = Math.round(needsTotal * 0.15);
    const needsTransport = needsTotal - needsHousing - needsUtilities - needsFood;

    // Wants: Dining Out and Hobbies both collapse into canonical names.
    // Dining Out → Food, Hobbies → Entertainment. Sum with existing shares.
    const wantsDiningOut = Math.round(wantsTotal * 0.35);      // → Food
    const wantsEntertainment = Math.round(wantsTotal * 0.25);
    const wantsShopping = Math.round(wantsTotal * 0.25);
    const wantsHobbies = Math.max(0, wantsTotal - wantsDiningOut - wantsEntertainment - wantsShopping); // → Entertainment
    // Consolidate: Food = diningOut, Entertainment = entertainment + hobbies
    const wantsFoodTotal = wantsDiningOut;
    const wantsEntertainmentTotal = wantsEntertainment + wantsHobbies;

    return {
        needs: {
            amount: needsTotal,
            percentage: 50,
            breakdown: [
                { category: 'Housing', amount: needsHousing },
                { category: 'Bills', amount: needsUtilities },
                { category: 'Food', amount: Math.max(0, needsFood) },
                { category: 'Transport', amount: Math.max(0, needsTransport) },
            ],
        },
        wants: {
            amount: wantsTotal,
            percentage: 30,
            breakdown: [
                { category: 'Food', amount: wantsFoodTotal },
                { category: 'Entertainment', amount: wantsEntertainmentTotal },
                { category: 'Shopping', amount: wantsShopping },
            ],
        },
        savings: {
            amount: savingsTotal,
            percentage: 20,
            breakdown: [
                { category: 'Savings', amount: Math.max(0, savingsTotal) },
            ],
        },
        advice: `Based on the 50/30/20 rule, here's a starting point for the ${profile.currency_symbol}${income.toLocaleString()}/month you're working with. Tap any category to adjust — you can always refine this later.`,
    };
};

export const generateStashBudget = async (profile: StashBudgetRequest): Promise<StashBudgetResponse> => {
    try {
        if (__DEV__) console.log('[AI Service] Generating budget...');

        const { data, error } = await invokeAuthedFunction('gemini-proxy', {
            body: { action: 'budget', payload: { profile } },
        });

        if (error) throw error;
        if (data?.error) throw new Error(data.error);

        const text: string = data?.result ?? '';

        // Clean up markdown if present
        const jsonStr = text.replace(/```json/g, '').replace(/```/g, '').trim();
        const parsed: unknown = JSON.parse(jsonStr);
        const validated = validateAndNormalizeBudgetResponse(parsed, profile);
        if (!validated) {
            if (__DEV__) console.warn('[AI Service] AI budget failed validation, using fallback');
            return buildFallbackBudget(profile);
        }
        return validated;
    } catch (error) {
        // Free users can't hit the Pro-gated budget action (402) — that's the
        // designed free path, not an error, so don't log it as one.
        if (await isProRequiredError(error)) {
            if (__DEV__) console.log('[AI Service] Budget action is Pro-gated; using local 50/30/20 plan');
            return buildFallbackBudget(profile);
        }
        if (__DEV__) console.error('[AI Service] Error generating budget, using fallback:', error);
        // Gemini can be transiently down. Either way, give the user a working
        // 50/30/20 starting point so onboarding never dead-ends.
        return buildFallbackBudget(profile);
    }
};
