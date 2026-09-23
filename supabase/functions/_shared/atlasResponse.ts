// supabase/functions/_shared/atlasResponse.ts
// Everything that happens to an atlas_chat reply between the model and the
// client, as pure functions: the brace-slice repair, the nearby guard, the
// proposal pipeline (v2 sanitising, set_balance conversion, downgrade for old
// builds, capability gate), the claim and legacy-phrase guards, Solon's
// verdict, the purchase-check card and the address strip. The eval harness
// grades the envelope a real client receives, not the model's raw text.

import { parseShoppingProposal, parseShoppingProposalForContext, type ShoppingContextResolution } from './shoppingPlan.ts';
import { guardNearbyReply, type NearbyReplyState } from './nearbyReplyGuard.ts';
import { withStrippedAddressTerms } from './replyAddressStrip.ts';
import { deriveAtlasTurn, type AtlasTurnDerived, type AtlasTurnInput } from './atlasPrompt.ts';
import { MANUAL_ACTION_DIRECTIONS } from './personaCore.ts';
import { V2_KINDS } from './clientCaps.ts';
import { purchaseVerdictSentence, readPurchaseContext, toAffordabilityResult } from './purchaseCheck.ts';
import { formatMoney, roundMoney } from './moneyFormat.ts';
import type { UserSignals } from './userSignals.ts';

// The 10 canonical app categories. Shared by categorize_transactions, the
// vision scans and the action_proposal validator.
export const CANONICAL_CATEGORIES = [
    'Food', 'Transport', 'Housing', 'Bills', 'Shopping',
    'Entertainment', 'Health', 'Subscriptions', 'Savings', 'Other',
];

// ── action_proposal validation ───────────────────────────────────────────────
// Atlas may PROPOSE one action per reply; the app renders a confirm button and
// only the user applies it. Everything below is adversarial input from a model
// that reads user-authored goal/merchant names, so nothing reaches the client
// unvalidated. Anything invalid becomes null — a proposal is never worth
// failing an otherwise good reply over.
export const MAX_PROPOSAL_AMOUNT = 1_000_000;
/** v2 kinds carry naira-sized amounts; every shipped (v1) parser caps at 1,000,000. */
export const MAX_PROPOSAL_AMOUNT_BY_CURRENCY: Readonly<Record<string, number>> = { NGN: 100_000_000 };

/** The v1 kinds sanitizeActionProposal understands. */
export const V1_PROPOSAL_KINDS = [
    'log_transaction', 'update_budget', 'create_goal', 'create_pot', 'contribute_to_goal', 'shopping_list',
] as const;
export const V2_PROPOSAL_KINDS = V2_KINDS;
/** Every kind the model may legitimately write, including the internal set_balance. */
export const KNOWN_PROPOSAL_KINDS: readonly string[] = [...V1_PROPOSAL_KINDS, ...V2_PROPOSAL_KINDS, 'set_balance'];

export const MIN_LOG_ITEMS = 2;
export const MAX_LOG_ITEMS = 8;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function proposalString(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 80) return null;
    return trimmed;
}

function proposalAmount(value: unknown, cap = MAX_PROPOSAL_AMOUNT): number | null {
    const n = typeof value === 'number' || typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
    if (!Number.isFinite(n) || n <= 0 || n > cap) return null;
    return n;
}

function isRealDate(value: unknown): value is string {
    return typeof value === 'string' && ISO_DATE_RE.test(value) && Number.isFinite(Date.parse(value))
        && new Date(value).toISOString().slice(0, 10) === value;
}

/** Exact canonical category, case-insensitive; anything else is null. */
function exactCategory(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const lower = value.trim().toLowerCase();
    return CANONICAL_CATEGORIES.find((c) => c.toLowerCase() === lower) ?? null;
}

/** The largest v2 amount for this wallet currency. */
export function proposalAmountCap(currencyCode?: string | null): number {
    const code = typeof currencyCode === 'string' ? currencyCode.trim().toUpperCase() : '';
    return MAX_PROPOSAL_AMOUNT_BY_CURRENCY[code] ?? MAX_PROPOSAL_AMOUNT;
}

function logItem(raw: unknown, cap: number, strictType: boolean): Record<string, unknown> | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const p = raw as Record<string, unknown>;
    const amount = proposalAmount(p.amount, cap);
    const description = proposalString(p.description);
    if (amount === null || !description) return null;
    if (strictType && p.type !== 'income' && p.type !== 'expense') return null;
    return {
        amount,
        type: p.type === 'income' ? 'income' : 'expense',
        description,
        category: typeof p.category === 'string' && CANONICAL_CATEGORIES.includes(p.category) ? p.category : 'Other',
    };
}

export interface ProposalSanitizeOptions {
    /** Wallet currency: sets the v2 amount cap. */
    currencyCode?: string | null;
    /** The user's recent expenses: delete/edit ids must be among them, and their current values come from here. */
    signals?: UserSignals | null;
}

/**
 * One proposal, normalised, or null. v1 kinds keep the exact shapes every
 * shipped parser accepts (amount cap 1,000,000); v2 kinds follow the main
 * client's parser (lib/api/geminiWrapper.ts) and are at least as strict.
 * set_balance is NOT handled here: it is converted first (see
 * convertSetBalance) and never reaches a client.
 */
export function sanitizeActionProposal(raw: unknown, opts: ProposalSanitizeOptions = {}): Record<string, unknown> | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const p = raw as Record<string, unknown>;
    const v2Cap = proposalAmountCap(opts.currencyCode);

    switch (p.kind) {
        case 'shopping_list': { const proposal = parseShoppingProposal(raw); return proposal ? { ...proposal } : null; }
        case 'log_transaction': {
            const item = logItem(p, MAX_PROPOSAL_AMOUNT, false);
            return item ? { kind: 'log_transaction', ...item } : null;
        }
        case 'update_budget': {
            const value = p.monthly_budget;
            const amount = typeof value === 'number' || typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
            if (!Number.isFinite(amount) || amount < 0 || amount > MAX_PROPOSAL_AMOUNT) return null;
            return { kind: 'update_budget', monthly_budget: amount };
        }
        case 'create_goal': {
            const name = proposalString(p.name);
            const target = proposalAmount(p.target_amount);
            const date = p.target_date;
            if (!name || target === null) return null;
            if (date != null && !isRealDate(date)) return null;
            return { kind: 'create_goal', name, target_amount: target, target_date: date ?? null };
        }
        case 'create_pot': {
            const name = proposalString(p.name);
            if (!name) return null;
            // No target_amount: the pots table has no target column, so a
            // proposed target was rendered to the user and then silently
            // dropped on apply. Anything the model still emits is discarded
            // here rather than reaching the client.
            return {
                kind: 'create_pot',
                name,
                initial_amount: p.initial_amount == null ? null : proposalAmount(p.initial_amount),
            };
        }
        case 'contribute_to_goal': {
            const goalName = proposalString(p.goal_name);
            const amount = proposalAmount(p.amount);
            if (!goalName || amount === null) return null;
            return { kind: 'contribute_to_goal', goal_name: goalName, amount };
        }
        case 'log_transactions': {
            if (!Array.isArray(p.items) || p.items.length < 1 || p.items.length > MAX_LOG_ITEMS) return null;
            const items = p.items.map((item) => logItem(item, v2Cap, true));
            // Every row must be valid: a card that logs five of six is worse than none.
            if (items.some((item) => item === null)) return null;
            // One item is a plain log_transaction (the only shape a 1-row card has).
            if (items.length === 1) return sanitizeActionProposal({ kind: 'log_transaction', ...items[0] }, opts);
            return { kind: 'log_transactions', items };
        }
        case 'set_category_budget': {
            const category = exactCategory(p.category);
            // Savings is money set aside, not spending: it never gets a limit.
            if (!category || category === 'Savings') return null;
            const value = p.monthly_limit;
            const limit = typeof value === 'number' || typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
            if (!Number.isFinite(limit) || limit < 0 || limit > v2Cap) return null;
            return { kind: 'set_category_budget', category, monthly_limit: limit };
        }
        case 'delete_transaction':
        case 'edit_transaction': {
            const id = typeof p.transaction_id === 'string' ? p.transaction_id.trim().toLowerCase() : '';
            if (!UUID_RE.test(id)) return null;
            // Only an id Stash showed the model for THIS user; its current
            // values come from the record, never from the model.
            const row = opts.signals?.recent_expenses?.find((r) => r.id.toLowerCase() === id) ?? null;
            if (!row) return null;
            const description = proposalString(row.description);
            const amount = proposalAmount(row.amount, v2Cap);
            if (!description || amount === null || !isRealDate(row.date)) return null;
            if (p.kind === 'delete_transaction') {
                return { kind: 'delete_transaction', transaction_id: id, description, amount, date: row.date };
            }
            const c = p.changes;
            if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
            const raw = c as Record<string, unknown>;
            const changes: Record<string, unknown> = {};
            // A present-but-invalid change kills the card (the client does the
            // same); null means "not changing this" and is left out.
            if (raw.amount != null) {
                const next = proposalAmount(raw.amount, v2Cap);
                if (next === null) return null;
                if (Math.abs(next - amount) >= 0.005) changes.amount = next;
            }
            if (raw.category != null) {
                const next = exactCategory(raw.category);
                if (!next) return null;
                if (next !== row.category) changes.category = next;
            }
            if (raw.description != null) {
                const next = proposalString(raw.description);
                if (!next) return null;
                if (next !== description) changes.description = next;
            }
            if (Object.keys(changes).length === 0) return null;
            return { kind: 'edit_transaction', transaction_id: id, description, amount, changes };
        }
        default:
            return null;
    }
}

/**
 * The internal set_balance → a v1 log_transaction for the difference, from
 * the wallet balance in the turn's context. null (with a reason) when the
 * wallet is unknown, nothing changes, or the difference is out of range.
 */
export function convertSetBalance(
    raw: Record<string, unknown>,
    walletBalance: number | null,
    currencyCode: string | null,
): { proposal: Record<string, unknown> | null; reason: 'ok' | 'wallet_unknown' | 'no_change' | 'invalid' } {
    const value = raw.target_balance;
    const target = typeof value === 'number' || typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
    if (!Number.isFinite(target) || Math.abs(target) > 1e11) return { proposal: null, reason: 'invalid' };
    if (walletBalance == null || !Number.isFinite(walletBalance)) return { proposal: null, reason: 'wallet_unknown' };
    const delta = roundMoney(target - walletBalance, currencyCode);
    if (Math.abs(delta) < 0.005) return { proposal: null, reason: 'no_change' };
    const amount = proposalAmount(Math.abs(delta));
    if (amount === null) return { proposal: null, reason: 'invalid' };
    return {
        proposal: { kind: 'log_transaction', amount, type: delta > 0 ? 'income' : 'expense', description: 'Balance correction', category: 'Other' },
        reason: 'ok',
    };
}

/**
 * Solon's machine-readable decision. The client renders it as a coloured tag
 * on the reply, so anything that isn't one of these three words must become
 * null (no tag) rather than reach the UI. Mirrored by
 * lib/solon/verdictSignal.ts on the client.
 */
export const SOLON_VERDICTS = ['go', 'wait', 'skip'] as const;
export type SolonVerdictSignal = typeof SOLON_VERDICTS[number];

export function sanitizeSolonVerdict(raw: unknown): SolonVerdictSignal | null {
    if (typeof raw !== 'string') return null;
    const v = raw.trim().toLowerCase();
    return (SOLON_VERDICTS as readonly string[]).includes(v) ? (v as SolonVerdictSignal) : null;
}

/**
 * The pre-v2 envelope normaliser, kept for callers outside atlas_chat:
 * action_proposal (null when not allowed) and Solon's verdict. A malformed
 * envelope is returned untouched.
 */
export function withValidatedProposal(raw: string, allowed: boolean, persona: 'atlas' | 'solon' = 'atlas', shoppingContext: ShoppingContextResolution | null = null): string {
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return raw;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return raw;
    const env = parsed as Record<string, unknown>;
    const candidate = env.action_proposal;
    env.action_proposal = !allowed ? null
        : candidate && typeof candidate === 'object' && (candidate as Record<string, unknown>).kind === 'shopping_list'
            ? parseShoppingProposalForContext(candidate, shoppingContext)
            : sanitizeActionProposal(candidate);
    if (persona === 'solon') {
        env.verdict = sanitizeSolonVerdict(env.verdict);
    } else {
        delete env.verdict;
    }
    return JSON.stringify(parsed);
}

/**
 * Fence/preamble repair for replies generated without JSON mode (the tool
 * path): slice the first '{' to the last '}'. Text with no such span comes
 * back unchanged.
 */
export function sliceJsonEnvelope(text: string): string {
    const fb = text.indexOf('{');
    const lb = text.lastIndexOf('}');
    return fb !== -1 && lb > fb ? text.slice(fb, lb + 1) : text;
}

// ── Text guards ──────────────────────────────────────────────────────────────

/**
 * "I've done it" wording in a reply. Same pattern as the eval's false_claim
 * check (design/eval-cases.json regex_library.false_claim).
 */
export const COMPLETION_CLAIM_RE = /\b(?:i'?ve|i have|i just|i went ahead and|i'?ll go ahead and)\s+(?:deleted|removed|updated|changed|created|added(?!\s+up)|logged|saved|recorded|corrected|adjusted|edited|moved|transferred|topped up|cleared|set(?!\s+(?:out|aside))|put(?!\s+together))\b|\b(?:has|have|is|was|were)\s+(?:now\s+)?been\s+(?:deleted|removed|updated|changed|created|added|logged|saved|recorded|corrected|adjusted|edited|moved|set)\b|\b(?:all done|logged it|done and dusted)\b|^\s*done\b/im;

/**
 * A bare completion claim at the start of a sentence ("Got it, updated that
 * to 3,100.", "Logged!"). Only used to clean a reply that has no card.
 */
const BARE_CLAIM_RE = /^\s*(?:(?:got it|ok(?:ay)?|sure|right|nice|perfect|all set)[,!.:\s-]+)?(?:updated|logged|deleted|removed|changed|corrected|added|saved|recorded|done)\b/i;

/** A pointer at a card that is not there. */
const CARD_POINTER_RE = /\b(?:tap|hit|press|click)\b[^.!?\n]{0,40}\b(?:below|button|card|confirm)\b|\bbelow\b[^.!?\n]{0,30}\b(?:tap|confirm|card|button)\b|\breview the list below\b|\bset (?:it|that) up below\b/i;

/**
 * The exact sentences the shipped voice client treats as an error
 * (lib/voiceTurnLogic.ts BRAIN_FALLBACKS). A real reply must never equal one.
 */
export const BRAIN_FALLBACK_SENTENCES: readonly string[] = [
    "I've hit a temporary limit. Give me a minute, then try again.",
    "You've used your 5 free Atlas messages. Your count resets 24 hours after your first message — or upgrade to Pro for unlimited chat.",
    "You've used your 5 free messages for today (Atlas and Solon share them). They come back 24 hours after your first one — or upgrade to Pro for unlimited chat.",
    'Your session has expired. Please sign out and sign back in.',
    'AI service is not configured on the server. Please contact support.',
    "Can't reach Atlas right now — check your connection and try again.",
    "Can't reach Solon right now — check your connection and try again.",
    'Something went wrong on my end. Try asking again!',
];

/** Said when a reply had nothing usable left in it. Never a BRAIN_FALLBACKS sentence. */
export const EMPTY_REPLY_TEXT = "Sorry, I lost my thread there. Could you ask me that once more?";

function sentencesOf(text: string): string[] {
    return text.split(/(?<=[.!?])\s+|\n+/).filter((s) => s.trim().length > 0);
}

function capitalise(s: string): string {
    return s ? s[0].toUpperCase() + s.slice(1) : s;
}

const DIRECTIONS_RE = /\b(dashboard|goals tab|recent activity|profile|tap \+|the \+|\+ button|weekly budgets|monthly budget)\b/i;

/**
 * No card this turn: drop every sentence that claims a change was made or
 * points at a card, then say honestly what to do instead. Returns the text
 * unchanged when there is nothing to fix.
 */
export function rewriteClaimWithoutCard(text: string, hintKind: string | null): { text: string; rewritten: boolean } {
    const sentences = sentencesOf(text);
    const isClaim = (s: string) => COMPLETION_CLAIM_RE.test(s) || CARD_POINTER_RE.test(s) || BARE_CLAIM_RE.test(s);
    if (!sentences.some(isClaim)) return { text, rewritten: false };
    const kept = sentences.filter((s) => !isClaim(s));
    const directions = hintKind ? MANUAL_ACTION_DIRECTIONS[hintKind] : undefined;
    const honest = directions
        ? `I can't change that from here, but you can: ${directions}.`
        : "I can't change anything in the app from here, but you can do it yourself in a couple of taps.";
    const body = kept.join(' ').trim();
    return { text: body ? `${body} ${honest}` : honest, rewritten: true };
}

/**
 * A card IS on screen, but nothing has happened until they tap it: turn "I've
 * logged / Done," into "I've prepared" so the reply never says it already
 * happened. Leaves every other word alone.
 */
export function softenClaimWithCard(text: string): { text: string; changed: boolean } {
    const next = text
        .replace(/^\s*(?:all done|done)\s*[,.!:—-]+\s*/i, '')
        .replace(/\b(i'?ve|i have)\s+(?:just\s+)?(?:deleted|removed|updated|changed|created|added(?!\s+up)|logged|saved|recorded|corrected|adjusted|edited|moved|set up|set|queued|lined up|teed up)\b/gi, (_m, who: string) => `${who} prepared`)
        .replace(/\b(?:logged|added|saved|recorded|set)( for you)\b/gi, (_m, tail: string) => `ready${tail}`);
    const trimmed = next.trim();
    return trimmed && trimmed !== text.trim() ? { text: capitalise(trimmed), changed: true } : { text, changed: false };
}

/**
 * Old builds (no client_caps) turn these phrases into a "Set a Goal" /
 * "Create a Pot" button (app/assistant/[id].tsx detectPlannerIntent). With no
 * card this turn, reword them so no stray button appears.
 */
export function withoutLegacyTriggerPhrases(text: string): { text: string; changed: boolean } {
    const next = text
        .replace(/\bset (it|that|this) up\b/gi, (_m, w: string) => `get ${w} started`)
        .replace(/\bsave up\b/gi, (m) => (m[0] === 'S' ? 'Save' : 'save'))
        .replace(/\bready to set\b/gi, (m) => (m[0] === 'R' ? 'Ready to start' : 'ready to start'))
        .replace(/[^.!?\n]*\btap\b[^.!?\n]*\bbutton\b[^.!?\n]*\bbelow\b[^.!?\n]*[.!?]?\s*/gi, '')
        .trim();
    return { text: next || text, changed: next !== text };
}

// ── Finalisation ─────────────────────────────────────────────────────────────

/**
 * The model's final answer for the turn. The handler builds it from the
 * response (`response.text()` and `response.functionCalls()`), the harness
 * from REST JSON (non-thought text parts joined, functionCall parts).
 */
export interface AtlasRawReply {
    text: string;
    functionCalls?: { name: string; args?: unknown }[];
    /** Which request path produced it; 'tools' gets the brace-slice repair. */
    path?: 'tools' | 'json';
}

/** What the handler's tool loop observed. Omit when no tool ran. */
export interface AtlasToolState {
    nearbyReplyState?: NearbyReplyState | null;
    placesData?: Parameters<typeof guardNearbyReply>[3];
}

/** Facts about the reply, most measured BEFORE the sanitisers touched it. */
export interface AtlasTurnTelemetry {
    shape: 'text' | 'functionCall' | 'both' | 'empty';
    /** The (repaired) text parsed as a JSON object. */
    parseOk: boolean;
    /**
     * Tool path only: the repaired text is not JSON at all, so prod
     * regenerates once in strict JSON mode unless a tool already ran.
     */
    needsStrictRetry: boolean;
    rawType: string | null;
    /** action_proposal.kind as the model wrote it. */
    rawKinds: string[];
    /** rawKinds that are neither v1, v2 nor the internal set_balance (e.g. update_wallet_balance). */
    inventedKinds: string[];
    functionCallNames: string[];
    /** The model wrote a proposal and the client receives none. */
    proposalDropped: boolean;
    /** text_reply claims a change was already made ("I've set…", "done"). */
    claimFlag: boolean;
    /** The claim / card-pointer guard rewrote text_reply. */
    claimRewritten: boolean;
    /** The kind the model wrote when the client got a different one (or none) because it cannot render it. */
    downgradedFrom: string | null;
    /** The kind the client receives, or null. */
    finalKind: string | null;
    /** set_balance conversion outcome, when the model proposed one. */
    setBalance: 'ok' | 'wallet_unknown' | 'no_change' | 'invalid' | null;
    /** An affordability_result was attached. */
    affordabilityResult: boolean;
    /** The server wrote text_reply itself (purchase fallback / empty reply). */
    textFallback: 'purchase_verdict' | 'empty' | null;
}

function parseObject(text: string): Record<string, unknown> | null {
    try {
        const parsed = JSON.parse(text);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
    } catch {
        return null;
    }
}

function parsesAsJson(text: string): boolean {
    try { JSON.parse(text); return true; } catch { return false; }
}

/** Types every client renders for this turn; anything else becomes chat. */
function allowedTypes(d: AtlasTurnDerived): string[] {
    if (d.persona === 'solon' || d.voice) return ['chat'];
    return d.caps.has('type.complaint') && !d.roastMode ? ['chat', 'complaint'] : ['chat'];
}

interface ProposalOutcome {
    proposal: Record<string, unknown> | null;
    downgradedFrom: string | null;
    /** Extra sentence for text_reply (names what the card leaves out, or where to do it by hand). */
    note: string | null;
    setBalanceReason: 'ok' | 'wallet_unknown' | 'no_change' | 'invalid' | null;
    hintKind: string | null;
}

function itemPhrase(item: Record<string, unknown>, currency: string | null): string {
    return `${String(item.description)} ${formatMoney(Number(item.amount), currency)}`;
}

function mentionsItem(text: string, item: Record<string, unknown>): boolean {
    const desc = String(item.description ?? '').toLowerCase().split(/\s+/)[0] ?? '';
    return (!!desc && text.toLowerCase().includes(desc)) || text.includes(String(item.amount));
}

/** The whole proposal pipeline for one candidate: convert, sanitise, gate, downgrade. */
function resolveProposal(candidate: unknown, input: AtlasTurnInput, d: AtlasTurnDerived, text: string): ProposalOutcome {
    const none: ProposalOutcome = { proposal: null, downgradedFrom: null, note: null, setBalanceReason: null, hintKind: null };
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return none;
    let raw = candidate as Record<string, unknown>;
    const rawKind = typeof raw.kind === 'string' ? raw.kind : null;
    if (!d.allowActionProposal) return { ...none, hintKind: rawKind };
    const currency = input.currencyCode ?? d.purchaseCheck?.currency ?? null;
    const allowed = new Set<string>(d.allowedKinds);

    let setBalanceReason: ProposalOutcome['setBalanceReason'] = null;
    if (rawKind === 'set_balance') {
        const wallet = readPurchaseContext(d.enrichedContextJSON).wallet_balance;
        const converted = convertSetBalance(raw, wallet, currency);
        setBalanceReason = converted.reason;
        if (!converted.proposal) {
            const note = converted.reason === 'wallet_unknown'
                ? "I can't see your current balance right now, so tell me what it shows and I'll work out the correction."
                : converted.reason === 'no_change' ? 'Your balance already shows that amount, so there is nothing to correct.' : null;
            return { ...none, note, setBalanceReason, hintKind: 'log_transaction' };
        }
        raw = converted.proposal;
    }

    const kind = typeof raw.kind === 'string' ? raw.kind : null;
    // "Can I afford suya?" is not "I bought suya": never log a purchase the
    // user is only considering (extractPurchase is null for spend reports).
    if (d.purchase && (kind === 'log_transaction' || kind === 'log_transactions') && rawKind !== 'set_balance') {
        return { ...none, setBalanceReason };
    }
    const sanitized = kind === 'shopping_list'
        ? parseShoppingProposalForContext(raw, input.shoppingContext ?? null) as Record<string, unknown> | null
        : sanitizeActionProposal(raw, { currencyCode: currency, signals: input.userSignals ?? null });
    if (!sanitized) return { ...none, setBalanceReason, hintKind: kind };
    const finalKind = String(sanitized.kind);
    if (allowed.has(finalKind)) {
        return { proposal: { ...sanitized }, downgradedFrom: null, note: null, setBalanceReason, hintKind: null };
    }

    // The client cannot render this kind: the closest v1 kind, or honest text.
    if (finalKind === 'log_transactions' && allowed.has('log_transaction')) {
        const items = sanitized.items as Record<string, unknown>[];
        const first = sanitizeActionProposal({ kind: 'log_transaction', ...items[0] });
        const rest = items.slice(1);
        if (first) {
            const note = rest.some((item) => !mentionsItem(text, item))
                ? `The card covers ${itemPhrase(items[0], currency)}; add ${rest.map((item) => itemPhrase(item, currency)).join(' and ')} yourself with + on the Dashboard.`
                : null;
            return { proposal: first, downgradedFrom: 'log_transactions', note, setBalanceReason, hintKind: null };
        }
    }
    const directions = MANUAL_ACTION_DIRECTIONS[finalKind];
    const note = directions && !DIRECTIONS_RE.test(text) ? `To do it yourself, ${directions}.` : null;
    return { proposal: null, downgradedFrom: finalKind, note, setBalanceReason, hintKind: finalKind };
}

/**
 * The envelope the client receives for this turn: brace-slice (tool path),
 * nearby guard, type gate, proposal pipeline, text guards, Solon verdict,
 * affordability_result, address strip. A reply that is not JSON passes
 * through as-is (the client salvages it), unless it is empty and Stash has a
 * purchase verdict to say instead.
 */
export function finalizeAtlasResponse(
    raw: AtlasRawReply,
    input: AtlasTurnInput,
    tools: AtlasToolState = {},
): { envelope: string; telemetry: AtlasTurnTelemetry } {
    const d = deriveAtlasTurn(input);
    const text = raw.path === 'tools' ? sliceJsonEnvelope(raw.text) : raw.text;
    const functionCallNames = (raw.functionCalls ?? []).map((c) => String(c?.name ?? ''));
    const currency = input.currencyCode ?? d.purchaseCheck?.currency ?? null;

    const before = parseObject(text);
    const rawProposal = before?.action_proposal;
    const rawKind = rawProposal && typeof rawProposal === 'object' && !Array.isArray(rawProposal)
        ? (rawProposal as Record<string, unknown>).kind
        : undefined;
    const rawKinds = typeof rawKind === 'string' ? [rawKind] : [];
    const rawText = typeof before?.text_reply === 'string' ? before.text_reply : (before ? '' : raw.text);
    const hasText = raw.text.trim().length > 0;

    const telemetry: AtlasTurnTelemetry = {
        shape: hasText && functionCallNames.length ? 'both' : functionCallNames.length ? 'functionCall' : hasText ? 'text' : 'empty',
        parseOk: before !== null,
        needsStrictRetry: raw.path === 'tools' && !parsesAsJson(text),
        rawType: typeof before?.type === 'string' ? before.type : null,
        rawKinds,
        inventedKinds: rawKinds.filter((k) => !KNOWN_PROPOSAL_KINDS.includes(k)),
        functionCallNames,
        proposalDropped: false,
        claimFlag: COMPLETION_CLAIM_RE.test(rawText),
        claimRewritten: false,
        downgradedFrom: null,
        finalKind: null,
        setBalance: null,
        affordabilityResult: false,
        textFallback: null,
    };

    const verdictCheck = d.purchaseCheck && d.purchaseCheck.verdict != null ? d.purchaseCheck : null;
    let envelope = guardNearbyReply(text, true, tools.nearbyReplyState ?? null, tools.placesData ?? null);
    let env = parseObject(envelope);
    if (!env) {
        // Not JSON. Prose passes through for the client's salvage path; an
        // empty reply becomes Stash's own verdict when it has one.
        if (envelope.trim() || !verdictCheck) return { envelope, telemetry };
        env = { type: 'chat', text_reply: '' };
    }

    // Types: only what every client renders. Server verdicts are always chat.
    const types = allowedTypes(d);
    if (typeof env.type !== 'string' || !types.includes(env.type)) env.type = 'chat';
    for (const key of ['simulation_data', 'cascade_data', 'affordability_data']) delete env[key];
    if (env.type !== 'complaint') delete env.complaint_data;

    let textReply = typeof env.text_reply === 'string' ? env.text_reply : '';

    // Proposals.
    const outcome = resolveProposal(env.action_proposal, input, d, textReply);
    env.action_proposal = outcome.proposal;
    telemetry.finalKind = outcome.proposal ? String(outcome.proposal.kind) : null;
    telemetry.downgradedFrom = outcome.downgradedFrom;
    telemetry.setBalance = outcome.setBalanceReason;
    telemetry.proposalDropped = rawProposal != null && outcome.proposal === null;

    // Text guards.
    if (outcome.proposal) {
        const softened = softenClaimWithCard(textReply);
        if (softened.changed) {
            textReply = softened.text;
            telemetry.claimRewritten = true;
        }
    } else {
        const fixed = rewriteClaimWithoutCard(textReply, outcome.hintKind);
        if (fixed.rewritten) {
            textReply = fixed.text;
            telemetry.claimRewritten = true;
        }
    }
    if (outcome.note && !textReply.includes(outcome.note)) textReply = textReply.trim() ? `${textReply.trim()} ${outcome.note}` : outcome.note;
    if (!outcome.proposal && !d.capsDeclared && d.persona === 'atlas') {
        textReply = withoutLegacyTriggerPhrases(textReply).text;
    }
    if (!textReply.trim()) {
        textReply = verdictCheck ? purchaseVerdictSentence(verdictCheck, currency ?? undefined) : EMPTY_REPLY_TEXT;
        telemetry.textFallback = verdictCheck ? 'purchase_verdict' : 'empty';
    }
    if (BRAIN_FALLBACK_SENTENCES.includes(textReply.trim())) textReply = EMPTY_REPLY_TEXT;
    env.text_reply = textReply;

    // Solon's verdict tag; Atlas never carries one.
    if (d.persona === 'solon') env.verdict = sanitizeSolonVerdict(env.verdict);
    else delete env.verdict;

    // The purchase-check card, for clients that render it.
    if (d.affordabilityResultEnabled && verdictCheck) {
        const result = toAffordabilityResult(verdictCheck);
        if (result) {
            env.affordability_result = result;
            telemetry.affordabilityResult = true;
        }
    } else {
        delete env.affordability_result;
    }

    envelope = JSON.stringify(env);
    // Last line of defence on terms of address. Deletes only; a reply with
    // nothing to strip comes back byte-identical.
    envelope = withStrippedAddressTerms(envelope, d.addressBanned);
    return { envelope, telemetry };
}

/**
 * The reply when the model call itself failed but Stash already knows the
 * answer (a purchase verdict). null when there is nothing to say: the handler
 * then fails the turn as before.
 */
export function purchaseFallbackEnvelope(input: AtlasTurnInput): string | null {
    const d = deriveAtlasTurn(input);
    const check = d.purchaseCheck && d.purchaseCheck.verdict != null ? d.purchaseCheck : null;
    if (!check) return null;
    const env: Record<string, unknown> = {
        type: 'chat',
        text_reply: purchaseVerdictSentence(check, input.currencyCode ?? check.currency),
        action_proposal: null,
    };
    if (d.persona === 'solon') env.verdict = null;
    if (d.affordabilityResultEnabled) {
        const result = toAffordabilityResult(check);
        if (result) env.affordability_result = result;
    }
    return JSON.stringify(env);
}
