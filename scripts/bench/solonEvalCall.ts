// scripts/bench/solonEvalCall.ts
//
// One Solon text turn exactly as gemini-proxy's atlas_chat JSON path runs it
// (review, 28 Oct, finding 3): the REST client, generateWithModelFallback with
// the production policy and budget (thinking level, one transient retry on the
// fallback model, per-attempt and total deadlines), the strict JSON turn with
// its one regenerate, the purchase-check fallback when the model fails, and the
// finalizer. Every HTTP request is recorded (model, status, latency, tokens,
// timeout), so latency, retries and fallbacks are measured, not assumed.
//
// Each side of a comparison passes ITS OWN tree's modules, so a baseline runs
// its own prompt and finalizer under the same production call plan. Not
// covered: auth, profile reads, the Roast me retries (the evaluation uses the
// balanced style), client rendering and TTS.
//
// solonEvalParity.test.ts drives this with a fake fetch and checks it against
// the proxy source, so the harness cannot silently drift from production again.

export interface TreeModules {
    buildAtlasRequest: (input: any, cfg: { model: string }) => any;
    finalizeAtlasResponse: (raw: any, input: any, extra?: any) => { envelope: string; telemetry: any };
    purchaseFallbackEnvelope: (input: any) => string | null;
    generateWithModelFallback: (...args: any[]) => Promise<{ response: any }>;
    strictReplyWithSalvage: (o: any) => Promise<{ text: string; source: string }>;
    GeminiRestClient: new (apiKey: string, opts?: { fetch?: typeof fetch; baseUrl?: string }) => any;
    modelFor: (family: 'atlas', env?: unknown) => string;
    plan: {
        ATLAS_RETRY_HEADROOM_MS: number;
        ATLAS_STRICT_MIN_MS: number;
        atlasCallBudget: (o: { voiceCall: boolean; path: 'tools' | 'json' }) => { attemptMs: number; totalMs: number };
        atlasCallPolicy: (budget: { attemptMs: number; totalMs: number }, startedAt: number) => object;
        atlasStrictModelOpts: (req: any) => Record<string, unknown>;
        parsesAsJsonObject: (text: string) => boolean;
    };
}

export interface HttpAttempt {
    model: string;
    status: number | 'timeout' | 'network' | 'aborted';
    ms: number;
    usage: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number } | null;
    finish: string | null;
    generationConfig: Record<string, unknown> | null;
}

export interface EvalTurnResult {
    envelope: Record<string, any>;
    raw: string | null;
    /** strict | regenerated | purchase_fallback_model_failed | error */
    source: string;
    error: string | null;
    ms: number;
    attempts: HttpAttempt[];
    fallbackModelUsed: boolean;
    finalizerPath: string | null;
    promptChars: number;
    /** A request was refused by the evaluation's call cap: the turn says nothing about the model. */
    budgetAborted: boolean;
    /** The turn hit a deadline (an attempt's or the total's), whatever the user then received. */
    timedOut: boolean;
}

/** A fetch that records each generateContent request it forwards. */
export function recordingFetch(inner: typeof fetch, attempts: HttpAttempt[], maxCalls: { left: number }): typeof fetch {
    return (async (url: any, init?: any) => {
        const model = String(url).match(/models\/([^:]+):generateContent/)?.[1] ?? 'unknown';
        let body: any = null;
        try { body = JSON.parse(String(init?.body ?? 'null')); } catch { /* recorded as null */ }
        const rec: HttpAttempt = { model, status: 'network', ms: 0, usage: null, finish: null, generationConfig: body?.generationConfig ?? null };
        attempts.push(rec);
        if (maxCalls.left <= 0) {
            rec.status = 'aborted';
            throw new Error('evaluation call budget exhausted');
        }
        maxCalls.left -= 1;
        const started = Date.now();
        try {
            const res = await inner(url, init);
            rec.ms = Date.now() - started;
            rec.status = res.status;
            const copy = res.clone();
            try {
                const json: any = await copy.json();
                rec.usage = json?.usageMetadata ?? null;
                rec.finish = json?.candidates?.[0]?.finishReason ?? null;
            } catch { /* non-JSON body */ }
            return res;
        } catch (e: any) {
            rec.ms = Date.now() - started;
            rec.status = e?.name === 'AbortError' ? 'timeout' : 'network';
            throw e;
        }
    }) as typeof fetch;
}

export async function productionSolonTurn(
    m: TreeModules,
    input: any,
    o: {
        apiKey: string; fetch: typeof fetch; maxCalls: { left: number }; baseUrl?: string;
        /**
         * Production counts the budget from the request's start (requestStartedAt), so
         * auth, quota and profile reads before the model call use part of it. The harness
         * has none of that work; this shifts its start back by the given ms. Default 0.
         */
        preCallMs?: number;
    },
): Promise<EvalTurnResult> {
    const attempts: HttpAttempt[] = [];
    const client = new m.GeminiRestClient(o.apiKey, { fetch: recordingFetch(o.fetch, attempts, o.maxCalls), ...(o.baseUrl ? { baseUrl: o.baseUrl } : {}) });
    // The proxy reads ATLAS_GEMINI_MODEL; no override is set in production (checked 28 Oct).
    const model = m.modelFor('atlas', { get: () => undefined });
    const request = m.buildAtlasRequest(input, { model });
    const realStart = Date.now();
    const startedAt = realStart - Math.max(0, o.preCallMs ?? 0);
    const budget = m.plan.atlasCallBudget({ voiceCall: input.voiceCall === true, path: request.path === 'tools' ? 'tools' : 'json' });
    const tel = { serviceClient: null, userId: null, action: 'atlas_chat', promptChars: request.systemInstruction.length };
    const strictTurn = async () => (await m.generateWithModelFallback(
        client,
        request.model,
        m.plan.atlasStrictModelOpts(request),
        (model: any) => model.startChat({ history: input.history }).sendMessage(input.userMessage),
        tel,
        false,
        m.plan.atlasCallPolicy(budget, startedAt),
    )).response.text();

    let raw: string | null = null;
    let source = 'strict';
    let error: string | null = null;
    try {
        const strict = await m.strictReplyWithSalvage({
            strictTurn,
            remainingMs: () => budget.totalMs - (Date.now() - startedAt),
            regenerateHeadroomMs: m.plan.ATLAS_RETRY_HEADROOM_MS,
            minStrictMs: m.plan.ATLAS_STRICT_MIN_MS,
            salvage: null,
            isJson: m.plan.parsesAsJsonObject,
        });
        raw = strict.text;
        source = strict.source;
    } catch (e: any) {
        error = String(e?.name === 'TimeoutError' ? 'timeout' : e?.message ?? e).slice(0, 200);
        const fallback = m.purchaseFallbackEnvelope(input);
        if (fallback) {
            raw = fallback;
            source = 'purchase_fallback_model_failed';
        } else {
            source = 'error';
        }
    }
    // Model time only (the simulated pre-call share is not added to the latency).
    const ms = Date.now() - realStart;
    const budgetAborted = attempts.some(a => a.status === 'aborted');
    const timedOut = error === 'timeout' || attempts.some(a => a.status === 'timeout');
    if (raw == null) {
        // The proxy returns an error here (HTTP 500); the client shows its error bubble.
        return { envelope: { type: 'error', text_reply: '' }, raw: null, source, error, ms, attempts, fallbackModelUsed: attempts.some(a => a.model !== request.model), finalizerPath: null, promptChars: request.systemInstruction.length, budgetAborted, timedOut };
    }
    const fin = m.finalizeAtlasResponse({ text: raw, path: 'json' }, input);
    return {
        envelope: JSON.parse(fin.envelope),
        raw,
        source,
        error,
        ms,
        attempts,
        fallbackModelUsed: attempts.some(a => a.model !== request.model),
        finalizerPath: fin.telemetry?.solonReplyPath ?? null,
        promptChars: request.systemInstruction.length,
        budgetAborted,
        timedOut,
    };
}
