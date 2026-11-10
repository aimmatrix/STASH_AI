// One atlas_chat model turn, the way gemini-proxy's handler runs it:
// buildAtlasRequest → (tool loop | strict JSON call, regenerated once when the
// reply is not JSON and ≥ 6 s of budget are left) → finalizeAtlasResponse.
//
// Transport is the worktree's own: GeminiRestClient (fetch, key in the
// x-goog-api-key header), generationConfigFor (thinking per model, no
// temperature on 3.x) and startNearbyToolTurn. Differences from prod, on
// purpose: no fallback model (the eval measures the configured one) and no
// ai_calls rows. 429 / 5xx / network errors retry the whole turn with backoff
// and count as transport errors, never as wrong answers.

import crypto from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO } from './fixtures.mjs';

const fn = (f) => pathToFileURL(path.join(REPO, 'supabase/functions', f)).href;
const REST = await import(fn('_shared/geminiRest.ts'));
const MODEL = await import(fn('_shared/geminiModel.ts'));
const TOOL = await import(fn('_shared/nearbyToolTurn.ts'));
const WT = await import(fn('_shared/withTimeout.ts'));
const OAI = await import(fn('_shared/openAiFallback.ts'));

/**
 * OpenAI configs ("openai/gpt-4o-mini:minimal"): the turn runs the way
 * geminiCall's OpenAI fallback runs it in prod (2026-11-10, while Gemini was
 * unpaid every atlas_chat reply came from there): the same request through
 * OpenAiGeminiClient, the caller's generationConfig as-is (no Gemini thinking
 * or safety fields). The thinking part of the config is ignored.
 */
export const isOpenAiModel = (model) => /^openai\//i.test(model);
const openAiModelId = (model) => model.replace(/^openai\//i, '');

/** gemini-proxy/index.ts: the tool turn's budget and the regenerate headroom. */
export const ATLAS_TOOL_CALL_BUDGET = { attemptMs: 16_000, totalMs: 25_000 };
export const ATLAS_RETRY_HEADROOM_MS = 6_000;
const MIN_RETRY_MS = 2_000;
const BACKOFF_MS = [1_000, 2_000, 4_000];

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// ── Configs ──────────────────────────────────────────────────────────────────

/**
 * "model:thinking[+schema][@ref]". thinking = minimal|low|medium|high (a 3.x
 * level, raised to the model's floor exactly as prod does) or budget<N>
 * (2.5 thinkingBudget; budget0 = prod's 2.5 setting). @ref grades that
 * commit's builder; "@worktree" forces this worktree.
 */
export function parseConfig(spec, defaultRef = null) {
    const m = /^([\w./-]+)(?::([a-z]+\d*))?((?:\+[a-z]+)*)(?:@([\w./~^-]+))?$/i.exec(spec.trim());
    if (!m) throw new Error(`bad config "${spec}" (want model:thinking[+schema][@ref])`);
    const [, model, thinkRaw = 'minimal', flags, refRaw] = m;
    if (isOpenAiModel(model)) {
        const ref = refRaw === undefined ? defaultRef : refRaw === 'worktree' ? null : refRaw;
        // Prod builds the atlas_chat request for its Gemini model and only then
        // fails over, so the request (JSON mode on tool turns, routing) is built
        // for that model; OpenAI is the transport only.
        const buildModel = process.env.AI_EVAL_OPENAI_BUILD_MODEL?.trim() || 'gemini-3.8-flash';
        return { id: spec.trim(), model, provider: 'openai', buildModel, gen: null, level: null, budget: null, schema: /\+schema\b/i.test(flags), ref, effective: { provider: 'openai', built_for: buildModel } };
    }
    const gen = MODEL.modelGeneration(model);
    let level = null;
    let budget = null;
    const b = /^budget(\d+)$/i.exec(thinkRaw);
    if (b) {
        if (gen !== 2) throw new Error(`config "${spec}": thinkingBudget is a 2.5 knob; 3.x takes minimal|low|medium|high`);
        budget = Number(b[1]);
        if (budget === 0) level = 'minimal';
        else if (budget === 1024) level = 'low';
    } else if (['minimal', 'low', 'medium', 'high'].includes(thinkRaw)) {
        level = thinkRaw;
    } else throw new Error(`config "${spec}": unknown thinking "${thinkRaw}"`);
    const schema = /\+schema\b/i.test(flags);
    const ref = refRaw === undefined ? defaultRef : refRaw === 'worktree' ? null : refRaw;
    const effective = level ? MODEL.thinkingConfigFor(model, level) : { thinkingBudget: budget };
    return { id: spec.trim(), model, gen, level, budget, schema, ref, effective };
}

/** generationConfig for one call, exactly as generateWithModelFallback resolves it with policy.thinking. */
export function applyThinking(config, generationConfig, withTools) {
    if (config.provider === 'openai') return { ...(generationConfig ?? {}) };
    const out = MODEL.generationConfigFor(config.model, { ...(generationConfig ?? {}), thinking: config.level ?? 'minimal', withTools });
    if (config.level === null && config.budget !== null) {
        out.thinkingConfig = { thinkingBudget: config.budget };
        if (typeof out.maxOutputTokens === 'number' && config.budget > 0) out.maxOutputTokens += config.budget;
    }
    return out;
}

/**
 * The config a turn's calls run with. The builder can route a turn to another
 * model (atlasModelConfigFor: code help → lite); that call gets prod's policy
 * thinking ('minimal'), not the config's level or budget.
 */
export function callConfigFor(config, req) {
    // The OpenAI fallback serves whatever model the builder routed the turn to.
    if (config.provider === 'openai') return config;
    if (!req?.model || req.model === config.model) return config;
    return { ...config, model: req.model, level: 'minimal', budget: null };
}

// ── Transport ────────────────────────────────────────────────────────────────

function scrub(s, key) {
    const text = String(s ?? '');
    return key ? text.split(key).join('[key]') : text;
}

function isTransient(err) {
    if (err instanceof WT.TimeoutError) return false;
    const status = err?.status ?? null;
    if (status === 429 || (typeof status === 'number' && status >= 500)) return true;
    // No HTTP status at all: the connection failed.
    return (err?.name === 'GeminiRestError' || err?.name === 'OpenAiRestError') && status === null;
}

function retryDelayMs(err, attempt) {
    const details = Array.isArray(err?.errorDetails) ? err.errorDetails : [];
    const info = details.find((d) => String(d?.['@type'] ?? '').endsWith('RetryInfo'));
    const secs = info ? Number.parseFloat(String(info.retryDelay ?? '').replace(/s$/, '')) : NaN;
    const wanted = Number.isFinite(secs) ? secs * 1000 : 0;
    return Math.min(Math.max(BACKOFF_MS[attempt] ?? 4_000, wanted), 30_000);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function usageOf(res) {
    const u = res?.response?.usageMetadata ?? {};
    return {
        in: Number(u.promptTokenCount ?? 0),
        out: Number(u.candidatesTokenCount ?? 0),
        thought: Number(u.thoughtsTokenCount ?? 0),
        cached: Number(u.cachedContentTokenCount ?? 0),
    };
}

function parsesAsJsonObject(text) {
    try {
        const v = JSON.parse(text);
        return !!v && typeof v === 'object' && !Array.isArray(v);
    } catch {
        return false;
    }
}

/**
 * One attempt at the whole turn. Throws on HTTP / timeout errors (the caller
 * classifies them); returns the raw reply and call facts otherwise.
 */
async function attemptTurn({ builder, input, req, config, apiKey, deadlineMs }) {
    const calls = [];
    const openai = config.provider === 'openai';
    const Client = openai ? OAI.OpenAiGeminiClient : REST.GeminiRestClient;
    const callModel = openai ? openAiModelId(config.model) : config.model;
    const client = new Client(apiKey, {
        fetch: async (url, init) => {
            const t = Date.now();
            try {
                const res = await fetch(url, init);
                calls.push({ ms: Date.now() - t, status: res.status });
                return res;
            } catch (e) {
                calls.push({ ms: Date.now() - t, status: null });
                throw e;
            }
        },
    });
    const derived = builder.deriveAtlasTurn(input);
    const voice = input.voiceCall === true;
    const budget = voice ? MODEL.GEMINI_CALL_BUDGETS.voice : req.path === 'tools' ? ATLAS_TOOL_CALL_BUDGET : MODEL.GEMINI_CALL_BUDGETS.text;
    const attemptMs = deadlineMs ?? budget.attemptMs;
    const startedAt = Date.now();
    const remaining = () => budget.totalMs - (Date.now() - startedAt);
    const deadline = () => (deadlineMs === 0 ? undefined : deadlineMs ?? Math.max(MIN_RETRY_MS, Math.min(budget.attemptMs, remaining())));
    const timed = (p, ms, label) => (ms ? WT.withTimeout(p, ms, label) : p);
    const safety = openai ? undefined : MODEL.GEMINI_SAFETY_SETTINGS;
    let usage = { in: 0, out: 0, thought: 0, cached: 0 };
    const addUsage = (res) => {
        const u = usageOf(res);
        usage = { in: usage.in + u.in, out: usage.out + u.out, thought: usage.thought + u.thought, cached: usage.cached + u.cached };
    };
    let last = null;
    let text = '';
    let path = req.path;
    const toolCalls = [];
    let regenerated = false;

    if (req.path === 'tools') {
        const ms = deadline();
        const model = client.getGenerativeModel(
            { model: callModel, systemInstruction: req.systemInstruction, tools: req.tools, toolConfig: req.toolConfig, generationConfig: applyThinking(config, req.generationConfig, true), ...(safety ? { safetySettings: safety } : {}) },
            ms ? { timeout: ms + 250 } : {},
        );
        let budgetMealsRan = false;
        let budgetMealsPayload = null;
        const res = await timed((async () => {
            const turn = await TOOL.startNearbyToolTurn(model, input.history, input.userMessage, req.requiredFirstTool);
            addUsage(turn.res);
            let r = turn.res;
            for (let round = 0; round < 2; round++) {
                const fc = r.response.functionCalls() ?? [];
                const handled = fc.filter((c) => c?.name === 'find_nearby_food' || c?.name === 'plan_budget_meals');
                if (!handled.length) break;
                const responses = handled.map((c) => {
                    toolCalls.push(c.name);
                    if (c.name === 'plan_budget_meals') {
                        if (!derived.budgetMealsOk) return { functionResponse: { name: c.name, response: { error: 'unavailable_region' } } };
                        const meals = builder.executeBudgetMeals(c.args ?? {}, { requiredDietary: input.halalOnly === true ? ['halal'] : [] });
                        if (!('error' in meals.model_payload)) {
                            budgetMealsRan = true;
                            budgetMealsPayload = meals.model_payload;
                        }
                        return { functionResponse: { name: c.name, response: meals.model_payload } };
                    }
                    // The eval sends no coordinates: prod answers exactly this.
                    return { functionResponse: { name: c.name, response: { error: 'location_unavailable' } } };
                });
                r = await turn.chat.sendMessage(responses);
                addUsage(r);
            }
            return r;
        })(), ms, 'atlas_chat:tool');
        last = res;
        const toolText = res.response.text();
        const sliced = builder.sliceJsonEnvelope(toolText);
        let parsed = false;
        try {
            JSON.parse(sliced);
            parsed = true;
        } catch { /* malformed: see below */ }
        if (parsed) {
            text = sliced;
        } else if (budgetMealsRan) {
            const fallback = budgetMealsPayload ? builder.budgetMealsFallbackText(budgetMealsPayload, input.currencySymbol) : toolText.replace(/```[a-z]*/gi, '').trim().slice(0, 600);
            text = JSON.stringify({ type: 'chat', text_reply: fallback || 'I put together a budget food plan — ask me to walk through it.' });
        } else {
            path = 'json';
        }
    }
    if (path === 'json') {
        const strict = async () => {
            const ms = deadline();
            const model = client.getGenerativeModel(
                { model: callModel, systemInstruction: req.systemInstruction, generationConfig: applyThinking(config, req.strictGenerationConfig, false), ...(safety ? { safetySettings: safety } : {}) },
                ms ? { timeout: ms + 250 } : {},
            );
            const res = await timed(model.startChat({ history: input.history }).sendMessage(input.userMessage), ms, 'atlas_chat');
            addUsage(res);
            return res;
        };
        last = await strict();
        text = last.response.text();
        if (!parsesAsJsonObject(text) && (deadlineMs === 0 || Date.now() - startedAt < budget.totalMs - ATLAS_RETRY_HEADROOM_MS)) {
            regenerated = true;
            const again = await strict();
            if (parsesAsJsonObject(again.response.text())) {
                last = again;
                text = again.response.text();
            }
        }
    }
    const finalCalls = last?.response?.functionCalls?.() ?? [];
    return {
        text,
        path,
        functionCalls: finalCalls.map((c) => ({ name: c.name, args: c.args })),
        toolCalls,
        regenerated,
        usage,
        calls,
        latencyMs: Date.now() - startedAt,
        finishReason: last?.response?.candidates?.[0]?.finishReason ?? null,
        modelVersion: last?.response?.modelVersion ?? null,
        attemptMs,
    };
}

/**
 * Build, call and finalize one turn. Never throws: failures come back as
 * { transportError } (retried 3x first) or { modelError } / { timeout }.
 */
export async function runTurn({ builder, input, config, apiKey, deadlineMs = null, onRetry }) {
    const req = builder.buildAtlasRequest(input, { model: config.buildModel ?? config.model, ...(config.schema ? { responseSchema: true } : {}) });
    const callConfig = callConfigFor(config, req);
    const firstBody = builder.toGeminiRestBody({ ...req, generationConfig: applyThinking(callConfig, req.generationConfig, !!req.tools) });
    const ident = {
        callModel: callConfig.model,
        promptSha: sha256(req.systemInstruction).slice(0, 16),
        bodySha: sha256(JSON.stringify(firstBody)).slice(0, 16),
        promptChars: req.systemInstruction.length,
        path: req.path,
        requiredFirstTool: req.requiredFirstTool ?? null,
    };
    let transportTries = 0;
    for (let attempt = 0; ; attempt++) {
        const attemptStart = Date.now();
        try {
            const r = await attemptTurn({ builder, input, req, config: callConfig, apiKey, deadlineMs });
            const fin = builder.finalizeAtlasResponse({ text: r.text, path: r.path, functionCalls: r.functionCalls }, input, {});
            return { ...ident, ...r, finalPath: r.path, envelope: fin.envelope, telemetry: fin.telemetry, transportTries };
        } catch (err) {
            if (err instanceof WT.TimeoutError) {
                return { ...ident, timeout: true, latencyMs: Date.now() - attemptStart, error: scrub(err.message, apiKey), transportTries };
            }
            if (isTransient(err) && attempt < BACKOFF_MS.length) {
                transportTries++;
                const wait = retryDelayMs(err, attempt);
                onRetry?.({ status: err?.status ?? null, wait, message: scrub(err?.message, apiKey) });
                await sleep(wait);
                continue;
            }
            if (isTransient(err)) {
                return { ...ident, transportError: scrub(`${err?.status ?? 'network'}: ${err?.message ?? err}`, apiKey).slice(0, 400), transportTries };
            }
            return { ...ident, modelError: scrub(`${err?.status ?? err?.name ?? 'error'}: ${err?.message ?? err}`, apiKey).slice(0, 400), latencyMs: Date.now() - attemptStart, transportTries };
        }
    }
}

/**
 * Capability probe: one item's real first request body (toGeminiRestBody:
 * system instruction, contents, tools / toolConfig, generationConfig with the
 * config's thinking, safety settings), sent once per distinct body shape. A
 * 400 marks the config unsupported before the matrix burns calls on it.
 */
export async function probe({ builder, input, config, apiKey }) {
    const req = builder.buildAtlasRequest(input, { model: config.buildModel ?? config.model, ...(config.schema ? { responseSchema: true } : {}) });
    const callConfig = callConfigFor(config, req);
    const body = builder.toGeminiRestBody({ ...req, generationConfig: applyThinking(callConfig, req.generationConfig, !!req.tools) });
    const openai = callConfig.provider === 'openai';
    const client = openai ? new OAI.OpenAiGeminiClient(apiKey) : new REST.GeminiRestClient(apiKey);
    for (let attempt = 0; ; attempt++) {
        const t = Date.now();
        try {
            const { response } = await client.request(openai ? openAiModelId(callConfig.model) : callConfig.model, body, { timeout: 30_000 });
            return { ok: true, path: req.path, ms: Date.now() - t, modelVersion: response.modelVersion ?? null, finishReason: response.candidates?.[0]?.finishReason ?? null };
        } catch (err) {
            if (isTransient(err) && attempt < BACKOFF_MS.length) {
                await sleep(retryDelayMs(err, attempt));
                continue;
            }
            return { ok: false, path: req.path, status: err?.status ?? null, error: scrub(err?.message ?? String(err), apiKey).slice(0, 400) };
        }
    }
}
