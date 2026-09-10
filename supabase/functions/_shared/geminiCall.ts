// supabase/functions/_shared/geminiCall.ts
//
// One model-call path for every edge function that talks to Gemini.
//
// DEFAULT_GEMINI_MODEL is a PINNED id (the bench says the pin is the fastest
// and most accurate option), and pinned Gemini ids retire without warning —
// that is exactly how three actions returned 500 for a day on 2026-09-01.
// gemini-proxy grew a private `generateWithModelFallback` for this, but
// analyze-bank-statement kept calling the pinned id directly, so a retirement
// would take every statement scan down while chat carried on. The helper now
// lives here and BOTH functions go through it: primary id → "not found" /
// "no longer available" / 404 → retry the same work ONCE on the rolling alias,
// with the retry row marked fallback_used.

import {
    fallbackModelFor,
    GEMINI_CALL_TIMEOUT_MS,
    GEMINI_SAFETY_SETTINGS,
    isModelUnavailableError,
    supportsThinkingBudget,
} from './geminiModel.ts';
import { withTimeout } from './withTimeout.ts';
import { timedAiCall } from './aiTelemetry.ts';

/**
 * Every full-tier call suppresses the hidden thinking budget (it otherwise eats
 * the output cap and truncates JSON at MAX_TOKENS). The LITE tier REJECTS the
 * field with INVALID_ARGUMENT, so it must be omitted there entirely — hence
 * supportsThinkingBudget() rather than a hardcoded spread.
 */
export function thinkingFor(modelId: string): Record<string, unknown> {
    return supportsThinkingBudget(modelId) ? { thinkingConfig: { thinkingBudget: 0 } } : {};
}

/** The shape every Gemini SDK call returns; `response` is left loose on purpose. */
export interface GeminiCallResult {
    response: any;
}

export interface ModelCallTelemetry {
    serviceClient: { from: (table: string) => any } | null;
    userId: string | null;
    action: string;
    promptChars?: number | null;
    /** Provider label for public.ai_calls; defaults to 'gemini'. */
    provider?: string;
    /**
     * True when this call is ALREADY a recovery path (e.g. the simplified
     * prompt-retry after unparseable JSON). ORed with the model-fallback flag
     * so the row is marked fallback_used either way.
     */
    fallbackUsed?: boolean;
}

/** Minimal structural type for the SDK client — avoids an npm: import here. */
export interface GenAiClient {
    getGenerativeModel: (opts: any) => any;
}

/**
 * Build the model, run `run(model)` against it, and retry ONCE on the fallback
 * id when the primary id has been retired. `run` receives the freshly built
 * model, so chat sessions (startChat + sendMessage, tool loops) are rebuilt on
 * the fallback rather than replayed against a dead handle.
 *
 * `timeout` defaults to a single GEMINI_CALL_TIMEOUT_MS deadline around the
 * whole of `run`; a number is an explicit budget in ms (vision actions pass
 * GEMINI_VISION_TIMEOUT_MS); tool loops pass false and put a deadline on each
 * round.
 */
export async function generateWithModelFallback(
    genAI: GenAiClient,
    primaryModelId: string,
    modelOpts: Record<string, unknown>,
    run: (model: any) => Promise<GeminiCallResult>,
    tel: ModelCallTelemetry,
    timeout: boolean | number = true,
): Promise<GeminiCallResult> {
    const budgetMs = typeof timeout === 'number' ? timeout : GEMINI_CALL_TIMEOUT_MS;
    const attempt = (modelId: string, fallbackUsed: boolean) => {
        const generationConfig = modelOpts.generationConfig as Record<string, unknown> | undefined;
        const model = genAI.getGenerativeModel({
            ...modelOpts,
            model: modelId,
            // thinkingConfig is per-model, so it is resolved here rather than at
            // each call site — a lite fallback must not inherit the flash flag.
            ...(generationConfig
                ? { generationConfig: { ...generationConfig, ...thinkingFor(modelId) } }
                : {}),
            // Explicit thresholds on every surface — finance coaching plus
            // opt-in roast mode needs HARASSMENT relaxed but not disabled.
            safetySettings: GEMINI_SAFETY_SETTINGS as any,
        } as any);
        return timedAiCall(
            tel.serviceClient,
            {
                userId: tel.userId,
                action: tel.action,
                model: modelId,
                provider: tel.provider ?? 'gemini',
                promptChars: tel.promptChars ?? null,
                fallbackUsed: fallbackUsed || tel.fallbackUsed === true,
                meta: fallbackUsed ? { retried_from: primaryModelId } : null,
            },
            // A non-positive budget would abort the call the moment it starts,
            // so it means "no deadline" — the same as timeout: false.
            () => (timeout !== false && budgetMs > 0
                ? withTimeout(run(model), budgetMs, tel.action)
                : run(model)),
        );
    };

    try {
        return await attempt(primaryModelId, false);
    } catch (err) {
        const fallbackId = fallbackModelFor(primaryModelId);
        if (!fallbackId || fallbackId === primaryModelId || !isModelUnavailableError(err)) throw err;
        console.error('[geminiCall] primary model rejected — retrying once on the rolling alias', {
            action: tel.action,
            primaryModelId,
            fallbackId,
            message: err instanceof Error ? err.message : String(err),
        });
        return await attempt(fallbackId, true);
    }
}
