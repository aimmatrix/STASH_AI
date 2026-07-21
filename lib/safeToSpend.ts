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
//
// 2026-07-17: two math upgrades, both applied here so every surface moves at
// once:
//   1. Upcoming-bill reserve — active subscriptions/BNPL plans whose billing
//      dates fall before the next payday (or within the stretch horizon) are
//      reserved off the top before spreading. Callers pass their fetched
//      `subscriptions` rows; omitting the input preserves the old behaviour.
//   2. Stretch-mode envelope — stretch users now get a start-of-day allowance
//      that their spending drains to zero, exactly like budget mode, instead
//      of a figure that barely moved when they spent (spend £50 → old figure
//      dropped £50/horizon ≈ £1.67).

import {
    getPayCycle,
    calculateDailyAllowance,
    cycleBudgetFromMonthly,
    type PayCycle,
    type PaydayProfile,
} from '../utils/payCycle';
import { shouldUseStretchMode } from '../utils/paydayLogic';
import { isCountableSpend, isForeignLinkedTxn } from './transactionFilters';
import { getNextCycleDate, type SubscriptionCycle } from './subscriptionCycle';
import { currencyMinorUnitFactor } from '../constants/Currencies';
import { manualWalletFromProfile } from './walletMath';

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
    merchant?: string | null;
    description?: string | null;
}

/**
 * The subset of a `subscriptions` row the bill reserve needs. Callers fetch
 * active rows and pass them straight through; all filtering (sample rows,
 * foreign-currency rows, inactive rows) happens here so every surface applies
 * identical rules.
 */
export interface SafeToSpendSubscription {
    amount: number | string | null | undefined;
    /** 'weekly' | 'biweekly' | 'monthly' | 'yearly' — defaults to monthly. */
    cycle?: string | null;
    billing_day?: number | string | null;
    next_billing_date?: string | Date | null;
    is_active?: boolean | null;
    /** First-run sample rows (lib/onboardingSeed.ts) — never real money. */
    is_sample?: boolean | null;
    /** Set only when the row is priced in its OWN currency (store-billed);
     *  null/absent = the user's display currency. */
    currency_code?: string | null;
    /** Finite BNPL plans: only the REMAINING installments are ever reserved. */
    is_bnpl?: boolean | null;
    bnpl_installment_count?: number | null;
    bnpl_installments_paid?: number | null;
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
    /** Sum of pots.amount_locked for SAVINGS pots (debt pots excluded).
     *  NO LONGER subtracted anywhere: `transfer_to_pot` already removes stashed
     *  money from manual_wallet_balance at transfer time, so subtracting pots
     *  again double-deducted the same move (2026-07 audit F4). Kept in the
     *  input shape so every surface still fetches/passes it for context. */
    totalLocked: number;
    /** manual_wallet_balance (legacy wallet_balance fallback) — SPENDABLE cash:
     *  pot/goal money has already left it at transfer time. Only used by the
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
    /**
     * Active subscription rows (subscriptions table). When provided, charges
     * due between today and the end of the window (next payday, or the stretch
     * horizon) are RESERVED off the top before spreading — the daily figure
     * stops offering money that a known bill will claim later in the cycle.
     * Omit to preserve the legacy behaviour (no reserve).
     */
    subscriptions?: SafeToSpendSubscription[] | null;
    /**
     * Known spendable liquid cash TODAY in the home currency: manual wallet +
     * home-currency linked cash accounts (see deriveLiquidCash). When provided,
     * budget mode caps the daily allowance by a cash constraint —
     * (start-of-day liquid − upcoming bills) ÷ days remaining — so the headline
     * can never offer budget the user doesn't hold in cash (2026-07 audit F3).
     * null/omitted = cash position unknown → no cap (legacy behaviour). Every
     * surface must derive this with deriveLiquidCash so they can't diverge.
     */
    liquidCash?: number | null;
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
    /** The budget actually spread across this pay cycle. Equals monthlyBudget
     *  for monthly cadences; weekly/biweekly cycles get the monthly figure
     *  prorated by the same divisors getNormalizedMonthly multiplies by
     *  (÷4.333 / ÷2.166). Use THIS — never monthlyBudget — for any cycle math. */
    cycleBudget: number;
    payCycle: PayCycle;
    /** Committed subscription/BNPL charges due before the window ends (next
     *  payday, or the stretch horizon) that were reserved off the top. 0 when
     *  no `subscriptions` input was provided. */
    upcomingBillsReserve: number;
    /** Which constraint produced the headline: 'budget' = budget pace,
     *  'cash' = the liquid-cash cap (or stretch mode, which is cash-based by
     *  definition), null = no cash input was provided so only budget pace ran. */
    limitingConstraint: 'budget' | 'cash' | null;
}

function startOfLocalDay(value: Date): Date {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function sumAbsSince(txns: SafeToSpendTxn[], since: Date): number {
    return txns
        .filter(t => new Date(t.created_at) >= since)
        .reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0);
}

/** Parse next_billing_date to a local calendar day. String values take the
 *  LEADING 'YYYY-MM-DD' (date-only columns AND toISOString()-stored
 *  timestamps) and build from parts — the same rule utils/payCycle.ts applies
 *  to next_payday, so a billing date and the payday boundary can never be
 *  pushed onto different calendar days by the reader's UTC offset. */
function parseBillingDay(value: string | Date | null | undefined): Date | null {
    if (!value) return null;
    if (value instanceof Date) return startOfLocalDay(value);
    const leadingDate = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (leadingDate) return new Date(Number(leadingDate[1]), Number(leadingDate[2]) - 1, Number(leadingDate[3]));
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : startOfLocalDay(parsed);
}

const KNOWN_CYCLES: ReadonlySet<string> = new Set(['weekly', 'biweekly', 'monthly', 'yearly']);

/**
 * Sum every committed subscription charge that falls in [from, untilExclusive).
 *
 * Rolls each subscription's billing cycle forward inside the window, so a
 * weekly £10 sub with three billing dates left before payday reserves £30, not
 * £10. Rules (identical for every surface):
 *   - inactive and first-run sample rows never count;
 *   - rows priced in a foreign currency are excluded when homeCurrency is
 *     known (a $9.99 store charge must not subtract £9.99 of budget) — rows
 *     without currency_code are home-currency by construction;
 *   - finite BNPL plans reserve at most their REMAINING installments;
 *   - a charge due TODAY still counts: when billing processes it
 *     (lib/subscriptionBilling.ts, run on dashboard load), next_billing_date
 *     advances out of the window and the real transaction takes over in
 *     cycleSpent/todaySpending. The double-count window is therefore transient
 *     (charge posted → next app open). Known residual: a linked-card charge
 *     whose merchant never fuzzy-matches the tracked sub leaves a stale
 *     next_billing_date, which conservatively UNDERSTATES safe-to-spend until
 *     billing/reconcile advances the row.
 */
function sumUpcomingBills(
    subscriptions: SafeToSpendSubscription[] | null | undefined,
    from: Date,
    untilExclusive: Date,
    homeCurrency?: string | null,
): number {
    if (!subscriptions?.length || untilExclusive <= from) return 0;

    let total = 0;
    for (const sub of subscriptions) {
        if (sub.is_active === false || sub.is_sample === true) continue;
        if (homeCurrency && sub.currency_code
            && sub.currency_code.toUpperCase() !== homeCurrency.toUpperCase()) continue;

        const amount = Number(sub.amount);
        if (!Number.isFinite(amount) || amount <= 0) continue;

        let due = parseBillingDay(sub.next_billing_date);
        if (!due) continue;

        const rawCycle = String(sub.cycle ?? 'monthly').toLowerCase();
        const cycle = (KNOWN_CYCLES.has(rawCycle) ? rawCycle : 'monthly') as SubscriptionCycle;
        const billingDayNum = Number(sub.billing_day);
        const billingDay = Number.isFinite(billingDayNum) && billingDayNum >= 1
            ? Math.min(31, Math.floor(billingDayNum))
            : due.getDate();

        // Finite BNPL plans only ever charge their remaining installments —
        // a weekly plan with 1 payment left must not reserve 4 weeks of it.
        const installmentsLeft = sub.is_bnpl === true && Number.isFinite(Number(sub.bnpl_installment_count))
            ? Math.max(0, Number(sub.bnpl_installment_count) - (Number(sub.bnpl_installments_paid) || 0))
            : Infinity;

        // Walk the billing cycle across the window. The guard bounds a stale
        // next_billing_date far in the past (weekly sub untouched for a year).
        let counted = 0;
        for (let guard = 0; due < untilExclusive && counted < installmentsLeft && guard < 120; guard++) {
            if (due >= from) {
                total += amount;
                counted++;
            }
            due = startOfLocalDay(getNextCycleDate(due, cycle, billingDay));
        }
    }
    return total;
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
    if (!isCountableSpend(t)) return false;
    // Shared with the dashboard's spend/income tiles so the hero and the tiles
    // can never disagree about which foreign rows are excluded.
    if (isForeignLinkedTxn(t, homeCurrency)) return false;
    return true;
}

/**
 * Compute the daily safe-to-spend figure and its supporting numbers.
 *
 * Non-stretch users: reserve committed upcoming bills (when `subscriptions` is
 * provided), spread the remaining cycle budget across the days left in the
 * pay cycle, minus what's already spent today — then, when the cash position
 * is known (`liquidCash` provided), cap that allowance by
 * (start-of-day liquid − bills reserve) ÷ days remaining, so the headline is
 * the LOWER of budget pace and cash-after-commitments (audit F3).
 *
 * Stretch users (irregular income WITHOUT a monthly estimate): bypass cycle
 * math — the day's allowance is (start-of-day wallet − bills due within the
 * horizon) ÷ stretch_horizon_days, and the headline drains by today's
 * spending exactly like budget mode. The wallet is rebuilt to its
 * start-of-day value by adding back today's MANUAL spend (the balance trigger
 * already deducted it), so the allowance stays stable through the day instead
 * of shrinking a little with every purchase. Pot money is NOT subtracted —
 * the wallet is already net of it (audit F4).
 */
export function deriveSafeToSpend(inputs: SafeToSpendInputs): SafeToSpendResult {
    // NOTE: inputs.totalLocked is intentionally NOT read — the wallet is
    // already net of pot money (audit F4); the field stays on the input shape
    // for the context surfaces that display it.
    const { profile, transactions, walletBalance } = inputs;
    const now = inputs.now ?? new Date();

    const payCycle = getPayCycle(profile ?? null, now);
    const todayStart = startOfLocalDay(now);

    const realSpend = (transactions ?? []).filter(t =>
        countsTowardHomeSpend(t, inputs.homeCurrency),
    );
    const cycleSpent = sumAbsSince(realSpend, payCycle.cycleStart);
    const todaySpending = sumAbsSince(realSpend, todayStart);

    const isStretchMode = shouldUseStretchMode({
        pay_frequency: profile?.pay_frequency ?? null,
        monthly_income: profile?.monthly_income == null ? null : Number(profile.monthly_income),
    });
    const stretchHorizonDays = Number(profile?.stretch_horizon_days) || 30;
    const monthlyBudget = Number(profile?.monthly_budget) || 0;

    // A weekly/bi-weekly cycle spreads one week's (fortnight's) share of the
    // monthly budget — shared rule in utils/payCycle.ts.
    const cycleBudget = cycleBudgetFromMonthly(monthlyBudget, payCycle.cadence);

    // Manual spend already left the wallet via the balance trigger; linked
    // (bank_account_id) spend never touches the manual wallet. Adding back
    // only the manual portion reconstructs a start-of-day cash figure.
    const todayManualSpending = sumAbsSince(realSpend.filter(t => !t.bank_account_id), todayStart);

    let safeToSpend: number;
    let dailyAllowance: number;
    let upcomingBillsReserve: number;
    let limitingConstraint: SafeToSpendResult['limitingConstraint'];
    if (isStretchMode) {
        const horizonEnd = new Date(todayStart);
        horizonEnd.setDate(horizonEnd.getDate() + Math.max(1, stretchHorizonDays));
        upcomingBillsReserve = sumUpcomingBills(inputs.subscriptions, todayStart, horizonEnd, inputs.homeCurrency);

        // The wallet is already NET of pot/goal money (transfer_to_pot removes
        // it at transfer time), so nothing else is subtracted here — deducting
        // totalLocked again double-counted every stash (audit F4).
        const startOfDayWallet = walletBalance + todayManualSpending;

        dailyAllowance = Math.max(0,
            (startOfDayWallet - upcomingBillsReserve) / Math.max(1, stretchHorizonDays));
        safeToSpend = Math.max(0, dailyAllowance - todaySpending);
        limitingConstraint = 'cash';
    } else {
        upcomingBillsReserve = sumUpcomingBills(inputs.subscriptions, todayStart, payCycle.nextPayday, inputs.homeCurrency);
        const budgetAllowance = calculateDailyAllowance(cycleBudget, cycleSpent, todaySpending, payCycle.daysRemaining, upcomingBillsReserve);

        // Cash constraint (audit F3): the budget pace is only safe when the
        // user actually holds the cash. Start-of-day liquid (minus the same
        // bill reserve) spread across the remaining days caps the allowance.
        // Unknown cash position (liquidCash == null) → budget pace stands.
        if (inputs.liquidCash != null && Number.isFinite(Number(inputs.liquidCash))) {
            const startOfDayLiquid = Number(inputs.liquidCash) + todayManualSpending;
            const cashAllowance = Math.max(0,
                (startOfDayLiquid - upcomingBillsReserve) / Math.max(1, payCycle.daysRemaining));
            dailyAllowance = Math.min(budgetAllowance, cashAllowance);
            limitingConstraint = cashAllowance < budgetAllowance ? 'cash' : 'budget';
        } else {
            dailyAllowance = budgetAllowance;
            limitingConstraint = null;
        }
        safeToSpend = dailyAllowance <= 0 ? 0 : Math.max(0, dailyAllowance - todaySpending);
    }

    return {
        safeToSpend,
        dailyAllowance,
        cycleSpent,
        todaySpending,
        isStretchMode,
        stretchHorizonDays,
        monthlyBudget,
        cycleBudget,
        payCycle,
        upcomingBillsReserve,
        limitingConstraint,
    };
}

/**
 * THE single rule for the `liquidCash` input above — every surface derives it
 * through here so the dashboard, Atlas (text + voice), Solon and exports can
 * never disagree on what "cash" means.
 *
 * liquid = manual wallet (spendable, already net of pots/goals)
 *        + home-currency LINKED cash accounts (TRANSACTION/SAVINGS,
 *          balance_minor at each currency's own minor-unit factor —
 *          negative/overdrawn balances included at their real value).
 *
 * Returns null ("unknown — don't cap") when there is no POSITIVE cash signal:
 * the wallet is 0 AND no home-currency cash account exists. A zero wallet
 * cannot count as a signal on its own — both wallet columns are NUMERIC
 * DEFAULT 0 in Postgres, so every profile that never used the manual wallet
 * reads 0, indistinguishable from a deliberate £0; treating that as "known:
 * £0" would zero the headline for every wallet-less budget user (review M1).
 * Foreign-currency accounts are never summed (a €50 balance is not £50), and
 * when homeCurrency itself is unknown NO linked account is summed (we can't
 * tell home from foreign — review m1): a user with only unclassifiable
 * accounts stays uncapped rather than capped by mixed-currency arithmetic.
 */
export function deriveLiquidCash(opts: {
    profile: {
        manual_wallet_balance?: number | string | null;
        wallet_balance?: number | string | null;
    } | null | undefined;
    /** Non-hidden bank_accounts rows; credit cards are ignored here. */
    cashAccounts?: {
        account_type?: string | null;
        balance_minor?: number | string | null;
        currency?: string | null;
    }[] | null;
    homeCurrency?: string | null;
}): number | null {
    const { profile, cashAccounts, homeCurrency } = opts;
    const wallet = manualWalletFromProfile(profile);

    const home = (homeCurrency ?? '').toUpperCase();
    let linkedCash = 0;
    let hasHomeCashAccount = false;
    if (home) {
        for (const acc of cashAccounts ?? []) {
            const type = (acc.account_type ?? '').toUpperCase();
            if (type !== 'TRANSACTION' && type !== 'SAVINGS') continue;
            const accCur = (acc.currency ?? home).toUpperCase();
            if (accCur !== home) continue;
            hasHomeCashAccount = true;
            linkedCash += Number(acc.balance_minor ?? 0) / currencyMinorUnitFactor(accCur);
        }
    }

    if (wallet === 0 && !hasHomeCashAccount) return null;
    return wallet + linkedCash;
}
