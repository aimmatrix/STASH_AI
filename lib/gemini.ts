import { invokeAuthedFunction } from './functionAuth';

async function invokeGeminiProxy(action: string, payload: object): Promise<string> {
    const { data, error } = await invokeAuthedFunction('gemini-proxy', {
        body: { action, payload },
    });
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    return data?.result ?? '';
}

export const getFinancialAdvice = async (history: any[], userContext: string, userMessage: string) => {
    try {
        return await invokeGeminiProxy('chat', { history, userContext, userMessage });
    } catch (error: any) {
        if (error.message?.includes('429')) {
            if (__DEV__) console.log('Gemini Rate Limit Hit (handled gracefully)');
            return "My brain is a bit tired (Rate Limit Reached). Please wait a moment and try again.";
        }
        // Suppress other connection errors to avoid scary logs
        if (__DEV__) console.log('Gemini Connection Error (handled silently):', error.message);
        return "I'm having trouble connecting right now. Please check your internet or try again later.";
    }
};

export const generateMonthlyAudit = async (categorySpending: Record<string, number>, weeklySurplus: number, goals: any[], currencySymbol: string, calendarEvents: any[] = []) => {
    try {
        return await invokeGeminiProxy('monthly_audit', {
            categorySpending,
            weeklySurplus,
            goals,
            currencySymbol,
            calendarEvents,
        });
    } catch (error: any) {
        if (error.message?.includes('429')) {
            if (__DEV__) console.log('Gemini Rate Limit Hit (handled gracefully)');
            return "Stash AI is currently overloaded. Please try again in a minute.";
        }
        if (__DEV__) console.log('Gemini Audit Error (handled silently):', error.message);
        return "Unable to generate audit at this time.";
    }
};

export const generateMonthlyReport = async (transactions: any[], calendarEvents: any[], currencySymbol: string) => {
    try {
        return await invokeGeminiProxy('monthly_report', { transactions, calendarEvents, currencySymbol });
    } catch (error: any) {
        if (error.message?.includes('429')) {
            if (__DEV__) console.log('Gemini Rate Limit Hit (handled gracefully)');
            return "Audit limit reached. Please check back later.";
        }
        if (__DEV__) console.log('Gemini Report Error (handled silently):', error.message);
        return "Unable to generate monthly report.";
    }
};
