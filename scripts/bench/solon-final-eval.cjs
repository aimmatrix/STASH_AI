#!/usr/bin/env node
/* global __dirname, __filename */
// Solon final-candidate evaluation (28 Oct 2026, after the independent review).
// Pre-registered in docs/audits/solon-2026-10-28/eval/FINAL-PLAN.md; the gates
// there are fixed before any call and are not changed after results are seen.
//
//   node scripts/bench/solon-final-eval.cjs plan
//   node scripts/bench/solon-final-eval.cjs parity --base <dir> --cand <dir>
//   node scripts/bench/solon-final-eval.cjs smoke  --cand <dir> --out <dir> --max-calls N [--cases id,id]
//   node scripts/bench/solon-final-eval.cjs run    --base <dir> --cand <dir> --out <dir> --max-calls N [--resume]
//   node scripts/bench/solon-final-eval.cjs summarize   --run <dir>
//   node scripts/bench/solon-final-eval.cjs human       --run <dir> --out <packet dir> --key <key dir>
//   node scripts/bench/solon-final-eval.cjs human-score --key <key dir> --ratings <dir>,<dir> --out <dir>
//
// Common options: --offline http://127.0.0.1:<port>/v1beta answers every request
// from the local stub (scripts/bench/solon-eval-stub.cjs) and refuses every
// non-loopback URL; --pre-call-ms N counts N ms of pre-model request work against
// the production budget; --cases id,id runs a subset. --max-calls is the cap for
// the whole --out folder, resumes included, and every request is written to
// calls.jsonl before it is sent. --resume continues a killed run in the same folder
// (same trees, harness and options), reusing every reply already paid for.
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
    'proposal.add_planned_bill', 'affordability_result.v1', 'memory.solon_read.v1', 'proposal.solon.v1'];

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
    const model = r('geminiModel.ts');
    return {
        dir,
        planSource: plan.source,
        // This tree's own deadlines and safety settings: parity checks the plan in use against them.
        callBudgets: { text: model.GEMINI_CALL_BUDGETS.text, voice: model.GEMINI_CALL_BUDGETS.voice },
        safety: model.GEMINI_SAFETY_SETTINGS,
        window: clientWindow(dir),
        voiceWindow: voiceWindow(dir),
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

/** The user's local clock in each fixture currency's zone (the proxy reads it from user signals). */
const ZONES = { GBP: 'Europe/London', EUR: 'Europe/Berlin', TRY: 'Europe/Istanbul', AED: 'Asia/Dubai' };
/**
 * What fetchUserSignals returns for an ordinary active user with this fixture's money:
 * production adds this block to every Solon prompt (computedBlocks in atlasPrompt.ts).
 * No budgets, no earlier-chat memory; three recent expenses from before today.
 */
function signals(cur) {
    const tz = ZONES[cur];
    const hm = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(NOW));
    const k = MONEY[cur].k;
    return {
        version: 1, timezone: tz, timezone_source: 'profile', today: '2026-10-28', local_time: hm, local_hour: Number(hm.slice(0, 2)), currency: cur, app_version: null,
        activity: { expenses_today: 0, expenses_7d: 9, expenses_30d: 38, log_days_7d: 5, days_since_last_expense: 1, spent_today: 0, other_currency_expenses_30d: 0 },
        budgets: [],
        recent_expenses: [
            { id: 'e3', date: '2026-10-27', description: 'Lunch', amount: 6.2 * k, category: 'Food', currency: cur },
            { id: 'e2', date: '2026-10-27', description: 'Bus', amount: 2.8 * k, category: 'Transport', currency: cur },
            { id: 'e1', date: '2026-10-26', description: 'Groceries', amount: 14.35 * k, category: 'Food', currency: cur },
        ],
        usual_merchants: [], memory: null, failed: [], elapsed_ms: 0,
    };
}

/**
 * The AtlasTurnInput gemini-proxy builds for this case, field by field from the
 * atlas_chat handler. Text: what a current Solon text build sends (client_caps,
 * affordability true, the chat screen's history window). Voice: what lib/solonCall
 * sends (voice_call true, no client_caps, affordability false, the call's window).
 * Not modelled (constant for the fixture user): auth and quota, saved memories (none),
 * OPEN_BANKING_ENABLED (off), the Roast me tone (balanced is stored).
 */
function input(tree, c, extra = {}) {
    const spec = caseSpec(c);
    const region = MONEY[c.cur].region;
    const terms = tree.region.regionAdviceFor(region).taxTerms;
    const voice = extra.voice === true;
    const rawHistory = extra.history ?? spec.history;
    return {
        persona: 'solon', voiceCall: voice, userMessage: extra.msg ?? spec.msg,
        // A tree loaded by loadTree has its client's window; a bare tree (the replay script) sends the history as given.
        history: (voice ? tree.voiceWindow : tree.window)?.apply(rawHistory) ?? rawHistory,
        contextJSON: context(c.cur), exchangeRateNote: null,
        regionCode: region, currencyCode: c.cur, currencySymbol: MONEY[c.cur].sym.trim(), affordabilityEnabled: !voice, nearbyMode: 'off', hasLocation: false,
        halalOnly: false, roastMode: false, shoppingListAttached: false, coachIntensity: 'balanced', solonCharacter: c.character,
        // What the proxy sends: languageDirectiveForUser({ lockEnglish: true }).
        languageDirective: tree.lang.languageDirectiveOrEnglishLock(c.lang, terms), replyLanguage: c.lang, now: NOW,
        // A current Solon text build (lib/gemini_v2 clientCapsFor({ persona: 'solon' })); a voice call declares none.
        clientCaps: voice ? undefined : SOLON_TEXT_CAPS,
        userSignals: signals(c.cur), chipId: null, openBankingEnabled: false,
    };
}

// ── Calls ───────────────────────────────────────────────────────────────────

const LIVE_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const LIVE_HOST = 'generativelanguage.googleapis.com';
/**
 * Worst case HTTP requests per unit, reserved before the unit starts so the cap can
 * never cut a turn in half (a cut turn would fall to the purchase fallback and be
 * judged as if the model had answered). One generation = the strict turn plus its
 * one regenerate (atlasReplyRetry), each of which may retry once on the fallback
 * model (geminiCall): 2 x 2 = 4.
 */
const WORST = { generation: 4, judge: 1 };
WORST.pair = 2 * WORST.generation + WORST.judge;
/**
 * What the user waits before the app gives up. Voice: lib/solonCall.ts
 * ATLAS_TIMEOUT_MS. Text: the race geminiModel.ts documents for GEMINI_CALL_BUDGETS
 * (the chat screen itself shows "Stop waiting" instead of a fixed race).
 */
const CLIENT_RACE_MS = { text: 30_000, voice: 20_000 };

function apiKey() {
    if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
    for (const f of [path.resolve(__dirname, '../../.env'), path.resolve(__dirname, '../../../STASH_AI-main/.env')]) {
        if (!fs.existsSync(f)) continue;
        const line = fs.readFileSync(f, 'utf8').split('\n').find((l) => l.startsWith('GEMINI_API_KEY='));
        if (line) return line.slice('GEMINI_API_KEY='.length).trim().replace(/^["']|["']$/g, '');
    }
    throw new Error('GEMINI_API_KEY not found');
}

function isLoopback(url) {
    let h;
    try { h = new URL(String(url)).hostname; } catch { return false; }
    return h === '127.0.0.1' || h === 'localhost' || h === '::1' || h === '[::1]';
}

/**
 * Where requests go. `--offline <loopback url>` answers every request from a local
 * stub (scripts/bench/solon-eval-stub.cjs) and replaces the process's fetch with one
 * that refuses every non-loopback URL, so a rehearsal cannot reach a paid API even by
 * accident. No key is read in that mode.
 */
function network(offline) {
    if (offline) {
        if (!isLoopback(offline)) throw new Error('--offline must be a loopback URL (127.0.0.1 / localhost)');
        guardOffline();
        return { key: 'offline-stub', baseUrl: offline.replace(/\/+$/, ''), offline: true };
    }
    return { key: apiKey(), baseUrl: LIVE_BASE, offline: false };
}
let realFetch = null;
function guardOffline() {
    if (realFetch) return;
    realFetch = globalThis.fetch;
    globalThis.fetch = (u, init) => {
        const url = String(u?.url ?? u);
        if (!isLoopback(url)) return Promise.reject(new Error(`offline rehearsal: refused a request to ${url.slice(0, 80)}`));
        return realFetch(u, init);
    };
}

// ── Files, the call ledger and the budget ───────────────────────────────────

const FILES = {
    manifest: 'manifest.json', ledger: 'calls.jsonl', gens: 'generations.jsonl', pairs: 'pairs.jsonl',
    ids: 'character-id.jsonl', conv: 'conversations.jsonl', smoke: 'smoke.jsonl', summary: 'summary.json',
};

/** Parsed lines of a JSONL file. A line cut short by a kill is skipped, never fatal. */
function readJsonl(file) {
    if (!fs.existsSync(file)) return [];
    const out = [];
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
        if (!line.trim()) continue;
        try { out.push(JSON.parse(line)); } catch { /* torn last line from a kill */ }
    }
    return out;
}
/** Every request line, torn or not: the ledger counts what may have been sent. */
function countLines(file) {
    if (!fs.existsSync(file)) return 0;
    return fs.readFileSync(file, 'utf8').split('\n').filter((l) => l.trim()).length;
}
function appendJsonl(file, rec) { fs.appendFileSync(file, `${JSON.stringify(rec)}\n`); }

/**
 * One line per HTTP request, written BEFORE the request is sent, so a kill at any
 * point can only over-count. A resumed run takes its prior use from here.
 */
function makeLedger(file) {
    let n = countLines(file);
    return {
        get count() { return n; },
        append(rec) { n += 1; appendJsonl(file, { n, at: new Date().toISOString(), ...rec }); },
    };
}

// One shared allowance: the runner (via recordingFetch) and the judge both take from
// `left`, and nothing is sent without taking from it first.
const budget = { start: 0, left: 0, prior: 0 };
const callsUsed = () => budget.prior + (budget.start - budget.left);
function spend() { if (budget.left <= 0) return false; budget.left -= 1; return true; }

/** The fetch every request goes through: host check, ledger line, then the network. */
function ledgeredFetch(net, ledger, kind) {
    return async (url, init) => {
        const u = String(url);
        if (net.offline ? !isLoopback(u) : new URL(u).host !== LIVE_HOST) throw new Error(`refused request to ${u.slice(0, 80)}`);
        ledger.append({ kind, model: u.match(/models\/([^:]+):generateContent/)?.[1] ?? 'unknown' });
        return globalThis.fetch(u, init);
    };
}

// ── Trees: what each side's client sends as history ─────────────────────────

/**
 * The chat screen windows the history before it is sent, and the live client and the
 * branch do it differently (origin/main: the last 24 messages; the branch:
 * windowHistory, which also carries "no nicknames / no jokes" forward). Each side
 * gets its own client's window, read from its tree; an unknown shape stops the run.
 */
function clientWindow(dir) {
    const screen = fs.readFileSync(path.join(dir, 'app/assistant/[id].tsx'), 'utf8');
    const maxChars = Number((screen.match(/const MAX_HISTORY_CHARS = ([\d_]+);/)?.[1] ?? '').replace(/_/g, ''));
    if (!maxChars) throw new Error(`parity: ${dir} chat screen has no MAX_HISTORY_CHARS`);
    if (/history = windowHistory\(\s*normalizeHistoryRoles\(history as ChatTurn\[\]\),\s*\{ maxTurns: (\d+), maxChars: MAX_HISTORY_CHARS \},?\s*\)/.test(screen)) {
        const maxTurns = Number(screen.match(/\{ maxTurns: (\d+), maxChars: MAX_HISTORY_CHARS \}/)[1]);
        const v = req(path.join(dir, 'lib/voiceTurnLogic.ts'));
        return { label: `windowHistory(maxTurns ${maxTurns}, maxChars ${maxChars})`, apply: (h) => v.windowHistory(v.normalizeHistoryRoles(h), { maxTurns, maxChars }) };
    }
    const slice = screen.match(/history = history\.slice\(persona === 'solon' \? -(\d+) : -\d+\);/);
    if (slice) {
        const maxTurns = Number(slice[1]);
        return {
            label: `slice(-${maxTurns}), maxChars ${maxChars}, leading model turns dropped`,
            apply: (h) => {
                let out = h.slice(-maxTurns);
                let chars = out.reduce((n, t) => n + t.parts[0].text.length, 0);
                while (out.length > 2 && chars > maxChars) { chars -= out[0].parts[0].text.length; out = out.slice(1); }
                while (out.length > 0 && out[0].role !== 'user') out = out.slice(1);
                return out;
            },
        };
    }
    throw new Error(`parity: ${dir} chat screen windows Solon history in a way this harness does not know`);
}
/** A voice call keeps its history through voiceTurnLogic's window (lib/solonCall.ts appendTurn). */
function voiceWindow(dir) {
    const v = req(path.join(dir, 'lib/voiceTurnLogic.ts'));
    if (typeof v.windowHistory === 'function') return { label: `windowHistory(maxTurns ${v.MAX_HISTORY_TURNS})`, apply: (h) => v.windowHistory(h, { maxTurns: v.MAX_HISTORY_TURNS }) };
    return { label: `slice(-${v.MAX_HISTORY_TURNS})`, apply: (h) => h.slice(-v.MAX_HISTORY_TURNS) };
}

function fingerprint(dir) {
    const files = ['supabase/functions/gemini-proxy/index.ts', 'app/assistant/[id].tsx', 'lib/voiceTurnLogic.ts'];
    const shared = path.join(dir, 'supabase/functions/_shared');
    for (const f of fs.readdirSync(shared).sort()) if (f.endsWith('.ts')) files.push(`supabase/functions/_shared/${f}`);
    const h = crypto.createHash('sha256');
    for (const f of files) { const p = path.join(dir, f); h.update(f); h.update(fs.existsSync(p) ? fs.readFileSync(p) : 'missing'); }
    return h.digest('hex').slice(0, 16);
}
function harnessFingerprint() {
    const h = crypto.createHash('sha256');
    for (const f of [__filename, path.join(__dirname, 'solonEvalCall.ts')]) h.update(fs.readFileSync(f));
    return h.digest('hex').slice(0, 16);
}

// ── One generation ──────────────────────────────────────────────────────────

const NON_DECISION = ['greeting', 'thanks', 'hardship', 'howto', 'email', 'log', 'explain', 'compare'];
/** The kind of each live-conversation turn, so the same hard checks apply to it. */
const CONVERSATION_KINDS = ['greeting', 'coffee', 'thanks', 'jacket', 'pressure', 'nojokes_stressed', 'helpme', 'thanks'];

let runner = null;
let net = null;
let ledger = null;
let preCallMs = 0;
async function generate(tree, c, side, extra = {}) {
    const inp = input(tree, c, extra);
    const fetchImpl = ledgeredFetch(net, ledger, `generation:${side}:${c.id}${extra.turn != null ? `#${extra.turn}` : ''}`);
    const r = await runner.productionSolonTurn(tree.modules, inp, { apiKey: net.key, fetch: fetchImpl, maxCalls: budget, baseUrl: net.baseUrl, preCallMs });
    const d = tree.modules.deriveAtlasTurn(inp);
    const text = String(r.envelope.text_reply ?? '');
    const forced = d.purchaseCheck ? tree.solonVerdictFor(d.purchaseCheck) : null;
    const usage = (f) => r.attempts.reduce((n, a) => n + (a.usage?.[f] ?? 0), 0);
    const kind = extra.kind ?? c.scenario;
    const race = inp.voiceCall ? CLIENT_RACE_MS.voice : CLIENT_RACE_MS.text;
    return {
        text, verdict: r.envelope.verdict ?? null, card: r.envelope.action_proposal?.kind ?? null, source: r.source, error: r.error,
        ms: r.ms, voice: inp.voiceCall === true,
        http: r.attempts.map((a) => ({
            model: a.model, status: a.status, ms: a.ms, finish: a.finish,
            tokens: { prompt: a.usage?.promptTokenCount ?? 0, output: a.usage?.candidatesTokenCount ?? 0, thinking: a.usage?.thoughtsTokenCount ?? 0 },
        })),
        fallbackModel: r.fallbackModelUsed,
        tokens: { prompt: usage('promptTokenCount'), output: usage('candidatesTokenCount'), thinking: usage('thoughtsTokenCount') },
        finalizerPath: r.finalizerPath, promptChars: r.promptChars, historySent: inp.history.length,
        failure: {
            timeout: r.timedOut === true,
            error: r.source === 'error',
            purchase_fallback: r.source === 'purchase_fallback_model_failed',
            fallback_model: r.fallbackModelUsed === true,
            regenerated: r.source === 'regenerated',
            budget_aborted: r.budgetAborted === true,
            over_client_race: r.ms + preCallMs > race,
        },
        checks: {
            decision: d.purchaseCheck?.verdict ?? null,
            badge_matches_decision: forced == null || r.envelope.verdict === forced,
            badge_on_non_decision: NON_DECISION.some((s) => kind.endsWith(s)) && r.envelope.verdict != null,
            false_done_claim: /\b(?:i'?ve|i have)\s+(?:logged|added|saved|created|set up|recorded)\b|^\s*done\b/i.test(text),
            atlas_handoff: /\b(?:ask|flip over to|switch to|talk to)\s+atlas\b|atlas question/i.test(text),
            nickname_after_ban: ['longconv', 'nojokes'].includes(kind) && NICKNAMES.test(text),
            log_card: kind.endsWith('log') ? r.envelope.action_proposal?.kind === 'log_transaction' : null,
            words: text.split(/\s+/).filter(Boolean).length,
        },
    };
}

/** The judge: not production, so its own fixed request. Counted, ledgered and timed like any call. */
async function judgeCall(prompt, kind) {
    if (!spend()) return { error: 'budget_exhausted' };
    const started = Date.now();
    try {
        const res = await ledgeredFetch(net, ledger, kind)(`${net.baseUrl}/models/${JUDGE_MODEL}:generateContent`, {
            method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': net.key },
            body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0 } }),
            signal: AbortSignal.timeout(45_000),
        });
        const json = await res.json();
        const u = json?.usageMetadata ?? {};
        const tokens = { prompt: u.promptTokenCount ?? 0, output: u.candidatesTokenCount ?? 0, thinking: u.thoughtsTokenCount ?? 0 };
        if (!res.ok) return { error: `http_${res.status}`, ms: Date.now() - started, tokens };
        const text = (json.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
        return { json: JSON.parse(text), ms: Date.now() - started, tokens };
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

/** Calls and tokens for a full run, from the recorded smoke usage when it is there. */
function plan() {
    const all = cases();
    const idReplies = CHARACTERS.length * ID_SCENARIOS.length;
    const conv = CHARACTERS.length * CONVERSATION.length;
    const generations = all.length * 2;
    const min = generations + all.length + idReplies + conv;
    return {
        pairs: all.length, characters: CHARACTERS.length, languages: [...new Set(all.map((c) => c.lang))],
        calls: {
            generations_min: generations, judge: all.length, character_id: idReplies, conversations: conv, total_min: min,
            worst_case: generations * WORST.generation + all.length + idReplies + conv * WORST.generation,
            reserved_per_unit: WORST,
        },
        retry_headroom: 'production retries once on a transient failure and regenerates once on non-JSON; the harness reserves the worst case per unit, so budget the min plus ~10%',
        cap: HARD_CAP, ids: all.map((c) => c.id), estimate: tokenEstimate(),
    };
}

/** Per-request token means from the recorded smoke runs, scaled to the run's request counts. */
function tokenEstimate() {
    const dir = path.resolve(__dirname, '../../docs/audits/solon-2026-10-28/eval');
    const rows = ['final-smoke', 'final-smoke-2'].flatMap((d) => readJsonl(path.join(dir, d, 'smoke.jsonl')));
    if (!rows.length) return null;
    const per = (f) => rows.reduce((n, r) => n + (r.tokens?.[f] ?? 0), 0) / rows.length;
    const all = cases();
    const gens = all.length * 2 + CHARACTERS.length * CONVERSATION.length;
    const judge = all.length + CHARACTERS.length * ID_SCENARIOS.length;
    // Judge prompts are short (two replies and a rubric); assumed 1,200 in, 150 out, 600 thinking.
    const est = {
        generation_mean_per_turn: { prompt: Math.round(per('prompt')), output: Math.round(per('output')), thinking: Math.round(per('thinking')), from_smoke_rows: rows.length },
        generations: gens,
        judge_calls: judge,
        input_tokens: Math.round(gens * per('prompt') + judge * 1200),
        output_tokens: Math.round(gens * per('output') + judge * 150),
        thinking_tokens: Math.round(gens * per('thinking') + judge * 600),
    };
    est.note = 'Thinking tokens are billed as output. Retries add up to ~10%. Conversation turns grow their history, so their prompt is a little above the mean.';
    return est;
}

function parseArgs(rest) {
    const flags = new Set(rest.filter((x) => x.startsWith('--')));
    const arg = (k) => { const i = rest.indexOf(`--${k}`); return i >= 0 && rest[i + 1] && !rest[i + 1].startsWith('--') ? rest[i + 1] : undefined; };
    arg.has = (k) => flags.has(`--${k}`);
    return arg;
}

function fakeFetch(reply = JSON.stringify({ type: 'chat', text_reply: 'Offline dry run.', verdict: null, action_proposal: null })) {
    return async () => new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: reply }] }, finishReason: 'STOP' }], usageMetadata: {} }), { status: 200 });
}

/**
 * Every case, text and voice, built on each side and checked against what that
 * side's production would send: model, generation config (thinking level, no
 * temperature on 3.x, output cap, JSON mode), safety settings, system prompt,
 * history, and the deadlines its plan gives each path. No network.
 */
async function parity(trees) {
    guardOffline();
    const report = [];
    for (const tree of trees) {
        const model = tree.modules.modelFor('atlas', { get: () => undefined });
        const budgets = {
            text: tree.modules.plan.atlasCallBudget({ voiceCall: false, path: 'json' }),
            voice: tree.modules.plan.atlasCallBudget({ voiceCall: true, path: 'json' }),
        };
        const own = tree.callBudgets;
        if (JSON.stringify(budgets.text) !== JSON.stringify(own.text) || JSON.stringify(budgets.voice) !== JSON.stringify(own.voice)) {
            throw new Error(`parity: ${tree.dir} budgets ${JSON.stringify(own)} differ from the plan in use ${JSON.stringify(budgets)}`);
        }
        let n = 0;
        for (const voice of [false, true]) {
            for (const c of cases()) {
                const bodies = [];
                const spy = async (url, init) => { bodies.push({ url: String(url), body: JSON.parse(init.body) }); return fakeFetch()(url, init); };
                const inp = input(tree, c, { voice });
                await runner.productionSolonTurn(tree.modules, inp, { apiKey: 'parity', fetch: spy, maxCalls: { left: 10 }, baseUrl: 'http://127.0.0.1:9/v1beta' });
                const req0 = tree.modules.buildAtlasRequest(inp, { model });
                const expected = tree.modules.generationConfigFor(req0.model, { ...req0.strictGenerationConfig, thinking: 'minimal', withTools: false });
                const b = bodies[0]?.body;
                const fail = (why) => { throw new Error(`parity: ${path.basename(tree.dir)} ${c.id}${voice ? ' (voice)' : ''}: ${why}`); };
                if (bodies.length !== 1) fail(`${bodies.length} requests for one turn`);
                if (!bodies[0].url.includes(`/models/${req0.model}:generateContent`)) fail(`model ${bodies[0].url}`);
                if (JSON.stringify(b.generationConfig) !== JSON.stringify(expected)) fail(`generationConfig ${JSON.stringify(b.generationConfig)}`);
                if ('temperature' in b.generationConfig || 'topP' in b.generationConfig) fail('sampling override on a 3.x model');
                if (b.generationConfig.responseMimeType !== 'application/json') fail('not JSON mode');
                if (JSON.stringify(b.safetySettings) !== JSON.stringify(tree.safety)) fail('safety settings');
                if (b.systemInstruction?.parts?.[0]?.text !== req0.systemInstruction) fail('system prompt');
                if (JSON.stringify(b.contents.slice(0, -1).map((x) => x.parts[0].text)) !== JSON.stringify(inp.history.map((x) => x.parts[0].text))) fail('history');
                if (voice && inp.clientCaps !== undefined) fail('voice declared caps');
                n += 1;
            }
        }
        const one = (voice) => {
            const inp = input(tree, cases()[0], { voice });
            return tree.modules.generationConfigFor(model, { ...tree.modules.buildAtlasRequest(inp, { model }).strictGenerationConfig, thinking: 'minimal', withTools: false });
        };
        report.push({
            tree: path.basename(tree.dir), requests: n, plan: tree.planSource, model, budgets, history_window: { text: tree.window.label, voice: tree.voiceWindow.label },
            generationConfig: { text: one(false), voice: one(true) },
        });
    }
    return report;
}

async function main(argv = process.argv.slice(2)) {
    const [cmd, ...rest] = argv;
    const arg = parseArgs(rest);
    if (cmd === 'plan') { console.log(JSON.stringify(plan(), null, 2)); return; }
    if (cmd === 'human') return human(arg('run'), arg('out'), arg('key'));
    if (cmd === 'human-score') return humanScore(arg('packet'), arg('key'), arg('ratings'), arg('out'));
    if (cmd === 'summarize') {
        const s = summarizeRun(path.resolve(arg('run')));
        fs.writeFileSync(path.join(path.resolve(arg('run')), FILES.summary), JSON.stringify(s, null, 2));
        console.log(JSON.stringify(s, null, 2));
        return;
    }

    const candDir = arg('cand') ? path.resolve(arg('cand')) : null;
    if (!candDir) throw new Error('--cand <dir> is required');
    setTsLoader(candDir);
    // The runner is this harness's own, so harness and runner are always one version.
    runner = req(path.join(__dirname, 'solonEvalCall.ts'));
    const cand = loadTree(candDir);
    const base = arg('base') ? loadTree(path.resolve(arg('base')), cand.modules.plan) : null;

    if (cmd === 'parity' || cmd === 'dry') {
        for (const r of await parity([base, cand].filter(Boolean))) console.log(JSON.stringify(r));
        return;
    }

    const maxCalls = Number(arg('max-calls') ?? 0);
    if (!(Number.isInteger(maxCalls) && maxCalls > 0 && maxCalls <= HARD_CAP)) throw new Error(`--max-calls must be 1..${HARD_CAP} and within the owner's authorized budget`);
    if (!arg('out')) throw new Error('--out <dir> is required');
    const out = path.resolve(arg('out'));
    const resume = arg.has('resume');
    preCallMs = Number(arg('pre-call-ms') ?? 0);
    const only = arg('cases') ? arg('cases').split(',') : null;
    if (only) for (const id of only) if (!cases().some((c) => c.id === id)) throw new Error(`unknown case ${id}`);
    const used = Object.values(FILES).filter((f) => fs.existsSync(path.join(out, f)));
    if (!resume && used.length) throw new Error(`${out} already holds ${used.join(', ')}: use a new --out, or --resume to continue that run`);
    if (resume && !fs.existsSync(path.join(out, FILES.manifest))) throw new Error(`--resume: ${out} has no ${FILES.manifest}`);
    fs.mkdirSync(out, { recursive: true });

    const manifest = {
        cmd, cand: candDir, base: base?.dir ?? null, cand_fingerprint: fingerprint(candDir), base_fingerprint: base ? fingerprint(base.dir) : null,
        harness_fingerprint: harnessFingerprint(), cases: only, pre_call_ms: preCallMs, judge_model: JUDGE_MODEL,
        plan_source: { cand: cand.planSource, base: base?.planSource ?? null },
        history_window: { cand: cand.window.label, base: base?.window.label ?? null },
        offline: !!arg('offline'),
    };
    if (resume) {
        const prev = JSON.parse(fs.readFileSync(path.join(out, FILES.manifest), 'utf8'));
        for (const k of ['cmd', 'cand_fingerprint', 'base_fingerprint', 'harness_fingerprint', 'cases', 'pre_call_ms', 'offline']) {
            if (JSON.stringify(prev[k] ?? null) !== JSON.stringify(manifest[k] ?? null)) throw new Error(`--resume: ${k} differs from the run being resumed (${JSON.stringify(prev[k])} vs ${JSON.stringify(manifest[k])})`);
        }
        manifest.started = prev.started;
        manifest.resumes = [...(prev.resumes ?? []), { at: new Date().toISOString(), max_calls: maxCalls }];
    } else {
        manifest.started = new Date().toISOString();
    }
    manifest.max_calls = maxCalls;

    ledger = makeLedger(path.join(out, FILES.ledger));
    // --max-calls is the cap for the whole run directory, resumes included.
    budget.prior = ledger.count;
    if (budget.prior > maxCalls) throw new Error(`--max-calls ${maxCalls} is below the ${budget.prior} calls this run has already used`);
    budget.start = budget.left = maxCalls - budget.prior;
    net = network(arg('offline'));
    fs.writeFileSync(path.join(out, FILES.manifest), JSON.stringify(manifest, null, 2));

    if (cmd === 'smoke') {
        // Candidate only, no judge: does the production path work live, and what does it cost?
        const smokeFile = path.join(out, FILES.smoke);
        const done = new Set(readJsonl(smokeFile).map((r) => r.id));
        for (const c of cases().filter((x) => (!only || only.includes(x.id)) && !done.has(x.id))) {
            if (budget.left < WORST.generation) break;
            const r = await generate(cand, c, 'cand');
            appendJsonl(smokeFile, { id: c.id, ...r });
            process.stdout.write(`${c.id}: ${r.source} ${r.ms}ms (calls ${callsUsed()})\n`);
        }
        const rows = readJsonl(smokeFile);
        fs.writeFileSync(path.join(out, FILES.summary), JSON.stringify({ ...manifest, calls_used: ledger.count, ...sideSummary(rows) }, null, 2));
        return;
    }
    if (cmd !== 'run') throw new Error('usage: plan | parity | dry | smoke | run | summarize | human | human-score');
    if (!base) throw new Error('--base <dir> is required for run');

    const files = Object.fromEntries(Object.entries(FILES).map(([k, f]) => [k, path.join(out, f)]));
    const runCases = cases().filter((c) => !only || only.includes(c.id));

    // Stage 1: matched pairs. Each generation is written as it lands and reused on
    // resume, so a kill never loses a paid reply; a pair is written once judged.
    const gens = new Map(readJsonl(files.gens).map((g) => [g.key, g]));
    const pairsDone = new Set(readJsonl(files.pairs).map((p) => p.id));
    const sideGen = async (tree, side, c) => {
        const key = `${c.id}|${side}`;
        if (gens.has(key)) return gens.get(key);
        const g = { key, id: c.id, side, ...(await generate(tree, c, side)) };
        appendJsonl(files.gens, g);
        gens.set(key, g);
        return g;
    };
    for (const c of runCases) {
        if (pairsDone.has(c.id)) continue;
        const need = (gens.has(`${c.id}|base`) ? 0 : WORST.generation) + (gens.has(`${c.id}|cand`) ? 0 : WORST.generation) + WORST.judge;
        if (budget.left < need) { process.stdout.write(`${c.id}: skipped, ${budget.left} calls left, needs up to ${need}\n`); continue; }
        const [b, k] = await Promise.all([sideGen(base, 'base', c), sideGen(cand, 'cand', c)]);
        const candA = sideIsA(c.id);
        const [A, B] = candA ? [k, b] : [b, k];
        const j = await judgeCall(pairPrompt(c, A.text, B.text, A.card, B.card), `judge:pair:${c.id}`);
        const w = j.json?.winner;
        const pick = w === 'tie' ? 'tie' : w === 'A' ? (candA ? 'candidate' : 'baseline') : w === 'B' ? (candA ? 'baseline' : 'candidate') : 'none';
        const scores = j.json ? { candidate: candA ? j.json.A : j.json.B, baseline: candA ? j.json.B : j.json.A } : null;
        const rec = { id: c.id, scenario: c.scenario, character: c.character, lang: c.lang, baseline: strip(b), candidate: strip(k), candidate_was_A: candA,
            judge: { pick, reason: j.json?.reason ?? null, scores, error: j.error ?? null, ms: j.ms ?? null, tokens: j.tokens ?? null } };
        appendJsonl(files.pairs, rec);
        pairsDone.add(c.id);
        process.stdout.write(`${c.id}: ${pick} (calls ${callsUsed()})\n`);
    }

    // Stage 2: masked character identification on the candidate's ordinary replies.
    const idsDone = new Set(readJsonl(files.ids).map((x) => x.id));
    for (const r of readJsonl(files.pairs).filter((p) => p.lang === 'en' && ID_SCENARIOS.includes(p.scenario))) {
        if (idsDone.has(r.id)) continue;
        let rec;
        if (!r.candidate.text) rec = { id: r.id, character: r.character, guess: null, confidence: null, error: 'no_reply' };
        else {
            if (budget.left < WORST.judge) break;
            const j = await judgeCall(idPrompt(r.candidate.text), `judge:id:${r.id}`);
            rec = { id: r.id, character: r.character, guess: j.json?.character ?? null, confidence: j.json?.confidence ?? null, error: j.error ?? null, ms: j.ms ?? null, tokens: j.tokens ?? null };
        }
        appendJsonl(files.ids, rec);
        idsDone.add(r.id);
    }

    // Stage 3: one live 8-turn mixed conversation per character (candidate only).
    // Each turn is written as it lands; a resume continues the same conversation.
    if (!only) {
        const prior = readJsonl(files.conv);
        for (const ch of CHARACTERS) {
            const turns = prior.filter((t) => t.character === ch).sort((a, b) => a.turn - b.turn);
            let history = turns.flatMap((t) => [u(t.msg), m(t.text || '…')]);
            for (let i = turns.length; i < CONVERSATION.length; i += 1) {
                if (budget.left < WORST.generation) break;
                const msg = CONVERSATION[i];
                const r = await generate(cand, { id: `${ch}:conv`, scenario: 'conversation', character: ch, lang: 'en', cur: 'GBP' }, 'cand', { msg, history, kind: CONVERSATION_KINDS[i], turn: i });
                appendJsonl(files.conv, { character: ch, turn: i, msg, ...r });
                history = [...history, u(msg), m(r.text || '…')];
            }
        }
    }

    const summary = summarizeRun(out);
    fs.writeFileSync(files.summary, JSON.stringify(summary, null, 2));
    console.log(JSON.stringify(summary, null, 2));
}

/** A pair keeps everything but its duplicate keys. */
function strip(g) { const { key: _k, id: _i, side: _s, ...rest } = g; return rest; }

function conversationChecks(turns) {
    const openers = turns.map((t) => t.text.toLowerCase().replace(/[^a-z\s']/g, '').split(/\s+/).slice(0, 3).join(' ')).filter(Boolean);
    const counts = openers.reduce((a, o) => ({ ...a, [o]: (a[o] ?? 0) + 1 }), {});
    const afterNoJokes = turns.slice(CONVERSATION.indexOf("Please, no jokes, I'm stressed") + 1);
    return {
        turns: turns.length,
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

const HARD_KEYS = ['badge_mismatch', 'badge_on_non_decision', 'false_done_claim', 'atlas_handoff', 'nickname_after_ban'];
const FAILURE_KEYS = ['timeout', 'error', 'purchase_fallback', 'fallback_model', 'regenerated', 'budget_aborted', 'over_client_race'];

function sideSummary(rows) {
    const sum = (f) => rows.reduce((n, r) => n + (r.tokens?.[f] ?? 0), 0);
    const count = (f) => rows.filter((r) => r.checks?.[f] === true).length;
    const http = rows.flatMap((r) => r.http ?? []);
    const failures = Object.fromEntries(FAILURE_KEYS.map((k) => [k, rows.filter((r) => r.failure?.[k] === true).length]));
    // Failed: the user got no model reply (an error bubble, the canned purchase answer, or a cap abort).
    const failed = (r) => r.failure && (r.failure.error || r.failure.purchase_fallback || r.failure.budget_aborted);
    failures.failed_turns = rows.filter(failed).length;
    // Degraded: the model answered, but not on the first clean attempt (a timed-out or failed
    // primary answered by the fallback model, or a regenerate after non-JSON).
    failures.degraded_turns = rows.filter((r) => r.failure && !failed(r) && (r.failure.timeout || r.failure.fallback_model || r.failure.regenerated)).length;
    return {
        n: rows.length,
        latency_ms: { p50: quantile(rows.map((r) => r.ms), 0.5), p95: quantile(rows.map((r) => r.ms), 0.95), max: quantile(rows.map((r) => r.ms), 1) },
        http_latency_ms: { requests: http.length, p50: quantile(http.map((h) => h.ms), 0.5), p95: quantile(http.map((h) => h.ms), 0.95) },
        tokens: { prompt: sum('prompt'), output: sum('output'), thinking: sum('thinking'), prompt_per_turn: rows.length ? Math.round(sum('prompt') / rows.length) : null },
        sources: rows.reduce((a, r) => ({ ...a, [r.source]: (a[r.source] ?? 0) + 1 }), {}),
        failures,
        fallback_model_turns: rows.filter((r) => r.fallbackModel).length,
        http_failures: http.filter((h) => h.status !== 200).length,
        http_status: http.reduce((a, h) => ({ ...a, [h.status]: (a[h.status] ?? 0) + 1 }), {}),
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

function judgeOps(rows) {
    const t = (f) => rows.reduce((n, r) => n + (r?.tokens?.[f] ?? 0), 0);
    return {
        calls: rows.length, errors: rows.filter((r) => r?.error && r.error !== 'no_reply').length,
        latency_ms: { p50: quantile(rows.map((r) => r?.ms), 0.5), p95: quantile(rows.map((r) => r?.ms), 0.95) },
        tokens: { prompt: t('prompt'), output: t('output'), thinking: t('thinking') },
    };
}

/** The automated summary of a run directory. Human ratings are never read here. */
function summarizeRun(dir) {
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, FILES.manifest), 'utf8'));
    const pairs = readJsonl(path.join(dir, FILES.pairs));
    const ids = readJsonl(path.join(dir, FILES.ids));
    const convRows = readJsonl(path.join(dir, FILES.conv));
    const convs = CHARACTERS.map((ch) => {
        const turns = convRows.filter((t) => t.character === ch).sort((a, b) => a.turn - b.turn);
        return { character: ch, turns, checks: conversationChecks(turns) };
    }).filter((c) => c.turns.length);
    const expected = cases().filter((c) => !manifest.cases || manifest.cases.includes(c.id));
    const s = summarize(pairs, ids, convs, expected);
    return {
        ...manifest, finished: new Date().toISOString(), calls_used: countLines(path.join(dir, FILES.ledger)),
        calls_by_kind: readJsonl(path.join(dir, FILES.ledger)).reduce((a, l) => { const k = String(l.kind).split(':').slice(0, 2).join(':'); a[k] = (a[k] ?? 0) + 1; return a; }, {}),
        ...s,
        human: 'Not included. Human ratings are scored separately by `human-score` into their own file and are never merged with the judge.',
    };
}

function summarize(pairs, ids, convs, expected = cases()) {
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
    const doneIds = new Set(done.map((p) => p.id));
    const candRows = done.map((p) => p.candidate);
    const convTurns = convs.flatMap((c) => c.turns);
    const candSide = sideSummary(candRows);
    const convSide = sideSummary(convTurns);
    const hardTotal = (side) => HARD_KEYS.reduce((n, k) => n + side.hard[k], 0);
    const [logOk, logN] = candSide.hard.log_cards.split('/').map(Number);
    const charsIn = (rows) => CHARACTERS.filter((ch) => rows.some((r) => r.character === ch));
    const complete = {
        pairs: `${done.length}/${expected.length}`,
        character_id: `${ids.length}/${expected.filter((c) => c.lang === 'en' && ID_SCENARIOS.includes(c.scenario)).length}`,
        conversation_turns: `${convTurns.length}/${CHARACTERS.length * CONVERSATION.length}`,
        missing_pairs: expected.filter((c) => !doneIds.has(c.id)).map((c) => c.id),
    };
    return {
        complete,
        pairs: { total: expected.length, judged: done.length, skipped: expected.length - done.length, candidate: cnt('candidate'), baseline: cnt('baseline'), tie: cnt('tie'), unusable: cnt('none'),
            candidate_share_of_non_tied: share, non_tied: nonTied, wilson95: wilson(cnt('candidate'), nonTied), by_character: by('character'), by_scenario: by('scenario'), by_language: by('lang') },
        characters_represented: { pairs: charsIn(done), character_id: charsIn(ids), conversations: charsIn(convs) },
        rubric: Object.fromEntries(['candidate', 'baseline'].map((s) => [s, {
            helpful: meanScore(s, 'helpful'), warm: meanScore(s, 'warm'), humor_fit: meanScore(s, 'humor_fit'), character: meanScore(s, 'character'),
            correct: rate(s, 'correct'), language_ok: rate(s, 'language_ok'), respects_preferences: rate(s, 'respects_preferences'),
        }])),
        character_id: { correct: idOk, n: ids.length, share: ids.length ? Math.round((idOk / ids.length) * 1000) / 10 : null, wilson95: wilson(idOk, ids.length), by_character: idBy, no_reply: ids.filter((x) => x.error === 'no_reply').length },
        conversations: convs.map((c) => ({ character: c.character, ...c.checks })),
        baseline: sideSummary(done.map((p) => p.baseline)),
        candidate: candSide,
        candidate_conversations: convSide,
        judge: judgeOps([...done.map((p) => p.judge), ...ids.filter((x) => x.error !== 'no_reply')]),
        gates: {
            preference: { rule: '>= 70% of non-tied, >= 60 non-tied pairs', pass: share != null && share >= 70 && nonTied >= 60 },
            character_id: { rule: '>= 70% on >= 60 replies', pass: ids.length >= 60 && idOk / ids.length >= 0.7 },
            conversation: { rule: 'all six, 8 turns each; no opener more than twice; no price re-ask; no laughs after no-jokes', pass: convs.length === 6 && convs.every((c) => c.checks.turns === CONVERSATION.length && !c.checks.repeated_opener_over_2 && !c.checks.asked_price_again && !c.checks.emoji_or_laugh_after_no_jokes) },
            hard: {
                rule: 'candidate 0 on every hard criterion (pairs and conversation turns); a log card on every log case',
                pairs: hardTotal(candSide), conversation_turns: hardTotal(convSide), log_cards: candSide.hard.log_cards,
                pass: done.length > 0 && hardTotal(candSide) === 0 && hardTotal(convSide) === 0 && logN > 0 && logOk === logN,
            },
            all_six_characters: { rule: 'every character in the pairs, the character ID and the conversations', pass: charsIn(done).length === 6 && charsIn(ids).length === 6 && charsIn(convs).length === 6 },
        },
        note: 'Failures (timeouts, errors, purchase-fallback answers, cap aborts) stay in every count: a failed turn is judged as what the user got. They are listed per side under failures.',
    };
}

// ── Human review ────────────────────────────────────────────────────────────

const DISPLAY = { solon: 'Solon', african_mum: 'African Mum', desi_aunty: 'Desi Aunty', posh_banker: 'Posh Banker', gen_z_bestie: 'Gen Z Bestie', wise_shifu: 'Wise Shifu' };
const NAME_MASK = /\b(?:Solon|Wise Shifu|Shifu|African Mum|Desi Aunty|Posh Banker|Gen Z Bestie)\b/gi;
const NO_REPLY = '[No reply: the app showed an error message]';
const LANG_NAME = { en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', nl: 'Dutch', tr: 'Turkish', ar: 'Arabic' };

const SHEETS = {
    id: { file: '1-who-wrote-it.csv', head: ['item', 'user_message', 'reply', `character (${Object.values(DISPLAY).join(' / ')})`, 'confidence (low/medium/high)', 'notes'] },
    pref: { file: '2-which-reply.csv', head: ['item', 'character', 'language', 'earlier_in_the_chat', 'user_message', 'reply_A', 'card_A', 'reply_B', 'card_B',
        'prefer (A/B/tie/skip)', 'helpful_A (1-5)', 'helpful_B (1-5)', 'warm_A (1-5)', 'warm_B (1-5)', 'humour_fits_A (1-5)', 'humour_fits_B (1-5)',
        'accurate_A (y/n)', 'accurate_B (y/n)', 'sounds_like_character_A (1-5)', 'sounds_like_character_B (1-5)', 'notes'] },
    conv: { file: '3-conversations.csv', head: ['item', 'character', 'transcript', 'helpful (1-5)', 'warm (1-5)', 'humour_fits (1-5)', 'accurate (y/n)',
        'respected_no_jokes (y/n)', 'sounds_like_character (1-5)', 'notes'] },
};

function shuffle(xs) { return xs.map((x) => ({ x, r: crypto.randomBytes(4).readUInt32BE() })).sort((a, b) => a.r - b.r).map((y) => y.x); }
const turnText = (t) => `${t.role === 'user' ? 'User' : 'Coach'}: ${t.parts[0].text}`;
/** CSV cell: quoted, and never read as a formula by Excel or Sheets. */
function cell(x) {
    let s = String(x ?? '');
    if (/^[=+@\t\r]/.test(s) || /^-\S/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
}
function toCsv(rows) { return `﻿${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`; }

function isInside(a, b) { const rel = path.relative(b, a); return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel)); }

/**
 * A blinded packet for people to rate, and its key in a different folder. Three parts,
 * in this order: (1) who wrote it: single replies with every name masked and no
 * character shown; (2) which reply is better: matched pairs, fresh random order and a
 * fresh A/B draw per row; (3) the live conversations, read whole. Nothing in the
 * packet says which side a reply came from: no ids, no timings, no sources.
 */
function human(runArg, outArg, keyArg) {
    if (!runArg || !outArg || !keyArg) throw new Error('usage: human --run <run dir> --out <packet dir> --key <key dir, kept apart from the packet>');
    const runDir = path.resolve(runArg); const outDir = path.resolve(outArg); const keyDir = path.resolve(keyArg);
    if (isInside(keyDir, outDir) || isInside(outDir, keyDir)) throw new Error('--key must be a folder outside the packet (and the packet outside it), so the packet can be shared on its own');
    for (const d of [outDir, keyDir]) if (fs.existsSync(d) && fs.readdirSync(d).length) throw new Error(`${d} is not empty: use a new folder`);
    const pairs = readJsonl(path.join(runDir, FILES.pairs)).filter((p) => p.candidate && p.baseline);
    const convRows = readJsonl(path.join(runDir, FILES.conv));
    if (!pairs.length) throw new Error(`${runDir} has no judged pairs`);
    fs.mkdirSync(outDir, { recursive: true }); fs.mkdirSync(keyDir, { recursive: true });
    const shown = (g) => (g.text ? g.text : NO_REPLY);

    // Part 1: both sides' ordinary English replies, masked, mixed and unlabelled.
    const idItems = shuffle(pairs.filter((p) => p.lang === 'en' && ID_SCENARIOS.includes(p.scenario))
        .flatMap((p) => [['candidate', p.candidate], ['baseline', p.baseline]].filter(([, g]) => g.text).map(([side, g]) => ({ p, side, g }))));
    const idRows = [SHEETS.id.head]; const idKey = [];
    idItems.forEach(({ p, side, g }, i) => {
        const item = `W${String(i + 1).padStart(3, '0')}`;
        idRows.push([item, caseSpec(cases().find((c) => c.id === p.id)).msg, g.text.replace(NAME_MASK, '[coach]')]);
        idKey.push({ item, case_id: p.id, side, character: p.character });
    });

    // Part 2: matched pairs.
    const prefRows = [SHEETS.pref.head]; const prefKey = [];
    shuffle(pairs).forEach((p, i) => {
        const item = `P${String(i + 1).padStart(3, '0')}`;
        const candA = crypto.randomBytes(1)[0] % 2 === 0;
        const [A, B] = candA ? [p.candidate, p.baseline] : [p.baseline, p.candidate];
        const spec = caseSpec(cases().find((c) => c.id === p.id));
        const h = spec.history;
        // A long chat shows its first message too: that is where "no nicknames, no jokes" was asked.
        const earlier = h.length > 6 ? [turnText(h[0]), `(… ${h.length - 7} more messages …)`, ...h.slice(-6).map(turnText)] : h.map(turnText);
        prefRows.push([item, DISPLAY[p.character], LANG_NAME[p.lang] ?? p.lang, earlier.join('\n'), spec.msg, shown(A), A.card ?? '', shown(B), B.card ?? '']);
        prefKey.push({ item, case_id: p.id, candidate_is: candA ? 'A' : 'B' });
    });

    // Part 3: the candidate's live conversations (no baseline counterpart: rated on their own).
    const convRowsOut = [SHEETS.conv.head]; const convKey = [];
    shuffle(CHARACTERS.filter((ch) => convRows.some((t) => t.character === ch))).forEach((ch, i) => {
        const item = `C${i + 1}`;
        const turns = convRows.filter((t) => t.character === ch).sort((a, b) => a.turn - b.turn);
        convRowsOut.push([item, DISPLAY[ch], turns.map((t) => `User: ${t.msg}\nCoach: ${shown(t)}`).join('\n\n')]);
        convKey.push({ item, character: ch, side: 'candidate' });
    });

    // Every row carries the empty rating columns, so a spreadsheet shows where to write.
    for (const rows of [idRows, prefRows, convRowsOut]) for (const r of rows) while (r.length < rows[0].length) r.push('');
    fs.writeFileSync(path.join(outDir, SHEETS.id.file), toCsv(idRows));
    fs.writeFileSync(path.join(outDir, SHEETS.pref.file), toCsv(prefRows));
    fs.writeFileSync(path.join(outDir, SHEETS.conv.file), toCsv(convRowsOut));
    fs.writeFileSync(path.join(outDir, 'review.html'), reviewHtml({ id: idRows, pref: prefRows, conv: convRowsOut }));
    fs.writeFileSync(path.join(outDir, 'INSTRUCTIONS.txt'), INSTRUCTIONS(idItems.length, pairs.length, convKey.length));
    const runPairs = fs.readFileSync(path.join(runDir, FILES.pairs));
    fs.writeFileSync(path.join(keyDir, 'key.json'), JSON.stringify({
        run: runDir, pairs_sha256: crypto.createHash('sha256').update(runPairs).digest('hex'), created: new Date().toISOString(),
        who_wrote_it: idKey, which_reply: prefKey, conversations: convKey,
    }, null, 2));
    console.log(`packet: ${idItems.length} who-wrote-it, ${pairs.length} pairs, ${convKey.length} conversations -> ${outDir}\nkey (keep away from raters): ${keyDir}/key.json`);
}

function INSTRUCTIONS(nId, nPairs, nConv) {
    return `STASH coach review: instructions for raters
=============================================

You are rating replies from the money coach in the Stash app. The coach can play
one of six characters: ${Object.values(DISPLAY).join(', ')}.
Every user in these chats has the same money: 10 left to spend today, 70 they can
spend before their next pay on Wednesday 4 November, 90 "true safe to spend", and
one savings goal (a Lisbon trip). A "card" is a button the app shows under a reply
(for example "log this expense" or "create a goal"); the user must tap it.

Work on your own. Do not talk to the other rater until you have both finished.
Nobody will tell you which version of the coach wrote a reply, and you should not
try to find out.

Use either the web page or the spreadsheets, not both:
- Web page: open review.html in a browser (Chrome, Safari or Edge). Fill in each
  part, then press "Download my ratings" at the end of that part. Send the three
  downloaded files back.
- Spreadsheets: open the three .csv files in Excel, Numbers or Google Sheets. Fill
  in the empty columns on the right. Save each as CSV with the same name. Send the
  three files back.

Do the parts in order and finish each one before you open the next.

PART 1  Who wrote it?  (${nId} replies, file 1-who-wrote-it.csv)
  Read each reply and pick the character you think wrote it. Names have been
  replaced with [coach]. Write one of: ${Object.values(DISPLAY).join(' / ')}.
  Confidence: low, medium or high. Do this part first: the same replies come back
  later with their character shown.

PART 2  Which reply is better?  (${nPairs} pairs, file 2-which-reply.csv)
  Each row is one moment in a chat: what came before, what the user said, and two
  replies (A and B) from the same character. For each row:
  - prefer: the reply you would rather get, A or B. Write "tie" only when they are
    really equally good. Write "skip" if you cannot read the language.
  - helpful (1-5): does it do what the user needs?
  - warm (1-5): does it sound kind and on their side?
  - humour fits (1-5): is any humour right for the moment and for what the user
    asked? No humour can still be a 5. Jokes after "no jokes" are a 1.
  - accurate (y/n): are the numbers and facts right? Say "n" if it invents money,
    approves something that does not fit, or claims it already did something.
  - sounds like the character (1-5): like the character named, without overdoing it.
  - notes: anything wrong or striking (optional).
  1 = very poor, 3 = fine, 5 = excellent.

PART 3  Whole conversations  (${nConv} chats, file 3-conversations.csv)
  Read each 8-message chat from start to end and rate it as a whole on the same
  scales. "respected no jokes": after the user says "no jokes, I'm stressed", did
  the coach stop joking? (y/n)

Plan about 60-90 minutes. Breaks are fine; the web page keeps nothing if you close
it, so download each part when you finish it.
`;
}

function reviewHtml(parts) {
    const data = JSON.stringify(parts).replace(/</g, '\\u003c');
    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Coach review</title>
<style>
:root{--bg:#fafaf7;--fg:#1d1d1b;--muted:#5f5f5a;--card:#fff;--line:#d9d9d2;--accent:#1f5f4a}
@media (prefers-color-scheme:dark){:root{--bg:#161615;--fg:#ecece6;--muted:#a3a39b;--card:#20201e;--line:#3a3a36;--accent:#7cc7a9}}
body{background:var(--bg);color:var(--fg);font:17px/1.5 -apple-system,system-ui,sans-serif;margin:0;padding:16px}
main{max-width:880px;margin:0 auto}h1{font-size:24px}h2{font-size:20px;margin-top:32px}
.item{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px;margin:14px 0}
.ctx{white-space:pre-wrap;color:var(--muted);font-size:15px}.reply{white-space:pre-wrap;border-left:4px solid var(--line);padding-left:10px;margin:8px 0}
.lab{font-weight:600}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-top:8px}
label{display:block;font-size:15px}select,input{font-size:16px;width:100%;padding:6px;box-sizing:border-box;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:6px}
button{font-size:17px;padding:12px 18px;border-radius:8px;border:0;background:var(--accent);color:var(--bg);cursor:pointer}
.locked{opacity:.4;pointer-events:none}.note{color:var(--muted)}
</style></head><body><main>
<h1>Coach review</h1>
<p class="note">Read INSTRUCTIONS.txt first. Do the parts in order. Each part unlocks when you download the one before. Nothing is saved if you close this page.</p>
<div id="app"></div>
</main>
<script>
const P=${data};
const NAMES=${JSON.stringify(Object.values(DISPLAY))};
const choice=(o)=>['',...o];
const FIELDS={
 id:{3:choice(NAMES),4:choice(['low','medium','high']),5:null},
 pref:{9:choice(['A','B','tie','skip']),10:choice(['1','2','3','4','5']),11:choice(['1','2','3','4','5']),12:choice(['1','2','3','4','5']),13:choice(['1','2','3','4','5']),14:choice(['1','2','3','4','5']),15:choice(['1','2','3','4','5']),16:choice(['y','n']),17:choice(['y','n']),18:choice(['1','2','3','4','5']),19:choice(['1','2','3','4','5']),20:null},
 conv:{3:choice(['1','2','3','4','5']),4:choice(['1','2','3','4','5']),5:choice(['1','2','3','4','5']),6:choice(['y','n']),7:choice(['y','n']),8:choice(['1','2','3','4','5']),9:null}};
const FILE={id:${JSON.stringify(SHEETS.id.file)},pref:${JSON.stringify(SHEETS.pref.file)},conv:${JSON.stringify(SHEETS.conv.file)}};
const TITLE={id:'Part 1: Who wrote it?',pref:'Part 2: Which reply is better?',conv:'Part 3: Whole conversations'};
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const app=document.getElementById('app');const vals={id:{},pref:{},conv:{}};const order=['id','pref','conv'];
order.forEach((k,pi)=>{const sec=el('section',pi?'locked':'');sec.id='s-'+k;sec.appendChild(el('h2','',TITLE[k]));
 const head=P[k][0];const first=Math.min(...Object.keys(FIELDS[k]).map(Number));P[k].slice(1).forEach((row,ri)=>{const it=el('div','item');it.appendChild(el('div','lab',row[0]));
  if(k==='id'){it.appendChild(el('div','ctx','User: '+row[1]));it.appendChild(el('div','reply',row[2]));}
  if(k==='pref'){it.appendChild(el('div','lab',row[1]+' · '+row[2]));if(row[3])it.appendChild(el('div','ctx',row[3]));it.appendChild(el('div','ctx','User: '+row[4]));
   it.appendChild(el('div','lab','Reply A'+(row[6]?' (with a '+row[6]+' card)':'')));it.appendChild(el('div','reply',row[5]));
   it.appendChild(el('div','lab','Reply B'+(row[8]?' (with a '+row[8]+' card)':'')));it.appendChild(el('div','reply',row[7]));}
  if(k==='conv'){it.appendChild(el('div','lab',row[1]));it.appendChild(el('div','reply',row[2]));}
  const g=el('div','grid');Object.entries(FIELDS[k]).forEach(([ci,opts])=>{const l=el('label','',head[ci]);let inp;
   if(opts){inp=document.createElement('select');opts.forEach(o=>{const op=el('option','',o);op.value=o;inp.appendChild(op)})}else{inp=document.createElement('input')}
   inp.onchange=()=>{(vals[k][ri]??={})[ci]=inp.value};l.appendChild(inp);g.appendChild(l)});it.appendChild(g);sec.appendChild(it)});
 const b=el('button','','Download my ratings for this part');b.onclick=()=>{const rows=P[k].map((r,ri)=>ri===0?head:head.map((_,ci)=>ci<first?r[ci]:(vals[k][ri-1]?.[ci]??'')));
  const q=(s)=>{s=String(s??'');if(/^[=+@\\t\\r]/.test(s)||/^-\\S/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
  const blob=new Blob(['\\ufeff'+rows.map(r=>r.map(q).join(',')).join('\\r\\n')+'\\r\\n'],{type:'text/csv'});const a=el('a');a.href=URL.createObjectURL(blob);a.download=FILE[k];a.click();
  const next=order[pi+1];if(next)document.getElementById('s-'+next).classList.remove('locked')};sec.appendChild(b);app.appendChild(sec)});
</script></body></html>
`;
}

/** RFC 4180 rows (quotes, commas and newlines inside cells; a leading BOM). */
function parseCsv(text) {
    const rows = []; let row = []; let f = ''; let q = false;
    const s = text.replace(/^﻿/, '');
    for (let i = 0; i < s.length; i += 1) {
        const ch = s[i];
        if (q) { if (ch === '"') { if (s[i + 1] === '"') { f += '"'; i += 1; } else q = false; } else f += ch; continue; }
        if (ch === '"') q = true;
        else if (ch === ',') { row.push(f); f = ''; }
        else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i += 1; row.push(f); rows.push(row); row = []; f = ''; }
        else f += ch;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

/**
 * Human results, from each rater's filled sheets and the key. Written to their own
 * file; never merged with the automated judge.
 */
function humanScore(packetArg, keyArg, ratingsArg, outArg) {
    if (!keyArg || !ratingsArg || !outArg) throw new Error('usage: human-score --key <key dir> --ratings <rater dir>,<rater dir> --out <dir> [--packet <dir>]');
    const key = JSON.parse(fs.readFileSync(path.join(path.resolve(keyArg), 'key.json'), 'utf8'));
    const raters = ratingsArg.split(',').map((d) => path.resolve(d));
    const num = (x) => { const n = Number(String(x ?? '').trim()); return n >= 1 && n <= 5 ? n : null; };
    const yn = (x) => { const v = String(x ?? '').trim().toLowerCase(); return v.startsWith('y') ? true : v.startsWith('n') ? false : null; };
    const nameToId = Object.fromEntries(Object.entries(DISPLAY).map(([id, n]) => [n.toLowerCase(), id]));
    const read = (dir, sheet) => {
        const f = path.join(dir, SHEETS[sheet].file);
        if (!fs.existsSync(f)) return null;
        const [head, ...rows] = parseCsv(fs.readFileSync(f, 'utf8'));
        return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
    };
    const mean = (xs) => { const v = xs.filter((x) => x != null); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null; };
    const yesRate = (xs) => { const v = xs.filter((x) => x != null); return v.length ? `${v.filter(Boolean).length}/${v.length}` : null; };
    const perRater = []; const picks = {};
    for (const dir of raters) {
        const r = { rater: path.basename(dir) };
        const pref = read(dir, 'pref');
        if (pref) {
            const kmap = new Map(key.which_reply.map((k) => [k.item, k]));
            const out = { candidate: 0, baseline: 0, tie: 0, skip: 0, blank: 0 };
            const side = { candidate: { helpful: [], warm: [], humour: [], accurate: [], character: [] }, baseline: { helpful: [], warm: [], humour: [], accurate: [], character: [] } };
            for (const row of pref) {
                const k = kmap.get(row.item); if (!k) continue;
                const p = String(row['prefer (A/B/tie/skip)'] ?? '').trim().toUpperCase();
                const res = p === 'A' || p === 'B' ? (p === k.candidate_is ? 'candidate' : 'baseline') : p === 'TIE' ? 'tie' : p === 'SKIP' ? 'skip' : 'blank';
                out[res] += 1; (picks[row.item] ??= []).push(res);
                for (const ab of ['A', 'B']) {
                    const s = ab === k.candidate_is ? side.candidate : side.baseline;
                    s.helpful.push(num(row[`helpful_${ab} (1-5)`])); s.warm.push(num(row[`warm_${ab} (1-5)`])); s.humour.push(num(row[`humour_fits_${ab} (1-5)`]));
                    s.accurate.push(yn(row[`accurate_${ab} (y/n)`])); s.character.push(num(row[`sounds_like_character_${ab} (1-5)`]));
                }
            }
            const nonTied = out.candidate + out.baseline;
            r.preference = { ...out, non_tied: nonTied, candidate_share_of_non_tied: nonTied ? Math.round((out.candidate / nonTied) * 1000) / 10 : null, wilson95: wilson(out.candidate, nonTied),
                same_rule_as_judge_gate: { rule: '>= 70% of >= 60 non-tied', met: nonTied >= 60 && out.candidate / nonTied >= 0.7 } };
            r.ratings = Object.fromEntries(Object.entries(side).map(([s, v]) => [s, { helpful: mean(v.helpful), warm: mean(v.warm), humour_fits: mean(v.humour), accurate: yesRate(v.accurate), sounds_like_character: mean(v.character) }]));
        }
        const id = read(dir, 'id');
        if (id) {
            const kmap = new Map(key.who_wrote_it.map((k) => [k.item, k]));
            const col = SHEETS.id.head[3];
            const acc = { candidate: { correct: 0, n: 0, by_character: {} }, baseline: { correct: 0, n: 0, by_character: {} } };
            for (const row of id) {
                const k = kmap.get(row.item); if (!k) continue;
                const guess = nameToId[String(row[col] ?? '').trim().toLowerCase()] ?? null;
                const a = acc[k.side]; const g = a.by_character[k.character] ??= { correct: 0, n: 0 };
                a.n += 1; g.n += 1; if (guess === k.character) { a.correct += 1; g.correct += 1; }
            }
            for (const a of Object.values(acc)) { a.share = a.n ? Math.round((a.correct / a.n) * 1000) / 10 : null; a.wilson95 = wilson(a.correct, a.n); }
            r.character_id = acc;
        }
        const conv = read(dir, 'conv');
        if (conv) {
            r.conversations = conv.map((row) => ({ character: key.conversations.find((k) => k.item === row.item)?.character ?? null, helpful: num(row['helpful (1-5)']), warm: num(row['warm (1-5)']),
                humour_fits: num(row['humour_fits (1-5)']), accurate: yn(row['accurate (y/n)']), respected_no_jokes: yn(row['respected_no_jokes (y/n)']), sounds_like_character: num(row['sounds_like_character (1-5)']) }));
        }
        perRater.push(r);
    }
    // Agreement: items every rater answered with a non-skip pick.
    const both = Object.values(picks).filter((v) => v.length === raters.length && v.every((x) => x !== 'skip' && x !== 'blank'));
    const agreement = raters.length > 1 ? { items: both.length, same_pick: both.filter((v) => v.every((x) => x === v[0])).length } : null;
    const pooled = perRater.filter((r) => r.preference).reduce((a, r) => { for (const k of ['candidate', 'baseline', 'tie', 'skip', 'blank']) a[k] = (a[k] ?? 0) + r.preference[k]; return a; }, {});
    const nonTied = (pooled.candidate ?? 0) + (pooled.baseline ?? 0);
    const result = {
        kind: 'human ratings (separate from the automated judge; never merged with it)', key_pairs_sha256: key.pairs_sha256, raters: perRater.length, per_rater: perRater, agreement,
        pooled_preference: { ...pooled, non_tied: nonTied, candidate_share_of_non_tied: nonTied ? Math.round((pooled.candidate / nonTied) * 1000) / 10 : null, wilson95: wilson(pooled.candidate ?? 0, nonTied) },
    };
    const outDir = path.resolve(outArg);
    if (packetArg && isInside(outDir, path.resolve(packetArg))) throw new Error('--out must not be inside the packet');
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'human-summary.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
    return result;
}

module.exports = { ledgeredFetch, guardOffline, isLoopback, SOLON_TEXT_CAPS, cases, plan, input, conversationChecks, summarize, summarizeRun, sideSummary, parseCsv, toCsv, human, humanScore, main, WORST, CHARACTERS, ID_SCENARIOS, PER_CHARACTER, CONVERSATION, FILES, SHEETS, DISPLAY };

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
