// lib/gemini_v2.ts
// All Gemini calls routed through the Supabase Edge Function (gemini-proxy).
// The API key lives server-side — never exposed to the client.

import { supabase } from './supabase';

// ── Proxy helper ─────────────────────────────────────────────────────────────

async function invokeGeminiProxy(action: string, payload: object): Promise<string> {
    const { data, error } = await supabase.functions.invoke('gemini-proxy', {
        body: { action, payload },
    });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    return data?.result ?? '';
}

// ── Simple Chat (used by AIWhisper) ──────────────────────────────────────────

export const getFinancialAdvice = async (history: any[], userContext: string, userMessage: string) => {
    try {
        return await invokeGeminiProxy('chat', { history, userContext, userMessage });
    } catch (error: any) {
        if (__DEV__) console.log(`[Atlas] Error: ${error.message}`);
        if (error.message?.includes('429')) {
            return "My brain is a bit tired (Rate Limit Reached). Please wait a moment and try again.";
        }
        return "I'm having trouble connecting right now. Please check your internet or try again later.";
    }
};

// ── Monthly Audit (slides JSON) ─────────────────────────────────────────────

export const generateMonthlyAudit = async (
    categorySpending: Record<string, number>,
    weeklySurplus: number,
    goals: any[],
    currencySymbol: string,
    calendarEvents: any[] = [],
    monthlyIncome: number = 0,
    totalSpent: number = 0,
) => {
    try {
        const raw = await invokeGeminiProxy('monthly_audit', {
            categorySpending,
            weeklySurplus,
            goals,
            currencySymbol,
            calendarEvents,
            monthlyIncome,
            totalSpent,
        });
        return raw.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
    } catch (error: any) {
        if (__DEV__) console.log(`[Atlas] Audit Error: ${error.message}`);
        if (error.message?.includes('429')) {
            return "Stash AI is currently overloaded. Please try again in a minute.";
        }
        return "Unable to generate audit at this time.";
    }
};

// ── Monthly Report ──────────────────────────────────────────────────────────

export const generateMonthlyReport = async (transactions: any[], calendarEvents: any[], currencySymbol: string) => {
    try {
        return await invokeGeminiProxy('monthly_report', { transactions, calendarEvents, currencySymbol });
    } catch (error: any) {
        if (__DEV__) console.log(`[Atlas] Report Error: ${error.message}`);
        if (error.message?.includes('429')) {
            return "Audit limit reached. Please check back later.";
        }
        return "Unable to generate monthly report.";
    }
};

// ── AI Insights ─────────────────────────────────────────────────────────────

export interface AIInsight {
    id: string;
    icon: string;
    title: string;
    summary: string;
}

export const generateAIInsights = async (
    transactions: any[],
    currentBalance: number,
): Promise<AIInsight[]> => {
    try {
        const raw = await invokeGeminiProxy('ai_insights', { transactions, currentBalance });
        const jsonStr = raw.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
        return JSON.parse(jsonStr) as AIInsight[];
    } catch (error: any) {
        if (__DEV__) console.error('[Atlas] Failed to generate/parse AI insights:', error.message);
        return [{ id: 'error', icon: '\u{1f916}', title: 'Thinking...', summary: 'Atlas is analyzing your data.' }];
    }
};

// ── Atlas Unified Chat (structured JSON response) ───────────────────────────

export interface AtlasResponse {
    type: 'chat' | 'simulation';
    text_reply: string;
    simulation_data: {
        is_affordable: boolean;
        impact_summary: string;
        impact_amount: number;
        monthly_requirement: number;
        fund_name: string;
        suggested_action: 'Create Sinking Fund' | 'Adjust Budget';
    } | null;
}

export interface AtlasFinancialContext {
    wallet_balance: number;
    monthly_income: number;
    currency_symbol: string;
    currency_code: string;
    region: string;
    safe_to_spend_today: number;
    true_safe_to_spend: number;
    spent_this_month: number;
    total_locked_in_pots: number;
    upcoming_obligations_total: number;
    pots: { name: string; amount_locked: number }[];
    goals: { name: string; target_amount: number; current_amount: number }[];
    upcoming_obligations: { name: string; total_amount: number; next_due_date: string }[];
    all_obligations: { name: string; total_amount: number; next_due_date: string; frequency: string }[];
}

export const getAtlasResponse = async (
    history: { role: string; parts: { text: string }[] }[],
    context: AtlasFinancialContext,
    userMessage: string,
): Promise<AtlasResponse> => {
    const cs = context.currency_symbol;

    // Build the context JSON string that the edge function will inject into the system prompt
    const contextJSON = JSON.stringify({
        wallet_balance: `${cs}${context.wallet_balance.toFixed(2)}`,
        monthly_income: context.monthly_income > 0
            ? `${cs}${context.monthly_income.toFixed(2)}`
            : 'not provided',
        currency: context.currency_code,
        region: context.region,
        safe_to_spend_today: `${cs}${context.safe_to_spend_today.toFixed(2)}`,
        true_safe_to_spend: `${cs}${context.true_safe_to_spend.toFixed(2)}`,
        spent_this_month: `${cs}${context.spent_this_month.toFixed(2)}`,
        total_locked_in_pots: `${cs}${context.total_locked_in_pots.toFixed(2)}`,
        upcoming_obligations_30d: context.upcoming_obligations.map(o => ({
            name: o.name,
            amount: `${cs}${o.total_amount.toFixed(2)}`,
            due: o.next_due_date,
        })),
        upcoming_obligations_total: `${cs}${context.upcoming_obligations_total.toFixed(2)}`,
        future_obligations: context.all_obligations
            .filter(o => !context.upcoming_obligations.some(u => u.name === o.name))
            .map(o => ({
                name: o.name,
                amount: `${cs}${o.total_amount.toFixed(2)}`,
                frequency: o.frequency,
                due: o.next_due_date,
            })),
        savings_pots: context.pots.map(p => ({
            name: p.name,
            saved: `${cs}${p.amount_locked.toFixed(2)}`,
        })),
        goals: context.goals.map(g => ({
            name: g.name,
            target: `${cs}${g.target_amount.toFixed(2)}`,
            saved: `${cs}${g.current_amount.toFixed(2)}`,
            remaining: `${cs}${Math.max(0, g.target_amount - g.current_amount).toFixed(2)}`,
        })),
    }, null, 2);

    try {
        const raw = await invokeGeminiProxy('atlas_chat', {
            history,
            contextJSON,
            userMessage,
            currencySymbol: cs,
        });

        // Robustly extract JSON — handles code fences, leading/trailing text, and nested braces
        let jsonStr = raw.replace(/```json?\s*/g, '').replace(/```/g, '').trim();

        // If Gemini wraps the JSON in surrounding text, extract just the JSON object
        const firstBrace = jsonStr.indexOf('{');
        const lastBrace = jsonStr.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
            jsonStr = jsonStr.slice(firstBrace, lastBrace + 1);
        }

        let parsed: any;
        try {
            parsed = JSON.parse(jsonStr);
        } catch (parseErr) {
            // If JSON parse still fails, return what Gemini actually said as a plain chat
            if (__DEV__) console.warn('[Atlas] JSON parse failed, raw:', raw.substring(0, 300));
            const fallbackReply = raw.length > 20 ? raw.replace(/[{}"]/g, '').trim().slice(0, 400) : "I hit a snag — try that again?";
            return { type: 'chat', text_reply: fallbackReply, simulation_data: null };
        }

        return {
            type: parsed.type === 'simulation' ? 'simulation' : 'chat',
            text_reply: String(parsed.text_reply ?? ''),
            simulation_data: parsed.simulation_data
                ? {
                    is_affordable: Boolean(parsed.simulation_data.is_affordable),
                    impact_summary: String(parsed.simulation_data.impact_summary ?? ''),
                    impact_amount: Number(parsed.simulation_data.impact_amount ?? 0),
                    monthly_requirement: Number(parsed.simulation_data.monthly_requirement ?? 0),
                    fund_name: String(parsed.simulation_data.fund_name ?? ''),
                    suggested_action: parsed.simulation_data.suggested_action === 'Adjust Budget'
                        ? 'Adjust Budget'
                        : 'Create Sinking Fund',
                }
                : null,
        };
    } catch (error: any) {
        if (__DEV__) console.warn(`[Atlas] Error: ${error.message}`);
        if (error.message?.includes('429')) {
            return { type: 'chat', text_reply: "My circuits are running hot \u2014 rate limit hit. Give me a moment.", simulation_data: null };
        }
        if (error.message?.includes('network') || error.message?.includes('fetch') || error.message?.includes('Network')) {
            return { type: 'chat', text_reply: "Can't reach Atlas right now \u2014 check your connection and try again.", simulation_data: null };
        }
        return { type: 'chat', text_reply: "Something went wrong on my end. Try asking again!", simulation_data: null };
    }
};

// ── Subscription Audit ──────────────────────────────────────────────────────

export interface SubscriptionAuditItem {
    merchant: string;
    amount: number;
    category: string;
    verdict: 'keep' | 'cut' | 'renegotiate';
    reason: string;
}

export interface SubscriptionAuditResult {
    items: SubscriptionAuditItem[];
    goalAccelerator: string;
    totalMonthlyCost: number;
    potentialSavings: number;
}

export const generateSubscriptionAudit = async (
    subscriptions: { merchant: string; amount: number; category: string; cycle: string }[],
    goals: { name: string; target_amount: number; current_amount: number; target_date?: string | null }[],
    currencySymbol: string,
): Promise<SubscriptionAuditResult> => {
    const totalMonthlyCost = subscriptions.reduce((sum, s) => sum + s.amount, 0);

    try {
        const raw = await invokeGeminiProxy('subscription_audit', {
            subscriptions,
            goals,
            currencySymbol,
        });

        const jsonStr = raw.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
        const parsed = JSON.parse(jsonStr);

        return {
            items: parsed.items || [],
            goalAccelerator: parsed.goalAccelerator || '',
            totalMonthlyCost,
            potentialSavings: parsed.potentialSavings || 0,
        };
    } catch (error: any) {
        if (__DEV__) console.log(`[Atlas] Sub Audit Error: ${error.message}`);
        if (error.message?.includes('429')) {
            return {
                items: [],
                goalAccelerator: 'Rate limit reached. Try again later.',
                totalMonthlyCost,
                potentialSavings: 0,
            };
        }
        return {
            items: [],
            goalAccelerator: 'Unable to generate audit at this time.',
            totalMonthlyCost,
            potentialSavings: 0,
        };
    }
};
