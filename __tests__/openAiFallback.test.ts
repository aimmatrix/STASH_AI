/**
 * OpenAI as the second provider behind every Gemini call (2026-11-05).
 *
 * A dead / unpaid / throttled Gemini key used to fail every AI action for every
 * user at once (402 "prepayment credits are depleted"). With OPENAI_API_KEY set,
 * generateWithModelFallback now runs the same call once on OpenAI. These tests
 * pin: when it fails over, when it must not, what the translation does, and
 * that the ai_calls row says so.
 */
import {
    OpenAiGeminiClient,
    OpenAiUnsupportedError,
    __setOpenAiFallbackEnvForTests,
    fromChatCompletion,
    getOpenAiFallbackClient,
    isProviderFailure,
    openAiFallbackModelId,
    providerFailureReason,
    toChatCompletionRequest,
    DEFAULT_OPENAI_VISION_MODEL,
    getGroqFallbackClient,
    openAiVisionModelId,
    requestNeedsGemini,
} from '../supabase/functions/_shared/openAiFallback';
import { geminiCallRecord } from '../supabase/functions/_shared/aiTelemetry';
import { generateWithModelFallback, type GeminiCallResult } from '../supabase/functions/_shared/geminiCall';
import { GeminiRestError } from '../supabase/functions/_shared/geminiRest';
import { TimeoutError } from '../supabase/functions/_shared/withTimeout';
import { __resetGeminiBreakerForTests } from '../supabase/functions/_shared/providerBreaker';

const httpError = (status: number, text = 'Err') =>
    Object.assign(new Error(`[GoogleGenerativeAI Error]: Error fetching from https://x/models/m:generateContent: [${status} ${text}] boom`), { status });

const completion = (over: Record<string, unknown> = {}) => ({
    id: 'chatcmpl-1',
    model: 'gpt-4o-mini-2024-07-18',
    choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: '{"ok":true}' } }],
    usage: { prompt_tokens: 100, completion_tokens: 12, total_tokens: 112 },
    ...over,
});

function fakeFetch(handler: (url: string, init: any) => { status?: number; statusText?: string; body: unknown }) {
    const calls: { url: string; init: any; body: any }[] = [];
    const fn = jest.fn(async (url: string, init: any) => {
        const body = init?.body ? JSON.parse(init.body) : undefined;
        calls.push({ url, init, body });
        const r = handler(url, init);
        const status = r.status ?? 200;
        return { ok: status >= 200 && status < 300, status, statusText: r.statusText ?? '', json: async () => r.body } as any;
    });
    return { fn, calls };
}

const KEY_ENV = (extra: Record<string, string> = {}) => (name: string) => ({ OPENAI_API_KEY: 'sk-test', ...extra } as Record<string, string>)[name];

afterEach(() => {
    __setOpenAiFallbackEnvForTests(null);
    jest.restoreAllMocks();
});

describe('isProviderFailure', () => {
    it.each([401, 402, 403, 429, 500, 502, 503])('fails over on %i', (s) => {
        expect(isProviderFailure(httpError(s))).toBe(true);
    });
    it.each([400, 404, 422])('does not fail over on %i', (s) => {
        expect(isProviderFailure(httpError(s))).toBe(false);
    });
    it('fails over on a dropped connection', () => {
        expect(isProviderFailure(new GeminiRestError('Error fetching from x: fetch failed', null))).toBe(true);
    });
    it('does not fail over on a timeout, a safety block, or an unrepresentable request', () => {
        expect(isProviderFailure(new TimeoutError('chat', 25_000))).toBe(false);
        expect(isProviderFailure(new Error('[GoogleGenerativeAI Error]: Candidate was blocked due to SAFETY'))).toBe(false);
        expect(isProviderFailure(new OpenAiUnsupportedError('x'))).toBe(false);
        expect(isProviderFailure(null)).toBe(false);
        expect(isProviderFailure('boom')).toBe(false);
    });
    it('labels the reason', () => {
        expect(providerFailureReason(httpError(402))).toBe('billing');
        expect(providerFailureReason(httpError(403))).toBe('key');
        expect(providerFailureReason(httpError(429))).toBe('rate_limit');
        expect(providerFailureReason(httpError(503))).toBe('server');
    });
});

describe('configuration', () => {
    it('is off without a key, on with one, and has a kill switch', () => {
        expect(getOpenAiFallbackClient(() => undefined)).toBeNull();
        expect(getOpenAiFallbackClient(KEY_ENV())).toBeInstanceOf(OpenAiGeminiClient);
        for (const off of ['off', 'OFF', '0', 'false', 'no']) {
            expect(getOpenAiFallbackClient(KEY_ENV({ AI_FALLBACK_OPENAI: off }))).toBeNull();
        }
        expect(getOpenAiFallbackClient(KEY_ENV({ AI_FALLBACK_OPENAI: 'on' }))).toBeInstanceOf(OpenAiGeminiClient);
    });
    it('uses gpt-4o-mini unless OPENAI_FALLBACK_MODEL says otherwise', () => {
        expect(openAiFallbackModelId(KEY_ENV())).toBe('gpt-4o-mini');
        expect(openAiFallbackModelId(KEY_ENV({ OPENAI_FALLBACK_MODEL: ' gpt-x ' }))).toBe('gpt-x');
    });
});

describe('toChatCompletionRequest', () => {
    it('maps system, text, config and JSON mode', () => {
        const req = toChatCompletionRequest('gpt-4o-mini', {
            systemInstruction: { parts: [{ text: 'You are Solon.' }] },
            contents: [{ role: 'user', parts: [{ text: 'hello' }] }],
            generationConfig: { temperature: 0.4, topP: 0.9, maxOutputTokens: 400, responseMimeType: 'application/json', thinkingConfig: { thinkingBudget: 0 }, topK: 40 },
            safetySettings: [{ category: 'x' }],
        });
        expect(req.model).toBe('gpt-4o-mini');
        expect(req.messages[0]).toEqual({ role: 'system', content: expect.stringContaining('You are Solon.') });
        expect(req.messages[1]).toEqual({ role: 'user', content: 'hello' });
        expect(req.temperature).toBe(0.4);
        expect(req.top_p).toBe(0.9);
        expect(req.max_completion_tokens).toBe(400);
        expect(req.response_format).toEqual({ type: 'json_object' });
        expect(JSON.stringify(req)).not.toMatch(/thinking|topK|safety/i);
        // JSON mode is refused without the word "JSON" in the messages.
        expect(JSON.stringify(req.messages)).toMatch(/json/i);
    });
    it('does not add a JSON instruction when the prompt already says JSON', () => {
        const req = toChatCompletionRequest('m', {
            contents: [{ role: 'user', parts: [{ text: 'Return JSON with a "text" key' }] }],
            generationConfig: { responseMimeType: 'application/json' },
        });
        expect(req.messages).toHaveLength(1);
    });
    it('caps completion tokens at the model limit', () => {
        const req = toChatCompletionRequest('m', { contents: [{ role: 'user', parts: [{ text: 'x' }] }], generationConfig: { maxOutputTokens: 65_536 } });
        expect(req.max_completion_tokens).toBe(16_000);
    });
    it('sends images as data URLs and PDFs as file parts', () => {
        const req = toChatCompletionRequest('m', {
            contents: [{ role: 'user', parts: [{ text: 'read' }, { inlineData: { mimeType: 'image/png', data: 'AAAA' } }, { inlineData: { mimeType: 'application/pdf', data: 'BBBB' } }] }],
        });
        expect(req.messages[0].content).toEqual([
            { type: 'text', text: 'read' },
            { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } },
            { type: 'file', file: { filename: 'document.pdf', file_data: 'data:application/pdf;base64,BBBB' } },
        ]);
    });
    it('refuses media OpenAI cannot read, and Gemini-only tools', () => {
        expect(() => toChatCompletionRequest('m', { contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'audio/wav', data: 'x' } }] }] })).toThrow(OpenAiUnsupportedError);
        for (const tool of [{ googleSearch: {} }, { codeExecution: {} }, { googleMaps: {} }]) {
            expect(() => toChatCompletionRequest('m', { contents: [{ role: 'user', parts: [{ text: 'x' }] }], tools: [tool] })).toThrow(OpenAiUnsupportedError);
        }
        expect(() => toChatCompletionRequest('m', { contents: [] })).toThrow(OpenAiUnsupportedError);
    });
    it('converts function declarations (upper-case Gemini types) and tool mode', () => {
        const req = toChatCompletionRequest('m', {
            contents: [{ role: 'user', parts: [{ text: 'x' }] }],
            tools: [{ functionDeclarations: [{ name: 'find', description: 'd', parameters: { type: 'OBJECT', properties: { q: { type: 'STRING', nullable: true } }, required: ['q'] } }] }],
            toolConfig: { functionCallingConfig: { mode: 'ANY' } },
        });
        expect(req.tools).toEqual([{ type: 'function', function: { name: 'find', description: 'd', parameters: { type: 'object', properties: { q: { type: 'string' } }, required: ['q'] } } }]);
        expect(req.tool_choice).toBe('required');
    });
    it('turns a tool round into assistant tool_calls plus a tool message with the same id', () => {
        const req = toChatCompletionRequest('m', {
            contents: [
                { role: 'user', parts: [{ text: 'find coffee' }] },
                { role: 'model', parts: [{ functionCall: { name: 'find', args: { q: 'coffee' } } }] },
                { role: 'user', parts: [{ functionResponse: { name: 'find', response: { places: ['A'] } } }] },
            ],
            tools: [{ functionDeclarations: [{ name: 'find', parameters: { type: 'OBJECT', properties: {} } }] }],
        });
        const [, assistant, tool] = req.messages as any[];
        expect(assistant.role).toBe('assistant');
        expect(assistant.tool_calls).toHaveLength(1);
        expect(assistant.tool_calls[0].function).toEqual({ name: 'find', arguments: '{"q":"coffee"}' });
        expect(tool).toEqual({ role: 'tool', tool_call_id: assistant.tool_calls[0].id, content: '{"places":["A"]}' });
    });
});

describe('fromChatCompletion', () => {
    it('reads text, usage and the model that answered', () => {
        const r = fromChatCompletion(completion());
        expect(r.text()).toBe('{"ok":true}');
        expect(r.functionCalls()).toBeUndefined();
        expect(r.candidates?.[0].finishReason).toBe('STOP');
        expect(r.usageMetadata).toEqual({ promptTokenCount: 100, candidatesTokenCount: 12, totalTokenCount: 112 });
        expect(r.modelVersion).toBe('gpt-4o-mini-2024-07-18');
    });
    it('reads tool calls, tolerating bad argument JSON', () => {
        const r = fromChatCompletion(completion({
            choices: [{ finish_reason: 'tool_calls', message: { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'find', arguments: '{"q":"tea"}' } }, { id: 'c2', type: 'function', function: { name: 'x', arguments: '{oops' } }] } }],
        }));
        expect(r.functionCalls()).toEqual([{ name: 'find', args: { q: 'tea' }, id: 'c1' }, { name: 'x', args: {}, id: 'c2' }]);
    });
    it('maps length to MAX_TOKENS and a content filter to a block like Gemini does', () => {
        expect(fromChatCompletion(completion({ choices: [{ finish_reason: 'length', message: { content: 'cut' } }] })).candidates?.[0].finishReason).toBe('MAX_TOKENS');
        const blocked = fromChatCompletion(completion({ choices: [{ finish_reason: 'content_filter', message: { content: '' } }] }));
        expect(() => blocked.text()).toThrow(/blocked/i);
    });
});

describe('OpenAiGeminiClient', () => {
    it('posts to chat/completions with a bearer key and answers in Gemini shape', async () => {
        const { fn, calls } = fakeFetch(() => ({ body: completion() }));
        const client = new OpenAiGeminiClient('sk-abc', { fetch: fn as any });
        const model = client.getGenerativeModel({ model: 'gpt-4o-mini', generationConfig: { maxOutputTokens: 50 } });
        const { response } = await model.generateContent('hi');
        expect(response.text()).toBe('{"ok":true}');
        expect(calls[0].url).toBe('https://api.openai.com/v1/chat/completions');
        expect(calls[0].init.headers.Authorization).toBe('Bearer sk-abc');
        expect(calls[0].body.model).toBe('gpt-4o-mini');
        expect(calls[0].body.messages).toEqual([{ role: 'user', content: 'hi' }]);
    });
    it('raises errors the Gemini classifiers understand', async () => {
        const { fn } = fakeFetch(() => ({ status: 429, statusText: 'Too Many Requests', body: { error: { message: 'quota' } } }));
        const model = new OpenAiGeminiClient('k', { fetch: fn as any }).getGenerativeModel({ model: 'm' });
        const err: any = await model.generateContent('x').catch((e) => e);
        expect(err.status).toBe(429);
        expect(err.message).toMatch(/\[429 Too Many Requests\] quota/);
    });
    it('keeps chat history across a tool loop (startChat / sendMessage)', async () => {
        let n = 0;
        const { fn, calls } = fakeFetch(() => ({
            body: ++n === 1
                ? completion({ choices: [{ finish_reason: 'tool_calls', message: { content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'find', arguments: '{}' } }] } }] })
                : completion({ choices: [{ finish_reason: 'stop', message: { content: 'done' } }] }),
        }));
        const model = new OpenAiGeminiClient('k', { fetch: fn as any }).getGenerativeModel({
            model: 'm',
            tools: [{ functionDeclarations: [{ name: 'find', parameters: { type: 'OBJECT', properties: {} } }] }],
        });
        const chat = model.startChat({ history: [] });
        const first = await chat.sendMessage('go');
        expect(first.response.functionCalls()?.[0].name).toBe('find');
        const second = await chat.sendMessage([{ functionResponse: { name: 'find', response: { ok: 1 } } }]);
        expect(second.response.text()).toBe('done');
        const roles = (calls[1].body.messages as any[]).map((m) => m.role);
        expect(roles).toEqual(['user', 'assistant', 'tool']);
        expect(calls[1].body.messages[2].tool_call_id).toBe('c1');
    });
    it('aborts at its own deadline with a TimeoutError', async () => {
        const hang = jest.fn((_u: string, init: any) => new Promise((_res, rej) => init.signal.addEventListener('abort', () => rej(new Error('aborted')))));
        const model = new OpenAiGeminiClient('k', { fetch: hang as any }).getGenerativeModel({ model: 'm' }, { timeout: 20 });
        await expect(model.generateContent('x')).rejects.toBeInstanceOf(TimeoutError);
    });
});

// ── generateWithModelFallback: the failover itself ──────────────────────────

function fakeDb() {
    const rows: any[] = [];
    return { rows, serviceClient: { from: (t: string) => ({ insert: (row: any) => (rows.push({ table: t, ...row }), Promise.resolve({ error: null })) }) } };
}
const geminiOk = (): GeminiCallResult => ({ response: { candidates: [{ content: { role: 'model', parts: [{ text: 'gemini' }] }, finishReason: 'STOP' }], text: () => 'gemini' } });

/** A "Gemini" client whose every model call throws `err`, and a run() that calls generateContent on whatever model it is given. */
function harness(err: unknown) {
    const gemini = { getGenerativeModel: jest.fn(() => ({ generateContent: jest.fn().mockRejectedValue(err) })) };
    const run = (model: any) => model.generateContent('prompt');
    return { gemini, run };
}

describe('generateWithModelFallback → OpenAI failover', () => {
    let errSpy: jest.SpyInstance;
    let realFetch: any;
    beforeEach(() => {
        errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        // The dead-account breaker is instance-wide: one test's 402 must not
        // route the next test's call away from Gemini.
        __resetGeminiBreakerForTests();
        realFetch = (global as any).fetch;
    });
    afterEach(() => {
        (global as any).fetch = realFetch;
    });

    it('answers from OpenAI when Gemini says 402, and records it as an openai fallback row', async () => {
        __setOpenAiFallbackEnvForTests(KEY_ENV());
        const { fn, calls } = fakeFetch(() => ({ body: completion() }));
        (global as any).fetch = fn;
        const { gemini, run } = harness(httpError(402, 'Payment Required'));
        const db = fakeDb();
        const res = await generateWithModelFallback(gemini as any, 'gemini-2.5-flash', { generationConfig: { responseMimeType: 'application/json' } }, run as any, { serviceClient: db.serviceClient, userId: 'u1', action: 'scan_transactions' });
        expect((res.response as any).text()).toBe('{"ok":true}');
        expect(calls).toHaveLength(1);
        expect(calls[0].body.model).toBe('gpt-4o-mini');
        const [geminiRow, openaiRow] = db.rows;
        expect(geminiRow.provider).toBe('gemini');
        expect(geminiRow.ok).toBe(false);
        expect(openaiRow.ok).toBe(true);
        expect(openaiRow.provider).toBe('openai');
        expect(openaiRow.model).toBe('gpt-4o-mini');
        expect(openaiRow.fallback_used).toBe(true);
        expect(JSON.stringify(openaiRow.meta)).toMatch(/provider_failover:billing/);
    });

    it.each([401, 403, 429, 503])('fails over on %i', async (status) => {
        __setOpenAiFallbackEnvForTests(KEY_ENV());
        (global as any).fetch = fakeFetch(() => ({ body: completion() })).fn;
        const { gemini, run } = harness(httpError(status));
        const res = await generateWithModelFallback(gemini as any, 'gemini-2.5-flash', {}, run as any, { serviceClient: null, userId: null, action: 'chat' });
        expect((res.response as any).text()).toBe('{"ok":true}');
    });

    it('rethrows Gemini\'s own error when there is no OpenAI key', async () => {
        __setOpenAiFallbackEnvForTests(() => undefined);
        const fetchSpy = jest.fn();
        (global as any).fetch = fetchSpy;
        const err = httpError(402, 'Payment Required');
        const { gemini, run } = harness(err);
        await expect(generateWithModelFallback(gemini as any, 'gemini-2.5-flash', {}, run as any, { serviceClient: null, userId: null, action: 'chat' })).rejects.toBe(err);
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('honours the kill switch', async () => {
        __setOpenAiFallbackEnvForTests(KEY_ENV({ AI_FALLBACK_OPENAI: 'off' }));
        const fetchSpy = jest.fn();
        (global as any).fetch = fetchSpy;
        const err = httpError(402);
        const { gemini, run } = harness(err);
        await expect(generateWithModelFallback(gemini as any, 'gemini-2.5-flash', {}, run as any, { serviceClient: null, userId: null, action: 'chat' })).rejects.toBe(err);
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it.each([
        ['a 400', httpError(400, 'Bad Request')],
        ['a timeout', new TimeoutError('chat', 25_000)],
        ['a safety block', new Error('[GoogleGenerativeAI Error]: Candidate was blocked due to SAFETY')],
    ])('does not fail over on %s', async (_label, err) => {
        __setOpenAiFallbackEnvForTests(KEY_ENV());
        const fetchSpy = jest.fn();
        (global as any).fetch = fetchSpy;
        const { gemini, run } = harness(err);
        await expect(generateWithModelFallback(gemini as any, 'gemini-2.5-flash', {}, run as any, { serviceClient: null, userId: null, action: 'chat' })).rejects.toBe(err);
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('does not touch OpenAI when Gemini succeeds', async () => {
        __setOpenAiFallbackEnvForTests(KEY_ENV());
        const fetchSpy = jest.fn();
        (global as any).fetch = fetchSpy;
        const gemini = { getGenerativeModel: jest.fn(() => ({ generateContent: jest.fn().mockResolvedValue(geminiOk()) })) };
        const res = await generateWithModelFallback(gemini as any, 'gemini-2.5-flash', {}, ((m: any) => m.generateContent('x')) as any, { serviceClient: null, userId: null, action: 'chat' });
        expect((res.response as any).text()).toBe('gemini');
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('rethrows Gemini\'s error (not OpenAI\'s) when OpenAI fails too', async () => {
        __setOpenAiFallbackEnvForTests(KEY_ENV());
        (global as any).fetch = fakeFetch(() => ({ status: 401, statusText: 'Unauthorized', body: { error: { message: 'bad key' } } })).fn;
        const err = httpError(402);
        const { gemini, run } = harness(err);
        await expect(generateWithModelFallback(gemini as any, 'gemini-2.5-flash', {}, run as any, { serviceClient: null, userId: null, action: 'chat' })).rejects.toBe(err);
    });

    it('rethrows Gemini\'s error for a request OpenAI cannot represent (grounding tool), without calling OpenAI', async () => {
        __setOpenAiFallbackEnvForTests(KEY_ENV());
        const fetchSpy = jest.fn();
        (global as any).fetch = fetchSpy;
        const err = httpError(402);
        const { gemini, run } = harness(err);
        await expect(generateWithModelFallback(gemini as any, 'gemini-2.5-flash', { tools: [{ googleSearch: {} }] }, run as any, { serviceClient: null, userId: null, action: 'nearby' })).rejects.toBe(err);
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('with a budget, fails over only when there is time left for it', async () => {
        __setOpenAiFallbackEnvForTests(KEY_ENV());
        const fetchSpy = jest.fn();
        (global as any).fetch = fetchSpy;
        const err = httpError(402);
        const { gemini, run } = harness(err);
        await expect(generateWithModelFallback(gemini as any, 'gemini-2.5-flash', {}, run as any, { serviceClient: null, userId: null, action: 'chat' }, true, {
            budget: { attemptMs: 10_000, totalMs: 12_000 },
            startedAt: Date.now() - 11_500,
        })).rejects.toBe(err);
        expect(fetchSpy).not.toHaveBeenCalled();
    });
});

// ── Cheaper scans and cache numbers (2026-11-10) ────────────────────────────

describe('requests with an image or PDF use the vision model', () => {
    const imagePayload = { contents: [{ role: 'user', parts: [{ text: 'read this' }, { inlineData: { mimeType: 'image/png', data: 'AAAA' } }] }] };
    const textPayload = { contents: [{ role: 'user', parts: [{ text: 'hi' }] }] };

    it('defaults to gpt-4.1-mini for images and PDFs, and keeps text on the text model', async () => {
        const { fn, calls } = fakeFetch(() => ({ body: completion() }));
        const client = getOpenAiFallbackClient(KEY_ENV(), fn as any)!;
        await client.getGenerativeModel({ model: 'gpt-4o-mini' }).generateContent(imagePayload as any);
        await client.getGenerativeModel({ model: 'gpt-4o-mini' }).generateContent({
            contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'application/pdf', data: 'AAAA' } }] }],
        } as any);
        await client.getGenerativeModel({ model: 'gpt-4o-mini' }).generateContent(textPayload as any);
        expect(calls.map((c) => c.body.model)).toEqual(['gpt-4.1-mini', 'gpt-4.1-mini', 'gpt-4o-mini']);
        expect(openAiVisionModelId(KEY_ENV())).toBe(DEFAULT_OPENAI_VISION_MODEL);
    });

    it('OPENAI_VISION_MODEL overrides it, and "off" keeps images on the text model', async () => {
        expect(openAiVisionModelId(KEY_ENV({ OPENAI_VISION_MODEL: 'gpt-6-luna' }))).toBe('gpt-6-luna');
        expect(openAiVisionModelId(KEY_ENV({ OPENAI_VISION_MODEL: 'off' }))).toBeNull();
        const { fn, calls } = fakeFetch(() => ({ body: completion() }));
        const client = getOpenAiFallbackClient(KEY_ENV({ OPENAI_VISION_MODEL: 'off' }), fn as any)!;
        await client.getGenerativeModel({ model: 'gpt-4o-mini' }).generateContent(imagePayload as any);
        expect(calls.map((c) => c.body.model)).toEqual(['gpt-4o-mini']);
    });

    it('falls back to the text model when the account cannot use the vision model (404 / 403)', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        for (const status of [404, 403]) {
            const { fn, calls } = fakeFetch((_url, init) => (JSON.parse(init.body).model === 'gpt-4.1-mini'
                ? { status, statusText: 'Nope', body: { error: { message: 'model not found' } } }
                : { body: completion() }));
            const client = getOpenAiFallbackClient(KEY_ENV(), fn as any)!;
            const res = await client.getGenerativeModel({ model: 'gpt-4o-mini' }).generateContent(imagePayload as any);
            expect(res.response.text()).toBe('{"ok":true}');
            expect(calls.map((c) => c.body.model)).toEqual(['gpt-4.1-mini', 'gpt-4o-mini']);
        }
    });

    it('does not retry other vision-model errors (a 429 or 400 is the request\'s own)', async () => {
        const { fn, calls } = fakeFetch(() => ({ status: 429, statusText: 'Too Many', body: { error: { message: 'slow down' } } }));
        const client = getOpenAiFallbackClient(KEY_ENV(), fn as any)!;
        await expect(client.getGenerativeModel({ model: 'gpt-4o-mini' }).generateContent(imagePayload as any)).rejects.toThrow(/429/);
        expect(calls).toHaveLength(1);
    });

    it('the Groq client never swaps models', async () => {
        const { fn, calls } = fakeFetch(() => ({ body: completion() }));
        const client = getGroqFallbackClient((n) => (n === 'GROQ_API_KEY' ? 'gk' : undefined), fn as any)!;
        await client.getGenerativeModel({ model: 'qwen' }).generateContent(imagePayload as any);
        expect(calls.map((c) => c.body.model)).toEqual(['qwen']);
    });
});

describe('OpenAI cache hits are recorded', () => {
    it('maps usage.prompt_tokens_details.cached_tokens to cachedContentTokenCount', () => {
        const res = fromChatCompletion(completion({
            usage: { prompt_tokens: 15_000, completion_tokens: 90, total_tokens: 15_090, prompt_tokens_details: { cached_tokens: 12_288 } },
        }));
        expect(res.usageMetadata).toMatchObject({ promptTokenCount: 15_000, cachedContentTokenCount: 12_288 });
        expect(geminiCallRecord(res).meta).toMatchObject({ cached_tokens: 12_288 });
    });

    it('leaves it out when OpenAI does not report it', () => {
        const res = fromChatCompletion(completion());
        expect(res.usageMetadata).not.toHaveProperty('cachedContentTokenCount');
        expect(geminiCallRecord(res).meta).not.toHaveProperty('cached_tokens');
    });
});

describe('requestNeedsGemini', () => {
    it('is true only for Gemini-only tools', () => {
        expect(requestNeedsGemini({ tools: [{ googleSearch: {} }] })).toBe(true);
        expect(requestNeedsGemini({ tools: [{ googleMaps: {} }, { functionDeclarations: [] }] })).toBe(true);
        expect(requestNeedsGemini({ tools: [{ functionDeclarations: [{ name: 'f' }] }] })).toBe(false);
        expect(requestNeedsGemini({})).toBe(false);
        expect(requestNeedsGemini(null)).toBe(false);
    });
});

describe('the ai_calls row names the model OpenAI actually ran', () => {
    it('a scan that fails over is recorded under the vision model, not gpt-4o-mini', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => {});
        __resetGeminiBreakerForTests();
        __setOpenAiFallbackEnvForTests(KEY_ENV());
        const realFetch = (global as any).fetch;
        (global as any).fetch = fakeFetch(() => ({ body: completion({ model: 'gpt-4.1-mini-2025-04-14' }) })).fn;
        try {
            const { gemini } = harness(httpError(402));
            const db = fakeDb();
            const scanRun = (model: any) => model.generateContent({
                contents: [{ role: 'user', parts: [{ text: 'read' }, { inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } }] }],
            });
            await generateWithModelFallback(gemini as any, 'gemini-2.5-flash', {}, scanRun as any, { serviceClient: db.serviceClient, userId: 'u1', action: 'scan_transactions' });
            const openaiRow = db.rows.find((r) => r.provider === 'openai');
            expect(openaiRow.model).toBe('gpt-4.1-mini');
            expect(openaiRow.meta).toMatchObject({ model_version: 'gpt-4.1-mini-2025-04-14' });

            // A text call keeps the text model.
            __resetGeminiBreakerForTests();
            const db2 = fakeDb();
            await generateWithModelFallback(gemini as any, 'gemini-2.5-flash', {}, ((m: any) => m.generateContent('hi')) as any, { serviceClient: db2.serviceClient, userId: 'u1', action: 'chat' });
            expect(db2.rows.find((r) => r.provider === 'openai').model).toBe('gpt-4o-mini');
        } finally {
            (global as any).fetch = realFetch;
            __setOpenAiFallbackEnvForTests(null);
        }
    });
});
