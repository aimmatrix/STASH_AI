import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { getPayCycle } from '../utils/payCycle';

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
                // Fetch profile (includes pay cycle fields so safe-to-spend
                // spreads across the user's actual payday, not the calendar
                // month — see __tests__/payCycle.test.ts).
                const { data: profile } = await supabase
                    .from('profiles')
                    .select('monthly_income, region, currency_code, currency_symbol, pay_day, next_payday, working_days_only')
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

                // Fetch spending. We need both calendar-month (for AI context
                // like "you've spent X this month") AND pay-cycle (for the
                // safe-to-spend math, which must spread the remaining budget
                // across days-until-the-user's-next-payday).
                const now = new Date();
                const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
                const payCycle = getPayCycle(profile, now);
                const fetchFrom = new Date(
                    Math.min(startOfMonth.getTime(), payCycle.cycleStart.getTime())
                );

                const { data: transactions } = await supabase
                    .from('transactions')
                    .select('amount, created_at')
                    .eq('user_id', user.id)
                    .gte('created_at', fetchFrom.toISOString())
                    .lt('amount', 0); // Only spending (negative amounts)

                const monthSpent = (transactions || [])
                    .filter(t => new Date(t.created_at) >= startOfMonth)
                    .reduce((sum, t) => sum + Math.abs(t.amount), 0);
                const cycleSpent = (transactions || [])
                    .filter(t => new Date(t.created_at) >= payCycle.cycleStart)
                    .reduce((sum, t) => sum + Math.abs(t.amount), 0);
                setTotalSpentThisMonth(monthSpent);

                // Safe-to-spend uses pay-cycle days, not calendar-month days.
                // Bug-fix: previously divided by `lastDayOfMonth - today + 1`
                // which collapsed to /1 on the last day of the month.
                const totalLocked = potsData?.reduce((sum, p) => sum + p.amount_locked, 0) || 0;
                const goalContributions = goalsData?.reduce((sum, g) => sum + g.current_amount, 0) || 0;

                const income = profile?.monthly_income || 0;
                const safe = Math.max(
                    0,
                    (income - totalLocked - goalContributions - cycleSpent) / Math.max(1, payCycle.daysRemaining),
                );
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
