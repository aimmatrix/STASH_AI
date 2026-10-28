// The weekly briefing (plan §6.8): what changed since the last review, what
// needs attention, and ONE prioritised next action. The owner's response to
// that action is recorded as a WeeklyReview, which next week's briefing
// compares against.
//
// Built only from the cash engine's output and the records the owner entered.
// It never adds a figure of its own.
//
// Pure — no React, no supabase, no react-native, no clock. `today` is passed in.

import { dayKeyFromNumber, dayNumberFromKey } from '../../utils/calendarDays';
import type { ForecastResult, MissingItem } from './cashEngine';
import type { Pence } from './money';
import type { DayKey } from './types';

/** A review is due again this many days after the last one. */
export const REVIEW_EVERY_DAYS = 7;
/** Warn about the balance this many days before it goes stale (stale = over 7 days). */
export const BALANCE_AGEING_DAYS = 5;

export type ReviewOutcome = 'done' | 'not_now';

/** What the owner recorded at a weekly review. Stored; read back next week. */
export interface ReviewSnapshot {
    reviewedOn: DayKey;
    /** null when the forecast was incomplete at the time. */
    uncommittedPence: Pence | null;
    firstShortfallDate: DayKey | null;
    actionKind: NextActionKind;
    actionTitle: string;
    outcome: ReviewOutcome;
    calcVersion: string;
    inputsFingerprint: string;
}

export type AttentionItem =
    | { kind: 'incomplete'; missing: MissingItem[] }
    | { kind: 'shortfall'; date: DayKey; gapPence: Pence }
    | { kind: 'overdue_receipts'; count: number; amountPence: Pence; labels: string[] }
    | { kind: 'overdue_payments'; count: number; amountPence: Pence; labels: string[] }
    | { kind: 'balance_ageing'; asOf: DayKey; daysOld: number }
    | { kind: 'outdated_decisions'; count: number }
    | { kind: 'unconfirmed_receipts'; count: number; amountPence: Pence };

export type NextActionKind =
    | 'complete_records'
    | 'chase_overdue'
    | 'cover_shortfall'
    | 'mark_paid'
    | 'update_balance'
    | 'recheck_decisions'
    | 'confirm_receipts'
    | 'check_purchase';

/** Where in the website the action is done. */
export type ActionPlace = 'setup' | 'decisions' | 'afford';

export interface NextAction {
    kind: NextActionKind;
    place: ActionPlace;
}

export type Change =
    | { kind: 'uncommitted'; fromPence: Pence; toPence: Pence }
    | { kind: 'shortfall_new'; date: DayKey }
    | { kind: 'shortfall_cleared'; previousDate: DayKey }
    | { kind: 'shortfall_moved'; fromDate: DayKey; toDate: DayKey }
    | { kind: 'now_complete' }
    | { kind: 'now_incomplete' };

export interface Briefing {
    today: DayKey;
    /** True when there is no review yet, or the last one is REVIEW_EVERY_DAYS or more days old. */
    reviewDue: boolean;
    /** The day the next review is due, when one was recorded. */
    nextReviewOn: DayKey | null;
    lastReview: ReviewSnapshot | null;
    changes: Change[];
    attention: AttentionItem[];
    nextAction: NextAction;
}

const PRIORITY: { kind: AttentionItem['kind']; action: NextAction }[] = [
    { kind: 'incomplete', action: { kind: 'complete_records', place: 'setup' } },
    // An overdue customer payment is often the cause of a shortfall, so chasing it comes first.
    { kind: 'overdue_receipts', action: { kind: 'chase_overdue', place: 'setup' } },
    { kind: 'shortfall', action: { kind: 'cover_shortfall', place: 'setup' } },
    { kind: 'overdue_payments', action: { kind: 'mark_paid', place: 'setup' } },
    { kind: 'balance_ageing', action: { kind: 'update_balance', place: 'setup' } },
    { kind: 'outdated_decisions', action: { kind: 'recheck_decisions', place: 'decisions' } },
    { kind: 'unconfirmed_receipts', action: { kind: 'confirm_receipts', place: 'setup' } },
];

const sum = (xs: { amountPence: Pence }[]) => xs.reduce((s, x) => s + x.amountPence, 0);

/** The briefing for `today`. `outdatedDecisions` is the count of saved decisions whose figures have changed. */
export function buildBriefing(forecast: ForecastResult, today: DayKey, outdatedDecisions: number, lastReview: ReviewSnapshot | null): Briefing {
    const todayNum = dayNumberFromKey(today);
    if (todayNum === null) throw new Error(`buildBriefing: invalid today ${today}`);
    const attention: AttentionItem[] = [];

    if (forecast.status === 'incomplete') {
        attention.push({ kind: 'incomplete', missing: forecast.missing });
    } else {
        if (forecast.overdueReceipts.length) {
            attention.push({ kind: 'overdue_receipts', count: forecast.overdueReceipts.length, amountPence: sum(forecast.overdueReceipts), labels: [...new Set(forecast.overdueReceipts.map((i) => i.label))] });
        }
        if (forecast.firstShortfall) attention.push({ kind: 'shortfall', date: forecast.firstShortfall.date, gapPence: forecast.largestGap!.gapPence });
        if (forecast.overduePayments.length) {
            attention.push({ kind: 'overdue_payments', count: forecast.overduePayments.length, amountPence: sum(forecast.overduePayments), labels: [...new Set(forecast.overduePayments.map((i) => i.label))] });
        }
        const daysOld = todayNum - dayNumberFromKey(forecast.balanceAsOf)!;
        if (daysOld >= BALANCE_AGEING_DAYS) attention.push({ kind: 'balance_ageing', asOf: forecast.balanceAsOf, daysOld });
    }
    if (outdatedDecisions > 0) attention.push({ kind: 'outdated_decisions', count: outdatedDecisions });
    if (forecast.status === 'complete' && forecast.unconfirmedReceipts.length) {
        attention.push({ kind: 'unconfirmed_receipts', count: forecast.unconfirmedReceipts.length, amountPence: sum(forecast.unconfirmedReceipts) });
    }
    attention.sort((a, b) => PRIORITY.findIndex((p) => p.kind === a.kind) - PRIORITY.findIndex((p) => p.kind === b.kind));
    const top = attention[0];
    const nextAction: NextAction = top ? PRIORITY.find((p) => p.kind === top.kind)!.action : { kind: 'check_purchase', place: 'afford' };

    const changes: Change[] = [];
    if (lastReview) {
        if (forecast.status === 'complete') {
            if (lastReview.uncommittedPence === null) changes.push({ kind: 'now_complete' });
            else if (lastReview.uncommittedPence !== forecast.uncommittedPence) {
                changes.push({ kind: 'uncommitted', fromPence: lastReview.uncommittedPence, toPence: forecast.uncommittedPence });
            }
            const was = lastReview.firstShortfallDate;
            const now = forecast.firstShortfall?.date ?? null;
            if (!was && now) changes.push({ kind: 'shortfall_new', date: now });
            else if (was && !now) changes.push({ kind: 'shortfall_cleared', previousDate: was });
            else if (was && now && was !== now) changes.push({ kind: 'shortfall_moved', fromDate: was, toDate: now });
        } else if (lastReview.uncommittedPence !== null) {
            changes.push({ kind: 'now_incomplete' });
        }
    }

    const lastNum = lastReview ? dayNumberFromKey(lastReview.reviewedOn) : null;
    const reviewDue = lastNum === null || todayNum - lastNum >= REVIEW_EVERY_DAYS;
    return {
        today,
        reviewDue,
        nextReviewOn: lastNum === null ? null : dayKeyFromNumber(lastNum + REVIEW_EVERY_DAYS),
        lastReview,
        changes,
        attention,
        nextAction,
    };
}

/** The snapshot to store when the owner responds to this briefing's next action. */
export function reviewSnapshot(b: Briefing, forecast: ForecastResult, actionTitle: string, outcome: ReviewOutcome): ReviewSnapshot {
    return {
        reviewedOn: b.today,
        uncommittedPence: forecast.status === 'complete' ? forecast.uncommittedPence : null,
        firstShortfallDate: forecast.status === 'complete' ? forecast.firstShortfall?.date ?? null : null,
        actionKind: b.nextAction.kind,
        actionTitle,
        outcome,
        calcVersion: forecast.calcVersion,
        inputsFingerprint: forecast.inputsFingerprint,
    };
}
