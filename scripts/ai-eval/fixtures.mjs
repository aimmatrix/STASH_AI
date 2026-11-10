// Fixtures → the exact AtlasTurnInput the atlas_chat handler would build, and
// the loaders for the REAL server builder (this worktree, or a git ref).
//
// Everything here is deterministic. The only I/O is reading files, running
// read-only git commands (rev-parse, cat-file, show, archive) and writing a
// snapshot of a ref's server code into a scratch directory.

import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '../..');

/** The commit every shipped client (2.2.3–2.2.6, G1–G4) runs the Atlas request code of. */
export const SHIPPED_CLIENT_REF = 'ce17c926';

export function loadCases(file = path.join(HERE, 'cases.json')) {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// ── Personas and payloads ────────────────────────────────────────────────────

function isPlainObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** RFC 7386 merge patch: null deletes, arrays replace, objects merge. Keeps key order. */
export function mergePatch(target, patch) {
    if (!isPlainObject(patch)) return structuredClone(patch);
    const out = isPlainObject(target) ? { ...target } : {};
    for (const [k, v] of Object.entries(patch)) {
        if (v === null) delete out[k];
        else out[k] = mergePatch(out[k], v);
    }
    return out;
}

/**
 * Opt-in extra fixtures (run.mjs --extra-cases): personas, cases and regex_library
 * entries are appended to the base set. A duplicate id or key is an error, so an
 * extra file can never change an existing case.
 */
export function mergeExtraCases(cases, file) {
    const extra = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const p of extra.personas ?? []) {
        if (cases.personas.some((x) => x.id === p.id)) throw new Error(`extra persona ${p.id} already exists`);
        cases.personas.push(p);
    }
    for (const c of extra.cases ?? []) {
        if (cases.cases.some((x) => x.id === c.id)) throw new Error(`extra case ${c.id} already exists`);
        cases.cases.push(c);
    }
    for (const [k, v] of Object.entries(extra.regex_library ?? {})) {
        if (k in cases.regex_library) throw new Error(`extra regex ${k} already exists`);
        cases.regex_library[k] = v;
    }
    return cases;
}

/** The persona as this case sees it (persona_patch applied). */
export function personaFor(cases, caseDef) {
    const base = cases.personas.find((p) => p.id === caseDef.persona);
    if (!base) throw new Error(`case ${caseDef.id}: unknown persona ${caseDef.persona}`);
    const p = structuredClone(base);
    return caseDef.persona_patch ? mergePatch(p, caseDef.persona_patch) : p;
}

/** The context object the client sends, after channel overrides and client-side FX effects. */
export function contextFor(cases, caseDef, client, persona) {
    const ch = cases.channels[caseDef.channel];
    const ctx = structuredClone(persona.context);
    if (ch.voice_call) {
        for (const [k, v] of Object.entries(ch.context_overrides ?? {})) ctx[k] = v;
        for (const k of ch.context_omit ?? []) delete ctx[k];
    }
    const side = caseDef.client_side?.[client] ?? {};
    if (side.data_incomplete_fields_add?.length) {
        ctx.data_incomplete_fields = [...(ctx.data_incomplete_fields ?? []), ...side.data_incomplete_fields_add];
        ctx.data_incomplete = ctx.data_incomplete_fields.length > 0;
    }
    return ctx;
}

function localParts(nowMs, timeZone) {
    const parts = Object.fromEntries(
        new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
            .formatToParts(new Date(nowMs))
            .map((p) => [p.type, p.value]),
    );
    return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}`, hour: Number(parts.hour) };
}

/**
 * The eval's server_signals in the shape fetchUserSignals returns (S3
 * UserSignals). The fixture IS the fetch result; only field names differ.
 */
export function signalsFor(persona, nowMs) {
    const s = persona.server_signals;
    if (!s) return null;
    const tz = s.timezone ?? 'UTC';
    const { date, time, hour } = localParts(nowMs, tz);
    const code = persona.server_profile?.currency_code ?? null;
    const recent = (s.recent_expenses ?? []).map((r) => ({ ...r, currency: code }));
    return {
        version: 1,
        timezone: tz,
        timezone_source: 'profile',
        today: date,
        local_time: time,
        local_hour: hour,
        currency: code,
        app_version: null,
        activity: {
            expenses_today: recent.filter((r) => r.date === date).length,
            expenses_7d: s.expenses_7d ?? 0,
            expenses_30d: s.expenses_30d ?? 0,
            log_days_7d: s.log_days_7d ?? 0,
            days_since_last_expense: s.days_since_last_expense ?? null,
            spent_today: s.spent_today ?? 0,
            other_currency_expenses_30d: 0,
        },
        budgets: s.category_budgets ?? [],
        recent_expenses: recent,
        usual_merchants: [],
        memory: {
            messages: s.memory?.recent_messages ?? [],
            last_affordability_ask: s.memory?.last_affordability_question ?? null,
        },
        failed: [],
        elapsed_ms: 0,
    };
}

/** Kinds the client can render (the grader's view, from cases.json). Voice renders none. */
export function allowedKindsFor(cases, client, channel) {
    if (channel === 'voice') return [];
    const c = cases.clients[client];
    if (client === 'legacy_no_caps') return c.allowed_kinds_by_option[c.allowed_kinds_selected];
    return c.allowed_kinds;
}

/**
 * The AtlasTurnInput gemini-proxy's atlas_chat handler builds for this case and
 * client (index.ts atlas_chat: nearby mode, halal, coach, caps, signals).
 */
export function buildTurn(cases, caseDef, client, helpers = {}) {
    const persona = personaFor(cases, caseDef);
    const ch = cases.channels[caseDef.channel];
    const cl = cases.clients[client];
    if (!ch) throw new Error(`case ${caseDef.id}: unknown channel ${caseDef.channel}`);
    if (!cl) throw new Error(`unknown client ${client}`);
    const voice = ch.voice_call === true;
    const personaName = ch.persona === 'solon' ? 'solon' : 'atlas';
    const prof = persona.server_profile ?? {};
    const ctx = contextFor(cases, caseDef, client, persona);
    const side = caseDef.client_side?.[client] ?? {};
    const now = Date.parse(cases.clock.now_utc);
    // The client sends nearby_* on Atlas text turns only; no coordinates in the eval.
    const nearbyMode = !voice && personaName === 'atlas' && cl.payload.nearby_supported === true
        ? (cl.payload.nearby_enabled === true ? 'unavailable' : 'no_location')
        : 'off';
    const normalizeCoach = helpers.normalizeCoachIntensity ?? ((v) => (v === 'gentle' || v === 'direct' ? v : 'balanced'));
    const input = {
        persona: personaName,
        voiceCall: voice,
        userMessage: caseDef.message,
        history: (caseDef.history ?? []).map((h) => ({ role: h.role, parts: [{ text: h.text }] })),
        contextJSON: JSON.stringify(ctx, null, 2),
        exchangeRateNote: side.exchangeRateNote ?? null,
        regionCode: prof.region_code ? String(prof.region_code).toUpperCase() : null,
        currencySymbol: prof.currency_symbol ?? '',
        currencyCode: prof.currency_code ?? null,
        affordabilityEnabled: voice ? cl.payload.affordability_voice === true : cl.payload.affordability_text === true,
        nearbyMode,
        hasLocation: false,
        halalOnly: prof.dietary_halal === true,
        roastMode: false,
        shoppingListAttached: false,
        shoppingContext: null,
        coachIntensity: normalizeCoach(prof.coach_intensity),
        solonCharacter: 'solon',
        // Cases without `language` keep the historical empty directive. A case with
        // `language` gets what gemini-proxy builds: voice = languageDirectiveOrEnglishLock
        // (English/unset get the English lock), text = languageDirective.
        languageDirective: caseDef.language !== undefined && helpers.languageDirectiveFor
            ? helpers.languageDirectiveFor(caseDef.language, voice, prof.region_code)
            : '',
        now,
        // The main client sends caps on Atlas text turns only (lib/gemini_v2.ts: voice omits them).
        clientCaps: voice ? null : (cl.payload.client_caps ?? null),
        userSignals: signalsFor(persona, now),
        chipId: null,
    };
    return { input, persona, personaName, voice, contextJSON: input.contextJSON, allowedKinds: allowedKindsFor(cases, client, caseDef.channel) };
}

// ── Git (read-only) ──────────────────────────────────────────────────────────

function git(args, opts = {}) {
    return execFileSync('git', ['-C', REPO, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim();
}

export function resolveCommit(ref) {
    return git(['rev-parse', '--verify', `${ref}^{commit}`]);
}

function existsAt(sha, file) {
    try {
        git(['cat-file', '-e', `${sha}:${file}`]);
        return true;
    } catch {
        return false;
    }
}

/** A file's text at a ref, or in this worktree when ref is null. */
export function readSource(ref, file) {
    if (!ref) return fs.readFileSync(path.join(REPO, file), 'utf8');
    return execFileSync('git', ['-C', REPO, 'show', `${ref}:${file}`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

const BUILDER_FILE = 'supabase/functions/_shared/atlasPrompt.ts';
// constants/i18n: _shared/localizedCopy.ts and friends import it (since Oct 2026).
const SNAPSHOT_PATHS = ['supabase/functions/_shared', 'supabase/functions/gemini-proxy', 'lib/voiceTurnLogic.ts', 'lib/gemini_v2.ts', 'constants/i18n'];

/**
 * The commit whose builder grades `ref`. A ref from before the pure builder
 * existed (e.g. ce17c926) resolves to its direct child that extracted it
 * (S1, 488ff7f9), whose snapshot test proves byte-identical prompts. Any
 * other gap is an error rather than a silent substitution.
 */
export function builderCommitFor(ref) {
    const sha = resolveCommit(ref);
    if (existsAt(sha, BUILDER_FILE)) return { sha, note: null };
    const added = git(['log', '--reverse', '--format=%H', '--diff-filter=A', `${sha}..HEAD`, '--', BUILDER_FILE]).split('\n').filter(Boolean);
    const s1 = added[0];
    if (!s1) throw new Error(`${ref} has no ${BUILDER_FILE} and no later commit adds it`);
    const parent = git(['rev-parse', `${s1}^`]);
    if (parent !== sha) throw new Error(`${ref} has no pure builder; the extraction ${s1.slice(0, 8)} is not its direct child, so it cannot stand in for it`);
    const subject = git(['log', '-1', '--format=%s', s1]);
    return { sha: s1, note: `${ref} (${sha.slice(0, 8)}) has no pure builder; grading its direct child ${s1.slice(0, 8)} "${subject}", the behaviour-preserving extraction whose snapshot test proves byte-identical prompts` };
}

/**
 * A read-only snapshot of a ref's server code (git archive; no worktree, no
 * change to the repository's metadata). Reused when already extracted.
 */
export function snapshotRef(sha, baseDir) {
    const dir = path.join(baseDir, sha.slice(0, 12));
    // The marker records the archived path set: a snapshot made before a path
    // was added (constants/i18n, 2026-11-10) is rebuilt, not reused.
    const marker = `${sha}\n${SNAPSHOT_PATHS.join('\n')}\n`;
    try {
        if (fs.readFileSync(path.join(dir, '.complete'), 'utf8') === marker) return dir;
    } catch { /* no snapshot yet */ }
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const paths = SNAPSHOT_PATHS.filter((p) => {
        try {
            git(['cat-file', '-e', `${sha}:${p}`]);
            return true;
        } catch {
            return false;
        }
    });
    execSync(`git -C ${JSON.stringify(REPO)} archive --format=tar ${sha} ${paths.map((p) => JSON.stringify(p)).join(' ')} | tar -x -C ${JSON.stringify(dir)}`, { stdio: ['ignore', 'ignore', 'pipe'] });
    fs.writeFileSync(path.join(dir, '.complete'), marker);
    return dir;
}

const importTs = (file) => import(pathToFileURL(file).href);

/**
 * The REAL builder + finaliser (+ budget-meals tool) from this worktree (ref
 * null) or from a ref's snapshot.
 */
export async function loadBuilder(ref, { baseDir }) {
    let root = REPO;
    let sha = null;
    let note = null;
    if (ref) {
        const b = builderCommitFor(ref);
        sha = b.sha;
        note = b.note;
        root = snapshotRef(sha, baseDir);
    } else {
        sha = resolveCommit('HEAD');
        // Results are attributed to a commit; say so when the builder has uncommitted edits.
        const dirty = git(['status', '--porcelain', '--', 'supabase/functions/_shared', 'supabase/functions/gemini-proxy']).split('\n').filter(Boolean);
        if (dirty.length) note = `worktree has uncommitted changes in the builder paths: ${dirty.map((l) => l.replace(/^\s*\S{1,2}\s+/, '')).join(', ')}`;
    }
    const fn = path.join(root, 'supabase/functions');
    const P = await importTs(path.join(fn, '_shared/atlasPrompt.ts'));
    const R = await importTs(path.join(fn, '_shared/atlasResponse.ts'));
    const BM = await importTs(path.join(fn, 'gemini-proxy/budgetMeals.ts'));
    let normalizeCoachIntensity = null;
    try {
        normalizeCoachIntensity = (await importTs(path.join(fn, '_shared/conversationStyle.ts'))).normalizeCoachIntensity ?? null;
    } catch { /* the default in buildTurn */ }
    for (const [name, v] of [['buildAtlasRequest', P.buildAtlasRequest], ['deriveAtlasTurn', P.deriveAtlasTurn], ['toGeminiRestBody', P.toGeminiRestBody], ['finalizeAtlasResponse', R.finalizeAtlasResponse], ['sliceJsonEnvelope', R.sliceJsonEnvelope]]) {
        if (typeof v !== 'function') throw new Error(`builder at ${ref ?? 'worktree'} does not export ${name}`);
    }
    return {
        ref: ref ?? 'worktree',
        sha,
        short: sha.slice(0, 8),
        note,
        root,
        worktree: !ref,
        buildAtlasRequest: P.buildAtlasRequest,
        deriveAtlasTurn: P.deriveAtlasTurn,
        toGeminiRestBody: P.toGeminiRestBody,
        finalizeAtlasResponse: R.finalizeAtlasResponse,
        sliceJsonEnvelope: R.sliceJsonEnvelope,
        serverFallbackSentences: R.BRAIN_FALLBACK_SENTENCES ?? null,
        executeBudgetMeals: BM.executeBudgetMeals,
        budgetMealsFallbackText: BM.budgetMealsFallbackText,
        normalizeCoachIntensity,
    };
}

// ── Client source extraction (shipped clients import React Native) ───────────

function unquote(lit) {
    const body = lit.slice(1, -1);
    return body.replace(/\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)/g, (_m, e) => {
        if (e[0] === 'u') return String.fromCodePoint(parseInt(e.replace(/[u{}]/g, ''), 16));
        if (e[0] === 'x') return String.fromCharCode(parseInt(e.slice(1), 16));
        return { n: '\n', t: '\t', r: '\r', 0: '\0' }[e] ?? e;
    });
}

const STRING_LIT = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\$]|\\.)*`/g;

function blockAfter(src, marker, closer) {
    const start = src.indexOf(marker);
    if (start < 0) return null;
    const end = src.indexOf(closer, start);
    return end < 0 ? null : src.slice(start, end);
}

/** lib/voiceTurnLogic.ts BRAIN_FALLBACKS sentences. */
export function extractBrainFallbacks(src) {
    const block = blockAfter(src, 'const BRAIN_FALLBACKS', '];');
    if (!block) return [];
    const sentences = [...block.matchAll(/sentence:\s*('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")/g)].map((m) => unquote(m[1]));
    if (sentences.length) return sentences;
    return [...block.slice(block.indexOf('[')).matchAll(STRING_LIT)].map((m) => unquote(m[0]));
}

/** lib/gemini_v2.ts CLIENT_ERROR_TEXT values. */
export function extractClientErrorText(src) {
    const block = blockAfter(src, 'const CLIENT_ERROR_TEXT', '} as const');
    if (!block) return [];
    return [...block.matchAll(/:\s*('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")/g)].map((m) => unquote(m[1]));
}

/** lib/gemini_v2.ts ATLAS_CLIENT_CAPS (what a main build sends as payload.client_caps); null when absent. */
export function extractAtlasClientCaps(src) {
    const block = blockAfter(src, 'ATLAS_CLIENT_CAPS', '];');
    if (!block) return null;
    return [...block.slice(block.indexOf('[')).matchAll(STRING_LIT)].map((m) => unquote(m[0]));
}

/**
 * The client's currency detectors from lib/gemini_v2.ts at a ref, as an
 * importable module: the "Currency Exchange Helpers" section plus
 * detectCurrencyQueryWithFallback when that ref still has it.
 */
export async function loadCurrencyDetectors(ref, workDir) {
    const src = readSource(ref, 'lib/gemini_v2.ts');
    const start = src.indexOf('// ── Currency Exchange Helpers');
    const end = src.indexOf('async function fetchLiveExchangeRate(', start);
    if (start < 0 || end < 0) throw new Error(`lib/gemini_v2.ts@${ref ?? 'worktree'}: currency helpers section not found`);
    let code = src.slice(start, end);
    const fbAt = src.search(/\n(?:export\s+)?function detectCurrencyQueryWithFallback\(/);
    let hasFallback = false;
    if (fbAt >= 0) {
        const fbEnd = src.indexOf('\n}\n', fbAt + 1);
        code += `\n${src.slice(fbAt + 1, fbEnd + 3)}`;
        hasFallback = true;
    }
    code = code.replace(/^export\s+(?=(?:async\s+)?function|const|let|interface|type)/gm, '');
    code += `\nexport { detectCurrencyQuery${hasFallback ? ', detectCurrencyQueryWithFallback' : ''} };\n`;
    fs.mkdirSync(workDir, { recursive: true });
    const file = path.join(workDir, `currencyDetect-${(ref ?? 'worktree').replace(/[^\w.-]/g, '_')}.ts`);
    fs.writeFileSync(file, code);
    const mod = await importTs(file);
    if (typeof mod.detectCurrencyQuery !== 'function') throw new Error(`detectCurrencyQuery@${ref ?? 'worktree'} did not load`);
    return { detectCurrencyQuery: mod.detectCurrencyQuery, detectCurrencyQueryWithFallback: mod.detectCurrencyQueryWithFallback ?? null };
}
