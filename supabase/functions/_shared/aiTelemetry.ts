// supabase/functions/_shared/aiTelemetry.ts
//
// Per-call AI telemetry. Before 2026-09-02 nothing recorded which action ran,
// on which model, how long it took, whether the JSON parsed, or whether a
// fallback fired — a retired model took three actions down for a day and the
// only evidence was raw edge logs. Every AI action now calls recordAiCall()
// exactly once, fire-and-forget. Table: public.ai_calls (migration
// 20260902120000_ai_telemetry_and_refund.sql). Missing table / RLS error is
// logged and swallowed — telemetry must never break a reply.
//
// Live columns (information_schema, 2026-09-23): id, created_at, user_id,
// action, model, provider, latency_ms, ok, error_class, fallback_used,
// parse_ok, prompt_chars, output_chars, input_tokens, output_tokens, meta
// (jsonb). Gemini usage without a column of its own (thought and cached
// tokens, finishReason, modelVersion) goes into meta.

export interface AiCallRecord {
    userId: string | null;
    /** gemini-proxy action name, or a function slug for standalone functions. */
    action: string;
    model: string;
    /** 'gemini' | 'openai' | 'groq' | ... */
    provider?: string;
    latencyMs: number;
    ok: boolean;
    /** Coarse class for dashboards: 'timeout' | 'model_404' | 'rate_limit' | 'bad_request' | 'parse' | 'safety' | 'provider' | 'quota' | 'other' */
    errorClass?: string | null;
    /** True when the model output was accepted only via a repair/retry/fallback path. */
    fallbackUsed?: boolean;
    parseOk?: boolean | null;
    promptChars?: number | null;
    outputChars?: number | null;
    /** usageMetadata.promptTokenCount (cached tokens included). */
    inputTokens?: number | null;
    /** usageMetadata.candidatesTokenCount: the visible reply. Thought tokens go to meta.thoughts_tokens. */
    outputTokens?: number | null;
    /** Free-form, small. Never put user content here. */
    meta?: Record<string, unknown> | null;
}

type ServiceClient = { from: (table: string) => any };

export function classifyAiError(err: unknown): string {
    const msg = String((err as { message?: string })?.message ?? err ?? '').toLowerCase();
    const code = (err as { code?: string })?.code;
    const name = (err as { name?: string })?.name;
    // TimeoutError first, and by identity — its message ("… timed out after
    // 25000ms") also contains "5", which the provider branch below used to
    // swallow when the code/name went missing across a serialisation boundary.
    if (code === 'TIMEOUT' || name === 'TimeoutError' || msg.includes('timed out') || msg.includes('timeout')) {
        return 'timeout';
    }
    // The HTTP status next. Every Gemini SDK error message carries the request
    // URL, and ":generateContent" contains "rate", so the substring checks
    // below used to file every Gemini 400 and 500 under rate_limit.
    const statusProp = (err as { status?: unknown })?.status;
    const bracket = msg.match(/\[(\d{3}) [^\]]*\]/);
    const status = typeof statusProp === 'number' ? statusProp : bracket ? Number(bracket[1]) : null;
    if (status === 404) return 'model_404';
    if (status === 429) return 'rate_limit';
    if (status === 400) return 'bad_request';
    if (status !== null && status >= 500) return 'provider';
    if (msg.includes('no longer available') || /\b404\b/.test(msg)) return 'model_404';
    if (/\b429\b|resource_exhausted|too many requests|rate[ -]?limit|quota/.test(msg)) return 'rate_limit';
    if (msg.includes('safety') || msg.includes('blocked')) return 'safety';
    if (msg.includes('json') || msg.includes('parse') || msg.includes('unexpected token')) return 'parse';
    // A bare `msg.includes('5')` classified ANY message containing the digit 5
    // — "£5 goal", "5 rows", a 25000ms deadline — as a provider 5xx, which is
    // why the provider bucket dominated the telemetry dashboard.
    if (msg.includes('fetch') || /\b5\d\d\b/.test(msg)) return 'provider';
    return 'other';
}

/** Usage and outcome of one Gemini response. Numbers only, never user content. */
export interface GeminiResponseStats {
    inputTokens: number | null;
    outputTokens: number | null;
    thoughtsTokens: number | null;
    cachedTokens: number | null;
    totalTokens: number | null;
    /** STOP | MAX_TOKENS | SAFETY | MALFORMED_FUNCTION_CALL | BLOCKED_<reason> … */
    finishReason: string | null;
    /** The id Google actually served, e.g. gemini-3.8-flash for gemini-flash-latest. */
    modelVersion: string | null;
    /** Visible text length (thought parts excluded); null when there was no candidate. */
    outputChars: number | null;
    functionCalls: number;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function firstCandidateParts(res: unknown): any[] {
    const parts = (res as any)?.candidates?.[0]?.content?.parts;
    return Array.isArray(parts) ? parts : [];
}

/**
 * The reply text of a raw or SDK Gemini response: the first candidate's text
 * parts with thought parts dropped. Unlike the SDK's text() it never throws.
 */
export function geminiResponseText(res: unknown): string {
    return firstCandidateParts(res)
        .filter((p) => p && p.thought !== true && typeof p.text === 'string')
        .map((p) => p.text as string)
        .join('');
}

/** Read usageMetadata, finishReason and modelVersion off a raw or SDK response. */
export function geminiResponseStats(res: unknown): GeminiResponseStats {
    const r = res as any;
    const u = r?.usageMetadata;
    const hasCandidate = Array.isArray(r?.candidates) && r.candidates.length > 0;
    const finish = r?.candidates?.[0]?.finishReason;
    const blocked = r?.promptFeedback?.blockReason;
    return {
        inputTokens: num(u?.promptTokenCount),
        outputTokens: num(u?.candidatesTokenCount),
        thoughtsTokens: num(u?.thoughtsTokenCount),
        cachedTokens: num(u?.cachedContentTokenCount),
        totalTokens: num(u?.totalTokenCount),
        finishReason: typeof finish === 'string' ? finish : typeof blocked === 'string' ? `BLOCKED_${blocked}` : null,
        modelVersion: typeof r?.modelVersion === 'string' ? r.modelVersion : null,
        outputChars: hasCandidate ? geminiResponseText(res).length : null,
        functionCalls: firstCandidateParts(res).filter((p) => p && p.functionCall && typeof p.functionCall === 'object').length,
    };
}

/** Extract usage metadata from a Gemini SDK response, if present. */
export function geminiUsage(res: unknown): { inputTokens: number | null; outputTokens: number | null } {
    const { inputTokens, outputTokens } = geminiResponseStats(res);
    return { inputTokens, outputTokens };
}

/** What a successful call adds to its row. */
/** `model` replaces the row's model when the provider served a different one (OpenAI vision routing). */
export type AiCallOutcome = Partial<Pick<AiCallRecord, 'model' | 'parseOk' | 'outputChars' | 'inputTokens' | 'outputTokens' | 'meta'>>;

/**
 * The ai_calls fields for a successful Gemini response. parse_ok is filled
 * only when JSON was requested; a reply that is only a function call is
 * neither a pass nor a fail (null). Only non-null usage lands in meta.
 */
export function geminiCallRecord(res: unknown, opts: { jsonExpected?: boolean } = {}): AiCallOutcome {
    const s = geminiResponseStats(res);
    let parseOk: boolean | null = null;
    if (opts.jsonExpected) {
        const text = geminiResponseText(res);
        if (!(text.trim() === '' && s.functionCalls > 0)) {
            try {
                JSON.parse(text);
                parseOk = true;
            } catch {
                parseOk = false;
            }
        }
    }
    const meta: Record<string, unknown> = {};
    if (s.thoughtsTokens !== null) meta.thoughts_tokens = s.thoughtsTokens;
    if (s.cachedTokens !== null) meta.cached_tokens = s.cachedTokens;
    if (s.finishReason !== null) meta.finish_reason = s.finishReason;
    if (s.modelVersion !== null) meta.model_version = s.modelVersion;
    if (s.functionCalls > 0) meta.function_calls = s.functionCalls;
    return { inputTokens: s.inputTokens, outputTokens: s.outputTokens, outputChars: s.outputChars, parseOk, meta };
}

const BUILD_FIELD_RE = /^[A-Za-z0-9._\- ]{1,40}$/;

function buildField(v: unknown): string | null {
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
    if (typeof v !== 'string') return null;
    const s = v.trim();
    return BUILD_FIELD_RE.test(s) ? s : null;
}

/**
 * ai_calls meta for the caller's build: payload.client_build
 * ({ app_version, build, update_id, platform }, client-contract.md) and the
 * request's user-agent. Telemetry only, never a gate. Anything that is not a
 * short plain token is dropped, so a hostile client cannot put free text in
 * the row. Null when nothing usable was sent.
 */
export function clientBuildMeta(clientBuild: unknown, userAgent?: string | null): Record<string, unknown> | null {
    const out: Record<string, unknown> = {};
    if (clientBuild && typeof clientBuild === 'object' && !Array.isArray(clientBuild)) {
        const cb = clientBuild as Record<string, unknown>;
        const fields: Record<string, string> = {};
        for (const key of ['app_version', 'build', 'update_id', 'platform'] as const) {
            const v = buildField(cb[key]);
            if (v !== null) fields[key] = v;
        }
        if (Object.keys(fields).length > 0) out.client_build = fields;
    }
    if (typeof userAgent === 'string') {
        const ua = userAgent.replace(/[^\x20-\x7E]/g, '').trim().slice(0, 120);
        if (ua) out.user_agent = ua;
    }
    return Object.keys(out).length > 0 ? out : null;
}

/** Merge meta objects left to right; null when nothing is left. */
export function mergeMeta(...metas: Array<Record<string, unknown> | null | undefined>): Record<string, unknown> | null {
    const out: Record<string, unknown> = {};
    for (const m of metas) if (m) Object.assign(out, m);
    return Object.keys(out).length > 0 ? out : null;
}

export function recordAiCall(serviceClient: ServiceClient | null | undefined, rec: AiCallRecord): void {
    if (!serviceClient) return;
    const row = {
        user_id: rec.userId,
        action: rec.action,
        model: rec.model,
        provider: rec.provider ?? 'gemini',
        latency_ms: Math.max(0, Math.round(rec.latencyMs)),
        ok: rec.ok,
        error_class: rec.ok ? null : (rec.errorClass ?? 'other'),
        fallback_used: rec.fallbackUsed ?? false,
        parse_ok: rec.parseOk ?? null,
        prompt_chars: rec.promptChars ?? null,
        output_chars: rec.outputChars ?? null,
        input_tokens: rec.inputTokens ?? null,
        output_tokens: rec.outputTokens ?? null,
        meta: rec.meta ?? null,
    };
    try {
        Promise.resolve(serviceClient.from('ai_calls').insert(row))
            .then(({ error }: { error: any }) => {
                if (error) console.warn('[aiTelemetry] insert failed', { action: rec.action, message: error.message });
            })
            .catch((e: unknown) => console.warn('[aiTelemetry] insert threw', { action: rec.action, e: String(e) }));
    } catch (e) {
        console.warn('[aiTelemetry] insert threw sync', { action: rec.action, e: String(e) });
    }
}

/**
 * Wrap one model call: times it, records success/failure, rethrows.
 * `describe` reads the successful output into the row (tokens, parse_ok,
 * meta); its meta is merged over `base.meta`. If it throws, the row is still
 * written, just without those fields.
 */
export async function timedAiCall<T>(
    serviceClient: ServiceClient | null | undefined,
    base: Omit<AiCallRecord, 'latencyMs' | 'ok' | 'errorClass'>,
    fn: () => Promise<T>,
    describe?: (out: T) => AiCallOutcome | null | undefined,
    /**
     * Reads a failure into its row: extra meta (numbers / enums only), or
     * skip: true when the attempt never reached a provider and must not be
     * counted (e.g. a request OpenAI cannot represent). If it throws, the row
     * is written without it.
     */
    describeError?: (err: unknown) => { meta?: Record<string, unknown> | null; skip?: boolean } | null | undefined,
): Promise<T> {
    const started = Date.now();
    try {
        const out = await fn();
        let extra: AiCallOutcome | null | undefined = null;
        if (describe) {
            try {
                extra = describe(out);
            } catch (e) {
                console.warn('[aiTelemetry] describe threw', { action: base.action, e: String(e) });
            }
        }
        recordAiCall(serviceClient, {
            ...base,
            ...(extra ?? {}),
            meta: mergeMeta(base.meta, extra?.meta),
            latencyMs: Date.now() - started,
            ok: true,
        });
        return out;
    } catch (err) {
        let extra: { meta?: Record<string, unknown> | null; skip?: boolean } | null | undefined = null;
        if (describeError) {
            try {
                extra = describeError(err);
            } catch (e) {
                console.warn('[aiTelemetry] describeError threw', { action: base.action, e: String(e) });
            }
        }
        if (extra?.skip) throw err;
        recordAiCall(serviceClient, {
            ...base,
            meta: mergeMeta(base.meta, extra?.meta),
            latencyMs: Date.now() - started,
            ok: false,
            errorClass: classifyAiError(err),
        });
        throw err;
    }
}
