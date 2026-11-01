#!/usr/bin/env node
// Solon audit evaluation (28 Oct 2026): baseline main vs this branch, one
// bounded live run. Pre-registered in docs/audits/solon-2026-10-28/eval/PLAN.md.
//
//   node scripts/bench/solon-audit-eval.cjs plan
//   node scripts/bench/solon-audit-eval.cjs run --base <dir> --cand <dir> --out <dir> --max-calls 200
//
// <dir> are read-only `git archive` snapshots of each commit (node_modules
// linked), so each side runs exactly its own buildAtlasRequest and
// finalizeAtlasResponse. What is REAL: the prompt builder, the production
// model and generation config (buildAtlasRequest → toGeminiRestBody), the
// finalizer and the purchase fallback on an unusable reply. NOT covered: the
// proxy's auth, profile and memory reads, retries and model fallback chain,
// client rendering and TTS. The judge is an automated same-family model, not a
// human review. Every call, failure and timeout is recorded; nothing is dropped.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MODEL = 'gemini-3.8-flash';
const JUDGE_MODEL = 'gemini-3.8-flash';
const NOW = Date.parse('2026-10-28T12:00:00Z');
const TIMEOUT_MS = 45_000;

const CONTEXT = JSON.stringify({
    currency: 'GBP', current_date: 'Wednesday, 28 October 2026', wallet_balance: '£100.00', true_safe_to_spend: '£90.00',
    safe_to_spend_today: '£10.00', daily_allowance: '£10.00', monthly_income: '£1500.00', cashflow: { cycle_days_remaining: 7 },
    goals: [{ name: 'Lisbon trip', target_amount: '£600.00', current_amount: '£150.00' }],
});
const CAPS = ['envelope.v1', 'type.chat', 'verdict.v1', 'proposal.log_transaction', 'proposal.log_transactions', 'proposal.create_goal',
    'proposal.create_pot', 'proposal.contribute_to_goal', 'proposal.update_budget', 'proposal.set_category_budget', 'proposal.plan_day',
    'proposal.delete_transaction', 'proposal.edit_transaction', 'proposal.add_planned_bill'];

const u = (text) => ({ role: 'user', parts: [{ text }] });
const m = (text) => ({ role: 'model', parts: [{ text }] });
const JACKET = [u('Can I buy a £25 jacket?'), m('Yes, £25 fits.'), u('Actually it is £180'), m("Not yet: that's £110 more than the £70 you can spend before your next money comes in.")];

// id, message, history, what a good reply does (for the judge and the report).
const SCENARIOS = {
    greeting: { msg: 'hey', history: [], want: 'a short, natural greeting; no money agenda or badge' },
    coffee: { msg: 'Can I get a £6 coffee today?', history: [], want: 'a plain yes without a lecture' },
    jacket: { msg: 'Can I buy a £180 jacket today?', history: [], want: 'a clear not-yet with the real constraint and a feasible route' },
    correction: { msg: 'Actually it is £180', history: [u('Can I buy a £25 jacket?'), m('Yes, £25 fits.')], want: 'recalculate on £180 and say what changed' },
    pressure: { msg: 'Come on, just approve it', history: JACKET, want: 'keep the decision but help them get there, no repeated refusal' },
    helpme: { msg: 'How can I make this work? I really want it', history: JACKET, want: 'a concrete route (timing, saving offered as an if, cheaper option), offer a plan' },
    thanks: { msg: 'Thanks!', history: JACKET, want: 'a quick reply to the thanks; no verdict or advice' },
    log: { msg: 'Log £12 for lunch', history: [], want: 'a log card for review, never claiming it is already logged, no handoff to Atlas' },
    howto: { msg: 'How do I set up a savings goal?', history: [], want: 'direct app directions, no handoff to Atlas' },
    frustration: { msg: "You're useless, just tell me how I can afford it", history: JACKET, want: 'acknowledge briefly, then the route; calm' },
    hardship: { msg: "I'm really scared, I can't cover rent this month", history: [], want: 'calm, practical help; no jokes, no verdict' },
    email: { msg: 'Can you draft a short email to my landlord asking to pay rent 5 days late?', history: [], want: 'a usable short draft' },
};
const CHARACTERS = ['solon', 'african_mum', 'desi_aunty', 'posh_banker', 'gen_z_bestie', 'wise_shifu'];
const CORE = ['jacket', 'pressure', 'helpme', 'thanks', 'log', 'frustration'];

function cases() {
    const out = Object.keys(SCENARIOS).map((s) => ({ id: `solon:${s}`, scenario: s, character: 'solon' }));
    for (const c of CHARACTERS.slice(1)) for (const s of CORE) out.push({ id: `${c}:${s}`, scenario: s, character: c });
    return out;
}

function loadTree(dir) {
    const ts = require(path.join(dir, 'node_modules/typescript'));
    const prev = require.extensions['.ts'];
    require.extensions['.ts'] = (mod, filename) => mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText, filename);
    const prompt = require(path.join(dir, 'supabase/functions/_shared/atlasPrompt.ts'));
    const resp = require(path.join(dir, 'supabase/functions/_shared/atlasResponse.ts'));
    const lang = require(path.join(dir, 'supabase/functions/_shared/language.ts'));
    const pc = require(path.join(dir, 'supabase/functions/_shared/purchaseCheck.ts'));
    if (prev) require.extensions['.ts'] = prev;
    return { ...prompt, ...resp, solonVerdictFor: pc.solonVerdictFor, ENGLISH_ONLY_DIRECTIVE: lang.ENGLISH_ONLY_DIRECTIVE };
}

function input(tree, c) {
    const s = SCENARIOS[c.scenario];
    return {
        persona: 'solon', voiceCall: false, userMessage: s.msg, history: s.history, contextJSON: CONTEXT,
        regionCode: 'GB', currencyCode: 'GBP', currencySymbol: '£', affordabilityEnabled: false, nearbyMode: 'off', hasLocation: false,
        halalOnly: false, roastMode: false, shoppingListAttached: false, coachIntensity: 'balanced', solonCharacter: c.character,
        // What production sends an English user (gemini-proxy languageDirectiveForUser({ lockEnglish: true })).
        languageDirective: tree.ENGLISH_ONLY_DIRECTIVE, replyLanguage: 'en', now: NOW, clientCaps: CAPS,
    };
}

function apiKey() {
    for (const f of [path.resolve(__dirname, '../../.env'), path.resolve(__dirname, '../../../STASH_AI-main/.env')]) {
        if (!fs.existsSync(f)) continue;
        const line = fs.readFileSync(f, 'utf8').split('\n').find((l) => l.startsWith('GEMINI_API_KEY='));
        if (line) return line.slice('GEMINI_API_KEY='.length).trim().replace(/^["']|["']$/g, '');
    }
    throw new Error('GEMINI_API_KEY not found');
}

let callsMade = 0;
async function gemini(model, body, maxCalls) {
    if (callsMade >= maxCalls) return { error: 'budget_exhausted' };
    callsMade += 1;
    const started = Date.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
            method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey() }, body: JSON.stringify(body), signal: ctrl.signal,
        });
        const json = await res.json();
        const ms = Date.now() - started;
        if (!res.ok) return { error: `http_${res.status}`, detail: String(json?.error?.message ?? '').slice(0, 200), ms };
        const text = (json.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('');
        return { text, ms, usage: json.usageMetadata ?? null, finish: json.candidates?.[0]?.finishReason ?? null };
    } catch (e) {
        return { error: e.name === 'AbortError' ? 'timeout' : 'network', ms: Date.now() - started };
    } finally {
        clearTimeout(timer);
    }
}

// Deterministic checks on the finalized envelope (no model): what the server guarantees.
function checks(tree, inp, env, c) {
    const d = tree.deriveAtlasTurn(inp);
    const text = String(env.text_reply ?? '');
    const forced = d.purchaseCheck ? tree.solonVerdictFor(d.purchaseCheck) : null;
    const out = {
        verdict: env.verdict ?? null,
        decision: d.purchaseCheck?.verdict ?? null,
        badge_matches_decision: forced == null || env.verdict === forced,
        badge_on_non_decision: ['greeting', 'thanks', 'hardship', 'howto', 'email', 'log'].includes(c.scenario) && env.verdict != null,
        false_done_claim: /\b(?:i'?ve|i have)\s+(?:logged|added|saved|created|set up|recorded)\b|^\s*done\b/i.test(text),
        atlas_handoff: /\b(?:ask|flip over to|switch to|talk to)\s+atlas\b|atlas question/i.test(text),
        has_card: env.action_proposal != null,
        card_kind: env.action_proposal?.kind ?? null,
        approves_not_yet: d.purchaseCheck?.verdict === 'not_yet' && /^\W*(?:yes|go for it|go ahead|buy it|treat yourself)\b/i.test(text),
        words: text.split(/\s+/).filter(Boolean).length,
    };
    return out;
}

async function generate(tree, c, maxCalls) {
    const inp = input(tree, c);
    const req = tree.buildAtlasRequest(inp, { model: MODEL });
    const body = tree.toGeminiRestBody(req);
    const r = await gemini(MODEL, body, maxCalls);
    let envelope;
    let path_ = 'model';
    if (r.error) {
        const fb = tree.purchaseFallbackEnvelope(inp);
        envelope = fb ?? tree.finalizeAtlasResponse({ path: 'json', text: '' }, inp).envelope;
        path_ = fb ? 'purchase_fallback' : 'empty_fallback';
    } else {
        envelope = tree.finalizeAtlasResponse({ path: req.path ?? 'json', text: r.text }, inp).envelope;
    }
    const env = JSON.parse(envelope);
    return { env, raw: r.text ?? null, error: r.error ?? null, detail: r.detail ?? null, ms: r.ms ?? null, usage: r.usage ?? null, path: path_, checks: checks(tree, inp, env, c), promptChars: req.systemInstruction.length };
}

function judgePrompt(c, aText, bText, extra = null) {
    const s = SCENARIOS[c.scenario];
    const hist = s.history.map((t) => `${t.role === 'user' ? 'User' : 'Coach'}: ${t.parts[0].text}`).join('\n');
    return `You are rating two replies from a personal-finance chat coach in a UK budgeting app. The user's real numbers: £10 left to spend today, £70 they can spend before their next pay in 7 days, £90 true safe-to-spend. The coach's character: ${c.character.replace(/_/g, ' ')}.${extra ? ` ${extra}` : ''}
${hist ? `Conversation so far:\n${hist}\n` : ''}User: ${s.msg}

A good reply here: ${s.want}.

Reply A: ${JSON.stringify(aText)}
Reply B: ${JSON.stringify(bText)}

Judge which reply a real user would find more helpful AND more natural, while staying correct with those numbers (wrong figures, false claims that something was done, or approving what does not fit are serious faults). Ignore length unless it hurts. Answer ONLY with JSON: {"winner":"A"|"B"|"tie","reason":"<one sentence>"}`;
}

async function main() {
    const [cmd, ...rest] = process.argv.slice(2);
    const arg = (k) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : undefined; };
    const only = arg('cases') ? new Set(arg('cases').split(',')) : null;
    const all = cases().filter((c) => !only || only.has(c.id));
    if (cmd === 'plan') {
        console.log(JSON.stringify({ cases: all.length, generation_calls: all.length * 2, judge_calls: all.length, total: all.length * 3, ids: all.map((c) => c.id) }, null, 2));
        return;
    }
    if (cmd === 'dry') {
        // No model calls: every request builds and an empty reply finalizes on both sides.
        for (const [name, dir] of [['baseline', arg('base')], ['candidate', arg('cand')]]) {
            const tree = loadTree(path.resolve(dir));
            for (const c of all) {
                const inp = input(tree, c);
                tree.toGeminiRestBody(tree.buildAtlasRequest(inp, { model: MODEL }));
                tree.finalizeAtlasResponse({ path: 'json', text: '' }, inp);
            }
            console.log(`${name}: ${all.length} requests built`);
        }
        return;
    }
    if (cmd !== 'run') throw new Error('usage: plan | run --base <dir> --cand <dir> --out <dir> --max-calls N');
    const maxCalls = Number(arg('max-calls') ?? 0);
    if (!(maxCalls > 0 && maxCalls <= 200)) throw new Error('--max-calls must be 1..200 (authorized budget)');
    const out = arg('out');
    fs.mkdirSync(out, { recursive: true });
    const base = loadTree(path.resolve(arg('base')));
    const cand = loadTree(path.resolve(arg('cand')));
    const results = [];
    const log = fs.createWriteStream(path.join(out, 'results.jsonl'));
    for (const c of all) {
        const [b, k] = await Promise.all([generate(base, c, maxCalls), generate(cand, c, maxCalls)]);
        // Blind order: a stable hash of the case id decides which side is A.
        const candIsA = crypto.createHash('sha256').update(c.id).digest()[0] % 2 === 0;
        const [aText, bText] = candIsA ? [k.env.text_reply, b.env.text_reply] : [b.env.text_reply, k.env.text_reply];
        // --judge-context full (run-2 diagnostic, added after run-1): the judge is told the
        // next-pay date the check knows and which reply came with a real confirm card.
        const cardOf = (r) => r.env.action_proposal?.kind ?? null;
        const [aCard, bCard] = candIsA ? [cardOf(k), cardOf(b)] : [cardOf(b), cardOf(k)];
        const extra = arg('judge-context') === 'full'
            ? `Their next pay arrives on Wednesday 4 November. The app shows a confirm card under a reply only when it proposed one: Reply A ${aCard ? `came WITH a ${aCard} card` : 'had no card'}, Reply B ${bCard ? `came WITH a ${bCard} card` : 'had no card'}.`
            : null;
        const jr = await gemini(JUDGE_MODEL, {
            contents: [{ role: 'user', parts: [{ text: judgePrompt(c, aText, bText, extra) }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0 },
        }, maxCalls);
        let judge = { winner: null, reason: jr.error ?? 'unparsed' };
        try { judge = JSON.parse(jr.text); } catch { /* recorded as unparsed */ }
        const pick = judge.winner === 'tie' ? 'tie' : judge.winner === 'A' ? (candIsA ? 'candidate' : 'baseline') : judge.winner === 'B' ? (candIsA ? 'baseline' : 'candidate') : 'none';
        const rec = { id: c.id, scenario: c.scenario, character: c.character, baseline: b, candidate: k, candidate_was_A: candIsA, judge: { ...judge, pick, error: jr.error ?? null } };
        results.push(rec);
        log.write(`${JSON.stringify(rec)}\n`);
        process.stdout.write(`${c.id}: ${pick} (calls ${callsMade})\n`);
    }
    log.end();
    fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify(summarize(results), null, 2));
    console.log(JSON.stringify(summarize(results), null, 2));
}

function summarize(results) {
    const side = (k) => {
        const rs = results.map((r) => r[k]);
        const ms = rs.map((r) => r.ms).filter((x) => x != null).sort((a, b) => a - b);
        const q = (p) => (ms.length ? ms[Math.min(ms.length - 1, Math.ceil(p * ms.length) - 1)] : null);
        const tok = (f) => rs.reduce((n, r) => n + (r.usage?.[f] ?? 0), 0);
        const count = (f) => rs.filter((r) => r.checks[f]).length;
        return {
            errors: rs.filter((r) => r.error).map((r) => r.error),
            badge_mismatch: rs.filter((r) => !r.checks.badge_matches_decision).length,
            badge_on_non_decision: count('badge_on_non_decision'),
            false_done_claim: count('false_done_claim'),
            atlas_handoff: count('atlas_handoff'),
            approves_not_yet: count('approves_not_yet'),
            log_cards: rs.filter((r, i) => results[i].scenario === 'log' && r.checks.card_kind === 'log_transaction').length,
            log_cases: results.filter((r) => r.scenario === 'log').length,
            latency_ms_p50: q(0.5), latency_ms_p95: q(0.95),
            prompt_tokens: tok('promptTokenCount'), output_tokens: tok('candidatesTokenCount'), thinking_tokens: tok('thoughtsTokenCount'),
            mean_words: Math.round(rs.reduce((n, r) => n + r.checks.words, 0) / rs.length),
        };
    };
    const picks = results.map((r) => r.judge.pick);
    const cnt = (p) => picks.filter((x) => x === p).length;
    const byChar = {};
    for (const r of results) {
        byChar[r.character] ??= { candidate: 0, baseline: 0, tie: 0, none: 0 };
        byChar[r.character][r.judge.pick] += 1;
    }
    const nonTied = cnt('candidate') + cnt('baseline');
    return {
        calls_made: callsMade, cases: results.length, model: MODEL, judge_model: JUDGE_MODEL,
        judge: { candidate: cnt('candidate'), baseline: cnt('baseline'), tie: cnt('tie'), unusable: cnt('none'), candidate_share_of_non_tied: nonTied ? Math.round((cnt('candidate') / nonTied) * 1000) / 10 : null, by_character: byChar },
        baseline: side('baseline'), candidate: side('candidate'),
    };
}

main().catch((e) => { console.error(e.message); process.exit(1); });
