/**
 * A Gemini safety block on a Solon "Roast me" reply must not become an error
 * bubble. Gemini's harassment filter (BLOCK_ONLY_HIGH) blocked ~5% of roast
 * replies on an early prompt draft (0 of 105 on the final one, but it can
 * happen). The block surfaces at response.text() as a GeminiRestResponseError,
 * after the model attempt returned, so generateWithModelFallback never sees it
 * and fallbackReasonFor would not retry it anyway.
 *
 * The decision is two pure helpers (isGeminiSafetyBlock in geminiRest.ts,
 * shouldRetryBlockedRoast in atlasReplyRetry.ts); the last block pins how
 * gemini-proxy/index.ts uses them, since that handler cannot be run from jest.
 */
import fs from 'fs';
import path from 'path';
import {
    GeminiRestClient,
    GeminiRestError,
    GeminiRestResponseError,
    isGeminiSafetyBlock,
    type FetchLike,
} from '../supabase/functions/_shared/geminiRest';
import { shouldRetryBlockedRoast } from '../supabase/functions/_shared/atlasReplyRetry';
import { solonToneFor } from '../supabase/functions/_shared/conversationStyle';
import { buildAtlasRequest, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { MIN_RETRY_MS } from '../supabase/functions/_shared/geminiCall';
import { TimeoutError } from '../supabase/functions/_shared/withTimeout';

const BLOCKS = [
    new GeminiRestResponseError('Candidate was blocked due to SAFETY', {}),
    new GeminiRestResponseError('Candidate was blocked due to PROHIBITED_CONTENT', {}),
    new GeminiRestResponseError('Candidate was blocked due to BLOCKLIST', {}),
    new GeminiRestResponseError('Candidate was blocked due to SPII', {}),
    new GeminiRestResponseError('Text not available. Response was blocked due to SAFETY', {}),
    new GeminiRestResponseError('Response was blocked', {}),
    // The deprecated SDK's own wording.
    new Error('[GoogleGenerativeAI Error]: Candidate was blocked due to SAFETY'),
];

const NOT_BLOCKS: [string, unknown][] = [
    ['a timeout', new TimeoutError('gemini gemini-3.8-flash', 12_000)],
    ['an abort', Object.assign(new Error('The operation was aborted'), { name: 'AbortError' })],
    ['a 503', new GeminiRestError('Error fetching from https://x: [503 Service Unavailable] overloaded', 503, 'Service Unavailable')],
    ['a 429', new GeminiRestError('Error fetching from https://x: [429 Too Many Requests] quota', 429, 'Too Many Requests')],
    ['a 400 that mentions blocking', new GeminiRestError('Error fetching from https://x: [400 Bad Request] Response was blocked', 400, 'Bad Request')],
    ['a dropped connection', new GeminiRestError('Error fetching from https://x: fetch failed', null)],
    ['a JSON parse error', new SyntaxError('Unexpected token < in JSON at position 0')],
    ['a RECITATION stop', new GeminiRestResponseError('Candidate was blocked due to RECITATION', {})],
    ['a LANGUAGE stop', new GeminiRestResponseError('Candidate was blocked due to LANGUAGE', {})],
    ['a plain string', 'boom'],
    ['null', null],
    ['undefined', undefined],
];

describe('isGeminiSafetyBlock', () => {
    it.each(BLOCKS.map((e) => [e.message, e] as const))('is true for: %s', (_message, err) => {
        expect(isGeminiSafetyBlock(err)).toBe(true);
    });

    it.each(NOT_BLOCKS)('is false for %s', (_label, err) => {
        expect(isGeminiSafetyBlock(err)).toBe(false);
    });

    it('matches the error the REST client really throws for a blocked candidate', async () => {
        for (const finishReason of ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII']) {
            const fetchImpl: FetchLike = async () => ({
                ok: true,
                status: 200,
                statusText: 'OK',
                json: async () => ({ candidates: [{ finishReason, index: 0 }] }),
            }) as unknown as Response;
            const model = new GeminiRestClient('test-key-not-real', { fetch: fetchImpl }).getGenerativeModel({ model: 'gemini-3.8-flash' });
            const { response } = await model.startChat({ history: [] }).sendMessage('roast me');
            let thrown: unknown;
            try { response.text(); } catch (e) { thrown = e; }
            expect(thrown).toBeInstanceOf(GeminiRestResponseError);
            expect(isGeminiSafetyBlock(thrown)).toBe(true);
        }
    });

    it('does not treat the REST client\'s prompt-level block as anything but a block', async () => {
        const fetchImpl: FetchLike = async () => ({
            ok: true,
            status: 200,
            statusText: 'OK',
            json: async () => ({ promptFeedback: { blockReason: 'SAFETY' } }),
        }) as unknown as Response;
        const model = new GeminiRestClient('test-key-not-real', { fetch: fetchImpl }).getGenerativeModel({ model: 'gemini-3.8-flash' });
        const { response } = await model.generateContent('roast me');
        expect(() => response.text()).toThrow(GeminiRestResponseError);
        let thrown: unknown;
        try { response.text(); } catch (e) { thrown = e; }
        expect(isGeminiSafetyBlock(thrown)).toBe(true);
    });
});

describe('shouldRetryBlockedRoast', () => {
    const block = new GeminiRestResponseError('Candidate was blocked due to SAFETY', {});
    const base = { err: block, persona: 'solon', tone: 'roast', remainingMs: 12_000, minMs: 2 * MIN_RETRY_MS };

    it('retries a safety block on Solon + Roast me with the budget to finish', () => {
        expect(shouldRetryBlockedRoast(base)).toBe(true);
    });

    it('retries with exactly the minimum budget left, not with a millisecond less', () => {
        expect(shouldRetryBlockedRoast({ ...base, remainingMs: base.minMs })).toBe(true);
        expect(shouldRetryBlockedRoast({ ...base, remainingMs: base.minMs - 1 })).toBe(false);
        expect(shouldRetryBlockedRoast({ ...base, remainingMs: 0 })).toBe(false);
        expect(shouldRetryBlockedRoast({ ...base, remainingMs: -500 })).toBe(false);
    });

    it('never retries another persona', () => {
        for (const persona of ['atlas', 'simulator', '', null, undefined]) {
            expect(shouldRetryBlockedRoast({ ...base, persona })).toBe(false);
        }
    });

    it("never retries a tone other than Roast me — including the stored 'direct', which is the plain blunt voice", () => {
        for (const tone of ['direct', 'balanced', 'gentle', 'shouty', 'ROAST', '', null, undefined]) {
            expect(shouldRetryBlockedRoast({ ...base, tone })).toBe(false);
        }
    });

    it("keys on the Solon tone: only the stored 'roast' is retried", () => {
        const retries = (level: 'gentle' | 'balanced' | 'direct' | 'roast') => shouldRetryBlockedRoast({ ...base, tone: solonToneFor(level) });
        expect(retries('roast')).toBe(true);
        expect(retries('direct')).toBe(false);
        expect(retries('gentle')).toBe(false);
        expect(retries('balanced')).toBe(false);
    });

    it('never retries a failure that is not a content-filter block', () => {
        for (const [, err] of NOT_BLOCKS) {
            expect(shouldRetryBlockedRoast({ ...base, err })).toBe(false);
        }
    });
});

describe('Solon never takes the tool path', () => {
    // The retry lives in the handler's catch around BOTH paths, but Solon has no
    // tools (so no free nearby try to spend twice and no tool reply to salvage).
    // If that ever changes, the retry's assumptions need a second look.
    const fixtures = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/atlasPersonas.json'), 'utf8')) as {
        personas: { id: string; server_profile: Record<string, string | null>; context: Record<string, unknown> }[];
    };
    const uk = fixtures.personas.find((p) => p.id === 'uk_loan')!;
    const turn = (persona: 'atlas' | 'solon'): AtlasTurnInput => ({
        persona,
        voiceCall: false,
        userMessage: 'what can I cook with £20 this week',
        history: [],
        contextJSON: JSON.stringify(uk.context),
        exchangeRateNote: null,
        regionCode: 'GB',
        currencySymbol: '£',
        currencyCode: 'GBP',
        affordabilityEnabled: true,
        nearbyMode: 'no_location',
        hasLocation: false,
        halalOnly: false,
        roastMode: false,
        roastLevel: undefined,
        shoppingListAttached: false,
        shoppingContext: null,
        coachIntensity: 'roast',
        solonCharacter: 'solon',
        languageDirective: '',
        now: Date.parse('2026-09-29T12:00:00Z'),
    });

    it('takes the JSON path for the same UK food turn that puts Atlas on tools', () => {
        expect(buildAtlasRequest(turn('atlas')).path).toBe('tools');
        const solon = buildAtlasRequest(turn('solon'));
        expect(solon.path).toBe('json');
        expect(solon.tools).toBeUndefined();
    });

    it('rebuilding the same turn at balanced keeps the model, the path and the strict config shape', () => {
        const direct = buildAtlasRequest(turn('solon'), { model: 'gemini-3.8-flash' });
        // The retry rebuilds at 'balanced' (the stored 'roast' is replaced, not the flag flipped), so nothing roast-shaped
        // (including a tap-out quote) can survive it.
        const balanced = buildAtlasRequest({ ...turn('solon'), coachIntensity: 'balanced' }, { model: 'gemini-3.8-flash' });
        expect(direct.systemInstruction).toContain('COACHING STYLE — ROAST ME');
        expect(balanced.systemInstruction).not.toContain('ROAST ME');
        expect(balanced.model).toBe(direct.model);
        expect(balanced.path).toBe('json');
        expect(balanced.strictGenerationConfig.responseMimeType).toBe('application/json');
        // Only the voice changes: the roast block is gone from the softer prompt.
        expect(balanced.systemInstruction).not.toBe(direct.systemInstruction);
        expect(balanced.systemInstruction.length).toBeLessThan(direct.systemInstruction.length);
    });
});

describe('gemini-proxy atlas_chat uses the retry', () => {
    const source = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/gemini-proxy/index.ts'), 'utf8');
    const promptSource = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/_shared/atlasPrompt.ts'), 'utf8');

    /** The `{ … }` that opens at the first `{` at or after `from`, matched by depth (strings/comments skipped). */
    function blockFrom(src: string, from: number): string {
        expect(from).toBeGreaterThan(-1);
        const open = src.indexOf('{', from);
        expect(open).toBeGreaterThan(-1);
        let depth = 0;
        for (let i = open; i < src.length; i++) {
            const c = src[i];
            if (c === '/' && src[i + 1] === '/') {
                i = src.indexOf('\n', i);
                if (i === -1) break;
            } else if (c === '/' && src[i + 1] === '*') {
                i = src.indexOf('*/', i + 2) + 1;
            } else if (c === "'" || c === '"' || c === '`') {
                for (i++; i < src.length && src[i] !== c; i++) if (src[i] === '\\') i++;
            } else if (c === '{') {
                depth++;
            } else if (c === '}') {
                depth--;
                if (depth === 0) return src.slice(from, i + 1);
            }
        }
        throw new Error('unbalanced block');
    }

    const catchStart = source.indexOf('catch (modelError)');
    const catchBlock = blockFrom(source, catchStart);
    // The one balanced-voice turn, shared with the roast floor guard (roastFloorGuard.test.ts).
    const helperStart = source.indexOf('const answerInBalancedVoice = async');
    const helperBody = blockFrom(source, helperStart);
    const guardStart = catchBlock.indexOf('if (shouldRetryBlockedRoast({');
    // The `if (…) {` body: skip past the call's own braces to the block's opening brace.
    const guardBody = blockFrom(catchBlock, catchBlock.indexOf('})) {', guardStart) + 4);

    it('has exactly one atlas model catch, and imports the helper from the shared module', () => {
        expect(source.split('catch (modelError)').length - 1).toBe(1);
        expect(source).toMatch(/import \{[^}]*\bshouldRetryBlockedRoast\b[^}]*\} from '\.\.\/_shared\/atlasReplyRetry\.ts'/);
    });

    it('asks the helper first thing in that catch, before the purchase fallback and the rethrow', () => {
        expect(guardStart).toBeGreaterThan(-1);
        expect(catchBlock.indexOf('purchaseFallbackEnvelope(')).toBeGreaterThan(guardStart);
        expect(catchBlock.indexOf('throw modelError')).toBeGreaterThan(guardStart);
    });

    it('gates the retry on the helper with the turn\'s own error, persona, style and remaining budget', () => {
        const call = blockFrom(catchBlock, guardStart);
        expect(call).toContain('err: modelError,');
        expect(call).toMatch(/persona,\s/);
        // The Solon tone of THIS turn (the stored value it was built with, computed once as solonTone): only 'roast' is retried, 'direct' never.
        expect(call).toContain('tone: solonTone,');
        expect(source).toContain('const solonTone = solonToneFor(atlasTurn.coachIntensity);');
        expect(call).not.toMatch(/^\s*coachIntensity,\s*$/m);
        expect(call).toContain('remainingMs: atlasBudget.totalMs - (Date.now() - requestStartedAt),');
        expect(call).toContain('minMs: ATLAS_STRICT_MIN_MS,');
    });

    it('rebuilds the same turn at balanced and makes ONE strict JSON attempt, in the shared helper the gate calls', () => {
        expect(helperStart).toBeGreaterThan(-1);
        expect(source.split('const answerInBalancedVoice = async').length - 1).toBe(1);
        expect(helperBody).toContain("buildAtlasRequest({ ...atlasTurn, coachIntensity: 'balanced' }, { model: atlasModel })");
        // atlasStrictModelOpts = { systemInstruction, generationConfig: strictGenerationConfig } (atlasCallPlan.ts).
        expect(helperBody).toContain('atlasStrictModelOpts(balancedRequest),');
        expect(helperBody).toContain('model.startChat({ history }).sendMessage(userMessage)');
        expect(helperBody).toMatch(/'json',\s*extraMeta,\s*\)\)\.response\.text\(\)/);
        expect(helperBody.split('runAtlasModel(').length - 1).toBe(1);
        // Not the tools path, and no tool-turn side effects a second call could repeat.
        expect(helperBody).not.toContain('tools:');
        expect(helperBody).not.toMatch(/consumeNearbyFreeTry|nearbyFreeTry|refund/);
        // The catch does not rebuild the request itself any more: it calls the helper, once.
        expect(guardBody).toContain('await answerInBalancedVoice();');
        expect(guardBody.split('runAtlasModel(').length - 1).toBe(0);
        expect(guardBody).not.toContain('buildAtlasRequest(');
        expect(catchBlock.split('answerInBalancedVoice(').length - 1).toBe(1);
    });

    it('logs the warning and uses the balanced text as the JSON-path result', () => {
        expect(guardBody).toContain("console.warn('[gemini-proxy] roast blocked — answered in the balanced voice', { userId: authContext.user.id });");
        expect(guardBody).toContain('result = balancedText;');
        expect(guardBody).toContain("atlasReplyPath = 'json';");
    });

    it('falls through with the ORIGINAL error when the retry fails or comes back empty', () => {
        // The inner catch only logs; nothing in it reassigns or throws modelError.
        expect(catchBlock).toContain('} catch (retryError) {');
        expect(catchBlock).not.toMatch(/throw retryError/);
        expect(guardBody).toContain('balancedText.trim().length > 0');
        expect(catchBlock).toContain('if (!fallback) throw modelError;');
    });

    it("takes the tone from the stored profile value alone: no request flag exists to consult", () => {
        expect(source).not.toMatch(/roast_me_ui|roastMeUi/);
        expect(promptSource).not.toMatch(/roast_me_ui|roastMeUi/);
        // The atlas_chat turn hands the STORED value (from the caller's own profile, never the payload) to the builders.
        expect(source).not.toContain('payload.coach_intensity');
        expect(source.match(/solonToneFor\(/g)).toHaveLength(1);
    });

    it('Solon stays off the tool path in the prompt builder (the retry assumes it)', () => {
        expect(promptSource).toMatch(/const toolPath = !roastMode && persona !== 'solon' &&/);
    });
});
