// supabase/functions/_shared/atlasCallPlan.ts
//
// How an atlas_chat turn (Atlas text, Solon text and Solon calls) calls the
// model: the call policy, the time budgets and the strict JSON request. The
// proxy and the offline evaluation harness (scripts/bench/solon-final-eval.cjs)
// both build their calls from here, so an evaluation measures the production
// settings. The 28 Oct evaluation built its own request (temperature 0.4, 8,192
// output tokens, no thinking level, one 45 s attempt, no retry), which is not
// what production sends (review, 28 Oct, finding 3).
//
// Pure: no IO, no Deno globals, no remote imports.

import { GEMINI_CALL_BUDGETS, type CallBudget } from './geminiModel.ts';
import { MIN_RETRY_MS, type ModelCallPolicy } from './geminiCall.ts';

/**
 * An Atlas tool turn runs up to three model calls plus Places searches inside
 * one attempt, so its first attempt gets longer than a plain text turn; the
 * total still ends inside the text client's 30 s race.
 */
export const ATLAS_TOOL_CALL_BUDGET = { attemptMs: 16_000, totalMs: 25_000 } as const;
/** A malformed Atlas reply is regenerated only when at least this much of the budget is left. */
export const ATLAS_RETRY_HEADROOM_MS = 6_000;
/** With a tool reply in hand, the strict JSON turn starts only with this much of the budget left. */
export const ATLAS_STRICT_MIN_MS = 2 * MIN_RETRY_MS;

/** Every atlas_chat model call: model-aware thinking config, one retry on a transient failure. */
export const ATLAS_MODEL_POLICY = { thinking: 'minimal', retryTransient: true } as const satisfies ModelCallPolicy;

/** Budgets fit the client races (voice 20 s, text 30 s) with one retry. */
export function atlasCallBudget(o: { voiceCall: boolean; path: 'tools' | 'json' }): CallBudget {
    if (o.voiceCall) return GEMINI_CALL_BUDGETS.voice;
    return o.path === 'tools' ? ATLAS_TOOL_CALL_BUDGET : GEMINI_CALL_BUDGETS.text;
}

/** The policy for one turn: ATLAS_MODEL_POLICY plus this turn's budget and start. */
export function atlasCallPolicy(budget: CallBudget, startedAt: number): ModelCallPolicy {
    return { ...ATLAS_MODEL_POLICY, budget, startedAt };
}

/** The strict JSON-mode request (Solon always takes it). */
export function atlasStrictModelOpts(req: { systemInstruction: string; strictGenerationConfig: Record<string, unknown> }): Record<string, unknown> {
    return { systemInstruction: req.systemInstruction, generationConfig: req.strictGenerationConfig };
}

export function parsesAsJsonObject(text: string): boolean {
    try {
        const parsed = JSON.parse(text);
        return !!parsed && typeof parsed === 'object' && !Array.isArray(parsed);
    } catch {
        return false;
    }
}
