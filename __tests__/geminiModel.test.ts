/**
 * The model layer: which id each surface runs on, and a generationConfig the
 * model accepts. Every "rejects" row below is a 400 Google returned when
 * probed live on 2026-09-23 through the proxy's own SDK
 * (@google/generative-ai 0.24.1); every generationConfigFor() output at every
 * level on the nine models listed was then sent live and returned 200.
 */
import {
    DEFAULT_GEMINI_MODEL,
    FALLBACK_GEMINI_MODEL,
    FALLBACK_LITE_GEMINI_MODEL,
    GEMINI_CALL_BUDGETS,
    LITE_GEMINI_MODEL,
    MODEL_FAMILY_DEFAULTS,
    MODEL_FAMILY_ENV,
    effectiveThinkingLevel,
    fallbackModelFor,
    fallbackReasonFor,
    generationConfigFor,
    httpStatusOf,
    modelFor,
    modelGeneration,
    supportsJsonWithTools,
    supportsThinkingBudget,
    thinkingConfigFor,
    type ModelFamily,
    type ThinkingLevel,
} from '../supabase/functions/_shared/geminiModel';
import { MIN_RETRY_MS } from '../supabase/functions/_shared/geminiCall';
import { TimeoutError } from '../supabase/functions/_shared/withTimeout';

const LEVELS: ThinkingLevel[] = ['minimal', 'low', 'medium', 'high'];
const PROBED = [
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-2.5-flash',
    'gemini-3.5-flash',
    'gemini-3.6-flash',
    'gemini-3.7-flash',
    'gemini-3.1-flash-lite',
    'gemini-flash-latest',
    'gemini-flash-lite-latest',
];

/** Config fragments Google rejected with 400 (live probe, 2026-09-23). */
const REJECTED: { model: string; thinkingConfig: Record<string, unknown> }[] = [
    { model: 'gemini-3.5-flash-lite', thinkingConfig: { thinkingBudget: 0 } },
    { model: 'gemini-flash-lite-latest', thinkingConfig: { thinkingBudget: 0 } },
    { model: 'gemini-3.8-flash', thinkingConfig: { thinkingLevel: 'minimal' } },
    { model: 'gemini-3.7-flash', thinkingConfig: { thinkingLevel: 'minimal' } },
    { model: 'gemini-flash-latest', thinkingConfig: { thinkingLevel: 'minimal' } },
    ...LEVELS.map((l) => ({ model: 'gemini-2.5-flash', thinkingConfig: { thinkingLevel: l } })),
];

describe('modelFor', () => {
    const families = Object.keys(MODEL_FAMILY_ENV) as ModelFamily[];

    it('defaults from the eval: atlas on 3.8-flash, whisper on 3.5-flash-lite, every other family unchanged', () => {
        expect(MODEL_FAMILY_DEFAULTS).toEqual({
            atlas: 'gemini-3.8-flash',
            whisper: 'gemini-3.5-flash-lite',
            lite: LITE_GEMINI_MODEL,
            vision: DEFAULT_GEMINI_MODEL,
            hard: DEFAULT_GEMINI_MODEL,
        });
        for (const f of families) {
            expect(modelFor(f)).toBe(MODEL_FAMILY_DEFAULTS[f]);
            expect(modelFor(f, {})).toBe(MODEL_FAMILY_DEFAULTS[f]);
            expect(modelFor(f, null)).toBe(MODEL_FAMILY_DEFAULTS[f]);
        }
    });

    it("atlas runs at thinking 'low' and retries on 3.5-flash-lite at 'minimal'; whisper runs at 'minimal'", () => {
        // Call sites ask for 'minimal'; each model gets the least it accepts.
        const atlas = modelFor('atlas');
        expect(generationConfigFor(atlas, { thinking: 'minimal' }).thinkingConfig).toEqual({ thinkingLevel: 'low' });
        const atlasFallback = fallbackModelFor(atlas);
        expect(atlasFallback).toBe('gemini-3.5-flash-lite');
        expect(generationConfigFor(atlasFallback as string, { thinking: 'minimal' }).thinkingConfig).toEqual({ thinkingLevel: 'minimal' });
        expect(generationConfigFor(modelFor('whisper'), { thinking: 'minimal' }).thinkingConfig).toEqual({ thinkingLevel: 'minimal' });
        // Neither default sends temperature (3.x).
        expect(generationConfigFor(atlas, { thinking: 'minimal', temperature: 0.4 })).not.toHaveProperty('temperature');
    });

    it('a secret still overrides the new defaults, including a rollback to 2.5-flash with thinking off', () => {
        const env = { ATLAS_GEMINI_MODEL: 'gemini-2.5-flash', WHISPER_GEMINI_MODEL: 'gemini-2.5-flash' };
        expect(modelFor('atlas', env)).toBe('gemini-2.5-flash');
        expect(modelFor('whisper', env)).toBe('gemini-2.5-flash');
        expect(generationConfigFor(modelFor('atlas', env), { thinking: 'minimal' }).thinkingConfig).toEqual({ thinkingBudget: 0 });
    });

    it('reads the family secret from a plain map or a Deno.env-style getter', () => {
        expect(modelFor('atlas', { ATLAS_GEMINI_MODEL: 'gemini-3.5-flash-lite' })).toBe('gemini-3.5-flash-lite');
        const denoEnv = { get: (k: string) => (k === 'WHISPER_GEMINI_MODEL' ? 'gemini-3.8-flash' : undefined) };
        expect(modelFor('whisper', denoEnv)).toBe('gemini-3.8-flash');
        expect(modelFor('atlas', denoEnv)).toBe(MODEL_FAMILY_DEFAULTS.atlas);
    });

    it('each family reads only its own secret', () => {
        const env = { ATLAS_GEMINI_MODEL: 'gemini-3.5-flash-lite' };
        expect(modelFor('atlas', env)).toBe('gemini-3.5-flash-lite');
        for (const f of families.filter((x) => x !== 'atlas')) expect(modelFor(f, env)).toBe(MODEL_FAMILY_DEFAULTS[f]);
    });

    it('normalises case, whitespace and a models/ prefix', () => {
        expect(modelFor('atlas', { ATLAS_GEMINI_MODEL: '  models/Gemini-3.5-Flash-Lite \n' })).toBe('gemini-3.5-flash-lite');
    });

    it('ignores a blank or malformed secret instead of sending a guaranteed 404', () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        for (const bad of ['', '   ', 'gpt-5', 'gemini 3.8 flash', 'gemini-3.8-flash; drop', 'claude-sonnet-5']) {
            expect(modelFor('atlas', { ATLAS_GEMINI_MODEL: bad })).toBe(MODEL_FAMILY_DEFAULTS.atlas);
        }
        warn.mockRestore();
    });

    it('falls back to the default when the env getter throws (no --allow-env)', () => {
        const env = {
            get: () => {
                throw new Error('PermissionDenied');
            },
        };
        expect(modelFor('hard', env)).toBe(DEFAULT_GEMINI_MODEL);
    });
});

describe('modelGeneration', () => {
    it.each([
        ['gemini-2.5-flash', 2],
        ['gemini-2.5-pro', 2],
        ['gemini-3.5-flash-lite', 3],
        ['gemini-3.8-flash', 3],
        ['gemini-3-flash-preview', 3],
        ['gemini-flash-latest', 3],
        ['gemini-flash-lite-latest', 3],
        ['gemini-2.0-flash', null],
        ['gemini-exp-1206', null],
        ['text-bison', null],
    ] as const)('%s → %s', (id, gen) => {
        expect(modelGeneration(id)).toBe(gen);
    });

    it('only Gemini 3 takes JSON mode and function tools in one call (2.5 → 400)', () => {
        expect(supportsJsonWithTools('gemini-3.5-flash-lite')).toBe(true);
        expect(supportsJsonWithTools('gemini-3.8-flash')).toBe(true);
        expect(supportsJsonWithTools('gemini-2.5-flash')).toBe(false);
    });
});

describe('thinkingConfigFor', () => {
    it('the pinned defaults from the task and the audit', () => {
        expect(thinkingConfigFor('gemini-2.5-flash')).toEqual({ thinkingBudget: 0 });
        expect(thinkingConfigFor('gemini-3.5-flash-lite')).toEqual({ thinkingLevel: 'minimal' });
        expect(thinkingConfigFor('gemini-3.8-flash')).toEqual({ thinkingLevel: 'low' });
        expect(thinkingConfigFor('gemini-3.7-flash')).toEqual({ thinkingLevel: 'low' });
        expect(thinkingConfigFor('gemini-3.6-flash')).toEqual({ thinkingLevel: 'minimal' });
        expect(thinkingConfigFor('gemini-3.5-flash')).toEqual({ thinkingLevel: 'minimal' });
        expect(thinkingConfigFor('gemini-3.1-flash-lite')).toEqual({ thinkingLevel: 'minimal' });
    });

    it('rolling aliases get low: accepted by every 3.x model, whatever the alias moves to', () => {
        expect(thinkingConfigFor('gemini-flash-latest')).toEqual({ thinkingLevel: 'low' });
        expect(thinkingConfigFor('gemini-flash-lite-latest')).toEqual({ thinkingLevel: 'low' });
        expect(thinkingConfigFor('gemini-3.9-flash')).toEqual({ thinkingLevel: 'low' });
    });

    it('a requested level is raised to the model floor, never lowered', () => {
        expect(effectiveThinkingLevel('gemini-3.8-flash', 'minimal')).toBe('low');
        expect(effectiveThinkingLevel('gemini-3.8-flash', 'high')).toBe('high');
        expect(effectiveThinkingLevel('gemini-3.5-flash-lite', 'medium')).toBe('medium');
    });

    it('the longest matching id wins, so a lite preview is not treated as flash', () => {
        expect(thinkingConfigFor('gemini-3.5-flash-lite-preview-09-2026')).toEqual({ thinkingLevel: 'minimal' });
        expect(thinkingConfigFor('gemini-3.7-flash-preview')).toEqual({ thinkingLevel: 'low' });
    });

    it('2.5 maps levels to budgets; 2.5 Pro cannot switch thinking off', () => {
        expect(LEVELS.map((l) => thinkingConfigFor('gemini-2.5-flash', l))).toEqual([
            { thinkingBudget: 0 },
            { thinkingBudget: 1024 },
            { thinkingBudget: 8192 },
            { thinkingBudget: -1 },
        ]);
        expect(thinkingConfigFor('gemini-2.5-pro')).toEqual({ thinkingBudget: 128 });
    });

    it('an unknown id gets nothing (the model default) rather than a guess', () => {
        expect(thinkingConfigFor('gemini-2.0-flash')).toBeNull();
        expect(thinkingConfigFor('gemini-exp-1206', 'high')).toBeNull();
    });

    it('never produces a config Google rejected in the live probe', () => {
        for (const model of PROBED) {
            for (const level of LEVELS) {
                const cfg = thinkingConfigFor(model, level);
                for (const bad of REJECTED.filter((r) => r.model === model)) {
                    expect(cfg).not.toEqual(bad.thinkingConfig);
                }
            }
        }
    });
});

describe('generationConfigFor', () => {
    it('2.5 at the default level is exactly the legacy config: budget 0, temperature kept, same cap', () => {
        expect(generationConfigFor('gemini-2.5-flash', { temperature: 0.4, maxOutputTokens: 512, responseMimeType: 'application/json' })).toEqual({
            temperature: 0.4,
            maxOutputTokens: 512,
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingBudget: 0 },
        });
    });

    it('drops temperature, topP and topK on 3.x', () => {
        for (const model of ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-flash-latest']) {
            const cfg = generationConfigFor(model, { temperature: 0.1, topP: 0.9, topK: 40 });
            expect(cfg).not.toHaveProperty('temperature');
            expect(cfg).not.toHaveProperty('topP');
            expect(cfg).not.toHaveProperty('topK');
        }
    });

    it('replaces a caller-supplied thinkingConfig with the model-aware one', () => {
        const cfg = generationConfigFor('gemini-3.5-flash-lite', { thinkingConfig: { thinkingBudget: 0 } });
        expect(cfg.thinkingConfig).toEqual({ thinkingLevel: 'minimal' });
    });

    it('adds thinking headroom to maxOutputTokens on 3.x, capped at the model ceiling', () => {
        expect(generationConfigFor('gemini-3.5-flash-lite', { maxOutputTokens: 64 }).maxOutputTokens).toBe(576);
        expect(generationConfigFor('gemini-3.8-flash', { maxOutputTokens: 64 }).maxOutputTokens).toBe(4160);
        expect(generationConfigFor('gemini-3.8-flash', { maxOutputTokens: 60_000, thinking: 'high' }).maxOutputTokens).toBe(65_536);
        expect(generationConfigFor('gemini-2.5-flash', { maxOutputTokens: 64, thinking: 'low' }).maxOutputTokens).toBe(1088);
        expect(generationConfigFor('gemini-3.8-flash', {})).not.toHaveProperty('maxOutputTokens');
    });

    it('drops JSON mode alongside tools only where the model rejects it (2.5)', () => {
        const opts = { responseMimeType: 'application/json', responseSchema: { type: 'OBJECT' }, withTools: true };
        const on25 = generationConfigFor('gemini-2.5-flash', opts);
        expect(on25).not.toHaveProperty('responseMimeType');
        expect(on25).not.toHaveProperty('responseSchema');
        const on3 = generationConfigFor('gemini-3.8-flash', opts);
        expect(on3.responseMimeType).toBe('application/json');
        expect(on3.responseSchema).toEqual({ type: 'OBJECT' });
        expect(on3).not.toHaveProperty('withTools');
        expect(on3).not.toHaveProperty('thinking');
    });

    it('passes other generationConfig fields through untouched', () => {
        const cfg = generationConfigFor('gemini-3.8-flash', { candidateCount: 1, stopSequences: ['END'] });
        expect(cfg).toMatchObject({ candidateCount: 1, stopSequences: ['END'] });
    });

    it('never emits a rejected thinking config on any probed model at any level', () => {
        for (const model of PROBED) {
            for (const level of LEVELS) {
                const cfg = generationConfigFor(model, { thinking: level, temperature: 0.4, maxOutputTokens: 64 });
                for (const bad of REJECTED.filter((r) => r.model === model)) {
                    expect(cfg.thinkingConfig).not.toEqual(bad.thinkingConfig);
                }
            }
        }
    });
});

describe('legacy helpers keep their contract', () => {
    it('supportsThinkingBudget is still "not lite"', () => {
        expect(supportsThinkingBudget(DEFAULT_GEMINI_MODEL)).toBe(true);
        expect(supportsThinkingBudget(LITE_GEMINI_MODEL)).toBe(false);
        expect(supportsThinkingBudget(FALLBACK_LITE_GEMINI_MODEL)).toBe(false);
    });

    it("today's primaries fall back exactly as before", () => {
        expect(fallbackModelFor(DEFAULT_GEMINI_MODEL)).toBe(FALLBACK_GEMINI_MODEL);
        expect(fallbackModelFor(LITE_GEMINI_MODEL)).toBe(FALLBACK_LITE_GEMINI_MODEL);
    });

    it('the retry model is always a different id', () => {
        for (const id of [...PROBED, 'gemini-3.9-flash', 'gemini-2.0-flash']) {
            const fb = fallbackModelFor(id);
            expect(fb).not.toBe(id);
            expect(fb).toBeTruthy();
        }
    });

    it('a pinned 3.x flash does not fall back to the flash alias (it resolves to 3.8 flash itself)', () => {
        expect(fallbackModelFor('gemini-3.8-flash')).toBe(FALLBACK_LITE_GEMINI_MODEL);
        expect(fallbackModelFor('gemini-3.5-flash-lite')).toBe(FALLBACK_GEMINI_MODEL);
    });
});

describe('fallbackReasonFor', () => {
    const sdkError = (status: number, text: string, body = '') =>
        Object.assign(
            new Error(
                `[GoogleGenerativeAI Error]: Error fetching from https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent: [${status} ${text}] ${body}`,
            ),
            { status },
        );

    it('retries transient failures and retired ids', () => {
        expect(fallbackReasonFor(new TimeoutError('atlas_chat', 12_000))).toBe('timeout');
        expect(fallbackReasonFor(Object.assign(new Error('x'), { name: 'AbortError' }))).toBe('timeout');
        expect(fallbackReasonFor(new Error('[GoogleGenerativeAI Error]: Request aborted when fetching https://x: This operation was aborted'))).toBe('timeout');
        expect(fallbackReasonFor(sdkError(429, 'Too Many Requests', 'Resource has been exhausted'))).toBe('rate_limit');
        expect(fallbackReasonFor(sdkError(503, 'Service Unavailable', 'The model is overloaded.'))).toBe('server');
        expect(fallbackReasonFor(sdkError(500, 'Internal Server Error'))).toBe('server');
        expect(fallbackReasonFor(sdkError(404, 'Not Found', 'models/gemini-2.5-flash is not found'))).toBe('model_unavailable');
        expect(fallbackReasonFor(sdkError(403, 'Forbidden', 'model access restricted'))).toBe('model_unavailable');
        expect(fallbackReasonFor(new Error('This model is no longer available to new users'))).toBe('model_unavailable');
        expect(fallbackReasonFor(new Error('RESOURCE_EXHAUSTED: quota'))).toBe('rate_limit');
        expect(fallbackReasonFor(new Error('Error fetching from https://x: fetch failed'))).toBe('network');
        expect(fallbackReasonFor(new Error('read ECONNRESET'))).toBe('network');
    });

    it('does not retry a 400: the same request would be rejected again', () => {
        expect(fallbackReasonFor(sdkError(400, 'Bad Request', 'Thinking level MINIMAL is not supported for this model.'))).toBeNull();
        // A 400 whose text happens to say "not found" is still the caller's config.
        expect(fallbackReasonFor(sdkError(400, 'Bad Request', 'Function propose_x not found in tools'))).toBeNull();
        expect(fallbackReasonFor(new Error('Candidate was blocked due to SAFETY'))).toBeNull();
        expect(fallbackReasonFor(new SyntaxError('Unexpected token < in JSON'))).toBeNull();
    });

    it('httpStatusOf reads .status, else the bracketed status in the message', () => {
        expect(httpStatusOf({ status: 503 })).toBe(503);
        expect(httpStatusOf(new Error('x: [429 Too Many Requests] y'))).toBe(429);
        expect(httpStatusOf(new Error('chat timed out after 25000ms'))).toBeNull();
        expect(httpStatusOf(null)).toBeNull();
    });
});

describe('GEMINI_CALL_BUDGETS fit the client races with a retry inside them', () => {
    // client-contract.md §1.4: Whisper 15 s, Solon voice 20 s, Atlas text 30 s.
    const races = { whisper: 15_000, voice: 20_000, text: 30_000 } as const;
    it.each(Object.keys(races) as (keyof typeof races)[])('%s', (surface) => {
        const b = GEMINI_CALL_BUDGETS[surface];
        expect(b.totalMs).toBeLessThan(races[surface]);
        // Room for the network hop and auth after the model gives up.
        expect(races[surface] - b.totalMs).toBeGreaterThanOrEqual(3_000);
        // A full first attempt still leaves a usable retry.
        expect(b.totalMs - b.attemptMs).toBeGreaterThanOrEqual(MIN_RETRY_MS);
        expect(b.attemptMs).toBeLessThanOrEqual(b.totalMs);
    });
});
