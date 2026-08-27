// supabase/functions/_shared/geminiModel.ts
//
// Single source of truth for the Gemini model id(s) used by edge functions
// that call the Gemini SDK directly. Exists so a model bump (e.g. when a
// pinned model retires — see the "Pinned Gemini models retire silently"
// gotcha) is ONE edit instead of a grep-and-replace across functions.
//
// NOTE: supabase/functions/gemini-proxy/index.ts still defines its OWN copy
// of these constants (DEFAULT_GEMINI_MODEL + a LITE_GEMINI_MODEL secondary
// model) rather than importing from here. That function is owned by another
// concurrent session as of 2026-08-27 and was intentionally left untouched —
// it should migrate to import from this shared file later.

/** Primary model for full-quality analysis calls (statement scans, chat, etc). */
export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
