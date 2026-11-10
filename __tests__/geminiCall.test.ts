/**
 * generateWithModelFallback: legacy callers (no policy) must behave exactly as
 * before (same model, same generationConfig, a retry only for a retired id),
 * and callers that opt in get model-aware config, a retry on timeout / 429 /
 * 5xx, and deadlines that fit the client's race. Every attempt writes one
 * ai_calls row with tokens and parse_ok.
 */
import {
    ABORT_GRACE_MS,
    MIN_RETRY_MS,
    generateWithModelFallback,
    thinkingFor,
    type GeminiCallResult,
    type ModelCallTelemetry,
} from '../supabase/functions/_shared/geminiCall';
import {
    DEFAULT_GEMINI_MODEL,
    FALLBACK_GEMINI_MODEL,
    FALLBACK_LITE_GEMINI_MODEL,
    GEMINI_CALL_BUDGETS,
    GEMINI_SAFETY_SETTINGS,
    LITE_GEMINI_MODEL,
} from '../supabase/functions/_shared/geminiModel';
import { TimeoutError } from '../supabase/functions/_shared/withTimeout';
import { __resetGeminiBreakerForTests } from '../supabase/functions/_shared/providerBreaker';

type Behaviour = (modelId: string, call: number) => Promise<GeminiCallResult>;

function fakeGenAI(behaviour: Behaviour) {
    const built: { params: any; requestOptions: any; argc: number }[] = [];
    const client = {
        getGenerativeModel: jest.fn((...args: any[]) => {
            built.push({ params: args[0], requestOptions: args[1], argc: args.length });
            return { id: args[0].model };
        }),
    };
    let calls = 0;
    const run = (model: { id: string }) => behaviour(model.id, ++calls);
    return { client, built, run };
}

function fakeDb() {
    const rows: any[] = [];
    return {
        rows,
        serviceClient: {
            from: (table: string) => ({
                insert: (row: any) => {
                    rows.push({ table, ...row });
                    return Promise.resolve({ error: null });
                },
            }),
        },
    };
}

const ok = (text = '{"type":"chat","text_reply":"hi"}', extra: Record<string, unknown> = {}): GeminiCallResult => ({
    response: {
        candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }],
        usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 14, totalTokenCount: 190, thoughtsTokenCount: 56 },
        modelVersion: 'gemini-3.8-flash',
        ...extra,
    },
});

const httpError = (status: number, text: string) =>
    Object.assign(new Error(`[GoogleGenerativeAI Error]: Error fetching from https://x/models/m:generateContent: [${status} ${text}] boom`), { status });

let errSpy: jest.SpyInstance;
beforeEach(() => {
    errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    // The dead-account breaker is instance-wide: start every test closed.
    __resetGeminiBreakerForTests();
});
afterEach(() => errSpy.mockRestore());

const tel = (db: ReturnType<typeof fakeDb>, extra: Partial<ModelCallTelemetry> = {}): ModelCallTelemetry => ({
    serviceClient: db.serviceClient,
    userId: 'u1',
    action: 'atlas_chat',
    promptChars: 1234,
    ...extra,
});

describe('legacy callers (no policy) are unchanged', () => {
    it('sends the same model params: caller config plus thinkingBudget:0 on 2.5, safety settings, one argument', async () => {
        const db = fakeDb();
        const g = fakeGenAI(async () => ok());
        const generationConfig = { temperature: 0.4, maxOutputTokens: 8192, responseMimeType: 'application/json' };
        await generateWithModelFallback(g.client, DEFAULT_GEMINI_MODEL, { systemInstruction: 'sys', generationConfig }, g.run, tel(db));
        expect(g.built).toHaveLength(1);
        expect(g.built[0].argc).toBe(1);
        expect(g.built[0].params).toEqual({
            systemInstruction: 'sys',
            model: DEFAULT_GEMINI_MODEL,
            generationConfig: { ...generationConfig, thinkingConfig: { thinkingBudget: 0 } },
            safetySettings: GEMINI_SAFETY_SETTINGS,
        });
    });

    it('the lite tier still gets no thinkingConfig, and a call without generationConfig gets none added', async () => {
        const db = fakeDb();
        const g = fakeGenAI(async () => ok());
        await generateWithModelFallback(g.client, LITE_GEMINI_MODEL, { generationConfig: { temperature: 0.1 } }, g.run, tel(db));
        await generateWithModelFallback(g.client, DEFAULT_GEMINI_MODEL, {}, g.run, tel(db));
        expect(g.built[0].params.generationConfig).toEqual({ temperature: 0.1 });
        expect(g.built[1].params).not.toHaveProperty('generationConfig');
        expect(thinkingFor(DEFAULT_GEMINI_MODEL)).toEqual({ thinkingConfig: { thinkingBudget: 0 } });
        expect(thinkingFor(LITE_GEMINI_MODEL)).toEqual({});
    });

    it('a retired id retries once on the rolling alias, and the retry row is marked', async () => {
        const db = fakeDb();
        const g = fakeGenAI(async (id) => {
            if (id === DEFAULT_GEMINI_MODEL) throw httpError(404, 'Not Found');
            return ok();
        });
        await generateWithModelFallback(g.client, DEFAULT_GEMINI_MODEL, { generationConfig: { temperature: 0.4 } }, g.run, tel(db));
        expect(g.built.map((b) => b.params.model)).toEqual([DEFAULT_GEMINI_MODEL, FALLBACK_GEMINI_MODEL]);
        expect(db.rows.map((r) => [r.model, r.ok, r.error_class, r.fallback_used])).toEqual([
            [DEFAULT_GEMINI_MODEL, false, 'model_404', false],
            [FALLBACK_GEMINI_MODEL, true, null, true],
        ]);
        expect(db.rows[1].meta).toMatchObject({ retried_from: DEFAULT_GEMINI_MODEL, retry_reason: 'model_unavailable' });
    });

    it.each([
        ['a 429', httpError(429, 'Too Many Requests')],
        ['a 503', httpError(503, 'Service Unavailable')],
        ['a timeout', new TimeoutError('atlas_chat', 25_000)],
        ['a 400', httpError(400, 'Bad Request')],
    ])('does NOT retry %s (only opted-in callers do)', async (_label, error) => {
        const db = fakeDb();
        const g = fakeGenAI(async () => {
            throw error;
        });
        await expect(generateWithModelFallback(g.client, DEFAULT_GEMINI_MODEL, {}, g.run, tel(db))).rejects.toBe(error);
        expect(g.built).toHaveLength(1);
        expect(db.rows).toHaveLength(1);
    });

    it('keeps the 25 s default deadline, and false means none', async () => {
        jest.useFakeTimers();
        try {
            const db = fakeDb();
            const never = fakeGenAI(() => new Promise(() => {}));
            const p = generateWithModelFallback(never.client, DEFAULT_GEMINI_MODEL, {}, never.run, tel(db));
            const settled = expect(p).rejects.toBeInstanceOf(TimeoutError);
            await jest.advanceTimersByTimeAsync(25_000);
            await settled;

            let resolved = false;
            const g = fakeGenAI(() => new Promise((r) => setTimeout(() => r(ok()), 40_000)));
            const q = generateWithModelFallback(g.client, DEFAULT_GEMINI_MODEL, {}, g.run, tel(db), false).then(() => {
                resolved = true;
            });
            await jest.advanceTimersByTimeAsync(40_000);
            await q;
            expect(resolved).toBe(true);
        } finally {
            jest.useRealTimers();
        }
    });
});

describe('telemetry rows', () => {
    it('fill tokens, output chars, parse_ok and usage meta on success', async () => {
        const db = fakeDb();
        const g = fakeGenAI(async () => ok());
        await generateWithModelFallback(
            g.client,
            DEFAULT_GEMINI_MODEL,
            { generationConfig: { responseMimeType: 'application/json' } },
            g.run,
            tel(db, { meta: { client_build: { app_version: '2.2.6' } } }),
        );
        expect(db.rows).toHaveLength(1);
        const row = db.rows[0];
        expect(row).toMatchObject({
            table: 'ai_calls',
            user_id: 'u1',
            action: 'atlas_chat',
            model: DEFAULT_GEMINI_MODEL,
            provider: 'gemini',
            ok: true,
            error_class: null,
            fallback_used: false,
            parse_ok: true,
            prompt_chars: 1234,
            output_chars: 33,
            input_tokens: 120,
            output_tokens: 14,
        });
        expect(row.meta).toEqual({
            client_build: { app_version: '2.2.6' },
            thinking: 'budget:0',
            thoughts_tokens: 56,
            finish_reason: 'STOP',
            model_version: 'gemini-3.8-flash',
        });
    });

    it('parse_ok is false for unparseable JSON and null when JSON was not requested', async () => {
        const db = fakeDb();
        const g = fakeGenAI(async () => ok('```json\n{"a":1}\n```'));
        await generateWithModelFallback(g.client, DEFAULT_GEMINI_MODEL, { generationConfig: { responseMimeType: 'application/json' } }, g.run, tel(db));
        await generateWithModelFallback(g.client, DEFAULT_GEMINI_MODEL, { generationConfig: { temperature: 0.4 } }, g.run, tel(db));
        expect(db.rows.map((r) => r.parse_ok)).toEqual([false, null]);
    });

    it('annotate adds quality flags and can override parse_ok; a throwing annotate keeps the automatic fields', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const db = fakeDb();
        const g = fakeGenAI(async () => ok());
        await generateWithModelFallback(g.client, DEFAULT_GEMINI_MODEL, { generationConfig: { responseMimeType: 'application/json' } }, g.run, tel(db, {
            annotate: () => ({ parseOk: false, meta: { card_type: 'none', claim_without_card: true } }),
        }));
        await generateWithModelFallback(g.client, DEFAULT_GEMINI_MODEL, { generationConfig: { responseMimeType: 'application/json' } }, g.run, tel(db, {
            annotate: () => {
                throw new Error('bad annotate');
            },
        }));
        expect(db.rows[0].parse_ok).toBe(false);
        expect(db.rows[0].meta).toMatchObject({ card_type: 'none', claim_without_card: true, finish_reason: 'STOP' });
        expect(db.rows[1].parse_ok).toBe(true);
        expect(db.rows[1].input_tokens).toBe(120);
        warn.mockRestore();
    });

    it('telemetry.fallbackUsed marks a recovery-path call even without a model retry', async () => {
        const db = fakeDb();
        const g = fakeGenAI(async () => ok());
        await generateWithModelFallback(g.client, DEFAULT_GEMINI_MODEL, {}, g.run, tel(db, { fallbackUsed: true }));
        expect(db.rows[0].fallback_used).toBe(true);
    });
});

describe('opt-in policy', () => {
    it('resolves generationConfig per attempt: 2.5 keeps budget 0 and temperature, the 3.x retry gets a level and no temperature', async () => {
        const db = fakeDb();
        const g = fakeGenAI(async (id) => {
            if (id === DEFAULT_GEMINI_MODEL) throw httpError(503, 'Service Unavailable');
            return ok();
        });
        await generateWithModelFallback(
            g.client,
            DEFAULT_GEMINI_MODEL,
            { generationConfig: { temperature: 0.4, maxOutputTokens: 1024, responseMimeType: 'application/json' } },
            g.run,
            tel(db),
            true,
            { thinking: 'minimal', retryTransient: true },
        );
        expect(g.built[0].params.generationConfig).toEqual({
            temperature: 0.4,
            maxOutputTokens: 1024,
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingBudget: 0 },
        });
        expect(g.built[1].params.model).toBe(FALLBACK_GEMINI_MODEL);
        expect(g.built[1].params.generationConfig).toEqual({
            maxOutputTokens: 1024 + 4096,
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: 'low' },
        });
        expect(db.rows[1].meta).toMatchObject({ thinking: 'low', retried_from: DEFAULT_GEMINI_MODEL, retry_reason: 'server' });
    });

    it('with tools, JSON mode is dropped on 2.5 but kept on 3.x', async () => {
        const db = fakeDb();
        const g = fakeGenAI(async () => ok());
        const opts = {
            tools: [{ functionDeclarations: [{ name: 'propose_log_transaction' }] }],
            generationConfig: { responseMimeType: 'application/json', responseSchema: { type: 'OBJECT' } },
        };
        await generateWithModelFallback(g.client, DEFAULT_GEMINI_MODEL, opts, g.run, tel(db), false, { thinking: 'minimal' });
        await generateWithModelFallback(g.client, 'gemini-3.5-flash-lite', opts, g.run, tel(db), false, { thinking: 'minimal' });
        expect(g.built[0].params.generationConfig).toEqual({ thinkingConfig: { thinkingBudget: 0 } });
        expect(g.built[1].params.generationConfig).toEqual({
            responseMimeType: 'application/json',
            responseSchema: { type: 'OBJECT' },
            thinkingConfig: { thinkingLevel: 'minimal' },
        });
        // No JSON asked of the model → parse_ok is not judged.
        expect(db.rows[0].parse_ok).toBeNull();
    });

    it.each([
        ['a 429', httpError(429, 'Too Many Requests'), 'rate_limit'],
        ['a 500', httpError(500, 'Internal Server Error'), 'server'],
        ['a timeout', new TimeoutError('chat', 6_000), 'timeout'],
        ['a dropped connection', new Error('Error fetching from https://x: fetch failed'), 'network'],
        ['a 404', httpError(404, 'Not Found'), 'model_unavailable'],
    ])('retries %s once on a different model', async (_label, error, reason) => {
        const db = fakeDb();
        const g = fakeGenAI(async (id) => {
            if (id === 'gemini-3.8-flash') throw error;
            return ok();
        });
        const res = await generateWithModelFallback(g.client, 'gemini-3.8-flash', {}, g.run, tel(db), true, { thinking: 'minimal', retryTransient: true });
        expect(res.response.candidates).toBeDefined();
        expect(g.built.map((b) => b.params.model)).toEqual(['gemini-3.8-flash', FALLBACK_LITE_GEMINI_MODEL]);
        expect(db.rows[1].meta).toMatchObject({ retry_reason: reason });
    });

    it('never retries a 400, and a failed retry surfaces the retry error after exactly two attempts', async () => {
        const db = fakeDb();
        const bad = httpError(400, 'Bad Request');
        const g400 = fakeGenAI(async () => {
            throw bad;
        });
        await expect(
            generateWithModelFallback(g400.client, 'gemini-3.8-flash', {}, g400.run, tel(db), true, { retryTransient: true }),
        ).rejects.toBe(bad);
        expect(g400.built).toHaveLength(1);

        const second = httpError(503, 'Service Unavailable');
        const gBoth = fakeGenAI(async (_id, call) => {
            throw call === 1 ? httpError(429, 'Too Many Requests') : second;
        });
        await expect(
            generateWithModelFallback(gBoth.client, 'gemini-3.8-flash', {}, gBoth.run, tel(db), true, { retryTransient: true }),
        ).rejects.toBe(second);
        expect(gBoth.built).toHaveLength(2);
    });

    it('fallbackModelId overrides the retry model, and null disables the retry', async () => {
        const db = fakeDb();
        const g = fakeGenAI(async (id) => {
            if (id === 'gemini-3.5-flash-lite') throw httpError(503, 'Service Unavailable');
            return ok();
        });
        await generateWithModelFallback(g.client, 'gemini-3.5-flash-lite', {}, g.run, tel(db), true, {
            retryTransient: true,
            fallbackModelId: 'gemini-3.8-flash',
        });
        expect(g.built.map((b) => b.params.model)).toEqual(['gemini-3.5-flash-lite', 'gemini-3.8-flash']);

        const h = fakeGenAI(async () => {
            throw httpError(503, 'Service Unavailable');
        });
        await expect(
            generateWithModelFallback(h.client, 'gemini-3.5-flash-lite', {}, h.run, tel(db), true, { retryTransient: true, fallbackModelId: null }),
        ).rejects.toMatchObject({ status: 503 });
        expect(h.built).toHaveLength(1);
    });
});

describe('call budgets', () => {
    it('each attempt aborts its HTTP request just after its deadline (per-attempt and remaining-total caps)', async () => {
        const db = fakeDb();
        const g = fakeGenAI(async (id) => {
            if (id === 'gemini-3.8-flash') throw httpError(503, 'Service Unavailable');
            return ok();
        });
        await generateWithModelFallback(g.client, 'gemini-3.8-flash', {}, g.run, tel(db), true, {
            thinking: 'minimal',
            retryTransient: true,
            budget: GEMINI_CALL_BUDGETS.text,
        });
        expect(g.built[0].requestOptions).toEqual({ timeout: GEMINI_CALL_BUDGETS.text.attemptMs + ABORT_GRACE_MS, signal: expect.any(AbortSignal) });
        expect(g.built[1].requestOptions.timeout).toBeLessThanOrEqual(GEMINI_CALL_BUDGETS.text.attemptMs + ABORT_GRACE_MS);

        // Started 20 s ago: only ~5 s of the 25 s total are left for either attempt.
        const late = fakeGenAI(async (id) => {
            if (id === 'gemini-3.8-flash') throw httpError(503, 'Service Unavailable');
            return ok();
        });
        await generateWithModelFallback(late.client, 'gemini-3.8-flash', {}, late.run, tel(db), true, {
            retryTransient: true,
            budget: GEMINI_CALL_BUDGETS.text,
            startedAt: Date.now() - 20_000,
        });
        expect(late.built[0].requestOptions.timeout).toBeLessThanOrEqual(5_000 + ABORT_GRACE_MS);
        expect(late.built[0].requestOptions.timeout).toBeGreaterThan(4_000);
        expect(late.built[1].requestOptions.timeout).toBeLessThanOrEqual(5_000 + ABORT_GRACE_MS);
    });

    it('aborts an attempt abandoned on its deadline, so its tool loop stops (review SEC-3/R2)', async () => {
        const db = fakeDb();
        const built: any[] = [];
        const client = {
            getGenerativeModel: jest.fn((params: any, requestOptions: any) => {
                built.push(requestOptions);
                return { id: params.model };
            }),
        };
        const signals: AbortSignal[] = [];
        const writes: string[] = [];
        const run = async (model: { id: string }, signal: AbortSignal) => {
            signals.push(signal);
            if (model.id === 'gemini-3.8-flash') {
                // A tool round that outlives the attempt's deadline, then the
                // guard every tool loop runs before a shared write.
                await new Promise((r) => setTimeout(r, MIN_RETRY_MS + 300));
                if (!signal.aborted) writes.push('abandoned primary');
                return ok();
            }
            writes.push('fallback');
            return ok();
        };
        await generateWithModelFallback(client, 'gemini-3.8-flash', {}, run, tel(db), true, {
            retryTransient: true,
            fallbackModelId: 'gemini-3.5-flash-lite',
            budget: { attemptMs: MIN_RETRY_MS, totalMs: 20_000 },
        });
        expect(signals).toHaveLength(2);
        expect(signals[0].aborted).toBe(true);
        expect(built[0].signal).toBe(signals[0]);
        // Let the abandoned loop finish: it must not write.
        await new Promise((r) => setTimeout(r, 500));
        expect(writes).toEqual(['fallback']);
    });

    it('skips the retry when less than MIN_RETRY_MS is left, and rethrows the first error', async () => {
        const db = fakeDb();
        const first = httpError(503, 'Service Unavailable');
        const g = fakeGenAI(async () => {
            throw first;
        });
        await expect(
            generateWithModelFallback(g.client, 'gemini-3.8-flash', {}, g.run, tel(db), true, {
                retryTransient: true,
                budget: GEMINI_CALL_BUDGETS.whisper,
                startedAt: Date.now() - (GEMINI_CALL_BUDGETS.whisper.totalMs - MIN_RETRY_MS + 500),
            }),
        ).rejects.toBe(first);
        expect(g.built).toHaveLength(1);
        // Even a late start gets a first attempt of at least MIN_RETRY_MS.
        expect(g.built[0].requestOptions.timeout).toBe(MIN_RETRY_MS + ABORT_GRACE_MS);
    });

    it('a hung primary times out at attemptMs and the retry answers inside totalMs', async () => {
        jest.useFakeTimers();
        try {
            const db = fakeDb();
            const g = fakeGenAI((id) =>
                id === 'gemini-3.8-flash' ? new Promise(() => {}) : new Promise((r) => setTimeout(() => r(ok()), 1_000)),
            );
            const started = Date.now();
            const p = generateWithModelFallback(g.client, 'gemini-3.8-flash', {}, g.run, tel(db), false, {
                thinking: 'minimal',
                retryTransient: true,
                budget: GEMINI_CALL_BUDGETS.voice,
            });
            await jest.advanceTimersByTimeAsync(GEMINI_CALL_BUDGETS.voice.attemptMs + 1_000);
            const res = await p;
            expect(res.response.candidates).toBeDefined();
            expect(Date.now() - started).toBeLessThanOrEqual(GEMINI_CALL_BUDGETS.voice.totalMs);
            expect(db.rows.map((r) => [r.model, r.ok, r.error_class])).toEqual([
                ['gemini-3.8-flash', false, 'timeout'],
                [FALLBACK_LITE_GEMINI_MODEL, true, null],
            ]);
        } finally {
            jest.useRealTimers();
        }
    });
});
