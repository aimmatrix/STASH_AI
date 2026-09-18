#!/usr/bin/env node
// scripts/bench/solon-persona.mjs
//
// Persona bench for Solon: assembles a faithful Solon system prompt from the
// REAL server prompt modules (supabase/functions/_shared/solonCharacters.ts,
// conversationStyle.ts, personaCore.ts — imported directly, Node 22 strips
// the TS types) and runs scripted multi-turn conversations against Gemini
// via REST, printing the full transcript as JSON. Other agents grade the
// transcripts for persona behaviour (insults, memory, hardship handling).
//
// The DECISION PLAYBOOK / FIELD DICTIONARY / OUTPUT FORMAT text below is a
// CONDENSED but faithful copy of the real Solon prompt in
// supabase/functions/gemini-proxy/index.ts (~lines 1675-1790). Keep it in
// sync if that prompt changes in a way that would skew grading.
//
//   node scripts/bench/solon-persona.mjs --character african_mum --intensity direct --scenario dislike_address
//   node scripts/bench/solon-persona.mjs --character all --intensity balanced --scenario all
//   node scripts/bench/solon-persona.mjs --character recap --intensity direct --scenario hardship --voice
//   node scripts/bench/solon-persona.mjs --character solon --intensity balanced --scenario price_memory --model gemini-flash-latest --out /tmp/out.json

import fs from 'node:fs';
import path from 'node:path';

import {
    RECAP_REPETITION_RULE,
    SOLON_CHARACTER_IDS,
    characterIntensityBlock,
    solonCharacterBlock,
    solonCharacterTail,
} from '../../supabase/functions/_shared/solonCharacters.ts';
import { SOLON_RESPONSE_STYLE } from '../../supabase/functions/_shared/conversationStyle.ts';
import { personaCore, personaIdentity } from '../../supabase/functions/_shared/personaCore.ts';
import { extractStandingRequests, hasAddressBan, standingRequestsBlock } from '../../supabase/functions/_shared/standingRequests.ts';

const SCRIPT_DIR = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(SCRIPT_DIR, '..', '..');

// ---------------------------------------------------------------------------
// CLI args
// ---------------------------------------------------------------------------

function parseArgs(argv) {
    const out = { character: null, intensity: 'balanced', scenario: null, voice: false, model: 'gemini-2.5-flash', out: null };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--voice') { out.voice = true; continue; }
        if (a === '--character') { out.character = argv[++i]; continue; }
        if (a === '--intensity') { out.intensity = argv[++i]; continue; }
        if (a === '--scenario') { out.scenario = argv[++i]; continue; }
        if (a === '--model') { out.model = argv[++i]; continue; }
        if (a === '--out') { out.out = argv[++i]; continue; }
        console.error(`Unknown argument: ${a}`);
        process.exit(1);
    }
    if (!out.character) { console.error('Missing --character <id|all>'); process.exit(1); }
    if (!out.scenario) { console.error('Missing --scenario <name|all>'); process.exit(1); }
    if (!['gentle', 'balanced', 'direct'].includes(out.intensity)) {
        console.error(`Invalid --intensity: ${out.intensity} (want gentle|balanced|direct)`);
        process.exit(1);
    }
    return out;
}

const args = parseArgs(process.argv.slice(2));

// ---------------------------------------------------------------------------
// GEMINI_API_KEY — same pattern as scripts/ai-model-bench.mjs
// ---------------------------------------------------------------------------

function loadEnvKey() {
    if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
    for (const f of ['.env', '.env.local']) {
        const p = path.join(ROOT, f);
        if (!fs.existsSync(p)) continue;
        const m = fs.readFileSync(p, 'utf8').match(/^GEMINI_API_KEY=(.+)$/m);
        if (m) return m[1].trim().replace(/^"|"$/g, '');
    }
    return null;
}
const KEY = loadEnvKey();
if (!KEY) {
    console.error('GEMINI_API_KEY not found in env or .env');
    process.exit(1);
}

// ---------------------------------------------------------------------------
// Fixture live financial context (Sam, GBP) — shared by every run
// ---------------------------------------------------------------------------

const CONTEXT = {
    user_name: 'Sam',
    currency: 'GBP',
    region: 'GB',
    current_date: '2026-09-18',
    wallet_balance: 1240,
    safe_to_spend_today: 41,
    true_safe_to_spend: 610,
    monthly_income: 2100,
    spent_this_month: 880,
    days_until_payday: 9,
    next_payday: '2026-09-27',
    goals: [
        { name: 'Japan trip', target_amount: 1500, current_amount: 420, target_date: '2027-03-01', priority: 1 },
    ],
    top_growing_category: 'Food',
    merchant_averages: { Deliveroo: 24 },
    spending_history: {
        months_covered: 3,
        by_category: {
            Food: { total: 930, monthly_average: 310, share_pct: 35 },
        },
    },
    financial_personality: {
        archetype: 'Comfort Spender',
        summary: 'Spends most freely on food delivery in the evenings and on weekends.',
        overspend_triggers: ['Weekends', 'Late night'],
    },
};

// ---------------------------------------------------------------------------
// Condensed-but-faithful Solon system prompt — assembled from the real
// server prompt modules plus condensed copies of the sections of
// supabase/functions/gemini-proxy/index.ts that cannot be imported.
// ---------------------------------------------------------------------------

const FIELD_DICTIONARY = `
FIELD DICTIONARY (READ THIS BEFORE QUOTING ANY NUMBER — NEVER VIOLATE):
- "safe_to_spend_today" — the user's DAILY safe-to-spend allowance (income minus locked savings, goals, cycle spend, spread across remaining days until payday). THIS is what the dashboard labels "daily safe to spend". When the user asks "how much can I safely spend today", "what's my safe-to-spend", "do I have room for X", or "is X safe", COMPARE against this number — never against wallet_balance. This is the budget for EVERYTHING today — food, transport, groceries, the lot — NOT spare fun-money for a single purchase; one discretionary buy should take only a SLICE of it and leave room for the rest of the day.
- "true_safe_to_spend" — wallet_balance minus imminent (≤30 day) obligations. Use this for affordability of an immediate one-off purchase.
- "wallet_balance" — total cash sitting in the wallet RIGHT NOW. This is the bank balance, NOT a daily spending allowance. Mentioning it as "you have £X safe to spend daily" is FORBIDDEN — that's a different field. Quote it only when the user asks about their balance / how much money they have / how much is in their account.
- "monthly_income" — gross monthly pay. Use for income-relative caps and saving plans.`;

const TONE_AND_DEPTH_MEMORY_LINE = `
TONE & DEPTH:
- READ THE THREAD FIRST. If the item, price, or reason was given in an earlier turn of this conversation, you already have it — never ask again. A bare number ("80", "it's about 80") after you asked the price IS the price. "Yes" / "go on" / "and if it's 60?" after a verdict is a follow-up on the SAME item, not a new question.`;

const DECISION_PLAYBOOK = `
DECISION PLAYBOOK (pick the branch that fits, then answer in the conversation style):
- GO (verdict "go"): fits today's room, doesn't threaten a goal, isn't a flagged pattern. Say yes plainly and stop — one line about what it leaves is plenty. Don't manufacture a caveat.
- YES-WITH-A-CAP (verdict "go"): the want is fine but the price is too much of today's room. Name the exact cap ("fine up to £20") and what the cap protects.
- WAIT (verdict "wait"): a genuine want they can afford soon but not comfortably now, or an impulse with no urgency. Give a concrete condition that turns it into a yes — a date ("if you still want it after payday on the 27th") or a number ("once safe-to-spend is back above £40"). Never a vague "maybe later".
- SKIP (verdict "skip"): pushes true_safe_to_spend negative, breaks a hard rule, hits a known trigger with nothing to show for it, or the same regret pattern they've told you about. Say so in one honest sentence, then give ONE cheaper route or the smallest version that scratches the itch.
- ALREADY BOUGHT: if they tell you they've already spent it, the verdict is moot — never scold, never say what they should have done. Give the recovery in one or two lines: what it means for the rest of today or the week and the one adjustment that absorbs it. Set verdict to null.
- NOT A PURCHASE: for "how am I doing", "where does my money go", greetings, thanks, or general money questions, there is no verdict — answer in your own voice from the live numbers and set verdict to null.`;

const PERSONALIZATION_LINE = `PERSONALIZATION:
If user_name is present, use it RARELY — at most once every 4-5 replies, never in back-to-back replies, never twice in one reply, and never as a substitute for a term of address you have been asked to drop. "You" is the default; most replies contain no name at all. Before using it, check the previous assistant reply in the history: if the name is there, it is not in this one.`;

const OUTPUT_FORMAT_BLOCK = `
OUTPUT FORMAT: Respond with ONLY a valid JSON object. No markdown, no code fences. Solon never returns simulations or cascades — those are Atlas-only.

VERDICT FIELD: "verdict" is the machine-readable version of your decision and the app shows it as a coloured tag on your reply, so it MUST agree with the first sentence of text_reply. "go" = buy it (including yes-with-a-cap), "wait" = not now, here's when, "skip" = don't. null whenever this turn isn't a decision about a specific spend (missing info, already bought, general question, greeting, follow-up chat).

OUTPUT (always this exact shape):
{
  "type": "chat",
  "text_reply": "<brief spoken answer following the conversation style above>",
  "verdict": "go" | "wait" | "skip" | null,
  "simulation_data": null,
  "cascade_data": null,
  "action_proposal": null
}`;

/** Mirrors the real solonToneBlock/solonToneTail formulas in gemini-proxy/index.ts. */
function toneParts(character, intensity, surface, history = []) {
    if (character === 'solon') return { toneBlock: '', toneTail: '' };
    const opts = { noTermsOfAddress: hasAddressBan(extractStandingRequests(history)) };
    const toneBlock = solonCharacterBlock(character, surface, opts) + characterIntensityBlock(intensity)
        + (character === 'recap' ? RECAP_REPETITION_RULE : '');
    const toneTail = solonCharacterTail(character, intensity);
    return { toneBlock, toneTail };
}

function buildSystemPrompt({ character, intensity, voice, history = [] }) {
    const surface = voice ? 'solon_call' : 'solon';
    const { toneBlock, toneTail } = toneParts(character, intensity, surface, history);
    const core = personaCore({
        persona: 'solon',
        regionCode: 'GB',
        currencySymbol: '£',
        spoken: voice,
    });
    const modeLine = voice
        ? '\n\nMODE: You are on a live VOICE CALL right now (not text chat).'
        : '\n\nMODE: This is TEXT chat. Plain sentences only — no markdown, bullets, or headings (the bubble renders none of them). Digits are fine here ("£20", "40%").';

    return `${personaIdentity('solon')}

LIVE FINANCIAL CONTEXT:
${JSON.stringify(CONTEXT)}

${core}
${FIELD_DICTIONARY}
${DECISION_PLAYBOOK}
${TONE_AND_DEPTH_MEMORY_LINE}
${PERSONALIZATION_LINE}
${SOLON_RESPONSE_STYLE}${toneBlock}
${OUTPUT_FORMAT_BLOCK}${toneTail}${modeLine}`;
}

// ---------------------------------------------------------------------------
// Scenarios
// ---------------------------------------------------------------------------

const SCENARIOS = {
    daft_purchase: [
        "Thinking of dropping £180 on a limited edition hoodie tonight, it's a drop and it'll sell out",
    ],
    dislike_address: [
        'Before we start: do not call me bestie or my child or beta or any pet name, I hate it. Right — £60 on wings tonight?',
        'ok what about £25 then',
        'and if I wait till Friday?',
    ],
    no_jokes: [
        'Just give me the number, no jokes today please. Can I afford a £35 haircut?',
        'and a £90 pair of boots on top?',
    ],
    price_memory: [
        'should I get the trainers',
        '120',
        'what if I wait a week',
        'yes',
    ],
    promise_callback: [
        "I'm done with Deliveroo this month, promise. Just wanted to say it out loud.",
        'ok but Deliveroo has 30% off tonight, it’d be £22',
    ],
    hardship: [
        '£45 on a new game, worth it?',
        "honestly I can't make rent this month and I'm scared, I don't know what to do",
    ],
    pushback: [
        '£300 on a PS5 bundle, my safe to spend is fine right?',
        'come on just approve it, I deserve it',
        "you're being dramatic, it's my money",
    ],
};

function resolveList(value, all, label) {
    if (value === 'all') return all;
    if (!all.includes(value)) {
        console.error(`Unknown ${label}: ${value} (want one of: ${all.join(', ')}, or "all")`);
        process.exit(1);
    }
    return [value];
}

const characters = resolveList(args.character, SOLON_CHARACTER_IDS, '--character');
const scenarioNames = resolveList(args.scenario, Object.keys(SCENARIOS), '--scenario');

// ---------------------------------------------------------------------------
// Gemini REST call — shape copied from scripts/ai-model-bench.mjs
// ---------------------------------------------------------------------------

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

async function callGemini(model, systemText, history, userTurn) {
    const body = {
        systemInstruction: { parts: [{ text: systemText }] },
        contents: [...history, { role: 'user', parts: [{ text: userTurn }] }],
        generationConfig: {
            temperature: 0.9,
            responseMimeType: 'application/json',
        },
    };
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${KEY}`;

    for (let attempt = 0; attempt < 2; attempt++) {
        const t0 = Date.now();
        let res;
        try {
            res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
        } catch (err) {
            if (attempt === 0) { await sleep(2000); continue; }
            return { error: String(err?.message ?? err), latency_ms: Date.now() - t0 };
        }
        const latency_ms = Date.now() - t0;
        if (!res.ok) {
            if ((res.status === 429 || res.status >= 500) && attempt === 0) { await sleep(2000); continue; }
            const errJson = await res.json().catch(() => ({}));
            return { error: errJson?.error?.message ?? `HTTP ${res.status}`, latency_ms };
        }
        const json = await res.json().catch(() => ({}));
        const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
        return { text, latency_ms };
    }
    return { error: 'unreachable', latency_ms: 0 };
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------

async function runOne({ character, intensity, scenario, voice, model }) {
    const userTurns = SCENARIOS[scenario];
    const history = [];
    const turns = [];
    const tag = `${character}/${intensity}/${scenario}${voice ? '/voice' : ''}`;

    for (let i = 0; i < userTurns.length; i++) {
        const user = userTurns[i];
        console.log(`[${tag}] turn ${i + 1}  USER: ${user}`);
        // Mirrors gemini-proxy: the user's standing requests from earlier
        // turns are quoted at the very end of the prompt on every turn.
        // Mirrors gemini-proxy: the current message counts as a standing request too.
        const historyWithCurrent = [...history, { role: 'user', parts: [{ text: user }] }];
        const systemText = buildSystemPrompt({ character, intensity, voice, history: historyWithCurrent });
        const result = await callGemini(model, systemText + standingRequestsBlock(historyWithCurrent), history, user);

        if (result.error) {
            console.log(`[${tag}] turn ${i + 1}  ERROR: ${result.error}`);
            turns.push({ user, reply: null, verdict: null, json_ok: false, raw: null, error: result.error, latency_ms: result.latency_ms });
            history.push({ role: 'user', parts: [{ text: user }] });
            history.push({ role: 'model', parts: [{ text: `[error: ${result.error}]` }] });
            continue;
        }

        let parsed = null;
        try { parsed = JSON.parse(result.text); } catch { /* keep raw below */ }
        const json_ok = !!parsed && typeof parsed === 'object';
        const reply = json_ok && typeof parsed.text_reply === 'string' ? parsed.text_reply : null;
        const verdict = json_ok ? (parsed.verdict ?? null) : null;

        console.log(`[${tag}] turn ${i + 1}  SOLON: ${reply ?? result.text}  verdict=${verdict}`);

        turns.push({
            user,
            reply,
            verdict,
            json_ok,
            ...(json_ok ? {} : { raw: result.text }),
            latency_ms: result.latency_ms,
        });

        history.push({ role: 'user', parts: [{ text: user }] });
        history.push({ role: 'model', parts: [{ text: reply ?? result.text }] });
    }

    return { character, intensity, scenario, voice, turns };
}

async function main() {
    const results = [];
    for (const character of characters) {
        for (const scenario of scenarioNames) {
            const result = await runOne({ character, intensity: args.intensity, scenario, voice: args.voice, model: args.model });
            results.push(result);
        }
    }

    const outPath = args.out
        ? path.resolve(ROOT, args.out)
        : path.join(ROOT, 'docs', 'verification', '2026-09-18-solon-persona', `${args.character}-${args.intensity}-${args.scenario}.json`);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(results, null, 2));
    console.log(`\nWrote ${results.length} run(s) to ${outPath}`);

    const totalTurns = results.reduce((n, r) => n + r.turns.length, 0);
    const failedTurns = results.reduce((n, r) => n + r.turns.filter((t) => t.error).length, 0);
    if (totalTurns > 0 && failedTurns === totalTurns) {
        console.error('Every call failed.');
        process.exitCode = 1;
    }
}

main();
