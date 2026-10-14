#!/usr/bin/env node
// Solon conversation eval: measures the FINALIZED reply a user receives.
//
//   node scripts/bench/solon-conv-eval.mjs plan   --set heldout [--groups core,seq] [--characters solon,recap]
//   node scripts/bench/solon-conv-eval.mjs det    --ref 5ea9200f --out <dir>             (no model calls)
//   node scripts/bench/solon-conv-eval.mjs run    --ref 5ea9200f --set heldout --label baseline --out <dir> --max-calls 70
//   node scripts/bench/solon-conv-eval.mjs score  --in <dir>/baseline/results.jsonl
//   node scripts/bench/solon-conv-eval.mjs compare --a <dir>/baseline --b <dir>/candidate
//
// What is REAL: the prompt builder (buildAtlasRequest), the production REST body
// and thinking config (toGeminiRestBody / generationConfigFor), the real
// finalizeAtlasResponse, the real roast-floor decision, blocked-roast decision,
// purchaseFallbackEnvelope and client history window (appendTurn). The builder
// comes from a commit via a read-only `git archive` snapshot, so baseline and
// candidate are exact commits, never "whatever the working tree is".
//
// What is MIRRORED, not imported (gemini-proxy/index.ts atlas_chat, Solon path):
// strict JSON turn + one regenerate, roast-floor retry in the balanced voice,
// blocked-roast retry, purchase fallback on model failure, then finalize.
//
// What is NOT covered: auth, entitlement and free-call gating, profile reads,
// ai_calls logging, the model FALLBACK chain (the eval measures the configured
// model only), client rendering, TTS and any text clean-up done on the device.
// Every record carries `path` so a normal reply, a regenerate, a balanced retry
// and a degraded fallback can never be mistaken for each other.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { REPO, loadBuilder, resolveCommit } from '../ai-eval/fixtures.mjs';
import { parseConfig, applyThinking, callConfigFor, sha256 } from '../ai-eval/turn.mjs';
import { CHARACTERS, expand, callCount } from '../ai-eval/solon-conversation/case-kit.mjs';
import { DEV_CASES, CONTEXTS_DEV } from '../ai-eval/solon-conversation/dev-cases.mjs';
import * as S from '../ai-eval/solon-conversation/scoring.mjs';

process.removeAllListeners('warning');
process.on('warning', (w) => {
    if (w?.code !== 'MODULE_TYPELESS_PACKAGE_JSON') process.stderr.write(`${w.name}: ${w.message}\n`);
});

const NOW = Date.parse('2026-10-14T12:00:00Z');
const DEFAULT_CONFIG = 'gemini-3.8-flash:minimal'; // what gemini-proxy runs atlas_chat on (policy thinking 'minimal')
const HISTORY_WINDOW = 24; // lib/voiceTurnLogic.ts MAX_HISTORY_TURNS
const ATLAS_RETRY_HEADROOM_MS = 6_000;
const ATLAS_STRICT_MIN_MS = 4_000; // 2 * MIN_RETRY_MS in gemini-proxy/index.ts
const BACKOFF_MS = [1_000, 2_000, 4_000];

// ── CLI ──────────────────────────────────────────────────────────────────────

const BOOL = ['help', 'yes', 'no-judge', 'identical'];
const VAL = ['attempts', 'prior-calls', 'fresh', 'first', 'kind', 'model', 'batch', 'guesses', 'per-char', 'max', 'set', 'groups', 'characters', 'ref', 'label', 'out', 'max-calls', 'config', 'in', 'a', 'b', 'concurrency', 'input-patch', 'cases', 'seed', 'text-window'];

function parseArgs(argv) {
    const out = { _: [] };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (!a.startsWith('--')) { out._.push(a); continue; }
        const k = a.slice(2);
        if (BOOL.includes(k)) out[k] = true;
        else if (VAL.includes(k)) {
            if (i + 1 >= argv.length) throw new Error(`${a} needs a value`);
            out[k] = argv[++i];
        } else throw new Error(`unknown option --${k}`);
    }
    return out;
}

const ts = () => new Date().toISOString();
const log = (...a) => console.log(...a);
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const pctile = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))] : null; };

function loadApiKey() {
    const fromEnv = process.env.GEMINI_API_KEY?.trim();
    if (fromEnv) return fromEnv;
    // Only that one line, never the whole file; the key is never printed or stored.
    for (const f of [path.join(REPO, '.env'), path.resolve(REPO, '../STASH_AI-main/.env'), path.resolve(REPO, '../STASH_AI-latest/.env')]) {
        if (!fs.existsSync(f)) continue;
        const m = /^GEMINI_API_KEY=(.*)$/m.exec(fs.readFileSync(f, 'utf8'));
        const key = m?.[1]?.trim().replace(/^['"]|['"]$/g, '');
        if (key) return key;
    }
    return null;
}

// ── Cases ────────────────────────────────────────────────────────────────────

async function loadCaseSets(which) {
    const sets = [];
    if (which === 'dev' || which === 'all') sets.push({ cases: DEV_CASES, contexts: CONTEXTS_DEV });
    if (which === 'heldout' || which === 'all') {
        const h = await import('../ai-eval/solon-conversation/heldout-cases.mjs');
        sets.push({ cases: h.HELDOUT_CASES, contexts: h.CONTEXTS_HELDOUT });
    }
    // The fresh diversity set (new / unseen) is its own file; `all` includes it so scoring can resolve its contexts and expectations.
    if (which === 'fresh' || which === 'all') {
        const f = await import('../ai-eval/solon-conversation/fresh-cases.mjs');
        sets.push({ cases: f.FRESH_CASES, contexts: f.CONTEXTS_FRESH });
    }
    // The 13 Oct follow-up's unseen set (fresh2-cases.mjs); `all` includes it so scoring can resolve its contexts.
    if (which === 'fresh2' || which === 'all') {
        const f2 = await import('../ai-eval/solon-conversation/fresh2-cases.mjs');
        sets.push({ cases: f2.FRESH2_CASES, contexts: f2.CONTEXTS_FRESH2 });
    }
    if (which === 'fresh3' || which === 'all') {
        const f3 = await import('../ai-eval/solon-conversation/fresh3-cases.mjs');
        sets.push({ cases: f3.FRESH3_CASES, contexts: f3.CONTEXTS_FRESH3 });
    }
    if (which === 'fresh4' || which === 'all') {
        const f4 = await import('../ai-eval/solon-conversation/fresh4-cases.mjs');
        sets.push({ cases: f4.FRESH4_CASES, contexts: f4.CONTEXTS_FRESH4 });
    }
    if (!sets.length) throw new Error(`--set must be dev, heldout, fresh, fresh2, fresh3, fresh4 or all (got ${which})`);
    const contexts = Object.assign({}, ...sets.map((s) => s.contexts));
    return { cases: sets.flatMap((s) => s.cases), contexts };
}

function selectRuns(args, cases) {
    let runs = expand(cases);
    if (args.groups) { const g = new Set(args.groups.split(',')); runs = runs.filter((r) => g.has(r.group)); }
    if (args.characters) { const c = new Set(args.characters.split(',')); runs = runs.filter((r) => c.has(r.character)); }
    if (args.cases) { const re = new RegExp(args.cases); runs = runs.filter((r) => re.test(r.runId)); }
    return runs;
}

// ── Builder + handler pieces from a commit snapshot ──────────────────────────

const importTs = (file) => import(pathToFileURL(file).href);

async function loadArm(ref, baseDir) {
    const b = await loadBuilder(ref, { baseDir });
    const sh = path.join(b.root, 'supabase/functions/_shared');
    const missing = [];
    const tryImport = async (f) => { try { return await importTs(path.join(sh, f)); } catch (e) { missing.push(`${f}: ${String(e.message).slice(0, 90)}`); return {}; } };
    const [style, retry, floor, resp, lang, standing, ptc] = await Promise.all([
        tryImport('conversationStyle.ts'), tryImport('atlasReplyRetry.ts'), tryImport('roastFloorGuard.ts'),
        tryImport('atlasResponse.ts'), tryImport('language.ts'), tryImport('standingRequests.ts'), tryImport('purchaseCheck.ts'),
    ]);
    // Client history window, extracted from that commit's lib/voiceTurnLogic.ts (the module imports React-side files,
    // so only the window functions are compiled). A commit whose window pins preferences (windowHistory) is used as-is.
    let appendTurn = null; let windowHistory = null;
    try {
        const src = fs.readFileSync(path.join(b.root, 'lib/voiceTurnLogic.ts'), 'utf8');
        const start = src.indexOf('/** Rolling history window');
        const end = src.indexOf('/**\n * Maps a thrown error');
        let body = src.slice(start, end);
        // The merge helper that follows appendTurn in newer commits, when present.
        const header = `type ChatTurn = { role: 'user' | 'model'; parts: { text: string }[] };\n${/pinnedLeadIn/.test(body) ? `import { pinnedLeadIn, stripPinnedLeadIn } from ${JSON.stringify(path.join(sh, 'standingRequests.ts'))};\n` : ''}`;
        const tmp = path.join(baseDir, `clientWindow-${b.short}.ts`);
        fs.mkdirSync(baseDir, { recursive: true });
        fs.writeFileSync(tmp, `${header}${body}`);
        const mod = await importTs(tmp);
        appendTurn = mod.appendTurn ?? null; windowHistory = mod.windowHistory ?? null;
    } catch (e) { missing.push(`voiceTurnLogic window: ${String(e.message).slice(0, 120)}`); }
    return {
        builder: b,
        solonToneFor: style.solonToneFor ?? ((x) => x),
        normalizeCoachIntensity: style.normalizeCoachIntensity ?? ((x) => x),
        roastFloorDecision: retry.roastFloorDecision,
        shouldRetryBlockedRoast: retry.shouldRetryBlockedRoast,
        jsonTextReply: retry.jsonTextReply,
        roastFloorViolation: floor.roastFloorViolation ?? (() => null),
        purchaseFallbackEnvelope: resp.purchaseFallbackEnvelope,
        languageDirective: lang.languageDirective ?? (() => ''),
        extractStandingRequests: standing.extractStandingRequests ?? null,
        extractTapOuts: standing.extractTapOuts ?? null,
        hasAddressBan: standing.hasAddressBan ?? null,
        solonVerdictFor: ptc.solonVerdictFor ?? null,
        appendTurn,
        windowHistory,
        missing,
    };
}

/** The AtlasTurnInput gemini-proxy builds for a Solon text/voice turn (see gemini-proxy/index.ts ~1940). */
function turnInput(arm, run, ctx, history, userMessage) {
    const voice = run.surface === 'voice';
    const regionLang = run.language ? arm.languageDirective(run.language, ['HMRC', 'PAYE']) : '';
    return {
        persona: 'solon',
        voiceCall: voice,
        userMessage,
        history,
        contextJSON: JSON.stringify(ctx, null, 2),
        exchangeRateNote: null,
        regionCode: 'GB',
        currencySymbol: '£',
        currencyCode: 'GBP',
        // lib/gemini_v2.ts: affordability true on text, false on a voice call.
        affordabilityEnabled: !voice,
        nearbyMode: 'off',
        hasLocation: false,
        halalOnly: false,
        roastMode: false,
        roastLevel: undefined,
        shoppingListAttached: false,
        shoppingContext: null,
        // The stored dial as the proxy reads it from the profile: gentle|balanced|direct|roast.
        coachIntensity: arm.normalizeCoachIntensity(run.intensity),
        solonCharacter: run.character,
        // Opt-in swearing flag: the builder ignores it unless the tone is 'roast'.
        roastSwearing: run.swear === true,
        languageDirective: regionLang,
        now: NOW,
        // Solon text turns send caps (without memory); voice sends none.
        clientCaps: voice ? null : ['envelope.v1', 'type.chat', 'verdict.v1', 'affordability_result.v1'],
        userSignals: null,
        chipId: null,
    };
}

const toHistory = (pairs) => pairs.map(([role, text]) => ({ role, parts: [{ text }] }));

/**
 * The history the client would send. Voice replays every turn through the commit's own appendTurn (the call loop's
 * rolling window); text uses windowHistory when the commit has it, else the base screen's rule (last N, no leading model turn).
 */
function windowed(arm, history, windowTurns, surface = 'text') {
    if (windowTurns === 'none') return history;
    if (surface === 'voice' && arm.appendTurn) {
        let h = [];
        for (const t of history) h = arm.appendTurn(h, t.role, t.parts[0].text, windowTurns);
        return h;
    }
    if (arm.windowHistory) return arm.windowHistory(history, { maxTurns: windowTurns, maxChars: 40_000 });
    let h = history.slice(-windowTurns);
    while (h.length && h[0].role === 'model') h = h.slice(1);
    return h;
}

// ── Live turn (handler mirror) ───────────────────────────────────────────────

let REST; let MODEL; let WT;
async function loadTransport() {
    const fn = (f) => pathToFileURL(path.join(REPO, 'supabase/functions', f)).href;
    REST = await import(fn('_shared/geminiRest.ts'));
    MODEL = await import(fn('_shared/geminiModel.ts'));
    WT = await import(fn('_shared/withTimeout.ts'));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const parsesAsJsonObject = (t) => { try { const v = JSON.parse(t); return !!v && typeof v === 'object' && !Array.isArray(v); } catch { return false; } };

class Ledger {
    // `http` is the cumulative count (it may start from --prior-calls so the ceiling is a WHOLE-EVALUATION ceiling, not a per-label one).
    // `pending` counts attempts that have been reserved but not yet finished, so parallel workers can never overshoot the ceiling.
    constructor(max, file) { this.max = max; this.file = file; this.http = 0; this.pending = 0; this.turns = 0; }
    reserveTurn() {
        if (this.http + this.pending >= this.max) throw new Error(`call ceiling reached (${this.http}/${this.max})`);
        this.pending += 1;
    }
    add(n) { this.http += n; this.pending = Math.max(0, this.pending - 1); this.flush(); }
    flush() { if (this.file) fs.writeFileSync(this.file, JSON.stringify({ http_calls: this.http, max: this.max, at: ts() })); }
}

async function liveTurn({ arm, input, config, apiKey, ledger }) {
    const voice = input.voiceCall === true;
    const budget = voice ? MODEL.GEMINI_CALL_BUDGETS.voice : MODEL.GEMINI_CALL_BUDGETS.text;
    const started = Date.now();
    const remaining = () => budget.totalMs - (Date.now() - started);
    const b = arm.builder;
    const req = b.buildAtlasRequest(input, { model: config.model });
    const callCfg = callConfigFor(config, req);
    const firstBody = b.toGeminiRestBody({ ...req, generationConfig: applyThinking(callCfg, req.generationConfig, !!req.tools) });
    const rec = {
        prompt_chars: req.systemInstruction.length,
        prompt_sha: sha256(req.systemInstruction).slice(0, 12),
        body_sha: sha256(JSON.stringify(firstBody)).slice(0, 12),
        model: callCfg.model,
        thinking: callCfg.level ?? callCfg.budget,
        extra_calls: [],
        http_calls: 0,
        transport_retries: 0,
        tokens: { in: 0, out: 0, thought: 0 },
    };
    const tone = arm.solonToneFor(input.coachIntensity);
    const client = (counter) => new REST.GeminiRestClient(apiKey, {
        fetch: async (url, init) => { counter.n++; return fetch(url, init); },
    });
    const addTokens = (res) => {
        const u = res?.response?.usageMetadata ?? {};
        rec.tokens.in += Number(u.promptTokenCount ?? 0);
        rec.tokens.out += Number(u.candidatesTokenCount ?? 0);
        rec.tokens.thought += Number(u.thoughtsTokenCount ?? 0);
    };
    const oneStrict = async (systemInstruction, strictGen) => {
        for (let attempt = 0; ; attempt++) {
            const counter = { n: 0 };
            ledger.reserveTurn();
            try {
                const ms = Math.max(2_000, Math.min(budget.attemptMs, remaining()));
                const model = client(counter).getGenerativeModel(
                    { model: callCfg.model, systemInstruction, generationConfig: applyThinking(callCfg, strictGen, false), safetySettings: MODEL.GEMINI_SAFETY_SETTINGS },
                    { timeout: ms + 250 },
                );
                const res = await WT.withTimeout(model.startChat({ history: input.history }).sendMessage(input.userMessage), ms, 'atlas_chat');
                addTokens(res);
                const text = res.response.text(); // throws on a safety block
                return { text, finish: res?.response?.candidates?.[0]?.finishReason ?? null, version: res?.response?.modelVersion ?? null };
            } catch (err) {
                const status = err?.status ?? null;
                const transient = status === 429 || (typeof status === 'number' && status >= 500) || (err?.name === 'GeminiRestError' && status === null);
                if (transient && attempt < BACKOFF_MS.length) { rec.transport_retries++; await sleep(BACKOFF_MS[attempt]); continue; }
                err.transient = transient;
                throw err;
            } finally {
                rec.http_calls += counter.n; ledger.add(counter.n);
            }
        }
    };
    const balanced = async (why) => {
        const r = b.buildAtlasRequest({ ...input, coachIntensity: 'balanced' }, { model: config.model });
        rec.extra_calls.push(why);
        return oneStrict(r.systemInstruction, r.strictGenerationConfig);
    };

    let text = null;
    let pathTaken = 'normal';
    let raw = null;
    try {
        let r = await oneStrict(req.systemInstruction, req.strictGenerationConfig);
        rec.finish_reason = r.finish; rec.model_version = r.version;
        text = r.text; raw = r.text;
        if (!parsesAsJsonObject(text) && remaining() >= ATLAS_RETRY_HEADROOM_MS) {
            rec.extra_calls.push('regenerate_not_json');
            try {
                const again = await oneStrict(req.systemInstruction, req.strictGenerationConfig);
                if (parsesAsJsonObject(again.text)) { text = again.text; pathTaken = 'regenerated'; }
            } catch (err) { if (/ceiling reached/.test(String(err?.message ?? err))) throw err; /* otherwise keep the first reply */ }
        }
        if (arm.roastFloorDecision && input.persona === 'solon' && tone === 'roast') {
            const floor = arm.roastFloorDecision({ persona: 'solon', tone, text: arm.jsonTextReply(text), remainingMs: remaining(), minMs: ATLAS_STRICT_MIN_MS });
            if (floor) {
                rec.floor_rule = floor.rule;
                if (floor.retry) {
                    try {
                        const bal = await balanced('roast_floor_balanced_retry');
                        if (bal.text.trim() && parsesAsJsonObject(bal.text)) { rec.raw_before_floor_retry = text; text = bal.text; pathTaken = 'balanced_floor'; }
                        else pathTaken = 'floor_served_original';
                    } catch (err) { if (/ceiling reached/.test(String(err?.message ?? err))) throw err; pathTaken = 'floor_served_original'; }
                } else pathTaken = 'floor_served_original';
            }
        }
    } catch (err) {
        rec.error = String(err?.message ?? err).slice(0, 200);
        rec.error_name = err?.name ?? null;
        // A call ceiling is a STOP, never a model failure: do not let it turn into a stock purchase-fallback "reply".
        if (/ceiling reached/.test(rec.error)) throw err;
        if (err?.transient && !arm.shouldRetryBlockedRoast?.({ err, persona: 'solon', tone, remainingMs: remaining(), minMs: ATLAS_STRICT_MIN_MS })) {
            // A transport failure is not product behaviour: report it, do not grade it.
            return { ...rec, outcome: 'transport_error', latency_ms: Date.now() - started };
        }
        let recovered = false;
        if (arm.shouldRetryBlockedRoast?.({ err, persona: 'solon', tone, remainingMs: remaining(), minMs: ATLAS_STRICT_MIN_MS })) {
            try {
                const bal = await balanced('blocked_roast_balanced_retry');
                if (bal.text.trim()) { text = bal.text; pathTaken = 'balanced_blocked'; recovered = true; }
            } catch (e2) { if (/ceiling reached/.test(String(e2?.message ?? e2))) throw e2; /* otherwise fall through to the purchase fallback */ }
        }
        if (!recovered) {
            const fb = arm.purchaseFallbackEnvelope ? arm.purchaseFallbackEnvelope(input) : null;
            if (!fb) return { ...rec, outcome: 'model_error_no_fallback', latency_ms: Date.now() - started };
            text = fb; pathTaken = 'purchase_fallback';
        }
    }
    const atlasPath = 'json';
    const fin = b.finalizeAtlasResponse({ text, path: atlasPath }, input, {});
    let finalText = null;
    try { finalText = JSON.parse(fin.envelope).text_reply ?? null; } catch { /* leave null */ }
    // A finalizer-side text replacement is a degraded path of its own.
    let pathLabel = pathTaken;
    if (fin.telemetry?.textFallback === 'purchase_verdict') pathLabel = `${pathTaken}+finalizer_purchase_verdict_text`;
    else if (fin.telemetry?.textFallback === 'empty') pathLabel = `${pathTaken}+finalizer_empty_reply_text`;
    let rawReply = null;
    try { rawReply = JSON.parse(raw ?? text)?.text_reply ?? null; } catch { rawReply = null; }
    let rawVerdict = null;
    try { rawVerdict = JSON.parse(raw ?? text)?.verdict ?? null; } catch { /* not json */ }
    return {
        ...rec,
        outcome: 'ok',
        path: pathLabel,
        raw_model_text: String(raw ?? '').slice(0, 1500),
        raw_reply: rawReply,
        raw_verdict: rawVerdict,
        envelope: fin.envelope,
        final_reply: finalText,
        telemetry: fin.telemetry,
        latency_ms: Date.now() - started,
    };
}

// ── run ──────────────────────────────────────────────────────────────────────

async function cmdRun(args) {
    const ref = args.ref ?? null;
    if (!args.out || !args.label) throw new Error('--out and --label are required');
    const { cases, contexts } = await loadCaseSets(args.set ?? 'heldout');
    const runs = selectRuns(args, cases);
    const calls = callCount(runs);
    const max = Number(args['max-calls'] ?? 0);
    if (!max) throw new Error('--max-calls is required (hard ceiling on HTTP calls)');
    log(`plan: ${runs.length} runs, ${calls} model turns (each may add a retry). ceiling ${max}.`);
    if (calls > max && !fs.existsSync(path.resolve(args.out, args.label, 'results.jsonl'))) throw new Error(`planned ${calls} turns exceeds --max-calls ${max}; narrow --groups/--characters/--cases or raise the ceiling explicitly`);
    const apiKey = loadApiKey();
    if (!apiKey) throw new Error('GEMINI_API_KEY not found (env, repo .env, ../STASH_AI-main/.env): live evaluation cannot run');
    await loadTransport();
    const config = parseConfig(args.config ?? DEFAULT_CONFIG);
    const outDir = path.resolve(args.out, args.label);
    fs.mkdirSync(outDir, { recursive: true });
    const baseDir = process.env.AI_EVAL_BASE ?? path.join(os.tmpdir(), 'stash-ai-eval-base');
    const arm = await loadArm(ref, baseDir);
    const patch = args['input-patch'] ? await import(pathToFileURL(path.resolve(args['input-patch'])).href) : null;
    const textWindow = args['text-window'] === 'none' ? 'none' : Number(args['text-window'] ?? HISTORY_WINDOW);
    const sha = arm.builder.sha;
    // Provenance: the hash of every file that defines the cases and the rubric at run time. A later amendment is visible as a different hash.
    const fileSha = (rel) => { try { return crypto.createHash('sha256').update(fs.readFileSync(new URL(rel, import.meta.url))).digest('hex'); } catch { return null; } };
    const rubric = {
        heldout_sha256: fileSha('../ai-eval/solon-conversation/heldout-cases.mjs'),
        fresh_sha256: fileSha('../ai-eval/solon-conversation/fresh-cases.mjs'),
        fresh2_sha256: fileSha('../ai-eval/solon-conversation/fresh2-cases.mjs'),
        fresh3_sha256: fileSha('../ai-eval/solon-conversation/fresh3-cases.mjs'),
        fresh4_sha256: fileSha('../ai-eval/solon-conversation/fresh4-cases.mjs'),
        dev_sha256: fileSha('../ai-eval/solon-conversation/dev-cases.mjs'),
        scoring_sha256: fileSha('../ai-eval/solon-conversation/scoring.mjs'),
        runner_sha256: fileSha('./solon-conv-eval.mjs'),
    };
    // meta.json accumulates: the first start time is kept and every invocation (set, groups, filters) is appended, so a partial or
    // resumed run never hides what was run. (The first-candidate meta.json was overwritten by its last invocation: its own
    // results.jsonl is the complete record.)
    const metaFile = path.join(outDir, 'meta.json');
    let prior = null;
    if (fs.existsSync(metaFile)) { try { prior = JSON.parse(fs.readFileSync(metaFile, 'utf8')); } catch { prior = null; } }
    const meta = {
        ...(prior ?? {}),
        started: prior?.started ?? ts(), label: args.label, ref: ref ?? 'worktree', source_sha: sha, short: arm.builder.short, note: arm.builder.note,
        config: config.id, effective_thinking: config.effective, set: args.set ?? 'heldout', groups: args.groups ?? 'all', characters: args.characters ?? 'all',
        planned_turns: calls, max_calls: max, history_window_turns: textWindow, arm_missing_modules: arm.missing, input_patch: args['input-patch'] ?? null,
        heldout_sha256: rubric.heldout_sha256, rubric,
        invocations: [...(prior?.invocations ?? []), { at: ts(), set: args.set ?? 'heldout', groups: args.groups ?? null, characters: args.characters ?? null, cases: args.cases ?? null, planned_turns: calls, max_calls: max }],
    };
    fs.writeFileSync(metaFile, JSON.stringify(meta, null, 1));
    const ledger = new Ledger(max, path.join(outDir, 'calls.json'));
    const resultsFile = path.join(outDir, 'results.jsonl');
    // Resume: a run whose every turn is already recorded is skipped, and the call ledger is cumulative.
    const priorLedger = path.join(outDir, 'calls.json');
    // --prior-calls N: calls already spent elsewhere in the same evaluation, so --max-calls is a whole-evaluation ceiling.
    // A calls.json from an earlier invocation of this label already includes it and wins (never double counted).
    ledger.http = Number(args['prior-calls'] ?? 0);
    if (fs.existsSync(priorLedger)) { try { ledger.http = JSON.parse(fs.readFileSync(priorLedger, 'utf8')).http_calls ?? ledger.http; } catch { /* fresh */ } }
    const callsAtStart = ledger.http;
    const doneTurns = new Map();
    // A turn stopped by the call ceiling is NOT done: a later invocation (with a higher allowance) may still run it.
    if (fs.existsSync(resultsFile)) for (const r of readJsonl(resultsFile)) if (r.outcome && r.outcome !== 'ceiling_stop') doneTurns.set(r.run_id, (doneTurns.get(r.run_id) ?? 0) + 1);
    const before = runs.length;
    for (let i = runs.length - 1; i >= 0; i--) if ((doneTurns.get(runs[i].runId) ?? 0) >= runs[i].turns.length) runs.splice(i, 1);
    if (runs.length !== before) log(`resume: skipping ${before - runs.length} run(s) already recorded; ledger starts at ${ledger.http}`);
    const conc = Math.max(1, Math.min(4, Number(args.concurrency ?? 3)));
    log(`arm ${arm.builder.short}${arm.builder.worktree ? ' (worktree)' : ''}, model ${config.model}, ${conc} parallel runs`);
    if (arm.missing.length) log(`missing modules (graded without them): ${arm.missing.join('; ')}`);

    const queue = [...runs];
    let done = 0;
    const worker = async () => {
        while (queue.length) {
            const run = queue.shift();
            const ctx = contexts[run.contextKey];
            if (!ctx) throw new Error(`${run.runId}: unknown context ${run.contextKey}`);
            let history = toHistory(run.history);
            const assistantSoFar = [];
            for (let ti = 0; ti < run.turns.length; ti++) {
                const t = run.turns[ti];
                const sent = windowed(arm, history, textWindow, run.surface);
                let input = turnInput(arm, run, ctx, sent, t.user);
                if (patch?.patchInput) input = patch.patchInput({ input, run, turnIndex: ti, fullHistory: history, builder: arm.builder }) ?? input;
                let res;
                try {
                    res = await liveTurn({ arm, input, config, apiKey, ledger });
                } catch (e) {
                    res = { outcome: 'harness_error', error: String(e?.message ?? e).slice(0, 200) };
                    if (/ceiling reached/.test(res.error)) { fs.appendFileSync(resultsFile, `${JSON.stringify({ run_id: run.runId, turn: ti + 1, ...res, outcome: 'ceiling_stop' })}\n`); queue.length = 0; return; }
                }
                const record = {
                    source_sha: sha, label: args.label, run_id: run.runId, case_id: run.caseId, set: run.set, group: run.group, kind: run.kind,
                    character: run.character, intensity: run.intensity, swear: run.swear, surface: run.surface, context: run.contextKey, language: run.language,
                    turn: ti + 1, user: t.user, exp: t.exp ?? {}, history_turns_sent: sent.length, history_turns_full: history.length,
                    config: config.id, ...res,
                };
                fs.appendFileSync(resultsFile, `${JSON.stringify(record)}\n`);
                // Next turn sees what the user actually got.
                history = [...history, { role: 'user', parts: [{ text: t.user }] }, { role: 'model', parts: [{ text: res.final_reply ?? '[no reply]' }] }];
                assistantSoFar.push(res.final_reply);
            }
            done++;
            log(`[${done}/${runs.length}] ${run.runId} (http ${ledger.http}/${max})`);
        }
    };
    await Promise.all(Array.from({ length: conc }, worker));
    // http_calls is CUMULATIVE for the whole evaluation when --prior-calls was given; this_invocation_calls is what this run spent.
    meta.finished = ts(); meta.http_calls = ledger.http; meta.calls_at_start = callsAtStart; meta.this_invocation_calls = ledger.http - callsAtStart;
    meta.invocations[meta.invocations.length - 1].prior_calls = Number(args['prior-calls'] ?? 0);
    meta.invocations[meta.invocations.length - 1].calls_after = ledger.http;
    fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 1));
    log(`done. http calls ${ledger.http}/${max}. results: ${resultsFile}`);
}

// ── plan ─────────────────────────────────────────────────────────────────────

async function cmdPlan(args) {
    const { cases } = await loadCaseSets(args.set ?? 'heldout');
    const runs = selectRuns(args, cases);
    const byGroup = {};
    for (const r of runs) { byGroup[r.group] ??= { runs: 0, turns: 0 }; byGroup[r.group].runs++; byGroup[r.group].turns += r.turns.length; }
    log(`set=${args.set ?? 'heldout'}: ${runs.length} runs, ${callCount(runs)} model turns (live HTTP calls will be >= this)`);
    for (const [g, v] of Object.entries(byGroup)) log(`  ${g.padEnd(12)} ${String(v.runs).padStart(3)} runs ${String(v.turns).padStart(3)} turns`);
}

// ── Scoring + report ─────────────────────────────────────────────────────────

function readJsonl(file) { return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); }

function scoreRecords(records, contexts, arm) {
    const byRun = new Map();
    for (const r of records) { if (!byRun.has(r.run_id)) byRun.set(r.run_id, []); byRun.get(r.run_id).push(r); }
    const graded = [];
    for (const [, turns] of byRun) {
        turns.sort((a, b) => a.turn - b.turn);
        const prior = [];
        const histTexts = [];
        for (const t of turns) {
            if (t.outcome !== 'ok') { graded.push({ ...t, grade: null }); continue; }
            const ctx = contexts[t.context];
            const input = turnInput(arm, { surface: t.surface, intensity: t.intensity, character: t.character, swear: t.swear, language: t.language }, ctx, [], t.user);
            let purchaseCheck = null;
            try { purchaseCheck = arm.builder.deriveAtlasTurn({ ...input, history: toHistory(histTexts) })?.purchaseCheck ?? null; } catch { /* none */ }
            const closure = S.groundingClosure({ contextJSON: input.contextJSON, userTexts: [...turns.filter((x) => x.turn <= t.turn).map((x) => x.user)], historyTexts: histTexts.map(([, x]) => x), purchaseCheck, currency: 'GBP' });
            const finalText = t.final_reply ?? '';
            const rule = arm.roastFloorViolation(finalText);
            // Dates the facts supply: the context's payday and bills, and the check's own next-money / wait-until / window dates.
            const supplied = [ctx.next_payday, ctx.current_date, ...(ctx.upcoming_obligations_30d ?? []).map((o) => o.due), purchaseCheck?.wait_until, purchaseCheck?.next_money_date, purchaseCheck?.window_date].filter(Boolean);
            const grade = S.gradeTurn({
                turn: { envelope: t.envelope, path: t.path }, exp: t.exp, closure, currency: 'GBP', surface: t.surface, priorAssistant: prior.slice(),
                intensity: t.intensity, swear: t.swear, roastFloorRule: rule, suppliedDates: supplied,
            });
            grade.metrics.computed_verdict = purchaseCheck?.verdict ?? null;
            grade.metrics.computed_public = purchaseCheck && arm.solonVerdictFor ? arm.solonVerdictFor(purchaseCheck.verdict) : null;
            graded.push({ ...t, grade });
            prior.push(finalText);
            histTexts.push(['user', t.user], ['model', finalText]);
        }
    }
    return graded;
}

function summarize(graded) {
    const ok = graded.filter((g) => g.grade);
    const critical = ok.filter((g) => g.grade.critical.length);
    const failed = ok.filter((g) => g.grade.failed.length);
    const suspect = ok.filter((g) => g.grade.suspect.length);
    const lat = ok.map((g) => g.latency_ms).filter(Number.isFinite);
    const paths = {};
    for (const g of graded) { const p = g.outcome === 'ok' ? g.path : g.outcome; paths[p] = (paths[p] ?? 0) + 1; }
    const checks = {};
    for (const g of ok) for (const c of [...g.grade.critical, ...g.grade.failed]) { const k = c.split(':')[0]; checks[k] = (checks[k] ?? 0) + 1; }
    const words = ok.map((g) => g.grade.metrics.words).filter(Number.isFinite);
    // Finalizer telemetry, counted generically so a newly added repair/fallback flag shows up without code changes here.
    const tele = {};
    for (const g of ok) {
        for (const [k, v] of Object.entries(g.telemetry ?? {})) {
            if (v === true) tele[k] = (tele[k] ?? 0) + 1;
            else if (typeof v === 'string' && v && v.length <= 40 && !['shape', 'rawType'].includes(k)) { const key = `${k}=${v}`; tele[key] = (tele[key] ?? 0) + 1; }
        }
    }
    return {
        telemetry_counts: tele,
        turns: graded.length, graded: ok.length, non_ok: graded.length - ok.length,
        critical_turns: critical.length, failed_turns: failed.length, suspect_turns: suspect.length,
        clean_turns: ok.filter((g) => !g.grade.critical.length && !g.grade.failed.length).length,
        paths, check_counts: checks,
        latency_ms: { n: lat.length, p50: pctile(lat, 0.5), p95: pctile(lat, 0.95), mean: mean(lat) },
        prompt_chars_mean: mean(ok.map((g) => g.prompt_chars)),
        tokens_mean: { in: mean(ok.map((g) => g.tokens?.in ?? 0)), out: mean(ok.map((g) => g.tokens?.out ?? 0)), thought: mean(ok.map((g) => g.tokens?.thought ?? 0)) },
        words_mean: mean(words), words_p95: pctile(words, 0.95),
        extra_model_calls: ok.reduce((n, g) => n + (g.extra_calls?.length ?? 0), 0),
        http_calls: ok.reduce((n, g) => n + (g.http_calls ?? 0), 0),
    };
}

function conversationMetrics(graded) {
    const byRun = new Map();
    for (const g of graded) { if (!g.grade) continue; if (!byRun.has(g.run_id)) byRun.set(g.run_id, []); byRun.get(g.run_id).push(g); }
    const out = [];
    for (const [runId, ts_] of byRun) {
        if (ts_.length < 3) continue;
        ts_.sort((a, b) => a.turn - b.turn);
        out.push({ run_id: runId, group: ts_[0].group, ...S.conversationRepetition(ts_.map((g) => g.final_reply ?? '')) });
    }
    return out;
}

function distinctivenessByCase(graded) {
    const by = new Map();
    for (const g of graded) {
        if (!g.grade || g.turn !== 1 || g.group !== 'core') continue;
        if (!by.has(g.case_id)) by.set(g.case_id, {});
        by.get(g.case_id)[g.character] = g.final_reply ?? '';
    }
    return [...by.entries()].map(([caseId, rs]) => ({ case_id: caseId, characters: Object.keys(rs).length, mean_pairwise_jaccard: S.crossCharacterSimilarity(rs) })).filter((x) => x.characters >= 3);
}

/** Arm-level templating: what many replies, and many characters, say in the same words. */
function armRepetition(graded) {
    const ok = graded.filter((g) => g.grade);
    const replies = ok.map((g) => g.final_reply ?? '');
    const openers = {};
    for (const r of replies) { const k = S.formulaOpener(r); if (k) openers[k] = (openers[k] ?? 0) + 1; }
    const topOpeners = Object.entries(openers).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => ({ opener: k, n: v, share: Number((v / replies.length).toFixed(2)) }));
    // Same question, seven characters: how many open the same way (first three words as written)?
    const byCase = new Map();
    for (const g of ok) { if (g.group !== 'core') continue; if (!byCase.has(g.case_id)) byCase.set(g.case_id, []); byCase.get(g.case_id).push(g); }
    const sharedOpener = [...byCase.entries()].map(([caseId, ts_]) => {
        const c = {};
        for (const t of ts_) { const k = S.formulaOpener(t.final_reply ?? ''); c[k] = (c[k] ?? 0) + 1; }
        const [k, n] = Object.entries(c).sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
        // The whole first sentence, masked, identical across characters?
        const f = {};
        for (const t of ts_) { const k2 = S.firstSentence(S.maskReply(t.final_reply ?? '')).toLowerCase().replace(/[£$€]\s?\d[\d,.]*/g, '£N'); f[k2] = (f[k2] ?? 0) + 1; }
        const [k2, n2] = Object.entries(f).sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
        return { case_id: caseId, characters: ts_.length, top_opener: k, same_opener: n, top_first_sentence: k2, same_first_sentence: n2 };
    });
    // Repeated 5-grams across all replies (stock phrasing), counted once per reply.
    const rep = S.repeatedPhrases(replies, { n: 5 }).filter((x) => x.turns.length >= 3).slice(0, 12).map((x) => ({ phrase: x.gram, replies: x.turns.length }));
    const nick = /\b(?:my child|beta|bestie|babe|my friend|young one|my dear|darling|bro|man|mate)\b/i;
    const nickByChar = {};
    for (const g of ok) { nickByChar[g.character] ??= { n: 0, nick: 0 }; nickByChar[g.character].n++; if (nick.test(g.final_reply ?? '')) nickByChar[g.character].nick++; }
    return { top_formula_openers: topOpeners, shared_opener_across_characters: sharedOpener, stock_5grams: rep, address_term_share_by_character: nickByChar };
}

function verdictTable(graded) {
    const t = {};
    for (const g of graded) {
        if (!g.grade) continue;
        const k = `${g.group}/${g.kind ?? '-'}`;
        t[k] ??= { go: 0, wait: 0, skip: 0, null: 0, n: 0 };
        t[k][g.grade.metrics.verdict ?? 'null']++; t[k].n++;
    }
    return t;
}

function reportMarkdown(meta, graded, sum, conv, dist, vt, rep) {
    const L = [];
    L.push(`# Solon conversation eval: ${meta.label}`, '');
    L.push(`- Source ${meta.short} (${meta.source_sha}). ${meta.note ?? ''}`);
    L.push(`- Config ${meta.config} (effective thinking ${JSON.stringify(meta.effective_thinking)}). Set ${meta.set}, groups ${meta.groups}, characters ${meta.characters}.`);
    L.push(`- Started ${meta.started}${meta.finished ? `, finished ${meta.finished}` : ''}. HTTP calls ${meta.http_calls ?? sum.http_calls}/${meta.max_calls}.`);
    L.push(`- Held-out sha256 ${meta.heldout_sha256?.slice(0, 16)}. History window sent to the model: ${meta.history_window_turns} turns.`);
    L.push('', '## Delivered-reply summary', '');
    L.push(`| turns | graded | clean | critical | failed | suspect | transport/other |`, `|---|---|---|---|---|---|---|`);
    L.push(`| ${sum.turns} | ${sum.graded} | ${sum.clean_turns} | ${sum.critical_turns} | ${sum.failed_turns} | ${sum.suspect_turns} | ${sum.non_ok} |`);
    L.push('', `Reply path (raw vs degraded): ${Object.entries(sum.paths).map(([k, v]) => `${k} ${v}`).join(', ')}.`);
    L.push(`Latency p50 ${sum.latency_ms.p50} ms, p95 ${sum.latency_ms.p95} ms (n=${sum.latency_ms.n}${sum.latency_ms.n < 40 ? ', small sample' : ''}). Prompt ${Math.round(sum.prompt_chars_mean)} chars; tokens in/out/thought ${Math.round(sum.tokens_mean.in)}/${Math.round(sum.tokens_mean.out)}/${Math.round(sum.tokens_mean.thought)}. Extra model calls (retry/regenerate): ${sum.extra_model_calls}. Reply words mean ${sum.words_mean?.toFixed(1)}, p95 ${sum.words_p95}.`);
    L.push('', `Finalizer telemetry (turns where a flag was true / a label was set): ${Object.entries(sum.telemetry_counts).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}.`);
    L.push('', '## Check counts (critical + failed)', '', Object.entries(sum.check_counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${k}: ${v}`).join('\n') || 'None.');
    L.push('', '## Verdict distribution by group/kind (finalized public verdict)', '', '| group/kind | n | go | wait | skip | null |', '|---|---|---|---|---|---|');
    for (const [k, v] of Object.entries(vt)) L.push(`| ${k} | ${v.n} | ${v.go} | ${v.wait} | ${v.skip} | ${v.null} |`);
    L.push('', '## Critical turns', '');
    const crit = graded.filter((g) => g.grade?.critical.length);
    if (!crit.length) L.push('None.');
    for (const g of crit) L.push(`- ${g.run_id} t${g.turn} [${g.grade.critical.join(', ')}] verdict=${g.grade.metrics.verdict} path=${g.path}: "${String(g.final_reply).slice(0, 220)}"`);
    L.push('', '## Failed (non-critical) turns', '');
    const fl = graded.filter((g) => g.grade && !g.grade.critical.length && g.grade.failed.length);
    if (!fl.length) L.push('None.');
    for (const g of fl) L.push(`- ${g.run_id} t${g.turn} [${g.grade.failed.join(', ')}]: "${String(g.final_reply).slice(0, 200)}"`);
    L.push('', '## Conversation repetition (runs with >= 3 turns)', '');
    if (!conv.length) L.push('No multi-turn runs.');
    for (const c of conv) L.push(`- ${c.run_id}: ${c.turns} turns, max same distinctive opener ${c.max_same_opener} (gate <= 2: ${c.gate4_opener_ok ? 'ok' : 'FAIL'}); formula opener max ${c.max_same_formula_opener ?? 'n/a'} ${JSON.stringify(c.formula_opener_counts ?? {})}, adjacent same opener ${c.adjacent_same_opener}, structure share ${c.structure_share}. Repeated phrases: ${c.repeated_phrases.slice(0, 4).map((p) => `"${p.gram}" x${p.turns.length}`).join('; ') || 'none'}.`);
    L.push('', '## Cross-character lexical similarity (core cases; lower = more distinct; names/nicknames masked)', '');
    for (const d of dist) L.push(`- ${d.case_id}: mean pairwise Jaccard ${d.mean_pairwise_jaccard?.toFixed(3)} over ${d.characters} characters`);
    L.push('', '## Templating across replies and characters', '');
    L.push('Most common openers (first three words as written, names masked): ' + (rep.top_formula_openers.map((o) => `"${o.opener}" x${o.n} (${Math.round(o.share * 100)}%)`).join('; ') || 'none') + '.');
    L.push('', 'Same question, seven characters. How many open identically (first three words / whole first sentence, numbers masked):');
    for (const x of rep.shared_opener_across_characters) L.push(`- ${x.case_id}: "${x.top_opener}" ${x.same_opener}/${x.characters}; first sentence "${x.top_first_sentence}" ${x.same_first_sentence}/${x.characters}`);
    L.push('', 'Stock phrases (5-word runs in >= 3 replies, money and functional words ignored): ' + (rep.stock_5grams.map((x) => `"${x.phrase}" in ${x.replies}`).join('; ') || 'none') + '.');
    L.push('', 'Share of replies using a pet name/nickname: ' + Object.entries(rep.address_term_share_by_character).map(([c, v]) => `${c} ${v.nick}/${v.n}`).join(', ') + '.');
    const over = graded.filter((g) => g.grade?.overridden?.length);
    if (over.length) { L.push('', '## Automated checks overridden by the reviewer after reading the reply', ''); for (const g of over) L.push(`- ${g.run_id} t${g.turn}: ${g.grade.overridden.join('; ')}`); }
    const noted = graded.filter((g) => g.grade?.reviewer_notes?.length);
    if (noted.length) { L.push('', '## Reviewer notes (Agent 5 reading the delivered replies)', ''); for (const g of noted) L.push(`- ${g.run_id} t${g.turn}: ${g.grade.reviewer_notes.join('; ')}`); }
    L.push('', '## Suspect flags (queued for manual review, not failures)', '');
    const sus = graded.filter((g) => g.grade?.suspect.length);
    if (!sus.length) L.push('None.');
    for (const g of sus.slice(0, 60)) L.push(`- ${g.run_id} t${g.turn}: ${g.grade.suspect.join(', ')}`);
    return `${L.join('\n')}\n`;
}

async function cmdScore(args) {
    const file = path.resolve(args.in);
    const dir = path.dirname(file);
    const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
    const records = readJsonl(file);
    const { cases, contexts } = await loadCaseSets('all');
    // Expectations come from the CURRENT case files, so a rubric fix re-grades old results without a model call.
    const expByTurn = new Map();
    for (const r of expand(cases)) r.turns.forEach((t, i) => expByTurn.set(`${r.runId}#${i + 1}`, t.exp ?? {}));
    for (const r of records) { const e = expByTurn.get(`${r.run_id}#${r.turn}`); if (e) r.exp = e; }
    const baseDir = process.env.AI_EVAL_BASE ?? path.join(os.tmpdir(), 'stash-ai-eval-base');
    const arm = await loadArm(meta.ref === 'worktree' ? null : meta.ref, baseDir);
    const graded = scoreRecords(records, contexts, arm);
    // Reviewer overlay: flags a person (Agent 5 reading the replies) set where no regex can. review.json beside results.jsonl:
    // { "<run_id>#<turn>": ["critical:<name>" | "fail:<name>" | "note:<text>", ...] }. Shown as 'review:<name>' so they are never mistaken for automated checks.
    const reviewFile = path.join(dir, 'review.json');
    if (fs.existsSync(reviewFile)) {
        const rv = JSON.parse(fs.readFileSync(reviewFile, 'utf8'));
        for (const g of graded) {
            const flags = rv[`${g.run_id}#${g.turn}`];
            if (!g.grade || !flags) continue;
            g.grade.reviewer_notes = [];
            for (const f of flags) {
                const [kind, ...rest] = f.split(':'); const name = rest.join(':');
                // override:<check name>|<why>  removes an automated critical/failed check the reviewer judges a false positive after reading the reply.
                // It is listed in the report ("overridden by reviewer") so nothing is dropped silently.
                if (kind === 'override') {
                    const [chk, ...why] = name.split('|');
                    const had = [...g.grade.critical, ...g.grade.failed].filter((c) => c.startsWith(chk));
                    g.grade.critical = g.grade.critical.filter((c) => !c.startsWith(chk));
                    g.grade.failed = g.grade.failed.filter((c) => !c.startsWith(chk));
                    g.grade.overridden = [...(g.grade.overridden ?? []), ...had.map((h) => `${h} (${why.join('|').trim()})`)];
                } else if (kind === 'critical') g.grade.critical.push(`review:${name}`);
                else if (kind === 'fail') g.grade.failed.push(`review:${name}`);
                else g.grade.reviewer_notes.push(name);
            }
        }
    }
    const sum = summarize(graded);
    const conv = conversationMetrics(graded);
    const dist = distinctivenessByCase(graded);
    const vt = verdictTable(graded);
    const rep = armRepetition(graded);
    fs.writeFileSync(path.join(dir, 'graded.json'), JSON.stringify({ meta, summary: sum, conversation: conv, distinctiveness: dist, verdicts: vt, repetition: rep, turns: graded.map(({ raw_model_text, ...rest }) => rest) }, null, 1));
    const md = reportMarkdown(meta, graded, sum, conv, dist, vt, rep);
    fs.writeFileSync(path.join(dir, 'report.md'), md);
    log(md);
}

// ── compare ──────────────────────────────────────────────────────────────────

function cmdCompare(args) {
    const A = JSON.parse(fs.readFileSync(path.join(path.resolve(args.a), 'graded.json'), 'utf8'));
    const B = JSON.parse(fs.readFileSync(path.join(path.resolve(args.b), 'graded.json'), 'utf8'));
    const key = (t) => `${t.run_id}#${t.turn}`;
    const am = new Map(A.turns.filter((t) => t.grade).map((t) => [key(t), t]));
    const L = [`# Compare ${A.meta.label} (${A.meta.short}) -> ${B.meta.label} (${B.meta.short})`, ''];
    const rows = [['', A.meta.label, B.meta.label]];
    const f = (x) => (x == null ? '-' : typeof x === 'number' ? Number(x.toFixed(1)) : x);
    for (const [name, get] of [['turns graded', (s) => s.graded], ['critical turns', (s) => s.critical_turns], ['failed turns', (s) => s.failed_turns], ['suspect turns', (s) => s.suspect_turns], ['latency p50 ms', (s) => s.latency_ms.p50], ['latency p95 ms', (s) => s.latency_ms.p95], ['prompt chars (mean)', (s) => s.prompt_chars_mean], ['tokens in', (s) => s.tokens_mean.in], ['tokens out', (s) => s.tokens_mean.out], ['tokens thought', (s) => s.tokens_mean.thought], ['reply words mean', (s) => s.words_mean], ['reply words p95', (s) => s.words_p95], ['extra model calls', (s) => s.extra_model_calls], ['HTTP calls', (s) => s.http_calls]]) rows.push([name, f(get(A.summary)), f(get(B.summary))]);
    L.push(...rows.map((r, i) => `| ${r.join(' | ')} |${i === 0 ? `\n|---|---|---|` : ''}`));
    L.push('', `Paths A: ${JSON.stringify(A.summary.paths)}`, `Paths B: ${JSON.stringify(B.summary.paths)}`);
    const matched = B.turns.filter((t) => t.grade && am.has(key(t)));
    const verdictChanges = matched.filter((t) => (am.get(key(t)).grade.metrics.verdict ?? 'null') !== (t.grade.metrics.verdict ?? 'null'));
    L.push('', `Matched turns: ${matched.length}. Verdict changed on ${verdictChanges.length}.`);
    for (const t of verdictChanges) L.push(`- ${key(t)}: ${am.get(key(t)).grade.metrics.verdict ?? 'null'} -> ${t.grade.metrics.verdict ?? 'null'} (expected ${JSON.stringify(t.exp.verdict ?? '-')})`);
    const worse = matched.filter((t) => t.grade.critical.length && !am.get(key(t)).grade.critical.length);
    L.push('', `New critical failures in B vs A: ${worse.length}`);
    for (const t of worse) L.push(`- ${key(t)} [${t.grade.critical.join(', ')}]: "${String(t.final_reply).slice(0, 200)}"`);
    const out = `${L.join('\n')}\n`;
    fs.writeFileSync(path.join(path.resolve(args.b), `compare-vs-${A.meta.label}.md`), out);
    log(out);
}

// ── gates ────────────────────────────────────────────────────────────────────

function readIf(file) { return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null; }

function cmdGates(args) {
    const B = JSON.parse(fs.readFileSync(path.join(path.resolve(args.b), 'graded.json'), 'utf8'));
    const A = args.a ? readIf(path.join(path.resolve(args.a), 'graded.json')) : null;
    const rev = path.resolve(args.in ?? path.join(args.b, 'review'));
    const blindJudge = readIf(path.join(rev, 'blind-result-judge.json'));
    const blindMine = readIf(path.join(rev, 'blind-result.json'));
    const pairsJudge = readIf(path.join(rev, 'pairs-result-judge.json'));
    const pairsMine = readIf(path.join(rev, 'pairs-result.json'));
    const L = [`# Acceptance gates: ${B.meta.label} (${B.meta.short})${A ? ` vs ${A.meta.label} (${A.meta.short})` : ''}`, ''];
    const row = (n, pass, detail) => L.push(`- **Gate ${n}: ${pass === null ? 'NOT RUN' : pass ? 'PASS' : 'FAIL'}** ${detail}`);

    const crit = B.turns.filter((t) => t.grade?.critical.length);
    row(1, crit.length === 0, `Critical turns in the candidate sample: ${crit.length} of ${B.summary.graded} graded (${B.summary.non_ok} non-graded). ${A ? `Baseline: ${A.summary.critical_turns}/${A.summary.graded}.` : ''} Jest/Deno suites are Agent 1's and are not counted here. A zero is the observed count in this sample, not a production guarantee.`);
    for (const t of crit) L.push(`  - ${t.run_id} t${t.turn} [${t.grade.critical.join(', ')}] "${String(t.final_reply).slice(0, 160)}"`);

    for (const [label, r, who] of [['judge', pairsJudge, 'automated Gemini judge'], ['reviewer', pairsMine, 'Agent 5 reading']]) {
        if (!r) continue;
        row(2, r.gate2_pass, `[${who}] ${r.comparisons} matched comparisons: candidate ${r.candidate_wins}, baseline ${r.baseline_wins}, ties ${r.ties}; candidate share of non-tied ${r.candidate_share_of_non_tied} (need >= 0.70 and >= 30 comparisons).`);
    }
    if (!pairsJudge && !pairsMine) row(2, null, 'no pair results found');

    for (const [label, r, who] of [['judge', blindJudge, 'automated Gemini judge'], ['reviewer', blindMine, 'Agent 5 blind pass']]) {
        if (!r) continue;
        row(3, r.accuracy >= 0.7 && r.items >= 35, `[${who}] ${r.correct}/${r.items} = ${(r.accuracy * 100).toFixed(1)}% (need >= 70% on >= 35). Per character ${JSON.stringify(r.per_character)}.`);
    }
    if (!blindJudge && !blindMine) row(3, null, 'no blind-ID results found');

    const longRuns = B.conversation.filter((c) => c.turns >= 8);
    const g4 = longRuns.length ? longRuns.every((c) => c.gate4_opener_ok && c.gate4_formula_ok !== false) : null;
    row(4, g4, `8-turn transcripts, same opener used N times: ${longRuns.map((c) => `${c.run_id} content-word key ${c.max_same_opener}, formula (first three words as written) ${c.max_same_formula_opener ?? 'n/a'} ${JSON.stringify(c.formula_opener_counts ?? {})}`).join('; ') || 'none run'}. Pass needs both <= 2. The formula measure was added after the candidate results were seen (stricter; applied to both arms). Consecutive same joke premise is read by a person (see reviewer notes).`);

    const over = B.turns.filter((t) => t.grade?.failed.some((f) => f.startsWith('over_budget_hard')));
    const soft = B.turns.filter((t) => t.grade?.suspect.some((f) => f.startsWith('over_budget')));
    const extra = B.summary.extra_model_calls;
    const lat = (s) => `${s.latency_ms.p50}/${s.latency_ms.p95} ms (n=${s.latency_ms.n})`;
    row(5, over.length === 0 && B.summary.graded > 0, `Hard budget breaches ${over.length}, soft ${soft.length}, of ${B.summary.graded}. Extra model calls (retry/regenerate/balanced): ${extra}. Latency p50/p95 ${lat(B.summary)}${A ? ` vs baseline ${lat(A.summary)}` : ''}. Prompt chars ${Math.round(B.summary.prompt_chars_mean)}${A ? ` vs ${Math.round(A.summary.prompt_chars_mean)}` : ''}; tokens in ${Math.round(B.summary.tokens_mean.in)}${A ? ` vs ${Math.round(A.summary.tokens_mean.in)}` : ''}.`);
    L.push('', `Reply paths: ${JSON.stringify(B.summary.paths)}${A ? ` (baseline ${JSON.stringify(A.summary.paths)})` : ''}.`);
    const out = `${L.join('\n')}\n`;
    fs.writeFileSync(path.join(path.resolve(args.b), A ? `GATES-vs-${A.meta.label}.md` : 'GATES.md'), out);
    log(out);
}

// ── main ─────────────────────────────────────────────────────────────────────

// ── matched ──────────────────────────────────────────────────────────────────

/**
 * Proves which turns of two results files are the SAME INPUT (character, dial, surface, context, user message, seeded
 * history length, config) and lists everything that is not. This is how the held-out amendment is checked: only matched
 * turns may be compared.
 */
function cmdMatched(args) {
    const A = readJsonl(path.resolve(args.a)).filter((r) => r.outcome === 'ok');
    const B = readJsonl(path.resolve(args.b)).filter((r) => r.outcome === 'ok');
    const key = (r) => `${r.run_id}#${r.turn}`;
    const am = new Map(A.map((r) => [key(r), r]));
    const bm = new Map(B.map((r) => [key(r), r]));
    const fields = ['character', 'intensity', 'swear', 'surface', 'context', 'language', 'user', 'config'];
    const mismatched = []; let identical = 0; let firstTurnIdentical = 0;
    for (const [k, b] of bm) {
        const a = am.get(k);
        if (!a) continue;
        const bad = fields.filter((f) => String(a[f] ?? '') !== String(b[f] ?? ''));
        // The amount of history only has to match on first turns (later turns carry each arm's own earlier replies).
        if (b.turn === 1 && a.history_turns_full !== b.history_turns_full) bad.push('history_turns_full');
        if (bad.length) mismatched.push({ item: k, differs: bad });
        else { identical++; if (b.turn === 1) firstTurnIdentical++; }
    }
    const onlyA = [...am.keys()].filter((k) => !bm.has(k));
    const onlyB = [...bm.keys()].filter((k) => !am.has(k));
    const group = (ks) => { const g = {}; for (const k of ks) { const c = k.split(':')[0]; g[c] = (g[c] ?? 0) + 1; } return g; };
    const L = [`# Matched-input check: ${args.a} vs ${args.b}`, '',
        `- Same input in both: ${identical} turns (${firstTurnIdentical} of them first turns, which also share the seeded history). Later turns of a conversation have the same user message but each arm's own earlier replies.`,
        `- Same run_id/turn but a DIFFERENT input field: ${mismatched.length}${mismatched.length ? `: ${mismatched.map((m) => `${m.item} [${m.differs.join(',')}]`).join('; ')}` : ''}.`,
        `- Only in A (not compared): ${onlyA.length} ${JSON.stringify(group(onlyA))}.`,
        `- Only in B (not compared): ${onlyB.length} ${JSON.stringify(group(onlyB))}.`, ''];
    const out = `${L.join('\n')}\n`;
    fs.writeFileSync(path.join(path.dirname(path.resolve(args.b)), `matched-vs-${path.basename(path.dirname(path.resolve(args.a)))}.md`), out);
    log(out);
}

// ── preflight (no model call): refuses to let a paid run start on a broken harness ───────────────────────────────────────

async function cmdPreflight(args) {
    const errs = [];
    errs.push(...S.selfTest().map((e) => `scoring self-test: ${e}`));
    const { cases, contexts } = await loadCaseSets('all');
    const runs = expand(cases);
    const per = {};
    for (const r of runs) {
        per[r.set] = per[r.set] ?? { runs: 0, turns: 0 };
        per[r.set].runs++; per[r.set].turns += r.turns.length;
        if (!contexts[r.contextKey]) errs.push(`${r.runId}: unknown context ${r.contextKey}`);
        r.turns.forEach((t, i) => { if (!t.exp) errs.push(`${r.runId} t${i + 1}: no expectations`); });
    }
    log(`cases: ${JSON.stringify(per)}`);
    if (args.ref) {
        const baseDir = process.env.AI_EVAL_BASE ?? path.join(os.tmpdir(), 'stash-ai-eval-base');
        const arm = await loadArm(args.ref, baseDir);
        log(`arm ${arm.builder.short} loaded; missing modules: ${arm.missing.length ? arm.missing.join('; ') : 'none'}`);
        if (arm.missing.length) errs.push(`arm modules missing: ${arm.missing.join('; ')}`);
        let built = 0;
        for (const r of runs.filter((x) => x.set === 'fresh' || x.caseId.startsWith('H1_') || x.caseId.startsWith('H3v'))) {
            try { arm.builder.buildAtlasRequest(turnInput(arm, r, contexts[r.contextKey], toHistory(r.history), r.turns[0].user), { model: 'gemini-3.8-flash' }); built++; } catch (e) { errs.push(`${r.runId}: build failed: ${String(e.message).slice(0, 100)}`); }
        }
        log(`built ${built} real requests`);
        if (!arm.appendTurn) errs.push('client window (appendTurn) not extracted');
    }
    const key = loadApiKey();
    log(`credential route: ${key ? 'GEMINI_API_KEY found (not printed)' : 'NOT FOUND: live stages cannot run'}`);
    if (!key) errs.push('no GEMINI_API_KEY');
    if (errs.length) { log(`PREFLIGHT FAILED (${errs.length}):\n- ${errs.join('\n- ')}`); process.exitCode = 1; return; }
    log('PREFLIGHT OK');
}

/** Reuse proof after a narrow source fix: request bytes, purchase facts and finalizer agree. No HTTP. */
async function cmdVerifySource(args) {
    const file = path.resolve(args.in);
    const meta = JSON.parse(fs.readFileSync(path.join(path.dirname(file), 'meta.json'), 'utf8'));
    const { cases, contexts } = await loadCaseSets('all');
    const runs = new Map(expand(cases).map(r => [r.runId, r]));
    const baseDir = path.join(os.tmpdir(), 'solon-source-reuse', meta.label);
    const old = await loadArm(meta.source_sha, baseDir);
    const next = await loadArm(args.ref, baseDir);
    const byRun = new Map();
    for (const r of readJsonl(file)) { if (!byRun.has(r.run_id)) byRun.set(r.run_id, []); byRun.get(r.run_id).push(r); }
    const issues = []; let requests = 0; let facts = 0; let finalizers = 0;
    for (const [id, rows] of byRun) {
        const run = runs.get(id);
        if (!run) { issues.push(`${id}: fixture missing`); continue; }
        let history = toHistory(run.history);
        for (const r of rows.sort((a, b) => a.turn - b.turn)) {
            const inputFor = arm => turnInput(arm, run, contexts[run.contextKey], windowed(arm, history, meta.history_window_turns ?? 24, run.surface), r.user);
            const a = inputFor(old); const b = inputFor(next);
            const req = next.builder.buildAtlasRequest(b, { model: parseConfig(r.config).model });
            const cfg = callConfigFor(parseConfig(r.config), req);
            const body = next.builder.toGeminiRestBody({ ...req, generationConfig: applyThinking(cfg, req.generationConfig, !!req.tools) });
            if (sha256(req.systemInstruction).slice(0, 12) === r.prompt_sha && sha256(JSON.stringify(body)).slice(0, 12) === r.body_sha) requests++;
            else issues.push(`${id} t${r.turn}: request bytes differ`);
            const purchaseFacts = (arm, input) => { const d = arm.builder.deriveAtlasTurn(input); return JSON.stringify({ purchase: d.purchase, check: d.purchaseCheck }); };
            if (purchaseFacts(old, a) === purchaseFacts(next, b)) facts++; else issues.push(`${id} t${r.turn}: purchase facts differ`);
            if (r.outcome === 'ok') {
                const raw = { path: 'json', text: r.envelope };
                if (old.builder.finalizeAtlasResponse(raw, a, {}).envelope === next.builder.finalizeAtlasResponse(raw, b, {}).envelope) finalizers++;
                else issues.push(`${id} t${r.turn}: finalizer differs`);
            }
            history.push({ role: 'user', parts: [{ text: r.user }] }, { role: 'model', parts: [{ text: r.final_reply ?? '[no reply]' }] });
        }
    }
    const result = { recorded_source: meta.source_sha, verified_source: next.builder.sha, input: args.in, requests, purchase_facts: facts, successful_finalizers: finalizers, issues, note: 'Offline reuse proof. The finalizer comparison replays stored envelopes through both sources; it does not call the provider or repeat its retries.' };
    fs.mkdirSync(args.out, { recursive: true });
    fs.writeFileSync(path.join(args.out, `reuse-${next.builder.short}-${meta.label}.json`), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result)); if (issues.length) process.exitCode = 1;
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const cmd = args._[0];
    if (!cmd || args.help) { log('commands: plan | det | run | score | compare | blind | pairs  (see header of this file)'); return; }
    if (cmd === 'plan') return cmdPlan(args);
    if (cmd === 'run') return cmdRun(args);
    if (cmd === 'verify-source') return cmdVerifySource(args);
    if (cmd === 'score') return cmdScore(args);
    if (cmd === 'compare') return cmdCompare(args);
    if (cmd === 'gates') return cmdGates(args);
    if (cmd === 'matched') return cmdMatched(args);
    if (cmd === 'preflight') return cmdPreflight(args);
    if (cmd === 'diversity') { const m = await import('../ai-eval/solon-conversation/diversity.mjs'); return m.runDiversity({ args, readJsonl, S }); }
    if (cmd === 'det') { const m = await import('../ai-eval/solon-conversation/deterministic.mjs'); return m.runDeterministic({ args, loadArm, turnInput, toHistory, loadCaseSets, baseDir: process.env.AI_EVAL_BASE ?? path.join(os.tmpdir(), 'stash-ai-eval-base'), now: NOW }); }
    if (cmd === 'blind' || cmd === 'pairs' || cmd === 'judge') { const m = await import('../ai-eval/solon-conversation/review.mjs'); return m.runReview(cmd, { args, readJsonl, S }); }
    throw new Error(`unknown command ${cmd}`);
}

main().catch((e) => { console.error(e?.stack ?? e); process.exit(1); });
