// The 50/30/20 plan shape shared by the bank-import budget screen and
// lib/spendingAudit.ts. The onboarding budget generator that used to live here
// (generateStashBudget, its local fallback and its response validator) lost
// its last caller and the gemini-proxy 'budget' action was removed, so only
// the type remains.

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
