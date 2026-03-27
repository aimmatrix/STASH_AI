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

export const generateStashBudget = async (profile: StashBudgetRequest): Promise<StashBudgetResponse | null> => {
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
        return JSON.parse(jsonStr);
    } catch (error) {
        if (__DEV__) console.error('[AI Service] Error generating budget:', error);
        return null; // Handle error gracefully in UI
    }
};
