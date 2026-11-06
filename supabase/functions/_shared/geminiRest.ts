// supabase/functions/_shared/geminiRest.ts
//
// A fetch-only Gemini client covering the part of the old SDK the proxy uses:
// getGenerativeModel → generateContent / startChat → sendMessage, and
// response.text() / functionCalls(). It is a drop-in for the `genAI` handed to
// generateWithModelFallback.
//
// Why it exists (VERIFIED live 2026-09-23): the deprecated
// npm:@google/generative-ai@0.24.1 the proxy imports sends tool results with
// role "function". gemini-3.5-flash-lite, 3.7-flash and 3.8-flash reject that
// with 400 "Role 'function' is not supported", so every tool loop (nearby
// food, budget meals, action tools) fails on those models, including today's
// 404 fallback to gemini-flash-latest. Here tool results go back as role
// "user", which every model accepts. It also aborts the HTTP request at its
// deadline rather than leaving it running.
//
// Pure: no Deno globals, no remote imports; `fetch` is injectable for tests.

import { TimeoutError } from './withTimeout.ts';

export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta';

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

type Part = Record<string, unknown>;
export interface Content {
    role?: string;
    parts: Part[];
}

export interface ModelParams {
    model: string;
    systemInstruction?: string | Content | Part;
    generationConfig?: Record<string, unknown>;
    safetySettings?: unknown[];
    tools?: unknown[];
    toolConfig?: Record<string, unknown>;
}

export interface RequestOptions {
    /** Abort the HTTP request after this many ms (throws TimeoutError). */
    timeout?: number;
    signal?: AbortSignal;
}

export interface StartChatParams extends Omit<Partial<ModelParams>, 'model'> {
    history?: Content[];
}

export type GenerateRequest = string | Array<string | Part> | (Omit<Partial<ModelParams>, 'model'> & { contents: Content[] });

export interface FunctionCall {
    name: string;
    args?: Record<string, unknown>;
    id?: string;
}

/** The raw generateContent JSON plus the SDK's helper methods. */
export interface GeminiRestResponse {
    candidates?: Array<{ content?: Content; finishReason?: string; [k: string]: unknown }>;
    promptFeedback?: { blockReason?: string; [k: string]: unknown };
    usageMetadata?: Record<string, unknown>;
    modelVersion?: string;
    text(): string;
    functionCalls(): FunctionCall[] | undefined;
    [k: string]: unknown;
}

/** HTTP failure. The message mirrors the SDK's "[404 Not Found]" form so the existing classifiers read it. */
export class GeminiRestError extends Error {
    readonly status: number | null;
    readonly statusText: string;
    readonly errorDetails?: unknown;
    constructor(message: string, status: number | null, statusText = '', errorDetails?: unknown) {
        super(message);
        this.name = 'GeminiRestError';
        this.status = status;
        this.statusText = statusText;
        this.errorDetails = errorDetails;
    }
}

/** The response was blocked; thrown by text() / functionCalls() like the SDK. */
export class GeminiRestResponseError extends Error {
    readonly response: unknown;
    constructor(message: string, response: unknown) {
        super(message);
        this.name = 'GeminiRestResponseError';
        this.response = response;
    }
}

const BAD_FINISH_REASONS = new Set(['SAFETY', 'RECITATION', 'LANGUAGE', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII']);

// The safety-type subset of BAD_FINISH_REASONS (a RECITATION or LANGUAGE stop
// is not the content filter and a softer voice would not help), plus any
// prompt-level "Response was blocked". Read off the message so the SDK's
// "[GoogleGenerativeAI Error]: Candidate was blocked due to SAFETY" form
// matches too, with no import of either error class.
const SAFETY_BLOCK_RE = /blocked due to (?:SAFETY|PROHIBITED_CONTENT|BLOCKLIST|SPII)\b|Response was blocked/i;

/**
 * True when a model call failed because Gemini's content filter blocked the
 * reply (or the prompt). False for everything else: a timeout, a 429/5xx or
 * any other HTTP failure, a dropped connection, a parse error, a RECITATION
 * or LANGUAGE stop.
 */
export function isGeminiSafetyBlock(err: unknown): boolean {
    const e = err as { name?: string; status?: unknown; message?: string } | null;
    if (!e || typeof e !== 'object') return false;
    if (e.name === 'TimeoutError' || e.name === 'AbortError') return false;
    // An HTTP failure is never a block: the filter answers 200 with a stop reason.
    if (typeof e.status === 'number') return false;
    return SAFETY_BLOCK_RE.test(String(e.message ?? ''));
}

function blockMessage(json: any): string {
    const c = json?.candidates?.[0];
    if (c?.finishReason) return `Candidate was blocked due to ${c.finishReason}`;
    const reason = json?.promptFeedback?.blockReason;
    return `Response was blocked${reason ? ` due to ${reason}` : ''}`;
}

export function withHelpers(json: any): GeminiRestResponse {
    const res = (json && typeof json === 'object' ? json : {}) as GeminiRestResponse;
    const checked = (): any[] | null => {
        const candidates = Array.isArray(res.candidates) ? res.candidates : [];
        if (candidates.length > 0) {
            if (BAD_FINISH_REASONS.has(String(candidates[0]?.finishReason ?? ''))) {
                throw new GeminiRestResponseError(blockMessage(res), res);
            }
            const parts = candidates[0]?.content?.parts;
            return Array.isArray(parts) ? parts : [];
        }
        if (res.promptFeedback) throw new GeminiRestResponseError(`Text not available. ${blockMessage(res)}`, res);
        return null;
    };
    res.text = () => {
        const parts = checked();
        if (!parts) return '';
        // Thought parts only arrive with includeThoughts; never show them as the reply.
        return parts.filter((p) => p && p.thought !== true && typeof p.text === 'string').map((p) => p.text).join('');
    };
    res.functionCalls = () => {
        const parts = checked();
        if (!parts) return undefined;
        const calls = parts.filter((p) => p && p.functionCall).map((p) => p.functionCall as FunctionCall);
        return calls.length > 0 ? calls : undefined;
    };
    return res;
}

function toParts(request: string | Array<string | Part>): Part[] {
    const items = Array.isArray(request) ? request : [request];
    return items.map((p) => (typeof p === 'string' ? { text: p } : p));
}

function toSystemInstruction(si: ModelParams['systemInstruction']): Content | undefined {
    if (si === undefined || si === null || si === '') return undefined;
    if (typeof si === 'string') return { parts: [{ text: si }] };
    if (Array.isArray((si as Content).parts)) return si as Content;
    return { parts: [si as Part] };
}

/** The SDK's "function" role is rejected by 3.x; tool results belong to the user turn. */
function normaliseContents(contents: Content[]): Content[] {
    return contents.map((c) => (c.role === 'function' ? { ...c, role: 'user' } : c));
}

export class GeminiRestModel {
    readonly model: string;
    private readonly client: GeminiRestClient;
    private readonly params: ModelParams;
    private readonly requestOptions: RequestOptions;
    constructor(client: GeminiRestClient, params: ModelParams, requestOptions: RequestOptions = {}) {
        this.client = client;
        this.model = params.model.replace(/^models\//, '');
        this.params = params;
        this.requestOptions = requestOptions;
    }

    /** Same inputs as the SDK: a string, an array of strings/parts, or `{ contents, ...overrides }`. */
    generateContent(request: GenerateRequest, opts: RequestOptions = {}): Promise<{ response: GeminiRestResponse }> {
        if (typeof request === 'string' || Array.isArray(request)) {
            return this.send({ ...this.params, contents: [{ role: 'user', parts: toParts(request) }] }, opts);
        }
        return this.send({ ...this.params, ...request }, opts);
    }

    startChat(params: StartChatParams = {}): GeminiRestChat {
        const { history = [], ...overrides } = params;
        return new GeminiRestChat(this, { ...this.params, ...overrides }, history);
    }

    /** @internal One generateContent request with this model's defaults under `body`. */
    send(
        body: Omit<Partial<ModelParams>, 'model'> & { contents: Content[] },
        opts: RequestOptions = {},
    ): Promise<{ response: GeminiRestResponse }> {
        const payload: Record<string, unknown> = { contents: normaliseContents(body.contents) };
        const si = toSystemInstruction(body.systemInstruction);
        if (si) payload.systemInstruction = si;
        if (body.generationConfig) payload.generationConfig = body.generationConfig;
        if (body.safetySettings) payload.safetySettings = body.safetySettings;
        if (body.tools) payload.tools = body.tools;
        if (body.toolConfig) payload.toolConfig = body.toolConfig;
        return this.client.request(this.model, payload, { ...this.requestOptions, ...opts });
    }
}

export class GeminiRestChat {
    private readonly model: GeminiRestModel;
    private readonly params: Omit<Partial<ModelParams>, 'model'>;
    private readonly history: Content[];
    constructor(model: GeminiRestModel, params: Omit<Partial<ModelParams>, 'model'>, history: Content[]) {
        this.model = model;
        this.params = params;
        this.history = [...history];
    }

    getHistory(): Promise<Content[]> {
        return Promise.resolve([...this.history]);
    }

    /**
     * Send a user turn (text, or functionResponse parts after a tool call).
     * The model's content goes into history verbatim, thoughtSignature
     * included, which Gemini 3 checks on the next tool round.
     */
    async sendMessage(request: string | Array<string | Part>, opts: RequestOptions = {}): Promise<{ response: GeminiRestResponse }> {
        const userContent: Content = { role: 'user', parts: toParts(request) };
        const res = await this.model.send({ ...this.params, contents: [...this.history, userContent] }, opts);
        const content = res.response.candidates?.[0]?.content;
        if (content && Array.isArray(content.parts) && content.parts.length > 0) {
            this.history.push(userContent, { ...content, role: content.role ?? 'model' });
        }
        return res;
    }
}

export class GeminiRestClient {
    private readonly apiKey: string;
    private readonly fetchImpl: FetchLike;
    private readonly baseUrl: string;
    constructor(apiKey: string, opts: { fetch?: FetchLike; baseUrl?: string } = {}) {
        this.apiKey = apiKey;
        this.fetchImpl = opts.fetch ?? ((input, init) => fetch(input, init));
        this.baseUrl = (opts.baseUrl ?? GEMINI_API_BASE).replace(/\/+$/, '');
    }

    getGenerativeModel(params: ModelParams, requestOptions: RequestOptions = {}): GeminiRestModel {
        return new GeminiRestModel(this, params, requestOptions);
    }

    /** @internal POST one generateContent body. The key goes in a header, never the URL. */
    async request(model: string, payload: Record<string, unknown>, opts: RequestOptions = {}): Promise<{ response: GeminiRestResponse }> {
        const url = `${this.baseUrl}/models/${model}:generateContent`;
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
                    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
                    body: JSON.stringify(payload),
                    signal: controller.signal,
                });
            } catch (e) {
                if (timedOut) throw new TimeoutError(`gemini ${model}`, opts.timeout as number);
                throw new GeminiRestError(`Error fetching from ${url}: ${(e as Error)?.message ?? String(e)}`, null);
            }
            if (!res.ok) {
                let message = '';
                let details: unknown;
                try {
                    const json = await res.json();
                    message = String(json?.error?.message ?? '');
                    details = json?.error?.details;
                } catch {
                    // Non-JSON error body: the status line says enough.
                }
                throw new GeminiRestError(
                    `Error fetching from ${url}: [${res.status} ${res.statusText}] ${message}`.trim(),
                    res.status,
                    res.statusText,
                    details,
                );
            }
            let json: unknown;
            try {
                json = await res.json();
            } catch (e) {
                if (timedOut) throw new TimeoutError(`gemini ${model}`, opts.timeout as number);
                throw new GeminiRestError(`Error reading response from ${url}: ${(e as Error)?.message ?? String(e)}`, res.status);
            }
            return { response: withHelpers(json) };
        } finally {
            if (timer) clearTimeout(timer);
            opts.signal?.removeEventListener('abort', onAbort);
        }
    }
}
