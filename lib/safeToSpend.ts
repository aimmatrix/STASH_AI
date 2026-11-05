// lib/safeToSpend.ts
//
// THE single source of truth for "daily safe to spend" — and, since 2026-10-06, for the
// WEEKLY figure the home hero headlines (`result.weekly`, lib/weeklySafeToSpend.ts):
// the same pool re-read over the Monday–Sunday week, never a second rule.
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
// (Superseded for BUDGET mode by the 2026-09-29 per-cycle hold below; stretch
// mode still works exactly this way.) Priority still decides how much each dated
// goal contributes (high 1.0 / medium 0.5 / low 0.2, capped); the per-cycle hold
// is only the MECHANISM. `reserveForTargets` (profiles.sts_reserve_basis) gates
// whether either the hold or the haircut is subtracted at all.
//
// 2026-09-29 (audit A2): the goal reserve in BUDGET mode is now a per-CYCLE
// HOLD taken out of the pool, not a per-day haircut. The old haircut never left
// the pool, so unspent reserve rolled forward: £900/30d with a £10/day target
// drifted £20 → £61 by day 30 with £889 of £900 spent, funding a goal RAISED
// the headline, and the reserve vanished on the due date. Now:
//
//     X = Σ_g weight_g × R0_g × min(1, O_g / N_g)      (lib/goalReserve.ts)
//     budgetPace = (cycleBudget − spentBeforeToday − upcomingBills − X) / daysRemaining
//     cashPace   = (startOfDayLiquid − upcomingBills − unfundedHold) / daysRemaining
//     unfundedHold = min( Σ_g max(0, X_g' − ownContributed_g), ½ × cashBasis )
//     cashBasis    = startOfDayLiquid + spentBeforeToday
//                    − upcomingBills − billsAlreadyChargedThisCycle
//
// X is FIXED for the pay cycle (R0 = remaining at cycle START, so paying into a
// goal mid-cycle does not move it), capped at ½ × (cycleBudget − bills) for the
// whole cycle. A user who spends exactly the headline every day sees a FLAT
// headline (≈ pace − X/T) and ≈ X of the budget unspent at payday.
//
// CASH-SIDE CAP BASIS IS STABLE (audit 2026-09-29, review finding 2). The cash
// side used to cap the hold at ½ × (start-of-day cash − bills), recomputed daily
// — so as the user spent, the cap SHRANK and released held money (£900 budget,
// £400 cash, £300 hold: day 1 reserved £200; spending each day's allowance left
// only £41 at payday while the headline climbed £6.67 → £41.03). cashBasis is
// now an approximation of the cycle-START discretionary cash that does not move
// when money is spent: spend since cycleStart already left the wallet, so
// liquid + that spend is conserved (start-of-day liquid + spentBeforeToday).
// Effect of each other cash movement:
//   • Spending (manual, or linked spend once synced): none — that is the point.
//   • A tracked bill posting mid-cycle: its cash is added back through
//     spentBeforeToday, and the same bill is deducted through
//     billsAlreadyChargedThisCycle (sumTrackedSubscriptionCharges, each
//     subscription counted once), so the basis does not rise when a bill posts.
//     Between a charge posting and next_billing_date advancing the bill sits in
//     both upcomingBills and the charged sum — a transient over-hold, never an
//     under-hold. (Every posted charge counts, however often it repeats in the
//     cycle — a weekly sub charged twice, or a bill whose subscription row was
//     later cancelled but whose auto-billed row remains — see billsThisCycle.)
//   • Funding a goal: a transfer is not spend, so the wallet — and with it the
//     basis — falls by C. The UNFUNDED hold falls by C (it only shrinks for
//     actual funding), but a cap-BOUND hold falls by only ½ × C, so on the cash
//     side funding lowers the headline by ½ × C ÷ days in that regime (exactly
//     neutral whenever the cap is not binding). Pinned in goalCycleHold.test.
//   • Income landing mid-cycle, a balance check-in / manual adjustment, a pot
//     stash or any other non-spend wallet movement DOES move the basis (more
//     cash → more hold capacity, and the reverse): those are real changes to the
//     cash position, not spending.
// The BUDGET-side cap basis is stable the same way (audit P2-C):
//   capBasis = cycleBudget − billsStillDue − billsAlreadyPosted
// so a bill moving from "due" to "posted" does not move a cap-BOUND hold.
// Funding a goal is headline-neutral on the BUDGET side (a transfer is not spend
// and X does not move).
//
// A target whose date is on/after cycleStart holds for the WHOLE
// cycle — no due-date cliff — and drops out next cycle (a target due BEFORE
// cycleStart holds nothing). `goalReservePerDay` is X ÷ cycleDays: the STABLE
// cycle pace, NOT what today's headline loses (mid-cycle the pool loses X but
// only daysRemaining days remain to spread it, so the day loses X ÷ daysRemaining
// — e.g. £268/day actual vs £143/day reported). What today's allowance actually
// loses to goals is `goalHoldToday` (= allowanceBeforeGoalHold − dailyAllowance);
// use THAT for any "your goals cost you £X today" copy. The exact totals are on
// `goalReserve.appliedTotal` etc. STRETCH mode has no cycle and keeps the
// legacy per-day haircut (known decay: unspent reserve rolls forward).
//
// 2026-09-29 (owner decision): UNLOGGED-DAY PACING. Real prod data: 197 of 209
// budget users log nothing, so "budget left ÷ days remaining" read as an untouched
// budget and the day before payday offered the WHOLE remaining budget as "today"
// (one user saw £11,074). The rule (shared with the runway via lib/unloggedDays.ts):
//
//   USER-LOGGED spend on a day = countable spend EXCLUDING
//     • rows carrying the auto-billed marker (our own biller wrote them — always,
//       even if the subscription was since cancelled or deleted), and
//     • rows matched to a tracked subscription ON THAT DAY (per local day, so a
//       weekly sub charged twice in a cycle absorbs each charge). A charge slightly
//       above the tracked amount is absorbed whole: surplus ≤ max(1 currency unit,
//       10% of the subscription) — £10.00 against a tracked £9.99 is not "logging".
//   A past day d in [cycleStart, today) is UNLOGGED when it has no user-logged spend
//   and is in (a) the leading run before the first user-logged day of the cycle
//   (any length) or (b) a run of ≥ 3 consecutive such days (trailing run up to
//   yesterday counts). One or two zero-spend days between logged days are NOT
//   assumed — a genuinely frugal day keeps its rollover.
//
//   pace                 = min(budgetPace, cashPace)         (see the CASH note)
//   budgetPace           = max(0, cycleBudget − billsWholeCycle − X) ÷ cycleDaysTotal
//   billsWholeCycle      = bills still due (sumUpcomingBills, today → payday)
//                        + bills already posted this cycle (billsPosted = every
//                          before-today countable row that is not user-logged)
//   assumedUnloggedSpend = pace × (number of unlogged days)
//   normal pool          = cycleBudget − hold − spentBeforeToday − assumedUnloggedSpend
//                          − bills
//
// Consequences (all pinned in __tests__/safeToSpendNoLogging.test.ts):
//   • nothing logged  → assumed = pace × elapsed days, so the pool is
//     pace × daysRemaining and the allowance is the FLAT steady pace (the same
//     numbers as the old lead-in-only rule; £900 / 30 days = £30 every day);
//   • first log       → continuity: the days before it are the leading run, so the
//     pool is still pace × daysRemaining (£900, 6 left, £3 coffee → £30, £27 left);
//   • logged daily    → assumed = 0, plain normal math;
//   • logged once then quiet → the 3-day grace, then back to the steady pace — no
//     balloon (it used to roll the whole unspent budget: £829 on day 30 of £900);
//   • cancelled sub / £10.00-vs-£9.99 / a repeated weekly charge / a BNPL whose
//     final charge lands after its grace no longer flip a non-logger to normal maths.
// Conservative by design: a LINKED-account user with a genuine 3-day no-spend
// streak has those days counted at their steady pace (their budget rollover is
// smaller than the raw data implies; their cash is live so the cash side is not
// touched). Residual: a LINKED charge (no auto-billed marker) of a subscription that
// is no longer in the fetched list has no signal and reads as logging.
//
// CASH note. Cash-limited users are those whose cash pace is below their budget
// pace, and a manual wallet only moves when they log — for an unlogged day it is
// STALE. So when the user has NO linked home-currency TRANSACTION account
// (`hasLinkedCashAccount === false`, from deriveLiquidCash's inputs) the assumed
// spend is also subtracted from the start-of-day liquid basis, and the pace is
// capped by the cash pace
//   cashPace = max(0, cashCycleBasis − cashHold) ÷ cycleDaysTotal
// (cashCycleBasis ≈ cycle-START discretionary cash, see above), which keeps a
// cash-limited user's figure FLAT instead of subtracting more than the wallet
// holds. A BUDGETLESS manual-cash user (cycleBudget ≤ 0) paces from cash alone:
// pace = cashPace ⇒ (liquid + user-logged spend − bills − hold) ÷ cycleDaysTotal.
// A user with a linked account has live cash: nothing is subtracted there. Omitting
// `hasLinkedCashAccount` keeps the legacy behaviour (cash never adjusted).
//
// `pacingMode`: 'no_logging' = no user-logged day this cycle; 'partial' = some
// logging and assumedUnloggedSpend > 0; 'normal' = everything else (logged daily,
// stretch mode, and users with neither a budget nor manual cash). Tomorrow's
// projection re-runs the rule with today added as a past day (so it is what the
// hero will really show if nothing more is logged); "without my goals" re-derives
// its own pace; the trend arrow compares like-for-like (see lib/safeToSpendTrend.ts).
// The epsilons scale with the home currency's minor unit (currencyMinorUnitFactor).
//
// Callers that want the fix to be exact must also pass, per goal, `created_at`
// (on the goal rows) and `goalContributions` (goal_contributions since the pay
// cycle start, own contributions flagged) — omitting them degrades gracefully
// (holds from cycleStart; R0 = current remaining) but funding then nudges the
// headline up by weight × C × fraction ÷ daysRemaining.
//
//   2. Stretch-mode envelope — stretch users now get a start-of-day allowance
//      that their spending drains to zero, exactly like budget mode, instead
//      of a figure that barely moved when they spent (spend £50 → old figure
//      dropped £50/horizon ≈ £1.67).
//
// 2026-10-01: PLANNED DAYS ("tell Atlas I'm going out tonight"). A user can say a
// given day will cost more than usual (a big day: tonight £30 instead of £10) and
// the other days quietly pay for it — never by more than the planner allows (the
// ½-floor lives in lib/spendPlans.ts previewPlannedDay). The rule is applied AFTER
// the whole pipeline above, on its output, so every constraint (cash cap, goal
// hold, unlogged-day pace, bills) has already decided how much money there is:
//
//     n         = payCycle.daysRemaining (counts today); the window is today … today+n−1
//     base      = dailyAllowance from the plan-less pipeline
//     pool      = base × n
//     F         = planned days inside the window (one per date), k = |F|, S = Σ amount
//     shared    = k < n ? max(0, (pool − S) ÷ (n − k)) : 0
//     dailyAllowance = today ∈ F ? min(amount_today, pool) : shared
//     planShortfall  = max(0, S − pool)        (the plans ask for more than exists: said, never hidden)
//
// BUDGET mode only (`!isStretchMode`): a stretch user has no payday to spread over,
// so plans are ignored there. Past planned days need nothing — their real spend is
// already inside the cycle maths, which is what hands an unspent £4 back to the
// other days. `allowanceBeforeGoalHold` is run through the same transform with its
// OWN pool (so `goalHoldToday` is still the honest difference of two like figures,
// and reads 0 on a planned day, which the goal hold genuinely does not touch), and
// `projectedTomorrowAllowance` through it with tomorrow's pool (base_t × (n−1),
// plans from tomorrow on), so "From tomorrow" is still what tomorrow will really
// show. `allowanceWithoutPlans` / `projectedTomorrowWithoutPlans` keep the plan-less
// figures for the "why this number" row and the comeback offer. Dates compare as
// LOCAL calendar days (utils/calendarDays), never ms arithmetic: the UK clock
// changes on 25 Oct 2026 and a 25-hour day has broken this exact count before.
// No plans = every number above is untouched (the same code path, no transform).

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
import { absorbTolerance, billingDateMatches, merchantsMatchReconcile, pickSettlingCharge } from './subscriptionReconcile';
import { seedSpentCharges } from './billSettlements';
import { currencyMinorUnitFactor } from '../constants/Currencies';
import { calendarDaysBetween, dayNumberFromKey, localDayNumber } from '../utils/calendarDays';
import { AUTO_BILLED_MARKER, unloggedDayNumbers } from './unloggedDays';
import { buildWeeklyFigure, weekDaysElapsed, weekWindow, type WeeklySafeToSpend } from './weeklySafeToSpend';
import { manualWalletFromProfile } from './walletMath';
import { allocatePotFunding, rawCommitmentOccurrences, subscriptionCommitmentId, type CommitmentInventory } from './commitmentInventory';
import {
    deriveGoalReserve,
    deriveCycleGoalHold,
    GOAL_RESERVE_MAX_FRACTION,
    type GoalContribution,
    type GoalReserveResult,
    type ReservableGoal,
} from './goalReserve';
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
/** One reserved bill occurrence. `due` is the local calendar day, 'YYYY-MM-DD'
 *  (plain JSON: the breakdown that carries it is cached). */
export interface UpcomingBillItem {
    /** The tracked bill's merchant; '' when it has none. */
    name: string;
    amount: number;
    due: string;
}

export interface SafeToSpendSubscription {
    /** Row id: keys the pot a merged duplicate obligation funds it from
     *  (lib/commitmentInventory.ts subscriptionFunding). Absent = list index. */
    id?: string | null;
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
    /**
     * profiles.kept_aside_amount (lib/keptAside.ts): money the user keeps in the
     * account until payday. Taken off the CASH side once, alongside the bills,
     * in both modes; a budget pace that is already lower is left alone. It never
     * shrinks bills: when cash after bills can't cover it, it is only partly
     * covered (`keptAsideCovered`) and the figure floors at 0. Home currency.
     * Absent / not finite / negative = 0, the behaviour before it existed.
     */
    keptAside?: number;
    /**
     * goal_contributions rows (goal-currency, signed: withdrawals negative) with
     * created_at >= payCycle.cycleStart, for the goals above. Lets the cycle
     * hold use remaining-at-cycle-start so funding a goal is headline-neutral,
     * and lets the cash side hold only the UNFUNDED part. Flag other members'
     * rows on a shared goal with `own: false`. Omit → hold uses current
     * remaining (see lib/goalReserve.ts cycleHoldForGoal). Budget mode only.
     */
    goalContributions?: GoalContribution[] | null;
    /**
     * Does the user have a linked (open-banking) home-currency TRANSACTION account
     * feeding `liquidCash`? Derive it with hasLiveLinkedCash so every surface
     * agrees. `false` = the cash figure is the manual wallet only, which moves
     * only when the user logs — so the unlogged-day assumption is ALSO subtracted
     * from the start-of-day cash (see the header). `true` = cash is live, nothing
     * is subtracted. Omitted = legacy behaviour (cash never adjusted).
     */
    hasLinkedCashAccount?: boolean;
    /**
     * Local day numbers (utils/calendarDays.localDayNumber) to treat as unlogged
     * on top of what the rows say. INTERNAL: lib/safeToSpendTrend.ts passes
     * today's assumed days into the "yesterday" derivation so the trend arrow
     * compares like-for-like (a 3rd quiet day must not move it by itself).
     */
    forceUnloggedDays?: number[] | null;
    /**
     * Local day numbers (utils/calendarDays.dayNumberFromKey) the person declared
     * "Nothing today" for. No spending is assumed for these PAST days (owner
     * decision 2026-11-04, lib/unloggedDays.ts): a correction on that exact date,
     * not a reward. Omitted / empty = identical output. Today's own declaration
     * changes nothing today; it only stops tomorrow's view assuming today.
     */
    declaredNoSpendDays?: ReadonlySet<number> | null;
    /**
     * Days the user planned to spend MORE (or less) than usual — home-currency,
     * ACTIVE big days only (the loaders filter; lib/spendPlans.ts plannedDaysFromRows).
     * Applied after the whole pipeline in BUDGET mode only; stretch mode ignores
     * them. Omitted / empty = identical output (see the 2026-10-01 header section).
     */
    plannedDays?: PlannedDay[] | null;
    /**
     * Every other known required cost — obligations (net of their sinking-fund
     * pot), standalone legacy recurring payments and pending planned expenses —
     * already reconciled against `subscriptions` by lib/commitmentInventory.ts so
     * nothing is reserved twice. Their occurrences inside the window join the
     * upcoming-bill reserve after the subscriptions'. Omitted = subscriptions only.
     */
    commitments?: CommitmentInventory | null;
}

/** A day the user planned to spend a given amount on (a `spend_plans` big day). */
export interface PlannedDay {
    /** Local calendar day, 'YYYY-MM-DD'. */
    date: string;
    /** What they can spend that day, in the home currency. */
    amount: number;
    /** What it is for ("Night out"); null/absent when they did not say. */
    label?: string | null;
    /** The `spend_plans` row id, when it came from one. */
    id?: string;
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
    /** The occurrences that make up upcomingBillsReserve, in subscription order
     *  (sum = upcomingBillsReserve). Optional: absent on results cached before
     *  26 Oct 2026. */
    upcomingBills?: UpcomingBillItem[];
    /** The kept-aside amount the user asked for (the `keptAside` input, 0 when
     *  none). Optional: absent on results cached before 3 Nov 2026. */
    keptAside?: number;
    /** How much of `keptAside` the cash after bills actually covers (≤ keptAside).
     *  Less than keptAside = it doesn't fit, and the cash side reads 0. null when
     *  the cash position is unknown (budget mode with no cash signal), so the
     *  amount could not be checked against anything. */
    keptAsideCovered?: number | null;
    /**
     * Priority-weighted target reservation actually held back (0 when no `goals`
     * input was provided, or when `reserveForTargets` is false: nothing is held
     * back, though `goalReserve` still reports what the targets ask). BUDGET mode: the per-cycle hold ÷ cycleDays (a stable
     * daily figure — the pool itself is reduced by the whole hold, i.e.
     * `goalReserve.appliedTotal`; the ring's own per-remaining-day deduction is
     * appliedTotal ÷ payCycle.daysRemaining). It is NOT what today's headline
     * loses mid-cycle — read `goalHoldToday` for that. STRETCH mode: the per-day haircut
     * taken off the allowance. Capped at GOAL_RESERVE_MAX_FRACTION — read
     * `goalReserve.capped` to find out whether the targets asked for more.
     */
    goalReservePerDay: number;
    /** What TODAY's allowance actually loses to goals (= allowanceBeforeGoalHold −
     *  dailyAllowance, floored at 0). Unlike `goalReservePerDay` (the stable
     *  cycle pace, appliedTotal ÷ cycleDays) this is the real per-day cost mid-
     *  cycle (appliedTotal ÷ daysRemaining on the budget side; the cash-bound
     *  figure when cash binds). Use this for any "goals cost you £X today" copy. */
    goalHoldToday: number;
    /** 'no_logging' = no USER-LOGGED day this cycle (tracked / auto-billed
     *  subscription charges are not logging), so the allowance is the flat steady
     *  pace; 'partial' = some logging and some days assumed at the steady pace
     *  (assumedUnloggedSpend > 0); 'normal' = every other case (logged daily,
     *  stretch mode, and users with neither a budget nor manual cash). */
    pacingMode: 'no_logging' | 'partial' | 'normal';
    /** Calendar days cycleStart → nextPayday: the steady pace's divisor. */
    cycleDaysTotal: number;
    /** The money the unlogged days are assumed to have cost: steady pace × number
     *  of unlogged days (see the header). Added to spend-before-today in the
     *  normal math. 0 for a user who logs daily, stretch mode, and users with
     *  nothing to pace from. Never included in `cycleSpent`. */
    assumedUnloggedSpend: number;
    /** The part of `assumedUnloggedSpend` also taken off the start-of-day cash
     *  (manual-cash-only users, `hasLinkedCashAccount === false`); else 0. */
    cashAssumedUnlogged: number;
    /** Local day numbers of the past days counted as unlogged (ascending). */
    unloggedDayNumbers: number[];
    /** Bills for the WHOLE cycle: still due (upcomingBillsReserve) + already posted
     *  before today. Budget mode; stretch mode reports upcomingBillsReserve. Lets
     *  the hero say "your bills are more than your budget". */
    billsThisCycle: number;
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
    /**
     * Read-only figures the "why this number" breakdown (lib/safeToSpendBreakdown.ts)
     * needs to reconcile to `dailyAllowance` to the penny. None of them feeds
     * back into any other number.
     *
     * `startOfDayLiquid`: the cash basis the branch actually used, rebuilt to its
     * start-of-day value (BUDGET: liquid + today's manual spend; STRETCH: the
     * wallet/liquid basis + today's manual spend). null = cash position unknown.
     */
    startOfDayLiquid: number | null;
    /** The unfunded goal hold applied on the CASH side (budget mode, when cash
     *  is known). 0 in stretch mode (its haircut is per-day) and when no goal
     *  holds anything. */
    cashGoalHold: number;
    /** The day's allowance with NO goal hold applied — the same branch
     *  pipeline re-run with the hold set to 0 (stretch: the haircut skipped).
     *  This is what "how much would I have without my goals" means, and what the
     *  create-a-target flow adds back instead of hand-reconstructing it. */
    allowanceBeforeGoalHold: number;
    /** The day's allowance with NO planned days applied — the plan-less pipeline
     *  output (`dailyAllowance` when `plannedDays` is empty, stretch mode, or no plan
     *  falls in the window). The "why this number" breakdown reconciles to THIS, with
     *  the plan as one more row. */
    allowanceWithoutPlans: number;
    /** Today's planned day (budget mode), or null. */
    plannedToday: PlannedDay | null;
    /** Planned days AFTER today and before payday, ascending (budget mode). */
    plansAhead: PlannedDay[];
    /** dailyAllowance − allowanceWithoutPlans: what the plans move today's number by
     *  (+ on a planned day that costs more than usual, − on the days that pay for it). */
    planAdjustment: number;
    /** How far the planned days in the window exceed the whole pool (max(0, S − pool)).
     *  > 0 means the plans ask for more money than is left; the other days read 0. */
    planShortfall: number;
    /** Tomorrow's allowance BEFORE the plan transform (`projectedTomorrowAllowance`
     *  when no plan applies; null on the last day of the cycle). The comeback uses it:
     *  its deal is the plan-less pace, so a later big day inside it subtracts cleanly. */
    projectedTomorrowWithoutPlans: number | null;
    /** The same allowance over the rest of the calendar week (2026-10-06): what the
     *  home hero headlines. Derived from the daily figures above, never a second
     *  rule — see lib/weeklySafeToSpend.ts. */
    weekly: WeeklySafeToSpend;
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

/** Half a minor unit of the home currency: below this a day's user-logged spend
 *  is float noise, not logging (0.005 for 2-dp currencies, 0.0005 for OMR). */
export function halfMinorUnit(homeCurrency?: string | null): number {
    return 0.5 / (homeCurrency ? currencyMinorUnitFactor(homeCurrency) : 100);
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
function listUpcomingBills(
    subscriptions: SafeToSpendSubscription[] | null | undefined,
    from: Date,
    untilExclusive: Date,
    homeCurrency?: string | null,
    /**
     * Subscriptions whose charge already POSTED today and was matched to them
     * (sumTrackedSubscriptionCharges.matchedSubs). Their nearest occurrence is
     * not reserved again while next_billing_date has not advanced yet: the
     * charge-day handoff below folds that charge into spend, so reserving it
     * too would take the same bill twice (F08 / ACCEPTANCE M04, 23 Oct 2026).
     * Only an occurrence due within the posting tolerance of today (2 days,
     * as billingDateMatches) is skipped, and only once.
     */
    settledToday?: ReadonlySet<SafeToSpendSubscription>,
    /** Pot per subscriptionCommitmentId (CommitmentInventory.subscriptionFunding). */
    potLinks?: Readonly<Record<string, string>>,
    /**
     * Posted spend (home currency, up to today). An occurrence a posted charge
     * already PAID is not reserved again, whichever day the charge was dated: same
     * merchant, the bill's amount, on or after half a cycle before the due date
     * (lib/subscriptionReconcile.ts chargeSettlesOccurrence). Without it a bill paid
     * three or more days early, or on an earlier day than today, was both spend and
     * still held back (logging-habit gate, 4 Nov 2026). One charge pays one occurrence.
     */
    postedCharges?: readonly SafeToSpendTxn[],
    /**
     * The subset of settledToday whose matched charge is our own biller's row. The biller always advances the date, so
     * that charge pays the occurrence it was billed for, never one still ahead (a catch-up charge stamped on a late
     * open day must not release the next bill): it only releases an occurrence that is due today or already past.
     */
    billerSettled?: ReadonlySet<SafeToSpendSubscription>,
): FundableBill[] {
    if (!subscriptions?.length || untilExclusive <= from) return [];

    const items: FundableBill[] = [];
    // Charges an earlier advance already used to settle an occurrence (lib/billSettlements.ts) never settle another.
    const usedCharges = postedCharges?.length ? seedSpentCharges(postedCharges, settleView) : new Set<SafeToSpendTxn>();
    for (let index = 0; index < subscriptions.length; index++) {
        const sub = subscriptions[index];
        if (sub.is_active === false || sub.is_sample === true) continue;
        if (homeCurrency && sub.currency_code
            && sub.currency_code.toUpperCase() !== homeCurrency.toUpperCase()) continue;

        const amount = Number(sub.amount);
        if (!Number.isFinite(amount) || amount <= 0) continue;

        let due = parseBillingDay(sub.next_billing_date);
        if (!due) continue;
        const potId = potLinks?.[subscriptionCommitmentId(sub, index)] ?? null;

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
        let settledSkipAvailable = settledToday?.has(sub) === true;
        // BNPL plans keep their own installment bookkeeping; a by-hand payment is not matched to one here.
        const settleBill = postedCharges?.length && sub.is_bnpl !== true
            ? { merchant: String(sub.merchant ?? ''), amount, cycle, billing_day: billingDay }
            : null;
        for (let guard = 0; due < untilExclusive && counted < installmentsLeft && guard < 120; guard++) {
            // Every occurrence is looked at in order, overdue ones too, so one charge
            // is spent on the EARLIEST occurrence it can pay and never on the next.
            const paidBy = settleBill && sub.merchant
                ? pickSettlingCharge(settleBill, due, postedCharges as readonly SafeToSpendTxn[], usedCharges, settleView)
                : null;
            if (paidBy) usedCharges.add(paidBy);
            if (due >= from) {
                if (settledSkipAvailable && calendarDaysBetween(from, due) <= SETTLED_TODAY_TOLERANCE_DAYS
                    && (!billerSettled?.has(sub) || due.getTime() <= from.getTime())) {
                    // Paid today, row not advanced yet: this occurrence is already spend.
                    counted++;
                } else if (paidBy) {
                    // Paid earlier by a posted charge, row not advanced: already spend, not a bill to come.
                    counted++;
                } else {
                    items.push({ name: String(sub.merchant ?? '').trim(), amount, funded: 0, due: localDateISO(due), potId });
                    counted++;
                }
                settledSkipAvailable = false;
            }
            due = startOfLocalDay(getNextCycleDate(due, cycle, billingDay));
        }
    }
    return items;
}

/** A posted spend row as the bill-settle rule reads it; null when it is not a usable expense. */
function settleView(t: SafeToSpendTxn): { merchant: string; amount: number; at: Date } | null {
    const amount = Number(t.amount);
    if (!t.merchant || !Number.isFinite(amount) || amount >= 0) return null;
    // The biller's own rows are matched by their marker (settledToday) and always advance the date themselves.
    if (AUTO_BILLED_MARKER.test(t.description ?? '')) return null;
    const at = t.created_at instanceof Date ? t.created_at : new Date(t.created_at);
    return Number.isNaN(at.getTime()) ? null : { merchant: t.merchant, amount: -amount, at };
}

/** A bill occurrence before its pot is applied (lib/commitmentInventory.ts allocatePotFunding). */
type FundableBill = UpcomingBillItem & { funded: number; potId: string | null };

/**
 * Every bill due in the window, net of pot funding: the subscriptions' walk
 * (listUpcomingBills, with the pot a merged duplicate obligation carried) and the
 * other commitments' occurrences, with each pot spent ONCE across both
 * (allocatePotFunding — the same allocation the weekly-plan Home runs over its
 * combined list). Fully pot-covered occurrences are dropped.
 */
function listWindowBills(
    inputs: Pick<SafeToSpendInputs, 'subscriptions' | 'commitments' | 'homeCurrency'>,
    from: Date,
    untilExclusive: Date,
    settledToday: ReadonlySet<SafeToSpendSubscription>,
    postedCharges: readonly SafeToSpendTxn[],
    billerSettled: ReadonlySet<SafeToSpendSubscription>,
): UpcomingBillItem[] {
    const inventory = inputs.commitments;
    const subscriptionBills = listUpcomingBills(
        inputs.subscriptions, from, untilExclusive, inputs.homeCurrency, settledToday, inventory?.subscriptionFunding, postedCharges, billerSettled);
    const commitmentBills: FundableBill[] = inventory?.commitments.length
        ? rawCommitmentOccurrences(inventory.commitments, from, untilExclusive)
            .map(o => ({ name: o.name, amount: o.amount, funded: 0, due: o.due, potId: o.potId }))
        : [];
    return allocatePotFunding([...subscriptionBills, ...commitmentBills], inventory?.funding ?? {}, inputs.homeCurrency ?? undefined)
        .filter(b => b.amount > 0)
        .map(b => ({ name: b.name, amount: b.amount, due: b.due }));
}

/** The reserve itself: the occurrences listUpcomingBills returns, added in the
 *  same order, so the total and the hero's bill list can never disagree. */
function sumUpcomingBills(items: readonly UpcomingBillItem[]): number {
    let total = 0;
    for (const item of items) total += item.amount;
    return total;
}

/** How far ahead of today a just-paid occurrence may sit and still be the one
 *  today's matched charge settled (billingDateMatches' posting tolerance). */
const SETTLED_TODAY_TOLERANCE_DAYS = 2;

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

/** How long after its FINAL installment's due date a finished BNPL plan still
 *  absorbs that installment's charge. billingDateMatches tolerates ±2 days of
 *  posting lag, and a linked card can land the charge a day or two after the due
 *  date; the on-app-open biller flips the plan to paid-in-full (and inactive) the
 *  moment the due date arrives, i.e. BEFORE the charge posts. */
export const BNPL_FINAL_INSTALLMENT_GRACE_DAYS = 2;

/**
 * The PostgREST `.or()` filter for the subscriptions read that feeds the engine.
 * Billing flips a BNPL plan to is_active=false the moment its FINAL installment
 * falls due, so a plain `.eq('is_active', true)` never returns the row that
 * isReservableSub needs to absorb that installment's charge. Both engine
 * loaders (hooks/useDashboardData.ts and lib/safeToSpendInputs.ts) use this
 * string so they can never fetch different sets:
 *
 *   active rows  OR  (BNPL, inactive, next_billing_date >= today − grace days)
 *
 * The extra rows are inert everywhere but the final-installment window
 * (sumUpcomingBills skips inactive rows; a cancelled plan still has
 * installments left, which isFinalInstallmentWindow rejects). Callers that
 * DISPLAY subscriptions must filter `is_active === false` back out.
 */
export function engineSubscriptionsFilter(now: Date): string {
    const cutoff = startOfLocalDay(now);
    cutoff.setDate(cutoff.getDate() - BNPL_FINAL_INSTALLMENT_GRACE_DAYS);
    return `is_active.eq.true,and(is_bnpl.eq.true,is_active.eq.false,next_billing_date.gte.${localDateISO(cutoff)})`;
}

/** True for a finished finite BNPL plan whose final due date (left on
 *  next_billing_date by lib/bnpl.ts completion) is today or within the grace
 *  window — the only case where a plan with nothing left to reserve may still
 *  claim its last charge. */
function isFinalInstallmentWindow(sub: SafeToSpendSubscription, todayStart: Date | null | undefined): boolean {
    if (!todayStart || sub.is_bnpl !== true || !Number.isFinite(Number(sub.bnpl_installment_count))) return false;
    if (Number(sub.bnpl_installment_count) - (Number(sub.bnpl_installments_paid) || 0) > 0) return false;
    const due = parseBillingDay(sub.next_billing_date);
    if (!due) return false;
    const ago = calendarDaysBetween(due, todayStart);
    return ago >= 0 && ago <= BNPL_FINAL_INSTALLMENT_GRACE_DAYS;
}

/** Same eligibility rules sumUpcomingBills applies, so a bill can never be
 *  reserved by one side and refused by the other — with ONE deliberate
 *  exception (audit B5): a plan whose FINAL installment is due today (or within
 *  BNPL_FINAL_INSTALLMENT_GRACE_DAYS) reserves nothing any more but must still
 *  absorb that installment's charge, or the linked charge lands as fresh
 *  spending and zeroes the day's headline (£50 Klarna 3/3: safe £42.50 → £0 while
 *  the allowance rises). Such a plan is also is_active=false by then (billing
 *  completes it), so the active flag is ignored for it. */
function isReservableSub(
    sub: SafeToSpendSubscription,
    homeCurrency?: string | null,
    todayStart?: Date | null,
): boolean {
    if (sub.is_sample === true) return false;
    if (homeCurrency && sub.currency_code
        && sub.currency_code.toUpperCase() !== homeCurrency.toUpperCase()) return false;
    const finishing = isFinalInstallmentWindow(sub, todayStart);
    if (sub.is_active === false && !finishing) return false;
    const amount = Number(sub.amount);
    if (!Number.isFinite(amount) || amount <= 0) return false;
    // No parseable billing date = sumUpcomingBills reserved nothing for this row
    // (`if (!due) continue`), so a charge at that merchant is fresh spending.
    if (!parseBillingDay(sub.next_billing_date)) return false;
    // A finished BNPL plan reserves nothing, so a later charge at that merchant
    // is fresh spending — reclassifying it would jump the headline UP. Except in
    // its final-installment window (above).
    if (sub.is_bnpl === true && Number.isFinite(Number(sub.bnpl_installment_count))) {
        const left = Number(sub.bnpl_installment_count) - (Number(sub.bnpl_installments_paid) || 0);
        if (left <= 0) return finishing;
    }
    return true;
}

/** Eligibility for the LOGGED-DAY classifier only: any real subscription row that
 *  could have produced a charge, active or not (a plan the biller has finished, or
 *  a cancelled row that is still in the list). It never reserves anything — it only
 *  stops that row's old charge reading as the user's own spending. */
function isTrackableSub(sub: SafeToSpendSubscription, homeCurrency?: string | null): boolean {
    if (sub.is_sample === true) return false;
    if (homeCurrency && sub.currency_code
        && sub.currency_code.toUpperCase() !== homeCurrency.toUpperCase()) return false;
    const amount = Number(sub.amount);
    if (!Number.isFinite(amount) || amount <= 0) return false;
    return parseBillingDay(sub.next_billing_date) != null;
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
 * A charge slightly above its subscription (surplus ≤ absorbTolerance) is taken
 * WHOLE; a bigger one is taken only up to the subscription's amount and the
 * surplus stays discretionary.
 *
 * `manual` is the portion that came from manual (non-linked) rows: those left
 * the manual wallet via the balance trigger, so the start-of-day cash rebuild
 * must NOT add them back — the money genuinely went to the bill.
 *
 * Callers pass ONE local day's rows when they need per-day absorption (a sub
 * absorbs at most one charge per call): the unlogged-day classifier does, so a
 * weekly sub charged twice in a cycle is absorbed twice.
 */
export function sumTrackedSubscriptionCharges(
    txns: SafeToSpendTxn[],
    subscriptions: SafeToSpendSubscription[] | null | undefined,
    homeCurrency?: string | null,
    /** Start of the local day the caller is deriving for. Only needed for the
     *  final-BNPL-installment window (isReservableSub); omit = never applies. */
    todayStart?: Date | null,
    /** `anyStatus`: match inactive / finished rows too (classifier only). */
    opts?: { anyStatus?: boolean },
): { total: number; manual: number; matched: SafeToSpendTxn[]; matchedSubs: SafeToSpendSubscription[] } {
    if (!subscriptions?.length || !txns.length) return { total: 0, manual: 0, matched: [], matchedSubs: [] };

    const consumed = new Set<SafeToSpendTxn>();
    const matched: SafeToSpendTxn[] = [];
    const matchedSubs: SafeToSpendSubscription[] = [];
    let total = 0;
    let manual = 0;

    for (const sub of subscriptions) {
        if (opts?.anyStatus ? !isTrackableSub(sub, homeCurrency) : !isReservableSub(sub, homeCurrency, todayStart)) continue;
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
        matched.push(best);
        matchedSubs.push(sub);
        const bestAmt = Math.abs(Number(best.amount));
        const take = bestAmt - subAmount <= absorbTolerance(subAmount) ? bestAmt : subAmount;
        total += take;
        if (!best.bank_account_id) manual += take;
    }

    return { total, manual, matched, matchedSubs };
}

/**
 * USER-LOGGED spend per local day (see the header): countable spend minus the
 * auto-billed rows and the part of each day's rows absorbed by a tracked
 * subscription. `rows` must already be countable home-currency spend. Only days
 * in [fromDay, throughDayNum] are returned (a day with nothing logged is absent
 * or 0). Each day is matched on its own, anchored at that day, so a subscription
 * absorbs one charge PER DAY and a finished BNPL plan absorbs a charge that landed
 * within its grace of ITS due date, not of today.
 */
export function userLoggedByDay(
    rows: SafeToSpendTxn[],
    subscriptions: SafeToSpendSubscription[] | null | undefined,
    homeCurrency: string | null | undefined,
    fromDay: Date,
    throughDayNum: number,
): Map<number, number> {
    const buckets = new Map<number, SafeToSpendTxn[]>();
    for (const t of rows) {
        const when = new Date(t.created_at);
        if (Number.isNaN(when.getTime()) || when < fromDay) continue;
        const dayNum = localDayNumber(when);
        if (dayNum > throughDayNum) continue;
        if (AUTO_BILLED_MARKER.test(t.description ?? '')) continue;
        const list = buckets.get(dayNum);
        if (list) list.push(t); else buckets.set(dayNum, [t]);
    }
    const out = new Map<number, number>();
    for (const [dayNum, list] of buckets) {
        const gross = list.reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0);
        const absorbed = sumTrackedSubscriptionCharges(
            list, subscriptions, homeCurrency, startOfLocalDay(new Date(list[0].created_at)), { anyStatus: true },
        ).total;
        out.set(dayNum, Math.max(0, gross - absorbed));
    }
    return out;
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
export function countsTowardHomeSpend(t: SafeToSpendTxn, homeCurrency?: string | null): boolean {
    if (!isCountableSpend(t)) return false;
    // Shared with the dashboard's spend/income tiles so the hero and the tiles
    // can never disagree about which foreign rows are excluded.
    if (isForeignLinkedTxn(t, homeCurrency)) return false;
    return true;
}

/**
 * The rows of `txns` that were a TRACKED subscription charge on the local day of
 * `now` — the same countable-spend filter and matching the engine's charge-day
 * smoothing uses. lib/safeToSpendTrend.ts needs exactly this to rebuild
 * yesterday's view: a charge that posts TODAY was reserved yesterday.
 */
export function trackedChargeTxnsForDay(
    txns: SafeToSpendTxn[],
    subscriptions: SafeToSpendSubscription[] | null | undefined,
    homeCurrency: string | null | undefined,
    now: Date,
): SafeToSpendTxn[] {
    const dayStart = startOfLocalDay(now);
    const rows = (txns ?? []).filter(t =>
        countsTowardHomeSpend(t, homeCurrency) && new Date(t.created_at) >= dayStart);
    return sumTrackedSubscriptionCharges(rows, subscriptions, homeCurrency, dayStart).matched;
}

/** A planned day that has been validated and placed on the local day line. */
export interface PlannedDayInWindow extends PlannedDay {
    /** utils/calendarDays day number of `date`. */
    dayNum: number;
}

/**
 * The planned days that apply to a window of `days` days starting at local day
 * number `firstDayNum` (today), as ONE entry per date, ascending. Rows with an
 * unreadable date, a negative / non-finite amount, or a date outside the window
 * are dropped (a past plan has already happened — its spend is in the cycle maths;
 * a plan on/after payday belongs to the next cycle). When two entries name the same
 * date the LATER one wins (the database allows one active big day per date, so this
 * only matters for hand-built inputs).
 */
export function plannedDaysInWindow(
    plans: readonly PlannedDay[] | null | undefined,
    firstDayNum: number,
    days: number,
): PlannedDayInWindow[] {
    const lastDayNum = firstDayNum + Math.max(1, days) - 1;
    const byDay = new Map<number, PlannedDayInWindow>();
    for (const plan of plans ?? []) {
        const dayNum = dayNumberFromKey(plan?.date);
        const amount = Number(plan?.amount);
        if (dayNum == null || !Number.isFinite(amount) || amount < 0) continue;
        if (dayNum < firstDayNum || dayNum > lastDayNum) continue;
        byDay.set(dayNum, { ...plan, amount, dayNum });
    }
    return [...byDay.values()].sort((a, b) => a.dayNum - b.dayNum);
}

/** The strict PlannedDay shape (no window bookkeeping) for results and the UI. */
function toPlannedDay(p: PlannedDayInWindow): PlannedDay {
    const out: PlannedDay = { date: p.date, amount: p.amount, label: p.label ?? null };
    if (p.id !== undefined) out.id = p.id;
    return out;
}

export interface PlanSpread {
    /** The first day's number: its planned amount, or the shared figure. */
    first: number;
    /** What every UNPLANNED day reads: (pool − S) ÷ (days − k), 0 when none are left. */
    shared: number;
    /** Σ planned amounts. */
    sum: number;
    /** How many days are planned. */
    count: number;
    /** max(0, S − pool): the plans ask for more than the pool holds. */
    shortfall: number;
}

/**
 * THE spread rule (see the 2026-10-01 header section): `pool` is shared across
 * `days` days, the planned days take their amounts, and the unplanned days split
 * what is left. `plans` must already be windowed (plannedDaysInWindow) and unique
 * per date; `firstDayNum` is the first day of the window (today, or tomorrow for
 * tomorrow's projection). A planned first day reads min(amount, pool) — it can
 * never be offered more than the pool holds — while `shortfall` says out loud when
 * the plans together overshoot it. Exported so lib/spendPlans.ts previews with the
 * very same arithmetic instead of a copy.
 */
export function spreadPlannedPool(
    pool: number,
    days: number,
    plans: ReadonlyArray<{ dayNum: number; amount: number }>,
    firstDayNum: number,
): PlanSpread {
    const n = Math.max(1, days);
    const k = plans.length;
    const sum = plans.reduce((total, p) => total + p.amount, 0);
    const shared = k < n ? Math.max(0, (pool - sum) / (n - k)) : 0;
    const firstPlan = plans.find(p => p.dayNum === firstDayNum);
    return {
        first: firstPlan ? Math.min(firstPlan.amount, Math.max(0, pool)) : shared,
        shared,
        sum,
        count: k,
        shortfall: Math.max(0, sum - pool),
    };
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

    // A row dated after today (a scheduled or future-dated entry) has not been spent yet,
    // so it must not drain today or this week. Cut at the END of today, not at `now`, so
    // a row the server stamped a few seconds ahead of the device clock still counts.
    const tomorrowStart = new Date(todayStart);
    tomorrowStart.setDate(tomorrowStart.getDate() + 1);
    const realSpend = (transactions ?? []).filter(t =>
        countsTowardHomeSpend(t, inputs.homeCurrency) && new Date(t.created_at) < tomorrowStart,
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
        todayStart,
    );
    const todaySpending = Math.max(0, todayTotalSpending - todaySubCharges.total);
    // Bills whose charge posted TODAY (not a future-dated row) and matched them:
    // sumUpcomingBills must not reserve that occurrence a second time.
    const settledToday = new Set(todaySubCharges.matchedSubs);
    const billerSettled = new Set(todaySubCharges.matchedSubs.filter((_, i) => AUTO_BILLED_MARKER.test(todaySubCharges.matched[i]?.description ?? '')));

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
    let upcomingBills: UpcomingBillItem[];
    let limitingConstraint: SafeToSpendResult['limitingConstraint'];
    // Kept aside until payday (the `keptAside` input): off the cash side once,
    // after the bills. Covered = the part the cash after bills can hold.
    const keptAside = Number.isFinite(Number(inputs.keptAside)) ? Math.max(0, Number(inputs.keptAside)) : 0;
    let keptAsideCovered: number | null = null;
    // Goal reserve for the result. BUDGET mode: the per-cycle hold (already
    // inside dailyAllowance below). STRETCH mode: the legacy per-day haircut,
    // applied after the branch.
    let goalReserve: GoalReserveResult;
    // profiles.sts_reserve_basis (see the `reserveForTargets` input): the reserve
    // is always COMPUTED and returned in `goalReserve`, but only an explicit
    // `false` stops it being SUBTRACTED — in either mode. Budget mode zeroes the
    // cycle hold (so the pool, the cash hold, the unlogged-day pace and tomorrow's
    // projection all see no hold, and `goalHoldToday` reads 0); stretch mode skips
    // the per-day haircut. Mirrors supabase/functions/cashflow-summary.
    const reserveApplies = inputs.reserveForTargets !== false;
    // Tomorrow's allowance mirroring whichever branch ran. The bill reserve is
    // reused as-is. In BUDGET mode that is strictly conservative: today's window
    // [today, payday) contains tomorrow's, so the reused reserve can only be >=
    // tomorrow's true one (understating, never overstating). In STRETCH mode the
    // horizon ROLLS — tomorrow's window drops today and gains day H, so a bill on
    // that far boundary makes the reused reserve too small by amount/H (pennies/
    // day on a 30-day horizon). Accepted drift: the morning refresh recomputes
    // exactly, and resumming the window here would duplicate sumUpcomingBills
    // for a boundary case. Budget mode's value is FINAL (goal hold included);
    // stretch's is pre-goal-reserve and gets its haircut below.
    let projectedBase: number | null;
    let startOfDayLiquidOut: number | null = null;
    let cashGoalHoldOut = 0;
    let allowanceBeforeGoalHold: number;
    let pacingMode: SafeToSpendResult['pacingMode'] = 'normal';
    let assumedUnloggedOut = 0;
    let cashAssumedOut = 0;
    let unloggedOut: number[] = [];
    let billsThisCycleOut = 0;
    let cycleDaysTotalOut = Math.max(1,
        localDayNumber(payCycle.nextPayday) - localDayNumber(payCycle.cycleStart));
    if (isStretchMode) {
        const horizonEnd = new Date(todayStart);
        horizonEnd.setDate(horizonEnd.getDate() + Math.max(1, stretchHorizonDays));
        upcomingBills = listWindowBills(inputs, todayStart, horizonEnd, settledToday, realSpend, billerSettled);
        upcomingBillsReserve = sumUpcomingBills(upcomingBills);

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
        startOfDayLiquidOut = startOfDayWallet;

        keptAsideCovered = Math.min(keptAside, Math.max(0, startOfDayWallet - upcomingBillsReserve));
        dailyAllowance = Math.max(0,
            (startOfDayWallet - upcomingBillsReserve - keptAside) / Math.max(1, stretchHorizonDays));
        limitingConstraint = 'cash';
        // A monthly budget the user set is a ceiling here too. Without it, cash
        // spread over a short horizon told someone with a £360/month budget and
        // £5,000 in the wallet that £263 a day was safe (2 Nov 2026 audit). The
        // cap is the budget's daily pace; cash still wins when it is lower.
        const budgetPacePerDay = monthlyBudget > 0 ? (monthlyBudget * 12) / 365 : null;
        if (budgetPacePerDay != null && dailyAllowance > budgetPacePerDay) {
            dailyAllowance = budgetPacePerDay;
            limitingConstraint = 'budget';
        }
        allowanceBeforeGoalHold = dailyAllowance;
        safeToSpend = Math.max(0, dailyAllowance - todaySpending);

        // Tomorrow: the cash basis (already net of today's manual spend — no
        // add-back) spread over the SAME rolling horizon, under the same ceiling.
        projectedBase = Math.max(0,
            (stretchCashBasis - upcomingBillsReserve - keptAside) / Math.max(1, stretchHorizonDays));
        if (budgetPacePerDay != null) projectedBase = Math.min(projectedBase, budgetPacePerDay);

        // Legacy per-day haircut (no cycle exists to hold from). Applied LAST,
        // to the allowance already produced, so it composes with the bill reserve
        // and the cash basis. KNOWN DECAY (documented, not fixed): the reserve is
        // a capped fraction of a rolling allowance, so unspent reserve rolls
        // forward. Money already inside a goal is NOT re-charged: the reservation
        // is derived from REMAINING only and the wallet input is already net of
        // every transfer that produced `current_amount`.
        goalReserve = deriveGoalReserve({
            goals: inputs.goals,
            viewerPrefs: inputs.goalPriorityPrefs,
            now,
            homeCurrency: inputs.homeCurrency,
            allowancePerDay: dailyAllowance,
        });
        const goalHeldBackPerDay = reserveApplies ? goalReserve.appliedPerDay : 0;
        if (goalHeldBackPerDay > 0) {
            dailyAllowance = Math.max(0, dailyAllowance - goalHeldBackPerDay);
            safeToSpend = dailyAllowance <= 0 ? 0 : Math.max(0, dailyAllowance - todaySpending);
        }
        // The projection takes the SAME haircut, re-derived against its own base
        // and from TOMORROW's vantage (a goal's per-day ask is remaining/
        // daysUntilTarget; a goal due tomorrow drops out, matching tomorrow's
        // real derivation).
        if (projectedBase != null && projectedBase > 0 && goalHeldBackPerDay > 0) {
            const tomorrowStart = new Date(todayStart);
            tomorrowStart.setDate(tomorrowStart.getDate() + 1);
            const projectedReserve = deriveGoalReserve({
                goals: inputs.goals,
                viewerPrefs: inputs.goalPriorityPrefs,
                now: tomorrowStart,
                homeCurrency: inputs.homeCurrency,
                allowancePerDay: projectedBase,
            });
            projectedBase = Math.max(0, projectedBase - projectedReserve.appliedPerDay);
        }
    } else {
        upcomingBills = listWindowBills(inputs, todayStart, payCycle.nextPayday, settledToday, realSpend, billerSettled);
        upcomingBillsReserve = sumUpcomingBills(upcomingBills);

        const cashKnown = inputs.liquidCash != null && Number.isFinite(Number(inputs.liquidCash));
        const startOfDayLiquid = cashKnown ? Number(inputs.liquidCash) + todayManualSpending : null;

        const spentBeforeToday = Math.max(0, cycleSpent - todaySpending);
        const cycleStartDay = startOfLocalDay(payCycle.cycleStart);
        const startNum = localDayNumber(cycleStartDay);
        const todayNum = localDayNumber(todayStart);
        const cycleDaysTotal = Math.max(1, localDayNumber(payCycle.nextPayday) - startNum);
        cycleDaysTotalOut = cycleDaysTotal;

        // ── Which past days did the user NOT log? (header: UNLOGGED-DAY PACING) ──
        const loggedEps = halfMinorUnit(inputs.homeCurrency);
        const loggedByDay = userLoggedByDay(
            realSpend, inputs.subscriptions, inputs.homeCurrency, cycleStartDay, todayNum);
        const loggedDays = new Set<number>();
        let userLoggedPast = 0;
        let userLoggedThroughToday = 0;
        for (const [dayNum, amount] of loggedByDay) {
            userLoggedThroughToday += amount;
            if (dayNum < todayNum) userLoggedPast += amount;
            if (amount >= loggedEps) loggedDays.add(dayNum);
        }
        const unloggedToday = unloggedDayNumbers({
            loggedDays, startDay: startNum, viewDay: todayNum, forcedUnlogged: inputs.forceUnloggedDays,
            declaredNoSpendDays: inputs.declaredNoSpendDays,
        });
        // Tomorrow's view: today becomes a past day (logged or not, as it stands).
        const unloggedTomorrowCount = unloggedDayNumbers({
            loggedDays, startDay: startNum, viewDay: todayNum + 1, forcedUnlogged: inputs.forceUnloggedDays,
            declaredNoSpendDays: inputs.declaredNoSpendDays,
        }).length;
        unloggedOut = unloggedToday;

        // Bills for the WHOLE cycle: still due + everything already posted that the
        // user did not log (auto-billed rows, tracked charges, however often they
        // repeat). With nothing logged this is exactly spent-before-today.
        const billsPosted = Math.max(0, spentBeforeToday - userLoggedPast);
        const billsWholeCycle = upcomingBillsReserve + billsPosted;
        billsThisCycleOut = billsWholeCycle;

        // STABLE cash basis for the goal-hold cap and the cash pace (see header):
        // ≈ discretionary cash at cycle START = start-of-day liquid + user-logged
        // spend − bills still due. Spending already left the wallet, so it does not
        // move as the user spends; a bill moving due → posted does not move it.
        // The kept-aside amount is never discretionary, so it is out of the basis too.
        const cashCycleBasis = startOfDayLiquid == null ? null : Math.max(0,
            startOfDayLiquid
            + spentBeforeToday
            - upcomingBillsReserve
            - billsPosted
            - keptAside);

        // Manual wallet only (no linked TRANSACTION account) and a known cash
        // position: the wallet is stale for unlogged days (header, CASH note).
        const manualCash = cashKnown && inputs.hasLinkedCashAccount === false;
        const pacingApplies = cycleBudget > 0 || manualCash;

        // Per-CYCLE goal hold (audit A2 — see header). Fixed for the whole pay
        // cycle and taken out of the POOL. Cap basis = the cycle's discretionary
        // money: budget − all bills for the cycle, due or already posted (a no-
        // budget cash user: the stable cash basis above; no budget and no cash:
        // nothing to hold from → 0).
        const capBasis = cycleBudget > 0
            ? cycleBudget - billsWholeCycle
            : (cashCycleBasis ?? 0);
        goalReserve = deriveCycleGoalHold({
            goals: inputs.goals,
            viewerPrefs: inputs.goalPriorityPrefs,
            contributions: inputs.goalContributions,
            cycleStart: payCycle.cycleStart,
            nextPayday: payCycle.nextPayday,
            now,
            homeCurrency: inputs.homeCurrency,
            capBasis: Math.max(0, capBasis),
        });
        // Opted out of reserving: nothing is held (the hold is still in
        // `goalReserve` for anything that wants to show what the targets ask).
        const holdTotal = reserveApplies ? (goalReserve.appliedTotal ?? 0) : 0;
        const holdScale = goalReserve.holdScale ?? 1;

        // Cash side holds only the UNFUNDED part of the hold: money the user has
        // already moved into a goal has left the wallet (liquid already net), so
        // holding it again would double-charge. Never more than half of the
        // STABLE cash basis — the same "at most half" rule the old per-day
        // reserve applied to the binding constraint — and, being fixed for the
        // cycle, it cannot release held money as the user spends. Computed ONCE:
        // today's figure and tomorrow's projection share it.
        let cashHold = 0;
        let unfundedHold = 0;
        if (holdTotal > 0) {
            for (const line of goalReserve.lines) {
                unfundedHold += Math.max(0,
                    (line.holdTotal ?? 0) * holdScale - Math.max(0, line.contributedThisCycle ?? 0));
            }
        }
        if (holdTotal > 0 && cashCycleBasis != null) {
            cashHold = Math.min(unfundedHold, GOAL_RESERVE_MAX_FRACTION * cashCycleBasis);
        }

        // The steady pace for a given goal hold (budget side) and cash hold (cash
        // side): the LOWER of the budget pace and — for manual-cash users — the cash
        // pace, so a cash-limited user stays flat rather than being assumed to have
        // spent more than the wallet holds. No basis at all → 0 (nothing to assume).
        const paceFor = (hold: number, cashHoldFor: number): number => {
            let pace = Infinity;
            if (cycleBudget > 0) pace = Math.max(0, cycleBudget - hold - billsWholeCycle) / cycleDaysTotal;
            if (manualCash && cashCycleBasis != null) {
                pace = Math.min(pace, Math.max(0, cashCycleBasis - cashHoldFor) / cycleDaysTotal);
            }
            return Number.isFinite(pace) ? pace : 0;
        };
        const assumedFor = (hold: number, cashHoldFor: number, unloggedCount: number): number =>
            pacingApplies ? paceFor(hold, cashHoldFor) * unloggedCount : 0;

        const assumedHold = assumedFor(holdTotal, cashHold, unloggedToday.length);
        // Same pace with NO hold — the "without my goals" figure (read-only).
        const assumedNoHold = assumedFor(0, 0, unloggedToday.length);
        assumedUnloggedOut = assumedHold;
        pacingMode = !pacingApplies
            ? 'normal'
            : loggedDays.size === 0 ? 'no_logging' : (assumedHold > 0 ? 'partial' : 'normal');

        // Budget pace with the hold removed from the pool.
        const budgetAllowance = calculateDailyAllowance(
            cycleBudget - holdTotal, cycleSpent + assumedHold, todaySpending, payCycle.daysRemaining, upcomingBillsReserve);
        const budgetAllowanceNoHold = calculateDailyAllowance(
            cycleBudget, cycleSpent + assumedNoHold, todaySpending, payCycle.daysRemaining, upcomingBillsReserve);
        startOfDayLiquidOut = startOfDayLiquid;

        // Cash constraint (audit F3): the budget pace is only safe when the
        // user actually holds the cash. Start-of-day liquid (minus the same
        // bill reserve, the unfunded goal hold and — manual wallet only — the
        // unlogged days' assumed spend) spread across the remaining days caps the
        // allowance. Unknown cash position → budget pace stands.
        if (startOfDayLiquid != null) {
            cashGoalHoldOut = cashHold;
            cashAssumedOut = manualCash ? assumedHold : 0;
            const cashAfterBills = startOfDayLiquid - cashAssumedOut - upcomingBillsReserve;
            keptAsideCovered = Math.min(keptAside, Math.max(0, cashAfterBills));
            const afterBills = cashAfterBills - keptAside;
            const cashAllowance = Math.max(0,
                (afterBills - cashGoalHoldOut) / Math.max(1, payCycle.daysRemaining));
            const cashAllowanceNoHold = Math.max(0,
                (startOfDayLiquid - (manualCash ? assumedNoHold : 0) - upcomingBillsReserve - keptAside)
                / Math.max(1, payCycle.daysRemaining));
            // No budget (known date, unknown amount — pocket money that varies)
            // must not min() with a £0 budget pace, or safe-to-spend collapses
            // even when the wallet has cash to last until the next drop.
            if (cycleBudget <= 0) {
                dailyAllowance = cashAllowance;
                allowanceBeforeGoalHold = cashAllowanceNoHold;
                limitingConstraint = 'cash';
            } else {
                dailyAllowance = Math.min(budgetAllowance, cashAllowance);
                allowanceBeforeGoalHold = Math.min(budgetAllowanceNoHold, cashAllowanceNoHold);
                limitingConstraint = cashAllowance < budgetAllowance ? 'cash' : 'budget';
            }
        } else {
            dailyAllowance = budgetAllowance;
            allowanceBeforeGoalHold = budgetAllowanceNoHold;
            limitingConstraint = null;
        }
        safeToSpend = dailyAllowance <= 0 ? 0 : Math.max(0, dailyAllowance - todaySpending);

        // Tomorrow, composed the same way: today's spend folds into the cycle
        // (spentBeforeToday' = cycleSpent, todaySpending' = 0), one fewer day,
        // and the SAME hold (it is fixed for the cycle). Today becomes a past day,
        // so the unlogged-day rule and the pace are re-run for tomorrow's view —
        // exactly what tomorrow's own derivation will do if nothing more is logged.
        // daysRemaining <= 1 means tomorrow is a NEW cycle — no projection.
        if (payCycle.daysRemaining <= 1) {
            projectedBase = null;
        } else {
            const tomorrowDays = payCycle.daysRemaining - 1;
            // Cash on hand tomorrow morning: today's manual spend has already left
            // the wallet (no add-back).
            const liquidNow = cashKnown ? Number(inputs.liquidCash) : null;
            const billsPostedTomorrow = Math.max(0, cycleSpent - userLoggedThroughToday);
            const billsWholeTomorrow = upcomingBillsReserve + billsPostedTomorrow;
            const cashBasisTomorrow = liquidNow == null ? null : Math.max(0,
                liquidNow + cycleSpent - upcomingBillsReserve - billsPostedTomorrow - keptAside);
            // The cash hold is capped at a fraction of the cash BASIS, and tomorrow's
            // basis already folds today's linked spend back in (it is not "stable"
            // across midnight for a linked account), so reusing today's hold
            // overshot tomorrow's allowance by about (½ linked spend) ÷ (days-1).
            // Recompute it from tomorrow's own basis; the unfunded part is unchanged.
            const cashHoldTomorrow = holdTotal > 0 && cashBasisTomorrow != null
                ? Math.min(unfundedHold, GOAL_RESERVE_MAX_FRACTION * cashBasisTomorrow)
                : 0;
            let paceTomorrow = Infinity;
            if (cycleBudget > 0) paceTomorrow = Math.max(0, cycleBudget - holdTotal - billsWholeTomorrow) / cycleDaysTotal;
            if (manualCash && cashBasisTomorrow != null) {
                paceTomorrow = Math.min(paceTomorrow, Math.max(0, cashBasisTomorrow - cashHoldTomorrow) / cycleDaysTotal);
            }
            const assumedTomorrow = pacingApplies && Number.isFinite(paceTomorrow)
                ? paceTomorrow * unloggedTomorrowCount
                : 0;
            const tomorrowBudget = calculateDailyAllowance(
                cycleBudget - holdTotal, cycleSpent + assumedTomorrow, 0, tomorrowDays, upcomingBillsReserve);
            if (liquidNow != null) {
                const afterBills = liquidNow - (manualCash ? assumedTomorrow : 0) - upcomingBillsReserve - keptAside;
                const tomorrowCash = Math.max(0, (afterBills - cashHoldTomorrow) / tomorrowDays);
                projectedBase = cycleBudget <= 0
                    ? tomorrowCash
                    : Math.min(tomorrowBudget, tomorrowCash);
            } else {
                projectedBase = tomorrowBudget;
            }
        }
    }

    // ── Planned days (2026-10-01): applied AFTER the pipeline, budget mode only ──
    // See the header. `base` is whatever the pipeline decided (cash cap, goal hold,
    // unlogged-day pace and bills included): plans only move money BETWEEN days.
    const allowanceWithoutPlans = dailyAllowance;
    const projectedWithoutPlans = projectedBase;
    let plannedTodayOut: PlannedDay | null = null;
    let plansAheadOut: PlannedDay[] = [];
    let planShortfallOut = 0;
    if (!isStretchMode && inputs.plannedDays && inputs.plannedDays.length > 0) {
        const n = Math.max(1, payCycle.daysRemaining);
        const todayNum = localDayNumber(todayStart);
        const inWindow = plannedDaysInWindow(inputs.plannedDays, todayNum, n);
        if (inWindow.length > 0) {
            const spread = spreadPlannedPool(allowanceWithoutPlans * n, n, inWindow, todayNum);
            dailyAllowance = spread.first;
            // Its own pool: the figure "without my goals" would have had, planned the
            // same way, so goalHoldToday (their difference) stays an honest like-for-like.
            allowanceBeforeGoalHold = spreadPlannedPool(allowanceBeforeGoalHold * n, n, inWindow, todayNum).first;
            safeToSpend = dailyAllowance <= 0 ? 0 : Math.max(0, dailyAllowance - todaySpending);
            planShortfallOut = spread.shortfall;
            const todaysPlan = inWindow.find(p => p.dayNum === todayNum);
            plannedTodayOut = todaysPlan ? toPlannedDay(todaysPlan) : null;
            plansAheadOut = inWindow.filter(p => p.dayNum > todayNum).map(toPlannedDay);
            // Tomorrow's projection takes tomorrow's own pool and only the plans from
            // tomorrow on (today's has happened: its real spend is already folded in).
            // projectedBase is null on the last day of the cycle — nothing to move.
            if (projectedBase != null) {
                const daysTomorrow = Math.max(1, n - 1);
                projectedBase = spreadPlannedPool(
                    projectedBase * daysTomorrow,
                    daysTomorrow,
                    inWindow.filter(p => p.dayNum > todayNum),
                    todayNum + 1,
                ).first;
            }
        }
    }

    // ── Weekly safe to spend (2026-10-06): the pool above, re-read over the calendar week ──
    // The week is Monday to Sunday, cut at payday (stretch mode has no payday). Its
    // allowance is fixed once it starts: lib/weeklySafeToSpend.ts rewinds today's pool
    // to the week's first day, so what the user spent since then (and what the engine
    // assumed for days they did not log) is added back before the week is sized.
    const weekWin = weekWindow(now, isStretchMode ? null : payCycle);
    const weekStartNum = localDayNumber(weekWin.weekStart);
    const todayDayNum = localDayNumber(todayStart);
    // Spent earlier this week = what the user actually LOGGED (tracked subscription and
    // auto-billed charges are pre-committed, not discretionary), the same rule the
    // unlogged-day pacing uses.
    const weekSpentBeforeToday = weekStartNum >= todayDayNum
        ? 0
        : [...userLoggedByDay(realSpend, inputs.subscriptions, inputs.homeCurrency,
            weekWin.weekStart, todayDayNum - 1).values()].reduce((sum, v) => sum + v, 0);
    const unloggedPace = unloggedOut.length > 0 ? assumedUnloggedOut / unloggedOut.length : 0;
    const weekAssumedBeforeToday = isStretchMode ? 0
        : unloggedPace * unloggedOut.filter(n => n >= weekStartNum && n < todayDayNum).length;
    // A planned big day moves money between days of the cycle; inside the rest of this
    // week it adds Σ planned − Σ ordinary days to what the week may spend.
    let weekPlanDelta = 0;
    if (!isStretchMode && inputs.plannedDays && inputs.plannedDays.length > 0) {
        const cycleDays = Math.max(1, payCycle.daysRemaining);
        const planned = plannedDaysInWindow(inputs.plannedDays, todayDayNum, cycleDays);
        if (planned.length > 0) {
            const spread = spreadPlannedPool(allowanceWithoutPlans * cycleDays, cycleDays, planned, todayDayNum);
            let planSum = 0;
            for (let k = 0; k < weekWin.daysLeft; k += 1) {
                const plan = planned.find(p => p.dayNum === todayDayNum + k);
                planSum += k === 0 ? dailyAllowance : plan ? plan.amount : spread.shared;
            }
            weekPlanDelta = planSum - allowanceWithoutPlans * weekWin.daysLeft;
        }
    }
    // Planned days earlier this week: their spend is already counted, so the week keeps
    // what they were allowed too (buildWeeklyFigure pastPlanned).
    const weekPastPlanned = !isStretchMode && todayDayNum > weekStartNum
        ? plannedDaysInWindow(inputs.plannedDays, weekStartNum, todayDayNum - weekStartNum).map(p => p.amount)
        : [];
    const weekSpreadDays = isStretchMode ? Math.max(1, stretchHorizonDays) : Math.max(1, payCycle.daysRemaining);
    const weekly = buildWeeklyFigure({
        poolNow: allowanceWithoutPlans * weekSpreadDays,
        spreadDays: weekSpreadDays,
        rolling: isStretchMode,
        elapsed: weekDaysElapsed(weekWin.weekStart, now),
        todaySpending,
        spentBeforeToday: weekSpentBeforeToday,
        assumedBeforeToday: weekAssumedBeforeToday,
        window: weekWin,
        planDelta: weekPlanDelta,
        pastPlanned: weekPastPlanned,
    });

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
        upcomingBills,
        keptAside,
        keptAsideCovered,
        goalReservePerDay: reserveApplies ? goalReserve.appliedPerDay : 0,
        goalHoldToday: Math.max(0, allowanceBeforeGoalHold - dailyAllowance),
        pacingMode,
        cycleDaysTotal: cycleDaysTotalOut,
        assumedUnloggedSpend: assumedUnloggedOut,
        cashAssumedUnlogged: cashAssumedOut,
        unloggedDayNumbers: unloggedOut,
        billsThisCycle: isStretchMode ? upcomingBillsReserve : billsThisCycleOut,
        goalReserve,
        limitingConstraint,
        projectedTomorrowAllowance: projectedBase,
        startOfDayLiquid: startOfDayLiquidOut,
        cashGoalHold: cashGoalHoldOut,
        allowanceBeforeGoalHold,
        allowanceWithoutPlans,
        plannedToday: plannedTodayOut,
        plansAhead: plansAheadOut,
        planAdjustment: dailyAllowance - allowanceWithoutPlans,
        planShortfall: planShortfallOut,
        projectedTomorrowWithoutPlans: projectedWithoutPlans,
        weekly,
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
 *
 * `walletKnown` (audit A4, optional): the caller's positive proof that the
 * manual wallet has been USED, so a £0 reading is a real £0, not the column
 * default. Without it, a user who spends their wallet to exactly £0 flips from
 * a ~£0 headline to the full budget pace (cash treated as unknown). There is no
 * profiles column that records "wallet was set" (manual_wallet_balance is a
 * nullable NUMERIC DEFAULT 0; balance check-in, onboarding and pot/goal moves
 * all write only the balance + a transactions row), so the signal is the
 * LEDGER: any manual (bank_account_id IS NULL) wallet-moving transaction proves
 * the balance trigger has touched the wallet — see walletKnownFromTransactions.
 * The reliable caller derivation is a cheap existence query, not the cycle
 * window (a wallet spent to £0 last cycle leaves no rows this cycle):
 *
 *   supabase.from('transactions').select('id').eq('user_id', uid)
 *     .is('bank_account_id', null).eq('is_sample', false).limit(1)
 *   → walletKnown = data.length > 0
 *
 * (walletKnownFromTransactions(txns) is the no-extra-query fallback when only
 * the cycle window is at hand — sufficient but not necessary.) A negative
 * wallet is already non-zero and needs no flag. Default absent = old behaviour.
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
    /** True = the manual wallet has been used, so wallet === 0 is a KNOWN £0
     *  (cap applies). See the doc above for exactly what to pass. */
    walletKnown?: boolean;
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

    if (wallet === 0 && !hasHomeCashAccount && opts.walletKnown !== true) return null;
    // walletKnown === false is the caller's explicit "no user-made wallet row
    // exists". A wallet at or below zero is then just the column default — or the
    // auto-biller debiting a wallet that was never set (a £30 gym subscription
    // leaves it at -£30) — never a balance the user told us. Treating that as a
    // known -£30 cash figure pinned the hero to £0 forever. Unknown = no cash cap.
    // (A POSITIVE wallet is always something the user put there, so it stays.)
    if (opts.walletKnown === false && !hasHomeCashAccount && wallet <= 0) return null;
    return wallet + linkedCash;
}

/**
 * Does the user have a linked home-currency TRANSACTION account — i.e. is the
 * `liquidCash` figure LIVE (bank-synced) rather than the manual wallet alone,
 * which only moves when the user logs? Feeds `hasLinkedCashAccount`. Same
 * account rules as deriveLiquidCash: hidden accounts are the caller's filter,
 * SAVINGS accounts and foreign-currency accounts never count (they are not in
 * the spendable figure), and an unknown home currency reads as "no".
 */
export function hasLiveLinkedCash(
    cashAccounts: { account_type?: string | null; currency?: string | null }[] | null | undefined,
    homeCurrency?: string | null,
): boolean {
    const home = (homeCurrency ?? '').toUpperCase();
    if (!home) return false;
    return (cashAccounts ?? []).some(acc =>
        (acc.account_type ?? '').toUpperCase() === 'TRANSACTION'
        && (acc.currency ?? home).toUpperCase() === home);
}

/**
 * True when `txns` contains at least one MANUAL wallet-moving row — proof the
 * manual wallet has been used (see deriveLiquidCash `walletKnown`). Manual =
 * no bank_account_id (linked rows never touch manual_wallet_balance); a row
 * needs a non-zero amount. The pass-through type carries the optional
 * `is_sample` flag so first-run demo rows never count, and the subscription
 * biller's auto-billed rows never count either.
 *
 * Sufficient, not necessary: it only sees the rows the caller holds, so prefer
 * an existence query over all history when one is affordable.
 */
export function walletKnownFromTransactions(
    txns: (SafeToSpendTxn & { is_sample?: boolean | null })[] | null | undefined,
): boolean {
    return (txns ?? []).some(t =>
        !t.bank_account_id
        && t.is_sample !== true
        // The biller's own rows debit a wallet the user may never have set: they
        // prove nothing about it (lib/unloggedDays.ts AUTO_BILLED_MARKER).
        && !AUTO_BILLED_MARKER.test(t.description ?? '')
        && Number.isFinite(Number(t.amount))
        && Number(t.amount) !== 0,
    );
}
