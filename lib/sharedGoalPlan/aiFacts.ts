// lib/sharedGoalPlan/aiFacts.ts
//
// The device half of the shared-plan reply contract
// (supabase/functions/_shared/groupPlanReply.ts — the same validator runs in
// gemini-proxy). The device posts the reply to every member, so this is where
// the check must hold even against an old server.

import {
    extractMoneyAmounts,
    extractMonthDays,
    GROUP_PLAN_FACTS_VERSION,
    validateGroupPlanReply,
    type GroupPlanFacts,
} from '../../supabase/functions/_shared/groupPlanReply';
import type { GroupPlan } from './planning';
import { deriveSharedPlanView } from './view';

/**
 * Every money figure and date the reply may use: whatever the validated
 * context states (goal, converted figures, plan lines, sub-goals, activity)
 * plus the plan's own dates.
 */
export function buildGroupPlanFacts(contextLines: string[], plan: GroupPlan | null): GroupPlanFacts {
    const text = contextLines.join('\n');
    const amounts = new Set<number>(extractMoneyAmounts(text).map((n) => Math.round(n * 1000) / 1000));
    const dates = new Set<string>(extractMonthDays(text).map((md) => `0000-${md}`));
    if (plan) {
        for (const key of [plan.deadlineKey, plan.completionKey]) if (key) dates.add(key);
        for (const m of plan.members) {
            if (m.commitment.firstDueDate) dates.add(m.commitment.firstDueDate);
            const s = m.status;
            if (s.kind === 'upcoming') dates.add(s.nextKey);
            if (s.kind === 'due_today') dates.add(s.dueKey);
            if (s.kind === 'not_recorded') { dates.add(s.sinceKey); dates.add(s.nextFutureKey); }
        }
    }
    return { version: GROUP_PLAN_FACTS_VERSION, allowedAmounts: [...amounts], allowedDates: [...dates] };
}

/** The app's own words, posted when the model's reply cannot be verified. */
export function deterministicGroupReply(plan: GroupPlan | null, todayKey: string): string | null {
    if (!plan) return null;
    const v = deriveSharedPlanView({ plan, viewerId: null, availability: 'ready', todayKey });
    return [v.headline, v.commitments, v.outcome, v.conditionalNote].filter(Boolean).join(' ') || null;
}

export type CheckedReply =
    | { kind: 'model'; text: string }
    | { kind: 'fallback'; text: string; reason: string }
    | { kind: 'none'; reason: string };

/** Use the model's reply if it passes the contract, else the deterministic summary. */
export function checkGroupPlanReply(input: {
    reply: string;
    facts: GroupPlanFacts;
    userMessage: string;
    plan: GroupPlan | null;
    todayKey: string;
}): CheckedReply {
    const verdict = validateGroupPlanReply(input.reply, input.facts, input.userMessage);
    if (verdict.ok) return { kind: 'model', text: input.reply.trim() };
    const fallback = deterministicGroupReply(input.plan, input.todayKey);
    return fallback ? { kind: 'fallback', text: fallback, reason: verdict.reason } : { kind: 'none', reason: verdict.reason };
}
