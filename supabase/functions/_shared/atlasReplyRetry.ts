// supabase/functions/_shared/atlasReplyRetry.ts
//
// The strict JSON-mode turn of atlas_chat, with its one regenerate, kept
// inside the request's time budget and never at the cost of a usable reply
// already in hand (review R1/R3, 2026-09-23):
// - a failed regenerate keeps the first reply instead of failing the turn;
// - on the tool path, the malformed tool reply is kept and used when the
//   strict turn cannot start in time or fails;
// - no new model call starts once the budget is too short to finish it.
// The finaliser (atlasResponse.ts) salvages whatever text comes back.
//
// Pure: no IO, no Deno globals, no remote imports — jest imports it directly.

export interface StrictReplyOptions {
    /** One strict JSON-mode model turn; resolves to the reply text. */
    strictTurn: () => Promise<string>;
    /** What is left of the request's total budget, in ms. */
    remainingMs: () => number;
    /** A reply that is not JSON is regenerated only with at least this much left. */
    regenerateHeadroomMs: number;
    /** With a salvage in hand, the strict turn starts only with at least this much left. */
    minStrictMs: number;
    /** A reply already in hand (the tool path's malformed text). */
    salvage?: string | null;
    isJson: (text: string) => boolean;
}

export type StrictReplySource = 'strict' | 'regenerated' | 'salvage';

export async function strictReplyWithSalvage(o: StrictReplyOptions): Promise<{ text: string; source: StrictReplySource }> {
    const salvage = typeof o.salvage === 'string' ? o.salvage : null;
    if (salvage !== null && o.remainingMs() < o.minStrictMs) return { text: salvage, source: 'salvage' };
    let first: string;
    try {
        first = await o.strictTurn();
    } catch (err) {
        if (salvage !== null) return { text: salvage, source: 'salvage' };
        throw err;
    }
    if (o.isJson(first) || o.remainingMs() < o.regenerateHeadroomMs) return { text: first, source: 'strict' };
    try {
        const again = await o.strictTurn();
        if (o.isJson(again)) return { text: again, source: 'regenerated' };
    } catch {
        // Keep the first reply: the finaliser salvages it.
    }
    return { text: first, source: 'strict' };
}
