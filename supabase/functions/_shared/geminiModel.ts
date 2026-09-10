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

/** Model ids on which thinkingConfig must be omitted. */
export function supportsThinkingBudget(modelId: string): boolean {
    return !/lite/i.test(modelId);
}

/** Pick the fallback for a given primary id. */
export function fallbackModelFor(modelId: string): string | null {
    if (modelId === DEFAULT_GEMINI_MODEL) return FALLBACK_GEMINI_MODEL;
    if (modelId === LITE_GEMINI_MODEL) return FALLBACK_LITE_GEMINI_MODEL;
    if (modelId === FALLBACK_GEMINI_MODEL || modelId === FALLBACK_LITE_GEMINI_MODEL) return null;
    return /lite/i.test(modelId) ? FALLBACK_LITE_GEMINI_MODEL : FALLBACK_GEMINI_MODEL;
}

/** True when a provider error means "this model id no longer exists for you". */
export function isModelUnavailableError(err: unknown): boolean {
    const msg = String((err as { message?: string })?.message ?? err ?? '');
    return /no longer available|not found|404|NOT_FOUND/i.test(msg);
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
