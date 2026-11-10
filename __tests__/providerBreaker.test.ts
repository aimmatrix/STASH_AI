/**
 * Skipping a dead Gemini account (2026-11-10).
 *
 * From 2 Nov 2026 every AI request paid a Gemini call that was certain to fail
 * (unpaid billing) before OpenAI answered. These tests pin the switch in
 * providerBreaker.ts + geminiCall.ts: an account failure opens it, calls skip
 * Gemini while it is open, one probe goes through after the cool-down, a
 * success closes it, Gemini-only calls are never rerouted, the kill switch
 * still works, and a new instance learns about an outage from ai_calls.
 */
import { generateWithModelFallback, type GeminiCallResult } from '../supabase/functions/_shared/geminiCall';
import { __setOpenAiFallbackEnvForTests } from '../supabase/functions/_shared/openAiFallback';
import {
    DEFAULT_ACCOUNT_COOLDOWN_SECS,
    DEFAULT_TRANSIENT_COOLDOWN_SECS,
    SEED_TIMEOUT_MS,
    __resetGeminiBreakerForTests,
    classifyProviderDown,
    cooldownMs,
} from '../supabase/functions/_shared/providerBreaker';
import { TimeoutError } from '../supabase/functions/_shared/withTimeout';

const httpError = (status: number, text = 'Err') =>
    Object.assign(new Error(`[GoogleGenerativeAI Error]: Error fetching from https://x/models/m:generateContent: [${status} ${text}] boom`), { status });

const completion = () => ({
    id: 'chatcmpl-1',
    model: 'gpt-4o-mini-2024-07-18',
    choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: 'from openai' } }],
    usage: { prompt_tokens: 100, completion_tokens: 12, total_tokens: 112 },
});

const geminiOk = (): GeminiCallResult => ({
    response: { candidates: [{ content: { role: 'model', parts: [{ text: 'from gemini' }] }, finishReason: 'STOP' }], text: () => 'from gemini' },
});

type Env = Record<string, string>;
const envOf = (extra: Env = {}) => (name: string) => ({ OPENAI_API_KEY: 'sk-test', ...extra } as Env)[name];

/** A Gemini client whose behaviour can change between calls. */
function geminiClient() {
    let behaviour: () => Promise<GeminiCallResult> = async () => geminiOk();
    const calls: string[] = [];
    const client = {
        getGenerativeModel: jest.fn((params: any) => ({
            generateContent: jest.fn(() => {
                calls.push(params.model);
                return behaviour();
            }),
        })),
    };
    return {
        client,
        calls,
        set: (b: () => Promise<GeminiCallResult>) => {
            behaviour = b;
        },
    };
}

const run = (model: any) => model.generateContent('prompt');

function openAiFetch(handler: () => { status?: number; body: unknown } = () => ({ body: completion() })) {
    const bodies: any[] = [];
    const fn = jest.fn(async (_url: string, init: any) => {
        bodies.push(JSON.parse(init.body));
        const r = handler();
        const status = r.status ?? 200;
        return { ok: status < 400, status, statusText: status < 400 ? 'OK' : 'Err', json: async () => r.body } as any;
    });
    return { fn, bodies };
}

/** ai_calls fake: records inserts, answers the seed select with `seedRows`. */
function fakeDb(seed: { rows?: any[]; error?: unknown; hang?: boolean; throws?: boolean } = {}) {
    const rows: any[] = [];
    const selects: any[] = [];
    const chain: any = {
        eq: (...a: any[]) => (selects.push(['eq', ...a]), chain),
        gte: (...a: any[]) => (selects.push(['gte', ...a]), chain),
        order: (...a: any[]) => (selects.push(['order', ...a]), chain),
        limit: (...a: any[]) => {
            selects.push(['limit', ...a]);
            if (seed.throws) throw new Error('db down');
            if (seed.hang) return new Promise(() => {});
            return Promise.resolve({ data: seed.rows ?? [], error: seed.error ?? null });
        },
    };
    return {
        rows,
        selects,
        serviceClient: {
            from: (t: string) => ({
                insert: (row: any) => (rows.push({ table: t, ...row }), Promise.resolve({ error: null })),
                select: (cols: string) => (selects.push(['select', t, cols]), chain),
            }),
        },
    };
}

let now = 1_700_000_000_000;
const clock = () => now;
let realFetch: any;
let errSpy: jest.SpyInstance;

function setup(extraEnv: Env = {}) {
    const env = envOf(extraEnv);
    __setOpenAiFallbackEnvForTests(env);
    return __resetGeminiBreakerForTests(env, clock);
}

const tel = (db: ReturnType<typeof fakeDb>, extra: Record<string, unknown> = {}) => ({
    serviceClient: db.serviceClient,
    userId: 'u1',
    action: 'atlas_chat',
    ...extra,
});

beforeEach(() => {
    now = 1_700_000_000_000;
    realFetch = (global as any).fetch;
    errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
    (global as any).fetch = realFetch;
    __setOpenAiFallbackEnvForTests(null);
    __resetGeminiBreakerForTests();
    jest.restoreAllMocks();
    void errSpy;
});

describe('classifying a failure', () => {
    it('billing and key failures are account-level; 429, 5xx and dropped connections are transient', () => {
        expect(classifyProviderDown(httpError(402))).toEqual({ kind: 'account', reason: 'billing' });
        const billing403 = httpError(403, 'Forbidden');
        billing403.message += ': There are issues with your billing account, please resolve / pay your outstanding balance for project: projects/1';
        expect(classifyProviderDown(billing403)).toEqual({ kind: 'account', reason: 'key' });
        const badKey403 = httpError(403, 'Forbidden');
        badKey403.message += ': API key not valid. Please pass a valid API key. API_KEY_INVALID';
        expect(classifyProviderDown(badKey403)).toEqual({ kind: 'account', reason: 'key' });
        expect(classifyProviderDown(httpError(401))).toEqual({ kind: 'account', reason: 'key' });
        expect(classifyProviderDown(httpError(429))).toEqual({ kind: 'transient', reason: 'rate_limit' });
        expect(classifyProviderDown(httpError(503))).toEqual({ kind: 'transient', reason: 'server' });
    });

    it('a 403 for one model or feature is not an account failure', () => {
        const modelOnly = httpError(403, 'Forbidden');
        modelOnly.message += ': Permission denied on resource (or it may not exist) for model gemini-9-preview';
        expect(classifyProviderDown(modelOnly)).toBeNull();
    });

    it('a 400, a timeout and a safety block say nothing about the account', () => {
        expect(classifyProviderDown(httpError(400))).toBeNull();
        expect(classifyProviderDown(new TimeoutError('x', 1000))).toBeNull();
        expect(classifyProviderDown(new Error('Candidate was blocked due to SAFETY'))).toBeNull();
    });

    it('cool-downs default to 300 s / 30 s and read the env', () => {
        expect(cooldownMs('account', () => undefined)).toBe(DEFAULT_ACCOUNT_COOLDOWN_SECS * 1000);
        expect(cooldownMs('transient', () => undefined)).toBe(DEFAULT_TRANSIENT_COOLDOWN_SECS * 1000);
        expect(cooldownMs('account', (n) => (n === 'AI_PROVIDER_COOLDOWN_SECS' ? '120' : undefined))).toBe(120_000);
        expect(cooldownMs('account', (n) => (n === 'AI_PROVIDER_COOLDOWN_SECS' ? 'junk' : undefined))).toBe(300_000);
    });
});

describe('an account failure opens the switch', () => {
    it('the next call skips Gemini, runs on OpenAI and writes one openai row marked provider_skipped', async () => {
        setup();
        const g = geminiClient();
        g.set(async () => {
            throw httpError(402, 'Payment Required');
        });
        const f = openAiFetch();
        (global as any).fetch = f.fn;
        const db = fakeDb();

        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect(g.calls).toHaveLength(1);
        expect(db.rows.map((r) => [r.provider, r.ok])).toEqual([['gemini', false], ['openai', true]]);
        // The failed Gemini row says why, so other instances can read it.
        expect(db.rows[0].meta).toMatchObject({ provider_failure: 'billing' });

        db.rows.length = 0;
        const res = await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect((res.response as any).text()).toBe('from openai');
        expect(g.calls).toHaveLength(1); // Gemini not called again
        expect(db.rows).toHaveLength(1);
        expect(db.rows[0]).toMatchObject({ provider: 'openai', ok: true, fallback_used: true });
        expect(db.rows[0].meta).toMatchObject({ retried_from: 'gemini-2.5-flash', retry_reason: 'provider_skipped:billing' });
    });

    it('after the cool-down exactly one call probes Gemini while the others keep skipping', async () => {
        setup();
        const g = geminiClient();
        g.set(async () => {
            throw httpError(402);
        });
        (global as any).fetch = openAiFetch().fn;
        const db = fakeDb();
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect(g.calls).toHaveLength(1);

        now += DEFAULT_ACCOUNT_COOLDOWN_SECS * 1000 + 1;
        let release!: () => void;
        g.set(() => new Promise((resolve) => {
            release = () => resolve(geminiOk());
        }));
        const probe = generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        // Let the probe reach Gemini before the second call routes.
        await new Promise((r) => setImmediate(r));
        const other = await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect((other.response as any).text()).toBe('from openai');
        expect(g.calls).toHaveLength(2); // only the probe reached Gemini

        release();
        expect(((await probe).response as any).text()).toBe('from gemini');
        g.set(async () => geminiOk());

        // The probe succeeded: the switch is closed and calls go to Gemini.
        const after = await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect((after.response as any).text()).toBe('from gemini');
        expect(g.calls).toHaveLength(3);
    });

    it('a probe that fails again reopens the switch for another full cool-down', async () => {
        setup();
        const g = geminiClient();
        g.set(async () => {
            throw httpError(402);
        });
        (global as any).fetch = openAiFetch().fn;
        const db = fakeDb();
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        now += DEFAULT_ACCOUNT_COOLDOWN_SECS * 1000 + 1;
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db)); // probe, fails, OpenAI answers
        expect(g.calls).toHaveLength(2);
        now += DEFAULT_ACCOUNT_COOLDOWN_SECS * 1000 - 1000;
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect(g.calls).toHaveLength(2); // still skipping
    });

    it('never reroutes a Gemini-only call (grounding): it still goes to Gemini and fails with its error', async () => {
        setup();
        const g = geminiClient();
        const err = httpError(402);
        g.set(async () => {
            throw err;
        });
        const f = openAiFetch();
        (global as any).fetch = f.fn;
        const db = fakeDb();
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db)); // opens
        const fetchesBefore = f.fn.mock.calls.length;
        await expect(
            generateWithModelFallback(g.client as any, 'gemini-2.5-flash', { tools: [{ googleSearch: {} }] }, run, tel(db, { action: 'tax_chat' })),
        ).rejects.toBe(err);
        expect(g.calls).toHaveLength(2);
        expect(f.fn.mock.calls.length).toBe(fetchesBefore);
    });

    it('the kill switch still works: with AI_FALLBACK_OPENAI=off nothing is skipped', async () => {
        setup({ AI_FALLBACK_OPENAI: 'off' });
        const g = geminiClient();
        const err = httpError(402);
        g.set(async () => {
            throw err;
        });
        const f = openAiFetch();
        (global as any).fetch = f.fn;
        const db = fakeDb();
        await expect(generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db))).rejects.toBe(err);
        await expect(generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db))).rejects.toBe(err);
        expect(g.calls).toHaveLength(2);
        expect(f.fn).not.toHaveBeenCalled();
    });

    it('a cool-down of 0 turns skipping off', async () => {
        setup({ AI_PROVIDER_COOLDOWN_SECS: '0' });
        const g = geminiClient();
        g.set(async () => {
            throw httpError(402);
        });
        (global as any).fetch = openAiFetch().fn;
        const db = fakeDb();
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect(g.calls).toHaveLength(2);
    });

    it('if OpenAI fails while skipping, the call tries Gemini, and a Gemini answer closes the switch', async () => {
        setup();
        const g = geminiClient();
        g.set(async () => {
            throw httpError(402);
        });
        let openAiDown = false;
        (global as any).fetch = openAiFetch(() => (openAiDown ? { status: 503, body: { error: { message: 'down' } } } : { body: completion() })).fn;
        const db = fakeDb();
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db)); // opens
        openAiDown = true;
        g.set(async () => geminiOk());
        const res = await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect((res.response as any).text()).toBe('from gemini');
        openAiDown = false;
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect(g.calls).toHaveLength(3); // closed: back on Gemini
    });

    it('does not run the same request on OpenAI twice when both providers are down', async () => {
        setup();
        const g = geminiClient();
        const err = httpError(402);
        g.set(async () => {
            throw err;
        });
        let down = false;
        const f = openAiFetch(() => (down ? { status: 503, body: {} } : { body: completion() }));
        (global as any).fetch = f.fn;
        const db = fakeDb();
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db)); // opens
        down = true;
        const before = f.fn.mock.calls.length;
        await expect(generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db))).rejects.toBe(err);
        expect(f.fn.mock.calls.length - before).toBe(1);
    });

    it('a request OpenAI cannot represent (audio) goes to Gemini and writes no openai row', async () => {
        setup();
        const g = geminiClient();
        g.set(async () => {
            throw httpError(402);
        });
        (global as any).fetch = openAiFetch().fn;
        const db = fakeDb();
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db)); // opens
        db.rows.length = 0;
        g.set(async () => geminiOk());
        const audioRun = (model: any) =>
            model.generateContent({ contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'audio/wav', data: 'AAAA' } }] }] });
        const res = await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, audioRun as any, tel(db));
        expect((res.response as any).text()).toBe('from gemini');
        expect(db.rows.map((r) => r.provider)).toEqual(['gemini']);
    });
});

describe('a feature-specific 403', () => {
    it('falls over for that request but does not move other calls off Gemini, or label the row', async () => {
        setup();
        const g = geminiClient();
        const forbidden = httpError(403, 'Forbidden');
        forbidden.message += ': The caller does not have permission for this model';
        g.set(async () => {
            throw forbidden;
        });
        (global as any).fetch = openAiFetch().fn;
        const db = fakeDb();
        const res = await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect((res.response as any).text()).toBe('from openai');
        expect(db.rows[0].meta?.provider_failure).toBeUndefined();
        g.set(async () => geminiOk());
        const next = await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect((next.response as any).text()).toBe('from gemini');
        expect(g.calls).toHaveLength(2);
    });
});

describe('budgets', () => {
    it('after a slow failed OpenAI attempt, Gemini only gets what is left of the overall budget', async () => {
        setup();
        const g = geminiClient();
        g.set(async () => {
            throw httpError(402);
        });
        let slowFail = false;
        (global as any).fetch = jest.fn(async (_url: string, _init: any) => {
            if (!slowFail) return { ok: true, status: 200, statusText: 'OK', json: async () => completion() } as any;
            await new Promise((r) => setTimeout(r, 1_500));
            return { ok: false, status: 503, statusText: 'Down', json: async () => ({}) } as any;
        });
        const db = fakeDb();
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db)); // opens
        slowFail = true;
        g.set(async () => geminiOk());
        g.client.getGenerativeModel.mockClear();
        const res = await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db), true, {
            budget: { attemptMs: 10_000, totalMs: 4_000 },
        });
        expect((res.response as any).text()).toBe('from gemini');
        const geminiTimeout = (g.client.getGenerativeModel.mock.calls[0] as any[])[1].timeout;
        // ~2.5 s left (+250 ms abort grace), not the 4 s first-attempt deadline.
        expect(geminiTimeout).toBeLessThan(3_000);
    });
});

describe('transient failures', () => {
    it('a 503 opens the switch for the short cool-down only', async () => {
        setup();
        const g = geminiClient();
        g.set(async () => {
            throw httpError(503, 'Service Unavailable');
        });
        (global as any).fetch = openAiFetch().fn;
        const db = fakeDb();
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect(g.calls).toHaveLength(1);
        const skipped = db.rows[db.rows.length - 1];
        expect(skipped.meta).toMatchObject({ retry_reason: 'provider_skipped:server' });
        now += DEFAULT_TRANSIENT_COOLDOWN_SECS * 1000 + 1;
        g.set(async () => geminiOk());
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect(g.calls).toHaveLength(2);
    });

    it('a 400 from Gemini closes an open switch (the account answered)', async () => {
        setup();
        const g = geminiClient();
        g.set(async () => {
            throw httpError(402);
        });
        (global as any).fetch = openAiFetch().fn;
        const db = fakeDb();
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        now += DEFAULT_ACCOUNT_COOLDOWN_SECS * 1000 + 1;
        const bad = httpError(400, 'Bad Request');
        g.set(async () => {
            throw bad;
        });
        await expect(generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db))).rejects.toBe(bad);
        g.set(async () => geminiOk());
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect(g.calls).toHaveLength(3);
    });
});

describe('a new instance learns about an outage from ai_calls', () => {
    const iso = (ms: number) => new Date(ms).toISOString();

    it('skips Gemini from its first call when the newest Gemini row is a billing failure inside the cool-down', async () => {
        setup();
        const g = geminiClient();
        (global as any).fetch = openAiFetch().fn;
        const db = fakeDb({ rows: [{ created_at: iso(now - 60_000), ok: false, meta: { provider_failure: 'billing' } }] });
        const res = await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect((res.response as any).text()).toBe('from openai');
        expect(g.calls).toHaveLength(0);
        expect(db.selects).toEqual(expect.arrayContaining([
            ['select', 'ai_calls', 'created_at, ok, meta'],
            ['eq', 'provider', 'gemini'],
            ['limit', 1],
        ]));
        // The seed ran once; the window is measured back from now.
        const gte = db.selects.find((s) => s[0] === 'gte');
        expect(gte).toEqual(['gte', 'created_at', iso(now - DEFAULT_ACCOUNT_COOLDOWN_SECS * 1000)]);
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect(db.selects.filter((s) => s[0] === 'select')).toHaveLength(1);
    });

    it.each([
        ['a success', { ok: true, meta: {} }],
        ['a failure with no provider_failure (written before this change)', { ok: false, meta: null }],
        ['a transient failure', { ok: false, meta: { provider_failure: 'server' } }],
    ])('stays closed when the newest row is %s', async (_label, row) => {
        setup();
        const g = geminiClient();
        (global as any).fetch = openAiFetch().fn;
        const db = fakeDb({ rows: [{ created_at: iso(now - 60_000), ...row }] });
        await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect(g.calls).toHaveLength(1);
    });

    it('stays closed and still answers when the seed query errors or throws', async () => {
        for (const seed of [{ error: { message: 'nope' } }, { throws: true }]) {
            setup();
            const g = geminiClient();
            const db = fakeDb(seed);
            const res = await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
            expect((res.response as any).text()).toBe('from gemini');
        }
    });

    it('a hung seed query delays the first call by at most SEED_TIMEOUT_MS', async () => {
        setup();
        const g = geminiClient();
        const db = fakeDb({ hang: true });
        const started = Date.now();
        const res = await generateWithModelFallback(g.client as any, 'gemini-2.5-flash', {}, run, tel(db));
        expect((res.response as any).text()).toBe('from gemini');
        expect(Date.now() - started).toBeLessThan(SEED_TIMEOUT_MS + 300);
    });

    it('does not seed (or skip) for calls that are not on the Gemini client', async () => {
        setup();
        const g = geminiClient();
        const db = fakeDb({ rows: [{ created_at: iso(now - 60_000), ok: false, meta: { provider_failure: 'billing' } }] });
        await generateWithModelFallback(g.client as any, 'qwen', {}, run, tel(db, { provider: 'groq' }));
        expect(g.calls).toHaveLength(1);
        expect(db.selects).toHaveLength(0);
    });
});
