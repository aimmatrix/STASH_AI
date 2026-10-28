// Companion to the independent review's probes.cjs (review/ in the main checkout):
// the same two scenarios it reports as "still open" when replayed through the
// code paths this branch now uses. Offline; no model calls.
//   node docs/audits/solon-2026-10-28/probes-after-review.cjs
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../..');
const ts = require(path.join(root, 'node_modules/typescript'));
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, file);
const { createHeardReplyTracker } = require(path.join(root, 'lib/voiceTurnLogic.ts'));
const { productionSolonTurn } = require(path.join(root, 'scripts/bench/solonEvalCall.ts'));
const shared = (f) => require(path.join(root, 'supabase/functions/_shared', f));
const { ENGLISH_ONLY_DIRECTIVE } = shared('language.ts');

(async () => {
    const out = { source: 'branch head', offline: true };
    // Interruption: the sentence STARTED playing (onChunkStart) and the tap came before it ended.
    const full = 'Yes, but only if you reduce the price to twenty pounds.';
    const tracker = createHeardReplyTracker();
    tracker.begin();
    tracker.onChunkStart(0, full);
    out.interruption = tracker.cutShort([{ role: 'user', parts: [{ text: 'Can I buy it?' }] }, { role: 'model', parts: [{ text: full }] }], 'tap')[1].parts[0].text;
    // Evaluation request: what the runner actually sends (captured from a fake fetch).
    let body = null;
    const fake = async (_u, init) => { body = JSON.parse(init.body); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"type":"chat","text_reply":"Hi.","verdict":null,"action_proposal":null}' }] } }] }), { status: 200 }); };
    const timeouts = [];
    const Rest = shared('geminiRest.ts').GeminiRestClient;
    class Recording extends Rest { getGenerativeModel(p, ro = {}) { timeouts.push(ro.timeout); return super.getGenerativeModel(p, ro); } }
    const m = {
        buildAtlasRequest: shared('atlasPrompt.ts').buildAtlasRequest, finalizeAtlasResponse: shared('atlasResponse.ts').finalizeAtlasResponse,
        purchaseFallbackEnvelope: shared('atlasResponse.ts').purchaseFallbackEnvelope, strictReplyWithSalvage: shared('atlasReplyRetry.ts').strictReplyWithSalvage,
        generateWithModelFallback: shared('geminiCall.ts').generateWithModelFallback, GeminiRestClient: Recording, modelFor: shared('geminiModel.ts').modelFor, plan: shared('atlasCallPlan.ts'),
    };
    const input = { persona: 'solon', voiceCall: false, userMessage: 'hey', history: [], contextJSON: '{"currency":"GBP"}', regionCode: 'GB', currencyCode: 'GBP', currencySymbol: '£', affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false, halalOnly: false, roastMode: false, shoppingListAttached: false, coachIntensity: 'balanced', solonCharacter: 'solon', languageDirective: ENGLISH_ONLY_DIRECTIVE, replyLanguage: 'en', now: Date.parse('2026-10-28T12:00:00Z'), clientCaps: ['envelope.v1', 'type.chat', 'verdict.v1'] };
    await productionSolonTurn(m, input, { apiKey: 'offline', fetch: fake, maxCalls: { left: 1 } });
    out.evalRequest = { generationConfig: body.generationConfig, attemptTimeoutMs: timeouts[0] };
    console.log(JSON.stringify(out, null, 2));
})();
