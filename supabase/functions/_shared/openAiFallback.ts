// supabase/functions/_shared/openAiFallback.ts
//
// OpenAI as the second provider behind every Gemini call (2026-11-05).
//
// Why: on 2026-11-05 the Gemini account ran out of prepaid credit and every
// AI action (statement scan, Solon, tips) returned 402 for every user at once.
// generateWithModelFallback (geminiCall.ts) retries a retired model id, but a
// dead KEY / BILLING / QUOTA state has nothing to retry on. When Gemini fails
// like that and an OPENAI_API_KEY secret exists, the same call is run once on
// OpenAI instead.
//
// How: the proxy's `run` closures talk the Gemini SDK shape (getGenerativeModel
// → generateContent / startChat → sendMessage; `contents` with parts; response
// .text() / .functionCalls()). This client speaks that same shape and
// translates to /v1/chat/completions and back, reusing GeminiRestModel and
// GeminiRestChat for history handling. No call site changes.
//
// Deliberately NOT supported (the call is not retried on OpenAI; the original
// Gemini error is rethrown): Gemini-only tools (googleSearch, codeExecution,
// googleMaps), and inline media that is not an image or a PDF. Falling back to
// a model that silently ignores grounding would answer wrongly, so those
// failures stay failures.
//
// Pure: no Deno globals at import, no remote imports; `fetch` is injectable.

import {
    GeminiRestError,
    GeminiRestModel,
    isGeminiSafetyBlock,
    withHelpers,
    type Content,
    type FetchLike,
    type GeminiRestClient,
    type GeminiRestResponse,
    type ModelParams,
    type RequestOptions,
} from './geminiRest.ts';
import { fallbackReasonFor, httpStatusOf } from './geminiModel.ts';
import { TimeoutError } from './withTimeout.ts';

export const OPENAI_API_BASE = 'https://api.openai.com/v1';
/** Groq speaks the same chat/completions shape, so the same client serves it. */
export const GROQ_API_BASE = 'https://api.groq.com/openai/v1';

/** gpt-4o-mini is the model this repo already runs in production (stash-bot-mind); override with OPENAI_FALLBACK_MODEL. */
export const DEFAULT_OPENAI_FALLBACK_MODEL = 'gpt-4o-mini';

/**
 * Requests that carry an image or a PDF go to this model instead (override
 * with OPENAI_VISION_MODEL; "off" keeps them on the text model).
 *
 * Why (2026-11-10): gpt-4o-mini bills images at 2,833 base + 5,667 tokens per
 * 512 px tile, 33x gpt-4o's rate. A 1170x2532 bank screenshot becomes
 * 768x1662 = 2x4 tiles = 48,169 tokens ($0.0072 at $0.15/M), which is the
 * 37K-49K seen per scan in ai_calls. gpt-4.1-mini counts 32 px patches with a
 * 1.62 multiplier inside a 2048 px / 6,144-patch budget: the same screenshot
 * is 946x2048 = 30x64 = 1,920 patches = 3,111 tokens ($0.0012 at $0.40/M),
 * about 6x cheaper, and it sees the image at 946 px wide instead of 768, so
 * small text is no harder to read. Source: OpenAI "Images and vision" and
 * model pages, read 2026-11-10. Both models shut down on 2027-01-14.
 * detail:"low" was rejected: on gpt-4o-mini it is a fixed 512 px view, too
 * small for a bank screenshot.
 */
export const DEFAULT_OPENAI_VISION_MODEL = 'gpt-4.1-mini';

/** Used only by shopping search today; override with GROQ_FALLBACK_MODEL. */
export const DEFAULT_GROQ_FALLBACK_MODEL = 'qwen/qwen3.8-27b';

/** gpt-4o-mini's completion cap; Gemini 3.x configs reserve headroom for thoughts that can exceed it. */
const MAX_COMPLETION_TOKENS = 16_000;

export type EnvSource = (name: string) => string | undefined;

/** Thrown while translating a request the OpenAI route cannot represent faithfully. */
export class OpenAiUnsupportedError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'OpenAiUnsupportedError';
    }
}

/** OpenAI HTTP failure; same "[402 Payment Required]" message form the Gemini classifiers read. */
export class OpenAiRestError extends GeminiRestError {
    constructor(message: string, status: number | null, statusText = '', errorDetails?: unknown) {
        super(message, status, statusText, errorDetails);
        this.name = 'OpenAiRestError';
    }
}

// ── When to fail over ───────────────────────────────────────────────────────

/**
 * True when Gemini failed for a reason a different provider can fix: a dead,
 * unpaid or rate-limited key (401, 402, 403, 429), a Gemini outage (5xx) or a
 * dropped connection. False for a content-filter block (the same prompt would
 * be re-judged), a 400 (our request is malformed: OpenAI would reject it
 * too), a 404 (the model-id retry handles that) and a timeout (no time left
 * to start again; the caller's own deadline decides).
 */
export function isProviderFailure(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    if (err instanceof OpenAiUnsupportedError) return false;
    if (isGeminiSafetyBlock(err)) return false;
    const reason = fallbackReasonFor(err);
    if (reason === 'timeout') return false;
    const status = httpStatusOf(err);
    if (status !== null) return status === 401 || status === 402 || status === 403 || status === 429 || status >= 500;
    return reason === 'network' || reason === 'rate_limit' || reason === 'server';
}

/** A label for the ai_calls row and the log line. */
export function providerFailureReason(err: unknown): string {
    const status = httpStatusOf(err);
    if (status === 402) return 'billing';
    if (status === 401 || status === 403) return 'key';
    if (status === 429) return 'rate_limit';
    if (status !== null && status >= 500) return 'server';
    return fallbackReasonFor(err) ?? 'provider_error';
}

// ── Request: Gemini payload → chat/completions ──────────────────────────────

type Part = Record<string, any>;

const GEMINI_ONLY_TOOL_KEYS = ['googleSearch', 'googleSearchRetrieval', 'codeExecution', 'googleMaps', 'urlContext', 'retrieval'];

function isGeminiOnlyTool(t: unknown): boolean {
    return !!t && typeof t === 'object' && GEMINI_ONLY_TOOL_KEYS.some((k) => k in (t as object));
}

/**
 * True when the model options alone show the call cannot run on OpenAI
 * (grounding, Maps, code execution). Checked before skipping a dead Gemini
 * account: such calls still go to Gemini and fail with its own error.
 */
export function requestNeedsGemini(modelOpts: Record<string, unknown> | null | undefined): boolean {
    const tools = modelOpts?.tools;
    return Array.isArray(tools) && tools.some(isGeminiOnlyTool);
}

/** True when a chat/completions request carries an image or a PDF. */
export function hasMediaInput(req: ChatCompletionRequest): boolean {
    return req.messages.some((m) =>
        Array.isArray(m.content) && (m.content as { type?: unknown }[]).some((c) => c?.type === 'image_url' || c?.type === 'file')
    );
}

/** Gemini schemas use upper-case type names (OBJECT, STRING); JSON Schema wants lower case. */
function lowerCaseTypes(schema: unknown): unknown {
    if (Array.isArray(schema)) return schema.map(lowerCaseTypes);
    if (!schema || typeof schema !== 'object') return schema;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(schema as Record<string, unknown>)) {
        if (k === 'type' && typeof v === 'string') out[k] = v.toLowerCase();
        else if (k === 'nullable') continue; // Gemini-only keyword
        else out[k] = lowerCaseTypes(v);
    }
    return out;
}

function textOf(si: unknown): string {
    if (!si) return '';
    if (typeof si === 'string') return si;
    const parts: Part[] = Array.isArray((si as Content).parts) ? (si as Content).parts : [si as Part];
    return parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).filter(Boolean).join('\n');
}

function userParts(parts: Part[]): Array<Record<string, unknown>> {
    const out: Array<Record<string, unknown>> = [];
    for (const p of parts) {
        if (typeof p?.text === 'string') {
            if (p.text) out.push({ type: 'text', text: p.text });
        } else if (p?.inlineData || p?.inline_data) {
            const d = p.inlineData ?? p.inline_data;
            const mime = String(d.mimeType ?? d.mime_type ?? '');
            const url = `data:${mime};base64,${d.data}`;
            if (mime.startsWith('image/')) out.push({ type: 'image_url', image_url: { url } });
            else if (mime === 'application/pdf') out.push({ type: 'file', file: { filename: 'document.pdf', file_data: url } });
            else throw new OpenAiUnsupportedError(`inline media ${mime || '(none)'} has no OpenAI equivalent`);
        } else if (p?.functionResponse || p?.functionCall) {
            // handled by the caller, never mixed into a user text turn
        } else if (Object.keys(p ?? {}).length > 0 && !p.thought) {
            throw new OpenAiUnsupportedError(`part ${Object.keys(p).join(',')} has no OpenAI equivalent`);
        }
    }
    return out;
}

export interface ChatCompletionRequest {
    model: string;
    messages: Array<Record<string, unknown>>;
    [k: string]: unknown;
}

/** Translate one Gemini generateContent payload. Throws OpenAiUnsupportedError when it cannot be done faithfully. */
export function toChatCompletionRequest(model: string, payload: Record<string, any>): ChatCompletionRequest {
    const tools = Array.isArray(payload.tools) ? payload.tools : [];
    const functionDeclarations: Array<Record<string, any>> = [];
    for (const t of tools) {
        if (isGeminiOnlyTool(t)) {
            throw new OpenAiUnsupportedError('Gemini-only tool (grounding / code execution) cannot run on OpenAI');
        }
        if (Array.isArray(t?.functionDeclarations)) functionDeclarations.push(...t.functionDeclarations);
    }

    const messages: Array<Record<string, unknown>> = [];
    let system = textOf(payload.systemInstruction);
    const pendingIds = new Map<string, string[]>();
    let n = 0;

    for (const c of (payload.contents ?? []) as Content[]) {
        const parts: Part[] = Array.isArray(c.parts) ? c.parts : [];
        if (c.role === 'model') {
            const text = parts.filter((p) => typeof p?.text === 'string' && p.thought !== true).map((p) => p.text).join('');
            const calls = parts.filter((p) => p?.functionCall).map((p) => {
                const fc = p.functionCall as { name: string; args?: unknown; id?: string };
                const id = fc.id || `call_${++n}`;
                const q = pendingIds.get(fc.name) ?? [];
                q.push(id);
                pendingIds.set(fc.name, q);
                return { id, type: 'function', function: { name: fc.name, arguments: JSON.stringify(fc.args ?? {}) } };
            });
            const msg: Record<string, unknown> = { role: 'assistant', content: text || null };
            if (calls.length) msg.tool_calls = calls;
            if (text || calls.length) messages.push(msg);
            continue;
        }
        // user turn (the REST model already rewrote the SDK's "function" role to "user")
        for (const p of parts) {
            if (p?.functionResponse) {
                const fr = p.functionResponse as { name: string; response?: unknown; id?: string };
                const id = fr.id || pendingIds.get(fr.name)?.shift() || `call_${++n}`;
                messages.push({ role: 'tool', tool_call_id: id, content: JSON.stringify(fr.response ?? {}) });
            }
        }
        const content = userParts(parts);
        if (content.length) {
            messages.push({
                role: 'user',
                content: content.length === 1 && content[0].type === 'text' ? content[0].text : content,
            });
        }
    }

    const gc = (payload.generationConfig ?? {}) as Record<string, any>;
    const wantsJson = gc.responseMimeType === 'application/json';
    // JSON mode is refused unless the word "JSON" is in the messages.
    if (wantsJson && !/json/i.test(system + JSON.stringify(messages))) {
        system = `${system ? `${system}\n\n` : ''}Reply with a single valid JSON object only.`;
    }
    if (system) messages.unshift({ role: 'system', content: system });
    if (messages.length === 0) throw new OpenAiUnsupportedError('empty conversation');

    const req: ChatCompletionRequest = { model, messages };
    if (typeof gc.temperature === 'number') req.temperature = gc.temperature;
    if (typeof gc.topP === 'number') req.top_p = gc.topP;
    if (typeof gc.maxOutputTokens === 'number') req.max_completion_tokens = Math.min(MAX_COMPLETION_TOKENS, Math.max(1, Math.floor(gc.maxOutputTokens)));
    if (Array.isArray(gc.stopSequences) && gc.stopSequences.length) req.stop = gc.stopSequences.slice(0, 4);
    if (wantsJson) req.response_format = { type: 'json_object' };
    if (functionDeclarations.length) {
        req.tools = functionDeclarations.map((d) => ({
            type: 'function',
            function: {
                name: d.name,
                ...(d.description ? { description: d.description } : {}),
                parameters: d.parameters ? lowerCaseTypes(d.parameters) : { type: 'object', properties: {} },
            },
        }));
        const mode = String(payload.toolConfig?.functionCallingConfig?.mode ?? '').toUpperCase();
        if (mode === 'ANY') req.tool_choice = 'required';
        else if (mode === 'NONE') req.tool_choice = 'none';
    }
    return req;
}

// ── Response: chat/completions → Gemini shape ───────────────────────────────

const FINISH: Record<string, string> = { stop: 'STOP', length: 'MAX_TOKENS', tool_calls: 'STOP', function_call: 'STOP', content_filter: 'SAFETY' };

export function fromChatCompletion(json: any): GeminiRestResponse {
    const choice = json?.choices?.[0];
    const msg = choice?.message ?? {};
    const parts: Part[] = [];
    if (typeof msg.content === 'string' && msg.content) parts.push({ text: msg.content });
    for (const tc of Array.isArray(msg.tool_calls) ? msg.tool_calls : []) {
        let args: unknown = {};
        try {
            args = tc?.function?.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch {
            args = {};
        }
        parts.push({ functionCall: { name: tc?.function?.name, args, ...(tc?.id ? { id: tc.id } : {}) } });
    }
    if (!parts.length && typeof msg.refusal === 'string' && msg.refusal) parts.push({ text: msg.refusal });
    const finishReason = msg.refusal && !msg.content ? 'SAFETY' : FINISH[String(choice?.finish_reason ?? 'stop')] ?? 'STOP';
    const u = json?.usage ?? {};
    // Automatic prompt caching (prompts over 1,024 tokens). prompt_tokens
    // already includes them, as Gemini's promptTokenCount does, so this lands
    // in ai_calls.meta.cached_tokens the same way for both providers.
    const cached = u?.prompt_tokens_details?.cached_tokens;
    return withHelpers({
        candidates: [{ content: { role: 'model', parts }, finishReason }],
        usageMetadata: {
            promptTokenCount: u.prompt_tokens ?? 0,
            candidatesTokenCount: u.completion_tokens ?? 0,
            totalTokenCount: u.total_tokens ?? 0,
            ...(typeof cached === 'number' && Number.isFinite(cached) ? { cachedContentTokenCount: cached } : {}),
        },
        modelVersion: json?.model,
    });
}

// ── Client ──────────────────────────────────────────────────────────────────

/**
 * Drop-in for the `genAI` handed to generateWithModelFallback. `request` takes
 * the Gemini-shaped payload GeminiRestModel builds, so startChat / sendMessage
 * and history handling are the existing, tested ones.
 */
export class OpenAiGeminiClient {
    private readonly apiKey: string;
    private readonly fetchImpl: FetchLike;
    private readonly baseUrl: string;
    private readonly visionModel: string | null;
    constructor(apiKey: string, opts: { fetch?: FetchLike; baseUrl?: string; visionModel?: string | null } = {}) {
        this.apiKey = apiKey;
        this.fetchImpl = opts.fetch ?? ((input, init) => fetch(input, init));
        this.baseUrl = (opts.baseUrl ?? OPENAI_API_BASE).replace(/\/+$/, '');
        this.visionModel = opts.visionModel ?? null;
    }

    getGenerativeModel(params: ModelParams, requestOptions: RequestOptions = {}): GeminiRestModel {
        return new GeminiRestModel(this as unknown as GeminiRestClient, params, requestOptions);
    }

    /** @internal */
    async request(model: string, payload: Record<string, unknown>, opts: RequestOptions = {}): Promise<{ response: GeminiRestResponse }> {
        const body = toChatCompletionRequest(model, payload);
        const vision = this.visionModel && this.visionModel !== model && hasMediaInput(body) ? this.visionModel : null;
        if (vision) {
            try {
                return await this.send({ ...body, model: vision }, vision, opts);
            } catch (e) {
                // The account cannot use the vision model (retired, not
                // enabled): run the same request on the text model rather than
                // fail the scan. Any other error is the request's own.
                const status = httpStatusOf(e);
                if (status !== 404 && status !== 403) throw e;
                console.error('[openAiFallback] vision model unavailable — using the text model', { vision, model, status });
            }
        }
        return this.send(body, model, opts);
    }

    private async send(body: ChatCompletionRequest, model: string, opts: RequestOptions): Promise<{ response: GeminiRestResponse }> {
        const url = `${this.baseUrl}/chat/completions`;
        const controller = new AbortController();
        let timedOut = false;
        const timer = typeof opts.timeout === 'number' && opts.timeout > 0
            ? setTimeout(() => {
                timedOut = true;
                controller.abort();
            }, opts.timeout)
            : undefined;
        const onAbort = () => controller.abort();
        if (opts.signal?.aborted) controller.abort();
        else opts.signal?.addEventListener('abort', onAbort);
        try {
            let res: Response;
            try {
                res = await this.fetchImpl(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
                    body: JSON.stringify(body),
                    signal: controller.signal,
                });
            } catch (e) {
                if (timedOut) throw new TimeoutError(`openai ${model}`, opts.timeout as number);
                throw new OpenAiRestError(`Error fetching from ${url}: ${(e as Error)?.message ?? String(e)}`, null);
            }
            if (!res.ok) {
                let message = '';
                try {
                    message = String((await res.json())?.error?.message ?? '');
                } catch {
                    // non-JSON body: the status line says enough
                }
                throw new OpenAiRestError(`Error fetching from ${url}: [${res.status} ${res.statusText}] ${message}`.trim(), res.status, res.statusText);
            }
            let json: unknown;
            try {
                json = await res.json();
            } catch (e) {
                if (timedOut) throw new TimeoutError(`openai ${model}`, opts.timeout as number);
                throw new OpenAiRestError(`Error reading response from ${url}: ${(e as Error)?.message ?? String(e)}`, res.status);
            }
            const response = fromChatCompletion(json);
            // The model id this request was SENT to (vision routing may differ
            // from the one the caller asked for). Telemetry records it as
            // ai_calls.model so cost reports price the call correctly;
            // modelVersion keeps the dated id OpenAI served.
            (response as { requestModel?: string }).requestModel = model;
            return { response };
        } finally {
            if (timer) clearTimeout(timer);
            opts.signal?.removeEventListener('abort', onAbort);
        }
    }
}

// ── Configuration ───────────────────────────────────────────────────────────

function denoEnv(): EnvSource {
    const d = (globalThis as { Deno?: { env?: { get(n: string): string | undefined } } }).Deno;
    return (name) => {
        try {
            return d?.env?.get(name);
        } catch {
            return undefined; // no --allow-env: behave as "not configured"
        }
    };
}

/** Tests only: replaces the environment lookup, or restores Deno.env with null. */
let envOverride: EnvSource | null = null;
export function __setOpenAiFallbackEnvForTests(env: EnvSource | null): void {
    envOverride = env;
}

export function openAiFallbackModelId(env: EnvSource = envOverride ?? denoEnv()): string {
    return env('OPENAI_FALLBACK_MODEL')?.trim() || DEFAULT_OPENAI_FALLBACK_MODEL;
}

/**
 * The client, or null when failover is off or not configured. On by default as
 * soon as OPENAI_API_KEY exists; `AI_FALLBACK_OPENAI=off` is the kill switch
 * (a secret change, not a redeploy).
 */
export function getOpenAiFallbackClient(env: EnvSource = envOverride ?? denoEnv(), fetchImpl?: FetchLike): OpenAiGeminiClient | null {
    const key = env('OPENAI_API_KEY')?.trim();
    if (!key) return null;
    if (/^(off|0|false|no)$/i.test(env('AI_FALLBACK_OPENAI')?.trim() ?? '')) return null;
    return new OpenAiGeminiClient(key, { visionModel: openAiVisionModelId(env), ...(fetchImpl ? { fetch: fetchImpl } : {}) });
}

/** The model for requests with an image or PDF; null when OPENAI_VISION_MODEL=off. */
export function openAiVisionModelId(env: EnvSource = envOverride ?? denoEnv()): string | null {
    const v = env('OPENAI_VISION_MODEL')?.trim();
    if (v && /^(off|0|false|no|none)$/i.test(v)) return null;
    return v || DEFAULT_OPENAI_VISION_MODEL;
}

export function groqFallbackModelId(env: EnvSource = envOverride ?? denoEnv()): string {
    return env('GROQ_FALLBACK_MODEL')?.trim() || DEFAULT_GROQ_FALLBACK_MODEL;
}

/** Same rules as OpenAI: on once GROQ_API_KEY exists, `AI_FALLBACK_GROQ=off` turns it off. */
export function getGroqFallbackClient(env: EnvSource = envOverride ?? denoEnv(), fetchImpl?: FetchLike): OpenAiGeminiClient | null {
    const key = env('GROQ_API_KEY')?.trim();
    if (!key) return null;
    if (/^(off|0|false|no)$/i.test(env('AI_FALLBACK_GROQ')?.trim() ?? '')) return null;
    return new OpenAiGeminiClient(key, { baseUrl: GROQ_API_BASE, ...(fetchImpl ? { fetch: fetchImpl } : {}) });
}
