// lib/moneyStretch/offerPolicy.ts
//
// When may the app interrupt, and when must it stay quiet? One pure function
// decides, from a snapshot of everything the host knows, what (if anything) to
// show for Money Stretch. It never reads storage: the host loads the history
// (lib/moneyStretch/offerStore.ts) and passes it in.
//
// Surfaces:
//   sheet  one AUTOMATIC bottom sheet. Only for a cash `at_risk` or `shortfall`.
//   row    a quiet inline row on Home: a budget-pace review, a shortfall that may
//          not interrupt, or "Plan to your next money date" when the cash is fine
//          to plan with but the pace is unknown.
//   none   nothing, with the reason.
//
// Rules (docs/plans/money-stretch-plan-2026-11-05.md section 6):
//   HARD suppressors, nothing at all (not even a row): still loading, history not
//   loaded, the figure is unavailable, offline, an active Comeback, an active
//   stretch/runway (it gets updates on its own surface, never another start offer).
//   SOFT suppressors, the sheet only: another sheet is open, this period's offer
//   was already shown / dismissed ("Not now") / accepted, or one automatic sheet
//   has already appeared in the last 7 days (rolling cap, whatever the period).
//   An essentials SHORTFALL whose sheet is suppressed still returns a `row`, so it
//   stays visible inline. An `at_risk` whose sheet is suppressed is quiet (the user
//   said not now); the budget/plan rows below it can still show.
//   Simultaneous reasons merge into ONE decision: `reason` is the most urgent,
//   `merged` lists every reason that applied.
//
// Host contract: decide ONCE when a sheet is about to open and hold the result.
// Recording the 'shown' event makes the very next decideOffer() answer `none`
// (already shown this period); re-deciding while the sheet is up would dismiss it.
// The history is device-local in v1 (offerStore), so the cap does not survive a
// reinstall or span devices; a server-side record is the follow-up.
//
// Pure: no I/O, no React.

import { dayKeyFromNumber, localDayNumber } from '../../utils/calendarDays';
import { parseRunwayDate, toRunwayDate } from '../runway';
import { getWeekWindow } from '../budgetPeriod';
import type { BudgetPaceAssessment } from './budgetPace';
import type { CashRisk } from './cashRisk';

export const SHEET_CAP_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export type OfferEventType = 'shown' | 'dismissed' | 'accepted';
export type OfferSurface = 'sheet' | 'row';

/** One thing that happened to an offer. `at` is epoch ms. */
export interface OfferHistoryRecord {
    type: OfferEventType;
    at: number;
    /** From periodKeyFor(): the cash period ('cash:2026-11-19') or the budget period ('budget:week:2026-11-02'). */
    periodKey: string;
    /** Default 'sheet'. */
    surface?: OfferSurface;
}

export type OfferReason =
    | 'cash_shortfall'
    | 'cash_at_risk'
    | 'budget_over'
    | 'budget_ahead_of_pace'
    | 'plan_to_date';

export type OfferSuppression =
    | 'loading'
    | 'history_unavailable'
    | 'figure_unavailable'
    | 'offline'
    | 'comeback_active'
    | 'active_stretch'
    | 'another_sheet_open'
    | 'accepted_this_period'
    | 'dismissed_this_period'
    | 'already_shown_this_period'
    | 'weekly_cap'
    | 'no_period'
    | 'nothing_to_offer';

export interface OfferState {
    cashRisk: CashRisk;
    budgetPace: BudgetPaceAssessment | null;
    /** A stretch (runway or plan) is already running. */
    activeStretch: boolean;
    comebackActive: boolean;
    isOnline: boolean;
    isLoading: boolean;
    /** The hero figure could not be computed (fetch failure): never offer from a missing number. */
    figureUnavailable: boolean;
    anotherSheetOpen: boolean;
    /** The cash period, from periodKeyFor({ kind: 'cash', ... }). null when there is no date. */
    periodKey: string | null;
    /** The budget period, from periodKeyFor({ kind: 'budget', ... }). Defaults to periodKey. */
    budgetPeriodKey?: string | null;
    now: number | Date;
    /** null = not loaded / unreadable. */
    history: readonly OfferHistoryRecord[] | null;
}

export type OfferDecision =
    | { show: 'sheet'; reason: OfferReason; merged: OfferReason[]; periodKey: string }
    | { show: 'row'; reason: OfferReason; merged: OfferReason[]; periodKey: string | null }
    | { show: 'none'; suppressedBy: OfferSuppression };

export type PeriodKeyInput =
    | { kind: 'cash'; moneyArrives: Date | string }
    | { kind: 'budget'; period: 'week' | 'month'; today: Date; weekStartsOn?: number };

/**
 * A stable id for the period an offer belongs to.
 *   cash:YYYY-MM-DD           the day the money arrives (editing the date starts a new
 *                             period, but the rolling 7-day cap still applies)
 *   budget:week:YYYY-MM-DD    the week's first day (Monday by default)
 *   budget:month:YYYY-MM-DD   the month's first day
 * null when the date cannot be read.
 */
export function periodKeyFor(input: PeriodKeyInput): string | null {
    if (input.kind === 'cash') {
        const day = parseRunwayDate(input.moneyArrives);
        return day ? `cash:${toRunwayDate(day)}` : null;
    }
    if (Number.isNaN(input.today.getTime())) return null;
    if (input.period === 'month') {
        return `budget:month:${toRunwayDate(new Date(input.today.getFullYear(), input.today.getMonth(), 1))}`;
    }
    const start = getWeekWindow(input.today, input.weekStartsOn ?? 1).start;
    return `budget:week:${dayKeyFromNumber(localDayNumber(start))}`;
}

function nowMs(now: number | Date): number {
    return now instanceof Date ? now.getTime() : now;
}

function recordsFor(history: readonly OfferHistoryRecord[], periodKey: string, surface: OfferSurface): OfferHistoryRecord[] {
    return history.filter((r) => r.periodKey === periodKey && (r.surface ?? 'sheet') === surface);
}

const none = (suppressedBy: OfferSuppression): OfferDecision => ({ show: 'none', suppressedBy });

export function decideOffer(state: OfferState): OfferDecision {
    if (state.isLoading) return none('loading');
    if (state.history === null) return none('history_unavailable');
    if (state.figureUnavailable) return none('figure_unavailable');
    if (!state.isOnline) return none('offline');
    if (state.comebackActive) return none('comeback_active');
    if (state.activeStretch) return none('active_stretch');

    const history = state.history;
    const now = nowMs(state.now);
    const { cashRisk, budgetPace } = state;

    // Every reason that applies right now, most urgent first.
    const merged: OfferReason[] = [];
    if (cashRisk.kind === 'shortfall') merged.push('cash_shortfall');
    if (cashRisk.kind === 'at_risk') merged.push('cash_at_risk');

    const budgetKey = state.budgetPeriodKey ?? state.periodKey;
    const budgetDismissed = budgetKey != null
        && recordsFor(history, budgetKey, 'row').some((r) => r.type === 'dismissed' || r.type === 'accepted');
    const budgetTop = budgetDismissed ? null : budgetPace?.top ?? null;
    if (budgetTop) merged.push(budgetTop.kind === 'over' ? 'budget_over' : 'budget_ahead_of_pace');

    const cashUnknownWithPlan = cashRisk.kind === 'unknown' && cashRisk.preview != null;
    if (cashUnknownWithPlan) merged.push('plan_to_date');

    const sheetWanted = cashRisk.kind === 'shortfall' || cashRisk.kind === 'at_risk';
    let sheetBlock: OfferSuppression | null = null;
    if (sheetWanted) {
        if (!state.periodKey) {
            sheetBlock = 'no_period';
        } else {
            const mine = recordsFor(history, state.periodKey, 'sheet');
            const lastSheetShown = history
                .filter((r) => r.type === 'shown' && (r.surface ?? 'sheet') === 'sheet')
                .reduce((latest, r) => Math.max(latest, r.at), -Infinity);
            if (state.anotherSheetOpen) sheetBlock = 'another_sheet_open';
            else if (mine.some((r) => r.type === 'accepted')) sheetBlock = 'accepted_this_period';
            else if (mine.some((r) => r.type === 'dismissed')) sheetBlock = 'dismissed_this_period';
            else if (mine.some((r) => r.type === 'shown')) sheetBlock = 'already_shown_this_period';
            else if (now - lastSheetShown < SHEET_CAP_WINDOW_MS) sheetBlock = 'weekly_cap';
        }
        if (!sheetBlock) {
            return { show: 'sheet', reason: merged[0], merged, periodKey: state.periodKey as string };
        }
        if (cashRisk.kind === 'shortfall') {
            // An essentials gap stays visible inline even when it may not interrupt.
            return { show: 'row', reason: 'cash_shortfall', merged, periodKey: state.periodKey };
        }
        // at_risk with the sheet blocked: nothing from the cash side, but a budget review row may still show.
        const rest = merged.filter((r) => r !== 'cash_at_risk');
        if (rest.length === 0) return none(sheetBlock);
        return { show: 'row', reason: rest[0], merged: rest, periodKey: budgetKey ?? null };
    }

    if (merged.length === 0) return none('nothing_to_offer');
    return {
        show: 'row',
        reason: merged[0],
        merged,
        periodKey: merged[0] === 'plan_to_date' ? state.periodKey : budgetKey ?? null,
    };
}
