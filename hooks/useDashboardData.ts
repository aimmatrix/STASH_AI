import AsyncStorage from '@react-native-async-storage/async-storage';
import { getDeclaredNoSpendDays } from '../lib/catchUpNoSpendDays';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORY_EMOJIS } from '../constants/Categories';
import { currencyMinorUnitFactor } from '../constants/Currencies';
import { useExchangeRates } from '../lib/currencyAggregation';
import { setWidgetBillsUnresolved, writeWidgetSnapshot } from '../lib/widgetSnapshot';
import { signOutEpoch } from '../lib/signOutEpoch';
import { computeBankNetWorth, type BankNetWorthRow } from '../lib/bankNetWorth';
import { getExchangeRate, hydrateRateCache, peekRates } from '../lib/exchangeRates';
import { canonicalizeBudgetCategory, canonicalizeTransactionCategory, isSavingsCategory, splitBudgetBySpendable } from '../lib/budgetCategories';
import { getWeekWindow, weeklyFromMonthly } from '../lib/budgetPeriod';
import { DEMO_DASHBOARD_DATA, USE_DEMO_DATA } from '../lib/demoData';
import { formatIncomeCadenceLine } from '../lib/incomeCadence';
import { scheduleBankTransactionNotification, scheduleBudgetWarning } from '../lib/notificationService';
import { AppState, DeviceEventEmitter } from 'react-native';
import {
    DASHBOARD_INVALIDATE_EVENT,
    OFFLINE_QUEUE_CHANGED_EVENT,
} from '../lib/offlineEvents';
import {
    applyOfflineQueueOverlay,
    type OfflineOverlayServerTxn,
} from '../lib/offlineOverlay';
import { cacheDashboardData, getCachedDashboardData, getQueue } from '../lib/offlineQueue';
import { rememberHomeAllowance } from '../lib/homeAllowanceMemo';
import { snapshotPredatesPlanChange } from '../lib/planChangedMarker';
import { getUpcomingSubscriptionTotal } from '../lib/subscriptionDetector';
import { supabase } from '../lib/supabase';
import { orderByTransactionDate } from '../lib/activityFilter';
import { isCountableIncome, isCountableSpend, isForeignLinkedTxn } from '../lib/transactionFilters';
import { getPayCycle } from '../utils/payCycle';
import { resolveStretchEnd, stretchDateKey } from '../lib/stretchHorizon';
import { budgetWarningsToSend } from '../lib/moneyStretch/evaluate';
import { BILL_LIKE_CATEGORIES } from '../lib/billLikeCategories';
import { isIrregularFrequency } from '../utils/paydayLogic';
import { fetchLastCreditedPayday, withLastCreditedPayday } from '../lib/lastCreditedPayday';
import { deriveLiquidCash, deriveSafeToSpend, engineSubscriptionsFilter, hasLiveLinkedCash, type SafeToSpendInputs } from '../lib/safeToSpend';
import { buildSafeToSpendBreakdown, heroZeroState, type HeroZeroState, type SafeToSpendBreakdown } from '../lib/safeToSpendBreakdown';
import { deriveYesterday, lastWeekStartDay, ordinaryDayAllowance, weekStartDayOf, yesterdayAllowanceFrom } from '../lib/safeToSpendTrend';
import { loadWeekTotals, recordedWeekTotal, rememberWeekTotal, saveWeekTotals } from '../lib/weekAllowanceRecord';
import { isSameLocalDay, msUntilNextLocalMidnight } from '../lib/localDay';
import { loadGoalReserveInputs } from '../lib/goalReserveLoader';
import { fetchPlanHistoryTransactions, loadLastWeekResult, resolveWalletKnown } from '../lib/safeToSpendInputs';
import { fetchKeptAside } from '../lib/keptAside';
import { CommitmentSourcesReadError, fetchCommitmentSources, isUnresolvedCommitmentError, loadCommitmentInventory } from '../lib/commitmentInventory';
import { clearBillsUnresolved, getBillsUnresolvedAt, recordBillsUnresolved, snapshotPredatesBillsUnresolved } from '../lib/billsUnresolvedMarker';
import { loadActiveSpendPlans } from '../lib/spendPlansLoader';
import {
    buildPlanState,
    plannedDaysFromRows,
    type PlanState,
    type SpendPlanRow,
} from '../lib/spendPlans';
import { withoutGoalReserve, type GoalReserveResult } from '../lib/goalReserve';
import { summarizeOverdrafts, type OverdraftCostSummary } from '../lib/overdraftCost';
import { manualWalletFromProfile } from '../lib/wallet';
import { accountPageFigure, accountPageStandsAlone, disambiguateAccountLabels, MAIN_ACCOUNT_PAGE_ID, totalPageNaming, weekSpendByAccount, widgetAccountPages, withMainAccountPage } from '../lib/accountPagerPages';
import { getWalletDisplayName, loadWalletName } from '../lib/walletName';
import { useInstanceTopic } from '../lib/realtimeTopic';
import { weekDaysElapsed, weekWindow, type LastWeekResult, type WeeklySafeToSpend } from '../lib/weeklySafeToSpend';

export interface DashboardData {
    monthlyIncome: number;
    totalLocked: number;
    totalDebt: number;
    todaySpending: number;
    safeToSpend: number;
    /** Today's FULL daily allowance before today's spending — what the
     *  safe-to-spend ring drains against. Equals safeToSpend + todaySpending
     *  unless the day is overspent (then safeToSpend floors at 0). */
    dailyAllowance: number;
    totalBalance: number;
    walletBalance: number;
    recentTransactions: Transaction[];
    debtSummary: DebtSummary;
    // Monthly Review data
    netSavings: number;
    totalSpentThisMonth: number;
    /**
     * Actual income for the current calendar month, summed from positive
     * transactions across ALL connected accounts (bank-imported + manual),
     * excluding internal pot/goal transfers and wallet adjustments.
     * Used by Monthly Review so the report reflects real cross-account
     * income instead of the static profile.monthly_income estimate.
     * Zero when no income transactions exist this month.
     */
    monthlyIncomeFromAccounts: number;
    categorySpending: Record<string, number>;
    // Currency
    currencySymbol: string;
    currencyCode: string; // Added currencyCode
    monthlyBudget: number;
    /** Money allocated to the Savings category (monthly). Shown alongside the
     *  spendable monthly_budget, never folded into it. */
    savingsMonthlyBudget: number;
    weeklySpending: number;
    categoryBudgets: CategoryBudgetStatus[];
    /**
     * Raw canonical monthly-limit map straight from category_budgets
     * (canonicalized, unfiltered) — INCLUDES Savings and zero-limit rows,
     * unlike categoryBudgets above which drops both for weekly-card display.
     * Use this (not categoryBudgets) as buildRestructureProposal's
     * currentBudgets input, or the proposal's Savings line always reads as
     * a full delta and the rebalance card never stops re-warranting.
     */
    categoryLimitsRaw: Record<string, number>;
    weeklyBudget: WeeklyBudgetSummary;
    // Windfall
    todayWindfall: number;
    upcomingSubsTotal: number;
    primaryIntent: string;
    /** Yesterday's daily allowance derived like-for-like (lib/safeToSpendTrend.ts);
     *  undefined = no honest comparison (stretch mode, new pay cycle). */
    yesterdayAllowance?: number;
    /** TODAY's side of that comparison: what an ordinary (unplanned) day reads, with
     *  planned days taken out of the picture (lib/safeToSpendTrend.ts
     *  ordinaryDayAllowance). `yesterdayAllowance` is plan-neutral the same way, so a
     *  plan never fakes a trend. Absent on cached snapshots predating plans (the hero
     *  then compares its own daily figure, as it always did). */
    trendAllowance?: number;
    /** Lines behind today's allowance + why the hero reads zero (audit B6).
     *  Absent on cached snapshots predating it and on demo data. */
    allowanceDetail?: AllowanceDetail;
    /** Set when this snapshot came from the offline cache and was written on a
     *  PREVIOUS local day: its safe-to-spend belongs to yesterday, so the hero
     *  must not present it as today's figure (audit B8c). */
    heroStale?: boolean;
    /** When the fetch behind this snapshot STARTED (ms). Rides into the offline cache so a
     *  restored snapshot can be compared with the last plan change on this device
     *  (lib/planChangedMarker); absent on snapshots cached before it existed. */
    computedAt?: number;
    payCycleDaysRemaining?: number;
    /** Tomorrow's per-day allowance if nothing else moves today (null when
     *  tomorrow starts a new pay cycle) — the overspent-day hero note reads
     *  this. Straight passthrough from deriveSafeToSpend. */
    projectedTomorrowAllowance?: number | null;
    /** The same allowance over the rest of the calendar week — the hero's headline
     *  (lib/weeklySafeToSpend.ts). Absent on snapshots cached before it existed:
     *  the hero then falls back to the daily figure. */
    weekly?: WeeklySafeToSpend;
    /** First day of a week only: how last week ended (lib/weeklySafeToSpend.ts lastWeekResult).
     *  null/absent every other day, and on snapshots cached before it existed. */
    lastWeek?: LastWeekResult | null;
    /** The wallet's (no bank account) countable spend since Monday, before today and
     *  today. A plan account's week is built from it (lib/weeklySafeToSpend.planWeekFigure).
     *  Absent on snapshots cached before it existed: Home then keeps the plan's daily figure. */
    mainWeekSpend?: { before: number; today: number };
    /** Derived credit utilization — dashboard chip uses when limits exist */
    creditSummary?: CreditSummary;
    // Irregular-income mode (freelancers / students with no estimate)
    isStretchMode?: boolean;
    stretchHorizonDays?: number;
    /** Stretch mode: the day the next money arrives ('YYYY-MM-DD'), or null on the legacy rolling horizon. */
    stretchEndDate?: string | null;
    /** Stretch mode with no usable future next_payday: the hero asks for a date. */
    stretchNeedsDate?: boolean;
    /** What the Money Stretch offer (hooks/useMoneyStretchOffer.ts) reads, taken from the SAME
     *  engine run as the hero so the sheet's numbers cannot disagree with it. Absent on
     *  snapshots cached before 5 Nov 2026 and on demo data: the offer then stays quiet. */
    moneyStretch?: MoneyStretchSnapshot;
    /** How much / how often money arrives — dashboard hero subtitle. */
    incomeCadenceLabel?: string | null;
    // Credit-card summary derived from bank_accounts (account_type='CREDIT_CARD').
    // balance_minor for cards is DEBT (positive = owed), NOT cash.
    // Exposed for a future widget — no UI yet.
    // Safe-to-spend horizontal pager (Total + per bank_accounts row).
    safeToSpendPages?: SafeToSpendPagerPage[];
    /** Budget-based daily safe-to-spend, independent of the account pages. */
    safeToSpendDisplayTotal: number;
    /** Committed subscription/BNPL charges due before payday (stretch: within
     *  the horizon) already reserved out of safeToSpend/dailyAllowance.
     *  Optional: absent on pre-existing cached snapshots and demo data. */
    upcomingBillsReserve?: number;
    /** Per-goal daily reservation detail from deriveSafeToSpend. Optional:
     *  absent on cached snapshots predating this field. */
    goalReserve?: GoalReserveResult;
    /** Every ACTIVE `spend_plans` row from the last 40 days (raw, any currency).
     *  Absent on cached snapshots predating plans and on demo data; [] = none (or the
     *  table does not exist yet). Any other failed read fails CLOSED: the fetch throws. */
    spendPlans?: SpendPlanRow[];
    /** The latest active comeback (the tracker), or null. May already be finished:
     *  read `planDetail.comebackProgress.finished`. */
    activeComeback?: SpendPlanRow | null;
    /** The active big day dated YESTERDAY, or null (the morning-after line). */
    yesterdayBigDay?: SpendPlanRow | null;
    /** What the plan UI needs, derived once from the engine result (lib/spendPlans.ts
     *  buildPlanState): today's / the coming plans, the plan-less number, the comeback
     *  offer (with its tip), the comeback's replay and yesterday's outcome. */
    planDetail?: PlanDetail;
}

/**
 * The Money Stretch offer flag, read lazily: lib/featureFlags imports expo-constants, which the
 * dashboard hook's many unit suites cannot load. A read that fails is "off", the generic push.
 */
function moneyStretchOfferOn(): boolean {
    try {
        return (require('../lib/featureFlags') as typeof import('../lib/featureFlags')).isMoneyStretchOfferEnabled();
    } catch {
        return false;
    }
}

/** The engine figures the Money Stretch offer needs, all from deriveSafeToSpend's result. */
export interface MoneyStretchSnapshot {
    /** Start-of-day spendable cash (result.startOfDayLiquid); null = the cash position is unknown. */
    cash: number | null;
    /** The bills the figure already reserves, soonest first: due day 'YYYY-MM-DD'. */
    bills: { name: string; due: string; amount: number }[];
    keptAside: number;
    /** Today's countable spend from LINKED accounts (home currency): already out of a synced balance, so the
     *  Runway (which takes all of today's spend off its pot) must have it added back. 0 = none. */
    linkedSpendToday: number;
    /** The most the user's budget allows per day (monthly budget x 12 / 365: the hero's own ceiling); null = no budget. */
    budgetPerDay: number | null;
    /** A stretch hero's daily goal hold; the offer sheet takes the same amount off. 0 otherwise. */
    goalHoldPerDay: number;
    /** The day new money lands: a stretch user's saved date, a salaried user's next payday; null = unknown. */
    nextMoneyDate: string | null;
    /** Visible home-currency current accounts, for the balance-freshness check. */
    accounts: { isManual: boolean; connectionId: string | null; lastBalanceAt: string | null }[];
}

/** buildPlanState minus the raw rows, which ride on DashboardData itself. */
export type PlanDetail = Omit<PlanState, 'rows' | 'activeComeback' | 'yesterdayBigDay'>;

/**
 * A cached snapshot restored after a failed refresh is only "current" if this device
 * has not changed a plan since it was computed, and no refresh has since found required
 * bills it could not read or convert (`billsUnresolvedAt`, lib/billsUnresolvedMarker).
 * Otherwise it is applied heroStale ("Allowance unavailable"; a pull to refresh or the
 * next refetch recovers): showing an allowance that ignores the plan the user just saved,
 * or a bill it never reserved, as if it were current, is worse than showing none. With
 * neither marker it is returned untouched.
 */
async function flagIfAllowanceOutdated(
    cached: DashboardData,
    userId: string | null | undefined,
    billsUnresolvedAt: number | null,
): Promise<DashboardData> {
    if (cached.heroStale) return cached;
    if (snapshotPredatesBillsUnresolved(cached.computedAt, billsUnresolvedAt)) return { ...cached, heroStale: true };
    return (await snapshotPredatesPlanChange(userId, cached.computedAt)) ? { ...cached, heroStale: true } : cached;
}

export interface AllowanceDetail {
    breakdown: SafeToSpendBreakdown;
    /** Why the hero reads £0.00 — null for a normal positive figure. */
    zero: HeroZeroState | null;
    /** The kept-aside amount and how much of it the cash after bills covers (null =
     *  cash unknown). Absent on snapshots cached before 3 Nov 2026 (read as 0). */
    keptAside?: number;
    keptAsideCovered?: number | null;
}

export interface SafeToSpendPagerPage {
    id: string;
    label: string;
    amount: number;
    /** 'total' = the home-currency budget page; 'account' = a linked account. */
    kind: 'total' | 'account';
    /** ISO 4217 the `amount` is denominated in (home currency for the total). */
    currency: string;
    accountType?: 'CREDIT_CARD' | 'TRANSACTION' | 'SAVINGS';
    /** Signed raw balance / available-credit in major units (account pages). */
    balanceMajor?: number;
    /** True when the account's own balance is below zero (overdrawn / over limit). */
    isNegativeBalance?: boolean;
    /** Days the balance (or, on a budget total, the budget) is spread over. */
    spreadDays?: number;
    /** Total page only: which limit set the figure (budget pace or cash pace). */
    basis?: 'budget' | 'cash';
    /** Bank-native pots folded under this current account (same-connection
     *  SAVINGS sub-accounts, e.g. Monzo pots) — rendered as a quiet
     *  "+£X set aside in N pots" line, never as their own pages. */
    potsNote?: { amount: number; count: number; currency: string };
    /** Current accounts (and the main account): this account's countable spend this
     *  week before today and today, in its own currency, and how many days of the week
     *  are gone. They size the account's weekly allowance (lib/weeklySafeToSpend.ts
     *  accountWeekFigure). Absent on a snapshot cached before 2026-10-06. */
    weekSpentBefore?: number;
    weekSpentToday?: number;
    weekElapsed?: number;
    /** @deprecated no longer populated — kept for back-compat. */
    sublabel?: string;
}

export interface DebtRow {
    id: string;
    name: string;
    balance: number;        // major units, remaining principal (pots.amount_locked)
    interestRate: number;   // annual % e.g. 23.49
    minimumPayment: number; // major units
    strategy: 'avalanche' | 'snowball';
}

export interface DebtSummary {
    totalDebt: number;          // major units, sum of all debt balances
    totalMinimums: number;      // major units, sum of monthly minimum payments
    debts: DebtRow[];           // sorted by user's per-debt strategy preference
    weightedAvgApr: number | null; // balance-weighted average APR, null when no debt
    /**
     * All-time total the user has paid down through the app, major units.
     *
     * Derived from `transactions` rows with category='Debt Payment' — the ones
     * `lib/debtPayments.ts` writes on every payment. There is NO original-balance
     * column on debt pots (`amount_locked` only ever holds what's still owed) and
     * cleared debts are DELETED, so payment history is the only record of progress
     * that exists. A user who logged debts elsewhere and never paid through Stash
     * correctly reads 0.
     */
    totalPaidOff: number;
    /** Slice of totalPaidOff falling in the current calendar month, major units. */
    paidThisMonth: number;
    /**
     * What being overdrawn costs per month, derived from `bank_accounts`
     * (balance_minor < 0 + the account's `apr`, an EAR). Null when no visible
     * account is overdrawn.
     *
     * NOT part of totalDebt/totalMinimums: an overdraft is not a debt pot, and
     * folding it into those figures would double-count against a user who also
     * tracks the overdraft as a pot. It is surfaced as its own quiet row.
     * Minor units — see lib/overdraftCost.ts (the rest of DebtSummary is major).
     */
    overdraftCost: OverdraftCostSummary | null;
}

export interface CreditSummary {
    totalLimit: number;        // major units (e.g. pounds), summed across non-hidden cards
    totalUsed: number;         // major units, summed balance_minor across non-hidden cards
    utilization: number | null; // 0..1, or null when totalLimit is 0
    nextDueDate: string | null; // ISO date of earliest non-null payment_due_date
    nextDueMinor: number | null; // minimum_payment_minor of that earliest card (minor units)
    overdueCount: number;       // count of cards whose payment_due_date is in the past
    // 30-day top-spend category across credit cards. Sum of abs(amount) of
    // negative-amount transactions on non-hidden CREDIT_CARD bank_account_ids,
    // grouped by category. Drives the dashboard insight chip and Atlas grounding.
    topCategory30d: string | null;
    topCategorySpendMinor: number | null;
}

/** Categories paid once a month; budget warnings pace them by month, not week. */
const MONTHLY_BILL_CATEGORIES: ReadonlySet<string> = BILL_LIKE_CATEGORIES;

export interface CategoryBudgetStatus {
    category: string;
    limit: number; // Weekly limit
    spent: number; // Weekly spent
    emoji: string;
    monthlyLimit: number; // Source monthly limit (for context / edit round-trips)
}

/** Whole-week budget context for the dashboard's Weekly Budgets card. */
export interface WeeklyBudgetSummary {
    /** Sum of all budgeted categories' weekly limits. */
    limit: number;
    /** This week's spend across budgeted categories. */
    spent: number;
    /** This week's spend across EVERY category (budgeted or not). */
    totalSpent: number;
    weekStartISO: string;
    weekEndISO: string;
    /** Whole days left after today (0–6). */
    daysLeft: number;
    /** Fraction of the week elapsed by end of today (pace marker). */
    dayFraction: number;
}

export interface Transaction {
    id: string;
    amount: number;
    description: string;
    created_at: string;
    is_one_off?: boolean;
    /** Friendly bank account label when transaction is tied to bank_accounts */
    bankAccountLabel?: string | null;
    /** 'expense' | 'income' | 'transfer' (balance check-ins and pot moves are transfers). */
    type?: string | null;
    /** 'manual' or 'statement_import' (balance-neutral history). */
    source?: string | null;
}

const IS_DEMO = __DEV__ && USE_DEMO_DATA;

/** Focus refetches skip the query batch when data is fresher than this. */
export const DASHBOARD_FRESHNESS_MS = 90_000;

/**
 * Is the last fetch still good? Fresh = inside the freshness window AND on the
 * SAME local day: the safe-to-spend figure rolls at local midnight, so a fetch
 * from 23:59 must not count as "fresh" at 00:00:30 (audit B8). Exported for tests.
 */
export function isDashboardFresh(
    lastFetchedAt: number | null | undefined,
    now: number = Date.now(),
    freshnessMs: number = DASHBOARD_FRESHNESS_MS,
): boolean {
    if (lastFetchedAt == null) return false;
    if (!isSameLocalDay(lastFetchedAt, now)) return false;
    return now - lastFetchedAt < freshnessMs;
}

/** Slack after local midnight before the day-roll refetch fires. */
export const MIDNIGHT_REFETCH_SLACK_MS = 2_000;

/**
 * Hard ceiling on a single dashboard fetch. supabase-js RPCs carry NO timeout of
 * their own, so without this a hung socket keeps the single-flight lock (and, on
 * a user pull, the RefreshControl spinner) forever. On expiry the fetch is
 * abandoned — the catch below serves the last cached snapshot — and any late
 * reply from the abandoned pass is discarded by its stale fetch generation.
 */
export const DASHBOARD_FETCH_TIMEOUT_MS = 20_000;

/**
 * Who asked for a fetch — this decides which spinner (if any) it may drive.
 *
 *  'initial'    first mount: owns `loading`.
 *  'refresh'    a USER pull-to-refresh: owns `refreshing`, i.e. the native
 *               UIRefreshControl.
 *  'background' realtime/focus/invalidate-driven: owns NOTHING and must stay
 *               invisible. Letting these drive `refreshing` was the bug — see
 *               the note on fetchData below.
 */
export type DashboardFetchReason = 'initial' | 'refresh' | 'background';

/**
 * Upper bound on follow-up passes queued by requests that land mid-flight. A
 * bank sync can emit realtime events for the whole duration of the fetch it
 * triggered, so without a cap the chain could renew itself indefinitely.
 */
export const MAX_COALESCED_RERUNS = 2;

/** Thrown when a fetch blows DASHBOARD_FETCH_TIMEOUT_MS. */
export class DashboardFetchTimeoutError extends Error {
    constructor() {
        super('Dashboard fetch timed out');
        this.name = 'DashboardFetchTimeoutError';
    }
}

export type TransactionChangeHandler = (payload: {
    eventType: string;
    new?: Record<string, unknown>;
    old?: Record<string, unknown>;
}) => void;

// Currency-aware net-worth aggregation lives in lib/bankNetWorth.ts (pure,
// unit-tested there). Re-exported so type references via this hook still resolve.
export { computeBankNetWorth } from '../lib/bankNetWorth';
export type { BankNetWorthRow, BankNetWorthResult } from '../lib/bankNetWorth';

export function useDashboardData() {
    const [data, setData] = useState<DashboardData | null>(IS_DEMO ? DEMO_DASHBOARD_DATA : null);
    const [loading, setLoading] = useState(!IS_DEMO);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // Inputs for the async, currency-aware net-worth recompute. Set on every
    // successful fetch. `nonBankMajor` is the currency-agnostic part of net
    // worth (wallet + savings pots − tracked debts); `rows` are the bank
    // balances that must be FX-converted into `base` once rates resolve. Null
    // until the first fetch (and in demo mode, where it stays null).
    const [fxNetWorth, setFxNetWorth] = useState<{
        rows: BankNetWorthRow[];
        base: string;
        nonBankMajor: number;
    } | null>(null);
    // Keep the user's current currency symbol available to the real-time
    // transaction-notification listener, which fires outside fetchData scope.
    // Default '$' is only used until the first successful profile fetch.
    const currencySymbolRef = useRef<string>('$');
    const lastFetchedAtRef = useRef<number | null>(null);
    // The last engine inputs, kept out of the cached snapshot (they are not plain JSON
    // and are only needed live): the kept-aside editor previews its new week with them.
    const stsInputsRef = useRef<SafeToSpendInputs | null>(null);
    const transactionListenersRef = useRef(new Set<TransactionChangeHandler>());
    /** Last server/cache snapshot WITHOUT offline overlay — re-apply from here. */
    const baseDataRef = useRef<DashboardData | null>(IS_DEMO ? DEMO_DASHBOARD_DATA : null);
    const baseServerTxnsRef = useRef<OfflineOverlayServerTxn[] | undefined>(undefined);
    const currentUserIdRef = useRef<string | null>(null);
    // ── Single-flight refetch coordination ──────────────────────────────────
    // Before this, every caller (pull-to-refresh, the realtime `transactions` /
    // `bank_accounts` listener, focus, currency-conversion, offline-flush) ran
    // its OWN concurrent fetchData, and every one of them drove the single
    // `refreshing` boolean. A measured 8 pull-to-refreshes produced 20
    // overlapping fetches, 24 realtime wakeups, 15 simultaneous in-flight
    // operations and 18 refreshing true/false transitions — the native
    // UIRefreshControl was begun/ended 18 times while the ScrollView's
    // contentInset was still animating, which wedges the inset and reads to the
    // user as a frozen dashboard.
    //
    // Now: at most ONE fetch runs at a time; overlapping callers join it, and a
    // single follow-up pass is queued if fresh data was asked for mid-flight.
    /** The fetch currently in flight, or null. Joined by overlapping callers. */
    const inFlightFetchRef = useRef<Promise<void> | null>(null);
    /** A forced fetch arrived mid-flight — run exactly one more pass after. */
    const rerunRequestedRef = useRef(false);
    /** A user pull owns the spinner until the whole chain (incl. rerun) drains. */
    const userRefreshActiveRef = useRef(false);
    /** Bumped per fetch so a late reply from an abandoned pass can't publish. */
    const fetchGenerationRef = useRef(0);
    /** Invalidates stale queue reads whenever a newer overlay/base wins. */
    const overlayGenerationRef = useRef(0);
    const overlayMountedRef = useRef(true);
    /**
     * Last bank net (liquid − credit debt, base MAJOR) computed with REAL FX
     * rates for every foreign bucket. Held so a refetch that lands before rates
     * resolve can reuse it instead of republishing the par-blended approximation
     * — that republish was the visible "Total Balance" flash: an accurate figure
     * was overwritten by a 1:1 blend and corrected a render later.
     */
    const lastExactBankNetRef = useRef<number | null>(null);
    /**
     * The last pass for this user failed because required bills could not be read or
     * converted (lib/commitmentInventory isUnresolvedCommitmentError), at `at`. Every
     * snapshot computed before then is applied heroStale, whichever path restores or
     * keeps it. Mirrored to lib/billsUnresolvedMarker for the next launch; only a
     * successful pass (every bill resolved) clears it.
     */
    const billsUnresolvedRef = useRef<{ userId: string; at: number } | null>(null);
    const billsUnresolvedAtFor = useCallback(async (userId: string | null | undefined): Promise<number | null> => {
        if (!userId) return null;
        const inMemory = billsUnresolvedRef.current;
        if (inMemory?.userId === userId) return inMemory.at;
        return getBillsUnresolvedAt(userId);
    }, []);

    const replaceBaseSnapshot = useCallback((
        next: DashboardData,
        serverTxns?: OfflineOverlayServerTxn[],
    ) => {
        baseDataRef.current = next;
        baseServerTxnsRef.current = serverTxns;
        overlayGenerationRef.current += 1;
    }, []);

    const updateBaseSnapshot = useCallback((next: DashboardData) => {
        baseDataRef.current = next;
        overlayGenerationRef.current += 1;
    }, []);

    const applyLatestBaseOverlay = useCallback(
        async () => {
            const generation = ++overlayGenerationRef.current;
            const queue = await getQueue();
            if (
                !overlayMountedRef.current ||
                generation !== overlayGenerationRef.current
            ) {
                return;
            }

            // Read refs only after the await: a newer fetch may have replaced
            // either the base snapshot or authenticated user in the meantime.
            const base = baseDataRef.current;
            const userId = currentUserIdRef.current;
            const serverTxns = baseServerTxnsRef.current;
            if (!base || !userId) return;
            setData(
                applyOfflineQueueOverlay(base, queue, {
                    userId,
                    serverTxns,
                }),
            );
        },
        [],
    );

    /**
     * A refetch failed or hung (error / 20 s hard timeout / 15 s guard) and we keep the
     * snapshot we already hold. Two reasons it may no longer be today's number, either of
     * which flags it heroStale (the hero then says "Allowance unavailable"; the next
     * refetch or a pull to refresh recovers it):
     *  - it is from a PREVIOUS local day: an app left open across midnight, or a
     *    background-alive app opened offline the next morning. Its "left today" is
     *    yesterday's (audit 2026-09-29). The last SUCCESSFUL fetch's stamp is the truth
     *    here, not the AsyncStorage cache timestamp: that cache is dropped after 4h and
     *    would report "nothing to flag" exactly when the data is oldest.
     *  - this device changed a plan AFTER the snapshot was computed (lib/planChangedMarker,
     *    compared with its computedAt): the snapshot ignores the plan the user just saved,
     *    same day, no error. The same rule the restored cache gets (flagIfAllowanceOutdated).
     *  - a refresh since it was computed found required bills it could not read or convert
     *    (billsUnresolvedRef): the snapshot reserves nothing for them (review R2).
     * Any successful pass replaces the snapshot with an unflagged one.
     */
    const markHeroStaleIfNewDay = useCallback(async () => {
        const base = baseDataRef.current;
        const userId = currentUserIdRef.current;
        if (!base) {
            // Nothing on screen to flag (a relaunch with no cache whose pass hung), but the
            // widget may still hold a figure from before those bills went unresolved (review R2).
            // Re-checked after the read: a complete pass that landed meanwhile has a snapshot
            // and already released the hold, which must not come back after it.
            if (userId && (await billsUnresolvedAtFor(userId)) != null && currentUserIdRef.current === userId
                && !baseDataRef.current) {
                setWidgetBillsUnresolved(userId, true);
            }
            return;
        }
        if (base.heroStale) return;
        const lastGood = lastFetchedAtRef.current;
        let stale = lastGood != null && !isSameLocalDay(lastGood, Date.now());
        if (!stale) stale = snapshotPredatesBillsUnresolved(base.computedAt, await billsUnresolvedAtFor(userId));
        if (!stale) stale = await snapshotPredatesPlanChange(userId, base.computedAt);
        // Re-read after the await: a pass that landed meanwhile replaced the base (and is current),
        // and a different account must never inherit the flag.
        if (!stale || baseDataRef.current !== base || currentUserIdRef.current !== userId) return;
        baseDataRef.current = { ...base, heroStale: true };
        overlayGenerationRef.current += 1;
        await applyLatestBaseOverlay();
    }, [applyLatestBaseOverlay, billsUnresolvedAtFor]);

    useEffect(() => {
        overlayMountedRef.current = true;
        return () => {
            overlayMountedRef.current = false;
            overlayGenerationRef.current += 1;
        };
    }, []);

    /**
     * One pass of the dashboard query batch. NEVER call directly — go through
     * `fetchData`, which serialises passes and owns the spinners.
     */
    const runFetch = useCallback(async (reason: DashboardFetchReason) => {
        // A fresh network fetch supersedes any queue-overlay read already waiting
        // on AsyncStorage.
        overlayGenerationRef.current += 1;
        const generation = ++fetchGenerationRef.current;
        /** False once a newer pass has started — stale replies must not publish. */
        const isCurrent = () => overlayMountedRef.current && generation === fetchGenerationRef.current;
        // Taken before the session read (lib/signOutEpoch). The pass knows its account only
        // from that read, so once a sign-out has wiped the widget, the offline cache and the
        // bills markers, nothing this pass read may be written back to them, even while Home
        // is still mounted. The next pass reads the new session and the new epoch.
        const epochAtStart = signOutEpoch();
        const signedOutSinceStart = () => signOutEpoch() !== epochAtStart;
        let fetchSettled = false;
        let fetchUserId: string | null = null;

        // Only the first mount drives `loading`; only a user pull drives
        // `refreshing` (set by fetchData, cleared when the chain drains).
        // 'background' passes are deliberately silent.
        if (reason === 'initial') {
            setLoading(true);
        }

        setError(null);

        // 15-second guard — if the fetch hangs, fall back to cache and stop the
        // spinner. The hard DASHBOARD_FETCH_TIMEOUT_MS race below is what
        // actually abandons the fetch and frees the single-flight lock.
        const timeoutId = setTimeout(() => {
            if (fetchSettled || !isCurrent()) return;
            // UI recovery must not depend on AsyncStorage answering.
            setLoading(false);
            setError(baseDataRef.current ? null : 'Data is taking too long to load. Pull down to refresh.');
            // No usable cache → the snapshot we hold may be yesterday's.
            // The cache is per account: only THIS user's own snapshot comes back (lib/dashboardCache).
            const guardUserId = currentUserIdRef.current;
            void getCachedDashboardData(guardUserId).then(async (cached) => {
                if (fetchSettled || !isCurrent()) return;
                if (cached && guardUserId && currentUserIdRef.current === guardUserId) {
                    const restored = await flagIfAllowanceOutdated(cached, guardUserId, await billsUnresolvedAtFor(guardUserId));
                    if (fetchSettled || !isCurrent() || currentUserIdRef.current !== guardUserId) return;
                    replaceBaseSnapshot(restored);
                    await applyLatestBaseOverlay();
                    if (!fetchSettled && isCurrent()) setError(null);
                } else {
                    await markHeroStaleIfNewDay();
                }
            }).catch(() => {
                if (!fetchSettled && isCurrent()) void markHeroStaleIfNewDay();
            });
        }, 15000);

        try {
            // getSession() reads the cached session (no network round-trip), unlike
            // getUser() which validates the token against the auth server. We only need
            // user.id to scope queries; auth is already validated app-wide by AuthContext.
            const { data: { session } } = await supabase.auth.getSession();
            if (!isCurrent()) return;
            const user = session?.user;

            if (!user) {
                currentUserIdRef.current = null;
                baseDataRef.current = null;
                baseServerTxnsRef.current = undefined;
                overlayGenerationRef.current += 1;
                lastExactBankNetRef.current = null;
                setLoading(false);
                return;
            }
            if (currentUserIdRef.current !== user.id) {
                currentUserIdRef.current = user.id;
                baseDataRef.current = null;
                baseServerTxnsRef.current = undefined;
                lastFetchedAtRef.current = null;
                overlayGenerationRef.current += 1;
                // Another user's bank net must never leak into this total.
                lastExactBankNetRef.current = null;
            }
            fetchUserId = user.id;

            // Cache-first paint. A cold start used to show the skeleton until the
            // whole query batch landed (3–4 serial round trips), and only read this
            // account's saved snapshot after a failure or the 15s guard. Paint it now
            // and let this pass replace it silently. The same guards as the 15s path
            // apply, and a fresher snapshot that lands first always wins.
            if (reason === 'initial' && !baseDataRef.current) {
                const cacheUserId = user.id;
                const stillWanted = () => !fetchSettled && isCurrent() && !signedOutSinceStart()
                    && currentUserIdRef.current === cacheUserId && !baseDataRef.current;
                void (async () => {
                    try {
                        const cached = await getCachedDashboardData(cacheUserId);
                        if (!cached || !stillWanted()) return;
                        const restored = await flagIfAllowanceOutdated(cached, cacheUserId, await billsUnresolvedAtFor(cacheUserId));
                        if (!stillWanted()) return;
                        replaceBaseSnapshot(restored);
                        await applyLatestBaseOverlay();
                        if (!fetchSettled && isCurrent()) setLoading(false);
                    } catch {
                        // The network pass is still running; it owns the outcome.
                    }
                })();
            }

            const now = new Date();
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
            const thirtyDaysAgoISO = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

            // profiles.last_credited_payday is read with its OWN tiny query, never
            // added to the select list below: on a database that predates the
            // migration a missing column would fail the full select and push every
            // user onto the degraded fallback (no pay_day / next_payday / working
            // days = wrong pay cycles). It never rejects: any error is "no marker".
            const creditedMarkerPromise = fetchLastCreditedPayday(supabase, user.id);
            // Money kept in the account until payday. Never rejects: unreadable = 0.
            const keptAsidePromise = fetchKeptAside(supabase, user.id);
            // Every bill table besides subscriptions (obligations, standalone legacy
            // recurring payments, planned expenses + pot balances), read with the
            // other queries and awaited where the engine inputs are built. Same
            // loader as lib/safeToSpendInputs.ts, so every surface reserves the
            // same bills. A failed read rejects there (fail closed); the no-op
            // catch only stops an earlier failure leaving it unhandled.
            const commitmentSourcesPromise = fetchCommitmentSources(supabase, user.id);
            commitmentSourcesPromise.catch(() => undefined);

            // Profile fetch runs concurrently with profile-independent queries.
            const profilePromise = (async () => {
                try {
                    const { data: profileRow, error } = await supabase
                        .from('profiles')
                        .select('monthly_income, income_amount, currency_symbol, currency_code, monthly_budget, next_payday, last_income_processed_at, pay_day, working_days_only, primary_intent, manual_wallet_balance, wallet_balance, pay_frequency, stretch_horizon_days')
                        .eq('id', user.id)
                        .single();
                    if (error) throw error;
                    // Merge only into the FULL row: the degraded fallback carries no
                    // pay_day, so a marker judged against a default pay day is noise.
                    return withLastCreditedPayday(profileRow, await creditedMarkerPromise);
                } catch (fullError) {
                    if (__DEV__) console.log('DEBUG: Full profile fetch failed, trying fallback:', fullError);
                    const { data: fallbackData } = await supabase
                        .from('profiles')
                        .select('monthly_income, currency_symbol, currency_code, monthly_budget, manual_wallet_balance, wallet_balance, pay_frequency')
                        .eq('id', user.id)
                        .single();
                    return fallbackData;
                }
            })();

            const independentPromise = Promise.all([
                supabase.from('category_budgets').select('category_name, monthly_limit').eq('user_id', user.id),
                supabase.from('pots').select('id, name, amount_locked, goal_type, interest_rate, minimum_payment, strategy').eq('user_id', user.id),
                // No user_id filter: the goals_select RLS policy already scopes this to
                // goals you own OR shared goals you're a member of. Filtering on user_id
                // here would drop shared goals you helped fund — so a shared goal's
                // contributions would never count toward the dashboard's total.
                supabase.from('goals').select('current_amount'),
                getUpcomingSubscriptionTotal(7).catch((err: unknown) => {
                    if (__DEV__) console.log('[Dashboard] Subscription fetch skipped:', err);
                    return 0;
                }),
                supabase
                    .from('bank_accounts')
                    .select(
                        'id, account_type, balance_minor, currency, available_credit_minor, credit_limit_minor, payment_due_date, minimum_payment_minor, account_name, card_name, is_manual, is_hidden, overdraft_minor, apr, connection_id, last_balance_at',
                    )
                    .eq('user_id', user.id)
                    .eq('is_hidden', false),
                supabase
                    .from('transactions')
                    .select(
                        'id, amount, merchant, description, created_at, recorded_at, category, is_one_off, bank_account_id, type, source',
                    )
                    .eq('user_id', user.id)
                    .order('created_at', { ascending: false })
                    .order('recorded_at', { ascending: false })
                    .order('id', { ascending: false })
                    .limit(12),
                supabase
                    .from('transactions')
                    .select('amount, category, bank_account_id')
                    .eq('user_id', user.id)
                    .lt('amount', 0)
                    .gte('created_at', thirtyDaysAgoISO),
                // Active subscriptions feed deriveSafeToSpend's upcoming-bill
                // reserve (charges due before payday come off the top). Same
                // fetch in useChatContext / assistant / loadSpendContext so
                // every surface reserves identically.
                supabase
                    .from('subscriptions')
                    .select('id, name, merchant, amount, cycle, billing_day, next_billing_date, is_active, is_sample, currency_code, is_bnpl, bnpl_installment_count, bnpl_installments_paid')
                    .eq('user_id', user.id)
                    // Active rows PLUS a BNPL plan that just finished (audit B5):
                    // billing flips it inactive before its final charge posts.
                    // Same filter string as lib/safeToSpendInputs.ts. Display
                    // consumers below must drop the inactive ones again.
                    .or(engineSubscriptionsFilter(now)),
                // Goals + the viewer's shared-goal priorities feed the
                // priority-weighted target reservation (lib/goalReserve.ts).
                // Shared via loadGoalReserveInputs so the dashboard, Atlas and
                // Solon can never reserve for different targets.
                loadGoalReserveInputs(user.id),
                // Every debt payment ever logged, for the debt tile's progress
                // bar. UNBOUNDED BY DATE ON PURPOSE: this is a cumulative
                // "paid off so far" figure, and cleared debt pots are deleted,
                // so a windowed fetch would silently reset a user's progress to
                // zero. Row count is inherently small (one per manual payment)
                // and the projection is two columns wide.
                supabase
                    .from('transactions')
                    .select('amount, created_at')
                    .eq('user_id', user.id)
                    .eq('category', 'Debt Payment'),
                // Planned days + the comeback (2026-10-01). Same function lib/
                // safeToSpendInputs.ts calls, so both read the same rows. A missing
                // table = no plans; any other failure REJECTS here, like the strict
                // reads around it (a plan ahead that read as "none" would overstate an
                // ordinary day), and lands in the catch below (last good snapshot).
                loadActiveSpendPlans(supabase, user.id, now),
            ] as const);

            const [profile, independentResults] = await Promise.all([profilePromise, independentPromise]);

            if (__DEV__) console.log('DEBUG: Dashboard profile loaded:', !!profile);

            let currencySymbol = '$';
            const monthlyIncome = Number((profile as any)?.monthly_income) || 0;
            currencySymbol = (profile as any)?.currency_symbol || '$';
            currencySymbolRef.current = currencySymbol;
            const currencyCode = (profile as any)?.currency_code || 'USD';
            // RAW home currency (undefined when the profile has none) — used only
            // as the exclusion key for foreign linked-account rows in the
            // home-currency spend/income aggregates below. Kept separate from the
            // 'USD'-defaulted `currencyCode` (which is for display) and passed
            // identically to deriveSafeToSpend + every tile, so the hero, the
            // spend tiles, and the Atlas/Solon builders never disagree.
            const homeCurrency: string | null = (profile as any)?.currency_code || null;
            if (__DEV__) console.log(`[DashboardData] Fetched currency: ${currencyCode} (${currencySymbol})`);
            const monthlyBudget = Number((profile as any)?.monthly_budget) || 0;
            const primaryIntent = (profile as any)?.primary_intent || 'General';

            // Reading the dashboard must never rewrite a balance. Zero is a valid
            // user-entered balance, and transaction history is not an opening balance.
            const walletBalance = manualWalletFromProfile(profile);

            const payCycle = getPayCycle(profile, now);
            // Include the Monday-based week window's start too — for month-start
            // and irregular-frequency (synthetic-cycle) users, the week can begin
            // before both startOfMonth and cycleStart, and without this the fetch
            // silently drops the first few days of weekly spend from every weekly
            // aggregate below (weeklySpending, weeklyCategorySpending, pace bar).
            const weekWindowStart = getWeekWindow(now, 1).start;
            const transactionStart = new Date(
                Math.min(startOfMonth.getTime(), payCycle.cycleStart.getTime(), weekWindowStart.getTime())
            ).toISOString();

            const [
                { data: categoryBudgetsData },
                { data: potsData, error: potsError },
                { data: goalsData },
                upcomingSubsTotal,
                { data: bankAccountsRaw, error: bankError },
                { data: recentFeedRows },
                { data: cardTx30dRaw },
                { data: activeSubsRaw, error: subsError },
                goalReserveInputs,
                { data: debtPaymentTxRaw },
                spendPlanRows,
            ] = independentResults;

            const { data: transactions, error: txError } = await supabase
                .from('transactions')
                .select('*, is_one_off')
                .eq('user_id', user.id)
                .gte('created_at', transactionStart)
                .order('created_at', { ascending: false });

            // FAIL CLOSED on the safe-to-spend-critical inputs (audit F8): a
            // failed read must not silently become a zero input — zero
            // transactions reads as "nothing spent" and zero subscriptions as
            // "no bills", both of which OVERSTATE what's safe. Throwing routes
            // to the catch below, which serves the last complete cached
            // snapshot instead of a fresh-but-wrong one. (profile falls back to
            // a second, narrower fetch above; both failing lands here too.)
            if (!profile) throw new Error('profile fetch failed');
            if (txError) throw txError;
            if (potsError) throw potsError;
            // A failed bills read is a bill the figure cannot cover: tagged, so a restored or
            // kept snapshot is applied heroStale (isUnresolvedCommitmentError, review R2).
            if (subsError) throw new CommitmentSourcesReadError('subscriptions', subsError.message);
            if (bankError) throw bankError;

            type BankRowLite = {
                id: string;
                account_type: string;
                balance_minor: number | null;
                currency: string | null;
                available_credit_minor: number | null;
                credit_limit_minor: number | null;
                payment_due_date: string | null;
                minimum_payment_minor: number | null;
                account_name: string | null;
                card_name: string | null;
                is_manual: boolean | null;
                is_hidden: boolean | null;
                /** Agreed overdraft limit, minor units (TRANSACTION accounts). */
                overdraft_minor: number | null;
                /** Overdraft EAR %, e.g. 39.9. Null until the user sets one. */
                apr: number | null;
                /** Provider connection — groups pot-like SAVINGS sub-accounts
                 *  under their current-account sibling. Null for manual rows. */
                connection_id: string | null;
                /** When the provider last confirmed balance_minor (staleness
                 *  signal — fetched now, policy TBD). */
                last_balance_at: string | null;
            };

            const bankRows = (bankAccountsRaw ?? []) as BankRowLite[];

            // Fold rows onto canonical categories: legacy AI budgets wrote
            // freeform names ("Rent/Mortgage") that can never match transaction
            // categories — without folding, those chips show 0 spent forever.
            const categoryLimits: Record<string, number> = {};
            if (categoryBudgetsData) {
                categoryBudgetsData.forEach((item: any) => {
                    const canon = canonicalizeBudgetCategory(item.category_name);
                    categoryLimits[canon] = (categoryLimits[canon] || 0) + (Number(item.monthly_limit) || 0);
                });
            }

            // Split pots into savings vs debt. amount_locked on a debt pot is
            // a LIABILITY (remaining principal owed), not cash — never sum it
            // into totalLocked (which feeds net worth, safe-to-spend, and the
            // "Locked in Pots" tile).
            const allPots = (potsData ?? []) as Array<{
                id: string;
                name: string | null;
                amount_locked: number | string | null;
                goal_type: string | null;
                interest_rate: number | string | null;
                minimum_payment: number | string | null;
                strategy: 'avalanche' | 'snowball' | null;
            }>;
            const savingsPots = allPots.filter(p => p.goal_type !== 'debt_payoff');
            const debtPots = allPots.filter(p => p.goal_type === 'debt_payoff');

            const totalLocked = savingsPots.reduce((sum, pot) => sum + Number(pot.amount_locked || 0), 0);
            const totalDebt = debtPots.reduce((sum, pot) => sum + Number(pot.amount_locked || 0), 0);
            const totalMinimums = debtPots.reduce((sum, pot) => sum + Number(pot.minimum_payment || 0), 0);

            const debts: DebtRow[] = debtPots.map(p => ({
                id: p.id,
                name: (p.name || 'Debt').trim(),
                balance: Number(p.amount_locked || 0),
                interestRate: Number(p.interest_rate || 0),
                minimumPayment: Number(p.minimum_payment || 0),
                strategy: (p.strategy === 'snowball' ? 'snowball' : 'avalanche'),
            }));

            // Default sort: avalanche (highest APR first). Each row carries its
            // own strategy though — the UI sorts the visible list accordingly.
            debts.sort((a, b) => b.interestRate - a.interestRate);

            const weightedAvgApr = totalDebt > 0
                ? debts.reduce((acc, d) => acc + d.balance * d.interestRate, 0) / totalDebt
                : null;

            // Debt-payment history → the tile's progress bar and "this month"
            // pill. Payments are stored as NEGATIVE transaction amounts (an
            // outflow), so take the magnitude. A stray positive row (a manual
            // correction, a refund miscategorised) would otherwise SUBTRACT
            // from progress, so only outflows count.
            let totalPaidOff = 0;
            let paidThisMonth = 0;
            for (const row of (debtPaymentTxRaw ?? []) as { amount: number | string | null; created_at: string | null }[]) {
                const amount = Number(row.amount);
                if (!Number.isFinite(amount) || amount >= 0) continue;
                const paid = Math.abs(amount);
                totalPaidOff += paid;
                if (row.created_at && new Date(row.created_at) >= startOfMonth) {
                    paidThisMonth += paid;
                }
            }

            // What an overdraft is COSTING, from the same visible bank rows the
            // credit summary below uses. Current accounts only: a negative
            // balance on a CREDIT_CARD row means something else entirely (a
            // credit balance / overpayment), and SAVINGS accounts have no
            // overdraft facility. Foreign-currency rows are skipped rather than
            // summed at 1:1 — there is no synchronous FX path here (the same
            // limitation creditSummary carries).
            const overdraftCost: OverdraftCostSummary | null = summarizeOverdrafts(
                bankRows
                    .filter(a => a.account_type === 'TRANSACTION')
                    .map(a => ({
                        // id + name let the overdraft tile open the account that owns it.
                        id: a.id,
                        name: a.account_name,
                        balance_minor: Number(a.balance_minor) || 0,
                        overdraft_minor: a.overdraft_minor == null ? null : Number(a.overdraft_minor),
                        apr: a.apr == null ? null : Number(a.apr),
                        currency: a.currency || homeCurrency || 'GBP',
                    })),
                homeCurrency || 'GBP',
            );

            const debtSummary: DebtSummary = {
                totalDebt,
                totalMinimums,
                debts,
                weightedAvgApr,
                totalPaidOff,
                paidThisMonth,
                overdraftCost,
            };

            // Goals store current_amount - we need to track contributions this month
            // For now, we'll sum all current_amount as goal contributions
            const totalGoalContributions = goalsData?.reduce((sum, goal) => sum + Number(goal.current_amount || 0), 0) || 0;

            const allTransactions = transactions || [];
            const monthTransactions = allTransactions.filter(t => new Date(t.created_at) >= startOfMonth);

            // Plans (2026-10-01): a comeback's tally and the morning-after line read
            // days that can sit BEFORE the transaction window above (payday or the 1st
            // is today, so yesterday and most of the comeback belong to the last
            // cycle/month). Fetch just those older rows, for the plan state only — the
            // engine never sees them. The SAME helper lib/safeToSpendInputs.ts calls, so
            // every plan-state consumer (hero, comeback sheet, toast, Atlas) sees the same
            // range. Fails open, but says so: a failed read withholds the tally.
            const planHistory = await fetchPlanHistoryTransactions(supabase, user.id, {
                rows: spendPlanRows,
                now,
                windowStart: new Date(transactionStart),
            });

            // THE single source of truth for daily safe-to-spend
            // (lib/safeToSpend.ts) — the same function powers Atlas
            // (useChatContext + app/assistant/[id].tsx), so the dashboard and
            // the assistant can never diverge on this figure.
            const walletKnown = await resolveWalletKnown(supabase, user.id, {
                walletBalance,
                transactions: allTransactions,
            });
            // Reconciled against the subscriptions above so a bill held in two
            // tables is reserved once (lib/commitmentInventory.ts).
            const commitments = await loadCommitmentInventory(supabase, user.id, {
                homeCurrency: homeCurrency || 'GBP',
                subscriptions: activeSubsRaw ?? [],
                now,
                getRate: getExchangeRate,
                sources: commitmentSourcesPromise,
            });
            const stsInputs: SafeToSpendInputs = {
                profile,
                transactions: allTransactions,
                totalLocked,
                walletBalance,
                now,
                // Foreign-currency linked-account spend must not deflate the
                // home-currency budget (a €50 card charge is not £50 of budget).
                homeCurrency,
                // Reserve committed subscription/BNPL charges due before payday.
                subscriptions: activeSubsRaw ?? [],
                // Obligations (net of their pot), standalone legacy recurring
                // payments and pending planned expenses (review 2026-10-28 #4).
                commitments,
                // Cash constraint (audit F3): budget pace is capped by known
                // liquid cash (wallet + home-currency linked cash accounts).
                // null when there's no cash signal at all → no cap. Only
                // override the profile's wallet when the one-time sync above
                // actually recomputed it — injecting the derived 0 for a
                // never-set profile would fake a "cash known: £0" signal.
                liquidCash: deriveLiquidCash({
                    profile: walletBalance !== manualWalletFromProfile(profile)
                        ? { ...(profile as any), manual_wallet_balance: walletBalance }
                        : profile,
                    cashAccounts: bankRows,
                    homeCurrency,
                    // Audit A4: a wallet spent to exactly £0 is a KNOWN £0 (cap
                    // applies). resolveWalletKnown only hits the ledger when the
                    // wallet reads 0 with no proof in the window — the one case
                    // it matters. Same call as loadSafeToSpendInputs.
                    walletKnown,
                }),
                // Priority-weighted target reservation: in budget mode each
                // active DATED goal holds a per-CYCLE amount (weight × remaining
                // at cycle start × share of its window in this cycle) out of the
                // pool, capped — see lib/goalReserve.ts. `contributions` keep
                // that hold fixed when the user pays into a goal mid-cycle.
                goals: goalReserveInputs.goals,
                goalPriorityPrefs: goalReserveInputs.prefs,
                // Opted out of reserving (profiles.sts_reserve_basis = false): the
                // hold is not subtracted anywhere (lib/safeToSpend.ts reserveForTargets).
                reserveForTargets: goalReserveInputs.reserveForTargets,
                goalContributions: goalReserveInputs.contributions ?? null,
                // Live bank cash or the manual wallet alone? Decides whether the
                // days the user didn't log are also taken off the cash figure
                // (lib/safeToSpend.ts, CASH note). bankRows is the visible set.
                hasLinkedCashAccount: hasLiveLinkedCash(bankRows, homeCurrency),
                // Planned days (2026-10-01): active home-currency big days; the engine
                // applies the window and ignores them in stretch mode.
                plannedDays: plannedDaysFromRows(spendPlanRows, homeCurrency),
                // Kept in the account until payday (lib/keptAside.ts): off the cash side.
                keptAside: await keptAsidePromise,
                // Catch-up check-ins: days declared "nothing spent" are not assumed spent
                // (lib/unloggedDays.ts exemptDays). undefined unless the pilot flag put some there.
                noSpendDays: getDeclaredNoSpendDays(user.id),
            };
            stsInputsRef.current = stsInputs;
            const stsEngine = deriveSafeToSpend(stsInputs);
            // An opted-out user (sts_reserve_basis = false) had NOTHING held back: the
            // engine still reports what their targets ask (`goalReserve`) but took none
            // of it off the figure. Everything the dashboard prints from the result (the
            // "why this number" rows, the goal footnote) must therefore read an empty
            // reserve, or it would list a goal deduction the figure never took.
            const sts = goalReserveInputs.reserveForTargets === false ? withoutGoalReserve(stsEngine) : stsEngine;

            // Calculate Total Spent This Month (sum of real outflows).
            // Exclude internal pot/goal transfers — those are already accounted
            // for via totalLocked / totalGoalContributions, so counting them as
            // "spend" double-deducts the same move (bug: "money moved twice").
            const totalSpentThisMonth = monthTransactions
                .filter(t => isCountableSpend(t) && !isForeignLinkedTxn(t, homeCurrency))
                .reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0);

            const totalSpentThisPayCycle = sts.cycleSpent;

            // Calculate Today's Spending
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const todaySpending = sts.todaySpending;

            const acctNameById = new Map(bankRows.map(b => [b.id, b.account_name?.trim() || null]));

            // Recent Activity — newest transactions overall (not pay-cycle window).
            type RecentFeedRow = {
                id: string;
                amount: number | string | null;
                merchant: string | null;
                description: string | null;
                created_at: string;
                category?: string | null;
                is_one_off?: boolean | null;
                bank_account_id?: string | null;
                type?: string | null;
                source?: string | null;
            };
            const recentTransactions: Transaction[] = orderByTransactionDate(
                ((recentFeedRows ?? []) as RecentFeedRow[]),
            )
                .slice(0, 3)
                .map((t) => {
                    const acctLabel =
                        t.bank_account_id != null ? acctNameById.get(t.bank_account_id) ?? null : null;
                    const baseDesc = (t.merchant?.trim() || t.description?.trim() || acctLabel || 'Unknown').trim();
                    const description =
                        acctLabel && !baseDesc.includes(acctLabel) ? `${baseDesc} · ${acctLabel}` : baseDesc;
                    return {
                        id: t.id,
                        amount: Number(t.amount),
                        description,
                        created_at: t.created_at,
                        is_one_off: t.is_one_off ?? undefined,
                        bankAccountLabel: acctLabel,
                        type: t.type ?? null,
                        source: t.source ?? null,
                    };
                });

            // Calculate Today's Windfall (One-off positive transactions, excluding adjustments/income)
            const todayWindfall = allTransactions
                .filter(t =>
                    new Date(t.created_at) >= today &&
                    Number(t.amount) > 0 &&
                    t.is_one_off === true &&
                    t.category !== 'Adjustment' &&
                    t.category !== 'Income'
                )
                .reduce((sum, t) => sum + Number(t.amount), 0);

            // 5. Daily Safe to Spend
            // Spread the remaining budget across the user's pay cycle, not the
            // calendar month. The next payday is the exclusive boundary because
            // that is when a new income cycle starts.
            //
            // Stretch mode (irregular-income users WITHOUT a monthly estimate)
            // bypasses cycle math entirely: their daily figure is just
            // (wallet - locked) divided by the days left until next_payday (or the
            // legacy stretch_horizon_days when no future date is saved).
            const daysRemaining = payCycle.daysRemaining;
            const isStretchMode = sts.isStretchMode;
            // The same resolution deriveSafeToSpend used, so the account pages, the
            // hero and Solon divide by the same days.
            const stretchHorizonDays = resolveStretchEnd(profile as any, now).daysLeft;
            if (__DEV__) console.log("Budget:", monthlyBudget, "Pay cycle spent:", totalSpentThisPayCycle, "Today:", todaySpending, "Days to payday:", daysRemaining, "Stretch:", isStretchMode);
            const safeToSpend = sts.safeToSpend;
            // The full per-day allowance the ring drains against. In stretch
            // mode the stretch figure IS the day's allowance.
            const dailyAllowance = sts.dailyAllowance;

            // Home/lock-screen widget mirror — display-ready strings into the
            // App Group (content-debounced + best-effort inside; never blocks
            // the dashboard). Same derivation snapshot the hero shows. Same
            // generation guard as the cache write below (line ~1217): a
            // superseded in-flight fetch for the PREVIOUS account must not
            // stamp its figures onto the new account's widget.
            // (Written below, once the account pages exist — the widget's
            // "Account" picker mirrors the hero pager.)

            const daysDivSts = isStretchMode ? Math.max(1, stretchHorizonDays) : Math.max(1, daysRemaining);
            // Account pages: one per credit card first, then linked cash
            // accounts. Cards lead so the user can swipe through their cards
            // (the user-reported use case). The "Total" page prepended below is
            // ALWAYS the canonical budget-based safe-to-spend — account pages
            // are context, never summed into it.
            const cardsFirst = bankRows
                .filter(a => a.account_type === 'CREDIT_CARD')
                .sort((a, b) => {
                    const ma = a.is_manual ? 1 : 0;
                    const mb = b.is_manual ? 1 : 0;
                    if (ma !== mb) return ma - mb;
                    return (a.account_name || a.card_name || '').localeCompare(b.account_name || b.card_name || '');
                });
            const cashAccounts = bankRows
                .filter(a => a.account_type === 'TRANSACTION' || a.account_type === 'SAVINGS')
                .sort((a, b) => {
                    const ma = a.is_manual ? 1 : 0;
                    const mb = b.is_manual ? 1 : 0;
                    if (ma !== mb) return ma - mb;
                    return (a.account_name || '').localeCompare(b.account_name || '');
                });
            // Bank-native pots (user report #10): TrueLayer returns e.g. Monzo
            // pots as separate SAVINGS accounts on the SAME connection as the
            // current account. They are set-aside money, not a spending
            // surface — folding them into a quiet line on the parent page
            // stops a locked pot presenting itself as an account with its own
            // "£X/day". A SAVINGS account with NO current-account sibling on
            // its connection (standalone savings, manual accounts) keeps its
            // own page.
            const txnConnections = new Set(
                cashAccounts
                    .filter(a => a.account_type === 'TRANSACTION' && a.connection_id)
                    .map(a => a.connection_id as string),
            );
            const foldedPots = new Map<string, { totalMinor: number; count: number; currency: string }>();
            const unfoldedCash = cashAccounts.filter(a => {
                const isPotLike = a.account_type === 'SAVINGS'
                    && !a.is_manual
                    && !!a.connection_id
                    && txnConnections.has(a.connection_id as string);
                if (!isPotLike) return true;
                const key = a.connection_id as string;
                const cur = (a.currency || currencyCode).toUpperCase();
                const bucket = foldedPots.get(key) ?? { totalMinor: 0, count: 0, currency: cur };
                bucket.totalMinor += Number(a.balance_minor ?? 0);
                bucket.count += 1;
                foldedPots.set(key, bucket);
                return false;
            });
            const pagerAccountsSorted = [...cardsFirst, ...unfoldedCash];
            // Each current account's own spend this week, for its weekly allowance, over
            // the same week the budget's weekly figure uses (Monday, or the cycle start if
            // later). See weekSpendByAccount.
            const accountWeek = weekWindow(now, isStretchMode ? null : payCycle);
            const weekSpend = weekSpendByAccount(allTransactions, accountWeek.weekStart, now);
            const accountWeekElapsed = weekDaysElapsed(accountWeek.weekStart, now);
            // A plan account's week runs Monday to Sunday whatever the pay cycle says
            // (planWeekFigure cuts it at the plan's own payday and start).
            const mainWeekSpend = weekSpendByAccount(allTransactions, weekWindow(now, null).weekStart, now)
                .get(MAIN_ACCOUNT_PAGE_ID) ?? { before: 0, today: 0 };
            const weekSpendFor = (id: string) => ({
                weekSpentBefore: weekSpend.get(id)?.before ?? 0,
                weekSpentToday: weekSpend.get(id)?.today ?? 0,
                weekElapsed: accountWeekElapsed,
            });
            const accountPages: SafeToSpendPagerPage[] = [];
            for (const acc of pagerAccountsSorted) {
                const accType = (acc.account_type as 'CREDIT_CARD' | 'TRANSACTION' | 'SAVINGS');
                const isCard = accType === 'CREDIT_CARD';
                const minorBase = isCard
                    ? Number(acc.available_credit_minor ?? 0)
                    : Number(acc.balance_minor ?? 0);
                // Per-account figure — single currency, so no FX needed; just
                // convert at THIS account's minor-unit factor (OMR /1000). Keep
                // the signed balance so overdrawn/over-limit accounts can show
                // their real negative figure instead of a clamped 0.
                const accCur = (acc.currency || currencyCode).toUpperCase();
                const accFactor = currencyMinorUnitFactor(accCur);
                const balanceMajor = minorBase / accFactor;
                const fallbackName = isCard
                    ? (acc.card_name?.trim() || 'Card')
                    : 'Account';
                accountPages.push({
                    id: acc.id,
                    kind: 'account',
                    label: acc.account_name?.trim() || fallbackName,
                    // Cards (available credit, audit F2) and savings show their
                    // figure as-is; a current account's is spread over the
                    // days left. See accountPageFigure.
                    ...accountPageFigure(accType, balanceMajor, daysDivSts),
                    ...(accType === 'TRANSACTION' ? weekSpendFor(acc.id) : {}),
                    currency: accCur,
                    accountType: accType,
                    balanceMajor,
                    isNegativeBalance: balanceMajor < 0,
                    potsNote: (() => {
                        if (accType !== 'TRANSACTION' || !acc.connection_id) return undefined;
                        const bucket = foldedPots.get(acc.connection_id as string);
                        if (!bucket || bucket.count === 0) return undefined;
                        const potsMajor = bucket.totalMinor / currencyMinorUnitFactor(bucket.currency);
                        return { amount: potsMajor, count: bucket.count, currency: bucket.currency };
                    })(),
                });
            }
            // Total headline is ALWAYS deriveSafeToSpend's budget-based figure —
            // the same one Atlas/Solon quote (lib/safeToSpend.ts) — even when
            // linked accounts exist. Per-account pages keep their own
            // balance÷days-remaining estimate (with the sublabel above making
            // that explicit), so the two never silently disagree on the
            // headline number.
            const safeToSpendDisplayTotal = safeToSpend;
            // Named here so the widget's account picker gets it too; BalanceHeader
            // re-reads it live so a rename shows without a refetch.
            const mainAccountName = accountPages.length && walletBalance !== 0
                ? await loadWalletName(user.id).catch(() => null)
                : null;
            const allAccountPages = withMainAccountPage(accountPages, walletBalance, (): SafeToSpendPagerPage => ({
                id: MAIN_ACCOUNT_PAGE_ID,
                kind: 'account',
                label: getWalletDisplayName(mainAccountName),
                amount: Math.max(0, walletBalance / daysDivSts),
                currency: currencyCode,
                accountType: 'TRANSACTION',
                balanceMajor: walletBalance,
                isNegativeBalance: walletBalance < 0,
                spreadDays: daysDivSts,
                ...weekSpendFor(MAIN_ACCOUNT_PAGE_ID),
            }));
            const safeToSpendPages: SafeToSpendPagerPage[] | undefined =
                allAccountPages.length > 1 || (allAccountPages.length === 1 && !accountPageStandsAlone(allAccountPages[0]))
                    ? [{
                        id: 'total',
                        kind: 'total',
                        ...totalPageNaming(sts.limitingConstraint, daysDivSts, monthlyBudget > 0),
                        amount: safeToSpendDisplayTotal,
                        currency: currencyCode,
                    }, ...allAccountPages]
                    : allAccountPages.length === 1 ? allAccountPages : undefined;

            if (currentUserIdRef.current === user.id && isCurrent() && !signedOutSinceStart()) void writeWidgetSnapshot({
                userId: user.id,
                safeToSpend,
                dailyAllowance,
                projectedTomorrowAllowance: sts.projectedTomorrowAllowance,
                weekly: sts.weekly,
                isStretchMode,
                currencyCode,
                // The widget lists upcoming bills: never a finished BNPL plan.
                subscriptions: (activeSubsRaw ?? []).filter(s => s.is_active !== false),
                // Same ordinals BalanceHeader shows (it re-runs this after a live rename).
                accounts: widgetAccountPages(disambiguateAccountLabels(safeToSpendPages)),
            });

            // Yesterday's daily allowance for the hero's trend arrow (audit B7):
            // the SAME engine with the SAME inputs, clock set to the end of
            // yesterday — see lib/safeToSpendTrend.ts for what is approximated.
            // Derived once: on a Monday the same yesterday also says how last week ended.
            const yesterdaySts = deriveYesterday(stsInputs, sts, now);
            const yesterdayAllowance = yesterdayAllowanceFrom(yesterdaySts, sts, now);
            // The Monday line states a fact, so it reads any of last week's days that fall
            // before the transaction read, staying quiet if that read fails (review 2026-10-28).
            // Its allowance is the one last shown during last week when this device saw it, in
            // this currency, so nothing that changed today can rewrite it; with no such record
            // there is no line (lib/weekAllowanceRecord.ts, review R4/R5).
            const weekTotals = await loadWeekTotals(user.id);
            const recordedTotal = yesterdaySts
                ? recordedWeekTotal(weekTotals, lastWeekStartDay(yesterdaySts, now), homeCurrency || 'GBP')
                : null;
            const lastWeek = await loadLastWeekResult(supabase, user.id, {
                inputs: stsInputs, today: sts, now, yesterday: yesterdaySts,
                windowStart: new Date(transactionStart), recordedTotal,
            });
            if (sts.weekly && !sts.weekly.noAllowance && currentUserIdRef.current === user.id && isCurrent()) {
                // Re-read before writing: a currency Convert that ran during this pass has
                // rescaled the saved weeks, and writing back the copy read above would undo it.
                // Not held back after a sign-out (lib/signOutEpoch): the record is stored under
                // this account's own key, read only for it, and kept across sign-outs on purpose.
                const weekTotal = sts.weekly.total;
                void loadWeekTotals(user.id).then(latest => saveWeekTotals(user.id,
                    rememberWeekTotal(latest, weekStartDayOf(sts, now), weekTotal, homeCurrency || 'GBP')));
            }
            // Today's side of the arrow, plan-neutral like yesterday's (2026-10-01).
            const trendAllowance = ordinaryDayAllowance(sts, now);

            // What the hero's "why this number" sheet and zero states read —
            // plain JSON, derived once from the engine result (audit B6).
            const allowanceDetail: AllowanceDetail = {
                breakdown: buildSafeToSpendBreakdown(sts),
                zero: heroZeroState(sts, currencyMinorUnitFactor(currencyCode)),
                keptAside: sts.keptAside ?? 0,
                keptAsideCovered: sts.keptAsideCovered ?? null,
            };

            // Planned days + the comeback, derived once from the SAME engine result
            // the hero shows (lib/spendPlans.ts buildPlanState; Atlas builds the same).
            const { rows: spendPlans, activeComeback, yesterdayBigDay, ...planDetail } = buildPlanState({
                result: sts,
                rows: spendPlanRows,
                transactions: allTransactions,
                olderTransactions: planHistory.transactions,
                historyComplete: planHistory.complete,
                subscriptions: activeSubsRaw ?? [],
                homeCurrency,
                hasLinkedCash: hasLiveLinkedCash(bankRows, homeCurrency),
                now,
                minorUnitFactor: currencyMinorUnitFactor(currencyCode),
            });

            // Net worth = wallet + linked liquid accounts + savings pots
            //             + debit cards − tracked debts − credit-card debt
            // (balance_minor on credit-card rows is owed; on debit-card rows
            // it's cash you have).
            //
            // Currency-aware: computeBankNetWorth buckets each account by its
            // own `currency` and converts to the profile currency using each
            // currency's minor-unit factor (OMR /1000, not /100). Same-currency
            // users (the common case) get an exact, synchronous total right
            // here. Multi-currency users get a same-number blend synchronously
            // (rates=null) that a follow-up effect below re-converts once
            // useExchangeRates resolves the async FX rates — and if those rates
            // never resolve, the blended fallback stands rather than showing
            // nothing (see computeBankNetWorth.fullyConverted).
            const nonBankMajor = walletBalance + totalLocked - totalDebt;
            // Convert with whatever rates we ALREADY hold (in-memory this
            // session, or persisted from the last one) rather than passing null
            // and blending foreign balances at par. For the overwhelmingly
            // common case — rates cached within the last 15 minutes — this makes
            // the very first render exact, so there is nothing to correct later.
            await hydrateRateCache();
            const bankNet = computeBankNetWorth(
                bankRows,
                currencyCode,
                peekRates(bankRows.map(b => b.currency || 'GBP'), currencyCode),
            );
            const bankNetMajor = bankNet.liquidMajor - bankNet.creditDebtMajor;
            // Only an EXACT bank net is worth remembering; an approximation must
            // never become the baseline a later refetch is compared against.
            if (!bankNet.needsFx || bankNet.fullyConverted) {
                lastExactBankNetRef.current = bankNetMajor;
            }
            // Rates still missing for some bucket. Prefer the last exact bank net
            // over the par blend: nonBankMajor is always current, so this stays
            // responsive to wallet/pot/debt edits while the async FX effect below
            // resolves the bank side. Falls back to the blend on a first-ever
            // load, where there is no prior figure to flash away from anyway.
            const totalBalance = nonBankMajor + (
                (bankNet.needsFx && !bankNet.fullyConverted && lastExactBankNetRef.current != null)
                    ? lastExactBankNetRef.current
                    : bankNetMajor
            );

            // Monthly Review: actual income aggregated across ALL accounts
            // (bank-imported deposits + manual income entries), so the report
            // reflects what really landed this month rather than the static
            // profile.monthly_income estimate. Falls back to the profile value
            // only when no income transactions exist (e.g. brand-new user).
            const monthlyIncomeFromAccounts = monthTransactions
                .filter(t => isCountableIncome(t) && !isForeignLinkedTxn(t, homeCurrency))
                .reduce((sum, t) => sum + Number(t.amount), 0);
            const reviewIncome = monthlyIncomeFromAccounts > 0
                ? monthlyIncomeFromAccounts
                : monthlyIncome;
            const netSavings = reviewIncome - totalSpentThisMonth;

            // Monthly Review: Category Spending Aggregation
            const categorySpending: Record<string, number> = {};
            monthTransactions
                .filter(t => isCountableSpend(t) && !isForeignLinkedTxn(t, homeCurrency))
                .forEach(t => {
                    const category = canonicalizeTransactionCategory(t.category || 'Other');
                    categorySpending[category] = (categorySpending[category] || 0) + Math.abs(Number(t.amount));
                });

            // Current calendar week (Monday-based — see lib/budgetPeriod). The
            // week budget resets each Monday; the UI shows the range + days left
            // so an early-week empty bar reads as "fresh week", not "broken".
            const week = getWeekWindow(today, 1);
            const weekStart = week.start;

            const inThisWeek = (t: { created_at: string }) => {
                const d = new Date(t.created_at);
                return d >= week.start && d < week.end;
            };

            const weeklySpending = allTransactions
                .filter(t => inThisWeek(t) && isCountableSpend(t) && !isForeignLinkedTxn(t, homeCurrency))
                .reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0);

            // Calculate Weekly Spending by Category
            const weeklyCategorySpending: Record<string, number> = {};
            allTransactions
                .filter(t => inThisWeek(t) && isCountableSpend(t) && !isForeignLinkedTxn(t, homeCurrency))
                .forEach(t => {
                    const category = canonicalizeTransactionCategory(t.category || 'Other');
                    weeklyCategorySpending[category] = (weeklyCategorySpending[category] || 0) + Math.abs(Number(t.amount));
                });

            // Prepare Category Budget Status List (emojis from constants/Categories.ts)

            // Savings is money set aside, not a spending ceiling — it's surfaced
            // separately (savingsMonthlyBudget below) and must NOT inflate the
            // weekly spend budget or appear as a spend chip, otherwise the
            // Weekly Budgets card disagrees with the dashboard's monthly_budget
            // (the £500/wk vs £425/wk + £2,000 vs £1,700 bug).
            const { savings: savingsMonthlyBudget } = splitBudgetBySpendable(categoryLimits);

            const categoryBudgets: CategoryBudgetStatus[] = Object.keys(categoryLimits)
                .filter(category => !isSavingsCategory(category))
                .map(category => {
                    const monthlyLimit = categoryLimits[category] || 0;
                    const weeklyLimit = weeklyFromMonthly(monthlyLimit);
                    const spent = weeklyCategorySpending[category] || 0;

                    return {
                        category,
                        limit: weeklyLimit,
                        spent,
                        emoji: CATEGORY_EMOJIS[category] || '💰',
                        monthlyLimit,
                    };
                }).filter(cb => cb.limit > 0); // Only show budgets that have a limit set

            // Whole-week summary for the budgets card header + pace bar.
            const budgetedWeeklySpent = categoryBudgets.reduce((s, cb) => s + cb.spent, 0);
            const weeklyBudget: WeeklyBudgetSummary = {
                limit: categoryBudgets.reduce((s, cb) => s + cb.limit, 0),
                spent: budgetedWeeklySpent,
                totalSpent: weeklySpending,
                weekStartISO: week.start.toISOString(),
                weekEndISO: week.end.toISOString(),
                daysLeft: week.daysLeft,
                dayFraction: week.dayFraction,
            };

            // Fire budget warning notifications for categories >= 80%.
            // Bill categories (rent, bills, subscriptions — the same set as
            // BILL_LIKE in lib/budgetInputs) are paid once a month, so their
            // weekly slice is meaningless: £600 rent against a £138 week read
            // "433%" and re-fired daily for a week. Judge those against the
            // month instead.
            if (moneyStretchOfferOn()) {
                // Money Stretch (docs/plans/money-stretch-plan-2026-11-05.md section 6): the generic
                // 80% push told people "nearly there" on day 28 of a month. Only a category the pace
                // check flags (ahead of pace, or over with days left) may warn; rent and bills never.
                budgetWarningsToSend(categoryBudgets, now, { currencyCode: homeCurrency }).forEach(w => {
                    scheduleBudgetWarning(w.category, w.pct).catch(() => {});
                });
            } else categoryBudgets.forEach(cb => {
                const monthly = MONTHLY_BILL_CATEGORIES.has(cb.category);
                const spent = monthly ? (categorySpending[cb.category] || 0) : cb.spent;
                const limit = monthly ? cb.monthlyLimit : cb.limit;
                if (limit > 0) {
                    const pct = (spent / limit) * 100;
                    if (pct >= 80) {
                        scheduleBudgetWarning(cb.category, pct).catch(() => {});
                    }
                }
            });

            // Derive credit-card summary from visible bank rows.
            const cards = bankRows.filter(a => a.account_type === 'CREDIT_CARD');
            const totalLimitMinor = cards.reduce(
                (sum, c) => sum + (Number(c.credit_limit_minor) || 0),
                0,
            );
            const totalUsedMinor = cards.reduce(
                (sum, c) => sum + (Number(c.balance_minor) || 0),
                0,
            );
            const todayMidnight = new Date();
            todayMidnight.setHours(0, 0, 0, 0);
            const upcomingDueCards = cards
                .filter(c => c.payment_due_date && new Date(c.payment_due_date) >= todayMidnight)
                .sort((a, b) => new Date(a.payment_due_date as string).getTime() - new Date(b.payment_due_date as string).getTime());
            const overdueCount = cards.filter(
                c => c.payment_due_date && new Date(c.payment_due_date) < todayMidnight,
            ).length;

            // Top-spend category across credit cards over the last 30 days.
            // Used by the dashboard insight chip and (downstream) Atlas
            // grounding. Sum abs(amount) of negative-amount transactions
            // tied to non-hidden CREDIT_CARD bank_account_ids, grouped by
            // category. Server-side bucketing rolls unknowns into 'Other'.
            const cardIds = cards.map(c => c.id).filter((id): id is string => !!id);
            let topCategory30d: string | null = null;
            let topCategorySpendMinor: number | null = null;
            if (cardIds.length > 0) {
                // Bucket the 30-day negative txns already fetched in the parallel batch,
                // filtered client-side to this user's credit-card account ids.
                const cardIdSet = new Set(cardIds);
                const cardTx = ((cardTx30dRaw ?? []) as Array<{
                    amount: number;
                    category: string | null;
                    bank_account_id: string | null;
                }>).filter(t => t.bank_account_id && cardIdSet.has(t.bank_account_id));
                const categoryTotals: Record<string, number> = {};
                for (const t of cardTx) {
                    const minor = Math.round(Math.abs(Number(t.amount)) * 100);
                    const cat = t.category || 'Other';
                    categoryTotals[cat] = (categoryTotals[cat] || 0) + minor;
                }
                const sortedCats = Object.entries(categoryTotals).sort(([, a], [, b]) => b - a);
                if (sortedCats.length > 0) {
                    topCategory30d = sortedCats[0][0];
                    topCategorySpendMinor = sortedCats[0][1];
                }
            }

            const creditSummary: CreditSummary = {
                totalLimit: totalLimitMinor / 100,
                totalUsed: totalUsedMinor / 100,
                utilization: totalLimitMinor > 0 ? totalUsedMinor / totalLimitMinor : null,
                nextDueDate: upcomingDueCards[0]?.payment_due_date ?? null,
                nextDueMinor: upcomingDueCards[0]?.minimum_payment_minor ?? null,
                overdueCount,
                topCategory30d,
                topCategorySpendMinor,
            };

            // Money Stretch offer inputs (the next money date: a stretch user's own saved date, a
            // salaried user's real next payday; an irregular-with-estimate cycle is synthetic, not a payday).
            const hasRealPayday = !isIrregularFrequency((profile as any)?.pay_frequency)
                && Boolean((profile as any)?.next_payday || (profile as any)?.pay_day);
            const moneyStretch: MoneyStretchSnapshot = {
                cash: sts.startOfDayLiquid != null && Number.isFinite(sts.startOfDayLiquid) ? sts.startOfDayLiquid : null,
                bills: (sts.upcomingBills ?? []).map(b => ({ name: b.name, due: b.due, amount: b.amount })),
                keptAside: sts.keptAside ?? 0,
                linkedSpendToday: allTransactions
                    .filter(t => !!t.bank_account_id && isCountableSpend(t) && !isForeignLinkedTxn(t, homeCurrency)
                        && new Date(t.created_at) >= today && new Date(t.created_at) <= now)
                    .reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0),
                budgetPerDay: sts.monthlyBudget > 0 ? (sts.monthlyBudget * 12) / 365 : null,
                goalHoldPerDay: isStretchMode ? Math.max(0, sts.allowanceBeforeGoalHold - sts.dailyAllowance) : 0,
                nextMoneyDate: isStretchMode
                    ? sts.stretchEndDate
                    : hasRealPayday ? stretchDateKey(payCycle.nextPayday) : null,
                accounts: bankRows
                    .filter(a => a.account_type === 'TRANSACTION' && !a.is_hidden
                        && (!a.currency || !homeCurrency || a.currency.toUpperCase() === homeCurrency.toUpperCase()))
                    .map(a => ({ isManual: !!a.is_manual, connectionId: a.connection_id ?? null, lastBalanceAt: a.last_balance_at ?? null })),
            };

            const dashboardPayload = {
                monthlyIncome,
                totalLocked,
                totalDebt,
                todaySpending,
                safeToSpend,
                dailyAllowance,
                totalBalance,
                walletBalance,
                recentTransactions,
                debtSummary,
                netSavings,
                totalSpentThisMonth,
                monthlyIncomeFromAccounts,
                categorySpending,
                currencySymbol,
                currencyCode,
                monthlyBudget,
                savingsMonthlyBudget,
                weeklySpending,
                categoryBudgets,
                categoryLimitsRaw: categoryLimits,
                weeklyBudget,
                todayWindfall,
                upcomingSubsTotal,
                primaryIntent,
                yesterdayAllowance,
                trendAllowance,
                allowanceDetail,
                payCycleDaysRemaining: daysRemaining,
                projectedTomorrowAllowance: sts.projectedTomorrowAllowance,
                weekly: sts.weekly,
                lastWeek,
                mainWeekSpend,
                isStretchMode,
                stretchHorizonDays,
                stretchEndDate: sts.stretchEndDate,
                stretchNeedsDate: sts.stretchNeedsDate,
                moneyStretch,
                incomeCadenceLabel: formatIncomeCadenceLine({
                    incomeAmount: Number((profile as any)?.income_amount) || 0,
                    monthlyIncome,
                    payFrequency: (profile as any)?.pay_frequency ?? null,
                    nextPayday: (profile as any)?.next_payday ?? null,
                    payDay: (profile as any)?.pay_day ?? null,
                    currencyCode,
                }),
                creditSummary,
                safeToSpendPages,
                safeToSpendDisplayTotal,
                upcomingBillsReserve: sts.upcomingBillsReserve,
                // Opted out of reserving (sts_reserve_basis = false): nothing was
                // held back, so the "held back per day" pill must not show.
                goalReserve: goalReserveInputs.reserveForTargets === false ? undefined : sts.goalReserve,
                spendPlans,
                activeComeback,
                yesterdayBigDay,
                planDetail,
                computedAt: now.getTime(),
            };

            // Cache the server snapshot WITHOUT offline overlay so a later
            // re-apply never double-counts pending rows. isCurrent() drops the
            // reply from a pass that already timed out and was superseded.
            if (currentUserIdRef.current !== user.id || !isCurrent()) return;
            // Every required bill resolved (loadCommitmentInventory throws otherwise): the
            // normal allowance is back, and an earlier unresolved-bills failure no longer applies.
            if (billsUnresolvedRef.current?.userId === user.id) billsUnresolvedRef.current = null;
            void clearBillsUnresolved(user.id);
            setWidgetBillsUnresolved(user.id, false);
            if (!signedOutSinceStart()) cacheDashboardData(dashboardPayload, user.id).catch(() => {});
            // What the toast after a logged expense checks before reading the plan state (in memory, per user).
            // Safe after a sign-out: it lives only in memory and is never read for another account.
            rememberHomeAllowance({
                userId: user.id,
                startedAt: now.getTime(),
                dailyAllowance,
                todaySpending,
                currencySymbol,
                isStretchMode: !!isStretchMode,
            });
            const serverTxns: OfflineOverlayServerTxn[] = allTransactions.map((t: any) => ({
                id: t.id,
                amount: t.amount,
                merchant: t.merchant,
                description: t.description,
                created_at: t.created_at,
                category: t.category,
                // Exact dedup key for the offline overlay: a flushed queue row
                // carries the external_id derived from its localId, so the
                // overlay can drop it without the fuzzy fingerprint. Already
                // present on the row — the query above selects '*'.
                external_id: t.external_id,
            }));
            replaceBaseSnapshot(dashboardPayload, serverTxns);
            await applyLatestBaseOverlay();
            if (!isCurrent()) return;
            // Hand the raw bank rows to the FX-recompute effect. For
            // same-currency users this is a no-op (the effect returns early);
            // for multi-currency users it drives the async re-conversion of
            // totalBalance once useExchangeRates loads.
            setFxNetWorth({
                rows: bankRows.map(b => ({
                    account_type: b.account_type,
                    balance_minor: b.balance_minor,
                    currency: b.currency,
                })),
                base: currencyCode,
                nonBankMajor,
            });
            lastFetchedAtRef.current = Date.now();

        } catch (err) {
            console.error('Error fetching dashboard data:', err);

            if (fetchUserId && currentUserIdRef.current !== fetchUserId) return;
            if (!isCurrent()) return;
            // Required bills could not be read or converted (review R2). Recorded BEFORE any
            // restore, so the cache below, the snapshot already on screen and every later
            // guard/timeout path apply heroStale to any figure computed before now.
            if (fetchUserId && isUnresolvedCommitmentError(err) && !signedOutSinceStart()) {
                const at = Date.now();
                billsUnresolvedRef.current = { userId: fetchUserId, at };
                void recordBillsUnresolved(fetchUserId, at);
            }
            // The widget may still hold a figure an earlier pass (or app session) wrote before
            // those bills went unresolved, with today's day key. Withhold it even when there is
            // no cache for Home to show "Allowance unavailable" over: a later failure that is not
            // about bills keeps it withheld while the marker stands.
            // isCurrent() again after the read: a newer pass owns the hold once it has started.
            if (fetchUserId && (await billsUnresolvedAtFor(fetchUserId)) != null && currentUserIdRef.current === fetchUserId
                && isCurrent() && !signedOutSinceStart()) {
                setWidgetBillsUnresolved(fetchUserId, true);
            }
            if (!isCurrent()) return;
            // On network failure, try to load cached data
            // Only THIS account's own snapshot comes back: the cache records its owner, so a
            // previous user's dashboard is never restored for the next one on a shared phone.
            const restoreUserId = currentUserIdRef.current;
            const cached = await getCachedDashboardData(restoreUserId);
            if (!isCurrent()) return;
            if (cached && restoreUserId && currentUserIdRef.current === restoreUserId) {
                // A plan saved on this device, or a refresh that found unresolved bills, after the
                // cache was computed makes it stale for the allowance: apply it heroStale instead of
                // as current (see flagIfAllowanceOutdated). The rest of the dashboard still shows.
                const restored = await flagIfAllowanceOutdated(cached, restoreUserId, await billsUnresolvedAtFor(restoreUserId));
                if (!isCurrent() || currentUserIdRef.current !== restoreUserId) return;
                replaceBaseSnapshot(restored);
                await applyLatestBaseOverlay();
                setError(null);
            } else {
                await markHeroStaleIfNewDay();
                setError('Unable to load your data. Please check your connection and try again.');
            }
        } finally {
            fetchSettled = true;
            clearTimeout(timeoutId);
            // `refreshing` is NOT cleared here — fetchData owns it for the whole
            // coalesced chain, so a joined-in background pass finishing early
            // can't yank the user's spinner (that yank, repeated, is what
            // wedged the RefreshControl).
            if (reason === 'initial' && isCurrent()) setLoading(false);
        }
    }, [applyLatestBaseOverlay, billsUnresolvedAtFor, markHeroStaleIfNewDay, replaceBaseSnapshot]);

    /**
     * Serialised entry point for every dashboard refetch.
     *
     * Guarantees:
     *  1. At most one pass in flight — overlapping callers join the same promise
     *     instead of stacking their own query batches and setState bursts.
     *  2. A forced request arriving mid-flight queues exactly ONE follow-up pass,
     *     so a burst of realtime events collapses to a single extra fetch rather
     *     than one per event.
     *  3. A user pull raises `refreshing` once and lowers it once, when the whole
     *     chain drains — never mid-chain.
     *  4. A pass that blows DASHBOARD_FETCH_TIMEOUT_MS is abandoned so a hung
     *     supabase RPC can never hold the lock or the spinner forever.
     */
    const fetchData = useCallback(
        (reason: DashboardFetchReason, force = false): Promise<void> => {
            if (IS_DEMO) return Promise.resolve(); // Demo mode — skip all network calls

            if (!force && isDashboardFresh(lastFetchedAtRef.current)) {
                return inFlightFetchRef.current ?? Promise.resolve();
            }

            // A user pull takes ownership of the spinner even when it joins a
            // background pass already in flight, so the native control always
            // gets exactly one begin/end for the gesture.
            if (reason === 'refresh' && !userRefreshActiveRef.current) {
                userRefreshActiveRef.current = true;
                setRefreshing(true);
            }

            if (inFlightFetchRef.current) {
                if (force) rerunRequestedRef.current = true;
                return inFlightFetchRef.current;
            }

            const settleSpinner = () => {
                if (userRefreshActiveRef.current) {
                    userRefreshActiveRef.current = false;
                    setRefreshing(false);
                }
            };

            /** One pass, abandoned (not cancelled) if it blows the hard ceiling. */
            const passWithTimeout = async (passReason: DashboardFetchReason) => {
                let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
                try {
                    await Promise.race([
                        runFetch(passReason),
                        new Promise<void>((_, reject) => {
                            timeoutHandle = setTimeout(
                                () => reject(new DashboardFetchTimeoutError()),
                                DASHBOARD_FETCH_TIMEOUT_MS,
                            );
                        }),
                    ]);
                } catch (err) {
                    // runFetch swallows its own errors, so this is the timeout.
                    // Bump the generation so the abandoned pass can't publish.
                    if (err instanceof DashboardFetchTimeoutError) {
                        fetchGenerationRef.current += 1;
                        overlayGenerationRef.current += 1;
                        // The pass never landed: yesterday's figure must not stand.
                        void markHeroStaleIfNewDay();
                        if (overlayMountedRef.current) {
                            setLoading(false);
                            setError(baseDataRef.current ? null : 'Data is taking too long to load. Pull down to refresh.');
                        }
                        // Do not extend a failed user pull with queued background work.
                        rerunRequestedRef.current = false;
                    }
                } finally {
                    if (timeoutHandle) clearTimeout(timeoutHandle);
                }
            };

            // Drain in a loop rather than recursing through fetchData: the
            // spinner must be settled exactly once, by the outermost chain.
            let trailingRequested = false;
            const runChain = async () => {
                await passWithTimeout(reason);
                // Cap the follow-ups so a chatty realtime stream can't keep the
                // chain alive indefinitely.
                for (let extra = 0; extra < MAX_COALESCED_RERUNS; extra += 1) {
                    if (!rerunRequestedRef.current || !overlayMountedRef.current) break;
                    rerunRequestedRef.current = false;
                    await passWithTimeout('background');
                }
                // A request that arrived during the last allowed pass may be a
                // one-shot emitDashboardInvalidate after a write, not a realtime
                // wakeup that will come round again. Keep it as ONE trailing
                // pass instead of dropping it, or the ring shows the pre-write
                // number. (A timed-out pass already cleared the flag.)
                trailingRequested = rerunRequestedRef.current && overlayMountedRef.current;
                rerunRequestedRef.current = false;
            };

            const pass = runChain().finally(() => {
                inFlightFetchRef.current = null;
                settleSpinner();
                if (trailingRequested) {
                    setTimeout(() => {
                        if (overlayMountedRef.current) void fetchData('background', true);
                    }, 0);
                }
            });

            inFlightFetchRef.current = pass;
            return pass;
        },
        [runFetch, markHeroStaleIfNewDay],
    );

    useEffect(() => {
        fetchData('initial', true);
    }, [fetchData]);

    // Day roll + foreground (audit B8a). The figure belongs to a local day, and
    // neither the realtime channel nor the focus effect fires when the app is
    // simply left open across midnight or resumed the next morning.
    //  • Foreground: a silent, NON-forced fetch — isDashboardFresh already treats
    //    a fetch from a previous local day (or older than the freshness window)
    //    as stale, so a quick app-switch inside 90s costs nothing.
    //  • Midnight: one timer to the next local midnight (re-armed after it
    //    fires). Timers pause while backgrounded; the foreground listener covers
    //    that case, and whichever lands first stamps lastFetchedAt so the other
    //    finds the data fresh — no double fetch.
    // Both go through fetchData, so single-flight + coalescing apply. No
    // supabase channel is created here (topic-dedupe gotcha).
    useEffect(() => {
        if (IS_DEMO) return;
        // fetchData coalesces: with the initial pass still in flight this joins it
        // (no double fetch), and after a failed initial pass (lastFetchedAt null)
        // it is exactly the retry the user wants on returning to the app.
        const sub = AppState.addEventListener('change', (state) => {
            if (state === 'active') void fetchData('background', false);
        });
        let timer: ReturnType<typeof setTimeout> | null = null;
        const arm = () => {
            timer = setTimeout(() => {
                void fetchData('background', false);
                arm();
            }, msUntilNextLocalMidnight() + MIDNIGHT_REFETCH_SLACK_MS);
        };
        arm();
        return () => {
            sub.remove();
            if (timer) clearTimeout(timer);
        };
    }, [fetchData]);

    // Re-apply queue overlay in place when something is enqueued while we already
    // have a snapshot (offline log → immediate recent/spend/wallet update).
    useEffect(() => {
        let cancelled = false;
        const sub = DeviceEventEmitter.addListener(OFFLINE_QUEUE_CHANGED_EVENT, async () => {
            const generation = ++overlayGenerationRef.current;
            const queue = await getQueue();
            if (
                cancelled ||
                !overlayMountedRef.current ||
                generation !== overlayGenerationRef.current
            ) {
                return;
            }

            // Deliberately read after AsyncStorage resolves. A network fetch may
            // have replaced this base while the queue read was pending.
            const base = baseDataRef.current;
            const userId = currentUserIdRef.current;
            const serverTxns = baseServerTxnsRef.current;
            if (!base || !userId) return;
            setData(applyOfflineQueueOverlay(base, queue, { userId, serverTxns }));
        });
        return () => {
            cancelled = true;
            overlayGenerationRef.current += 1;
            sub.remove();
        };
    }, []);

    // After a successful offline flush, force a fresh server refetch.
    useEffect(() => {
        const sub = DeviceEventEmitter.addListener(DASHBOARD_INVALIDATE_EVENT, () => {
            // Offline-flush invalidation is not a user gesture — stay silent.
            fetchData('background', true);
        });
        return () => sub.remove();
    }, [fetchData]);

    // Async FX for multi-currency net worth. useExchangeRates is memoised on a
    // stable join key, so same-currency users (fromCurrencies === [base]) get a
    // synchronous {base:1} map with no network call, and identical currency
    // sets across refetches don't re-fetch rates.
    const fxFromCurrencies = useMemo(
        () => (fxNetWorth
            ? [...new Set(fxNetWorth.rows.map(r => (r.currency || 'GBP').toUpperCase()))]
            : []),
        [fxNetWorth],
    );
    const { rates: fxRates } = useExchangeRates(fxFromCurrencies, fxNetWorth?.base || 'GBP');

    // Re-convert totalBalance once FX rates resolve — but ONLY for the
    // multi-currency case. Single-currency totals were already computed exactly
    // and synchronously in fetchData, so needsFx is false and we bail. The
    // near-equality guard makes this a no-op when the recomputed figure matches
    // (including the rates-failed fallback that equals the synchronous blend),
    // so this effect can never drive a render loop.
    useEffect(() => {
        if (!fxNetWorth) return;
        const bankNet = computeBankNetWorth(fxNetWorth.rows, fxNetWorth.base, fxRates);
        if (!bankNet.needsFx) return;
        const bankNetMajor = bankNet.liquidMajor - bankNet.creditDebtMajor;
        if (bankNet.fullyConverted) {
            // Remember the exact figure so the NEXT refetch can publish it
            // immediately instead of republishing a par blend.
            lastExactBankNetRef.current = bankNetMajor;
        } else if (lastExactBankNetRef.current != null) {
            // Rates failed outright. Keep the last exact bank net on screen
            // rather than downgrading a correct total to the par blend.
            return;
        }
        const recomputed = fxNetWorth.nonBankMajor + bankNetMajor;
        const base = baseDataRef.current;
        if (base && Math.abs((base.totalBalance || 0) - recomputed) < 0.005) return;
        if (base) {
            updateBaseSnapshot({ ...base, totalBalance: recomputed });
        }
        // Re-apply offline overlay from the updated base so wallet/spend deltas stay correct.
        void applyLatestBaseOverlay();
    }, [applyLatestBaseOverlay, fxNetWorth, fxRates, updateBaseSnapshot]);

    const subscribeTransactionChanges = useCallback((handler: TransactionChangeHandler) => {
        transactionListenersRef.current.add(handler);
        return () => {
            transactionListenersRef.current.delete(handler);
        };
    }, []);

    // Real-time listener: refetch whenever transactions change so safe-to-spend
    // updates immediately after logging or reviewing a transaction.
    //
    // Debounced so a TrueLayer sync that lands 100+ transactions in a few
    // seconds collapses into ONE dashboard refetch at the end of the burst.
    // Without this, each INSERT scheduled its own fetchData(true) which
    // visibly jittered the dashboard for ~5–10s after every bank link.
    const refetchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const scheduleDebouncedRefetch = useCallback(() => {
        if (refetchDebounceRef.current) clearTimeout(refetchDebounceRef.current);
        refetchDebounceRef.current = setTimeout(() => {
            refetchDebounceRef.current = null;
            // Realtime-driven: silent. Driving `refreshing` from here is what
            // thrashed the native RefreshControl.
            fetchData('background', true);
        }, 400);
    }, [fetchData]);

    // Per-instance: the Siri action screen mounts this hook over the dashboard,
    // and a shared topic let its unmount tear down the dashboard's channel.
    const realtimeTopic = useInstanceTopic('dashboard-transactions');
    useEffect(() => {
        let channel: ReturnType<typeof supabase.channel> | null = null;
        let cancelled = false;

        // getSession reads the stored session; getUser is always a network call
        // and resolves to no user on any fetch failure, which left the channel
        // never created.
        supabase.auth.getSession().then(({ data: { session } }) => {
            const user = session?.user;
            if (!user || cancelled) return;
            channel = supabase
                .channel(realtimeTopic)
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: 'transactions', filter: `user_id=eq.${user.id}` },
                    (payload: any) => {
                        // Notify for ANY bank-imported transaction (has bank_account_id).
                        // Previously gated on is_verified=false but bank-imported rows
                        // now default to is_verified=true (M2 fix) so the old gate
                        // stopped firing entirely. This includes internal pot
                        // transfers (category='Manual Stash') so the user gets a
                        // confirmation that "the move you just made in your bank
                        // was picked up by Stash AI".
                        if (
                            payload.eventType === 'INSERT' &&
                            payload.new?.bank_account_id != null &&
                            payload.new?.amount != null
                        ) {
                            const { id, description, merchant, amount, category } = payload.new;
                            const isInternal = category === 'Manual Stash' || category === 'Goal';
                            const label = isInternal
                                ? `Transfer · ${(merchant?.trim() || description?.trim() || 'Pot')}`
                                : (merchant?.trim() || description?.trim() || 'New transaction');
                            scheduleBankTransactionNotification(id, label, Number(amount), currencySymbolRef.current).catch(() => {});
                        }
                        transactionListenersRef.current.forEach((handler) => {
                            try {
                                handler(payload);
                            } catch {
                                /* listener errors must not break the channel */
                            }
                        });
                        scheduleDebouncedRefetch();
                    }
                )
                .on(
                    'postgres_changes',
                    {
                        event: '*',
                        schema: 'public',
                        table: 'bank_accounts',
                        filter: `user_id=eq.${user.id}`,
                    },
                    () => {
                        scheduleDebouncedRefetch();
                    },
                )
                .subscribe();
        });

        return () => {
            cancelled = true;
            if (refetchDebounceRef.current) {
                clearTimeout(refetchDebounceRef.current);
                refetchDebounceRef.current = null;
            }
            if (channel) supabase.removeChannel(channel);
        };
    }, [scheduleDebouncedRefetch, realtimeTopic]);

    /** User-visible refresh (pull-to-refresh, retry buttons) — owns the spinner. */
    const refetch = useCallback(() => fetchData('refresh', true), [fetchData]);

    /** Focus/staleness top-up — silent, never drives the RefreshControl. */
    const refetchIfStale = useCallback(() => fetchData('background', false), [fetchData]);

    const updateBudget = useCallback(async (newBudget: number) => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return false;

            const { error } = await supabase
                .from('profiles')
                .update({ monthly_budget: newBudget })
                .eq('id', user.id);

            if (error) {
                console.error('Error updating budget:', error);
                return false;
            }

            // Update local state immediately for responsiveness. Functional
            // updater so this callback doesn't close over `data` — that keeps its
            // identity stable across refetches, so memoized cards that receive it
            // as a prop don't re-render on every dashboard tick.
            setData(prev => {
                if (!prev) return prev;
                const next = { ...prev, monthlyBudget: newBudget };
                if (baseDataRef.current) {
                    baseDataRef.current = { ...baseDataRef.current, monthlyBudget: newBudget };
                }
                return next;
            });

            return true;
        } catch (error) {
            console.error('Error updating budget:', error);
            return false;
        }
    }, []);

    // What this week would read with a different kept-aside amount: the same engine
    // run as the hero, with only that input changed. null before a live load (a
    // cached snapshot carries no inputs), so the editor simply shows no preview.
    const previewKeptAside = useCallback((amount: number): { weekLeft: number; covered: number | null } | null => {
        const inputs = stsInputsRef.current;
        if (!inputs) return null;
        const result = deriveSafeToSpend({ ...inputs, keptAside: amount, now: new Date() });
        return result.weekly ? { weekLeft: result.weekly.left, covered: result.keptAsideCovered ?? null } : null;
    }, []);

    return { data, loading, refreshing, error, refetch, refetchIfStale, updateBudget, lastFetchedAtRef, subscribeTransactionChanges, previewKeptAside };
}
