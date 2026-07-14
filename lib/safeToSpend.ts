// lib/safeToSpend.ts
//
// THE single source of truth for "daily safe to spend".
//
// Before this existed, the figure was derived independently in three places
// (the dashboard `hooks/useDashboardData.ts`, and the two Atlas context
// builders `hooks/useChatContext.ts` + `app/assistant/[id].tsx`). They shared
// only the leaf formula (calculateDailySafeToSpend); each re-implemented the
// *input* derivation — which transactions count as spend, the pay-cycle window,
// and the stretch-mode branch. That copy-paste silently drifted: a downward
// manual balance 'Adjustment' was excluded from spend on the dashboard but
// counted by one Atlas path, so the dashboard and Atlas reported different
// numbers for the same user.
//
// All three now call `deriveSafeToSpend`, so the definition lives in exactly one
// place and the surfaces can never diverge again. Change the rule here and every
// caller moves together.

import {
    getPayCycle,
    calculateDailySafeToSpend,
    calculateDailyAllowance,
    type PayCycle,
    type PaydayProfile,
} from '../utils/payCycle';
import { shouldUseStretchMode } from '../utils/paydayLogic';
import { isCountableSpend, isForeignLinkedTxn } from './transactionFilters';

export interface SafeToSpendProfile extends PaydayProfile {
    monthly_budget?: number | string | null;
    monthly_income?: number | string | null;
    stretch_horizon_days?: number | string | null;
}

export interface SafeToSpendTxn {
    amount: number | string | null | undefined;
    category?: string | null;
    created_at: string | Date;
    /** ISO currency of the row. Manual entries inherit the column default and
     *  are NOT a reliable currency signal (see homeCurrency handling below);
     *  linked-account rows carry the provider's real currency. */
    currency_code?: string | null;
    /** Set for linked open-banking transactions; null for manual entries. */
    bank_account_id?: string | null;
}

export interface SafeToSpendInputs {
    profile: SafeToSpendProfile | null | undefined;
    /**
     * Any transaction set that covers at least `payCycle.cycleStart` → now.
     * Positive rows, internal transfers (Manual Stash / Goal) and manual balance
     * 'Adjustment' rows are filtered out via isCountableSpend, so passing a
     * superset (e.g. the whole calendar month, or all-negative rows) is fine.
     */
    transactions: SafeToSpendTxn[];
    /** Sum of pots.amount_locked for SAVINGS pots (debt pots excluded). Only
     *  used by the stretch-mode branch. */
    totalLocked: number;
    /** manual_wallet_balance (legacy wallet_balance fallback). Only used by the
     *  stretch-mode branch. */
    walletBalance: number;
    /** Defaults to `new Date()`. Pass explicitly in tests for determinism. */
    now?: Date;
    /**
     * The user's home currency (profile.currency_code). When provided,
     * FOREIGN-currency LINKED-account transactions are excluded from the spend
     * sums: they cannot be added into a home-currency budget total without an
     * FX conversion we don't carry on the row (e.g. a €50 card purchase must not
     * subtract £50 from a GBP budget). Manual entries always count regardless of
     * their stored currency_code — the manual flow is single-currency and the
     * column merely inherits a default, so it is not a trustworthy signal.
     * Omit to preserve the legacy behaviour (count every countable row).
     */
    homeCurrency?: string | null;
}

export interface SafeToSpendResult {
    /** The headline daily safe-to-spend figure. */
    safeToSpend: number;
    /** The full per-day allowance the safe-to-spend ring drains against
     *  (= safeToSpend + todaySpending, unless the day is overspent). */
    dailyAllowance: number;
    /** Real spend since `payCycle.cycleStart` (excludes transfers/adjustments). */
    cycleSpent: number;
    /** Real spend since local midnight today. */
    todaySpending: number;
    isStretchMode: boolean;
    stretchHorizonDays: number;
    monthlyBudget: number;
    payCycle: PayCycle;
}

function startOfLocalDay(value: Date): Date {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function sumAbsSince(txns: SafeToSpendTxn[], since: Date): number {
    return txns
        .filter(t => new Date(t.created_at) >= since)
        .reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0);
}

/**
 * Does this transaction count toward the home-currency spend total?
 *
 * A row counts when it is countable spend (isCountableSpend excludes income,
 * internal transfers and manual 'Adjustment' rows) AND it is not a
 * foreign-currency linked-account transaction. The currency exclusion only
 * applies to bank_account_id rows: manual entries are home-currency by
 * construction even though their currency_code column carries a default.
 */
function countsTowardHomeSpend(t: SafeToSpendTxn, homeCurrency?: string | null): boolean {
    if (!isCountableSpend({ amount: t.amount, category: t.category })) return false;
    // Shared with the dashboard's spend/income tiles so the hero and the tiles
    // can never disagree about which foreign rows are excluded.
    if (isForeignLinkedTxn(t, homeCurrency)) return false;
    return true;
}

/**
 * Compute the daily safe-to-spend figure and its supporting numbers.
 *
 * Non-stretch users: spread the remaining monthly budget across the days left
 * in the pay cycle, minus what's already spent today.
 *
 * Stretch users (irregular income WITHOUT a monthly estimate): bypass cycle
 * math — the daily figure is (wallet − locked) ÷ stretch_horizon_days.
 */
export function deriveSafeToSpend(inputs: SafeToSpendInputs): SafeToSpendResult {
    const { profile, transactions, totalLocked, walletBalance } = inputs;
    const now = inputs.now ?? new Date();

    const payCycle = getPayCycle(profile ?? null, now);

    const realSpend = (transactions ?? []).filter(t =>
        countsTowardHomeSpend(t, inputs.homeCurrency),
    );
    const cycleSpent = sumAbsSince(realSpend, payCycle.cycleStart);
    const todaySpending = sumAbsSince(realSpend, startOfLocalDay(now));

    const isStretchMode = shouldUseStretchMode({
        pay_frequency: profile?.pay_frequency ?? null,
        monthly_income: profile?.monthly_income == null ? null : Number(profile.monthly_income),
    });
    const stretchHorizonDays = Number(profile?.stretch_horizon_days) || 30;
    const monthlyBudget = Number(profile?.monthly_budget) || 0;

    let safeToSpend: number;
    let dailyAllowance: number;
    if (isStretchMode) {
        safeToSpend = Math.max(0, (walletBalance - totalLocked) / Math.max(1, stretchHorizonDays));
        // In stretch mode the stretch figure IS the day's allowance.
        dailyAllowance = safeToSpend;
    } else {
        safeToSpend = calculateDailySafeToSpend(monthlyBudget, cycleSpent, todaySpending, payCycle.daysRemaining);
        dailyAllowance = calculateDailyAllowance(monthlyBudget, cycleSpent, todaySpending, payCycle.daysRemaining);
    }

    return {
        safeToSpend,
        dailyAllowance,
        cycleSpent,
        todaySpending,
        isStretchMode,
        stretchHorizonDays,
        monthlyBudget,
        payCycle,
    };
}
