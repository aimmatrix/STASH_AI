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

import { isGeminiSafetyBlock } from './geminiRest.ts';
import { roastFloorViolation } from './roastFloorGuard.ts';
import type { AtlasTurnInput } from './atlasPrompt.ts';

export interface BlockedRoastRetryInput {
    /** What the turn threw. */
    err: unknown;
    /** 'solon' | 'atlas' | 'simulator'. */
    persona: string | null | undefined;
    /**
     * The Solon tone the turn actually spoke in (solonToneFor in
     * conversationStyle.ts): 'roast' only when the stored style is 'roast',
     * the value the Roast me UI writes. A stored 'direct' is the plain blunt
     * voice and is never retried.
     */
    tone: string | null | undefined;
    /** What is left of the request's total budget, in ms. */
    remainingMs: number;
    /** A new call starts only with at least this much left. */
    minMs: number;
}

/**
 * Solon's "Roast me" voice can trip Gemini's harassment filter (BLOCK_ONLY_HIGH:
 * about 5% of replies on an early prompt draft, 0 of 105 on the final one).
 * That turn is answered once more in the balanced voice instead of becoming an
 * error bubble. Only for a content-filter block, only Solon on Roast me, and
 * only with the time to finish the call: every other failure (timeout, 5xx,
 * parse error) and every other persona or style keeps the existing handling.
 */
export function shouldRetryBlockedRoast(o: BlockedRoastRetryInput): boolean {
    return o.persona === 'solon'
        && o.tone === 'roast'
        && o.remainingMs >= o.minMs
        && isGeminiSafetyBlock(o.err);
}

/**
 * The turn a blocked or floor-breaking roast is answered with: the same turn in
 * the balanced voice. The user's setting is still Roast me, so everything Roast
 * me withholds stays withheld: no saved memories reach the retry prompt
 * (isSolonMemoryReadTurn would otherwise see 'balanced' and add them).
 */
export function balancedRetryTurn(turn: AtlasTurnInput): AtlasTurnInput {
    const wasRoast = turn.coachIntensity === 'roast';
    return { ...turn, coachIntensity: 'balanced', ...(wasRoast ? { memory: undefined } : {}) };
}

export interface RoastFloorInput {
    /** 'solon' | 'atlas' | 'simulator'. */
    persona: string | null | undefined;
    /** The Solon tone the turn actually spoke in (solonToneFor in conversationStyle.ts). */
    tone: string | null | undefined;
    /**
     * The reply's text_reply, read from the model's JSON (jsonTextReply).
     * null/undefined when the reply was not a readable JSON object: nothing
     * is evaluated then.
     */
    text: string | null | undefined;
    /** What is left of the request's total budget, in ms. */
    remainingMs: number;
    /** A new call starts only with at least this much left. */
    minMs: number;
}

export interface RoastFloorDecision {
    /** The rule the reply broke (roastFloorGuard.ts), for the log and the telemetry tag. */
    rule: string;
    /** true: answer this turn once more in the balanced voice. false: no time for another call, serve the reply as it is. */
    retry: boolean;
}

/**
 * The floor under Solon's Roast me voice, decided after generation: a reply
 * that broke a banned word or topic the prompt already bans (roastFloorGuard.ts)
 * is regenerated once in the balanced voice, the same move as a blocked roast.
 * Only Solon and only the stored 'roast' tone are ever evaluated: Atlas
 * (including its own Roast me slider), every other Solon tone and an unreadable
 * reply return null and are never touched. The rule is returned even when the
 * budget is too short to retry, so the caller can still log what it served.
 */
export function roastFloorDecision(o: RoastFloorInput): RoastFloorDecision | null {
    if (o.persona !== 'solon' || o.tone !== 'roast') return null;
    if (typeof o.text !== 'string') return null;
    const rule = roastFloorViolation(o.text);
    if (rule === null) return null;
    return { rule, retry: o.remainingMs >= o.minMs };
}

/**
 * text_reply of a model reply that is a JSON object with a string text_reply,
 * else null. No salvage: a reply the strict path could not parse is left to the
 * finaliser, and the floor guard evaluates nothing it cannot read.
 */
export function jsonTextReply(raw: string): string | null {
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
        const text = (parsed as { text_reply?: unknown }).text_reply;
        return typeof text === 'string' ? text : null;
    } catch {
        return null;
    }
}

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
