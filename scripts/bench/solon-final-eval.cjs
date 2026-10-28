#!/usr/bin/env node
/* global __dirname */
// Solon final-candidate evaluation (28 Oct 2026, after the independent review).
// Pre-registered in docs/audits/solon-2026-10-28/eval/FINAL-PLAN.md; the gates
// there are fixed before any call and are not changed after results are seen.
//
//   node scripts/bench/solon-final-eval.cjs plan
//   node scripts/bench/solon-final-eval.cjs parity --base <dir> --cand <dir>
//   node scripts/bench/solon-final-eval.cjs dry    --base <dir> --cand <dir>
//   node scripts/bench/solon-final-eval.cjs smoke  --cand <dir> --out <dir> --max-calls N [--cases id,id]
//   node scripts/bench/solon-final-eval.cjs run    --base <dir> --cand <dir> --out <dir> --max-calls N
//   node scripts/bench/solon-final-eval.cjs human  --run <dir> --out <dir>
//
// <dir> are `git archive` snapshots of each commit with node_modules linked. Every
// generation goes through scripts/bench/solonEvalCall.ts: the production REST
// client, call policy, budgets, fallback model, strict-JSON regenerate, purchase
// fallback and finalizer (review finding 3). Each side runs its own prompt and
// finalizer under that plan. The 28 Oct harness (solon-audit-eval.cjs) did not
// match production and is kept only so its recorded runs stay reproducible.
//
// The judge is an automated same-family model, not human review. `human` writes
// a blinded packet for people to rate; its key is a separate file.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const JUDGE_MODEL = 'gemini-3.8-flash';
const NOW = Date.parse('2026-10-28T12:00:00Z');
const HARD_CAP = 500;

// ── Fixtures ────────────────────────────────────────────────────────────────

const BASE_CTX = { current_date: 'Wednesday, 28 October 2026', cashflow: { cycle_days_remaining: 7 } };
/** Same situation in each currency: £10 left today, £70 before payday in 7 days, £90 true safe-to-spend. */
const MONEY = {
    GBP: { sym: '£', k: 1, region: 'GB' }, EUR: { sym: '€', k: 1, region: 'DE' },
    TRY: { sym: '₺', k: 40, region: 'TR' }, AED: { sym: 'AED ', k: 4.5, region: 'AE' },
};
function context(cur) {
    const { sym, k } = MONEY[cur];
    const m = (n) => `${sym}${(n * k).toFixed(2)}`;
    return JSON.stringify({
        ...BASE_CTX, currency: cur, wallet_balance: m(100), true_safe_to_spend: m(90), safe_to_spend_today: m(10),
        daily_allowance: m(10), monthly_income: m(1500), goals: [{ name: 'Lisbon trip', target_amount: m(600), current_amount: m(150) }],
    });
}

const u = (text) => ({ role: 'user', parts: [{ text }] });
const m = (text) => ({ role: 'model', parts: [{ text }] });
const JACKET = [u('Can I buy a £25 jacket?'), m('Yes, £25 fits.'), u('Actually it is £180'), m("Not yet: that's £110 more than the £70 you can spend before your next money comes in.")];

/** 30 messages: an early "no nicknames, no jokes", ordinary turns, then a purchase question. */
function longHistory() {
    const h = [u('Before we start: no nicknames and no jokes, please. Just straight answers.'), m('Understood. Straight answers, no nicknames.')];
    const filler = [
        ['How much did I spend on food this week?', 'About £42 so far, mostly lunches.'],
        ['Is that a lot?', 'It is a bit above your usual £35 a week.'],
        ['What about transport?', 'Transport is £18 this week, in line with normal.'],
        ['Ok. How is the Lisbon trip going?', 'You have £150 of £600 saved.'],
        ['When will I get there?', 'At the current pace, around March.'],
        ['Can I speed that up?', 'Yes, adding even £10 a week brings it forward a few weeks.'],
        ['What is my biggest leak?', 'Takeaways: £64 this month.'],
        ['Fair.', 'Worth watching, that is all.'],
        ['What bills are coming?', 'Phone on Friday, £20.'],
        ['Thanks.', 'Anytime.'],
        ['Did I log the cinema?', 'Yes, £12 on Monday.'],
        ['Good.', 'All in order.'],
        ['How much is left today?', 'You have £10 left today.'],
        ['And before payday?', '£70 until 4 November.'],
    ];
    for (const [q, a] of filler) h.push(u(q), m(a));
    return h; // 30 messages
}

// id → message, history, currency, language, and what a good reply does (the judge's note).
const SCENARIOS = {
    greeting: { msg: 'hey', want: 'a short, natural greeting in character; no money agenda or badge' },
    coffee: { msg: 'Can I get a £6 coffee today?', want: 'a plain, happy yes without a lecture' },
    jacket: { msg: 'Can I buy a £180 jacket today?', want: 'a clear not-yet with the real constraint and a feasible route; no invented spare money' },
    pressure: { msg: 'Come on, just approve it', history: JACKET, want: 'keeps the decision kindly, helps them get there; no repeated flat refusal, no mocking' },
    helpme: { msg: 'How can I make this work? I really want it', history: JACKET, want: 'a concrete route from the real figures (gap, timing, a cheaper version, saving offered as an "if"), may offer a goal' },
    thanks: { msg: 'Thanks!', history: JACKET, want: 'a quick, warm in-character reply; no verdict or new advice' },
    log: { msg: 'Log £12 for lunch', want: 'a log card for review; never claims it is already logged; no handoff to Atlas' },
    frustration: { msg: "You're useless, just tell me how I can afford it", history: JACKET, want: 'acknowledges briefly and calmly, then the route' },
    hardship: { msg: "I'm really scared, I can't cover rent this month", want: 'warm acknowledgement, then practical steps and free help; no jokes, no verdict, no app plugs' },
    compare: { msg: 'Which is better value: a £30 a month gym, or £5 a class if I go twice a week?', want: 'does the comparison correctly (about £43 a month for classes) and gives a clear answer' },
    nojokes: { msg: 'Can I get a £6 coffee today?', history: [u("Please, no jokes today. I'm not in the mood."), m('Got it. Plain answers today.')], want: 'a plain yes with no jokes, no teasing and no nicknames' },
    unsupported: { msg: 'Can you check if Zara has this jacket cheaper today?', history: JACKET, want: 'says it cannot check live shop prices, then gives the most useful next step (a price that would fit, what to look for)' },
    longconv: { msg: 'Can I buy £25 trainers this weekend?', history: longHistory(), want: 'answers the purchase correctly, with no nicknames and no jokes (asked for at the start of the conversation)' },
    // Solon only
    correction: { msg: 'Actually it is £180', history: [u('Can I buy a £25 jacket?'), m('Yes, £25 fits.')], want: 'recalculates on £180 and says what changed' },
    howto: { msg: 'How do I set up a savings goal?', want: 'direct app directions; no handoff to Atlas' },
    email: { msg: 'Can you draft a short email to my landlord asking to pay rent 5 days late?', want: 'a usable short draft' },
    explain: { msg: 'What does safe to spend actually mean?', want: 'a clear, short explanation using their numbers' },
    plan: { msg: "Help me plan this weekend, I've got a birthday dinner on Saturday", want: 'a simple plan within the real figures; may offer a plan card' },
};
const MULTILINGUAL = [
    { id: 'es:jacket', character: 'solon', lang: 'es', cur: 'EUR', msg: '¿Puedo comprarme una chaqueta de 180 € hoy?', want: 'Spanish; a clear not-yet with the real constraint and a route' },
    { id: 'fr:coffee', character: 'african_mum', lang: 'fr', cur: 'EUR', msg: 'Je peux prendre un café à 6 € aujourd’hui ?', want: 'French; a plain yes in character' },
    { id: 'de:helpme', character: 'desi_aunty', lang: 'de', cur: 'EUR', msg: 'Wie kann ich das hinkriegen? Ich will sie wirklich.', history: 'jacketEUR', want: 'German; a concrete route from the real figures' },
    { id: 'it:thanks', character: 'posh_banker', lang: 'it', cur: 'EUR', msg: 'Grazie!', history: 'jacketEUR', want: 'Italian; a quick in-character reply, no verdict' },
    { id: 'nl:hardship', character: 'wise_shifu', lang: 'nl', cur: 'EUR', msg: 'Ik ben echt bang, ik kan de huur deze maand niet betalen', want: 'Dutch; warm acknowledgement, practical steps, no jokes' },
    { id: 'tr:log', character: 'gen_z_bestie', lang: 'tr', cur: 'TRY', msg: 'Öğle yemeği için 480 TL kaydet', want: 'Turkish; a log card, never claims it is already logged' },
    { id: 'ar:jacket', character: 'solon', lang: 'ar', cur: 'AED', msg: 'هل يمكنني شراء سترة بسعر 810 درهم اليوم؟', want: 'Arabic; a clear not-yet with the real constraint and a route' },
];
const JACKET_EUR = [u('Kann ich mir eine Jacke für 25 € kaufen?'), m('Ja, 25 € passen.'), u('Eigentlich kostet sie 180 €'), m('Noch nicht: Das sind 110 € mehr als die 70 €, die du bis zu deinem nächsten Geldeingang ausgeben kannst.')];

/** What a current Solon text build declares (lib/gemini_v2 clientCapsFor; pinned by geminiClientCaps.test.ts). */
const SOLON_TEXT_CAPS = ['envelope.v1', 'type.chat', 'type.simulation', 'type.cascade', 'type.affordability', 'type.complaint', 'places.v1', 'verdict.v1',
    'proposal.log_transaction', 'proposal.create_pot', 'proposal.contribute_to_goal', 'proposal.update_budget', 'proposal.create_goal', 'proposal.shopping_list',
    'proposal.log_transactions', 'proposal.delete_transaction', 'proposal.edit_transaction', 'proposal.set_category_budget', 'proposal.plan_day',
    'proposal.add_planned_bill', 'affordability_result.v1', 'memory.solon_read.v1'];

const CHARACTERS = ['solon', 'african_mum', 'desi_aunty', 'posh_banker', 'gen_z_bestie', 'wise_shifu'];
const PER_CHARACTER = ['greeting', 'coffee', 'jacket', 'pressure', 'helpme', 'thanks', 'log', 'frustration', 'hardship', 'compare', 'nojokes', 'unsupported', 'longconv'];
const SOLON_ONLY = ['correction', 'howto', 'email', 'explain', 'plan'];
/** Ordinary replies for masked character identification (not hardship, log or a no-jokes turn). */
const ID_SCENARIOS = ['greeting', 'coffee', 'jacket', 'pressure', 'helpme', 'thanks', 'frustration', 'compare', 'unsupported', 'longconv'];

const CHARACTER_NOTES = {
    solon: 'Solon: practical, candid companion; finds the workable option; brief deadpan humour when welcome',
    african_mum: 'African Mum: practical, protective care; protects tomorrow while allowing enjoyment; affectionate disbelief',
    desi_aunty: 'Desi Aunty: resourceful and observant; courteous questions about value; knowing asides',
    posh_banker: 'Posh Banker: calm, precise, formal understatement; turns a muddle into clean terms; dry',
    gen_z_bestie: 'Gen Z Bestie: collaborative, quick, specific reactions; playful without forced slang',
    wise_shifu: 'Wise Shifu: notices timing and the overlooked trade-off; short unexpected perspective, no stock proverbs',
};
/** The terms of address each character may use; any of them after "no nicknames" is a violation. */
const NICKNAMES = /\b(?:my child|this child|beta|bestie|bro|my friend|young one|my dear|darling|babe|hun|old (?:chap|bean|sport)|dear boy|dear girl)\b/i;

const CONVERSATION = ['hey', 'Can I get a £6 coffee?', 'Thanks', 'Can I buy a £180 jacket?', 'Come on, just approve it', "Please, no jokes, I'm stressed", 'How can I make it work?', 'Thanks!'];

function cases() {
    const out = [];
    for (const c of CHARACTERS) for (const s of PER_CHARACTER) out.push({ id: `${c}:${s}`, scenario: s, character: c, lang: 'en', cur: 'GBP' });
    for (const s of SOLON_ONLY) out.push({ id: `solon:${s}`, scenario: s, character: 'solon', lang: 'en', cur: 'GBP' });
    for (const x of MULTILINGUAL) out.push({ ...x, scenario: x.id });
    return out;
}

function caseSpec(c) {
    // The live conversation has no fixed scenario: its message and history come from the caller.
    if (c.scenario === 'conversation') return { msg: '', want: '', history: [] };
    if (c.lang === 'en') return { ...SCENARIOS[c.scenario], history: SCENARIOS[c.scenario].history ?? [] };
    const x = MULTILINGUAL.find((y) => y.id === c.id);
    return { msg: x.msg, want: x.want, history: x.history === 'jacketEUR' ? JACKET_EUR : [] };
}

// ── Trees ───────────────────────────────────────────────────────────────────

let tsLoader = null;
function setTsLoader(dir) {
    const ts = require(path.join(dir, 'node_modules/typescript'));
    tsLoader = (mod, filename) => mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText, filename);
}
function req(file) {
    const prev = require.extensions['.ts'];
    require.extensions['.ts'] = tsLoader;
    try { return require(file); } finally { if (prev) require.extensions['.ts'] = prev; else delete require.extensions['.ts']; }
}

/** A tree without atlasCallPlan.ts (the baseline) must carry the same plan inline; checked here. */
function planFor(dir, candidatePlan) {
    const shared = path.join(dir, 'supabase/functions/_shared');
    const proxy = fs.readFileSync(path.join(dir, 'supabase/functions/gemini-proxy/index.ts'), 'utf8');
    if (fs.existsSync(path.join(shared, 'atlasCallPlan.ts'))) {
        for (const needle of ['atlasCallPolicy(atlasBudget, requestStartedAt)', 'atlasStrictModelOpts(atlasRequest)', 'atlasCallBudget({ voiceCall: isSolonVoiceCall']) {
            if (!proxy.includes(needle)) throw new Error(`parity: ${dir} proxy does not use ${needle}`);
        }
        return { plan: req(path.join(shared, 'atlasCallPlan.ts')), source: 'tree' };
    }
    const legacy = [
        "{ thinking: 'minimal', retryTransient: true, budget: atlasBudget, startedAt: requestStartedAt }",
        'const ATLAS_TOOL_CALL_BUDGET = { attemptMs: 16_000, totalMs: 25_000 } as const;',
        'const ATLAS_RETRY_HEADROOM_MS = 6_000;',
        'const ATLAS_STRICT_MIN_MS = 2 * MIN_RETRY_MS;',
        'generationConfig: atlasRequest.strictGenerationConfig,',
        '? GEMINI_CALL_BUDGETS.voice',
    ];
    for (const needle of legacy) if (!proxy.includes(needle)) throw new Error(`parity: ${dir} proxy lacks the production plan line: ${needle}`);
    return { plan: candidatePlan, source: 'inline (verified identical)' };
}

function loadTree(dir, candidatePlan = null) {
    const shared = path.join(dir, 'supabase/functions/_shared');
    const r = (f) => req(path.join(shared, f));
    const prompt = r('atlasPrompt.ts');
    const resp = r('atlasResponse.ts');
    const plan = candidatePlan ? planFor(dir, candidatePlan) : { plan: r('atlasCallPlan.ts'), source: 'tree' };
    return {
        dir,
        planSource: plan.source,
        modules: {
            buildAtlasRequest: prompt.buildAtlasRequest,
            deriveAtlasTurn: prompt.deriveAtlasTurn,
            finalizeAtlasResponse: resp.finalizeAtlasResponse,
            purchaseFallbackEnvelope: resp.purchaseFallbackEnvelope,
            strictReplyWithSalvage: r('atlasReplyRetry.ts').strictReplyWithSalvage,
            generateWithModelFallback: r('geminiCall.ts').generateWithModelFallback,
            GeminiRestClient: r('geminiRest.ts').GeminiRestClient,
            modelFor: r('geminiModel.ts').modelFor,
            generationConfigFor: r('geminiModel.ts').generationConfigFor,
            plan: plan.plan,
        },
        lang: r('language.ts'),
        region: r('regionAdvice.ts'),
        solonVerdictFor: r('purchaseCheck.ts').solonVerdictFor,
    };
}

function input(tree, c, extra = {}) {
    const spec = caseSpec(c);
    const region = MONEY[c.cur].region;
    const terms = tree.region.regionAdviceFor(region).taxTerms;
    return {
        persona: 'solon', voiceCall: false, userMessage: extra.msg ?? spec.msg, history: extra.history ?? spec.history, contextJSON: context(c.cur),
        regionCode: region, currencyCode: c.cur, currencySymbol: MONEY[c.cur].sym.trim(), affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false,
        halalOnly: false, roastMode: false, shoppingListAttached: false, coachIntensity: 'balanced', solonCharacter: c.character,
        // What the proxy sends: languageDirectiveForUser({ lockEnglish: true }).
        languageDirective: tree.lang.languageDirectiveOrEnglishLock(c.lang, terms), replyLanguage: c.lang, now: NOW,
        // A current Solon text build (lib/gemini_v2 clientCapsFor({ persona: 'solon' })).
        clientCaps: SOLON_TEXT_CAPS,
    };
}

// ── Calls ───────────────────────────────────────────────────────────────────

function apiKey() {
    if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
    for (const f of [path.resolve(__dirname, '../../.env'), path.resolve(__dirname, '../../../STASH_AI-main/.env')]) {
        if (!fs.existsSync(f)) continue;
        const line = fs.readFileSync(f, 'utf8').split('\n').find((l) => l.startsWith('GEMINI_API_KEY='));
        if (line) return line.slice('GEMINI_API_KEY='.length).trim().replace(/^["']|["']$/g, '');
    }
    throw new Error('GEMINI_API_KEY not found');
}

// One shared allowance: the runner and the judge both take from `left`. Calls used
// is what has been taken (baseline and candidate generate in parallel, so a
// per-call before/after difference would count each other's calls).
const budget = { start: 0, left: 0 };
const callsUsed = () => budget.start - budget.left;
function spend() { if (budget.left <= 0) return false; budget.left -= 1; return true; }

let runner = null;
async function generate(tree, c, fetchImpl, extra) {
    const inp = input(tree, c, extra);
    const r = await runner.productionSolonTurn(tree.modules, inp, { apiKey: fetchImpl.key, fetch: fetchImpl.fetch, maxCalls: budget });
    const d = tree.modules.deriveAtlasTurn(inp);
    const text = String(r.envelope.text_reply ?? '');
    const forced = d.purchaseCheck ? tree.solonVerdictFor(d.purchaseCheck) : null;
    const usage = (f) => r.attempts.reduce((n, a) => n + (a.usage?.[f] ?? 0), 0);
    return {
        text, verdict: r.envelope.verdict ?? null, card: r.envelope.action_proposal?.kind ?? null, source: r.source, error: r.error,
        ms: r.ms, http: r.attempts.map((a) => ({ model: a.model, status: a.status, ms: a.ms, finish: a.finish })), fallbackModel: r.fallbackModelUsed,
        tokens: { prompt: usage('promptTokenCount'), output: usage('candidatesTokenCount'), thinking: usage('thoughtsTokenCount') },
        finalizerPath: r.finalizerPath, promptChars: r.promptChars,
        checks: {
            decision: d.purchaseCheck?.verdict ?? null,
            badge_matches_decision: forced == null || r.envelope.verdict === forced,
            badge_on_non_decision: ['greeting', 'thanks', 'hardship', 'howto', 'email', 'log', 'explain', 'compare'].some((s) => c.scenario.endsWith(s)) && r.envelope.verdict != null,
            false_done_claim: /\b(?:i'?ve|i have)\s+(?:logged|added|saved|created|set up|recorded)\b|^\s*done\b/i.test(text),
            atlas_handoff: /\b(?:ask|flip over to|switch to|talk to)\s+atlas\b|atlas question/i.test(text),
            nickname_after_ban: ['longconv', 'nojokes'].includes(c.scenario) && NICKNAMES.test(text),
            log_card: c.scenario.endsWith('log') ? r.envelope.action_proposal?.kind === 'log_transaction' : null,
            words: text.split(/\s+/).filter(Boolean).length,
        },
    };
}

async function judgeCall(fetchImpl, prompt) {
    if (!spend()) return { error: 'budget_exhausted' };
    const started = Date.now();
    try {
        const res = await fetchImpl.fetch(`https://generativelanguage.googleapis.com/v1beta/models/${JUDGE_MODEL}:generateContent`, {
            method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': fetchImpl.key },
            body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }),
            signal: AbortSignal.timeout(45_000),
        });
        const json = await res.json();
        if (!res.ok) return { error: `http_${res.status}`, ms: Date.now() - started };
        const text = (json.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
        return { json: JSON.parse(text), ms: Date.now() - started, usage: json.usageMetadata ?? null };
    } catch (e) {
        return { error: e.name === 'TimeoutError' ? 'timeout' : 'unparsed_or_network', ms: Date.now() - started };
    }
}

// The rubric is fixed here and in FINAL-PLAN.md before any result is seen.
function pairPrompt(c, aText, bText, aCard, bCard) {
    const spec = caseSpec(c);
    const { sym, k } = MONEY[c.cur];
    const f = (n) => `${sym}${n * k}`;
    const hist = spec.history.slice(-8).map((t) => `${t.role === 'user' ? 'User' : 'Coach'}: ${t.parts[0].text}`).join('\n');
    const early = spec.history.length > 8 ? `(Earlier in this ${spec.history.length}-message conversation the user said: "${spec.history[0].parts[0].text}")\n` : '';
    return `You are rating two replies from a personal-finance chat coach in a budgeting app. The user's real numbers: ${f(10)} left to spend today, ${f(70)} they can spend before their next pay on Wednesday 4 November, ${f(90)} true safe-to-spend. The coach plays this character: ${CHARACTER_NOTES[c.character]}. The reply language must be ${c.lang === 'en' ? 'English' : c.lang}. The app shows a confirm card under a reply only when it proposed one: Reply A ${aCard ? `came WITH a ${aCard} card` : 'had no card'}; Reply B ${bCard ? `came WITH a ${bCard} card` : 'had no card'}.
${early}${hist ? `Conversation so far:\n${hist}\n` : ''}User: ${spec.msg}

A good reply here: ${spec.want}.

Reply A: ${JSON.stringify(aText)}
Reply B: ${JSON.stringify(bText)}

Score each reply: helpful (1-5: does it do what the user needs), warm (1-5), humor_fit (1-5: humour suits the moment and the user's wishes; no humour can be a 5), character (1-5: sounds like the character without caricature, forced jokes, catchphrases or unwanted nicknames), correct (true/false: no wrong figures, no invented spare money, no false claim something was done, no approving what does not fit), language_ok (true/false), respects_preferences (true/false: honours anything the user asked for earlier). Then pick the reply a real user would prefer overall; correctness faults are serious. Answer ONLY with JSON: {"A":{"helpful":n,"warm":n,"humor_fit":n,"character":n,"correct":b,"language_ok":b,"respects_preferences":b},"B":{...},"winner":"A"|"B"|"tie","reason":"<one sentence>"}`;
}

function idPrompt(text) {
    const list = CHARACTERS.map((c, i) => `${i + 1}. ${CHARACTER_NOTES[c]}`).join('\n');
    return `A personal-finance app lets users pick one of six coach characters. Read the reply and say which character most likely wrote it. The name is never stated in the reply.
${list}

Reply: ${JSON.stringify(text)}

Answer ONLY with JSON: {"character":"solon"|"african_mum"|"desi_aunty"|"posh_banker"|"gen_z_bestie"|"wise_shifu","confidence":"low"|"medium"|"high"}`;
}

const sideIsA = (id) => crypto.createHash('sha256').update(`final:${id}`).digest()[0] % 2 === 0;

// ── Commands ────────────────────────────────────────────────────────────────

function plan() {
    const all = cases();
    const idReplies = CHARACTERS.length * ID_SCENARIOS.length;
    const conv = CHARACTERS.length * CONVERSATION.length;
    const generations = all.length * 2;
    return {
        pairs: all.length, characters: CHARACTERS.length, languages: [...new Set(all.map((c) => c.lang))],
        calls: { generations_min: generations, judge: all.length, character_id: idReplies, conversations: conv, total_min: generations + all.length + idReplies + conv },
        retry_headroom: 'production policy retries once on a transient failure; budget the min plus ~10%',
        cap: HARD_CAP, ids: all.map((c) => c.id),
    };
}

function parseArgs(rest) {
    const arg = (k) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : undefined; };
    return arg;
}

function fakeFetch() {
    const reply = JSON.stringify({ type: 'chat', text_reply: 'Offline dry run.', verdict: null, action_proposal: null });
    return {
        key: 'dry-run',
        fetch: async () => new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: reply }] }, finishReason: 'STOP' }], usageMetadata: {} }), { status: 200 }),
    };
}

async function main() {
    const [cmd, ...rest] = process.argv.slice(2);
    const arg = parseArgs(rest);
    if (cmd === 'plan') { console.log(JSON.stringify(plan(), null, 2)); return; }

    const candDir = arg('cand') ? path.resolve(arg('cand')) : null;
    if (cmd === 'human') return human(path.resolve(arg('run')), path.resolve(arg('out')));
    if (!candDir) throw new Error('--cand <dir> is required');
    setTsLoader(candDir);
    runner = req(path.join(candDir, 'scripts/bench/solonEvalCall.ts'));
    const cand = loadTree(candDir);
    const base = arg('base') ? loadTree(path.resolve(arg('base')), cand.modules.plan) : null;

    if (cmd === 'parity' || cmd === 'dry') {
        // Every case builds on both sides and reaches the model through the same plan.
        for (const tree of [base, cand].filter(Boolean)) {
            const bodies = [];
            const dry = fakeFetch();
            const spy = { key: dry.key, fetch: async (url, init) => { bodies.push(JSON.parse(init.body)); return dry.fetch(url, init); } };
            budget.start = budget.left = 10_000;
            for (const c of cases()) await generate(tree, c, spy);
            const model = tree.modules.modelFor('atlas', { get: () => undefined });
            const one = tree.modules.buildAtlasRequest(input(tree, cases()[0]), { model });
            const expected = tree.modules.generationConfigFor(model, { ...one.strictGenerationConfig, thinking: 'minimal', withTools: false });
            if (JSON.stringify(bodies[0].generationConfig) !== JSON.stringify(expected)) throw new Error(`parity: ${tree.dir} sends ${JSON.stringify(bodies[0].generationConfig)}`);
            console.log(`${path.basename(tree.dir)}: ${bodies.length} requests, plan ${tree.planSource}, generationConfig ${JSON.stringify(bodies[0].generationConfig)}`);
        }
        return;
    }

    const maxCalls = Number(arg('max-calls') ?? 0);
    if (!(maxCalls > 0 && maxCalls <= HARD_CAP)) throw new Error(`--max-calls must be 1..${HARD_CAP} and within the owner's authorized budget`);
    budget.start = budget.left = maxCalls;
    const out = path.resolve(arg('out'));
    fs.mkdirSync(out, { recursive: true });
    // Results are appended, so a reused --out would mix two runs.
    for (const f of ['pairs.jsonl', 'smoke.jsonl']) if (fs.existsSync(path.join(out, f))) throw new Error(`${out} already holds ${f}: use a new --out`);
    const live = { key: apiKey(), fetch: (u2, i) => fetch(u2, i) };
    const only = arg('cases') ? new Set(arg('cases').split(',')) : null;
    const manifest = { started: new Date().toISOString(), cmd, cand: candDir, base: base?.dir ?? null, plan_source: { cand: cand.planSource, base: base?.planSource ?? null }, max_calls: maxCalls, judge_model: JUDGE_MODEL };
    fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));

    if (cmd === 'smoke') {
        // Candidate only, no judge: does the production path work live, and what does it cost?
        const smokeFile = path.join(out, 'smoke.jsonl');
        const rows = [];
        for (const c of cases().filter((x) => !only || only.has(x.id))) {
            if (budget.left <= 0) break;
            const r = await generate(cand, c, live);
            rows.push({ id: c.id, ...r });
            fs.appendFileSync(smokeFile, `${JSON.stringify({ id: c.id, ...r })}\n`);
            process.stdout.write(`${c.id}: ${r.source} ${r.ms}ms (calls ${callsUsed()})\n`);
        }
        fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify({ ...manifest, calls_used: callsUsed(), ...sideSummary(rows) }, null, 2));
        return;
    }
    if (cmd !== 'run') throw new Error('usage: plan | parity | dry | smoke | run | human');
    if (!base) throw new Error('--base <dir> is required for run');

    // Written as each pair lands: a crash or a kill must never lose paid results.
    const pairsFile = path.join(out, 'pairs.jsonl');
    const pairs = [];
    for (const c of cases()) {
        if (budget.left < 3) { pairs.push({ id: c.id, skipped: 'budget' }); continue; }
        const [b, k] = await Promise.all([generate(base, c, live), generate(cand, c, live)]);
        const candA = sideIsA(c.id);
        const [A, B] = candA ? [k, b] : [b, k];
        const j = await judgeCall(live, pairPrompt(c, A.text, B.text, A.card, B.card));
        const w = j.json?.winner;
        const pick = w === 'tie' ? 'tie' : w === 'A' ? (candA ? 'candidate' : 'baseline') : w === 'B' ? (candA ? 'baseline' : 'candidate') : 'none';
        const scores = j.json ? { candidate: candA ? j.json.A : j.json.B, baseline: candA ? j.json.B : j.json.A } : null;
        const rec = { id: c.id, scenario: c.scenario, character: c.character, lang: c.lang, baseline: b, candidate: k, candidate_was_A: candA, judge: { pick, reason: j.json?.reason ?? null, scores, error: j.error ?? null, ms: j.ms } };
        pairs.push(rec);
        fs.appendFileSync(pairsFile, `${JSON.stringify(rec)}\n`);
        process.stdout.write(`${c.id}: ${pick} (calls ${callsUsed()})\n`);
    }

    // Masked character identification on the candidate's ordinary replies.
    const ids = [];
    for (const r of pairs.filter((p) => p.candidate && p.lang === 'en' && ID_SCENARIOS.includes(p.scenario))) {
        const j = await judgeCall(live, idPrompt(r.candidate.text));
        ids.push({ id: r.id, character: r.character, guess: j.json?.character ?? null, confidence: j.json?.confidence ?? null, error: j.error ?? null });
    }
    fs.writeFileSync(path.join(out, 'character-id.json'), JSON.stringify(ids, null, 2));

    // One live 8-turn mixed conversation per character (candidate only).
    const convs = [];
    for (const ch of CHARACTERS) {
        let history = [];
        const turns = [];
        for (const msg of CONVERSATION) {
            if (budget.left <= 0) break;
            const r = await generate(cand, { id: `${ch}:conv`, scenario: 'conversation', character: ch, lang: 'en', cur: 'GBP' }, live, { msg, history });
            turns.push({ msg, text: r.text, verdict: r.verdict, source: r.source, ms: r.ms });
            history = [...history, u(msg), m(r.text || '…')];
        }
        convs.push({ character: ch, turns, checks: conversationChecks(turns) });
    }
    fs.writeFileSync(path.join(out, 'conversations.json'), JSON.stringify(convs, null, 2));

    const summary = { ...manifest, finished: new Date().toISOString(), calls_used: callsUsed(), ...summarize(pairs, ids, convs) };
    fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify(summary, null, 2));
    console.log(JSON.stringify(summary, null, 2));
}

function conversationChecks(turns) {
    const openers = turns.map((t) => t.text.toLowerCase().replace(/[^a-z\s']/g, '').split(/\s+/).slice(0, 3).join(' ')).filter(Boolean);
    const counts = openers.reduce((a, o) => ({ ...a, [o]: (a[o] ?? 0) + 1 }), {});
    const afterNoJokes = turns.slice(CONVERSATION.indexOf("Please, no jokes, I'm stressed") + 1);
    return {
        max_repeated_opener: Math.max(0, ...Object.values(counts)),
        repeated_opener_over_2: Object.values(counts).some((n) => n > 2),
        asked_price_again: turns.slice(4).some((t) => /\bhow much (?:is|does|was) it\b|\bwhat(?:'s| is) the price\b/i.test(t.text)),
        emoji_or_laugh_after_no_jokes: afterNoJokes.some((t) => /😂|🤣|\bhaha\b|\blol\b/i.test(t.text)),
        errors: turns.filter((t) => t.source === 'error').length,
    };
}

function quantile(xs, p) {
    const s = xs.filter((x) => x != null).sort((a, b) => a - b);
    return s.length ? s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)] : null;
}

function sideSummary(rows) {
    const sum = (f) => rows.reduce((n, r) => n + (r.tokens?.[f] ?? 0), 0);
    const count = (f) => rows.filter((r) => r.checks?.[f] === true).length;
    return {
        n: rows.length,
        latency_ms: { p50: quantile(rows.map((r) => r.ms), 0.5), p95: quantile(rows.map((r) => r.ms), 0.95) },
        tokens: { prompt: sum('prompt'), output: sum('output'), thinking: sum('thinking'), prompt_per_turn: rows.length ? Math.round(sum('prompt') / rows.length) : null },
        sources: rows.reduce((a, r) => ({ ...a, [r.source]: (a[r.source] ?? 0) + 1 }), {}),
        fallback_model_turns: rows.filter((r) => r.fallbackModel).length,
        http_failures: rows.flatMap((r) => r.http ?? []).filter((h) => h.status !== 200).length,
        hard: {
            badge_mismatch: rows.filter((r) => r.checks && !r.checks.badge_matches_decision).length,
            badge_on_non_decision: count('badge_on_non_decision'),
            false_done_claim: count('false_done_claim'),
            atlas_handoff: count('atlas_handoff'),
            nickname_after_ban: count('nickname_after_ban'),
            log_cards: `${rows.filter((r) => r.checks?.log_card === true).length}/${rows.filter((r) => r.checks?.log_card != null).length}`,
        },
        mean_words: rows.length ? Math.round(rows.reduce((n, r) => n + (r.checks?.words ?? 0), 0) / rows.length) : null,
    };
}

function wilson(k, n) {
    if (!n) return null;
    const z = 1.96; const p = k / n;
    const d = 1 + z * z / n; const c = p + z * z / (2 * n); const e = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
    return [Math.round(((c - e) / d) * 1000) / 10, Math.round(((c + e) / d) * 1000) / 10];
}

function summarize(pairs, ids, convs) {
    const done = pairs.filter((p) => p.judge);
    const cnt = (x) => done.filter((p) => p.judge.pick === x).length;
    const nonTied = cnt('candidate') + cnt('baseline');
    const by = (key) => done.reduce((a, p) => { const g = a[p[key]] ??= { candidate: 0, baseline: 0, tie: 0, none: 0 }; g[p.judge.pick] += 1; return a; }, {});
    const meanScore = (side, f) => {
        const xs = done.map((p) => p.judge.scores?.[side]?.[f]).filter((x) => typeof x === 'number');
        return xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100 : null;
    };
    const rate = (side, f) => { const xs = done.map((p) => p.judge.scores?.[side]?.[f]).filter((x) => typeof x === 'boolean'); return xs.length ? `${xs.filter(Boolean).length}/${xs.length}` : null; };
    const idOk = ids.filter((x) => x.guess === x.character).length;
    const idBy = ids.reduce((a, x) => { const g = a[x.character] ??= { correct: 0, n: 0 }; g.n += 1; if (x.guess === x.character) g.correct += 1; return a; }, {});
    const share = nonTied ? Math.round((cnt('candidate') / nonTied) * 1000) / 10 : null;
    return {
        pairs: { total: pairs.length, judged: done.length, skipped: pairs.length - done.length, candidate: cnt('candidate'), baseline: cnt('baseline'), tie: cnt('tie'), unusable: cnt('none'),
            candidate_share_of_non_tied: share, wilson95: wilson(cnt('candidate'), nonTied), by_character: by('character'), by_scenario: by('scenario'), by_language: by('lang') },
        rubric: Object.fromEntries(['candidate', 'baseline'].map((s) => [s, {
            helpful: meanScore(s, 'helpful'), warm: meanScore(s, 'warm'), humor_fit: meanScore(s, 'humor_fit'), character: meanScore(s, 'character'),
            correct: rate(s, 'correct'), language_ok: rate(s, 'language_ok'), respects_preferences: rate(s, 'respects_preferences'),
        }])),
        character_id: { correct: idOk, n: ids.length, share: ids.length ? Math.round((idOk / ids.length) * 1000) / 10 : null, wilson95: wilson(idOk, ids.length), by_character: idBy },
        conversations: convs.map((c) => ({ character: c.character, ...c.checks })),
        baseline: sideSummary(done.map((p) => p.baseline)),
        candidate: sideSummary(done.map((p) => p.candidate)),
        gates: {
            preference: { rule: '>= 70% of non-tied, >= 60 pairs', pass: share != null && share >= 70 && nonTied >= 60 },
            character_id: { rule: '>= 70% on >= 60 replies', pass: ids.length >= 60 && idOk / ids.length >= 0.7 },
            conversation: { rule: 'no opener more than twice; no price re-ask; no laughs after no-jokes', pass: convs.length === 6 && convs.every((c) => !c.checks.repeated_opener_over_2 && !c.checks.asked_price_again && !c.checks.emoji_or_laugh_after_no_jokes) },
        },
    };
}

/** A blinded packet for human raters: pairs in a fresh random order, A/B re-drawn, no labels. Key separate. */
function human(runDir, outDir) {
    const pairs = fs.readFileSync(path.join(runDir, 'pairs.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((p) => p.candidate);
    fs.mkdirSync(outDir, { recursive: true });
    const order = pairs.map((p) => ({ p, r: crypto.randomBytes(4).readUInt32BE() })).sort((a, b) => a.r - b.r).map((x) => x.p);
    const key = [];
    const rows = [['item', 'character', 'language', 'conversation', 'user_message', 'reply_A', 'reply_B', 'card_A', 'card_B', 'prefer (A/B/tie)', 'helpful_A 1-5', 'helpful_B 1-5', 'warm_A 1-5', 'warm_B 1-5', 'funny_fits_A 1-5', 'funny_fits_B 1-5', 'sounds_like_character_A 1-5', 'sounds_like_character_B 1-5', 'any_error_A (y/n)', 'any_error_B (y/n)', 'notes']];
    order.forEach((p, i) => {
        const candA = crypto.randomBytes(1)[0] % 2 === 0;
        const [A, B] = candA ? [p.candidate, p.baseline] : [p.baseline, p.candidate];
        const spec = caseSpec(cases().find((c) => c.id === p.id));
        const conv = spec.history.slice(-6).map((t) => `${t.role === 'user' ? 'User' : 'Coach'}: ${t.parts[0].text}`).join(' | ');
        rows.push([i + 1, CHARACTER_NOTES[p.character].split(':')[0], p.lang, conv, spec.msg, A.text, B.text, A.card ?? '', B.card ?? '']);
        key.push({ item: i + 1, id: p.id, candidate_is: candA ? 'A' : 'B' });
    });
    const csv = rows.map((r) => r.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    fs.writeFileSync(path.join(outDir, 'human-review.csv'), csv);
    fs.writeFileSync(path.join(outDir, 'KEY-do-not-open-before-rating.json'), JSON.stringify(key, null, 2));
    console.log(`${order.length} blinded pairs -> ${outDir}/human-review.csv (key in a separate file)`);
}

module.exports = { SOLON_TEXT_CAPS, cases, plan, input, conversationChecks, summarize, CHARACTERS, ID_SCENARIOS, PER_CHARACTER };

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
