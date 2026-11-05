// lib/moneyStretch/evaluate.ts
//
// The glue between what the dashboard already knows and the Money Stretch engine:
// one pure function turns dashboard-shaped inputs into the preview, the observed
// pace, the cash-risk verdict, the budget-pace flags and the single adjustment the
// offer UI shows. No I/O, no React: hooks/useMoneyStretchOffer.ts feeds it.
//
// Also here, because they are the same kind of decision and want the same tests:
//   - isCashFresh        is the balance recent enough to forecast from?
//   - buildOfferSheetModel  the numbers the "Make it last" sheet prints
//   - budgetWarningsToSend  which categories may still push "you're nearly there"
//   - offerAnalyticsProps   the only properties an offer event may carry (no money)

import { calendarDaysBetween } from '../../utils/calendarDays';
import { parseRunwayDate } from '../runway';
import { suggestAdjustment, type AdjustmentSuggestion } from './adjustment';
import { assessBudgetPace, type BudgetPaceAssessment, type BudgetPaceFlag, type CategoryBudgetInput } from './budgetPace';
import { assessCashRisk, type CashRisk, type DatedBill } from './cashRisk';
import type { OfferReason, OfferSurface } from './offerPolicy';
import { periodKeyFor } from './offerPolicy';
import { observedDailyPace, type ObservedPace, type PaceTransaction } from './pace';
import { buildStretchPreview, type StretchPreview } from './preview';
import { fromMinor, minorFactorFor, toMinor } from './money';

// ─── Cash freshness ──────────────────────────────────────────────────────────

/** The plan's freshness gate: a balance synced or confirmed within 24 hours. */
export const CASH_FRESH_WINDOW_MS = 24 * 60 * 60 * 1000;
/**
 * How recent a balance CONFIRMATION must be for a day's manual expense to carry it: someone who
 * logs every day and confirmed their balance this week is still forecastable, but one expense
 * must never make a months-old wallet balance look current.
 */
export const BALANCE_CONFIRMED_WINDOW_MS = 7 * CASH_FRESH_WINDOW_MS;
/** A clock a few minutes ahead of the server must not make fresh data look stale or future. */
const CLOCK_SKEW_MS = 5 * 60 * 1000;

export interface LinkedConnectionFreshness {
    lastSyncedAt: string | null | undefined;
    /** Any provider error: an unresolved sync problem means the balance cannot be trusted. */
    lastError: string | null | undefined;
}

export interface CashFreshnessInput {
    now: number | Date;
    /** lib/balanceCheckIn.fetchLastCheckInAt: the user typed the balance their bank shows. */
    checkInAt?: string | null;
    /** bank_accounts.last_balance_at of the MANUAL accounts. */
    manualBalanceAts?: readonly (string | null | undefined)[];
    /** bank_connections for the linked accounts. */
    linkedConnections?: readonly LinkedConnectionFreshness[];
    /** When the user last LOGGED a manual expense (it moves the wallet, so the wallet is current to then). */
    lastManualTxnAt?: string | null;
    /** The balance stated when the weekly plan was saved (lib/plan/planHome marker): a confirmation, 7-day tier only. */
    openingBalanceAt?: string | null;
}

function within(value: string | null | undefined, nowMs: number, windowMs: number): boolean {
    if (!value) return false;
    const t = new Date(value).getTime();
    if (Number.isNaN(t)) return false;
    return t <= nowMs + CLOCK_SKEW_MS && nowMs - t <= windowMs;
}

/**
 * Is the balance recent enough to forecast from? True when ANY of:
 *   - a linked connection synced within 24h with no error (an error voids it however recent);
 *   - a balance check-in, or a manual account's balance timestamp, within 24h;
 *   - a balance CONFIRMATION (check-in, manual account balance, the plan's opening balance)
 *     within 7 days AND a manual expense logged in the last 24h. That keeps people who log
 *     every day eligible, while one expense alone proves nothing about an old balance.
 * The engine consumes the answer as a boolean (lib/moneyStretch/index.ts).
 */
export function isCashFresh(input: CashFreshnessInput): boolean {
    const nowMs = input.now instanceof Date ? input.now.getTime() : input.now;
    const day = CASH_FRESH_WINDOW_MS;
    const manualAts = input.manualBalanceAts ?? [];
    if ((input.linkedConnections ?? []).some((c) => !c.lastError && within(c.lastSyncedAt, nowMs, day))) return true;
    if (within(input.checkInAt, nowMs, day) || manualAts.some((at) => within(at, nowMs, day))) return true;
    if (!within(input.lastManualTxnAt, nowMs, day)) return false;
    const week = BALANCE_CONFIRMED_WINDOW_MS;
    return within(input.checkInAt, nowMs, week)
        || manualAts.some((at) => within(at, nowMs, week))
        || within(input.openingBalanceAt, nowMs, week);
}

// ─── Evaluation ──────────────────────────────────────────────────────────────

/** A bill the dashboard reserves (lib/safeToSpend UpcomingBillItem). */
export interface EvaluationBill {
    /** Local calendar day, 'YYYY-MM-DD'. */
    due: string;
    amount: number;
}

/** The slice of a dashboard CategoryBudgetStatus the pace check reads. */
export interface EvaluationCategoryBudget {
    category: string;
    /** Weekly limit. */
    limit: number;
    /** Weekly spent. */
    spent: number;
}

export interface MoneyStretchEvaluationInput {
    now: Date;
    currencyCode: string;
    /** Start-of-day spendable cash; null = unknown (never 0). */
    cash: number | null;
    /**
     * Today's countable spend from LINKED accounts (home currency). A linked row only exists once a
     * sync brought it in, and that sync refreshed the balance too, so the balance is already net of
     * it while the Runway (which takes ALL of today's spend off its pot) would take it off again.
     * Added back to the cash here, so the plan, the button and the Runway's pot start from the same
     * start-of-day money.
     */
    linkedSpendToday?: number;
    /** Monthly budget x 12 / 365 when the user has a budget (the hero's own ceiling); null = none. */
    dailyCeiling?: number | null;
    /** What the hero loses to goals each day; the sheet must match it, and a Runway leaves it out of its pot. */
    goalHoldPerDay?: number;
    bills: readonly EvaluationBill[];
    keptAside: number;
    /** The last ~28 days of transactions. null = not loaded. */
    transactions: readonly PaceTransaction[] | null;
    /** The day new money lands ('YYYY-MM-DD'); null = unknown. */
    moneyArrives: string | null;
    cashFresh: boolean;
    categoryBudgets: readonly EvaluationCategoryBudget[];
    weekStartsOn?: number;
}

export interface MoneyStretchEvaluation {
    moneyArrives: string | null;
    preview: StretchPreview | null;
    pace: ObservedPace;
    cashRisk: CashRisk;
    budgetPace: BudgetPaceAssessment;
    /** The one swap that would close part of a weekly gap, or null. */
    adjustment: AdjustmentSuggestion | null;
    /** The weekly gap the adjustment is sized against (0 when there is none). */
    gapPerWeek: number;
    /** 'cash:YYYY-MM-DD' or null when the money date is unknown. */
    periodKey: string | null;
    /** 'budget:week:YYYY-MM-DD'. */
    budgetPeriodKey: string | null;
}

export function evaluateMoneyStretch(input: MoneyStretchEvaluationInput): MoneyStretchEvaluation {
    const { now, currencyCode } = input;
    const arrives = parseRunwayDate(input.moneyArrives);
    const moneyArrives = arrives ? input.moneyArrives : null;

    // Bills that fall due before the money arrives are the ones this period must cover.
    const datedBills: DatedBill[] = [];
    for (const bill of input.bills) {
        const due = parseRunwayDate(bill.due);
        const amount = Number(bill.amount);
        if (!due || !Number.isFinite(amount) || amount <= 0) continue;
        if (arrives && due.getTime() >= arrives.getTime()) continue;
        datedBills.push({ date: bill.due, amount });
    }
    // Sum in minor units so £0.10 + £0.20 cannot leave a float tail in the preview.
    const factor = minorFactorFor(currencyCode);
    const billsBeforeEnd = fromMinor(datedBills.reduce((s, b) => s + toMinor(b.amount, factor), 0), factor);

    const linkedBack = Number.isFinite(input.linkedSpendToday) ? Math.max(0, input.linkedSpendToday as number) : 0;
    // The hero takes the goal hold off AFTER the budget ceiling, so the ceiling drops by it too.
    const goalPerDay = Number.isFinite(input.goalHoldPerDay) ? Math.max(0, input.goalHoldPerDay as number) : 0;
    const coveredDays = moneyArrives
        ? Math.max(0, calendarDaysBetween(now, parseRunwayDate(moneyArrives) ?? now))
        : 0;
    const ceilingAfterGoals = input.dailyCeiling == null ? null : Math.max(0, input.dailyCeiling - goalPerDay);
    const preview = input.cash != null && moneyArrives
        ? buildStretchPreview({
            cash: fromMinor(toMinor(input.cash, factor) + toMinor(linkedBack, factor), factor),
            dailyCeiling: ceilingAfterGoals,
            goalHold: goalPerDay * coveredDays,
            billsBeforeEnd,
            keptAside: Math.max(0, input.keptAside || 0),
            today: now,
            moneyArrives,
            currencyCode,
        })
        : null;

    const pace = observedDailyPace(input.transactions, now, { currencyCode });
    // Goals take all the spare money: Home already says so, and it is the user's choice, not a gap.
    // No plan to offer (never a £0.00 plan) and no shortfall to report. Protected money stays protected.
    const goalsHoldAll = goalPerDay > 0 && (preview?.kind === 'shortfall'
        ? preview.goalHold > 0
        : preview?.kind === 'plan' && ceilingAfterGoals != null && Math.floor(ceilingAfterGoals * factor + 1e-9) < 1);
    const cashRisk: CashRisk = goalsHoldAll
        ? { kind: 'unknown', reason: 'goals_hold_all' }
        : assessCashRisk({
            preview,
            pace,
            cashFresh: input.cashFresh,
            today: now,
            moneyArrives,
            bills: datedBills,
        });

    const paceInputs: CategoryBudgetInput[] = input.categoryBudgets.map((b) => ({
        category: b.category,
        weeklyLimit: b.limit,
        weeklySpent: b.spent,
    }));
    const budgetPace = assessBudgetPace(paceInputs, now, { weekStartsOn: input.weekStartsOn, currencyCode });

    const gapPerWeek = cashRisk.kind === 'at_risk' ? cashRisk.gapPerDay * 7 : 0;
    const adjustment = gapPerWeek > 0 ? suggestAdjustment(input.transactions, gapPerWeek, now, { currencyCode }) : null;

    return {
        moneyArrives,
        preview,
        pace,
        cashRisk,
        budgetPace,
        adjustment,
        gapPerWeek,
        periodKey: moneyArrives ? periodKeyFor({ kind: 'cash', moneyArrives }) : null,
        budgetPeriodKey: periodKeyFor({ kind: 'budget', period: 'week', today: now, weekStartsOn: input.weekStartsOn }),
    };
}

/**
 * A plan offer needs a Runway to start, and a Runway needs its end date after its start date, so
 * with fewer than two covered days there is nothing the button could create. For anyone who is not
 * in stretch mode the plan verdicts (at risk, or fine to plan with) become "nothing to offer";
 * a shortfall is still true and stays.
 */
export function withoutUnstartablePlan(evaluation: MoneyStretchEvaluation): MoneyStretchEvaluation {
    const risk = evaluation.cashRisk;
    const plan = risk.kind === 'at_risk' ? risk.preview : risk.kind === 'unknown' ? risk.preview : undefined;
    if (!plan || plan.days >= 2) return evaluation;
    return { ...evaluation, cashRisk: { kind: 'unknown', reason: 'no_date' }, adjustment: null, gapPerWeek: 0 };
}

// ─── The sheet's numbers ─────────────────────────────────────────────────────

interface SheetBase {
    /** The day the money lands, 'YYYY-MM-DD'. */
    moneyArrives: string;
    available: number;
    bills: number;
    keptAside: number;
    days: number;
    /** Local midnight of the last covered day (the runway's INCLUSIVE end date). */
    lastCoveredDay: Date;
    lastCoveredDayKey: string;
    /** For analytics, never printed: how sure the figure is. */
    confidence: 'high' | 'medium';
}

export interface PlanSheetModel extends SheetBase {
    /** Held for goals over the period; the hero's goal hold, so the two figures agree. */
    goalHold: number;
    kind: 'plan';
    spendable: number;
    perDay: number;
    perDayMinor: number;
    /** The observed pace and the days the spendable money covers at it. null when the pace is unknown. */
    pace: { perDay: number; coveredDays: number } | null;
    adjustment: AdjustmentSuggestion | null;
}

export interface ShortfallSheetModel extends SheetBase {
    kind: 'shortfall';
    gap: number;
    keptAsideCausesGap: boolean;
}

export type OfferSheetModel = PlanSheetModel | ShortfallSheetModel;

/**
 * What the "Make it last" sheet prints, or null when the verdict has nothing to offer
 * (ok, or unknown without a plan to show). at_risk and unknown-with-a-plan share the plan
 * layout; only at_risk carries the observed pace.
 */
export function buildOfferSheetModel(evaluation: MoneyStretchEvaluation): OfferSheetModel | null {
    const { cashRisk, moneyArrives } = evaluation;
    if (!moneyArrives) return null;

    if (cashRisk.kind === 'shortfall') {
        const p = cashRisk.preview;
        return {
            kind: 'shortfall',
            moneyArrives,
            available: p.available,
            bills: p.bills,
            keptAside: p.keptAside,
            days: p.days,
            lastCoveredDay: p.lastCoveredDay,
            lastCoveredDayKey: p.lastCoveredDayKey,
            confidence: 'high',
            gap: cashRisk.gap,
            keptAsideCausesGap: cashRisk.keptAsideCausesGap,
        };
    }

    const plan = cashRisk.kind === 'at_risk' ? cashRisk.preview : cashRisk.kind === 'unknown' ? cashRisk.preview ?? null : null;
    if (!plan) return null;
    const paceKnown = cashRisk.kind === 'at_risk' && evaluation.pace.known && evaluation.pace.perDayMinor > 0;
    // "At your recent pace that covers about N days" is only said when N is short of the period: a
    // pace that would last the whole period (the risk came from a bill's timing) has no such line.
    const coveredDays = paceKnown && evaluation.pace.known
        ? Math.max(0, Math.floor(plan.spendable / evaluation.pace.perDay))
        : null;
    const pace = paceKnown && evaluation.pace.known && coveredDays != null && coveredDays < plan.days
        ? { perDay: evaluation.pace.perDay, coveredDays }
        : null;
    return {
        kind: 'plan',
        moneyArrives,
        available: plan.available,
        bills: plan.bills,
        keptAside: plan.keptAside,
        goalHold: plan.goalHold,
        days: plan.days,
        lastCoveredDay: plan.lastCoveredDay,
        lastCoveredDayKey: plan.lastCoveredDayKey,
        confidence: paceKnown ? 'high' : 'medium',
        spendable: plan.spendable,
        perDay: plan.perDay,
        perDayMinor: plan.perDayMinor,
        pace,
        adjustment: cashRisk.kind === 'at_risk' ? evaluation.adjustment : null,
    };
}

/** True when two models print the same plan (same money date, days and daily figure). */
export function sameOfferNumbers(a: OfferSheetModel | null, b: OfferSheetModel | null): boolean {
    if (!a || !b || a.kind !== b.kind) return false;
    if (a.moneyArrives !== b.moneyArrives || a.days !== b.days) return false;
    if (a.kind === 'plan' && b.kind === 'plan') return a.perDayMinor === b.perDayMinor;
    if (a.kind === 'shortfall' && b.kind === 'shortfall') return a.gap === b.gap && a.keptAsideCausesGap === b.keptAsideCausesGap;
    return false;
}

// ─── Budget push gating ──────────────────────────────────────────────────────

export interface BudgetWarning {
    category: string;
    /** Percent of the weekly limit used, for the notification copy. */
    pct: number;
}

/**
 * The categories that may still send "you've used X% of your budget": only those the
 * pace check flags (ahead of pace, or over with time left). A category at 80% on the last
 * days of its period, or any bill-like one, is not a warning: that was the false alarm
 * the generic >= 80% push produced. Pure, so the dashboard hook's gating is a unit test.
 */
export function budgetWarningsToSend(
    categoryBudgets: readonly EvaluationCategoryBudget[],
    now: Date,
    opts: { weekStartsOn?: number; currencyCode?: string | null } = {},
): BudgetWarning[] {
    const assessment = assessBudgetPace(
        categoryBudgets.map((b) => ({ category: b.category, weeklyLimit: b.limit, weeklySpent: b.spent })),
        now,
        { weekStartsOn: opts.weekStartsOn, currencyCode: opts.currencyCode },
    );
    return assessment.flags.map((f: BudgetPaceFlag) => ({ category: f.category, pct: Math.round(f.usedPct) }));
}

// ─── Analytics ───────────────────────────────────────────────────────────────

export type OfferKind = 'plan' | 'shortfall' | 'plan_to_date' | 'budget_ahead_of_pace' | 'budget_over';

export interface OfferAnalyticsProps {
    /** The reason the policy gave (cash_at_risk, cash_shortfall, ...). */
    trigger: OfferReason;
    kind: OfferKind;
    confidence: 'high' | 'medium';
    surface: OfferSurface;
}

/**
 * Event properties for the stretch_offer_* events. Closed vocabularies only: never a balance,
 * amount, merchant or category name (docs/plans/money-stretch-plan-2026-11-05.md section 9).
 */
export function offerAnalyticsProps(args: {
    trigger: OfferReason;
    surface: OfferSurface;
    model?: OfferSheetModel | null;
    budgetKind?: 'ahead_of_pace' | 'over';
}): OfferAnalyticsProps {
    const { trigger, surface, model, budgetKind } = args;
    if (budgetKind) {
        return {
            trigger,
            kind: budgetKind === 'over' ? 'budget_over' : 'budget_ahead_of_pace',
            confidence: 'high',
            surface,
        };
    }
    if (trigger === 'plan_to_date') return { trigger, kind: 'plan_to_date', confidence: 'medium', surface };
    return {
        trigger,
        kind: model?.kind === 'shortfall' ? 'shortfall' : 'plan',
        confidence: model?.confidence ?? 'medium',
        surface,
    };
}

// ─── Runway sizing ───────────────────────────────────────────────────────────

/**
 * The `starting_amount` that makes the Runway's OWN per-day figure equal the one the sheet
 * promised. A runway shows (starting_amount - bills it reserves) / days (lib/runway.ts,
 * computeRunwayState), so the pot is the promised daily figure x days plus whatever the
 * runway will reserve for bills, never more than the money actually there (cash, with today's
 * linked spend added back, less what the user keeps aside). That covers a budget ceiling too:
 * a capped plan funds only perDay x days, and the rest stays in the wallet.
 *
 * `reserve` is the runway's own reserve (reserveBills over the same end date); when it could not
 * be read, pass the sheet's bills. If the reserve is larger than the sheet counted, the pot is
 * clamped to the money there and the runway shows a slightly smaller figure: it never invents cash.
 */
export function runwayStartingAmount(o: {
    perDay: number;
    days: number;
    reserve: number;
    available: number;
    keptAside: number;
    currencyCode: string;
}): number {
    const factor = minorFactorFor(o.currencyCode);
    const wanted = toMinor(o.perDay, factor) * Math.max(1, Math.floor(o.days)) + Math.max(0, toMinor(o.reserve, factor));
    const ceiling = Math.max(0, toMinor(o.available, factor) - Math.max(0, toMinor(o.keptAside, factor)));
    return fromMinor(Math.min(wanted, ceiling), factor);
}

// ─── Loading ─────────────────────────────────────────────────────────────────

/**
 * True until everything that decides whether a start offer is allowed is known: the dashboard,
 * the active Runway read, and the weekly plan. decideOffer must not run before them, or an
 * account that already has a Runway or plan would be offered a second one for a moment.
 */
export function offerStillLoading(o: { dashboardLoading: boolean; runwayKnown: boolean; planStatus: string }): boolean {
    return o.dashboardLoading || !o.runwayKnown || o.planStatus === 'loading';
}
