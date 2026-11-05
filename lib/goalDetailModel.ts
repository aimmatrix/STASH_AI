// lib/goalDetailModel.ts
//
// Pure pieces of the personal goal screen (app/(tabs)/goals/[id].tsx), kept out
// of the 3,000-line screen so each rule is testable:
//
//  - mergeGoalActivity: ONE list for what used to be two ("Activity" and "Saved
//    entries"). Every contribution and every withdrawal is still there, a
//    contribution that can still be taken back keeps its undo, nothing is lost.
//  - moreOptionsSummary: the one line under "More goal options" that shows the
//    settings which matter (priority changes the spending reserve) while the
//    rest stays folded away.
//  - reminderRecordDecision: what a tapped saving reminder (`?record=1`) does
//    once the goal and plan are re-read. It only ever decides whether to OPEN
//    the review sheet; nothing here records money.

import { fillTokens, translateUiString } from './i18n/translationStore';
import type { SavingContext } from './goalSaving';
import type { RetentionDays } from './goals';
import { formatRetentionLabel } from './goals';

const t = translateUiString;

// ── Merged activity ──────────────────────────────────────────────────────────

export interface ActivityContribution {
    id: string;
    amount: number;
    withdrawn_amount?: number | null;
    fully_withdrawn_at?: string | null;
    created_at: string;
}

export interface ActivityWithdrawal {
    id: string;
    amount: number;
    created_at: string;
}

export interface ActivityRow {
    /** Stable list key. */
    key: string;
    kind: 'saving' | 'withdrawal';
    /** What was recorded or taken back (the original amount for a saving). */
    amount: number;
    /** A saving only: what is still in the goal from it. */
    remaining: number;
    /** A saving only: part of it was taken back, some is still there. */
    partlyWithdrawn: boolean;
    /** A saving only: undo is available (something from it is still in the goal). */
    canUndo: boolean;
    /** goal_contributions.id for a saving; the undo target. */
    contributionId?: string;
    created_at: string;
}

/** Newest first; contributions and withdrawals together. */
export function mergeGoalActivity(contributions: ActivityContribution[], withdrawals: ActivityWithdrawal[]): ActivityRow[] {
    const savings: ActivityRow[] = contributions.map((c) => {
        const withdrawn = Number(c.withdrawn_amount) || 0;
        const remaining = Math.max(0, (Number(c.amount) || 0) - withdrawn);
        return {
            key: `saving-${c.id}`,
            kind: 'saving' as const,
            amount: Number(c.amount) || 0,
            remaining,
            partlyWithdrawn: withdrawn > 0 && remaining > 0,
            canUndo: remaining > 0,
            contributionId: c.id,
            created_at: c.created_at,
        };
    });
    const taken: ActivityRow[] = withdrawals.map((w) => ({
        key: `withdrawal-${w.id}`,
        kind: 'withdrawal' as const,
        amount: Number(w.amount) || 0,
        remaining: 0,
        partlyWithdrawn: false,
        canUndo: false,
        created_at: w.created_at,
    }));
    return [...savings, ...taken].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

// ── "More goal options" summary ──────────────────────────────────────────────

/**
 * "Priority: High · Keep 30 days after". Built from separately translated
 * pieces (never a translated template literal). Retention is left out once the
 * goal is complete: the reached banner already states it, with its own Change.
 */
export function moreOptionsSummary(input: {
    /** Already-translated priority name ("High"). */
    priorityLabel: string;
    retentionDays: RetentionDays | undefined;
    completed: boolean;
}): string {
    const parts = [fillTokens(t('Priority: {priority}'), { '{priority}': input.priorityLabel })];
    if (!input.completed) {
        parts.push(input.retentionDays === null
            ? t('Keep forever')
            : fillTokens(t('Keep {period} after'), { '{period}': t(formatRetentionLabel(input.retentionDays)) }));
    }
    return parts.join(' · ');
}

// ── Notification route: ?record=1 ────────────────────────────────────────────

export type ReminderRecordDecision =
    | { open: true; prefill: number }
    | { open: false; reason: 'no_goal' | 'complete' | 'nothing_due' };

/**
 * Whether a tapped reminder opens the review sheet, and with what amount.
 * The inputs are the FRESH reads (the goal row and loadSavingContext), never the
 * numbers the push was sent with.
 *   - no goal (inaccessible, deleted): the normal screen handles it;
 *   - complete or archived: no positive suggestion;
 *   - nothing left in this plan period (no plan, already recorded, or snoozed to
 *     a zero due): the normal screen, no sheet.
 */
/**
 * The same decision on a shared goal, from the member's own plan view: only a contribution
 * that is actually due opens the review. A finished or archived goal has no primary action.
 */
export function sharedReminderRecordDecision(view: {
    primary: { id: string } | null;
    prefillAmount: number | null;
}): ReminderRecordDecision {
    if (!view.primary) return { open: false, reason: 'complete' };
    if (view.primary.id !== 'review_contribution' || !(Number(view.prefillAmount) > 0)) {
        return { open: false, reason: 'nothing_due' };
    }
    return { open: true, prefill: Number(view.prefillAmount) };
}

export function reminderRecordDecision(input: {
    goal: { target_amount: number; current_amount: number; completed_at?: string | null } | null;
    context: Pick<SavingContext, 'currentAmount' | 'suggestion'> | null;
}): ReminderRecordDecision {
    const { goal, context } = input;
    if (!goal) return { open: false, reason: 'no_goal' };
    const saved = context?.currentAmount ?? goal.current_amount;
    if (goal.completed_at || (goal.target_amount > 0 && saved >= goal.target_amount)) {
        return { open: false, reason: 'complete' };
    }
    const due = context?.suggestion.dueAmount ?? 0;
    if (!(due > 0)) return { open: false, reason: 'nothing_due' };
    return { open: true, prefill: due };
}
