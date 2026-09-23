/**
 * geminiRest: the fetch-only client that stands in for the deprecated SDK.
 * The SDK sends tool results with role "function", which gemini-3.5-flash-lite,
 * 3.7-flash and 3.8-flash reject with 400 (live, 2026-09-23), so every tool
 * loop fails on the 3.x models, including today's 404 fallback alias. These
 * tests pin the request body, the SDK-shaped response helpers, the error
 * forms the classifiers read, and that it drops into generateWithModelFallback.
 */
import {
    GEMINI_API_BASE,
    GeminiRestClient,
    GeminiRestError,
    GeminiRestResponseError,
    type FetchLike,
} from '../supabase/functions/_shared/geminiRest';
import { generateWithModelFallback } from '../supabase/functions/_shared/geminiCall';
import { classifyAiError } from '../supabase/functions/_shared/aiTelemetry';
import { fallbackReasonFor } from '../supabase/functions/_shared/geminiModel';
import { TimeoutError } from '../supabase/functions/_shared/withTimeout';

const KEY = 'test-key-not-real';

type Reply = { status?: number; statusText?: string; body: unknown } | Error;

function fakeFetch(replies: Reply[] | ((url: string, body: any) => Reply)) {
    const calls: { url: string; init: RequestInit; body: any }[] = [];
    const fetchImpl: FetchLike = async (url, init) => {
        const body = JSON.parse(String(init.body));
        calls.push({ url, init, body });
        const reply = typeof replies === 'function' ? replies(url, body) : replies[calls.length - 1];
        if (reply instanceof Error) throw reply;
        const status = reply.status ?? 200;
        return {
            ok: status >= 200 && status < 300,
            status,
            statusText: reply.statusText ?? 'OK',
            json: async () => {
                if (typeof reply.body === 'string') throw new SyntaxError('Unexpected token');
                return reply.body;
            },
        } as unknown as Response;
    };
    return { fetchImpl, calls };
}

const textReply = (text: string, extra: Record<string, unknown> = {}) => ({
    body: {
        candidates: [{ content: { role: 'model', parts: [{ text, thoughtSignature: 'sig-1' }] }, finishReason: 'STOP', index: 0 }],
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2, totalTokenCount: 12 },
        modelVersion: 'gemini-3.8-flash',
        ...extra,
    },
});

const callReply = {
    body: {
        candidates: [
            {
                content: {
                    role: 'model',
                    parts: [{ functionCall: { name: 'propose_log_transaction', args: { amount: 2000 }, id: 'call_1' }, thoughtSignature: 'sig-fc' }],
                },
                finishReason: 'STOP',
            },
        ],
        usageMetadata: { promptTokenCount: 57, candidatesTokenCount: 20, totalTokenCount: 77 },
    },
};

describe('request', () => {
    it('POSTs generateContent with the key in a header, never the URL', async () => {
        const f = fakeFetch([textReply('ok')]);
        const client = new GeminiRestClient(KEY, { fetch: f.fetchImpl });
        await client.getGenerativeModel({ model: 'models/gemini-3.8-flash' }).generateContent('Say ok');
        expect(f.calls[0].url).toBe(`${GEMINI_API_BASE}/models/gemini-3.8-flash:generateContent`);
        expect(f.calls[0].url).not.toContain(KEY);
        expect(f.calls[0].init.method).toBe('POST');
        expect((f.calls[0].init.headers as Record<string, string>)['x-goog-api-key']).toBe(KEY);
    });

    it('sends the SDK body shape: string system instruction → parts, config, safety, tools, toolConfig', async () => {
        const f = fakeFetch([textReply('{}')]);
        const client = new GeminiRestClient(KEY, { fetch: f.fetchImpl, baseUrl: 'https://proxy.test/v1beta/' });
        const generationConfig = { responseMimeType: 'application/json', responseSchema: { type: 'OBJECT' }, thinkingConfig: { thinkingLevel: 'minimal' } };
        const tools = [{ functionDeclarations: [{ name: 'propose_log_transaction' }] }];
        const toolConfig = { functionCallingConfig: { mode: 'AUTO' } };
        const safetySettings = [{ category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' }];
        await client
            .getGenerativeModel({ model: 'gemini-3.5-flash-lite', systemInstruction: 'You are Atlas.', generationConfig, tools, toolConfig, safetySettings })
            .generateContent(['look at this', { inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } }]);
        expect(f.calls[0].url).toBe('https://proxy.test/v1beta/models/gemini-3.5-flash-lite:generateContent');
        expect(f.calls[0].body).toEqual({
            contents: [{ role: 'user', parts: [{ text: 'look at this' }, { inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } }] }],
            systemInstruction: { parts: [{ text: 'You are Atlas.' }] },
            generationConfig,
            safetySettings,
            tools,
            toolConfig,
        });
    });

    it('accepts { contents, toolConfig } overrides like the SDK (the nearby required-tool turn)', async () => {
        const f = fakeFetch([callReply]);
        const client = new GeminiRestClient(KEY, { fetch: f.fetchImpl });
        const model = client.getGenerativeModel({ model: 'gemini-3.8-flash', toolConfig: { functionCallingConfig: { mode: 'AUTO' } } });
        await model.generateContent({
            contents: [{ role: 'user', parts: [{ text: 'bolt 3.5k' }] }],
            toolConfig: { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: ['propose_log_transaction'] } },
        });
        expect(f.calls[0].body.toolConfig).toEqual({ functionCallingConfig: { mode: 'ANY', allowedFunctionNames: ['propose_log_transaction'] } });
        expect(f.calls[0].body).not.toHaveProperty('systemInstruction');
    });
});

describe('response helpers match the SDK', () => {
    it('text() joins visible text parts and skips thoughts; raw usage fields stay readable', async () => {
        const f = fakeFetch([
            {
                body: {
                    candidates: [{ content: { parts: [{ text: 'thinking…', thought: true }, { text: 'Hello' }, { text: '!' }] }, finishReason: 'STOP' }],
                    usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2, thoughtsTokenCount: 40 },
                    modelVersion: 'gemini-3.5-flash-lite',
                },
            },
        ]);
        const { response } = await new GeminiRestClient(KEY, { fetch: f.fetchImpl }).getGenerativeModel({ model: 'm' }).generateContent('hi');
        expect(response.text()).toBe('Hello!');
        expect(response.functionCalls()).toBeUndefined();
        expect(response.usageMetadata).toMatchObject({ thoughtsTokenCount: 40 });
        expect(response.modelVersion).toBe('gemini-3.5-flash-lite');
    });

    it('functionCalls() returns the calls; text() is empty beside them', async () => {
        const f = fakeFetch([callReply]);
        const { response } = await new GeminiRestClient(KEY, { fetch: f.fetchImpl }).getGenerativeModel({ model: 'm' }).generateContent('x');
        expect(response.functionCalls()).toEqual([{ name: 'propose_log_transaction', args: { amount: 2000 }, id: 'call_1' }]);
        expect(response.text()).toBe('');
    });

    it('a blocked candidate or prompt throws from text(), like the SDK', async () => {
        const f = fakeFetch([
            { body: { candidates: [{ content: { parts: [] }, finishReason: 'SAFETY' }] } },
            { body: { promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } } },
            { body: {} },
        ]);
        const model = new GeminiRestClient(KEY, { fetch: f.fetchImpl }).getGenerativeModel({ model: 'm' });
        const a = (await model.generateContent('x')).response;
        expect(() => a.text()).toThrow(GeminiRestResponseError);
        expect(() => a.text()).toThrow(/SAFETY/);
        const b = (await model.generateContent('x')).response;
        expect(() => b.text()).toThrow(/PROHIBITED_CONTENT/);
        const c = (await model.generateContent('x')).response;
        expect(c.text()).toBe('');
        expect(c.functionCalls()).toBeUndefined();
    });
});

describe('chat', () => {
    it('keeps history (thought signatures included) and sends tool results as role "user", not "function"', async () => {
        const f = fakeFetch([callReply, textReply("I've set that up below. Tap to confirm.")]);
        const model = new GeminiRestClient(KEY, { fetch: f.fetchImpl }).getGenerativeModel({ model: 'gemini-3.8-flash', systemInstruction: 'sys' });
        const chat = model.startChat({ history: [{ role: 'user', parts: [{ text: 'earlier' }] }, { role: 'model', parts: [{ text: 'ok' }] }] });
        const r1 = await chat.sendMessage('I spent 2k on suya');
        const calls = r1.response.functionCalls() ?? [];
        const r2 = await chat.sendMessage(calls.map((c) => ({ functionResponse: { name: c.name, response: { status: 'shown' } } })));
        expect(r2.response.text()).toContain('Tap to confirm');

        const second = f.calls[1].body;
        expect(second.systemInstruction).toEqual({ parts: [{ text: 'sys' }] });
        expect(second.contents.map((c: any) => c.role)).toEqual(['user', 'model', 'user', 'model', 'user']);
        expect(second.contents[3].parts[0]).toEqual({ functionCall: { name: 'propose_log_transaction', args: { amount: 2000 }, id: 'call_1' }, thoughtSignature: 'sig-fc' });
        expect(second.contents[4]).toEqual({ role: 'user', parts: [{ functionResponse: { name: 'propose_log_transaction', response: { status: 'shown' } } }] });
        expect(JSON.stringify(second)).not.toContain('"function"');

        const history = await chat.getHistory();
        expect(history).toHaveLength(6);
        expect(history[5].parts[0]).toMatchObject({ thoughtSignature: 'sig-1' });
    });

    it('rewrites a replayed SDK "function" turn to "user"', async () => {
        const f = fakeFetch([textReply('ok')]);
        const model = new GeminiRestClient(KEY, { fetch: f.fetchImpl }).getGenerativeModel({ model: 'gemini-3.8-flash' });
        await model
            .startChat({ history: [{ role: 'function', parts: [{ functionResponse: { name: 'find_nearby_food', response: {} } }] }] })
            .sendMessage('next');
        expect(f.calls[0].body.contents[0].role).toBe('user');
    });

    it('a failed or empty turn is not added to history', async () => {
        const f = fakeFetch([{ status: 503, statusText: 'Service Unavailable', body: { error: { message: 'overloaded' } } }, { body: { candidates: [] } }]);
        const chat = new GeminiRestClient(KEY, { fetch: f.fetchImpl }).getGenerativeModel({ model: 'm' }).startChat();
        await expect(chat.sendMessage('a')).rejects.toBeInstanceOf(GeminiRestError);
        await chat.sendMessage('b');
        expect(await chat.getHistory()).toEqual([]);
    });
});

describe('errors read like the SDK so the classifiers and the fallback work', () => {
    const client = (reply: Reply) => new GeminiRestClient(KEY, { fetch: fakeFetch(() => reply).fetchImpl });
    const fail = async (reply: Reply) => {
        try {
            await client(reply).getGenerativeModel({ model: 'gemini-3.8-flash' }).generateContent('x');
        } catch (e) {
            return e as Error & { status?: number };
        }
        throw new Error('expected a rejection');
    };

    it.each([
        [400, 'Bad Request', 'bad_request', null],
        [404, 'Not Found', 'model_404', 'model_unavailable'],
        [429, 'Too Many Requests', 'rate_limit', 'rate_limit'],
        [503, 'Service Unavailable', 'provider', 'server'],
    ] as const)('HTTP %i', async (status, statusText, errorClass, reason) => {
        const e = await fail({ status, statusText, body: { error: { message: 'Google says no', details: [{ reason: 'X' }] } } });
        expect(e).toBeInstanceOf(GeminiRestError);
        expect(e.status).toBe(status);
        expect(e.message).toContain(`[${status} ${statusText}] Google says no`);
        expect(e.message).not.toContain(KEY);
        expect(classifyAiError(e)).toBe(errorClass);
        expect(fallbackReasonFor(e)).toBe(reason);
    });

    it('a non-JSON error body still reports the status', async () => {
        const e = await fail({ status: 502, statusText: 'Bad Gateway', body: '<html>' });
        expect(e.status).toBe(502);
        expect(fallbackReasonFor(e)).toBe('server');
    });

    it('a dropped connection is a retryable network error', async () => {
        const e = await fail(new TypeError('fetch failed'));
        expect(e).toBeInstanceOf(GeminiRestError);
        expect(fallbackReasonFor(e)).toBe('network');
    });

    it('aborts the HTTP request at its deadline with a TimeoutError', async () => {
        const hanging: FetchLike = (_url, init) =>
            new Promise((_resolve, reject) => {
                init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
            });
        const model = new GeminiRestClient(KEY, { fetch: hanging }).getGenerativeModel({ model: 'gemini-3.8-flash' }, { timeout: 20 });
        const e = await model.generateContent('x').catch((err) => err);
        expect(e).toBeInstanceOf(TimeoutError);
        expect(classifyAiError(e)).toBe('timeout');
        expect(fallbackReasonFor(e)).toBe('timeout');
    });

    it('a caller abort signal cancels the request', async () => {
        const hanging: FetchLike = (_url, init) =>
            new Promise((_resolve, reject) => {
                init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
            });
        const controller = new AbortController();
        const p = new GeminiRestClient(KEY, { fetch: hanging }).getGenerativeModel({ model: 'm' }).generateContent('x', { signal: controller.signal });
        controller.abort();
        await expect(p).rejects.toBeInstanceOf(GeminiRestError);
    });
});

describe('drop-in for generateWithModelFallback', () => {
    it('a 503 on the primary retries once on another model and both rows carry usage', async () => {
        const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
        const rows: any[] = [];
        const serviceClient = {
            from: () => ({
                insert: (row: any) => {
                    rows.push(row);
                    return Promise.resolve({ error: null });
                },
            }),
        };
        const f = fakeFetch((url) =>
            url.includes('/gemini-3.8-flash:')
                ? { status: 503, statusText: 'Service Unavailable', body: { error: { message: 'overloaded' } } }
                : textReply('{"type":"chat","text_reply":"hi"}', { modelVersion: 'gemini-3.5-flash-lite' }),
        );
        const res = await generateWithModelFallback(
            new GeminiRestClient(KEY, { fetch: f.fetchImpl }),
            'gemini-3.8-flash',
            { systemInstruction: 'sys', generationConfig: { temperature: 0.4, responseMimeType: 'application/json' } },
            (m) => m.generateContent('hi'),
            { serviceClient, userId: 'u1', action: 'chat' },
            true,
            { thinking: 'minimal', retryTransient: true, budget: { attemptMs: 6_000, totalMs: 12_000 } },
        );
        expect(res.response.text()).toBe('{"type":"chat","text_reply":"hi"}');
        expect(f.calls.map((c) => c.url.split('/models/')[1])).toEqual(['gemini-3.8-flash:generateContent', 'gemini-3.5-flash-lite:generateContent']);
        expect(f.calls[0].body.generationConfig).toEqual({ responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: 'low' } });
        expect(f.calls[1].body.generationConfig).toEqual({ responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: 'minimal' } });
        expect(rows.map((r) => [r.model, r.ok, r.error_class, r.fallback_used, r.parse_ok, r.input_tokens])).toEqual([
            ['gemini-3.8-flash', false, 'provider', false, null, null],
            ['gemini-3.5-flash-lite', true, null, true, true, 10],
        ]);
        errSpy.mockRestore();
    });
});
