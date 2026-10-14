import { isSupportedLanguage } from '../../constants/i18n/languages';
import { parseShoppingProposal, type ShoppingProposal } from '../../supabase/functions/_shared/shoppingPlan';
import { parseSolonVerdict, type SolonVerdictSignal } from '../solon/verdictSignal';
import { canonicalizeBudgetCategory, isSavingsCategory } from '../budgetCategories';
import { parseAffordabilityResult, type AffordabilityResultV1 } from '../affordabilityResult';
import { currencyFractionDigits } from '../../constants/Currencies';
import { localDayKey } from '../localDay';
import { withoutMemory } from '../atlasMemoryParse';

/** One row of a log_transactions proposal (and the shape of a single log). */
export interface ProposedLogItem {
    amount: number;
    type: 'income' | 'expense';
    description: string;
    category: string;
}

/**
 * A single, concrete money action the model is PROPOSING the user take. The
 * server validates the shape before it ever reaches us (see gemini-proxy's
 * atlas_chat envelope); this module still re-validates every field because a
 * malformed proposal must degrade to "no card", never to a bad write.
 *
 * Nothing here executes anything — the user confirms in
 * components/chat/ActionProposalCard.tsx, which then calls the app's normal
 * write paths.
 *
 * The v2 kinds (log_transactions, set_category_budget, delete_transaction,
 * edit_transaction, plan_day) reach only clients that declare them in client_caps. An
 * older build never sees them, and this parser still drops any kind it does
 * not know.
 */
export type ActionProposal =
    | ShoppingProposal
    | { kind: 'update_budget'; monthly_budget: number }
    | {
        kind: 'create_goal';
        name: string;
        target_amount: number;
        target_date: string | null;
        /** Atlas memory this goal came from (lib/atlasMemory.ts); linked server-side in the same transaction. */
        memory_id?: string;
    }
    | {
        kind: 'add_planned_bill';
        /** One line, at most 80 characters. */
        label: string;
        amount: number;
        /** The day it is due, a real calendar day 'YYYY-MM-DD', today or later. */
        due_date: string;
        /** Atlas memory this bill came from; linked server-side in the same transaction. */
        memory_id?: string;
    }
    | ({ kind: 'log_transaction' } & ProposedLogItem)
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
    }
    | { kind: 'log_transactions'; items: ProposedLogItem[] }
    | {
        kind: 'set_category_budget';
        /** Canonical budget category, never Savings. */
        category: string;
        /** 0 clears the category's budget. */
        monthly_limit: number;
    }
    | {
        kind: 'delete_transaction';
        transaction_id: string;
        /** The row as the model saw it: the card states it, the apply checks it. */
        description: string;
        amount: number;
        date: string;
    }
    | {
        kind: 'edit_transaction';
        transaction_id: string;
        description: string;
        amount: number;
        /** At least one field, each different from the current value. */
        changes: { amount?: number; category?: string; description?: string };
    }
    | {
        kind: 'plan_day';
        /** The day to plan, a real local calendar day 'YYYY-MM-DD'. The card applies the window. */
        date: string;
        /** The most they will spend that day IN TOTAL (not the extra), already > 0. The card clamps it to the plan room. */
        amount: number;
        /** One line, at most 60 characters ('Bigger day' when Atlas gave none). */
        label: string;
    };

/** A plan label is at most this many UTF-16 units (the spend_plans CHECK; the server's PLAN_LABEL_MAX). */
export const PLAN_LABEL_MAX = 60;
/** The label a plan_day carries when Atlas gave none (the server's default). */
export const PLAN_LABEL_DEFAULT = 'Bigger day';

/**
 * One line, no control characters, at most PLAN_LABEL_MAX UTF-16 units (never
 * splitting a surrogate pair), a generic label when nothing is left. Mirrors
 * supabase/functions/_shared/atlasResponse.ts planLabel so a card reads exactly
 * what the server sanitised.
 */
function asPlanLabel(v: unknown): string {
    const text = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim() : '';
    let out = '';
    for (const ch of text) {
        if (out.length + ch.length > PLAN_LABEL_MAX) break;
        out += ch;
    }
    return out.trim() || PLAN_LABEL_DEFAULT;
}

/**
 * The ceiling on any proposed amount. A model that emits a runaway figure must
 * produce NO card, never a card offering to move a fortune. Currency-aware and
 * kept identical to gemini-proxy's bound so client and server can never
 * disagree: a naira wallet runs to 100,000,000, everything else to 1,000,000.
 */
const MAX_PROPOSAL_AMOUNT = 1_000_000;
const MAX_PROPOSAL_AMOUNT_BY_CURRENCY: Record<string, number> = { NGN: 100_000_000 };
/**
 * atlas_apply_plan_action (update_budget, create_goal, create_pot) refuses
 * anything above 1,000,000 in every currency. A card whose confirm can only
 * fail is a dead end, so those kinds keep the flat cap.
 */
const MAX_PLAN_RPC_AMOUNT = 1_000_000;
/** Server's label cap. Longer strings are rejected outright, not silently cut. */
const MAX_PROPOSAL_STRING = 80;
const MIN_LOG_ITEMS = 2;
const MAX_LOG_ITEMS = 8;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Largest amount a proposal may carry for a wallet in `currencyCode`. */
export function proposalAmountCap(currencyCode?: string | null): number {
    const code = typeof currencyCode === 'string' ? currencyCode.trim().toUpperCase() : '';
    return MAX_PROPOSAL_AMOUNT_BY_CURRENCY[code] ?? MAX_PROPOSAL_AMOUNT;
}

/**
 * The only categories the app's spending views know how to bucket. Anything
 * else (a model inventing "Coffee") is folded into 'Other' rather than written
 * as a category that no filter, chart or budget will ever match.
 */
const PROPOSAL_CATEGORIES = [
    'Food', 'Transport', 'Housing', 'Bills', 'Shopping',
    'Entertainment', 'Health', 'Subscriptions', 'Savings', 'Other',
] as const;

const toNumber = (v: unknown): number =>
    typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;

const asPositiveNumber = (v: unknown, cap: number): number | null => {
    const n = toNumber(v);
    if (!Number.isFinite(n)) return null;
    return n > 0 && n <= cap ? n : null;
};

const asNonEmptyString = (v: unknown): string | null => {
    if (typeof v !== 'string') return null;
    const s = v.trim();
    if (s.length === 0 || s.length > MAX_PROPOSAL_STRING) return null;
    return s;
};

/** Exact (case-insensitive) match on the known list, or null. */
const asKnownCategory = (v: unknown): string | null => {
    if (typeof v !== 'string') return null;
    const wanted = v.trim().toLowerCase();
    return PROPOSAL_CATEGORIES.find((c) => c.toLowerCase() === wanted) ?? null;
};

/** Snap a proposed category onto the known list; unknown → 'Other'. */
export const asProposalCategory = (v: unknown): string => asKnownCategory(v) ?? 'Other';

const asIsoDate = (v: unknown): string | null => {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
    if (!Number.isFinite(Date.parse(v)) || new Date(v).toISOString().slice(0, 10) !== v) return null;
    return v;
};

const asTransactionId = (v: unknown): string | null =>
    typeof v === 'string' && UUID_RE.test(v.trim()) ? v.trim().toLowerCase() : null;

/** An optional link to an Atlas memory: a valid uuid, else dropped (the proposal itself stands). */
const asMemoryLink = (v: unknown): { memory_id: string } | Record<string, never> => {
    const id = asTransactionId(v);
    return id ? { memory_id: id } : {};
};

/** The same money, to the penny. */
export const sameProposalAmount = (a: number, b: number): boolean => Math.abs(a - b) < 0.005;

function parseLogItem(raw: unknown, cap: number): ProposedLogItem | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const p = raw as Record<string, unknown>;
    const amount = asPositiveNumber(p.amount, cap);
    const description = asNonEmptyString(p.description);
    // An unknown category degrades to 'Other'; an unknown TYPE cannot
    // degrade — it decides the sign of the write — so it kills the card.
    const category = asProposalCategory(p.category);
    const type = p.type === 'income' ? 'income' : p.type === 'expense' ? 'expense' : null;
    if (amount === null || !description || !type) return null;
    return { amount, type, description, category };
}

/**
 * Validate an `action_proposal` field off the envelope. Returns null for
 * anything that isn't a complete, well-formed proposal — a missing amount, an
 * unknown kind, a negative figure, an empty label. Callers render the card
 * only for a non-null result, so "null" is always the safe outcome.
 *
 * `currencyCode` is the user's wallet currency and sets the amount cap
 * (proposalAmountCap). Without it the strict 1,000,000 cap applies.
 */
export function parseActionProposal(raw: unknown, currencyCode?: string | null): ActionProposal | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const p = raw as Record<string, unknown>;
    const cap = proposalAmountCap(currencyCode);
    const planCap = Math.min(cap, MAX_PLAN_RPC_AMOUNT);
    switch (p.kind) {
        case 'shopping_list': return parseShoppingProposal(raw);
        case 'log_transaction': {
            const item = parseLogItem(raw, cap);
            return item ? { kind: 'log_transaction', ...item } : null;
        }
        case 'log_transactions': {
            // Every row must be valid: a card that silently logged five of the
            // six things the user listed would be worse than no card.
            if (!Array.isArray(p.items) || p.items.length < MIN_LOG_ITEMS || p.items.length > MAX_LOG_ITEMS) return null;
            const items = p.items.map((item) => parseLogItem(item, cap));
            if (items.some((item) => item === null)) return null;
            return { kind: 'log_transactions', items: items as ProposedLogItem[] };
        }
        case 'update_budget': {
            const amount = toNumber(p.monthly_budget);
            if (!Number.isFinite(amount) || amount < 0 || amount > planCap) return null;
            return { kind: 'update_budget', monthly_budget: amount };
        }
        case 'set_category_budget': {
            // Every category_budgets write goes through the canonicaliser, so a
            // budget saved here is one the dashboard and the editor can see.
            // Savings is money set aside, not spending: it never gets a limit.
            const label = asNonEmptyString(p.category);
            if (!label) return null;
            const category = canonicalizeBudgetCategory(label);
            if (isSavingsCategory(category)) return null;
            // The canonicaliser's last resort is 'Other'. A label it could not
            // place is not a request to budget "Other": no card.
            if (category === 'Other' && label.toLowerCase() !== 'other') return null;
            const limit = toNumber(p.monthly_limit);
            if (!Number.isFinite(limit) || limit < 0 || limit > cap) return null;
            return { kind: 'set_category_budget', category, monthly_limit: limit };
        }
        case 'plan_day': {
            // A bigger spending day. The date must be a real calendar day; whether it
            // sits inside today … the day before payday, and whether the amount fits
            // the user's other days, is the CARD's job (it holds a fresh engine result
            // and shows "The most you can plan is …"). Never the flat plan-RPC cap:
            // plan_day writes through lib/spendPlanStore, not atlas_apply_plan_action.
            const date = asIsoDate(typeof p.date === 'string' ? p.date.trim() : p.date);
            const raw = asPositiveNumber(p.amount, cap);
            if (!date || raw === null) return null;
            // Rounded to the currency the way the server does (whole naira, OMR to the baisa,
            // pennies elsewhere); a figure that rounds to nothing is no plan.
            const code = typeof currencyCode === 'string' ? currencyCode.trim().toUpperCase() : '';
            const scale = 10 ** (code === 'NGN' ? 0 : currencyFractionDigits(code));
            const amount = Math.round(raw * scale) / scale;
            if (!(amount > 0)) return null;
            return { kind: 'plan_day', date, amount, label: asPlanLabel(p.label) };
        }
        case 'delete_transaction': {
            const transaction_id = asTransactionId(p.transaction_id);
            const description = asNonEmptyString(p.description);
            const amount = asPositiveNumber(Math.abs(toNumber(p.amount)), cap);
            const date = asIsoDate(p.date);
            if (!transaction_id || !description || amount === null || !date) return null;
            return { kind: 'delete_transaction', transaction_id, description, amount, date };
        }
        case 'edit_transaction': {
            const transaction_id = asTransactionId(p.transaction_id);
            const description = asNonEmptyString(p.description);
            const amount = asPositiveNumber(Math.abs(toNumber(p.amount)), cap);
            if (!transaction_id || !description || amount === null) return null;
            if (!p.changes || typeof p.changes !== 'object' || Array.isArray(p.changes)) return null;
            const c = p.changes as Record<string, unknown>;
            const changes: { amount?: number; category?: string; description?: string } = {};
            // A present-but-invalid change kills the card: dropping it quietly
            // would apply part of what the user was asked to confirm.
            if (c.amount !== undefined) {
                const next = asPositiveNumber(c.amount, cap);
                if (next === null) return null;
                if (!sameProposalAmount(next, amount)) changes.amount = next;
            }
            if (c.category !== undefined) {
                const next = asKnownCategory(c.category);
                if (!next) return null;
                changes.category = next;
            }
            if (c.description !== undefined) {
                const next = asNonEmptyString(c.description);
                if (!next) return null;
                if (next !== description) changes.description = next;
            }
            // Nothing would change: no card rather than a Save that does nothing.
            if (Object.keys(changes).length === 0) return null;
            return { kind: 'edit_transaction', transaction_id, description, amount, changes };
        }
        case 'create_goal': {
            const name = asNonEmptyString(p.name);
            const target = asPositiveNumber(p.target_amount, planCap);
            const date = p.target_date;
            if (!name || target === null) return null;
            if (date != null && asIsoDate(date) === null) return null;
            return { kind: 'create_goal', name, target_amount: target, target_date: date as string | null ?? null, ...asMemoryLink(p.memory_id) };
        }
        case 'add_planned_bill': {
            // A one-off bill on the calendar. The RPC refuses a past day and
            // anything over the plan cap, so a card for one would be a dead end.
            const label = asNonEmptyString(p.label);
            const amount = asPositiveNumber(p.amount, planCap);
            const due = asIsoDate(typeof p.due_date === 'string' ? p.due_date.trim() : p.due_date);
            if (!label || amount === null || !due || due < localDayKey(new Date())) return null;
            return { kind: 'add_planned_bill', label, amount, due_date: due, ...asMemoryLink(p.memory_id) };
        }
        case 'create_pot': {
            const name = asNonEmptyString(p.name);
            if (!name) return null;
            return {
                kind: 'create_pot',
                name,
                initial_amount: p.initial_amount == null ? null : asPositiveNumber(p.initial_amount, planCap),
            };
        }
        case 'contribute_to_goal': {
            const goal_name = asNonEmptyString(p.goal_name);
            const amount = asPositiveNumber(p.amount, cap);
            if (!goal_name || amount === null) return null;
            return { kind: 'contribute_to_goal', goal_name, amount };
        }
        default:
            return null;
    }
}

interface AtlasResponse {
    reply_language?: string;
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
    /** The server's computed purchase verdict (lib/affordabilityResult.ts). null when absent or malformed. */
    affordability_result?: AffordabilityResultV1 | null;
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
    reply_language?: string;
    type?: string;
    text_reply?: string;
    simulation_data?: unknown;
    cascade_data?: unknown;
    affordability_data?: unknown;
    complaint_data?: unknown;
    places_data?: unknown;
    action_proposal?: unknown;
    verdict?: unknown;
    affordability_result?: unknown;
    /** Client-only Atlas memory block (lib/atlasMemory.ts). Never stored in chat_history. */
    memory?: unknown;
    memory_turn_ref?: unknown;
}

/**
 * True when the envelope carries something a CARD could render. The single
 * definition of "worth keeping the whole envelope for" — chatHistoryContentFor
 * uses it to decide what to persist, and the chat screen uses it to decide
 * whether an envelope is worth holding in its client-only meta map. Two copies
 * of this rule would eventually disagree about which replies survive a reload.
 *
 * Solon's verdict tag counts: a "Skip it" reply that reloads as an untagged
 * bubble has lost the one thing that made it scannable. So does a valid
 * affordability_result: the verdict card must survive a reload.
 */
export function envelopeHasStructure(envelope: StructuredEnvelope | null | undefined): boolean {
    if (!envelope) return false;
    return envelope.simulation_data != null
        || envelope.cascade_data != null
        || envelope.affordability_data != null
        || envelope.complaint_data != null
        || envelope.places_data != null
        || envelope.action_proposal != null
        || parseSolonVerdict(envelope.verdict) != null
        || parseAffordabilityResult(envelope.affordability_result) != null;
}

export function chatHistoryContentFor(envelope: StructuredEnvelope): string {
    // The memory block holds the user's own facts (an offer, a forget list): it
    // is client-only metadata, like a proposal's live state, and never persisted.
    envelope = withoutMemory(envelope);
    if (envelopeHasStructure(envelope)) return JSON.stringify(envelope);
    if (isSupportedLanguage(envelope.reply_language)) {
        return JSON.stringify({ type: envelope.type ?? 'chat', text_reply: envelope.text_reply ?? '', reply_language: envelope.reply_language });
    }
    const text = typeof envelope.text_reply === 'string' ? envelope.text_reply : '';
    // A non-chat type with no payload has nothing a card could render, but the
    // envelope is still the honest record of what the server said.
    if (!text) return JSON.stringify(envelope);
    return text;
}

const _parseCache = new Map<string, AtlasResponse>();
export const safeParseGeminiResponse = (rawResponse: string): AtlasResponse =>
    memoByString(_parseCache, rawResponse, () => computeSafeParse(rawResponse));

/**
 * Drop every memoised reply (parse + scrub caches). They are keyed by reply
 * text, so call this on sign-out / account switch: one account's message
 * content must never outlive its session in memory.
 */
export const clearGeminiParseCaches = (): void => {
    _parseCache.clear();
    _scrubCache.clear();
};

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
                affordability_result: parseAffordabilityResult(parsed.affordability_result),
            };
        }

        // Belt-and-suspenders: even if the envelope parsed, scrub the inner text
        // in case the model nested another JSON inside text_reply.
        return {
            ...(parsed as AtlasResponse),
            reply_language: isSupportedLanguage(parsed.reply_language) ? parsed.reply_language : undefined,
            text_reply: stripJsonEnvelope(String(parsed.text_reply)),
            // Re-validated rather than spread through: a malformed proposal must
            // degrade to "no card", never reach a write path half-formed.
            action_proposal: parseActionProposal(parsed.action_proposal),
            // Same rule for the verdict tag: unknown word → no tag.
            verdict: parseSolonVerdict(parsed.verdict),
            // And for the purchase verdict: malformed → no card.
            affordability_result: parseAffordabilityResult(parsed.affordability_result),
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
