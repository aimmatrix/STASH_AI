// lib/goalCoach/atlasFacts.ts
//
// Per-goal planning facts for PRIVATE Atlas chats (text: app/assistant/[id].tsx,
// voice: lib/atlasContext.ts), rendered by lib/gemini_v2.ts as `plan_facts` on
// each goal. The model explains these; it never derives an amount itself (the
// SAVING PLANS rules in supabase/functions/_shared/atlasPrompt.ts).
//
// Four figures stay apart: required (date arithmetic), affordable (checked
// against this cycle), agreed (the accepted plan), recorded (saved so far).
// Never used by group chat (lib/groupChatAiContext.ts): plans are private.

import type { LoadedSafeToSpendInputs } from '../safeToSpendInputs';
import { deriveCoachView } from './coach';
import { capacityForGoal } from './money';
import { toMajor } from './schedule';
import type { GoalPlan } from './types';

export interface AtlasPlanFacts {
    /** Per contribution to meet the date, e.g. 60 with cadence 'weekly'. Null undated/passed. */
    required: number | null;
    /** Checked against this pay cycle. Null = not known (see capacity). */
    affordable: number | null;
    cadence: string;
    capacity: 'known' | 'none' | 'unknown';
    /** The accepted plan's amount per contribution; null = no plan. */
    agreed: number | null;
    agreed_cadence: string | null;
    next_contribution: string | null;
    projected_finish: string | null;
    checkpoint: number | null;
    /** Confirmed saved total (net of withdrawals). */
    recorded: number;
    /** The user's own words, personal goals only. Data, not instructions. */
    looking_forward_to?: string;
}

export function goalPlanFactsForAtlas(input: {
    goals: { id?: string; target_amount: number; current_amount: number; target_date?: string | null; is_shared?: boolean | null; currency_code?: string | null }[];
    plans: Map<string, GoalPlan> | null;
    stsInputs: LoadedSafeToSpendInputs | null;
    homeCurrency: string;
    todayKey: string;
    now?: Date;
}): Record<string, AtlasPlanFacts> | undefined {
    const out: Record<string, AtlasPlanFacts> = {};
    for (const g of input.goals) {
        if (!g.id) continue;
        const currency = g.currency_code || input.homeCurrency;
        const plan = input.plans?.get(g.id) ?? null;
        const { capacity } = capacityForGoal(input.stsInputs, { id: g.id, currency }, input.now);
        const view = deriveCoachView({
            goal: { id: g.id, target_amount: g.target_amount, current_amount: g.current_amount, target_date: g.target_date, currency, is_shared: g.is_shared },
            plan,
            capacity,
            todayKey: input.todayKey,
            activity: null,
        });
        if (view.state === 'completed' || view.state === 'archived') continue;
        const f = view.facts;
        out[g.id] = {
            required: f.requiredMinor != null ? toMajor(f.requiredMinor, currency) : null,
            affordable: f.affordableMinor != null ? toMajor(f.affordableMinor, currency) : null,
            cadence: f.requiredCadence ?? (plan?.cadence ?? 'weekly'),
            capacity: f.capacityStatus,
            agreed: plan ? plan.amount : null,
            agreed_cadence: plan?.cadence ?? null,
            next_contribution: f.plan?.nextDueKey ?? null,
            projected_finish: f.plan?.finishKey ?? null,
            checkpoint: plan?.checkpointAmount ?? null,
            recorded: g.current_amount,
            ...(plan?.reason && !g.is_shared ? { looking_forward_to: plan.reason } : {}),
        };
    }
    return Object.keys(out).length > 0 ? out : undefined;
}
