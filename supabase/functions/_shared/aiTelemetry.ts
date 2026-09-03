// supabase/functions/_shared/aiTelemetry.ts
//
// Per-call AI telemetry. Before 2026-09-02 nothing recorded which action ran,
// on which model, how long it took, whether the JSON parsed, or whether a
// fallback fired — a retired model took three actions down for a day and the
// only evidence was raw edge logs. Every AI action now calls recordAiCall()
// exactly once, fire-and-forget. Table: public.ai_calls (migration
// 20260902120000_ai_telemetry_and_refund.sql). Missing table / RLS error is
// logged and swallowed — telemetry must never break a reply.

export interface AiCallRecord {
    userId: string | null;
    /** gemini-proxy action name, or a function slug for standalone functions. */
    action: string;
    model: string;
    /** 'gemini' | 'openai' | 'groq' | ... */
    provider?: string;
    latencyMs: number;
    ok: boolean;
    /** Coarse class for dashboards: 'timeout' | 'model_404' | 'rate_limit' | 'parse' | 'safety' | 'provider' | 'quota' | 'other' */
    errorClass?: string | null;
    /** True when the model output was accepted only via a repair/retry/fallback path. */
    fallbackUsed?: boolean;
    parseOk?: boolean | null;
    promptChars?: number | null;
    outputChars?: number | null;
    inputTokens?: number | null;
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
    if (msg.includes('no longer available') || msg.includes('404')) return 'model_404';
    if (msg.includes('429') || msg.includes('quota') || msg.includes('rate')) return 'rate_limit';
    if (msg.includes('safety') || msg.includes('blocked')) return 'safety';
    if (msg.includes('json') || msg.includes('parse') || msg.includes('unexpected token')) return 'parse';
    // A bare `msg.includes('5')` classified ANY message containing the digit 5
    // — "£5 goal", "5 rows", a 25000ms deadline — as a provider 5xx, which is
    // why the provider bucket dominated the telemetry dashboard.
    if (msg.includes('fetch') || /\b5\d\d\b/.test(msg)) return 'provider';
    return 'other';
}

/** Extract usage metadata from a Gemini SDK response, if present. */
export function geminiUsage(res: unknown): { inputTokens: number | null; outputTokens: number | null } {
    const u = (res as any)?.usageMetadata;
    return {
        inputTokens: typeof u?.promptTokenCount === 'number' ? u.promptTokenCount : null,
        outputTokens: typeof u?.candidatesTokenCount === 'number' ? u.candidatesTokenCount : null,
    };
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
 * `parse` lets the caller report whether the output was usable.
 */
export async function timedAiCall<T>(
    serviceClient: ServiceClient | null | undefined,
    base: Omit<AiCallRecord, 'latencyMs' | 'ok' | 'errorClass'>,
    fn: () => Promise<T>,
): Promise<T> {
    const started = Date.now();
    try {
        const out = await fn();
        recordAiCall(serviceClient, { ...base, latencyMs: Date.now() - started, ok: true });
        return out;
    } catch (err) {
        recordAiCall(serviceClient, {
            ...base,
            latencyMs: Date.now() - started,
            ok: false,
            errorClass: classifyAiError(err),
        });
        throw err;
    }
}
