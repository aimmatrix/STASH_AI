import { invokeAuthedFunction } from './functionAuth';
import { auditFromCategoryAverages, buildBudgetFromAudit } from './spendingAudit';
import { isProRequiredError } from './functionsErrorInfo';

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
        const parsed = JSON.parse(jsonStr) as StashBudgetResponse;

        // Sanity-check the AI output. If anything is missing, fall back rather
        // than handing the UI a half-broken object.
        if (!parsed?.needs?.breakdown || !parsed?.wants?.breakdown || !parsed?.savings?.breakdown) {
            if (__DEV__) console.warn('[AI Service] AI budget missing sections, using fallback');
            return buildFallbackBudget(profile);
        }
        return parsed;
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
