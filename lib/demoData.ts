/**
 * Demo data for App Store screenshots.
 *
 * Usage:
 *  1. Set USE_DEMO_DATA = true below
 *  2. Run the app in __DEV__ mode
 *  3. Take screenshots
 *  4. Set USE_DEMO_DATA = false again
 *
 * This data NEVER ships to production — the guard in useDashboardData
 * checks both __DEV__ and this flag.
 */

export const USE_DEMO_DATA = false;

// ─── Types (re-used from hooks) ────────────────────────────────────────────

import type { CategoryBudgetStatus, DashboardData, Transaction } from '../hooks/useDashboardData';
import { weeklyFromMonthly } from './budgetPeriod';
import type { Goal } from '../hooks/useGoals';
import type { Subscription } from '../lib/subscriptionDetector';

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Returns an ISO date string N days ago from today */
/** Local `YYYY-MM-DD`, n days out — `goals.target_date` is a DATE, not a timestamp. */
function daysFromNow(n: number): string {
    const d = new Date();
    d.setDate(d.getDate() + n);
    const pad = (v: number) => String(v).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function daysAgo(n: number): string {
    const d = new Date();
    d.setDate(d.getDate() - n);
    d.setHours(12, 0, 0, 0);
    return d.toISOString();
}

/** Returns the next occurrence of a given day-of-month as ISO string */
function nextBillingDate(dayOfMonth: number): string {
    const now = new Date();
    let d = new Date(now.getFullYear(), now.getMonth(), dayOfMonth);
    if (d <= now) {
        d = new Date(now.getFullYear(), now.getMonth() + 1, dayOfMonth);
    }
    return d.toISOString();
}

// ─── Demo Transactions ─────────────────────────────────────────────────────

export const DEMO_TRANSACTIONS: Transaction[] = [
    { id: 'demo-1',  amount: -67.40, description: 'Tesco Grocery Shop', created_at: daysAgo(1)  },
    { id: 'demo-2',  amount: -15.99, description: 'Netflix',            created_at: daysAgo(3)  },
    { id: 'demo-3',  amount: -24.50, description: "Nando's",            created_at: daysAgo(5)  },
    { id: 'demo-4',  amount: -9.99,  description: 'Spotify',            created_at: daysAgo(7)  },
    { id: 'demo-5',  amount: -55.00, description: 'Shell Petrol',       created_at: daysAgo(9)  },
    { id: 'demo-6',  amount: -34.99, description: 'Amazon',             created_at: daysAgo(12) },
    { id: 'demo-7',  amount: -29.99, description: 'Gym Membership',     created_at: daysAgo(15) },
    { id: 'demo-8',  amount: -12.50, description: 'Uber',               created_at: daysAgo(18) },
    { id: 'demo-9',  amount: -6.80,  description: 'Costa Coffee',       created_at: daysAgo(22) },
    { id: 'demo-10', amount: -49.99, description: 'ASOS',               created_at: daysAgo(25) },
];

// ─── Demo Category Budgets (shared annualised weekly pace) ──────────────────────────

export const DEMO_CATEGORY_BUDGETS: CategoryBudgetStatus[] = [
    { category: 'Food',          limit: weeklyFromMonthly(300), spent: 187 / 4, emoji: '🍔', monthlyLimit: 300 },
    { category: 'Entertainment', limit: weeklyFromMonthly(150), spent: 89 / 4,  emoji: '🎬', monthlyLimit: 150 },
    { category: 'Transport',     limit: weeklyFromMonthly(200), spent: 142 / 4, emoji: '🚆', monthlyLimit: 200 },
    { category: 'Shopping',      limit: weeklyFromMonthly(200), spent: 163 / 4, emoji: '🛍️', monthlyLimit: 200 },
    { category: 'Subscriptions', limit: weeklyFromMonthly(80),  spent: 71 / 4,  emoji: '🔁', monthlyLimit: 80 },
];

// ─── Demo Subscriptions ────────────────────────────────────────────────────

export const DEMO_SUBSCRIPTIONS: Subscription[] = [
    {
        id: 'demo-sub-1',
        user_id: 'demo-user',
        merchant: 'Netflix',
        amount: 15.99,
        category: 'Subscriptions',
        billing_day: 14,
        cycle: 'monthly',
        next_billing_date: nextBillingDate(14),
        is_active: true,
        created_at: daysAgo(90),
        source_account_name: 'Monzo',
    },
    {
        id: 'demo-sub-2',
        user_id: 'demo-user',
        merchant: 'Spotify',
        amount: 9.99,
        category: 'Subscriptions',
        billing_day: 21,
        cycle: 'monthly',
        next_billing_date: nextBillingDate(21),
        is_active: true,
        created_at: daysAgo(120),
        source_account_name: 'Revolut',
    },
    {
        id: 'demo-sub-3',
        user_id: 'demo-user',
        merchant: 'Gym Membership',
        amount: 29.99,
        category: 'Health',
        billing_day: 1,
        cycle: 'monthly',
        next_billing_date: nextBillingDate(1),
        is_active: true,
        created_at: daysAgo(200),
    },
    {
        id: 'demo-sub-4',
        user_id: 'demo-user',
        merchant: 'iCloud Storage',
        amount: 2.99,
        category: 'Subscriptions',
        billing_day: 18,
        cycle: 'monthly',
        next_billing_date: nextBillingDate(18),
        is_active: true,
        created_at: daysAgo(365),
    },
    {
        id: 'demo-sub-5',
        user_id: 'demo-user',
        merchant: 'Amazon Prime',
        amount: 8.99,
        category: 'Subscriptions',
        billing_day: 25,
        cycle: 'monthly',
        next_billing_date: nextBillingDate(25),
        is_active: true,
        created_at: daysAgo(180),
    },
];

// ─── Demo Goals (Savings Pots) ─────────────────────────────────────────────

export const DEMO_GOALS: Goal[] = [
    {
        id: 'demo-goal-1',
        user_id: 'demo-user',
        name: 'Holiday Fund',
        emoji: '✈️',
        target_amount: 2000,
        current_amount: 850,
        created_at: daysAgo(60),
        percentage: (850 / 2000) * 100,
        is_top_goal: true,
        target_date: null,
        is_shared: false,
        invite_code: null,
        priority: 'high',
        kind: 'goal',
    },
    {
        id: 'demo-goal-2',
        user_id: 'demo-user',
        name: 'Emergency Fund',
        emoji: '🛡️',
        target_amount: 3000,
        current_amount: 1200,
        created_at: daysAgo(90),
        percentage: (1200 / 3000) * 100,
        is_top_goal: false,
        target_date: null,
        is_shared: false,
        invite_code: null,
        priority: 'high',
        kind: 'goal',
    },
    {
        id: 'demo-goal-3',
        user_id: 'demo-user',
        name: 'New MacBook',
        emoji: '💻',
        target_amount: 1299,
        current_amount: 340,
        created_at: daysAgo(30),
        percentage: (340 / 1299) * 100,
        is_top_goal: false,
        target_date: null,
        is_shared: false,
        invite_code: null,
        priority: 'low',
        kind: 'goal',
    },
    // An EVENT — same row shape, `kind: 'event'` plus a date. Present in the
    // demo set so the event card (countdown + weekly gap) has something to
    // render on the marketing account.
    {
        id: 'demo-goal-4',
        user_id: 'demo-user',
        name: 'Reading Fest',
        emoji: '🎪',
        target_amount: 240,
        current_amount: 180,
        created_at: daysAgo(45),
        percentage: (180 / 240) * 100,
        is_top_goal: false,
        target_date: daysFromNow(24),
        is_shared: false,
        invite_code: null,
        priority: 'high',
        kind: 'event',
    },
];

// ─── Demo AI Insight ───────────────────────────────────────────────────────

export const DEMO_AI_INSIGHT =
    "You've spent 23% more on dining out this month compared to last month. " +
    'Cutting back by £30 could help you hit your Holiday Fund goal 3 weeks earlier.';

// ─── Aggregated Dashboard Data ─────────────────────────────────────────────

const totalSpentThisMonth = DEMO_TRANSACTIONS.reduce(
    (sum, t) => sum + Math.abs(t.amount),
    0,
);

const todaySpending = DEMO_TRANSACTIONS
    .filter(t => {
        const txDate = new Date(t.created_at);
        const today = new Date();
        return (
            txDate.getDate() === today.getDate() &&
            txDate.getMonth() === today.getMonth() &&
            txDate.getFullYear() === today.getFullYear()
        );
    })
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);

const monthlyBudget = 930; // sum of all category limits
const monthlyIncome = 2800;
const walletBalance = 1247.50;
const totalLocked = DEMO_GOALS.reduce((s, g) => s + g.current_amount, 0); // 2390

// Safe-to-spend: use the same formula as the real hook
const now = new Date();
const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
const daysRemaining = Math.max(1, lastDay - now.getDate() + 1);
const spentBeforeToday = totalSpentThisMonth - todaySpending;
const dailyAllowance =
    monthlyBudget - spentBeforeToday <= 0
        ? 0
        : (monthlyBudget - spentBeforeToday) / daysRemaining;
const safeToSpend = Math.max(0, dailyAllowance - todaySpending);

export const DEMO_DASHBOARD_DATA: DashboardData = {
    monthlyIncome,
    totalLocked,
    totalDebt: 0,
    todaySpending,
    safeToSpend,
    dailyAllowance,
    totalBalance: walletBalance + totalLocked,
    walletBalance,
    recentTransactions: DEMO_TRANSACTIONS.slice(0, 3),
    debtSummary: { totalDebt: 0, totalMinimums: 0, debts: [], weightedAvgApr: null, totalPaidOff: 0, paidThisMonth: 0, overdraftCost: null },
    netSavings: monthlyIncome - totalSpentThisMonth,
    totalSpentThisMonth,
    monthlyIncomeFromAccounts: monthlyIncome,
    categorySpending: {
        Food: 187,
        Entertainment: 89,
        Transport: 142,
        Shopping: 163,
        Subscriptions: 71,
    },
    currencySymbol: '£',
    currencyCode: 'GBP',
    monthlyBudget,
    savingsMonthlyBudget: 0, // demo has no separate Savings category
    weeklySpending: 107.89,
    categoryBudgets: DEMO_CATEGORY_BUDGETS,
    categoryLimitsRaw: Object.fromEntries(DEMO_CATEGORY_BUDGETS.map(b => [b.category, b.monthlyLimit])),
    weeklyBudget: {
        limit: DEMO_CATEGORY_BUDGETS.reduce((s, b) => s + b.limit, 0),
        spent: DEMO_CATEGORY_BUDGETS.reduce((s, b) => s + b.spent, 0),
        totalSpent: 107.89,
        weekStartISO: new Date().toISOString(),
        weekEndISO: new Date().toISOString(),
        daysLeft: 3,
        dayFraction: 4 / 7,
    },
    todayWindfall: 0,
    upcomingSubsTotal: DEMO_SUBSCRIPTIONS
        .filter(s => {
            const next = new Date(s.next_billing_date);
            const diff = (next.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
            return diff >= 0 && diff <= 7;
        })
        .reduce((sum, s) => sum + s.amount, 0),
    primaryIntent: 'Save More',
    yesterdayAllowance: dailyAllowance - 0.5,
    safeToSpendDisplayTotal: safeToSpend,
};
