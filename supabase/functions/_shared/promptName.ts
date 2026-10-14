// supabase/functions/_shared/promptName.ts
//
// A person's name is text they typed (profiles.nickname / full_name). It
// reaches prompts from client-built payloads, so the server re-cleans it
// instead of trusting the client: a name is data, never instructions.
//
// Mirrors lib/preferredName.ts `promptSafeName` on the client: line breaks
// become spaces, control / zero-width / bidi characters are dropped,
// whitespace collapses, characters that could open a quote, tag or JSON block
// are removed, and the result is capped at 30 code points (the set_nickname
// maximum). Returns null when nothing usable is left.

export const PROMPT_NAME_MAX = 30;

const LINE_BREAKS_RE = /[\t\n\r\u2028\u2029]/g;
const INVISIBLE_RE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
const STRUCTURAL_RE = /["`<>{}[\]\\]/g;

export function promptSafeName(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const cleaned = raw
        .replace(LINE_BREAKS_RE, ' ')
        .replace(INVISIBLE_RE, '')
        .replace(STRUCTURAL_RE, '')
        .replace(/\s+/g, ' ')
        .trim();
    if (!cleaned) return null;
    return Array.from(cleaned).slice(0, PROMPT_NAME_MAX).join('').trim() || null;
}

/**
 * Re-clean `user_name` inside the Atlas/Solon context JSON. Returns the input
 * unchanged (byte-identical) when the name is already safe or absent.
 */
export function withSafeUserName(contextJSON: string): { json: string; changed: boolean } {
    let ctx: Record<string, unknown>;
    try {
        const parsed = JSON.parse(contextJSON);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { json: contextJSON, changed: false };
        ctx = parsed as Record<string, unknown>;
    } catch {
        return { json: contextJSON, changed: false };
    }
    if (!('user_name' in ctx)) return { json: contextJSON, changed: false };
    const before = ctx.user_name;
    const after = promptSafeName(before);
    if (before === after || (before == null && after == null)) return { json: contextJSON, changed: false };
    ctx.user_name = after;
    return { json: JSON.stringify(ctx, null, 2), changed: true };
}
