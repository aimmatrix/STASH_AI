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
// 2026-07-29: charge-day smoothing. The reserve above holds a bill back all
// cycle, but the day it posted the real transaction ALSO drained the day's
// headline — so £40 of subscriptions zeroed a £15/day figure that had already
// accounted for them. Tracked subscription charges are now folded into
// spend-before-today instead of today's drain (sumTrackedSubscriptionCharges),
// so the daily figure is continuous across the reserve→spend handoff while the
// cycle total stays exact to the penny.
//
// 2026-07-29: priority-weighted TARGET RESERVATION. Until now `goals.priority`
// had zero effect on this number — a goal only reduced spendable money after
// cash was physically moved into it, so a HIGH target due in 60 days changed
// nothing about today. Every active DATED target now computes the daily
// contribution its deadline needs, weights it by priority (1 / 0.5 / 0.2 — see
// lib/goalReserve.ts for the rationale) and reserves it off the allowance,
// capped at half the day and NEVER double-counting money already in the goal.
//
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
import { billingDateMatches, merchantsMatchReconcile } from './subscriptionReconcile';
import { currencyMinorUnitFactor } from '../constants/Currencies';
import { manualWalletFromProfile } from './walletMath';
import { deriveGoalReserve, type GoalReserveResult, type ReservableGoal } from './goalReserve';
import type { GoalPriority } from './goalPriority';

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
    /** Used to match a posted charge back to this tracked bill on charge day
     *  (see sumTrackedSubscriptionCharges). Absent = never matchable. */
    merchant?: string | null;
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
    /**
     * Owned + joined-shared goals. When provided, each active DATED target's
     * required daily contribution is weighted by its priority and reserved off
     * the daily allowance (lib/goalReserve.ts) — this is what makes
     * `goals.priority` change the headline instead of only routing spare money.
     * Omit to preserve the legacy behaviour (goals affect nothing until money
     * is physically moved into them).
     *
     * The reservation is computed on REMAINING (target − current) only, so money
     * already transferred into a goal — which has ALREADY left the wallet and
     * the liquid-cash figure this function is derived from — is never charged
     * twice. See guardrail 1 in lib/goalReserve.ts.
     */
    goals?: ReservableGoal[] | null;
    /** goal_id → the VIEWER's priority, for SHARED goals (goal_member_prefs).
     *  Shared-goal priority is per-viewer and is NOT on the goal row — always
     *  pass this alongside `goals` (see lib/goalPriority.resolveGoalPriority). */
    goalPriorityPrefs?: Map<string, GoalPriority> | Record<string, GoalPriority>;
    /**
     * profiles.sts_reserve_basis. Gates the SUBTRACTION only: the goal reserve is
     * still computed and returned in `goalReserve`, it is just not taken off the
     * allowance (or the projected-tomorrow figure), and `goalReservePerDay` reads
     * 0 because nothing was held back. Anything other than an explicit `false`
     * reserves, so a missing column or an older row never quietly inflates the
     * number. Mirrors supabase/functions/cashflow-summary (`reserveForTargets`);
     * a future toggle must change both. Load it with loadGoalReserveInputs.
     */
    reserveForTargets?: boolean;
}

export interface SafeToSpendResult {
    /** The headline daily safe-to-spend figure. */
    safeToSpend: number;
    /** The full per-day allowance the safe-to-spend ring drains against
     *  (= safeToSpend + todaySpending, unless the day is overspent). */
    dailyAllowance: number;
    /** Real spend since `payCycle.cycleStart` (excludes transfers/adjustments).
     *  INCLUDES tracked subscription charges — they are real money out of the
     *  cycle; they are only excluded from the DAY's headline. */
    cycleSpent: number;
    /** DISCRETIONARY spend since local midnight today: real spend minus tracked
     *  subscription charges (`todaySubscriptionCharges`). This is the figure the
     *  headline drains against, so `dailyAllowance = safeToSpend + todaySpending`
     *  still holds for the ring. Use `todayTotalSpending` for "what left my
     *  account today". */
    todaySpending: number;
    /** Every real outflow since local midnight, subscriptions included. */
    todayTotalSpending: number;
    /** The part of today's spend that matched an active tracked subscription and
     *  was therefore treated as pre-committed (folded into spend-before-today
     *  rather than drained from today's headline). */
    todaySubscriptionCharges: number;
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
    /**
     * Priority-weighted target reservation actually taken off the daily
     * allowance (0 when no `goals` input was provided). Capped at
     * GOAL_RESERVE_MAX_FRACTION of the allowance — read `goalReserve.capped` to
     * find out whether the user's targets asked for more than they can have.
     */
    goalReservePerDay: number;
    /** The full reservation breakdown: what each target asked for, what was
     *  applied, whether the cap bound, and the per-target lines. Surfaces the
     *  cap rather than silently clamping it. */
    goalReserve: GoalReserveResult;
    /** Which constraint produced the headline: 'budget' = budget pace,
     *  'cash' = the liquid-cash cap (or stretch mode, which is cash-based by
     *  definition), null = no cash input was provided so only budget pace ran. */
    limitingConstraint: 'budget' | 'cash' | null;
    /** Tomorrow's per-day allowance if no further money moves today: the same
     *  branch pipeline re-run with today's spend folded into the cycle, zero
     *  spend-so-far, and one fewer remaining day (stretch mode keeps its
     *  rolling horizon). The goal reserve is re-derived against the projected
     *  base so the figure matches what the hero will actually show tomorrow.
     *  `null` when tomorrow starts a NEW pay cycle (daysRemaining <= 1) —
     *  next cycle's allowance depends on payday, not on today's pace. The
     *  overspent-day hero note ("£X/day for the next N days") reads THIS,
     *  never an ad-hoc division. */
    projectedTomorrowAllowance: number | null;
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
 *     cycleSpent. The double-count window is therefore transient (charge
 *     posted → next app open), and the handoff no longer moves the headline:
 *     sumTrackedSubscriptionCharges keeps the charge out of the DAY's drain so
 *     the daily figure is continuous across charge day. Known residual: a
 *     linked-card charge whose merchant never fuzzy-matches the tracked sub
 *     leaves a stale next_billing_date, which conservatively UNDERSTATES
 *     safe-to-spend until billing/reconcile advances the row.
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

/** The marker lib/subscriptionBilling.ts writes on every auto-billed row
 *  (`${merchant} – auto-billed subscription`). Matched case-insensitively and
 *  dash-agnostically so a copy written with a hyphen still reads as auto-billed. */
const AUTO_BILLED_MARKER = /auto-?billed subscription/i;

/** Local calendar day of a transaction as 'YYYY-MM-DD' — the shape
 *  billingDateMatches expects (it re-reads the string at 12:00Z, so the day can
 *  never slip across a timezone boundary). */
function localDateISO(value: string | Date): string {
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Same eligibility rules sumUpcomingBills applies, so a bill can never be
 *  reserved by one side and refused by the other. */
function isReservableSub(sub: SafeToSpendSubscription, homeCurrency?: string | null): boolean {
    if (sub.is_active === false || sub.is_sample === true) return false;
    if (homeCurrency && sub.currency_code
        && sub.currency_code.toUpperCase() !== homeCurrency.toUpperCase()) return false;
    const amount = Number(sub.amount);
    if (!Number.isFinite(amount) || amount <= 0) return false;
    // No parseable billing date = sumUpcomingBills reserved nothing for this row
    // (`if (!due) continue`), so a charge at that merchant is fresh spending.
    if (!parseBillingDay(sub.next_billing_date)) return false;
    // A finished BNPL plan reserves nothing, so a later charge at that merchant
    // is fresh spending — reclassifying it would jump the headline UP.
    if (sub.is_bnpl === true && Number.isFinite(Number(sub.bnpl_installment_count))) {
        const left = Number(sub.bnpl_installment_count) - (Number(sub.bnpl_installments_paid) || 0);
        if (left <= 0) return false;
    }
    return true;
}

/** Does this posted charge look like it came from `sub`? Merchant must match
 *  (fuzzy, the same rule scan reconciliation uses), and the date must sit on
 *  the subscription's schedule — unless our own biller wrote the row, which is
 *  proof of origin and may legitimately post late after a catch-up. */
function chargeBelongsToSub(t: SafeToSpendTxn, sub: SafeToSpendSubscription): boolean {
    if (!sub.merchant || !t.merchant) return false;
    if (!merchantsMatchReconcile(t.merchant, sub.merchant)) return false;
    if (AUTO_BILLED_MARKER.test(t.description ?? '')) return true;

    const dateISO = localDateISO(t.created_at);
    if (!dateISO) return false;
    // Same fallback sumUpcomingBills uses: a missing/zero billing_day is read
    // off next_billing_date. Passing 0 through instead would make
    // billingDateMatches substitute the CHARGE's own day, which matches every
    // date — turning the schedule gate off and letting an ordinary purchase at
    // the merchant absorb the subscription's amount on any day of the cycle.
    const billingDayNum = Number(sub.billing_day);
    const dueDay = parseBillingDay(sub.next_billing_date);
    return billingDateMatches(
        {
            id: '',
            merchant: sub.merchant,
            amount: Number(sub.amount),
            billing_day: Number.isFinite(billingDayNum) && billingDayNum >= 1
                ? Math.min(31, Math.floor(billingDayNum))
                : (dueDay ? dueDay.getDate() : 0),
            cycle: (String(sub.cycle ?? 'monthly').toLowerCase() as SubscriptionCycle),
            next_billing_date: typeof sub.next_billing_date === 'string'
                ? sub.next_billing_date
                : (sub.next_billing_date instanceof Date ? sub.next_billing_date.toISOString() : ''),
        },
        dateISO,
    );
}

/**
 * How much of `txns` is a TRACKED subscription charge rather than discretionary
 * spending — i.e. money the budget had already reserved via sumUpcomingBills
 * before the charge posted.
 *
 * Charge day is the handoff: billing inserts a real transaction and advances
 * next_billing_date, so the bill leaves the reserve and lands in spend. Without
 * this split the full bill is subtracted from the DAY's headline as if it were
 * impulse spend (£40 of subs zeroes a £15/day allowance), even though the
 * budget had accounted for it all cycle. The amount returned here is folded
 * into `spentBeforeToday` instead — it still reduces the cycle's remaining
 * money to the penny, it just doesn't hit today's figure.
 *
 * Bounded by construction (cap protection): each eligible subscription can
 * absorb AT MOST its own `amount`, and only once. So an extra £200 Amazon
 * purchase on the day the £8 Amazon sub bills reclassifies £8, never £200 —
 * and the closest-amount charge wins the match, so the real sub charge takes
 * the budget ahead of an unrelated purchase at the same merchant.
 *
 * `manual` is the portion that came from manual (non-linked) rows: those left
 * the manual wallet via the balance trigger, so the start-of-day cash rebuild
 * must NOT add them back — the money genuinely went to the bill.
 */
function sumTrackedSubscriptionCharges(
    txns: SafeToSpendTxn[],
    subscriptions: SafeToSpendSubscription[] | null | undefined,
    homeCurrency?: string | null,
): { total: number; manual: number } {
    if (!subscriptions?.length || !txns.length) return { total: 0, manual: 0 };

    const consumed = new Set<SafeToSpendTxn>();
    let total = 0;
    let manual = 0;

    for (const sub of subscriptions) {
        if (!isReservableSub(sub, homeCurrency)) continue;
        const subAmount = Number(sub.amount);

        let best: SafeToSpendTxn | null = null;
        let bestDelta = Infinity;
        for (const t of txns) {
            if (consumed.has(t)) continue;
            const amt = Math.abs(Number(t.amount));
            if (!Number.isFinite(amt) || amt <= 0) continue;
            if (!chargeBelongsToSub(t, sub)) continue;
            const delta = Math.abs(amt - subAmount);
            if (delta < bestDelta) {
                best = t;
                bestDelta = delta;
            }
        }
        if (!best) continue;

        consumed.add(best);
        const take = Math.min(Math.abs(Number(best.amount)), subAmount);
        total += take;
        if (!best.bank_account_id) manual += take;
    }

    return { total, manual };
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
    const todayTotalSpending = sumAbsSince(realSpend, todayStart);

    // Charge-day smoothing: a bill the reserve has been holding back all cycle
    // must not ALSO drain the day it finally posts. Split today's spend into
    // discretionary vs already-committed; the committed part is folded into
    // spend-before-today below, so the cycle total stays exact.
    const todaySubCharges = sumTrackedSubscriptionCharges(
        realSpend.filter(t => new Date(t.created_at) >= todayStart),
        inputs.subscriptions,
        inputs.homeCurrency,
    );
    const todaySpending = Math.max(0, todayTotalSpending - todaySubCharges.total);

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
    //
    // Tracked subscription charges are deliberately NOT added back: yesterday
    // the bill sat in the reserve, so the cash constraint was already
    // (cash − bill) ÷ days. Rebuilding the wallet as if the bill hadn't been
    // paid, now that the reserve has released it, would jump the figure UP on
    // charge day — the mirror image of the drop this fix removes.
    const todayManualSpending = Math.max(0,
        sumAbsSince(realSpend.filter(t => !t.bank_account_id), todayStart) - todaySubCharges.manual);

    let safeToSpend: number;
    let dailyAllowance: number;
    let upcomingBillsReserve: number;
    let limitingConstraint: SafeToSpendResult['limitingConstraint'];
    // Tomorrow's base allowance (pre goal-reserve), mirroring whichever branch
    // ran. The bill reserve is reused as-is. In BUDGET mode that is strictly
    // conservative: today's window [today, payday) contains tomorrow's, so the
    // reused reserve can only be >= tomorrow's true one (understating, never
    // overstating). In STRETCH mode the horizon ROLLS — tomorrow's window
    // drops today and gains day H, so a bill on that far boundary makes the
    // reused reserve too small by amount/H (pennies/day on a 30-day horizon).
    // Accepted drift: the morning refresh recomputes exactly, and resumming
    // the window here would duplicate sumUpcomingBills for a boundary case.
    let projectedBase: number | null;
    if (isStretchMode) {
        const horizonEnd = new Date(todayStart);
        horizonEnd.setDate(horizonEnd.getDate() + Math.max(1, stretchHorizonDays));
        upcomingBillsReserve = sumUpcomingBills(inputs.subscriptions, todayStart, horizonEnd, inputs.homeCurrency);

        // The wallet is already NET of pot/goal money (transfer_to_pot removes
        // it at transfer time), so nothing else is subtracted here — deducting
        // totalLocked again double-counted every stash (audit F4).
        //
        // Cash basis (audit 2026-08-27): prefer the FULL liquid position —
        // manual wallet + home-currency linked current accounts, the same
        // deriveLiquidCash figure the budget branch caps against. Stretch-mode
        // users are exactly the cohort most likely to live off a linked
        // account, and reading only the manual wallet made their headline
        // blind to it (a £50 wallet beside a £1,200 linked account showed
        // £1.67/day). Unknown liquid (null) keeps the manual wallet, as before.
        // Only the MANUAL portion of today's spend is added back to
        // reconstruct start-of-day, mirroring the budget branch: linked
        // balances refresh on sync, not per transaction, so a linked add-back
        // would double-count whenever the balance hasn't synced today yet.
        const stretchCashBasis =
            inputs.liquidCash != null && Number.isFinite(Number(inputs.liquidCash))
                ? Number(inputs.liquidCash)
                : walletBalance;
        const startOfDayWallet = stretchCashBasis + todayManualSpending;

        dailyAllowance = Math.max(0,
            (startOfDayWallet - upcomingBillsReserve) / Math.max(1, stretchHorizonDays));
        safeToSpend = Math.max(0, dailyAllowance - todaySpending);
        limitingConstraint = 'cash';

        // Tomorrow: the cash basis (already net of today's manual spend — no
        // add-back) spread over the SAME rolling horizon.
        projectedBase = Math.max(0,
            (stretchCashBasis - upcomingBillsReserve) / Math.max(1, stretchHorizonDays));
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
            // No budget (known date, unknown amount — pocket money that varies)
            // must not min() with a £0 budget pace, or safe-to-spend collapses
            // even when the wallet has cash to last until the next drop.
            if (cycleBudget <= 0) {
                dailyAllowance = cashAllowance;
                limitingConstraint = 'cash';
            } else {
                dailyAllowance = Math.min(budgetAllowance, cashAllowance);
                limitingConstraint = cashAllowance < budgetAllowance ? 'cash' : 'budget';
            }
        } else {
            dailyAllowance = budgetAllowance;
            limitingConstraint = null;
        }
        safeToSpend = dailyAllowance <= 0 ? 0 : Math.max(0, dailyAllowance - todaySpending);

        // Tomorrow, composed the same way: today's spend folds into the cycle
        // (spentBeforeToday' = cycleSpent, todaySpending' = 0), one fewer day.
        // daysRemaining <= 1 means tomorrow is a NEW cycle — no projection.
        if (payCycle.daysRemaining <= 1) {
            projectedBase = null;
        } else {
            const tomorrowDays = payCycle.daysRemaining - 1;
            const tomorrowBudget = calculateDailyAllowance(
                cycleBudget, cycleSpent, 0, tomorrowDays, upcomingBillsReserve);
            if (inputs.liquidCash != null && Number.isFinite(Number(inputs.liquidCash))) {
                // Current liquid IS tomorrow's start-of-day figure (today's
                // manual spend has already left it — no add-back).
                const tomorrowCash = Math.max(0,
                    (Number(inputs.liquidCash) - upcomingBillsReserve) / tomorrowDays);
                projectedBase = cycleBudget <= 0
                    ? tomorrowCash
                    : Math.min(tomorrowBudget, tomorrowCash);
            } else {
                projectedBase = tomorrowBudget;
            }
        }
    }

    // Priority-weighted target reservation (lib/goalReserve.ts). Applied LAST,
    // to the allowance both modes have already produced, so it composes with the
    // bill reserve and the cash cap instead of racing them: bills come off the
    // pot first (they're contractual), the cash cap decides what the day can
    // honestly offer, and targets then claim a bounded share of what's left.
    //
    // Money already inside a goal is NOT re-charged here: the reservation is
    // derived from REMAINING only, and the wallet/liquidCash inputs above are
    // already net of every transfer that produced `current_amount`.
    const goalReserve = deriveGoalReserve({
        goals: inputs.goals,
        viewerPrefs: inputs.goalPriorityPrefs,
        now,
        homeCurrency: inputs.homeCurrency,
        allowancePerDay: dailyAllowance,
    });
    const reserveApplies = inputs.reserveForTargets !== false;
    const goalReserveHeldBackPerDay = reserveApplies ? goalReserve.appliedPerDay : 0;
    if (goalReserveHeldBackPerDay > 0) {
        dailyAllowance = Math.max(0, dailyAllowance - goalReserveHeldBackPerDay);
        safeToSpend = dailyAllowance <= 0 ? 0 : Math.max(0, dailyAllowance - todaySpending);
    }

    // The projection takes the SAME goal haircut, re-derived against its own
    // base — the reserve is a capped fraction of the allowance, so reusing
    // today's absolute figure would over- or under-reserve tomorrow.
    let projectedTomorrowAllowance = projectedBase;
    if (projectedBase != null && projectedBase > 0 && goalReserveHeldBackPerDay > 0) {
        // Derived from TOMORROW's vantage, not today's — a goal's per-day ask
        // is remaining/daysUntilTarget, so passing today's `now` would leave
        // one day too many and under-reserve (overstating the note's figure).
        // A goal due tomorrow correctly drops out: tomorrow's real derivation
        // will exclude it too, and matching that derivation is the whole point.
        const tomorrowStart = new Date(todayStart);
        tomorrowStart.setDate(tomorrowStart.getDate() + 1);
        const projectedReserve = deriveGoalReserve({
            goals: inputs.goals,
            viewerPrefs: inputs.goalPriorityPrefs,
            now: tomorrowStart,
            homeCurrency: inputs.homeCurrency,
            allowancePerDay: projectedBase,
        });
        projectedTomorrowAllowance = Math.max(0, projectedBase - projectedReserve.appliedPerDay);
    }

    return {
        safeToSpend,
        dailyAllowance,
        cycleSpent,
        todaySpending,
        todayTotalSpending,
        todaySubscriptionCharges: todaySubCharges.total,
        isStretchMode,
        stretchHorizonDays,
        monthlyBudget,
        cycleBudget,
        payCycle,
        upcomingBillsReserve,
        goalReservePerDay: goalReserveHeldBackPerDay,
        goalReserve,
        limitingConstraint,
        projectedTomorrowAllowance,
    };
}

/**
 * THE single rule for the `liquidCash` input above — every surface derives it
 * through here so the dashboard, Atlas (text + voice), Solon and exports can
 * never disagree on what "cash" means.
 *
 * liquid = manual wallet (spendable, already net of pots/goals)
 *        + home-currency LINKED current accounts (TRANSACTION only,
 *          balance_minor at each currency's own minor-unit factor —
 *          negative/overdrawn balances included at their real value).
 *
 * SAVINGS-type linked accounts are deliberately EXCLUDED from spendable cash
 * (audit 2026-08-27): TrueLayer surfaces bank-native pots (e.g. a locked Monzo
 * "Holiday" pot) as separate SAVINGS accounts, and counting them inflated the
 * headline with money the user has explicitly set aside — the same class of
 * double-count the "wallet = net-of-pots" rule (audit F4) exists to prevent.
 * A genuine savings account is also not day-to-day spendable money; it still
 * shows as its own pager page, it just doesn't raise today's allowance. A
 * SAVINGS account still counts as a cash SIGNAL (hasHomeCashAccount) so a
 * savings-only user reads "known: wallet only", not "unknown — uncapped".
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
            // SAVINGS = signal only, never spendable (pots gotcha — see doc).
            if (type === 'TRANSACTION') {
                linkedCash += Number(acc.balance_minor ?? 0) / currencyMinorUnitFactor(accCur);
            }
        }
    }

    if (wallet === 0 && !hasHomeCashAccount) return null;
    return wallet + linkedCash;
}
