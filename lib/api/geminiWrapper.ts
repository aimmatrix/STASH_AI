import { parseShoppingProposal, type ShoppingProposal } from '../../supabase/functions/_shared/shoppingPlan';
import { parseSolonVerdict, type SolonVerdictSignal } from '../solon/verdictSignal';

/**
 * A single, concrete money action the model is PROPOSING the user take. The
 * server validates the shape before it ever reaches us (see gemini-proxy's
 * atlas_chat envelope); this module still re-validates every field because a
 * malformed proposal must degrade to "no card", never to a bad write.
 *
 * Nothing here executes anything — the user confirms in
 * components/chat/ActionProposalCard.tsx, which then calls the app's normal
 * write paths.
 */
export type ActionProposal =
    | ShoppingProposal
    | { kind: 'update_budget'; monthly_budget: number }
    | { kind: 'create_goal'; name: string; target_amount: number; target_date: string | null }
    | {
        kind: 'log_transaction';
        amount: number;
        type: 'income' | 'expense';
        description: string;
        category: string;
    }
    | {
        kind: 'create_pot';
        name: string;
        // No target_amount: `pots` has no target column, so the card would be
        // stating a figure the confirm never writes. The server drops it too.
        initial_amount: number | null;
    }
    | {
        kind: 'contribute_to_goal';
        goal_name: string;
        amount: number;
    };

/**
 * The ceiling the server enforces on any proposed amount. A model that emits a
 * runaway figure must produce NO card, never a card offering to move a million
 * pounds. Kept identical to gemini-proxy's own bound so client and server can
 * never disagree about what a valid proposal is.
 */
const MAX_PROPOSAL_AMOUNT = 1_000_000;
/** Server's label cap. Longer strings are rejected outright, not silently cut. */
const MAX_PROPOSAL_STRING = 80;

/**
 * The only categories the app's spending views know how to bucket. Anything
 * else (a model inventing "Coffee") is folded into 'Other' rather than written
 * as a category that no filter, chart or budget will ever match.
 */
const PROPOSAL_CATEGORIES = [
    'Food', 'Transport', 'Housing', 'Bills', 'Shopping',
    'Entertainment', 'Health', 'Subscriptions', 'Savings', 'Other',
] as const;

const asPositiveNumber = (v: unknown): number | null => {
    const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
    if (!Number.isFinite(n)) return null;
    return n > 0 && n <= MAX_PROPOSAL_AMOUNT ? n : null;
};

const asNonEmptyString = (v: unknown): string | null => {
    if (typeof v !== 'string') return null;
    const s = v.trim();
    if (s.length === 0 || s.length > MAX_PROPOSAL_STRING) return null;
    return s;
};

/** Snap a proposed category onto the known list; unknown → 'Other'. */
const asProposalCategory = (v: unknown): string => {
    if (typeof v !== 'string') return 'Other';
    const wanted = v.trim().toLowerCase();
    return PROPOSAL_CATEGORIES.find((c) => c.toLowerCase() === wanted) ?? 'Other';
};

/**
 * Validate an `action_proposal` field off the envelope. Returns null for
 * anything that isn't a complete, well-formed proposal — a missing amount, an
 * unknown kind, a negative figure, an empty label. Callers render the card
 * only for a non-null result, so "null" is always the safe outcome.
 */
export function parseActionProposal(raw: unknown): ActionProposal | null {
    if (!raw || typeof raw !== 'object') return null;
    const p = raw as Record<string, unknown>;
    switch (p.kind) {
        case 'shopping_list': return parseShoppingProposal(raw);
        case 'log_transaction': {
            const amount = asPositiveNumber(p.amount);
            const description = asNonEmptyString(p.description);
            // An unknown category degrades to 'Other'; an unknown TYPE cannot
            // degrade — it decides the sign of the write — so it kills the card.
            const category = asProposalCategory(p.category);
            const type = p.type === 'income' ? 'income' : p.type === 'expense' ? 'expense' : null;
            if (amount === null || !description || !type) return null;
            return { kind: 'log_transaction', amount, type, description, category };
        }
        case 'update_budget': {
            const value = p.monthly_budget;
            const amount = typeof value === 'number' || typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
            if (!Number.isFinite(amount) || amount < 0 || amount > MAX_PROPOSAL_AMOUNT) return null;
            return { kind: 'update_budget', monthly_budget: amount };
        }
        case 'create_goal': {
            const name = asNonEmptyString(p.name);
            const target = asPositiveNumber(p.target_amount);
            const date = p.target_date;
            if (!name || target === null) return null;
            if (date != null && (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
                !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) return null;
            return { kind: 'create_goal', name, target_amount: target, target_date: date as string | null ?? null };
        }
        case 'create_pot': {
            const name = asNonEmptyString(p.name);
            if (!name) return null;
            return {
                kind: 'create_pot',
                name,
                initial_amount: p.initial_amount == null ? null : asPositiveNumber(p.initial_amount),
            };
        }
        case 'contribute_to_goal': {
            const goal_name = asNonEmptyString(p.goal_name);
            const amount = asPositiveNumber(p.amount);
            if (!goal_name || amount === null) return null;
            return { kind: 'contribute_to_goal', goal_name, amount };
        }
        default:
            return null;
    }
}

interface AtlasResponse {
    type: 'chat' | 'simulation';
    text_reply: string;
    simulation_data?: {
        is_affordable: boolean;
        impact_summary: string;
        impact_amount: number;
        monthly_requirement: number;
        fund_name: string;
        suggested_action: string;
    } | null;
    /** A concrete money action the user can confirm. null when nothing was proposed. */
    action_proposal?: ActionProposal | null;
    /** Solon's go / wait / skip tag. null (or absent) on Atlas and non-verdict turns. */
    verdict?: SolonVerdictSignal | null;
}

/**
 * Scrub any JSON envelope from a reply so the UI never shows raw structure.
 *
 * Handles three envelope shapes the model produces:
 *   1. Proper JSON:        `{"type":"chat","text_reply":"..."}`
 *   2. Quoted-keys, no braces: `"type":"chat","text_reply":"..."`
 *   3. Unquoted (YAML-ish):    `type: chat, text_reply: ...`           ← prod leak (bug-191)
 *
 * Plus nested JSON (model put another envelope inside text_reply, up to 2 levels)
 * and code fences.
 */
const stripJsonEnvelope = (raw: string): string => {
    let s = raw.replace(/```json?\s*/gi, '').replace(/```/g, '').trim();

    // ── Path 1: proper JSON envelope (existing behaviour) ─────────────
    if (s.includes('"text_reply"') || (s.startsWith('{') && s.endsWith('}'))) {
        for (let i = 0; i < 2; i++) {
            try {
                const firstBrace = s.indexOf('{');
                const lastBrace = s.lastIndexOf('}');
                if (firstBrace === -1 || lastBrace <= firstBrace) break;
                const parsed = JSON.parse(s.slice(firstBrace, lastBrace + 1));
                if (typeof parsed?.text_reply === 'string') {
                    s = parsed.text_reply.trim();
                    if (!s.includes('"text_reply"')) break;
                } else {
                    break;
                }
            } catch {
                const match = s.match(/"text_reply"\s*:\s*"((?:[^"\\]|\\.)*)"/);
                if (match) {
                    s = match[1].replace(/\\"/g, '"').replace(/\\n/g, '\n').trim();
                }
                break;
            }
        }
    }

    // ── Path 2/3: malformed envelopes the JSON parser missed ──────────
    // Greedy-match to end-of-string so commas inside the reply don't truncate it,
    // then strip a trailing simulation_data block if present.
    const fullEnvelope = s.match(
        /^\s*['"]?type['"]?\s*:\s*['"]?(?:chat|simulation)['"]?\s*[,;]\s*['"]?text_reply['"]?\s*:\s*(.*)$/is,
    );
    if (fullEnvelope) {
        s = fullEnvelope[1].trim().replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\t/g, '\t');
    } else {
        const bareReply = s.match(/^\s*['"]?text_reply['"]?\s*:\s*(.*)$/is);
        if (bareReply) s = bareReply[1].trim().replace(/\\n/g, '\n').replace(/\\"/g, '"');
    }

    // Strip trailing `, simulation_data: ...` block if it leaked in.
    s = s.replace(/[,;]\s*['"]?simulation_data['"]?\s*:.*$/is, '').trim();

    // Strip surrounding quotes/braces left behind by the unwrap.
    s = s.replace(/^['"\{]+|['"\}]+$/g, '').trim();

    // ── Final scrub: residual structural keys still visible ──────────
    if (/[{}\[\]]/.test(s) && /"(type|text_reply|simulation_data)"/.test(s)) {
        s = s.replace(/[{}\[\]"]/g, '').replace(/\s+/g, ' ').trim();
    }
    return stripMarkdownSyntax(s);
};

// Markdown never renders in the chat bubbles (bare <Text>), so leaked syntax
// shows as literal punctuation. The prompt forbids markdown; this is the
// belt-and-braces strip for when the model ignores it. Kept in sync with the
// markdown step in lib/gemini_v2.ts::sanitizeReplyText.
const stripMarkdownSyntax = (s: string): string =>
    s
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/__([^_]+)__/g, '$1')
        .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s.,!?;:)]|$)/g, '$1$2')
        .replace(/`([^`\n]*)`/g, '$1')
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/^[ \t]*[-*]\s+/gm, '• ');

/**
 * Defence-in-depth wrapper used at the chat-render site. If anything
 * still looks like an envelope after upstream sanitisation, strip it
 * one more time. Exported so the chat UI can hard-clamp every bubble.
 */
// Bounded memo caches: both exports are pure functions of their string input,
// and the chat re-runs them for every visible bubble on every render (each
// keystroke, each streaming tick). Caching keeps the JSON.parse + multi-regex
// scrub to once per unique content string. Capped so a long session can't grow
// memory unbounded (clears wholesale at the cap — cheap and rare).
const MEMO_CACHE_MAX = 500;
function memoByString<T>(cache: Map<string, T>, key: string, compute: () => T): T {
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    const value = compute();
    if (cache.size >= MEMO_CACHE_MAX) cache.clear();
    cache.set(key, value);
    return value;
}

const _scrubCache = new Map<string, string>();
export const scrubAtlasReply = (text: string): string =>
    memoByString(_scrubCache, text, () => stripJsonEnvelope(text));

/**
 * The friendly stand-in shown when a reply sanitises down to nothing. Lives
 * here because lib/gemini_v2.ts returns it too — this module is the single
 * envelope parser/sanitiser for the whole app.
 */
export const ATLAS_SNAG_FALLBACK = "I hit a snag \u2014 try that again?";

/**
 * Canonical reply sanitiser. `scrubAtlasReply` is the render-site clamp (pure
 * scrub, returns '' for empty); this is the CALL-site version used by
 * lib/gemini_v2.ts: same scrub, plus the anti-garbage 4000-char bound and the
 * friendly fallback when nothing survives.
 *
 * 4000, not 800/2000: tighter caps silently cut long legitimate replies
 * (level-4 roasts run 900-1100+ chars) mid-word.
 */
export function sanitizeReplyText(raw: string): string {
    if (!raw) return ATLAS_SNAG_FALLBACK;
    const clean = scrubAtlasReply(raw).slice(0, 4000).trim();
    return clean.length > 0 ? clean : ATLAS_SNAG_FALLBACK;
}

/**
 * What to persist in `chat_history.content` for an assistant reply.
 *
 * Two competing needs. Storing the raw JSON envelope made every reader
 * responsible for unwrapping it, and any reader that forgot leaked structure at
 * the user. Storing bare text threw away the payload the simulation / cascade /
 * affordability / complaint / places cards are rebuilt from on reload, silently
 * downgrading an old thread to plain bubbles.
 *
 * So: a reply that carries a structured payload keeps its envelope (the card
 * survives), and a plain conversational reply — every other turn, the vast
 * majority — is stored as exactly what Atlas said. Readers stay tolerant of
 * both shapes via safeParseGeminiResponse, which passes plain text through
 * unchanged.
 */
export interface StructuredEnvelope {
    type?: string;
    text_reply?: string;
    simulation_data?: unknown;
    cascade_data?: unknown;
    affordability_data?: unknown;
    complaint_data?: unknown;
    places_data?: unknown;
    action_proposal?: unknown;
    verdict?: unknown;
}

/**
 * True when the envelope carries something a CARD could render. The single
 * definition of "worth keeping the whole envelope for" — chatHistoryContentFor
 * uses it to decide what to persist, and the chat screen uses it to decide
 * whether an envelope is worth holding in its client-only meta map. Two copies
 * of this rule would eventually disagree about which replies survive a reload.
 *
 * Solon's verdict tag counts: a "Skip it" reply that reloads as an untagged
 * bubble has lost the one thing that made it scannable.
 */
export function envelopeHasStructure(envelope: StructuredEnvelope | null | undefined): boolean {
    if (!envelope) return false;
    return envelope.simulation_data != null
        || envelope.cascade_data != null
        || envelope.affordability_data != null
        || envelope.complaint_data != null
        || envelope.places_data != null
        || envelope.action_proposal != null
        || parseSolonVerdict(envelope.verdict) != null;
}

export function chatHistoryContentFor(envelope: StructuredEnvelope): string {
    if (envelopeHasStructure(envelope)) return JSON.stringify(envelope);
    const text = typeof envelope.text_reply === 'string' ? envelope.text_reply : '';
    // A non-chat type with no payload has nothing a card could render, but the
    // envelope is still the honest record of what the server said.
    if (!text) return JSON.stringify(envelope);
    return text;
}

const _parseCache = new Map<string, AtlasResponse>();
export const safeParseGeminiResponse = (rawResponse: string): AtlasResponse =>
    memoByString(_parseCache, rawResponse, () => computeSafeParse(rawResponse));

const computeSafeParse = (rawResponse: string): AtlasResponse => {
    // If it's not JSON-shaped at all, still scrub it — the model sometimes
    // emits an unquoted/YAML-like envelope (`type: chat, text_reply: ...`)
    // which is NOT valid JSON but still leaks the envelope keys to the UI.
    // bug-191: Atlas returned "type: chat, text_reply: Honestly, buying a £12,500 Rolex by"
    // straight to the chat bubble because this branch returned rawResponse unmodified.
    const trimmed = rawResponse.trim();
    if (!trimmed.startsWith('{')) {
        return {
            type: 'chat',
            text_reply: stripJsonEnvelope(rawResponse),
            simulation_data: null,
            action_proposal: null,
        };
    }

    try {
        // 1. Strip out markdown code blocks if Gemini includes them
        let cleanString = rawResponse.replace(/```json/g, '').replace(/```/g, '').trim();

        // 2. Attempt to parse the clean string
        const parsed = JSON.parse(cleanString);

        // 3. Validate the minimum required fields
        if (!parsed.type || !parsed.text_reply) {
            // Has some JSON shape but missing required fields — return raw content
            return {
                type: 'chat',
                text_reply: stripJsonEnvelope(String(parsed.text_reply || parsed.text || rawResponse)),
                simulation_data: null,
                action_proposal: parseActionProposal(parsed.action_proposal),
                verdict: parseSolonVerdict(parsed.verdict),
            };
        }

        // Belt-and-suspenders: even if the envelope parsed, scrub the inner text
        // in case the model nested another JSON inside text_reply.
        return {
            ...(parsed as AtlasResponse),
            text_reply: stripJsonEnvelope(String(parsed.text_reply)),
            // Re-validated rather than spread through: a malformed proposal must
            // degrade to "no card", never reach a write path half-formed.
            action_proposal: parseActionProposal(parsed.action_proposal),
            // Same rule for the verdict tag: unknown word → no tag.
            verdict: parseSolonVerdict(parsed.verdict),
        };
    } catch (error) {
        if (__DEV__) console.warn("Atlas failed to parse JSON, falling back to plain text:", error);

        const cleaned = stripJsonEnvelope(rawResponse);
        return {
            type: 'chat',
            // 4000 not 800/2000: tighter caps cut long legitimate replies
            // (level-4 roasts) mid-word. Kept in sync with
            // lib/gemini_v2.ts::sanitizeReplyText.
            text_reply: cleaned.length > 0 ? cleaned.slice(0, 4000) : rawResponse,
            simulation_data: null,
            action_proposal: null,
        };
    }
};
