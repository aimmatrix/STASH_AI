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
//
// Callers can opt into more through the `policy` argument (2026-09-23):
// model-aware thinking config, a retry on timeout / 429 / 5xx too, and
// per-attempt + overall deadlines that fit the client's race. Without a
// policy a call behaves exactly as before; only its telemetry row gains
// tokens, parse_ok and usage meta.

import {
    fallbackModelFor,
    fallbackReasonFor,
    GEMINI_CALL_TIMEOUT_MS,
    GEMINI_SAFETY_SETTINGS,
    generationConfigFor,
    isModelUnavailableError,
    supportsThinkingBudget,
    type CallBudget,
    type ThinkingLevel,
} from './geminiModel.ts';
import { TimeoutError, withTimeout } from './withTimeout.ts';
import { geminiCallRecord, mergeMeta, timedAiCall, type AiCallOutcome } from './aiTelemetry.ts';
import {
    getOpenAiFallbackClient,
    isProviderFailure,
    OpenAiUnsupportedError,
    openAiFallbackModelId,
    providerFailureReason,
    requestNeedsGemini,
} from './openAiFallback.ts';
import { classifyProviderDown, getGeminiBreaker } from './providerBreaker.ts';

/**
 * LEGACY config for callers without a policy. Every full-tier call suppresses
 * the hidden thinking budget (it otherwise eats the output cap and truncates
 * JSON at MAX_TOKENS). The LITE tier REJECTS the field with INVALID_ARGUMENT,
 * so it must be omitted there entirely — hence supportsThinkingBudget()
 * rather than a hardcoded spread. Model-aware callers get
 * generationConfigFor() instead (thinkingLevel on 3.x, no temperature).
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
    /** Merged into every row's meta (e.g. client_build). Small, never user content. */
    meta?: Record<string, unknown> | null;
    /**
     * Quality fields read off a successful result before its row is written:
     * parse_ok and meta flags such as card_type or claim_without_card. Its
     * parseOk wins over the automatic JSON check. If it throws, the row keeps
     * the automatic fields.
     */
    annotate?: (res: GeminiCallResult) => AiCallOutcome | null | undefined;
}

/**
 * Minimal structural type for the SDK client — avoids an npm: import here.
 * The old SDK and GeminiRestClient (geminiRest.ts) both fit it.
 */
export interface GenAiClient {
    getGenerativeModel: (opts: any, requestOptions?: { timeout?: number; signal?: AbortSignal }) => any;
}

/** Opt-in behaviour for one call. Omit it entirely for the legacy behaviour. */
export interface ModelCallPolicy {
    /**
     * Resolve generationConfig per model with generationConfigFor(): a
     * thinkingConfig the model accepts, no temperature / topP / topK on 3.x,
     * output headroom for thoughts, and no JSON mode alongside tools on 2.5.
     * Resolved again for the retry model, so each attempt gets a config its
     * own model accepts.
     */
    thinking?: ThinkingLevel;
    /** Also retry once after a timeout, 429, 5xx or dropped connection. A retired id always retries. */
    retryTransient?: boolean;
    /** The retry model. Default fallbackModelFor(primary); null = never retry. */
    fallbackModelId?: string | null;
    /** Deadlines per attempt and across the primary plus the retry; replaces `timeout`. See GEMINI_CALL_BUDGETS. */
    budget?: CallBudget;
    /** When `budget.totalMs` started counting (e.g. the request's start). Default: now. */
    startedAt?: number;
}

/** A retry with less time than this left cannot answer in time: rethrow the first error instead. */
export const MIN_RETRY_MS = 2_000;

/**
 * With a budget, each HTTP request is also aborted this long after the
 * attempt's deadline, so an abandoned socket is closed instead of running on
 * after the retry has started. The grace lets withTimeout's TimeoutError win
 * the race, so the row and the retry reason say 'timeout'.
 */
export const ABORT_GRACE_MS = 250;

/**
 * `run`'s view of its attempt. With a budget, `signal` aborts when the attempt
 * ends: on its deadline, when it throws, or when it returns. Every request
 * made through the attempt's model carries it (so an abandoned tool loop's
 * next Gemini request fails at once), and a tool loop checks it before each
 * tool call and before writing shared state, so a loop the retry abandoned
 * makes no more Places or Gemini calls and cannot overwrite the retry's
 * results. Without a budget it never aborts.
 */
export type AttemptRun = (model: any, signal: AbortSignal) => Promise<GeminiCallResult>;

function describeThinking(tc: unknown): string | null {
    const t = tc as { thinkingBudget?: unknown; thinkingLevel?: unknown } | undefined;
    if (typeof t?.thinkingLevel === 'string') return t.thinkingLevel;
    if (typeof t?.thinkingBudget === 'number') return `budget:${t.thinkingBudget}`;
    return null;
}

/**
 * Build the model, run `run(model)` against it, and retry ONCE on the fallback
 * id when the primary id has been retired (or, with policy.retryTransient,
 * after a timeout / 429 / 5xx). `run` receives the freshly built model, so
 * chat sessions (startChat + sendMessage, tool loops) are rebuilt on the
 * fallback rather than replayed against a dead handle.
 *
 * `timeout` defaults to a single GEMINI_CALL_TIMEOUT_MS deadline around the
 * whole of `run`; a number is an explicit budget in ms (vision actions pass
 * GEMINI_VISION_TIMEOUT_MS); tool loops pass false and put a deadline on each
 * round. `policy.budget` replaces it with a per-attempt deadline that is also
 * capped by what is left of the overall budget.
 *
 * Each attempt writes one ai_calls row with tokens, finishReason and
 * modelVersion. A tool loop's row carries the LAST response's usage.
 */
export async function generateWithModelFallback(
    genAI: GenAiClient,
    primaryModelId: string,
    modelOpts: Record<string, unknown>,
    run: AttemptRun,
    tel: ModelCallTelemetry,
    timeout: boolean | number = true,
    policy: ModelCallPolicy = {},
): Promise<GeminiCallResult> {
    const budgetMs = typeof timeout === 'number' ? timeout : GEMINI_CALL_TIMEOUT_MS;
    const budget = policy.budget;
    const startedAt = policy.startedAt ?? Date.now();
    const remainingMs = () => (budget ? budget.totalMs - (Date.now() - startedAt) : Number.POSITIVE_INFINITY);
    const hasTools = Array.isArray(modelOpts.tools) && modelOpts.tools.length > 0;

    const configFor = (modelId: string): Record<string, unknown> | undefined => {
        const generationConfig = modelOpts.generationConfig as Record<string, unknown> | undefined;
        if (policy.thinking) {
            return generationConfigFor(modelId, { ...(generationConfig ?? {}), thinking: policy.thinking, withTools: hasTools });
        }
        // thinkingConfig is per-model, so it is resolved here rather than at
        // each call site — a lite fallback must not inherit the flash flag.
        return generationConfig ? { ...generationConfig, ...thinkingFor(modelId) } : undefined;
    };

    const attempt = (
        modelId: string,
        retry: { from: string; reason: string } | null,
        deadlineMs: number | undefined,
        // Set only for the last-resort OpenAI attempt: a different client and
        // no Gemini-specific thinking / safety fields.
        other?: { client: GenAiClient; provider: string },
    ) => {
        const client = other?.client ?? genAI;
        const generationConfig = other
            ? (modelOpts.generationConfig as Record<string, unknown> | undefined)
            : configFor(modelId);
        const params = {
            ...modelOpts,
            model: modelId,
            ...(generationConfig ? { generationConfig } : {}),
            // Explicit thresholds on every surface — finance coaching plus
            // opt-in roast mode needs HARASSMENT relaxed but not disabled.
            ...(other ? {} : { safetySettings: GEMINI_SAFETY_SETTINGS as any }),
        } as any;
        // Legacy calls keep the one-argument form they always had.
        const controller = new AbortController();
        const model = deadlineMs !== undefined
            ? client.getGenerativeModel(params, { timeout: deadlineMs + ABORT_GRACE_MS, signal: controller.signal })
            : client.getGenerativeModel(params);
        const jsonExpected = generationConfig?.responseMimeType === 'application/json';
        const thinking = other ? null : describeThinking(generationConfig?.thinkingConfig);
        // Failed rows say why the provider failed ('billing', 'key', ...), so a
        // new instance can tell a dead account from a bad request
        // (providerBreaker seed). A request OpenAI cannot represent never
        // reached it and writes no row.
        const describeError = (err: unknown) => {
            if (err instanceof OpenAiUnsupportedError) return { skip: true };
            // Only failures that say something about the whole account are
            // labelled, so a feature-specific 403 cannot seed other instances.
            const down = classifyProviderDown(err);
            return down ? { meta: { provider_failure: down.reason } } : null;
        };
        return timedAiCall(
            tel.serviceClient,
            {
                userId: tel.userId,
                action: tel.action,
                model: modelId,
                provider: other?.provider ?? tel.provider ?? 'gemini',
                promptChars: tel.promptChars ?? null,
                fallbackUsed: retry !== null || tel.fallbackUsed === true,
                meta: mergeMeta(
                    tel.meta,
                    thinking ? { thinking } : null,
                    retry ? { retried_from: retry.from, retry_reason: retry.reason } : null,
                ),
            },
            () => {
                if (deadlineMs !== undefined) {
                    // The attempt is over either way: stop whatever `run` left running.
                    return withTimeout(run(model, controller.signal), deadlineMs, tel.action)
                        .finally(() => controller.abort());
                }
                // A non-positive budget would abort the call the moment it starts,
                // so it means "no deadline" — the same as timeout: false.
                return timeout !== false && budgetMs > 0
                    ? withTimeout(run(model, controller.signal), budgetMs, tel.action)
                    : run(model, controller.signal);
            },
            (res) => {
                const auto = geminiCallRecord(res?.response, { jsonExpected });
                let extra: AiCallOutcome | null | undefined = null;
                try {
                    extra = tel.annotate?.(res);
                } catch (e) {
                    console.warn('[geminiCall] annotate threw', { action: tel.action, e: String(e) });
                }
                const served = other ? (res?.response as { requestModel?: unknown } | undefined)?.requestModel : undefined;
                return {
                    ...auto,
                    ...(typeof served === 'string' && served ? { model: served } : {}),
                    ...(extra?.outputChars !== undefined ? { outputChars: extra.outputChars } : {}),
                    parseOk: extra?.parseOk !== undefined ? extra.parseOk : auto.parseOk,
                    meta: mergeMeta(auto.meta, extra?.meta),
                };
            },
            describeError,
        );
    };

    // With a budget the first attempt may not use more than its share, and
    // never less than MIN_RETRY_MS even when the request started late.
    const firstDeadline = budget ? Math.max(MIN_RETRY_MS, Math.min(budget.attemptMs, remainingMs())) : undefined;
    const viaGemini = async (firstMs: number | undefined = firstDeadline): Promise<GeminiCallResult> => {
        try {
            return await attempt(primaryModelId, null, firstMs);
        } catch (err) {
            const fallbackId = policy.fallbackModelId !== undefined ? policy.fallbackModelId : fallbackModelFor(primaryModelId);
            const reason = fallbackReasonFor(err);
            const retryable = policy.retryTransient
                ? reason !== null
                // Legacy rule: only a retired id. A TimeoutError never counts,
                // even when its deadline happens to contain "404".
                : reason !== 'timeout' && isModelUnavailableError(err);
            if (!fallbackId || fallbackId === primaryModelId || !retryable) throw err;
            const left = remainingMs();
            if (left < MIN_RETRY_MS) {
                console.error('[geminiCall] primary model failed with no time left to retry', {
                    action: tel.action,
                    primaryModelId,
                    reason,
                    leftMs: Math.round(left),
                });
                throw err;
            }
            console.error('[geminiCall] primary model failed — retrying once on the fallback model', {
                action: tel.action,
                primaryModelId,
                fallbackId,
                reason,
                message: err instanceof Error ? err.message : String(err),
            });
            return await attempt(
                fallbackId,
                { from: primaryModelId, reason: reason ?? 'model_unavailable' },
                budget ? Math.min(budget.attemptMs, left) : undefined,
            );
        }
    };

    // A Gemini account we already know is dead (providerBreaker.ts): send the
    // work straight to OpenAI instead of paying a failed round trip first.
    // Only for calls on the Gemini client that OpenAI can serve; grounding /
    // Maps calls still go to Gemini and fail with its own error.
    const onGemini = (tel.provider ?? 'gemini') === 'gemini';
    const breaker = onGemini ? getGeminiBreaker() : null;
    const openai = onGemini ? getOpenAiFallbackClient() : null;
    let probe = false;
    let openAiTried = false;
    if (breaker && openai && !requestNeedsGemini(modelOpts)) {
        await breaker.seed(tel.serviceClient);
        const route = breaker.route();
        probe = !route.skip && route.probe;
        if (route.skip) {
            const openaiModel = openAiFallbackModelId();
            try {
                return await attempt(
                    openaiModel,
                    { from: primaryModelId, reason: `provider_skipped:${route.reason}` },
                    firstDeadline,
                    { client: openai, provider: 'openai' },
                );
            } catch (e) {
                // Not representable on OpenAI: Gemini's own path, as before.
                if (!(e instanceof OpenAiUnsupportedError)) {
                    openAiTried = true;
                    console.error('[geminiCall] OpenAI failed while Gemini is marked down — trying Gemini', {
                        action: tel.action,
                        reason: route.reason,
                        message: e instanceof Error ? e.message : String(e),
                    });
                    // No time to start again: a timeout (legacy calls have no
                    // overall budget, and a second full deadline would double
                    // the wait) or too little of the budget left.
                    if (e instanceof TimeoutError || remainingMs() < MIN_RETRY_MS) throw e;
                }
            }
        }
    }

    try {
        // After a failed OpenAI attempt, Gemini gets only what is left of the
        // overall budget (checked above to be at least MIN_RETRY_MS).
        const res = await viaGemini(openAiTried && budget ? Math.min(budget.attemptMs, remainingMs()) : firstDeadline);
        breaker?.recordSuccess();
        return res;
    } catch (err) {
        breaker?.recordFailure(err, probe);
        probe = false;
        // OpenAI already failed on this request: do not run it there twice.
        if (openAiTried) throw err;
        // Last resort: the Gemini key itself is dead, unpaid or throttled (or
        // Gemini is down). Run the same call once on OpenAI when its key exists.
        if (!isProviderFailure(err)) throw err;
        const fallbackClient = openai ?? getOpenAiFallbackClient();
        if (!fallbackClient) throw err;
        const left = remainingMs();
        const reason = providerFailureReason(err);
        if (left < MIN_RETRY_MS) {
            console.error('[geminiCall] Gemini failed with no time left for the OpenAI fallback', {
                action: tel.action,
                reason,
                leftMs: Math.round(left),
            });
            throw err;
        }
        const openaiModel = openAiFallbackModelId();
        console.error('[geminiCall] Gemini failed — retrying once on OpenAI', {
            action: tel.action,
            primaryModelId,
            openaiModel,
            reason,
            message: err instanceof Error ? err.message : String(err),
        });
        try {
            return await attempt(
                openaiModel,
                { from: primaryModelId, reason: `provider_failover:${reason}` },
                budget ? Math.min(budget.attemptMs, left) : undefined,
                { client: fallbackClient, provider: 'openai' },
            );
        } catch (openaiErr) {
            // A request OpenAI cannot represent is not a second opinion: surface
            // Gemini's own error, which is what the callers already handle.
            if (openaiErr instanceof OpenAiUnsupportedError) throw err;
            console.error('[geminiCall] OpenAI fallback failed too', {
                action: tel.action,
                message: openaiErr instanceof Error ? openaiErr.message : String(openaiErr),
            });
            throw err;
        }
    } finally {
        // A probe that ended any other way (it cannot today, but a future
        // early return must not leave every later call skipping forever).
        if (probe) breaker?.releaseProbe();
    }
}
