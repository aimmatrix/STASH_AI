// lib/goalCoach/detailActions.ts
//
// What the personal goal screen offers, decided from the coach's state. Pure, so
// "exactly one filled action per state" is a testable rule rather than a layout
// habit (docs/plans/goals-saving-plan-2026-11-05.md, section 3).
//
//   state                          the one filled action            quiet links
//   -----------------------------  -------------------------------  ------------------------
//   no plan (room or unknown)      Set up a saving plan / Choose    Record savings
//                                  an amount
//   plan due / not recorded        Record {amount} saved            Adjust plan, Not this time
//   plan too tight                 Adjust plan                      Record savings
//   date passed                    Review plan and date             Record savings, Adjust plan
//   on track / when money comes    Record savings                   Adjust plan
//   just recorded                  none (acknowledgement)           none: no ask for more
//   goal reached / archived        none                             none
//   no plan and no room            none (hardship beats upbeat)     Choose an amount, Record savings
//
// Action ids are the coach's own (CoachActionId) so the screen keeps one
// vocabulary; only the labels and what some of them open changed.

import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import { fillTokens, translateUiString } from '../i18n/translationStore';
import { coachAction, defaultFormatDay, type CoachActionId, type CoachAction, type CoachView } from './coach';
import { toMajor, toMinor } from './schedule';
import type { GoalPlan } from './types';

const t = translateUiString;

export type DetailAck = 'recorded' | 'complete' | null;

export interface DetailActions {
    /** The one filled button, or null for an acknowledgement or hardship state. */
    primary: CoachAction | null;
    /** Quiet text links, in order. Never filled. */
    links: CoachAction[];
    /** An acknowledgement state asks for nothing: no button, no link. */
    ack: DetailAck;
}

/** "Record savings": the manual way in. Opens the review sheet, never records by itself. */
function recordSavings(): CoachAction {
    return { id: 'add_savings', label: t('Record savings') };
}

/** "Record £18 saved": the plan's amount, capped at what is left. */
export function recordDueLabel(view: CoachView): string {
    const { facts } = view;
    const dueMinor = facts.plan ? Math.min(facts.plan.amountMinor, facts.remainingMinor) : 0;
    if (dueMinor <= 0) return t('Record savings');
    return fillTokens(t('Record {amount} saved'), {
        '{amount}': formatMoneyAnyCurrency(toMajor(dueMinor, facts.currency), facts.currency),
    });
}

export function pickDetailActions(view: CoachView, opts: { plansOff?: boolean } = {}): DetailActions {
    const plansOff = !!opts.plansOff;
    const hasPlan = !!view.facts.plan;
    const planLink = (id: CoachActionId): CoachAction[] => (plansOff ? [] : [coachAction(id)]);

    switch (view.state) {
        case 'completed':
            return { primary: null, links: [], ack: 'complete' };
        case 'archived':
            return { primary: null, links: [], ack: null };
        case 'just_recorded':
            return { primary: null, links: [recordSavings()], ack: 'recorded' };

        case 'deadline_passed':
            // A passed date is fixed by moving the date (the plan sheet cannot), so this
            // stays available even when plans are off; only the plan link needs plans.
            return {
                primary: { id: 'review_goal', label: plansOff ? t('Pick a new date') : t('Review plan and date') },
                links: [recordSavings(), ...(hasPlan ? planLink('adjust_plan') : [])],
                ack: null,
            };

        case 'plan_due':
        case 'plan_not_recorded':
            if (plansOff) return { primary: { id: 'add_savings', label: t('Record savings') }, links: [], ack: null };
            return {
                primary: { id: 'review_contribution', label: recordDueLabel(view) },
                links: [coachAction('adjust_plan'), coachAction('snooze')],
                ack: null,
            };

        case 'plan_tight':
            if (plansOff) return { primary: { id: 'add_savings', label: t('Record savings') }, links: [], ack: null };
            return { primary: coachAction('adjust_plan'), links: [recordSavings()], ack: null };

        case 'plan_on_track':
        case 'plan_when_paid':
            return { primary: { id: 'add_savings', label: t('Record savings') }, links: planLink('adjust_plan'), ack: null };

        case 'no_plan_ready':
            if (plansOff) return { primary: { id: 'add_savings', label: t('Record savings') }, links: [], ack: null };
            return { primary: { id: 'review_plan', label: t('Set up a saving plan') }, links: [recordSavings()], ack: null };

        case 'no_plan_unknown': {
            if (plansOff) return { primary: { id: 'add_savings', label: t('Record savings') }, links: [], ack: null };
            // "Update money details" is the coach's own secondary for missing income/bills data.
            const updateMoney = view.secondary.filter((a) => a.id === 'update_money');
            return {
                primary: { id: 'set_amount', label: t('Choose an amount') },
                links: [recordSavings(), ...updateMoney],
                ack: null,
            };
        }

        case 'no_plan_no_room':
            // Hardship: nothing is asked for. Both ways forward stay quiet.
            if (plansOff) return { primary: { id: 'add_savings', label: t('Record savings') }, links: [], ack: null };
            return {
                primary: null,
                links: [{ id: 'set_amount', label: t('Choose an amount') }, recordSavings()],
                ack: null,
            };
    }
}

/**
 * The line under a "just recorded" acknowledgement: what comes next. The next
 * planned date (already past anything recorded today) and, when the plan has
 * one still ahead, the next checkpoint. No ask for more money.
 */
export function nextStepLine(view: CoachView, formatDay: (key: string) => string = defaultFormatDay): string | null {
    const plan = view.facts.plan;
    if (!plan) return null;
    const parts: string[] = [];
    if (plan.nextDueKey) parts.push(fillTokens(t('Next: {date}'), { '{date}': formatDay(plan.nextDueKey) }));
    // A crossed checkpoint is already named in the coach's own detail line.
    if (plan.checkpointMinor != null && plan.checkpointMinor > view.facts.savedMinor) {
        parts.push(fillTokens(t('next checkpoint {amount}'), {
            '{amount}': formatMoneyAnyCurrency(toMajor(plan.checkpointMinor, view.facts.currency), view.facts.currency),
        }));
    }
    return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * "Next checkpoint: £50" for the top summary: the plan's existing checkpoint,
 * not a new milestone system. Left out where the coach's own line already
 * carries it (on track: "... · next checkpoint £50"; just recorded: the
 * acknowledgement shows the crossed or next checkpoint) and where nothing is
 * being asked of the person (complete, archived).
 */
export function checkpointSummaryLine(view: CoachView | null, plan: GoalPlan | null, savedAmount: number, currency: string): string | null {
    if (!view || !plan || plan.checkpointAmount == null) return null;
    if (view.state === 'plan_on_track' || view.state === 'just_recorded' || view.state === 'completed' || view.state === 'archived') return null;
    if (toMinor(plan.checkpointAmount, currency) <= toMinor(savedAmount, currency)) return null;
    return fillTokens(t('Next checkpoint: {amount}'), { '{amount}': formatMoneyAnyCurrency(plan.checkpointAmount, currency) });
}
