// Review of the Solon audit work (28 Oct 2026), finding 3: the evaluation called
// the model with its own settings (temperature 0.4, 8,192 output tokens, no
// thinking level, one 45 s attempt, no retry). The harness now runs a turn through
// scripts/bench/solonEvalCall.ts, which composes the production modules. This test
// pins both ends: what the runner actually sends, and that the proxy still builds
// its Solon call from the same plan.
import fs from 'fs';
import path from 'path';
import { productionSolonTurn, type TreeModules } from '../scripts/bench/solonEvalCall';
import * as plan from '../supabase/functions/_shared/atlasCallPlan';
import { buildAtlasRequest, type AtlasTurnInput } from '../supabase/functions/_shared/atlasPrompt';
import { finalizeAtlasResponse, purchaseFallbackEnvelope } from '../supabase/functions/_shared/atlasResponse';
import { strictReplyWithSalvage } from '../supabase/functions/_shared/atlasReplyRetry';
import { ABORT_GRACE_MS, generateWithModelFallback } from '../supabase/functions/_shared/geminiCall';
import { ATLAS_DEFAULT_GEMINI_MODEL, GEMINI_CALL_BUDGETS, fallbackModelFor, generationConfigFor, modelFor } from '../supabase/functions/_shared/geminiModel';
import { GeminiRestClient } from '../supabase/functions/_shared/geminiRest';
import { ENGLISH_ONLY_DIRECTIVE } from '../supabase/functions/_shared/language';

const CTX = JSON.stringify({
    currency: 'GBP', current_date: 'Wednesday, 28 October 2026', wallet_balance: '£100.00', true_safe_to_spend: '£90.00',
    safe_to_spend_today: '£10.00', daily_allowance: '£10.00', monthly_income: '£1500.00', cashflow: { cycle_days_remaining: 7 },
});
const input = (userMessage: string, over: Partial<AtlasTurnInput> = {}): AtlasTurnInput => ({
    persona: 'solon', voiceCall: false, userMessage, history: [], contextJSON: CTX, regionCode: 'GB', currencyCode: 'GBP', currencySymbol: '£',
    affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false, halalOnly: false, roastMode: false, shoppingListAttached: false,
    coachIntensity: 'balanced', solonCharacter: 'solon', languageDirective: ENGLISH_ONLY_DIRECTIVE, replyLanguage: 'en',
    now: Date.parse('2026-10-28T12:00:00Z'), clientCaps: ['envelope.v1', 'type.chat', 'verdict.v1'], ...over,
} as AtlasTurnInput);

const timeouts: (number | undefined)[] = [];
class RecordingClient extends GeminiRestClient {
    getGenerativeModel(params: any, ro: any = {}) {
        timeouts.push(ro.timeout);
        return super.getGenerativeModel(params, ro);
    }
}
const modules: TreeModules = {
    buildAtlasRequest, finalizeAtlasResponse, purchaseFallbackEnvelope, generateWithModelFallback, strictReplyWithSalvage,
    GeminiRestClient: RecordingClient as unknown as TreeModules['GeminiRestClient'], modelFor: modelFor as TreeModules['modelFor'], plan,
};

const ok = (text: string) => new Response(JSON.stringify({
    candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }],
    usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 5 },
}), { status: 200, headers: { 'content-type': 'application/json' } });
const unavailable = () => new Response(JSON.stringify({ error: { code: 503, message: 'overloaded' } }), { status: 503, headers: { 'content-type': 'application/json' } });

beforeEach(() => { timeouts.length = 0; });

describe('the evaluation runs a turn with the production call plan', () => {
    it('sends the production generation config, model and per-attempt deadline', async () => {
        const bodies: any[] = [];
        const fetchFake = (async (_url: unknown, init: any) => {
            bodies.push(JSON.parse(init.body));
            return ok(JSON.stringify({ type: 'chat', text_reply: 'Hey! What is on your mind?', verdict: null, action_proposal: null }));
        }) as typeof fetch;
        const r = await productionSolonTurn(modules, input('hey'), { apiKey: 'k', fetch: fetchFake, maxCalls: { left: 5 } });
        const req = buildAtlasRequest(input('hey'), { model: ATLAS_DEFAULT_GEMINI_MODEL });
        const expected = generationConfigFor(ATLAS_DEFAULT_GEMINI_MODEL, { ...req.strictGenerationConfig, thinking: 'minimal', withTools: false });
        expect(r.attempts).toHaveLength(1);
        expect(r.attempts[0]!.model).toBe(ATLAS_DEFAULT_GEMINI_MODEL);
        expect(bodies[0].generationConfig).toEqual(expected);
        // The settings the 28 Oct harness got wrong.
        expect(bodies[0].generationConfig.temperature).toBeUndefined();
        expect(bodies[0].generationConfig.maxOutputTokens).toBe(12_288);
        expect(bodies[0].generationConfig.thinkingConfig).toEqual({ thinkingLevel: 'low' });
        expect(bodies[0].systemInstruction.parts[0].text).toBe(req.systemInstruction);
        expect(timeouts[0]).toBe(GEMINI_CALL_BUDGETS.text.attemptMs + ABORT_GRACE_MS);
        expect(r.envelope.text_reply).toBe('Hey! What is on your mind?');
        expect(r.source).toBe('strict');
    });

    it('a voice turn gets the voice deadline', async () => {
        const fetchFake = (async () => ok(JSON.stringify({ type: 'chat', text_reply: 'Hi.', verdict: null, action_proposal: null }))) as typeof fetch;
        await productionSolonTurn(modules, input('hey', { voiceCall: true }), { apiKey: 'k', fetch: fetchFake, maxCalls: { left: 5 } });
        expect(timeouts[0]).toBe(GEMINI_CALL_BUDGETS.voice.attemptMs + ABORT_GRACE_MS);
    });

    it('a transient failure retries once on the fallback model, then answers a purchase from the check', async () => {
        const fetchFake = (async () => unavailable()) as typeof fetch;
        const r = await productionSolonTurn(modules, input('Can I buy a £180 jacket today?'), { apiKey: 'k', fetch: fetchFake, maxCalls: { left: 5 } });
        expect(r.attempts.map(a => a.model)).toEqual([ATLAS_DEFAULT_GEMINI_MODEL, fallbackModelFor(ATLAS_DEFAULT_GEMINI_MODEL)]);
        expect(r.fallbackModelUsed).toBe(true);
        expect(r.source).toBe('purchase_fallback_model_failed');
        expect(r.envelope.verdict).toBe('skip');
        expect(r.envelope.text_reply).toMatch(/^Not yet/);
    });

    it('a failed non-purchase turn is an error, as in production', async () => {
        const r = await productionSolonTurn(modules, input('hey'), { apiKey: 'k', fetch: (async () => unavailable()) as typeof fetch, maxCalls: { left: 5 } });
        expect(r.source).toBe('error');
        expect(r.envelope.type).toBe('error');
    });

    it('a reply that is not JSON is regenerated once, as in production', async () => {
        let n = 0;
        const fetchFake = (async () => (n++ === 0 ? ok('not json') : ok(JSON.stringify({ type: 'chat', text_reply: 'Hi.', verdict: null, action_proposal: null })))) as typeof fetch;
        const r = await productionSolonTurn(modules, input('hey'), { apiKey: 'k', fetch: fetchFake, maxCalls: { left: 5 } });
        expect(r.attempts).toHaveLength(2);
        expect(r.source).toBe('regenerated');
    });

    it('stops at the call cap instead of spending past it, and says so', async () => {
        const r = await productionSolonTurn(modules, input('hey'), { apiKey: 'k', fetch: (async () => ok('{}')) as typeof fetch, maxCalls: { left: 0 } });
        expect(r.attempts[0]!.status).toBe('aborted');
        expect(r.source).toBe('error');
        expect(r.budgetAborted).toBe(true);
    });

    it('a model that never answers hits the production deadline, counted from the request start', async () => {
        // A request that only ends when the attempt aborts it, as a hung socket does.
        const hang = ((_url: unknown, init: any) => new Promise((_resolve, reject) => {
            init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
        })) as typeof fetch;
        // 14 s of the 15 s voice budget already spent before the model call: one 2 s attempt
        // (MIN_RETRY_MS), and no time left for the fallback model.
        const r = await productionSolonTurn(modules, input('hey', { voiceCall: true }), { apiKey: 'k', fetch: hang, maxCalls: { left: 5 }, preCallMs: 14_000 });
        expect(timeouts[0]).toBe(2_000 + ABORT_GRACE_MS);
        expect(r.attempts.map(a => a.status)).toEqual(['timeout']);
        expect(r.timedOut).toBe(true);
        expect(r.error).toBe('timeout');
        expect(r.source).toBe('error');
        expect(r.ms).toBeGreaterThanOrEqual(1_900);
        expect(r.ms).toBeLessThan(5_000);
    }, 10_000);
});

describe('the proxy and the runner build the call from the same plan', () => {
    const proxy = fs.readFileSync(path.join(__dirname, '../supabase/functions/gemini-proxy/index.ts'), 'utf8');
    const runner = fs.readFileSync(path.join(__dirname, '../scripts/bench/solonEvalCall.ts'), 'utf8');
    const atlasCase = proxy.slice(proxy.indexOf("case 'atlas_chat'"), proxy.indexOf("case 'monthly_audit'"));

    it.each([
        ['budget', 'atlasCallBudget({ voiceCall: isSolonVoiceCall', 'm.plan.atlasCallBudget({ voiceCall: input.voiceCall === true'],
        ['policy', 'atlasCallPolicy(atlasBudget, requestStartedAt)', 'm.plan.atlasCallPolicy(budget, startedAt)'],
        ['request', 'atlasStrictModelOpts(atlasRequest)', 'm.plan.atlasStrictModelOpts(request)'],
        ['chat', '(model) => model.startChat({ history }).sendMessage(userMessage)', '(model: any) => model.startChat({ history: input.history }).sendMessage(input.userMessage)'],
        ['regenerate', 'regenerateHeadroomMs: ATLAS_RETRY_HEADROOM_MS', 'regenerateHeadroomMs: m.plan.ATLAS_RETRY_HEADROOM_MS'],
        ['strict', 'minStrictMs: ATLAS_STRICT_MIN_MS', 'minStrictMs: m.plan.ATLAS_STRICT_MIN_MS'],
        ['fallback', 'purchaseFallbackEnvelope(atlasTurn)', 'm.purchaseFallbackEnvelope(input)'],
    ])('%s', (_name, inProxy, inRunner) => {
        expect(atlasCase).toContain(inProxy);
        expect(runner).toContain(inRunner);
    });

    it('the proxy no longer carries its own copy of the policy literal or budgets', () => {
        expect(atlasCase).not.toContain("{ thinking: 'minimal', retryTransient: true, budget: atlasBudget");
        expect(proxy).not.toMatch(/const ATLAS_TOOL_CALL_BUDGET\s*=/);
    });

    it('the runner passes the deadline the same way (no legacy whole-run timeout)', () => {
        expect(atlasCase).toMatch(/false,\s*atlasCallPolicy\(atlasBudget, requestStartedAt\)/);
        expect(runner).toMatch(/false,\s*m\.plan\.atlasCallPolicy\(budget, startedAt\)/);
    });
});
