// supabase/functions/_shared/geminiModel.ts
//
// Single source of truth for Gemini model ids across ALL edge functions.
// gemini-proxy, analyze-bank-statement and the solon-bench functions import
// from here — never define a local copy (see the "Pinned Gemini models retire
// silently" gotcha: gemini-2.5-flash-lite went 404 in prod on 2026-09-01 and
// three actions returned 500 for a day before anyone noticed).
//
// Prefer Google's rolling aliases over pinned ids. A pinned id is only
// acceptable when a measured bench (scripts/ai-model-bench.mjs) says the alias
// regressed for a specific action.

/**
 * Primary model for full-quality calls (Atlas/Solon chat, audits, scans).
 * Measured 2026-09-02 with scripts/ai-model-bench.mjs (8 Atlas prompts):
 *   gemini-2.5-flash     p50 780ms   JSON 100%  numbers 100%   ← fastest, kept
 *   gemini-3.5-flash     p50 1203ms  JSON 100%  numbers 100%
 *   gemini-3.7-flash     p50 1419ms  JSON 100%  numbers 100%
 *   gemini-flash-latest  p50 1767ms  JSON 100%  numbers 100%
 * Re-run the bench before changing this. If the pinned id retires, the proxy
 * falls back to FALLBACK_GEMINI_MODEL automatically (model_404 → one retry).
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
export const FALLBACK_GEMINI_MODEL = 'gemini-flash-latest';

/**
 * Cheap tier for short classification / summary calls.
 * gemini-2.5-flash-lite was retired for new users on ~2026-09-01 (404 in prod
 * for a day). The 3.x lite models REJECT `thinkingConfig.thinkingBudget`
 * with INVALID_ARGUMENT — never send thinkingConfig on the lite tier.
 */
export const LITE_GEMINI_MODEL = 'gemini-flash-lite-latest';
export const FALLBACK_LITE_GEMINI_MODEL = 'gemini-3.5-flash-lite';

/**
 * Model ids on which the LEGACY `thinkingBudget:0` flag must be omitted.
 * Legacy callers only (geminiCall.thinkingFor); model-aware callers use
 * thinkingConfigFor() below, which knows the per-model rules.
 */
export function supportsThinkingBudget(modelId: string): boolean {
    return !/lite/i.test(modelId);
}

/**
 * Pick the retry model for a given primary id. It is always a DIFFERENT model
 * (a 429 or 5xx is per-model capacity, so retrying the same id rarely helps).
 * The first two pairs are the ones today's callers rely on and stay as they
 * were. The rest only matter to callers that opt into a 3.x primary through
 * modelFor(): gemini-flash-latest resolves to gemini-3.8-flash (VERIFIED via
 * modelVersion 2026-09-23), so a pinned 3.x flash must not fall back to it.
 */
export function fallbackModelFor(modelId: string): string | null {
    if (modelId === DEFAULT_GEMINI_MODEL) return FALLBACK_GEMINI_MODEL;
    if (modelId === LITE_GEMINI_MODEL) return FALLBACK_LITE_GEMINI_MODEL;
    if (modelGeneration(modelId) === 3) {
        // Lite primaries retry on the flash alias; flash primaries on pinned lite.
        return /lite/i.test(modelId) ? FALLBACK_GEMINI_MODEL : FALLBACK_LITE_GEMINI_MODEL;
    }
    return /lite/i.test(modelId) ? FALLBACK_LITE_GEMINI_MODEL : FALLBACK_GEMINI_MODEL;
}

/** True when a provider error means "this model id no longer exists for you". */
export function isModelUnavailableError(err: unknown): boolean {
    const msg = String((err as { message?: string })?.message ?? err ?? '');
    return /no longer available|not found|404|NOT_FOUND/i.test(msg);
}

/** Why a failed call is worth one retry on a different model; null = it is not. */
export type FallbackReason = 'model_unavailable' | 'timeout' | 'rate_limit' | 'server' | 'network';

/** HTTP status from an SDK / REST error: `.status`, else the "[503 Service Unavailable]" in its message. */
export function httpStatusOf(err: unknown): number | null {
    const status = (err as { status?: unknown })?.status;
    if (typeof status === 'number' && Number.isFinite(status)) return status;
    const m = String((err as { message?: string })?.message ?? '').match(/\[(\d{3}) [^\]]*\]/);
    return m ? Number(m[1]) : null;
}

/**
 * Transient failures (timeout, 429, 5xx, a dropped connection) and retired
 * ids are retried once on another model. A 400 is not: the same request
 * would be rejected again, and the fix is the config, not a retry.
 */
export function fallbackReasonFor(err: unknown): FallbackReason | null {
    const e = err as { code?: string; name?: string; message?: string } | null;
    const msg = String(e?.message ?? err ?? '');
    // The SDK's own request timeout surfaces as "[GoogleGenerativeAI Error]: Request aborted when fetching …".
    if (e?.code === 'TIMEOUT' || e?.name === 'TimeoutError' || e?.name === 'AbortError' || /Request aborted when fetching/.test(msg)) {
        return 'timeout';
    }
    const status = httpStatusOf(err);
    if (status !== null) {
        // A known status decides on its own: a 400 whose text says "not found"
        // (an unknown function, a bad field) is still the caller's config.
        if (status === 429) return 'rate_limit';
        if (status >= 500) return 'server';
        if (status === 404 || status === 403) return 'model_unavailable';
        return null;
    }
    if (/RESOURCE_EXHAUSTED|too many requests/i.test(msg)) return 'rate_limit';
    if (isModelUnavailableError(err)) return 'model_unavailable';
    if (/fetch failed|network|ECONN(RESET|REFUSED)|ETIMEDOUT|socket hang up|connection (reset|closed)/i.test(msg)) return 'network';
    return null;
}

// ── Model families: runtime-configurable ids ────────────────────────────────
// A model switch or rollback is `supabase secrets set ATLAS_GEMINI_MODEL=…`,
// not a redeploy. Defaults from the E1 eval (scripts/ai-eval, 2026-09-23):
//   atlas   gemini-3.8-flash at thinking 'low', retrying on gemini-3.5-flash-lite
//   whisper gemini-3.5-flash-lite at thinking 'minimal'
// Every other family keeps the model it had. Call sites ask for thinking
// 'minimal' (the least each model accepts): 3.8-flash's lowest accepted level
// is 'low', so the atlas default runs at 'low' while its lite fallback, and a
// 2.5 rollback via the secret (thinkingBudget 0), keep their least thinking.

export type ModelFamily = 'atlas' | 'whisper' | 'lite' | 'vision' | 'hard';

/** Secret name per family. */
export const MODEL_FAMILY_ENV: Readonly<Record<ModelFamily, string>> = {
    atlas: 'ATLAS_GEMINI_MODEL', // atlas_chat (Atlas text + Solon), group_chat
    whisper: 'WHISPER_GEMINI_MODEL', // chat (AI Whisper card)
    lite: 'LITE_GEMINI_MODEL', // categorize, personality_summary, monthly_report
    vision: 'VISION_GEMINI_MODEL', // receipt / screenshot / statement scans
    hard: 'HARD_GEMINI_MODEL', // simulate, audits, find_money, tax_chat
};

/** Atlas text and Solon (atlas_chat), and group_chat. Its retry model is FALLBACK_LITE_GEMINI_MODEL (fallbackModelFor). */
export const ATLAS_DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
/** The AI Whisper card (chat). */
export const WHISPER_DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export const MODEL_FAMILY_DEFAULTS: Readonly<Record<ModelFamily, string>> = {
    atlas: ATLAS_DEFAULT_GEMINI_MODEL,
    whisper: WHISPER_DEFAULT_GEMINI_MODEL,
    lite: LITE_GEMINI_MODEL,
    vision: DEFAULT_GEMINI_MODEL,
    hard: DEFAULT_GEMINI_MODEL,
};

/** `Deno.env`, `process.env` or a plain map. Kept structural so Jest can import this file. */
export type EnvSource =
    | { get(key: string): string | undefined }
    | Record<string, string | undefined>
    | null
    | undefined;

function readEnv(env: EnvSource, key: string): string | undefined {
    if (!env) return undefined;
    try {
        const getter = (env as { get?: unknown }).get;
        if (typeof getter === 'function') return (getter as (k: string) => string | undefined).call(env, key);
        return (env as Record<string, string | undefined>)[key];
    } catch {
        // Deno.env.get throws without --allow-env; the default still works.
        return undefined;
    }
}

const MODEL_ID_RE = /^gemini-[a-z0-9][a-z0-9.-]*$/;

/**
 * The model id for a family: the family's secret when it is a well-formed
 * gemini id, else the code default. A malformed secret is logged and ignored
 * rather than sent to Google as a guaranteed 404.
 */
export function modelFor(family: ModelFamily, env?: EnvSource): string {
    const fallback = MODEL_FAMILY_DEFAULTS[family];
    const raw = readEnv(env, MODEL_FAMILY_ENV[family]);
    if (typeof raw !== 'string' || raw.trim() === '') return fallback;
    const id = raw.trim().replace(/^models\//, '').toLowerCase();
    if (!MODEL_ID_RE.test(id)) {
        console.warn('[geminiModel] ignoring malformed model secret', { family, key: MODEL_FAMILY_ENV[family] });
        return fallback;
    }
    return id;
}

// ── Thinking and generationConfig per model ─────────────────────────────────
// Every rule below was VERIFIED live on 2026-09-23 through the same
// npm:@google/generative-ai@0.24.1 SDK the proxy imports:
//   2.5-flash         thinkingBudget:0 OK; ANY thinkingLevel → 400
//   3.5-flash-lite    minimal/low/medium/high OK; thinkingBudget:0 → 400
//   3.1-flash-lite    minimal..high OK
//   3.5-flash, 3.6    minimal..high OK
//   3.7-flash, 3.8    low..high OK; minimal → 400; thinkingBudget:0 is
//                     accepted but not reliably honoured (3.7: 101 thought
//                     tokens, flash-latest → 3.8: 71)
//   flash-latest      = 3.8-flash; flash-lite-latest = 3.5-flash-lite
// temperature is accepted everywhere but Google says leave it at 1.0 on 3.x.
// On 3.x, thought tokens count against maxOutputTokens: 3.8 low with a 400
// cap spent 382 tokens thinking and returned 14 (MAX_TOKENS).

export type ThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

const THINKING_LEVELS: readonly ThinkingLevel[] = ['minimal', 'low', 'medium', 'high'];

/** Lowest accepted thinkingLevel per pinned 3.x id. Unlisted 3.x ids and aliases get 'low' (accepted by every 3.x model probed). */
const MIN_THINKING_LEVEL: Readonly<Record<string, ThinkingLevel>> = {
    'gemini-3.1-flash-lite': 'minimal',
    'gemini-3.5-flash-lite': 'minimal',
    'gemini-3.5-flash': 'minimal',
    'gemini-3.6-flash': 'minimal',
    'gemini-3.7-flash': 'low',
    'gemini-3.8-flash': 'low',
};

/** 2.5 budgets per level. -1 = dynamic. */
const THINKING_BUDGET_25: Readonly<Record<ThinkingLevel, number>> = { minimal: 0, low: 1024, medium: 8192, high: -1 };

/**
 * Output tokens added on top of the caller's maxOutputTokens so thoughts can't
 * truncate the reply. Measured: low used up to 2,129 thought tokens
 * (3.5-flash-lite) and 1,500 (3.7-flash) on a short arithmetic prompt.
 */
const THINKING_HEADROOM: Readonly<Record<ThinkingLevel, number>> = { minimal: 512, low: 4096, medium: 8192, high: 16384 };
/** The documented output ceiling of the 2.5 / 3.x flash models; headroom never pushes a cap past it. */
const MAX_OUTPUT_TOKENS = 65_536;

/** 2 or 3 for Gemini 2.x / 3.x ids; the rolling aliases count as 3 (they resolve to 3.x). null = unknown. */
export function modelGeneration(modelId: string): 2 | 3 | null {
    const id = modelId.toLowerCase();
    if (/^gemini-(flash|flash-lite|pro)-latest$/.test(id)) return 3;
    const m = id.match(/^gemini-(\d+)(?:\.(\d+))?-/);
    if (!m) return null;
    const major = Number(m[1]);
    if (major === 2) return m[2] === '5' ? 2 : null; // 2.0 has no thinking config at all
    return major >= 3 ? 3 : null;
}

/** Gemini 3 accepts responseSchema + functionDeclarations in one call; 2.5 → 400. */
export function supportsJsonWithTools(modelId: string): boolean {
    return modelGeneration(modelId) === 3;
}

function minLevelFor(modelId: string): ThinkingLevel {
    const id = modelId.toLowerCase();
    let best: string | null = null;
    for (const key of Object.keys(MIN_THINKING_LEVEL)) {
        // Longest prefix wins, so "gemini-3.5-flash-lite-preview" maps to lite, not flash.
        if ((id === key || id.startsWith(`${key}-`)) && (!best || key.length > best.length)) best = key;
    }
    return best ? MIN_THINKING_LEVEL[best] : 'low';
}

/** The level a model will actually run at: the requested one, raised to the model's floor. */
export function effectiveThinkingLevel(modelId: string, level: ThinkingLevel = 'minimal'): ThinkingLevel {
    const floor = minLevelFor(modelId);
    return THINKING_LEVELS[Math.max(THINKING_LEVELS.indexOf(level), THINKING_LEVELS.indexOf(floor))];
}

export type ThinkingConfig = { thinkingBudget: number } | { thinkingLevel: ThinkingLevel };

/**
 * The thinkingConfig for `modelId` at `level` (default: as little thinking as
 * the model allows). Never returns a value the model rejects: 2.5 gets a
 * budget, 3.x a level raised to its floor, and an unknown id nothing (the
 * model's default) rather than a guess.
 */
export function thinkingConfigFor(modelId: string, level: ThinkingLevel = 'minimal'): ThinkingConfig | null {
    const gen = modelGeneration(modelId);
    if (gen === 2) {
        // 2.5 Pro cannot switch thinking off; 128 is its floor.
        if (/pro/i.test(modelId)) return { thinkingBudget: level === 'minimal' ? 128 : THINKING_BUDGET_25[level] };
        return { thinkingBudget: THINKING_BUDGET_25[level] };
    }
    if (gen === 3) return { thinkingLevel: effectiveThinkingLevel(modelId, level) };
    return null;
}

function thinkingHeadroom(modelId: string, level: ThinkingLevel): number {
    const cfg = thinkingConfigFor(modelId, level);
    if (!cfg) return 0;
    if ('thinkingBudget' in cfg) return cfg.thinkingBudget === 0 ? 0 : cfg.thinkingBudget > 0 ? cfg.thinkingBudget : THINKING_HEADROOM.high;
    return THINKING_HEADROOM[cfg.thinkingLevel];
}

export interface GenerationOptions {
    /** Default 'minimal' (the least the model allows). */
    thinking?: ThinkingLevel;
    /** The request also declares function tools: JSON mode is dropped on models that reject JSON + tools (2.5). */
    withTools?: boolean;
    temperature?: number;
    topP?: number;
    topK?: number;
    maxOutputTokens?: number;
    responseMimeType?: string;
    responseSchema?: unknown;
    /** Any other generationConfig field passes through untouched. */
    [key: string]: unknown;
}

/**
 * A generationConfig that the model accepts:
 * - thinkingConfig from thinkingConfigFor (a caller-supplied one is replaced);
 * - no temperature / topP / topK on 3.x (Google: keep the 1.0 default);
 * - maxOutputTokens raised by the thinking headroom, because thoughts share it.
 */
export function generationConfigFor(modelId: string, opts: GenerationOptions = {}): Record<string, unknown> {
    const {
        thinking = 'minimal',
        withTools = false,
        temperature,
        topP,
        topK,
        maxOutputTokens,
        thinkingConfig: _ignored,
        ...rest
    } = opts;
    const gen3 = modelGeneration(modelId) === 3;
    const cfg: Record<string, unknown> = { ...rest };
    if (!gen3) {
        if (temperature !== undefined) cfg.temperature = temperature;
        if (topP !== undefined) cfg.topP = topP;
        if (topK !== undefined) cfg.topK = topK;
    }
    if (typeof maxOutputTokens === 'number') {
        // 2.5 at budget 0 has no headroom, so its cap stays exactly what the caller asked for.
        cfg.maxOutputTokens = Math.min(maxOutputTokens + thinkingHeadroom(modelId, thinking), Math.max(maxOutputTokens, MAX_OUTPUT_TOKENS));
    }
    const thinkingConfig = thinkingConfigFor(modelId, thinking);
    if (thinkingConfig) cfg.thinkingConfig = thinkingConfig;
    if (withTools && !supportsJsonWithTools(modelId)) {
        delete cfg.responseMimeType;
        delete cfg.responseSchema;
    }
    return cfg;
}

/**
 * Explicit safety thresholds. Two sibling functions already set BLOCK_NONE;
 * the chat surfaces previously set nothing (Gemini defaults). Finance coaching
 * plus opt-in roast mode needs HARASSMENT relaxed but not disabled.
 */
export const GEMINI_SAFETY_SETTINGS = [
    { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
    { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
    { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
    { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' },
] as const;

/** Wall-clock budget for a single generateContent call. */
export const GEMINI_CALL_TIMEOUT_MS = 25_000;

/**
 * Budget for the vision / large-document actions (receipt pages, bank-app
 * screenshots, statement PDFs). Two 12MP receipt photos routinely take the
 * model 30-40s, so the 25s chat budget 500'd every multi-page scan
 * ("scan_receipt_items timed out after 25000ms", 2026-09-09/10).
 *
 * Capped BELOW 60s on purpose: iOS's NSURLSession gives up when no bytes
 * arrive for 60s (timeoutIntervalForRequest is an inactivity timer, and the
 * proxy sends nothing until the model returns), so a longer server budget
 * would only move the failure to the client.
 */
export const GEMINI_VISION_TIMEOUT_MS = 55_000;

/**
 * Model-call budgets that leave room for ONE retry inside each client race
 * (client-contract.md §1.4; none of the clients aborts the request):
 * - whisper: the AIWhisper card races 15 s
 * - voice: a Solon voice turn races 20 s
 * - text: an Atlas text turn races 30 s (tool rounds included)
 * `attemptMs` caps one model attempt; `totalMs` caps the primary plus the
 * retry, measured from `startedAt` (pass the request's start so pre-call DB
 * work counts too). The gap to the race covers auth, context reads and the
 * network hop back to the phone.
 */
export const GEMINI_CALL_BUDGETS = {
    whisper: { attemptMs: 6_000, totalMs: 12_000 },
    voice: { attemptMs: 7_500, totalMs: 15_000 },
    text: { attemptMs: 12_000, totalMs: 25_000 },
} as const;

export type CallBudget = { attemptMs: number; totalMs: number };
