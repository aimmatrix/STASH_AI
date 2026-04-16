import { supabase } from './supabase';

export interface StashBudgetRequest {
    age: number;
    occupation: string;
    income: number;
    living_situation: string;
    currency_symbol: string;
    primary_goal: string;
    dependents: boolean;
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
    const income = Math.max(0, Number(profile.income) || 0);
    const needsTotal = Math.round(income * 0.50);
    const wantsTotal = Math.round(income * 0.30);
    const savingsTotal = income - needsTotal - wantsTotal; // absorb rounding

    // Living-situation-aware split for needs so the defaults look sensible
    // (a homeowner gets a mortgage line, a student gets rent, etc.).
    const ls = (profile.living_situation || '').toLowerCase();
    const housingLabel = ls.includes('mortgage')
        ? 'Mortgage'
        : ls.includes('outright')
            ? 'Home Upkeep'
            : ls.includes('family')
                ? 'Housing Contribution'
                : 'Rent';
    const housingShare = ls.includes('outright')
        ? 0.15                   // no rent/mortgage — utilities/upkeep only
        : ls.includes('family')
            ? 0.25               // smaller share, still meaningful
            : 0.60;              // rent/mortgage dominates needs

    const needsHousing = Math.round(needsTotal * housingShare);
    const needsUtilities = Math.round(needsTotal * 0.15);
    const needsGroceries = Math.round(needsTotal * 0.15);
    const needsTransport = needsTotal - needsHousing - needsUtilities - needsGroceries;

    // Goal-biased savings split — if the user picked debt/emergency fund, lead
    // with that line so the first category matches their stated priority.
    const goal = (profile.primary_goal || '').toLowerCase();
    const savingsLead = goal.includes('debt')
        ? 'Debt Payoff'
        : goal.includes('emergency')
            ? 'Emergency Fund'
            : goal.includes('house')
                ? 'House Deposit'
                : goal.includes('travel')
                    ? 'Travel Fund'
                    : 'Savings';

    const savingsPrimary = Math.round(savingsTotal * 0.70);
    const savingsInvestments = savingsTotal - savingsPrimary;

    return {
        needs: {
            amount: needsTotal,
            percentage: 50,
            breakdown: [
                { category: housingLabel, amount: needsHousing },
                { category: 'Utilities & Bills', amount: needsUtilities },
                { category: 'Groceries', amount: needsGroceries },
                { category: 'Transport', amount: Math.max(0, needsTransport) },
            ],
        },
        wants: {
            amount: wantsTotal,
            percentage: 30,
            breakdown: [
                { category: 'Dining Out', amount: Math.round(wantsTotal * 0.35) },
                { category: 'Entertainment', amount: Math.round(wantsTotal * 0.25) },
                { category: 'Shopping', amount: Math.round(wantsTotal * 0.25) },
                { category: 'Hobbies', amount: Math.max(0, wantsTotal - Math.round(wantsTotal * 0.35) - Math.round(wantsTotal * 0.25) - Math.round(wantsTotal * 0.25)) },
            ],
        },
        savings: {
            amount: savingsTotal,
            percentage: 20,
            breakdown: [
                { category: savingsLead, amount: Math.max(0, savingsPrimary) },
                { category: 'Investments', amount: Math.max(0, savingsInvestments) },
            ],
        },
        advice: `Based on the 50/30/20 rule, here's a starting point for your ${profile.currency_symbol}${income.toLocaleString()}/month income. Tap any category to adjust — you can always refine this later.`,
    };
};

export const generateStashBudget = async (profile: StashBudgetRequest): Promise<StashBudgetResponse> => {
    try {
        if (__DEV__) console.log('[AI Service] Generating budget...');

        const { data, error } = await supabase.functions.invoke('gemini-proxy', {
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
        if (__DEV__) console.error('[AI Service] Error generating budget, using fallback:', error);
        // Free users can't hit the Pro-gated budget action, and Gemini can also
        // be transiently down. Either way, give the user a working 50/30/20
        // starting point so onboarding never dead-ends.
        return buildFallbackBudget(profile);
    }
};
