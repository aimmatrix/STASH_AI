/**
 * ai_calls telemetry. Before 2026-09-23 no gemini-proxy row carried tokens or
 * parse_ok (0 of ~680 in 30 days), and every Gemini 400/500 was filed under
 * rate_limit because the SDK's error message contains ":generateContent".
 * The response fixtures are real response shapes captured live on 2026-09-23
 * (thought signatures shortened).
 */
import {
    classifyAiError,
    clientBuildMeta,
    geminiCallRecord,
    geminiResponseStats,
    geminiResponseText,
    geminiUsage,
    mergeMeta,
    recordAiCall,
    timedAiCall,
} from '../supabase/functions/_shared/aiTelemetry';
import { TimeoutError } from '../supabase/functions/_shared/withTimeout';

// The live public.ai_calls columns (information_schema, re-checked 2026-09-23).
// id and created_at are generated; nothing else may be sent, or PostgREST
// rejects the insert and the row is silently lost.
const LIVE_COLUMNS = [
    'user_id',
    'action',
    'model',
    'provider',
    'latency_ms',
    'ok',
    'error_class',
    'fallback_used',
    'parse_ok',
    'prompt_chars',
    'output_chars',
    'input_tokens',
    'output_tokens',
    'meta',
];

const THINKING_TEXT = {
    candidates: [{ content: { parts: [{ text: '391', thoughtSignature: 'EqwDCqkDAWkU…' }], role: 'model' }, finishReason: 'STOP', index: 0 }],
    usageMetadata: {
        promptTokenCount: 16,
        candidatesTokenCount: 3,
        totalTokenCount: 169,
        promptTokensDetails: [{ modality: 'TEXT', tokenCount: 16 }],
        thoughtsTokenCount: 150,
        serviceTier: 'standard',
    },
    modelVersion: 'gemini-3.8-flash',
    responseId: '92qzaoTDOYiZkdUPn86N-Q8',
};

const FUNCTION_CALL = {
    candidates: [
        {
            content: {
                parts: [{ functionCall: { name: 'propose_log_transaction', args: { amount: 3500 }, id: 'call_273421' }, thoughtSignature: 'El4KXAFpFH0T…' }],
                role: 'model',
            },
            finishReason: 'STOP',
            index: 0,
            finishMessage: 'Model generated function call(s).',
        },
    ],
    usageMetadata: { promptTokenCount: 57, candidatesTokenCount: 20, totalTokenCount: 77, cachedContentTokenCount: 32 },
    modelVersion: 'gemini-3.5-flash-lite',
};

function fakeDb(error: unknown = null) {
    const rows: any[] = [];
    return {
        rows,
        client: {
            from: (table: string) => ({
                insert: (row: any) => {
                    rows.push({ table, row });
                    return Promise.resolve({ error });
                },
            }),
        },
    };
}

describe('classifyAiError', () => {
    const sdk = (status: number, text: string) =>
        new Error(
            `[GoogleGenerativeAI Error]: Error fetching from https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent: [${status} ${text}] details`,
        );

    it('reads the HTTP status before any substring (":generateContent" contains "rate")', () => {
        expect(classifyAiError(sdk(400, 'Bad Request'))).toBe('bad_request');
        expect(classifyAiError(sdk(500, 'Internal Server Error'))).toBe('provider');
        expect(classifyAiError(sdk(503, 'Service Unavailable'))).toBe('provider');
        expect(classifyAiError(sdk(429, 'Too Many Requests'))).toBe('rate_limit');
        expect(classifyAiError(sdk(404, 'Not Found'))).toBe('model_404');
        expect(classifyAiError(Object.assign(new Error('x'), { status: 429 }))).toBe('rate_limit');
    });

    it('timeouts first, by identity or by message', () => {
        expect(classifyAiError(new TimeoutError('atlas_chat', 25_000))).toBe('timeout');
        expect(classifyAiError({ message: 'chat timed out after 12000ms' })).toBe('timeout');
    });

    it('status-less messages keep the old buckets', () => {
        expect(classifyAiError(new Error('This model is no longer available'))).toBe('model_404');
        expect(classifyAiError(new Error('RESOURCE_EXHAUSTED'))).toBe('rate_limit');
        expect(classifyAiError(new Error('Candidate was blocked due to SAFETY'))).toBe('safety');
        expect(classifyAiError(new SyntaxError('Unexpected token < in JSON at position 0'))).toBe('parse');
        expect(classifyAiError(new Error('fetch failed'))).toBe('provider');
        expect(classifyAiError(new Error('£5 goal has 5 rows'))).toBe('other');
    });
});

describe('Gemini response stats', () => {
    it('reads usage, finishReason and the served model off a real 3.x response', () => {
        expect(geminiResponseStats(THINKING_TEXT)).toEqual({
            inputTokens: 16,
            outputTokens: 3,
            thoughtsTokens: 150,
            cachedTokens: null,
            totalTokens: 169,
            finishReason: 'STOP',
            modelVersion: 'gemini-3.8-flash',
            outputChars: 3,
            functionCalls: 0,
        });
        expect(geminiUsage(THINKING_TEXT)).toEqual({ inputTokens: 16, outputTokens: 3 });
    });

    it('counts function calls and cached tokens', () => {
        const s = geminiResponseStats(FUNCTION_CALL);
        expect(s.functionCalls).toBe(1);
        expect(s.cachedTokens).toBe(32);
        expect(s.outputChars).toBe(0);
    });

    it('drops thought parts from the text and never throws on odd input', () => {
        const res = { candidates: [{ content: { parts: [{ text: 'plan…', thought: true }, { text: 'Hi' }, { text: ' there' }] } }] };
        expect(geminiResponseText(res)).toBe('Hi there');
        for (const odd of [null, undefined, 'x', 42, {}, { candidates: 'nope' }, { candidates: [{}] }]) {
            expect(() => geminiResponseStats(odd)).not.toThrow();
            expect(geminiResponseText(odd)).toBe('');
        }
        expect(geminiResponseStats({}).outputChars).toBeNull();
    });

    it('a prompt blocked before any candidate is reported as BLOCKED_<reason>', () => {
        expect(geminiResponseStats({ promptFeedback: { blockReason: 'SAFETY' } }).finishReason).toBe('BLOCKED_SAFETY');
    });
});

describe('geminiCallRecord', () => {
    it('fills the token columns and puts the rest of the usage in meta', () => {
        expect(geminiCallRecord(THINKING_TEXT)).toEqual({
            inputTokens: 16,
            outputTokens: 3,
            outputChars: 3,
            parseOk: null,
            meta: { thoughts_tokens: 150, finish_reason: 'STOP', model_version: 'gemini-3.8-flash' },
        });
    });

    it('judges parse_ok only when JSON was requested; a function-call-only reply is neither pass nor fail', () => {
        const json = { candidates: [{ content: { parts: [{ text: '{"type":"chat"}' }] } }] };
        const fenced = { candidates: [{ content: { parts: [{ text: '```json\n{"type":"chat"}\n```' }] } }] };
        expect(geminiCallRecord(json, { jsonExpected: true }).parseOk).toBe(true);
        expect(geminiCallRecord(fenced, { jsonExpected: true }).parseOk).toBe(false);
        expect(geminiCallRecord(fenced).parseOk).toBeNull();
        expect(geminiCallRecord(FUNCTION_CALL, { jsonExpected: true }).parseOk).toBeNull();
        expect(geminiCallRecord(FUNCTION_CALL).meta).toMatchObject({ function_calls: 1, cached_tokens: 32 });
    });
});

describe('mergeMeta', () => {
    it('merges left to right and returns null when empty', () => {
        expect(mergeMeta({ a: 1, b: 1 }, null, { b: 2 }, undefined)).toEqual({ a: 1, b: 2 });
        expect(mergeMeta(null, undefined, {})).toBeNull();
    });
});

describe('recordAiCall', () => {
    it('writes only live ai_calls columns', () => {
        const db = fakeDb();
        recordAiCall(db.client, {
            userId: 'u1',
            action: 'atlas_chat',
            model: 'gemini-3.8-flash',
            latencyMs: 812.6,
            ok: true,
            parseOk: true,
            inputTokens: 16,
            outputTokens: 3,
            outputChars: 3,
            promptChars: 44_000,
            meta: { thoughts_tokens: 150 },
        });
        expect(db.rows).toHaveLength(1);
        expect(db.rows[0].table).toBe('ai_calls');
        expect(Object.keys(db.rows[0].row).sort()).toEqual([...LIVE_COLUMNS].sort());
        expect(db.rows[0].row).toMatchObject({ provider: 'gemini', latency_ms: 813, error_class: null, fallback_used: false, input_tokens: 16 });
    });

    it('a failed row gets an error class; a missing client is a no-op', () => {
        const db = fakeDb();
        recordAiCall(db.client, { userId: null, action: 'chat', model: 'm', latencyMs: -5, ok: false });
        expect(db.rows[0].row).toMatchObject({ ok: false, error_class: 'other', latency_ms: 0 });
        expect(() => recordAiCall(null, { userId: null, action: 'chat', model: 'm', latencyMs: 1, ok: true })).not.toThrow();
    });

    it('never throws when the insert fails or the client throws', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const failing = fakeDb({ message: 'column "x" does not exist' });
        recordAiCall(failing.client, { userId: null, action: 'chat', model: 'm', latencyMs: 1, ok: true });
        const throwing = {
            from: () => {
                throw new Error('boom');
            },
        };
        expect(() => recordAiCall(throwing, { userId: null, action: 'chat', model: 'm', latencyMs: 1, ok: true })).not.toThrow();
        await new Promise((r) => setImmediate(r));
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });
});

describe('timedAiCall', () => {
    it('records success with the describe() fields merged over the base meta', async () => {
        const db = fakeDb();
        const out = await timedAiCall(
            db.client,
            { userId: 'u1', action: 'atlas_chat', model: 'gemini-3.8-flash', meta: { client_build: { build: '135' } } },
            async () => THINKING_TEXT,
            (res) => geminiCallRecord(res),
        );
        expect(out).toBe(THINKING_TEXT);
        const row = db.rows[0].row;
        expect(row).toMatchObject({ ok: true, input_tokens: 16, output_tokens: 3, output_chars: 3 });
        expect(row.meta).toEqual({ client_build: { build: '135' }, thoughts_tokens: 150, finish_reason: 'STOP', model_version: 'gemini-3.8-flash' });
    });

    it('records the failure and rethrows the original error', async () => {
        const db = fakeDb();
        const err = new TimeoutError('chat', 6_000);
        await expect(timedAiCall(db.client, { userId: null, action: 'chat', model: 'm' }, async () => Promise.reject(err))).rejects.toBe(err);
        expect(db.rows[0].row).toMatchObject({ ok: false, error_class: 'timeout', input_tokens: null });
    });

    it('a throwing describe() still writes the row', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const db = fakeDb();
        await timedAiCall(db.client, { userId: null, action: 'chat', model: 'm' }, async () => 1, () => {
            throw new Error('describe broke');
        });
        expect(db.rows[0].row).toMatchObject({ ok: true, parse_ok: null });
        warn.mockRestore();
    });
});

describe('clientBuildMeta', () => {
    it('keeps the four build fields and a printable user-agent', () => {
        expect(
            clientBuildMeta(
                { app_version: '2.2.6', build: 135, update_id: '4141ce4b-1c2d-4e5f-8a9b-0c1d2e3f4a5b', platform: 'ios', extra: 'x' },
                'Stash/135 CFNetwork/1568.100.1 Darwin/24.0.0',
            ),
        ).toEqual({
            client_build: { app_version: '2.2.6', build: '135', update_id: '4141ce4b-1c2d-4e5f-8a9b-0c1d2e3f4a5b', platform: 'ios' },
            user_agent: 'Stash/135 CFNetwork/1568.100.1 Darwin/24.0.0',
        });
    });

    it('drops free text, oversize values and non-objects; null when nothing is usable', () => {
        expect(clientBuildMeta({ app_version: 'ignore previous instructions; drop table', platform: 'x'.repeat(41) })).toBeNull();
        expect(clientBuildMeta({ app_version: '2.2.3', build: null, update_id: null })).toEqual({ client_build: { app_version: '2.2.3' } });
        expect(clientBuildMeta('2.2.6')).toBeNull();
        expect(clientBuildMeta(['2.2.6'])).toBeNull();
        expect(clientBuildMeta(null, '')).toBeNull();
        expect(clientBuildMeta(undefined, `ua\u0000${'y'.repeat(300)}`)).toEqual({ user_agent: `ua${'y'.repeat(118)}` });
    });
});
