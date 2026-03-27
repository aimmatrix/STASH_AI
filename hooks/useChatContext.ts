import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

interface Pot {
    id: string;
    name: string;
    amount_locked: number;
}

interface Goal {
    id: string;
    name: string;
    target_amount: number;
    current_amount: number;
}

interface ChatContext {
    safeToSpend: number;
    pots: Pot[];
    goals: Goal[];
    region: string;
    currencySymbol: string;
    currencyCode: string;
    monthlyIncome: number;
    totalSpentThisMonth: number;
    loading: boolean;
}

export function useChatContext(): ChatContext {
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [safeToSpend, setSafeToSpend] = useState(0);
    const [pots, setPots] = useState<Pot[]>([]);
    const [goals, setGoals] = useState<Goal[]>([]);
    const [region, setRegion] = useState('');
    const [currencySymbol, setCurrencySymbol] = useState('$');
    const [currencyCode, setCurrencyCode] = useState('USD');
    const [monthlyIncome, setMonthlyIncome] = useState(0);
    const [totalSpentThisMonth, setTotalSpentThisMonth] = useState(0);

    useEffect(() => {
        async function fetchContext() {
            if (!user) {
                setLoading(false);
                return;
            }

            try {
                // Fetch profile
                const { data: profile } = await supabase
                    .from('profiles')
                    .select('monthly_income, region, currency_code, currency_symbol')
                    .eq('id', user.id)
                    .single();

                if (profile) {
                    setMonthlyIncome(profile.monthly_income || 0);
                    setRegion(profile.region || '');
                    setCurrencyCode(profile.currency_code || 'USD');
                    setCurrencySymbol(profile.currency_symbol || '$');
                }

                // Fetch pots
                const { data: potsData } = await supabase
                    .from('pots')
                    .select('id, name, amount_locked')
                    .eq('user_id', user.id);

                if (potsData) {
                    setPots(potsData);
                }

                // Fetch goals
                const { data: goalsData } = await supabase
                    .from('goals')
                    .select('id, name, target_amount, current_amount')
                    .eq('user_id', user.id);

                if (goalsData) {
                    setGoals(goalsData);
                }

                // Fetch this month's spending
                const now = new Date();
                const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

                const { data: transactions } = await supabase
                    .from('transactions')
                    .select('amount')
                    .eq('user_id', user.id)
                    .gte('created_at', startOfMonth.toISOString())
                    .lt('amount', 0); // Only spending (negative amounts)

                const spent = transactions?.reduce((sum, t) => sum + Math.abs(t.amount), 0) || 0;
                setTotalSpentThisMonth(spent);

                // Calculate safe to spend
                const totalLocked = potsData?.reduce((sum, p) => sum + p.amount_locked, 0) || 0;
                const goalContributions = goalsData?.reduce((sum, g) => sum + g.current_amount, 0) || 0;
                const daysRemaining = Math.max(1, new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1);

                const income = profile?.monthly_income || 0;
                const safe = Math.max(0, (income - totalLocked - goalContributions - spent) / daysRemaining);
                setSafeToSpend(safe);

            } catch (error) {
                console.error('Error fetching chat context:', error);
            } finally {
                setLoading(false);
            }
        }

        fetchContext();
    }, [user]);

    return {
        safeToSpend,
        pots,
        goals,
        region,
        currencySymbol,
        currencyCode,
        monthlyIncome,
        totalSpentThisMonth,
        loading,
    };
}

export function buildSystemPrompt(context: ChatContext): string {
    const { safeToSpend, pots, goals, region, currencySymbol, monthlyIncome, totalSpentThisMonth } = context;

    const potsString = pots.length > 0
        ? pots.map(p => `${p.name} (${currencySymbol}${p.amount_locked.toFixed(2)})`).join(', ')
        : 'None';

    const goalsString = goals.length > 0
        ? goals.map(g => {
            const progress = g.target_amount > 0 ? Math.round((g.current_amount / g.target_amount) * 100) : 0;
            return `${g.name} (${progress}% of ${currencySymbol}${g.target_amount})`;
        }).join(', ')
        : 'None';

    return `[SYSTEM CONTEXT - DO NOT REFERENCE DIRECTLY]
Safe-to-Spend Today: ${currencySymbol}${safeToSpend.toFixed(2)}
Monthly Income: ${currencySymbol}${monthlyIncome.toFixed(2)}
Spent This Month: ${currencySymbol}${totalSpentThisMonth.toFixed(2)}
Pots: ${potsString}
Goals: ${goalsString}
Region: ${region || 'Not set'} | Currency: ${currencySymbol}

You are a Minimalist Financial Strategist called "Stash AI". Be direct, witty, and never use more words than necessary. Help the user manage their money wisely. Keep responses concise - aim for 2-3 sentences max unless they ask for detail.
[END CONTEXT]

`;
}
