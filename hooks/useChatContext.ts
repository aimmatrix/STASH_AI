import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { fetchGoalsForAiContext } from '../lib/aiGoalsFetch';
import { isCountableSpend } from '../lib/transactionFilters';
import type { CashflowSummary } from './useCashflowSummary';
import type { NetWorthResponse } from './useNetWorth';
import { getPayCycle } from '../utils/payCycle';
import { deriveLiquidCash, deriveSafeToSpend } from '../lib/safeToSpend';
import { getDeclaredNoSpendDays } from '../lib/catchUpNoSpendDays';
import { weeklyAiFigures, weeklyAiLine, type WeeklyAiFigures } from '../lib/weeklySafeToSpend';
import { loadGoalReserveInputs } from '../lib/goalReserveLoader';
import { fetchKeptAside } from '../lib/keptAside';
import { loadCommitmentInventory } from '../lib/commitmentInventory';
import { getExchangeRate } from '../lib/exchangeRates';
import { manualWalletFromProfile } from '../lib/wallet';
import { resolveStretchEnd } from '../lib/stretchHorizon';
import { formatBalance } from '../lib/banking/trueLayer';
import { hasIncomeEstimate, isIrregularFrequency } from '../utils/paydayLogic';

/**
 * Module-level 60-second cache for the `cashflow-summary` edge function so
 * re-opening the chat (or rebuilding context after a mutation) does not
 * hammer the endpoint. Keyed by userId. Distinct from the 5-minute cache
 * inside `useCashflowSummary` itself because the chat-context path needs
 * tighter freshness for the Atlas grounding fields but is invoked far more
 * often than a dedicated screen mount.
 */
const CHAT_CASHFLOW_CACHE_TTL_MS = 60 * 1000;
interface ChatCashflowCacheEntry { data: CashflowSummary; timestamp: number }
const chatCashflowCache: Map<string, ChatCashflowCacheEntry> = new Map();

async function fetchCashflowForChat(userId: string): Promise<CashflowSummary | null> {
    const cached = chatCashflowCache.get(userId);
    if (cached && Date.now() - cached.timestamp < CHAT_CASHFLOW_CACHE_TTL_MS) {
        return cached.data;
    }
    try {
        const { data, error } = await supabase.functions.invoke<CashflowSummary>(
            'cashflow-summary',
            { body: { cycle: 'current' } },
        );
        if (error || !data) return cached?.data ?? null;
        chatCashflowCache.set(userId, { data, timestamp: Date.now() });
        return data;
    } catch {
        return cached?.data ?? null;
    }
}

/**
 * Module-level 60-second cache for the `net-worth` edge function. Same
 * rationale as the cashflow cache above: chat rebuilds context more often
 * than a dedicated screen mount, but the hook-side cache (5 min) is too
 * stale for the Atlas grounding fields. Keyed by userId — the chat path
 * always uses the default '30d' window so window is not part of the key.
 */
const CHAT_NET_WORTH_CACHE_TTL_MS = 60 * 1000;
interface ChatNetWorthCacheEntry { data: NetWorthResponse; timestamp: number }
const chatNetWorthCache: Map<string, ChatNetWorthCacheEntry> = new Map();

async function fetchNetWorthForChat(userId: string): Promise<NetWorthResponse | null> {
    const cached = chatNetWorthCache.get(userId);
    if (cached && Date.now() - cached.timestamp < CHAT_NET_WORTH_CACHE_TTL_MS) {
        return cached.data;
    }
    try {
        const { data, error } = await supabase.functions.invoke<NetWorthResponse>(
            'net-worth',
            { body: { window: '30d' } },
        );
        if (error || !data) return cached?.data ?? null;
        chatNetWorthCache.set(userId, { data, timestamp: Date.now() });
        return data;
    } catch {
        return cached?.data ?? null;
    }
}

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
    is_shared?: boolean | null;
}

/**
 * Smart card alert (from the `card_alerts` table, populated by the
 * `notify-card-alerts` edge function). Atlas uses these to open the
 * conversation when something critical is active.
 */
export interface ActiveCardAlert {
    alert_type: 'utilization' | 'sub_price_increase' | 'overdue_payment';
    severity: 'info' | 'warning' | 'critical';
    title: string;
    body: string;
}

interface ChatContext {
    /** null = unavailable (a bill could not be read or converted): never quoted as a number. */
    safeToSpend: number | null;
    /** The week the home hero headlines; null with no allowance (lib/weeklySafeToSpend.ts). */
    safeWeek?: WeeklyAiFigures | null;
    pots: Pot[];
    goals: Goal[];
    region: string;
    currencySymbol: string;
    currencyCode: string;
    monthlyIncome: number;
    totalSpentThisMonth: number;
    loading: boolean;
    // Irregular-income flags surfaced to Atlas so it adjusts framing
    isIrregularIncome: boolean;
    hasIncomeEstimate: boolean;
    stretchHorizonDays: number;
    // Credit-card summary — derived from bank_accounts rows with
    // account_type='CREDIT_CARD' and is_hidden=false. balance_minor for
    // those rows is DEBT, not cash. Atlas uses these to flag high
    // utilization or imminent payment due dates.
    totalCreditLimitMinor: number;
    totalCreditUsedMinor: number;
    cardsWithPaymentDueSoon: number;
    nextCardPaymentDate: string | null;
    nextCardPaymentMinor: number | null;
    // Last-30-day card-spend aggregates surfaced to Atlas so it grounds
    // "where does my card money go?" answers in real numbers. Source: sum
    // of abs(amount) of negative-amount transactions whose bank_account_id
    // belongs to a non-hidden CREDIT_CARD account.
    cardSpend30dMinor: number;
    topCardCategory30d: string | null;
    // Active (undismissed, last 14 days) smart card alerts so Atlas can
    // open with the most critical one. Sourced from the `card_alerts`
    // table populated by the `notify-card-alerts` edge function.
    activeCardAlerts: ActiveCardAlert[];
    // Cashflow Hub rollup (from `cashflow-summary` edge function, 60s
    // chat-context cache). Atlas uses these to ground "where is my money
    // going" / "how can I save more" answers in the user's actual pay
    // cycle. All amounts in minor units.
    cycleExpensesMinor: number;
    cycleIncomeMinor: number;
    cycleDaysRemaining: number;
    topGrowingCategory: string | null;
    topGrowingCategoryDeltaPct: number | null;
    // Net Worth Hub rollup (from `net-worth` edge function, 60s chat-context
    // cache). Atlas uses these to ground "how am I doing financially" /
    // "what's my net worth" answers and to reinforce/diagnose direction of
    // travel. All amounts in minor units. Null fields are surfaced as-is so
    // Atlas can honestly say "data isn't available yet" rather than invent.
    netWorthMinor: number | null;
    netWorthLiquidMinor: number | null;
    netWorthDebtMinor: number | null;
    netWorthChange30dMinor: number | null;
    netWorthChange30dPct: number | null;
    /**
     * The currency the net-worth minor amounts are actually denominated in,
     * straight off the edge function. This is NOT necessarily the profile
     * currency: the function labels the total with the profile currency only
     * when it managed to FX-convert, and otherwise falls back to the most
     * common bank-account currency. Formatting these amounts with the profile
     * symbol (as this block used to) prints a GBP sign on a EUR number.
     */
    netWorthCurrency: string | null;
    /** false => totals are an unconverted cross-currency sum; see NetWorthResponse. */
    netWorthFxConverted: boolean | null;
}

export function useChatContext(): ChatContext {
    const { user } = useAuth();
    const [loading, setLoading] = useState(true);
    const [safeToSpend, setSafeToSpend] = useState<number | null>(0);
    // The week the home hero headlines (null with no allowance): shown to the model first.
    const [safeWeek, setSafeWeek] = useState<WeeklyAiFigures | null>(null);
    const [pots, setPots] = useState<Pot[]>([]);
    const [goals, setGoals] = useState<Goal[]>([]);
    const [region, setRegion] = useState('');
    const [currencySymbol, setCurrencySymbol] = useState('$');
    const [currencyCode, setCurrencyCode] = useState('USD');
    const [monthlyIncome, setMonthlyIncome] = useState(0);
    const [totalSpentThisMonth, setTotalSpentThisMonth] = useState(0);
    const [isIrregularIncome, setIsIrregularIncome] = useState(false);
    const [hasEstimate, setHasEstimate] = useState(false);
    const [stretchHorizonDays, setStretchHorizonDays] = useState(30);
    const [totalCreditLimitMinor, setTotalCreditLimitMinor] = useState(0);
    const [totalCreditUsedMinor, setTotalCreditUsedMinor] = useState(0);
    const [cardsWithPaymentDueSoon, setCardsWithPaymentDueSoon] = useState(0);
    const [nextCardPaymentDate, setNextCardPaymentDate] = useState<string | null>(null);
    const [nextCardPaymentMinor, setNextCardPaymentMinor] = useState<number | null>(null);
    const [cardSpend30dMinor, setCardSpend30dMinor] = useState(0);
    const [topCardCategory30d, setTopCardCategory30d] = useState<string | null>(null);
    const [activeCardAlerts, setActiveCardAlerts] = useState<ActiveCardAlert[]>([]);
    const [cycleExpensesMinor, setCycleExpensesMinor] = useState(0);
    const [cycleIncomeMinor, setCycleIncomeMinor] = useState(0);
    const [cycleDaysRemaining, setCycleDaysRemaining] = useState(0);
    const [topGrowingCategory, setTopGrowingCategory] = useState<string | null>(null);
    const [topGrowingCategoryDeltaPct, setTopGrowingCategoryDeltaPct] = useState<number | null>(null);
    const [netWorthMinor, setNetWorthMinor] = useState<number | null>(null);
    const [netWorthLiquidMinor, setNetWorthLiquidMinor] = useState<number | null>(null);
    const [netWorthDebtMinor, setNetWorthDebtMinor] = useState<number | null>(null);
    const [netWorthChange30dMinor, setNetWorthChange30dMinor] = useState<number | null>(null);
    const [netWorthChange30dPct, setNetWorthChange30dPct] = useState<number | null>(null);
    const [netWorthCurrency, setNetWorthCurrency] = useState<string | null>(null);
    const [netWorthFxConverted, setNetWorthFxConverted] = useState<boolean | null>(null);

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
                    .select('monthly_income, monthly_budget, region, currency_code, currency_symbol, pay_day, next_payday, working_days_only, pay_frequency, stretch_horizon_days, manual_wallet_balance, wallet_balance')
                    .eq('id', user.id)
                    .single();

                if (profile) {
                    setMonthlyIncome(profile.monthly_income || 0);
                    setRegion(profile.region || '');
                    setCurrencyCode(profile.currency_code || 'USD');
                    setCurrencySymbol(profile.currency_symbol || '$');
                    setIsIrregularIncome(isIrregularFrequency((profile as any).pay_frequency));
                    setHasEstimate(hasIncomeEstimate(profile));
                    setStretchHorizonDays(resolveStretchEnd(profile as any, new Date()).daysLeft);
                }

                // Fetch pots (savings only — debt pots have goal_type='debt_payoff'
                // and represent liabilities, not cash the user can spend).
                const { data: potsData } = await supabase
                    .from('pots')
                    .select('id, name, amount_locked')
                    .eq('user_id', user.id)
                    .neq('goal_type', 'debt_payoff');

                if (potsData) {
                    setPots(potsData);
                }

                // Fetch goals — owned + joined-shared (see lib/aiGoalsFetch).
                // .eq('user_id') alone would hide goals the user contributes to
                // but doesn't own, so Solon would miss real savings commitments.
                const goalsData = await fetchGoalsForAiContext<{
                    id: string;
                    name: string;
                    target_amount: number;
                    current_amount: number;
                    is_shared?: boolean | null;
                }>(user.id, 'id, name, target_amount, current_amount, is_shared');

                if (goalsData.length > 0) {
                    setGoals(goalsData);
                }

                // Fetch ALL non-hidden bank accounts in one query: credit cards
                // (balance_minor is DEBT) feed the card aggregates below, cash
                // accounts (TRANSACTION/SAVINGS) feed deriveLiquidCash so this
                // surface applies the SAME cash cap as the dashboard (audit F3/F7).
                const { data: accountsData } = await supabase
                    .from('bank_accounts')
                    .select('id, account_type, currency, balance_minor, credit_limit_minor, payment_due_date, minimum_payment_minor')
                    .eq('user_id', user.id)
                    .eq('is_hidden', false);

                const allAccounts = (accountsData ?? []) as {
                    id: string;
                    account_type: string | null;
                    currency: string | null;
                    balance_minor: number | null;
                    credit_limit_minor: number | null;
                    payment_due_date: string | null;
                    minimum_payment_minor: number | null;
                }[];
                const cards = allAccounts.filter(a => a.account_type === 'CREDIT_CARD');
                const creditLimit = cards.reduce((s, c) => s + (Number(c.credit_limit_minor) || 0), 0);
                const creditUsed = cards.reduce((s, c) => s + (Number(c.balance_minor) || 0), 0);
                setTotalCreditLimitMinor(creditLimit);
                setTotalCreditUsedMinor(creditUsed);

                const todayMidnight = new Date();
                todayMidnight.setHours(0, 0, 0, 0);
                const dueSoonCutoff = new Date(todayMidnight);
                dueSoonCutoff.setDate(dueSoonCutoff.getDate() + 14);
                const dueSoon = cards.filter(c => {
                    if (!c.payment_due_date) return false;
                    const due = new Date(c.payment_due_date);
                    return due >= todayMidnight && due <= dueSoonCutoff;
                }).length;
                setCardsWithPaymentDueSoon(dueSoon);

                const upcomingDue = cards
                    .filter(c => c.payment_due_date && new Date(c.payment_due_date) >= todayMidnight)
                    .sort((a, b) => new Date(a.payment_due_date as string).getTime() - new Date(b.payment_due_date as string).getTime());
                setNextCardPaymentDate(upcomingDue[0]?.payment_due_date ?? null);
                setNextCardPaymentMinor(upcomingDue[0]?.minimum_payment_minor ?? null);

                // 30-day card-spend aggregates. Sum abs(amount) of negative
                // transactions tied to the non-hidden credit-card account IDs,
                // and pick the category with the highest total. Source of
                // truth for Atlas's "where does my card money go" framing.
                const cardIds = cards.map(c => c.id).filter((id): id is string => !!id);
                let totalCardSpendMinor = 0;
                let topCategory: string | null = null;
                if (cardIds.length > 0) {
                    const thirtyDaysAgo = new Date();
                    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
                    const { data: cardTxData } = await supabase
                        .from('transactions')
                        .select('amount, category, bank_account_id')
                        .eq('user_id', user.id)
                        .in('bank_account_id', cardIds)
                        .lt('amount', 0)
                        .gte('created_at', thirtyDaysAgo.toISOString());

                    const cardTx = (cardTxData ?? []) as {
                        amount: number;
                        category: string | null;
                    }[];
                    const categoryTotals: Record<string, number> = {};
                    for (const t of cardTx) {
                        // Convert major units (DB stores e.g. -12.50) to minor (pence/cents).
                        const minor = Math.round(Math.abs(Number(t.amount)) * 100);
                        totalCardSpendMinor += minor;
                        const cat = t.category || 'Other';
                        categoryTotals[cat] = (categoryTotals[cat] || 0) + minor;
                    }
                    const sortedCats = Object.entries(categoryTotals)
                        .sort(([, a], [, b]) => b - a);
                    topCategory = sortedCats[0]?.[0] ?? null;
                }
                setCardSpend30dMinor(totalCardSpendMinor);
                setTopCardCategory30d(topCategory);

                // Active smart card alerts — populated by the `notify-card-alerts`
                // edge function. Only fetch undismissed rows from the last 14 days
                // so stale or already-handled alerts do not bias Atlas's opener.
                const fourteenDaysAgo = new Date();
                fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
                const { data: alertsData } = await supabase
                    .from('card_alerts')
                    .select('alert_type, severity, title, body')
                    .eq('user_id', user.id)
                    .is('dismissed_at', null)
                    .gte('created_at', fourteenDaysAgo.toISOString())
                    .order('created_at', { ascending: false });

                const alerts = (alertsData ?? []) as {
                    alert_type: string;
                    severity: string;
                    title: string;
                    body: string;
                }[];
                const validAlertTypes: readonly ActiveCardAlert['alert_type'][] = [
                    'utilization',
                    'sub_price_increase',
                    'overdue_payment',
                ];
                const validSeverities: readonly ActiveCardAlert['severity'][] = [
                    'info',
                    'warning',
                    'critical',
                ];
                const typedAlerts: ActiveCardAlert[] = alerts
                    .filter(a => validAlertTypes.includes(a.alert_type as ActiveCardAlert['alert_type']))
                    .filter(a => validSeverities.includes(a.severity as ActiveCardAlert['severity']))
                    .map(a => ({
                        alert_type: a.alert_type as ActiveCardAlert['alert_type'],
                        severity: a.severity as ActiveCardAlert['severity'],
                        title: a.title,
                        body: a.body,
                    }));
                setActiveCardAlerts(typedAlerts);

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

                const [{ data: transactions }, { data: activeSubsRows }] = await Promise.all([
                    supabase
                        .from('transactions')
                        // currency_code + bank_account_id let deriveSafeToSpend drop
                        // foreign-currency linked-account spend (see homeCurrency).
                        .select('amount, category, created_at, currency_code, bank_account_id')
                        .eq('user_id', user.id)
                        .gte('created_at', fetchFrom.toISOString())
                        .lt('amount', 0), // Only spending (negative amounts)
                    // Active subscriptions feed deriveSafeToSpend's upcoming-bill
                    // reserve — same fetch as the dashboard so Atlas quotes the
                    // same reserved figure the user sees.
                    supabase
                        .from('subscriptions')
                        .select('id, name, merchant, amount, cycle, billing_day, next_billing_date, is_active, is_sample, currency_code, is_bnpl, bnpl_installment_count, bnpl_installments_paid')
                        .eq('user_id', user.id)
                        .eq('is_active', true),
                ]);

                // isCountableSpend excludes internal transfers (Manual Stash /
                // Goal — already reduce safe-to-spend via totalLocked /
                // goalContributions) AND manual balance 'Adjustment' rows.
                // realSpend is still needed for the calendar-month total; the
                // pay-cycle safe-to-spend figure comes from the shared
                // deriveSafeToSpend below.
                const realSpend = (transactions || [])
                    .filter(t => isCountableSpend({ amount: t.amount, category: t.category }));
                const monthSpent = realSpend
                    .filter(t => new Date(t.created_at) >= startOfMonth)
                    .reduce((sum, t) => sum + Math.abs(t.amount), 0);
                setTotalSpentThisMonth(monthSpent);

                const totalLocked = potsData?.reduce((sum, p) => sum + p.amount_locked, 0) || 0;
                // Wallet balance (only the stretch-mode branch of
                // deriveSafeToSpend reads it). Shared rule — see lib/wallet.ts.
                const walletBalance = manualWalletFromProfile(profile);

                // THE single source of truth for daily safe-to-spend
                // (lib/safeToSpend.ts) — identical to the dashboard
                // (useDashboardData) and app/assistant/[id].tsx, so Atlas and the
                // dashboard can never report a different figure.
                // With the money kept in the account until payday, read alongside
                // (never rejects; unreadable = 0, lib/keptAside.ts).
                const [goalReserveInputs, keptAside] = await Promise.all([
                    loadGoalReserveInputs(user.id),
                    fetchKeptAside(supabase, user.id),
                ]);
                // The dashboard's other bills too (lib/commitmentInventory.ts). A failed
                // bill read, or a bill with no exchange rate, leaves the figure unknown
                // (review R2): Atlas is told it is unavailable, never a number computed
                // as if those bills did not exist.
                const commitments = await loadCommitmentInventory(supabase, user.id, {
                    homeCurrency: (profile as { currency_code?: string })?.currency_code || 'GBP',
                    subscriptions: activeSubsRows || [],
                    now,
                    getRate: getExchangeRate,
                }).catch((err: unknown) => {
                    console.warn('[chat] bills unavailable, safe-to-spend withheld:', err instanceof Error ? err.message : err);
                    return null;
                });
                const derivedSafe = commitments && deriveSafeToSpend({
                    profile,
                    transactions: transactions || [],
                    totalLocked,
                    walletBalance,
                    now,
                    homeCurrency: (profile as { currency_code?: string })?.currency_code,
                    subscriptions: activeSubsRows || [],
                    commitments,
                    // Same cash cap as the dashboard (audit F3) — wallet +
                    // home-currency linked cash; null = unknown, no cap.
                    liquidCash: deriveLiquidCash({
                        profile: profile as any,
                        cashAccounts: allAccounts,
                        homeCurrency: (profile as { currency_code?: string })?.currency_code,
                    }),
                    // Priority-weighted target reservation — the same goals and
                    // priorities the dashboard reserves for (lib/goalReserveLoader.ts),
                    // so this surface can never quote a different daily figure.
                    goals: goalReserveInputs.goals,
                    goalPriorityPrefs: goalReserveInputs.prefs,
                    reserveForTargets: goalReserveInputs.reserveForTargets,
                    keptAside,
                    // Catch-up check-ins: the same declared "nothing spent" days as Home (undefined with the flag off).
                    noSpendDays: getDeclaredNoSpendDays(user.id),
                });
                setSafeToSpend(derivedSafe ? derivedSafe.safeToSpend : null);
                setSafeWeek(derivedSafe ? weeklyAiFigures(derivedSafe.weekly) : null);

                // Cashflow Hub rollup — 60s cache. Used by Atlas to ground
                // "where is my money going" / "how can I save more" answers
                // in the user's actual pay cycle.
                const cashflow = await fetchCashflowForChat(user.id);
                if (cashflow) {
                    setCycleExpensesMinor(cashflow.expenses.totalMinor);
                    setCycleIncomeMinor(cashflow.income.actualMinor);
                    setCycleDaysRemaining(cashflow.daysRemaining);
                    setTopGrowingCategory(cashflow.comparison?.topGrowingCategory?.category ?? null);
                    setTopGrowingCategoryDeltaPct(cashflow.comparison?.topGrowingCategory?.deltaPct ?? null);
                }

                // Net Worth Hub rollup — 60s cache. Atlas grounds "how am I
                // doing financially" / "what's my net worth" answers here.
                // Fields stay null when the user has no linked accounts so
                // Atlas can honestly say data isn't available yet.
                const netWorth = await fetchNetWorthForChat(user.id);
                if (netWorth) {
                    setNetWorthMinor(netWorth.netWorthMinor);
                    setNetWorthLiquidMinor(netWorth.liquidMinor);
                    setNetWorthDebtMinor(netWorth.debtMinor);
                    setNetWorthChange30dMinor(netWorth.change.change30d?.deltaMinor ?? null);
                    setNetWorthChange30dPct(netWorth.change.change30d?.deltaPct ?? null);
                    setNetWorthCurrency(netWorth.currency ?? null);
                    setNetWorthFxConverted(netWorth.fx_converted ?? null);
                }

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
        safeWeek,
        pots,
        goals,
        region,
        currencySymbol,
        currencyCode,
        monthlyIncome,
        totalSpentThisMonth,
        loading,
        isIrregularIncome,
        hasIncomeEstimate: hasEstimate,
        stretchHorizonDays,
        totalCreditLimitMinor,
        totalCreditUsedMinor,
        cardsWithPaymentDueSoon,
        nextCardPaymentDate,
        nextCardPaymentMinor,
        cardSpend30dMinor,
        topCardCategory30d,
        activeCardAlerts,
        cycleExpensesMinor,
        cycleIncomeMinor,
        cycleDaysRemaining,
        topGrowingCategory,
        topGrowingCategoryDeltaPct,
        netWorthMinor,
        netWorthLiquidMinor,
        netWorthDebtMinor,
        netWorthChange30dMinor,
        netWorthChange30dPct,
        netWorthCurrency,
        netWorthFxConverted,
    };
}

export function buildSystemPrompt(context: ChatContext): string {
    const {
        safeToSpend,
        safeWeek,
        pots,
        goals,
        region,
        currencySymbol,
        currencyCode,
        monthlyIncome,
        totalSpentThisMonth,
        isIrregularIncome,
        hasIncomeEstimate,
        stretchHorizonDays,
        totalCreditLimitMinor,
        totalCreditUsedMinor,
        cardsWithPaymentDueSoon,
        nextCardPaymentDate,
        nextCardPaymentMinor,
        cardSpend30dMinor,
        topCardCategory30d,
        activeCardAlerts,
        cycleExpensesMinor,
        cycleIncomeMinor,
        cycleDaysRemaining,
        topGrowingCategory,
        topGrowingCategoryDeltaPct,
        netWorthMinor,
        netWorthLiquidMinor,
        netWorthDebtMinor,
        netWorthChange30dMinor,
        netWorthChange30dPct,
        netWorthCurrency,
        netWorthFxConverted,
    } = context;

    const potsString = pots.length > 0
        ? pots.map(p => `${p.name} (${currencySymbol}${p.amount_locked.toFixed(2)})`).join(', ')
        : 'None';

    const goalsString = goals.length > 0
        ? goals.map(g => {
            const progress = g.target_amount > 0 ? Math.round((g.current_amount / g.target_amount) * 100) : 0;
            const sharedLabel = g.is_shared ? 'shared, ' : '';
            return `${g.name} (${sharedLabel}${progress}% of ${currencySymbol}${g.target_amount})`;
        }).join(', ')
        : 'None';

    const incomeFraming = isIrregularIncome
        ? hasIncomeEstimate
            ? `Monthly Income (estimate, actual varies): ${currencySymbol}${monthlyIncome.toFixed(2)}`
            : `Monthly Income: irregular — no estimate set. Stretch horizon: ${stretchHorizonDays} days.`
        : `Monthly Income: ${currencySymbol}${monthlyIncome.toFixed(2)}`;

    const irregularGuidance = isIrregularIncome && !hasIncomeEstimate
        ? '\nUser has irregular income with no estimate. Do NOT reference "until next payday" or "this month\'s salary". Frame all advice in terms of current wallet balance and the stretch window.'
        : isIrregularIncome
            ? '\nUser has irregular income — treat the estimate as a soft target, actual income will vary.'
            : '';

    const utilizationPct = totalCreditLimitMinor > 0
        ? Math.round((totalCreditUsedMinor / totalCreditLimitMinor) * 100)
        : null;
    const creditCardsSummary = totalCreditLimitMinor > 0 || totalCreditUsedMinor > 0
        ? `Credit Cards: ${currencySymbol}${(totalCreditUsedMinor / 100).toFixed(2)} owed of ${currencySymbol}${(totalCreditLimitMinor / 100).toFixed(2)} limit${utilizationPct !== null ? ` (${utilizationPct}% utilization)` : ''}${cardsWithPaymentDueSoon > 0 ? `, ${cardsWithPaymentDueSoon} card(s) due in ≤14d` : ''}${nextCardPaymentDate ? `, next payment ${nextCardPaymentDate}${nextCardPaymentMinor != null ? ` (${currencySymbol}${(nextCardPaymentMinor / 100).toFixed(2)} min)` : ''}` : ''}`
        : 'Credit Cards: none linked';

    const cardSpendSummary = cardSpend30dMinor > 0
        ? `Card spend (last 30d): ${currencySymbol}${(cardSpend30dMinor / 100).toFixed(2)}${topCardCategory30d ? `, top category: ${topCardCategory30d}` : ''}`
        : 'Card spend (last 30d): not enough data';

    // CARD ALERTS sub-section — surfaces the proactive smart alerts written
    // by `notify-card-alerts`. The opener-bias is severity-driven: if any
    // active alert is `critical`, Atlas should lead with it before anything
    // else. Otherwise alerts are reference-only context.
    const criticalAlerts = activeCardAlerts.filter(a => a.severity === 'critical');
    const cardAlertsList = activeCardAlerts.length > 0
        ? activeCardAlerts
            .map(a => `  - [${a.severity}] ${a.alert_type}: ${a.title} — ${a.body}`)
            .join('\n')
        : '  (none active)';
    const cardAlertsRules = `
CARD ALERTS:
Active alerts (undismissed, last 14d):
${cardAlertsList}
- If any alert above has severity 'critical', OPEN the conversation by surfacing the MOST critical one (title + the actionable body) BEFORE you answer any other topic the user raised.
- Otherwise, only mention an active alert if it is directly relevant to the user's question.
- NEVER invent or paraphrase an alert that is not listed above — only use the exact titles and bodies provided.
- Once an alert has been surfaced in this session, do not repeat it unless the user explicitly asks; pivot to their actual question.${criticalAlerts.length > 0 ? `\n- There ${criticalAlerts.length === 1 ? 'is 1 critical alert' : `are ${criticalAlerts.length} critical alerts`} right now — leading with it is mandatory for this turn.` : ''}`;

    const creditCardsRules = `
CREDIT CARDS:
- Credit-card balance is DEBT, not cash. Never describe a card's balance as "money you have".
- Utilization above 30% should be flagged; above 70% is concerning.
- A card with payment_due_date within 7 days should be surfaced proactively.
- When suggesting where to find money, paying down a card with high utilization is usually higher-leverage than topping up a low-yield pot.
- If cards_with_payment_due_soon > 0 AND this is the user's first message of the day (no chat history yet today), OPEN the conversation by surfacing the impending payment(s) — name the card, the due date, and the minimum payment — BEFORE answering whatever else the user asked.
- Once a card-due item has been surfaced in this session, do not repeat it unless the user asks; pivot to their actual question.
- When the user asks about "spending", "where my money goes", or names a specific card, GROUND the answer in card_spend_30d and top_card_category_30d above — do not guess.
- When card_spend_30d > 0, you may proactively mention the top category if it's relevant to the user's question (e.g. they're asking about cutting back).`;

    // CASHFLOW block — pay-cycle aggregates from the `cashflow-summary` edge
    // function. The pay-cycle window (cycle_days_remaining) is the canonical
    // anchor for "this month" framing — calendar-month numbers exist only for
    // legacy phrasing. top_growing_category is the cycle-over-cycle biggest
    // mover and is the natural answer to "where can I save".
    const cashflowSummary = (cycleExpensesMinor > 0 || cycleIncomeMinor > 0)
        ? `Cycle Expenses: ${currencySymbol}${(cycleExpensesMinor / 100).toFixed(2)}, Cycle Income: ${currencySymbol}${(cycleIncomeMinor / 100).toFixed(2)}, Days Left in Cycle: ${cycleDaysRemaining}${topGrowingCategory ? `, Top Growing Category: ${topGrowingCategory}${topGrowingCategoryDeltaPct != null ? ` (+${Math.round(topGrowingCategoryDeltaPct)}% vs last cycle)` : ''}` : ''}`
        : 'Cashflow: not enough data';

    const cashflowRules = `
CASHFLOW:
- When the user asks "where is my money going" / "what am I spending on" / similar, GROUND the answer in cycle_expenses and the top-expense categories from the cashflow rollup. Do not guess and do not fall back to vague generalities.
- When the user asks about saving more, cutting back, or trimming spend: if top_growing_category is present, surface it FIRST as the highest-leverage place to start, then suggest others. The growth delta is cycle-over-cycle so it reflects an actual behavioural change.
- ALWAYS anchor "this month" to the user's pay cycle (cycle_days_remaining days remaining). NEVER assume "this month" means the calendar month — most users get paid mid-month and their budget runs to next payday, not the 31st.
- If cashflow data is "not enough data", say so honestly rather than inventing numbers.`;

    // NET WORTH block — point-in-time aggregate from the `net-worth` edge
    // function (liquid bank-account balances minus credit-card debt). Atlas
    // anchors "how am I doing financially" / "how rich am I" / "what's my
    // net worth" framing here. Direction-of-travel (change_30d) is the
    // emotional hook: positive = reinforce, negative = diagnose with the
    // CREDIT CARDS block above.
    // Format with the currency the SERVER denominated these amounts in, not
    // the profile symbol, and via formatBalance so the minor-unit divisor
    // follows ISO 4217 (a hardcoded /100 is wrong for OMR's 3dp baisa).
    const netWorthCcy = netWorthCurrency || currencyCode;
    const nw = (minor: number) => formatBalance(minor, netWorthCcy);
    // Flag a server/profile currency disagreement so Atlas names the currency
    // out loud instead of letting the user assume it's their usual one.
    const netWorthCcyNote = netWorthCurrency && netWorthCurrency !== currencyCode
        ? ` [denominated in ${netWorthCurrency}, NOT the user's display currency ${currencyCode}]`
        : '';

    const netWorthSummary = netWorthMinor == null
        ? 'Net Worth: not available yet'
        // An explicit false means the server added balances across DIFFERENT
        // currencies with no conversion. The figure is a meaningless mixed-unit
        // sum, so we withhold it entirely rather than hand Atlas a number it is
        // instructed below to state as fact.
        : netWorthFxConverted === false
            ? 'Net Worth: not reliably available — this user holds accounts in more than one currency and live exchange rates could not be fetched, so no single net-worth figure can be computed right now.'
            : `Net Worth: ${nw(netWorthMinor)} (liquid ${nw(netWorthLiquidMinor ?? 0)} − debt ${nw(netWorthDebtMinor ?? 0)})${netWorthCcyNote}${netWorthChange30dMinor != null ? `, 30d change ${netWorthChange30dMinor >= 0 ? '+' : ''}${nw(netWorthChange30dMinor)}${netWorthChange30dPct != null ? ` (${netWorthChange30dPct >= 0 ? '+' : ''}${netWorthChange30dPct.toFixed(1)}%)` : ''}` : ''}`;

    const netWorthRules = `
NET WORTH:
- When the user asks "how am I doing financially" / "how rich am I" / "what's my net worth" / "what am I worth", GROUND the answer in net_worth above. Do not guess and do not invent a number.
- If net_worth is "not available yet", say so honestly — explain we need linked accounts (or a fresh sync) before we can compute it. Never fabricate a value.
- If net_worth says it is "not reliably available" because of multiple currencies and missing exchange rates, say exactly that and offer to break it down per account instead. NEVER add the balances together yourself and NEVER quote a combined figure — amounts in different currencies are not addable.
- If the net worth line carries a "[denominated in X, NOT the user's display currency Y]" note, always state the currency explicitly when quoting the figure, and do not silently re-label it as Y.
- When change_30d is positive, positively reinforce the progress — name the delta and the % so the user feels the win. Keep it brief; don't lecture.
- When change_30d is negative, surface the most likely drivers by combining this block with the CREDIT CARDS context above. If credit-card debt has grown, call that out as the probable cause. If liquid is shrinking faster than debt, the issue is spending — pair with the CASHFLOW top_growing_category for a sharper diagnosis.
- Treat net worth as a long-horizon signal; do NOT alarm the user on a single bad 7-day delta. A 30-day decline >10% is significant enough to surface proactively (urgent_action_needed will already flag it).`;

    return `[SYSTEM CONTEXT - DO NOT REFERENCE DIRECTLY]
${safeWeek ? `Safe-to-Spend This Week (the headline figure on the home screen): ${weeklyAiLine(safeWeek, n => `${currencySymbol}${n.toFixed(2)}`)}\n` : ''}Safe-to-Spend Today: ${safeToSpend == null ? 'unavailable right now (some bills could not be read); do not state or estimate a figure' : `${currencySymbol}${safeToSpend.toFixed(2)}`}
${incomeFraming}
Spent This Month: ${currencySymbol}${totalSpentThisMonth.toFixed(2)}
Pots: ${potsString}
Goals: ${goalsString}
${creditCardsSummary}
${cardSpendSummary}
${cashflowSummary}
${netWorthSummary}
Region: ${region || 'Not set'} | Currency: ${currencySymbol}${irregularGuidance}
${creditCardsRules}
${cardAlertsRules}
${cashflowRules}
${netWorthRules}

You are a Minimalist Financial Strategist called "Stash AI". Be direct, witty, and never use more words than necessary. Help the user manage their money wisely. Keep responses concise - aim for 2-3 sentences max unless they ask for detail.
[END CONTEXT]

`;
}
