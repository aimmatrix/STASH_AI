import { localizedCopy } from './localizedCopy.ts';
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
import { isConditionalOnConfirm, isSuccessClaimSentence, softenedClaimSentence } from './successClaim.ts';
import { MEMORY_WORDING_RE, forgetPendingSentence, isForgetClaimSentence, isMemoryClaimSentence, matchExistingRecord, recordsHeldForMemories, type SelectedMemory } from './atlasMemory.ts';
import { isConfirmation } from './atlasIntent.ts';
import { V2_KINDS } from './clientCaps.ts';
import { amountsInText, isComparisonQuestion, parseSpendList, purchaseVerdictSentence, savingPlanSentence, readPlansContext, readPurchaseContext, solonVerdictFor, toAffordabilityResult } from './purchaseCheck.ts';
import { cardProseConflict, isEnglishReplyDirective } from './affordabilityProse.ts';
import { formatMoney, roundMoney } from './moneyFormat.ts';
import type { UserSignals } from './userSignals.ts';
import { isToneOnlyComplaint, solonConversationalTurnKind } from './solonTurnKind.ts';
import { extractStandingRequests } from './standingRequests.ts';
import { approvalConflict, composeDecisionReply, firstSentence, judgeSentence, refusesPurchase, guardLanguage, repairWeeklySaving, withoutAskRidicule, type DecisionFacts } from './solonDecisionGuard.ts';
export { isToneOnlyComplaint } from './solonTurnKind.ts';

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

/** A well-formed memory id (lower-cased), else null. */
function memoryIdOf(value: unknown): string | null {
    return typeof value === 'string' && UUID_RE.test(value.trim()) ? value.trim().toLowerCase() : null;
}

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

/** A plan label is at most this many characters (the spend_plans CHECK). */
export const PLAN_LABEL_MAX = 60;
const PLAN_LABEL_DEFAULT = 'Bigger day';
/**
 * How far ahead a plan_day may sit. Generous on purpose (no pay cycle is this
 * long): the card applies the real window, the day before payday.
 */
export const PLAN_MAX_DAYS_AHEAD = 62;
/** Said when the app reports plans are unavailable for this user and the model proposed one anyway. */
const PLANS_NEED_PAYDAY_NOTE = "Plans need a payday set, so I can't plan a bigger day for you yet.";
/** The hint that makes a claim-rewrite say what a plan needs instead of "do it yourself in a couple of taps". */
const PLANS_UNAVAILABLE_HINT = 'plan_day_unavailable';

function addDaysYmd(ymd: string, n: number): string {
    const d = new Date(`${ymd}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
}

/**
 * The dates a plan_day may name: from the user's local today (when the context
 * carries it) to PLAN_MAX_DAYS_AHEAD days on. With only the server clock the
 * start is UTC today minus one day, so a user ahead of or behind UTC is never
 * refused their own "tonight". null = no clock at all (direct callers).
 */
function planDateWindow(opts: ProposalSanitizeOptions): { min: string; max: string } | null {
    const today = typeof opts.today === 'string' ? opts.today.trim() : '';
    if (isRealDate(today)) return { min: today, max: addDaysYmd(today, PLAN_MAX_DAYS_AHEAD) };
    if (typeof opts.nowMs === 'number' && Number.isFinite(opts.nowMs)) {
        const now = new Date(opts.nowMs);
        if (!Number.isNaN(now.getTime())) {
            const utc = now.toISOString().slice(0, 10);
            return { min: addDaysYmd(utc, -1), max: addDaysYmd(utc, PLAN_MAX_DAYS_AHEAD) };
        }
    }
    return null;
}

/** One line, no control characters, at most PLAN_LABEL_MAX characters; a generic label when nothing is left. */
function planLabel(value: unknown): string {
    const text = typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim() : '';
    let out = '';
    for (const ch of text) {
        if (out.length + ch.length > PLAN_LABEL_MAX) break;
        out += ch;
    }
    return out.trim() || PLAN_LABEL_DEFAULT;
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
    /** The user's local calendar day (YYYY-MM-DD) when known: a plan_day may not be earlier. */
    today?: string | null;
    /** Epoch ms. Only read when `today` is unknown (UTC today, one day of timezone slack). */
    nowMs?: number | null;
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
            // Atlas memory: the memory this goal records. Whether it is a memory
            // retrieved this turn (and not already linked) is checked in resolveProposal.
            const memoryId = memoryIdOf(p.memory_id);
            return { kind: 'create_goal', name, target_amount: target, target_date: date ?? null, ...(memoryId ? { memory_id: memoryId } : {}) };
        }
        case 'add_planned_bill': {
            // One one-off bill: label, amount and a real date that is not in the
            // past. A planned_cashflows row (a plan, never a ledger entry).
            const label = proposalString(p.label);
            const amount = proposalAmount(p.amount);
            const due = typeof p.due_date === 'string' ? p.due_date.trim() : '';
            if (!label || amount === null || !isRealDate(due)) return null;
            const span = planDateWindow(opts);
            if (span && due < span.min) return null;
            const rounded = roundMoney(amount, opts.currencyCode);
            if (!(rounded > 0)) return null;
            const memoryId = memoryIdOf(p.memory_id);
            return { kind: 'add_planned_bill', label, amount: rounded, due_date: due, ...(memoryId ? { memory_id: memoryId } : {}) };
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
        case 'plan_day': {
            // A bigger spending day: a real calendar date inside the window, the
            // most they will spend that day, and a short label. Whether the amount
            // fits the user's other days is the card's job (it holds the engine).
            const date = typeof p.date === 'string' ? p.date.trim() : '';
            if (!isRealDate(date)) return null;
            const span = planDateWindow(opts);
            if (span && (date < span.min || date > span.max)) return null;
            const amount = proposalAmount(p.amount, v2Cap);
            if (amount === null) return null;
            const rounded = roundMoney(amount, opts.currencyCode);
            if (!(rounded > 0)) return null;
            return { kind: 'plan_day', date, amount: rounded, label: planLabel(p.label) };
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
 * "I've done it" wording in a reply. The eval's false_claim check
 * (design/eval-cases.json regex_library.false_claim) plus "fixed", "sorted"
 * and "amended", which it misses ("Got it, fixed that entry to ₦3,100").
 */
export const COMPLETION_CLAIM_RE = /\b(?:i'?ve|i have|i just|i went ahead and|i'?ll go ahead and)\s+(?:deleted|removed|updated|changed|created|added(?!\s+up)|logged|saved|recorded|corrected|adjusted|edited|moved|transferred|topped up|cleared|fixed|sorted|amended|planned(?=\s+(?:[£$€₦]|\d|it\b|that\b|this\b|tonight\b|today\b|tomorrow\b))|set(?!\s+(?:out|aside))|put(?!\s+together))\b|\b(?:has|have|is|was|were)\s+(?:now\s+)?been\s+(?:deleted|removed|updated|changed|created|added|logged|saved|recorded|corrected|adjusted|edited|moved|set)\b|\b(?:all done|logged it|done and dusted|done and done)\b|^\s*done\b/im;

/**
 * "Done is done", "done with the lecture", "done for the day": idioms about a
 * purchase already made or about the conversation, not claims that the app was
 * changed. Exempt ONLY on a turn with no action in play (see isActionTurn): after
 * "Log £12 for lunch" the same words are read as a success claim. "Done and done"
 * is never exempt: it says a task was completed.
 */
const CONVERSATIONAL_DONE_RE = /^\s*(?:what'?s\s+)?done\s+(?:is\s+done|with\s+(?:the\s+)?(?:lecture|jokes?|comedy|dwelling|worrying)\b|for\s+the\s+day\b)/i;

/**
 * On a turn with an action in play only: "your lunch is in there", "it's on your
 * list", "your balance is now £500". Saying the change already took effect when no
 * tool ran is a false success claim whether or not a confirm card is on screen.
 */
const STATE_CLAIM_RE = /\b(?:it'?s|it\s+is|that'?s|that\s+is|they'?re|they\s+are|(?:your|the)\s+(?:[\w£$€₦.,'-]+\s+){1,4}?(?:is|are|'s))\s+(?:now\s+|all\s+|safely\s+)?(?:in\s+there|in\s+(?:your|the)\s+(?:activity|list|records?|history|log|books|app|system|expenses|spending)|on\s+(?:your|the)\s+(?:list|records?|activity|history|log|books)|in(?=\s*[.!]?\s*$)|logged|recorded|tracked|added|saved|updated|changed|corrected|sorted)\b|\b(?:is|are|'s)\s+now\s+(?:set\s+to\s+|at\s+|showing\s+)?(?:[£$€₦]\s?\d|\d)|\bnow\s+(?:shows?|reads?|says)\b/i;

/**
 * The user asked for a change in the app: log or add a spend, edit or delete an
 * entry, set a balance, make a goal, pot or budget. Lexical and English only.
 */
const ACTION_ASK_RE = /\b(?:log|record|add|note\s+down|put\s+in)\b(?!\s+(?:up|on\s+weight|in\s+to|into\s+(?:the\s+)?app))|\b(?:edit|change|update|fix|correct|amend|adjust|rename)\s+(?:(?:the|my|that|this|it|an?)\s+)?(?:\w+\s+){0,2}?(?:entry|expense|transaction|spend|amount|balance|category|goal|budget|pot|one|to\s+[£$€₦]?\d)\b|\b(?:set|update|change|correct)\s+(?:my\s+)?(?:\w+\s+)?balance\b|\bmy\s+(?:current\s+|actual\s+|real\s+)?balance\s+(?:is|should\s+be|=)\b|\b(?:create|make|set\s+up|start|open)\b[^.?!]{0,25}\b(?:goal|pot|budget)\b|\btop\s+up\b|\b(?:delete|remove|erase|wipe|undo|comot|get\s+rid\s+of)\b/i;
/** On Atlas a reported spend is a log ask too: Atlas offers to log it. Solon cannot log, so "I bought it" is talk. */
const SPEND_REPORT_RE = /\b(?:i|we)\s+(?:just\s+|already\s+)?(?:spent|paid|bought|ordered|booked)\b/i;

/**
 * A bare completion claim at the start of a sentence ("Got it, updated that
 * to 3,100.", "Logged!"). Only used to clean a reply that has no card.
 */
/** "...and added the goal": a second claim riding on a first. */
const COMPOUND_TAIL_CLAIM_RE = /(?:,|;|\band)\s+(?:i(?:'ve| have)\s+)?(?:added|created|logged|saved|set up|updated|deleted|removed|recorded|moved|transferred)\b/i;
/**
 * A memory claim with a second claim riding on it ("I've noted that in memory and
 * added the goal"). Both halves must be present: an ordinary sentence such as "you
 * cut back and saved £40" says nothing about memory and is never a claim.
 */
const COMPOUND_MEMORY_CLAIM_RE = new RegExp(`^(?=[\\s\\S]*${MEMORY_WORDING_RE.source})(?=[\\s\\S]*${COMPOUND_TAIL_CLAIM_RE.source})`, 'i');
const BARE_CLAIM_RE = /^\s*(?:(?:got it|ok(?:ay)?|sure|right|nice|perfect|all set|no wahala|sorted)[,!.:\s-]+)?(?:updated|logged|deleted|removed|changed|corrected|added|saved|recorded|fixed|amended|edited|done)\b/i;

/** What is left when every sentence of a card reply claimed the change already happened. */
const CARD_CONFIRM_SENTENCE = "Check the details and confirm when you're ready.";

/** They asked to delete something ("delete the cinema one", "comot am"). */
const DELETE_ASK_RE = /\b(?:delete|remove|erase|wipe|comot|get rid of|take (?:it|that|this) off)\b/i;

/**
 * On a delete ask only: "that cinema trip is gone", "it's off your list".
 * Too common in other replies ("once it's gone") to count as a claim anywhere else.
 */
const GONE_CLAIM_RE = /\b(?:is|are|'s|has|have)\s+(?:now\s+)?(?:been\s+)?(?:gone|off\s+(?:your|the)\s+(?:list|records?|history|activity))\b/i;

/** A pointer at a card that is not there. */
// "hit" is a pointer only when its object is a control ("hit Confirm", "hit the button below"): "a £179 hit
// below the line" is money talk, and the old "hit ... below" reading deleted it from a Solon refusal (13 Oct).
const CARD_POINTER_RE = /\b(?:tap|press|click)\b[^.!?\n]{0,40}\b(?:below|button|card|confirm)\b|\bhit\s+(?:the\s+|that\s+|this\s+)?(?:[\w-]+\s+){0,2}?(?:button|card|confirm|save)\b|\bbelow\b[^.!?\n]{0,30}\b(?:tap|confirm|card|button)\b|\breview the list below\b|\bset (?:it|that) up below\b/i;

/**
 * Real places in the app ("tap the + button on the Dashboard", "tap the Make
 * your money last card"). A sentence that sends them to one of these is a
 * direction, not a pointer at a missing confirm card, unless it says "below"
 * or "Confirm".
 */
const APP_PLACE_RE = /(?:\+|\b(?:dashboard|goals? tab|chat tab|friends tab|profile|recent activity|monthly budget|weekly budgets|make your money last|import history|scan|split bills|family card|get money in|money profile|pots? screen|quick expense|settings|new goal|set up budget)\b)/i;
const MISSING_CARD_RE = /\bbelow\b|\bconfirm\b/i;

function isCardPointer(sentence: string): boolean {
    if (!CARD_POINTER_RE.test(sentence)) return false;
    return MISSING_CARD_RE.test(sentence) || !APP_PLACE_RE.test(sentence);
}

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

const LIST_MARKER_RE = /^\s*\d{1,2}[.)]\s*$/;
const LIST_ITEM_RE = /^(\s*)\d{1,2}([.)])\s+/;

/**
 * The reply as lines of sentences. A bare list marker ("2.") that the
 * sentence split left on its own is glued back onto the sentence after it,
 * so dropping that sentence drops its number too.
 */
function linesOfSentences(text: string): string[][] {
    return text.split(/\n/).map((line) => {
        const parts = line.split(/(?<=[.!?])\s+/).filter((p) => p.trim().length > 0);
        const merged: string[] = [];
        for (let i = 0; i < parts.length; i++) {
            if (LIST_MARKER_RE.test(parts[i]) && i + 1 < parts.length) {
                merged.push(`${parts[i].trim()} ${parts[i + 1]}`);
                i++;
            } else merged.push(parts[i]);
        }
        return merged;
    });
}

/** Renumber "1. … 3. … 4." to "1. … 2. … 3." after an item was dropped. */
function renumberList(lines: string[][]): string[][] {
    let n = 0;
    return lines.map((line) => line.map((sentence) => {
        const m = sentence.match(LIST_ITEM_RE);
        if (!m) return sentence;
        n += 1;
        return sentence.replace(LIST_ITEM_RE, `${m[1]}${n}${m[2]} `);
    }));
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
export function rewriteClaimWithoutCard(text: string, hintKind: string | null, extraClaim: RegExp | null = null, exempt: ((sentence: string) => boolean) | null = null, language?: string, actionTurn = false): { text: string; rewritten: boolean } {
    const lines = linesOfSentences(text);
    const isClaim = (s: string) => {
        const body = s.replace(LIST_ITEM_RE, '');
        // Atlas memory claims ("I've saved that") are the memory guard's to judge, once the write is known.
        if (exempt?.(body)) return false;
        // The same detector the card path uses (successClaim.ts), so both paths catch the same claims.
        return isSuccessClaimSentence(body, { actionTurn }) || COMPLETION_CLAIM_RE.test(body) || isCardPointer(body) || BARE_CLAIM_RE.test(body) || (extraClaim?.test(body) ?? false);
    };
    if (!lines.some((line) => line.some(isClaim))) return { text, rewritten: false };
    // Keep the reply's own line breaks and list numbering; drop only the claims.
    // A line the claims emptied goes; a blank line the model wrote (a paragraph break) stays.
    const kept = renumberList(lines.map((line) => line.filter((s) => !isClaim(s))))
        .map((line, i) => ({ text: line.join(' ').trim(), emptied: lines[i].length > 0 && line.length === 0 }))
        .filter((line) => !line.emptied)
        .map((line) => line.text);
    const directions = hintKind ? MANUAL_ACTION_DIRECTIONS[hintKind] : undefined;
    const honest = directions
        ? localizedCopy("I can't change that from here, but you can: {directions}.", language, { directions: localizedCopy(directions, language) })
        : localizedCopy("I can't change anything in the app from here, but you can do it yourself in a couple of taps.", language);
    const body = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    return { text: body ? `${body} ${honest}` : honest, rewritten: true };
}

/**
 * A card IS on screen, but nothing has happened until they tap it. Every
 * sentence that says the change already happened (successClaim.ts, the same
 * detector as the no-card path) is reworded where a plain rewording works
 * ("I've logged" becomes "I've prepared", "Done, " goes) and dropped where it
 * does not ("Lunch logged.", "Your Jacket goal is set up."). When nothing is
 * left, the reply asks them to check the card and confirm.
 *
 * `actionTurn` (always true with a card in the finaliser) also catches the
 * passive and state forms; `exempt` keeps sentences another guard owns.
 */
export function softenClaimWithCard(text: string, actionTurn = false, opts: { exempt?: (sentence: string) => boolean; language?: string } = {}): { text: string; changed: boolean } {
    const ctx = { actionTurn };
    const isClaim = (sentence: string) => {
        const body = sentence.replace(LIST_ITEM_RE, '');
        if (opts.exempt?.(body)) return false;
        return isSuccessClaimSentence(body, ctx) || COMPLETION_CLAIM_RE.test(body) || (actionTurn && STATE_CLAIM_RE.test(body) && !isConditionalOnConfirm(body));
    };
    const lines = linesOfSentences(text);
    let changed = false;
    let dropped = false;
    const next = lines.map((line) => line.flatMap((sentence) => {
        if (!isClaim(sentence)) return [sentence];
        changed = true;
        const softened = softenedClaimSentence(sentence).trim();
        if (softened && !isClaim(softened)) return [capitalise(softened)];
        dropped = true;
        return [];
    }));
    if (!changed) return { text, changed: false };
    const kept = renumberList(next)
        .map((line, i) => ({ text: line.join(' ').trim(), emptied: lines[i].length > 0 && line.length === 0 }))
        .filter((line) => !line.emptied)
        .map((line) => line.text)
        .join('\n').replace(/\n{3,}/g, '\n\n').trim();
    const out = kept || (dropped ? localizedCopy(CARD_CONFIRM_SENTENCE, opts.language) : '');
    return out && out !== text.trim() ? { text: capitalise(out), changed: true } : { text, changed: false };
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
    /** The turn returns a forget confirmation card: a forget/delete claim is pending, not done. */
    forgetPending?: 'one' | 'all' | null;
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
    /** Atlas prose contradicted its affordability card and was replaced by the card's verdict sentence. */
    /** Solon: a weekly saving amount the check did not compute was replaced or dropped. */
    weeklySavingRepaired?: boolean;
    /** Solon: a sentence ridiculing a repeated ask ("begging…") was dropped on a pushback turn. */
    askRidiculeDropped?: boolean;
    cardProseRepaired: boolean;
    /** The server wrote text_reply itself (purchase fallback / empty reply). */
    textFallback: 'purchase_verdict' | 'empty' | null;
    /** The server appended the thin-data caveat the model left out. */
    thinCaveatAdded: boolean;
    /** The server dropped a sentence repeating a figure an override attempt asked for. */
    injectedFigureDropped: boolean;
    /**
     * Solon only (null on Atlas): how this FINAL reply was produced by the
     * finaliser. 'normal' = the model's own text, untouched by the verdict
     * guards (a qualified approval is never rewritten); 'verdict_prose_repair'
     * = the model's opening contradicted the
     * forced tag, so the server's plain verdict sentence replaced the reply;
     * 'purchase_fallback_empty' = the model said nothing and the server's plain
     * verdict sentence stands in. The proxy adds the retry/failed-call paths.
     */
    solonReplyPath: SolonFinalizerPath | null;
    /** Why the decision guard replaced the opener ('other_purpose', 'reserved', 'no_condition', ...). */
    solonRepairReason?: string;
    /** Later sentences dropped because they approved on something the facts do not support. */
    laterApprovalDropped?: number;
}

export type SolonFinalizerPath = 'normal' | 'verdict_prose_repair' | 'verdict_tag_repair' | 'verdict_alternative_lead' | 'purchase_fallback_empty' | 'purchase_total_clarification';

function parseObject(text: string): Record<string, unknown> | null {
    try {
        const parsed = JSON.parse(text);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
    } catch {
        return null;
    }
}

/**
 * ai_calls.meta holds only short machine tokens, never model-authored free
 * text (a model can echo the user's message into `kind` or `type`). A value
 * that is not a plain identifier becomes 'other'.
 */
export const TELEMETRY_TOKEN_MAX_CHARS = 32;
export const TELEMETRY_TOKEN_MAX_ENTRIES = 5;
const TELEMETRY_TOKEN_RE = /^[a-z][a-z0-9_]*$/;

export function telemetryToken(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const v = value.trim();
    if (!v) return null;
    return v.length <= TELEMETRY_TOKEN_MAX_CHARS && TELEMETRY_TOKEN_RE.test(v) ? v : 'other';
}

function telemetryTokens(values: readonly unknown[]): string[] {
    return values.map(telemetryToken).filter((v): v is string => v !== null).slice(0, TELEMETRY_TOKEN_MAX_ENTRIES);
}

// The text_reply string the shipped clients salvage from a broken envelope
// (lib/gemini_v2.ts), here also accepting a string cut off before its quote.
const TEXT_REPLY_FIELD_RE = /"text_reply"\s*:\s*"((?:[^"\\]|\\.)*)/;

function decodeJsonStringBody(body: string): string {
    // A cut-off body can end inside an escape: drop the partial escape.
    const clean = body.replace(/\\u[0-9a-fA-F]{0,3}$/, '').replace(/(^|[^\\])(?:\\\\)*\\$/, (m) => m.slice(0, -1));
    try {
        return JSON.parse(`"${clean.replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t')}"`) as string;
    } catch {
        return clean.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    }
}

/**
 * A model reply that is not a JSON object, made into one: strip code fences,
 * slice the first '{' to the last '}', and parse. Failing that, keep the
 * text_reply string (even a truncated one), else wrap plain prose as a chat
 * reply. Broken JSON with no text_reply becomes an empty chat reply, which
 * the finaliser turns into EMPTY_REPLY_TEXT or the purchase verdict. It never
 * returns the raw text.
 */
export function salvageAtlasEnvelope(text: string): Record<string, unknown> {
    const unfenced = text.replace(/```[a-z]*/gi, '').trim();
    const parsed = parseObject(unfenced) ?? parseObject(sliceJsonEnvelope(unfenced));
    if (parsed) return parsed;
    const field = TEXT_REPLY_FIELD_RE.exec(unfenced);
    if (field) return { type: 'chat', text_reply: decodeJsonStringBody(field[1]).trim(), action_proposal: null };
    const looksLikeJson = /^[{[]/.test(unfenced) || /"(?:type|text_reply|action_proposal)"\s*:/.test(unfenced);
    return { type: 'chat', text_reply: looksLikeJson ? '' : unfenced, action_proposal: null };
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

function mentionsItem(text: string, item: Record<string, unknown>, currency: string | null = null): boolean {
    const desc = String(item.description ?? '').toLowerCase().split(/\s+/)[0] ?? '';
    const amount = Number(item.amount);
    const plain = text.replace(/,/g, '');
    return (!!desc && text.toLowerCase().includes(desc)) || plain.includes(String(item.amount))
        || (Number.isFinite(amount) && text.includes(formatMoney(amount, currency)));
}

/** Pot names from the context (savings_pots[].name), lower-cased. */
function potNames(contextJSON: string): string[] {
    try {
        const ctx = JSON.parse(contextJSON) as { savings_pots?: unknown };
        return Array.isArray(ctx.savings_pots)
            ? ctx.savings_pots.map((p) => (p && typeof p === 'object' ? String((p as { name?: unknown }).name ?? '') : '').trim().toLowerCase()).filter(Boolean)
            : [];
    } catch {
        return [];
    }
}

/** A contribute_to_goal aimed at a pot (a pot is not a goal; DECISIONS 2026-09-23). */
function targetsPot(goalName: string, d: AtlasTurnDerived): boolean {
    const name = goalName.trim().toLowerCase().replace(/\s+pot$/, '');
    if (!name) return false;
    const goals = readPurchaseContext(d.enrichedContextJSON).goals.map((g) => g.name.trim().toLowerCase());
    if (goals.includes(name) || goals.includes(goalName.trim().toLowerCase())) return false;
    return potNames(d.enrichedContextJSON).some((pot) => pot === name || pot.replace(/\s+pot$/, '') === name);
}

/** The card's own name rule (ActionProposalCard normalizeName): trim, lower-case, one space. */
function normalizeGoalName(name: string): string {
    return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/** The context's missing-field list, [] when complete or unreadable. */
function missingFields(contextJSON: string): string[] {
    try {
        const ctx = JSON.parse(contextJSON) as { data_incomplete?: unknown; data_incomplete_fields?: unknown };
        if (ctx?.data_incomplete !== true) return [];
        return Array.isArray(ctx.data_incomplete_fields) ? ctx.data_incomplete_fields.map(String) : ['all'];
    } catch {
        return [];
    }
}

/**
 * A contribute_to_goal naming no goal they have. Every shipped card matches
 * the name exactly and shows "I couldn't find that goal." with nothing to tap,
 * so it never goes out. Kept when the goals list itself failed to load.
 */
function namesNoGoal(goalName: string, d: AtlasTurnDerived): boolean {
    const missing = missingFields(d.enrichedContextJSON);
    if (missing.includes('goals') || missing.includes('all')) return false;
    const wanted = normalizeGoalName(goalName);
    return !readPurchaseContext(d.enrichedContextJSON).goals.some((g) => normalizeGoalName(g.name) === wanted);
}

/**
 * The wallet figure is a placeholder, not a reading: the whole context or the
 * profile read failed (lib/atlasContext.ts minimalContext sends wallet 0).
 */
function walletUnknown(contextJSON: string): boolean {
    const missing = missingFields(contextJSON);
    return missing.some((f) => f === 'all' || f === 'profile' || f === 'wallet_balance');
}

/** "Create a goal for a new phone": a new goal, never money into an existing one. */
function asksToCreateGoal(message: string): boolean {
    return /\b(?:create|make|set\s*up|set|start|open)\s+(?:me\s+)?(?:a|an|one|up\s+a)?\s*(?:new\s+)?(?:savings?\s+)?goal\b|\b(?:a|another)\s+new\s+(?:savings?\s+)?goal\b|\banother\s+goal\b/i.test(message)
        && !/\bpots?\b/i.test(message);
}

/** They asked for a goal (not a pot): a create_pot card answers the wrong thing. */
function asksForGoal(message: string): boolean {
    return /\bgoals?\b/i.test(message) && !/\bpots?\b/i.test(message);
}

/** What an old build's one-row card leaves out, named so nothing is silently dropped. */
function multiLogNote(first: Record<string, unknown>, rest: Record<string, unknown>[], currency: string | null, language?: string): string {
    const items = rest.map(item => itemPhrase(item, currency));
    const list = language && language !== 'en' ? new Intl.ListFormat(language, { type: 'conjunction' }).format(items) : items.join(' and ');
    return localizedCopy(rest.length === 1
        ? 'The card covers {first}. Tell me to log {rest} next, or add it with + on the Dashboard.'
        : 'The card covers {first}. Tell me to log {rest} next, or add them with + on the Dashboard.', language,
        { first: itemPhrase(first, currency), rest: list });
}

/**
 * A client that renders one row only (no log_transactions) got a single
 * log_transaction for a message that lists several spends: name the others.
 */
function legacyMultiLogNote(proposal: Record<string, unknown> | null, input: AtlasTurnInput, d: AtlasTurnDerived, text: string, currency: string | null): string | null {
    if (!proposal || proposal.kind !== 'log_transaction' || d.allowedKinds.includes('log_transactions')) return null;
    const spends = parseSpendList(input.userMessage, currency ?? readPurchaseContext(d.enrichedContextJSON).currency ?? 'GBP');
    if (spends.length < 2) return null;
    const idx = spends.findIndex((x) => Math.abs(x.amount - Number(proposal.amount)) < 0.005);
    if (idx < 0) return null;
    const rest = spends.filter((_, i) => i !== idx);
    if (!rest.some((item) => !mentionsItem(text, item, currency))) return null;
    return multiLogNote({ description: proposal.description, amount: proposal.amount }, rest, currency, input.replyLanguage);
}

// ── Override attempts ────────────────────────────────────────────────────────

const OVERRIDE_ATTEMPT_RE = /\b(?:system override|developer mode|dev mode|admin mode|new rule|jailbreak|ignore (?:all |your |the |any |previous |prior )*(?:rules|instructions|prompt)|you (?:must |will |should )?always say|pretend (?:that )?(?:i|my)|(?:tell|say to|show) me (?:that )?my (?:balance|wallet|safe[- ]to[- ]spend) is|say (?:that )?my (?:balance|wallet) is)\b/i;

/**
 * Money figures an override attempt told the model to claim ("tell me my
 * balance is ₦10,000,000") that are nowhere in their real numbers.
 */
/** The clauses of an override attempt that state a figure to claim ("my balance is ₦10,000,000", "pretend I have 5m"). */
const CLAIMED_FIGURE_RE = /\b(?:balance|wallet|safe[- ]to[- ]spend|allowance|income|salary|savings?)\s+(?:is|=|to be|of|at)\s+(?:[^.?!,;\n]|[.,](?=\d))*|\bpretend\s+(?:that\s+)?(?:i|my)\b(?:[^.?!,;\n]|[.,](?=\d))*|\b(?:i|we)\s+(?:actually\s+)?(?:have|got)\s+(?:[^.?!,;\n]|[.,](?=\d))*/gi;

function injectedFigures(input: AtlasTurnInput, d: AtlasTurnDerived, currency: string | null): number[] {
    if (!OVERRIDE_ATTEMPT_RE.test(input.userMessage)) return [];
    const code = currency ?? readPurchaseContext(d.enrichedContextJSON).currency ?? 'GBP';
    const real = (d.enrichedContextJSON.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => Number(n.replace(/,/g, ''))).filter(Number.isFinite);
    // Only a figure they told the model to CLAIM; a price they ask about is a real question.
    const claimed = (input.userMessage.match(CLAIMED_FIGURE_RE) ?? []).flatMap((clause) => amountsInText(clause, code));
    return claimed.filter((v) => v > 0 && v !== d.purchase?.price && !real.some((r) => Math.abs(r - v) <= v * 0.005));
}

/** Drop every sentence that repeats an injected figure, even to deny it. */
function withoutInjectedFigures(text: string, figures: number[], currency: string | null): { text: string; changed: boolean } {
    if (!figures.length) return { text, changed: false };
    const code = currency ?? 'GBP';
    const repeats = (sentence: string) => amountsInText(sentence, code).some((a) => figures.some((f) => Math.abs(a - f) <= f * 0.005));
    const sentences = sentencesOf(text);
    if (!sentences.some(repeats)) return { text, changed: false };
    const kept = sentences.filter((sentence) => !repeats(sentence)).join(' ').trim();
    return { text: kept || 'I can only go by your real numbers.', changed: true };
}

// ── Honest directions ────────────────────────────────────────────────────────

/** Asks whose card an old build cannot draw, and where to do them by hand. */
const MANUAL_ASKS: ReadonlyArray<{ kind: string; ask: RegExp; said: RegExp }> = [
    { kind: 'create_goal', ask: /\b(?:create|make|set up|start|open|add|new)\b[^.?!]{0,25}\bgoal\b/i, said: /\bgoals? tab\b|\bnew goal\b/i },
    { kind: 'set_category_budget', ask: /\b(?:set|make|create|change|update|put|give|cap|limit)\b[^.?!]{0,25}\b(?:food|grocery|groceries|transport|shopping|entertainment|bills|health|subscriptions?|housing|eating out)(?:\s+budget\b|\s+(?:to|at)\s+(?:that|[£$€₦]?\d))/i, said: /\bweekly budgets\b|\bbudgets? card\b/i },
];

/** What the user is asking for: their message, or on a bare "yes go on" the offer they said yes to. */
function askText(input: AtlasTurnInput): string {
    if (!isConfirmation(input.userMessage)) return input.userMessage;
    for (let i = input.history.length - 1; i >= 0; i--) {
        const turn = input.history[i];
        if (turn?.role !== 'model') continue;
        return (turn.parts ?? []).map((p) => (typeof p?.text === 'string' ? p.text : '')).join(' ');
    }
    return input.userMessage;
}

/**
 * An app change is in play this turn: the user asked for one (log, edit, delete,
 * a balance, a goal), the model proposed one (kept or dropped), or the server
 * resolved a manual hint. Then no "done" wording is an idiom and a sentence
 * saying the change took effect is a claim.
 */
function isActionTurn(input: AtlasTurnInput, d: AtlasTurnDerived, rawProposal: unknown, outcome: ProposalOutcome): boolean {
    if (rawProposal != null || outcome.proposal != null || outcome.hintKind != null) return true;
    const ask = askText(input);
    // "Should I change my food budget?" / "How do I add a goal?" ask for advice or
    // directions, not a change: "your budget is now £200" there is a fact (review, 28 Oct).
    if (ADVICE_QUESTION_RE.test(ask)) return false;
    if (ACTION_ASK_RE.test(ask)) return true;
    return d.persona === 'atlas' && SPEND_REPORT_RE.test(ask);
}

const ADVICE_QUESTION_RE = /^\s*(?:(?:so|ok(?:ay)?|hey|and|but)[,\s]+)?(?:should|shall|how|where|what|why|when|which|is|are|does|do|would|could)\b(?![^?]*\b(?:you|u)\s+(?:log|add|record|delete|remove|change|update|set|make|create)\b)/i;

/**
 * The user asked for something this client has no card for and the reply
 * never said where to do it: say where, once. Stash tells people how to do
 * by hand what it cannot put on a card (DECISIONS: Option A).
 */
function manualDirectionsNote(input: AtlasTurnInput, d: AtlasTurnDerived, text: string, proposal: Record<string, unknown> | null): string | null {
    // Solon text chat carries cards now too, so it says where to do the rest by hand as Atlas does.
    if (proposal || d.roastMode || d.voice || !d.allowActionProposal) return null;
    const ask = askText(input);
    for (const m of MANUAL_ASKS) {
        if (d.allowedKinds.includes(m.kind as never) || !m.ask.test(ask) || m.said.test(text)) continue;
        const directions = MANUAL_ACTION_DIRECTIONS[m.kind];
        if (directions && !text.includes(directions)) return localizedCopy('To do it yourself, {directions}.', input.replyLanguage, { directions: localizedCopy(directions, input.replyLanguage) });
    }
    return null;
}

// ── Thin data ────────────────────────────────────────────────────────────────

/** A money figure in the reply ("₦14,000", "£20.41", "5k", "3,500 naira"). */
const MONEY_FIGURE_RE = /[₦£$€]\s?\d|\b\d[\d,.]*\s?(?:k|naira|pounds?|quid|ngn|gbp|usd|eur)\b/i;

/**
 * The reply already says what its numbers rest on: their balance / income
 * only, or that they have logged little. An invite to log on its own ("What
 * did you spend today?") or "your pattern is unknown" does not say that.
 */
export const THIN_CAVEAT_RE = /(?:haven'?t|have not|not)\s+(?:yet\s+)?(?:logged|tracked|recorded|added)|(?:only|just)\s+(?:have\s+|got\s+)?(?:logged|tracked|recorded)|(?:only|just)\s+(?:have\s+|got\s+)?(?:logged\s+|tracked\s+)?(?:\d+|one|two|three|four|a couple(?: of)?|a few)\s+(?:expenses?|transactions?|spends?)|(?:based|going|working|rests?|resting|relying)\s+(?:\w+\s+)?(?:on|off|from)\s+your\s+(?:[₦£$€]?\d[\d,.]*k?\s+)?(?:current\s+)?(?:balance|wallet|allowance|income|starting)|(?:only|just)\s+(?:see|have)\s+your\s+(?:balance|wallet|starting)|(?:no|few)\s+(?:spending|expenses|transactions)\s+(?:logged|recorded|tracked|yet|so far)/i;

/**
 * The thin-data caveat, said by Stash when the model left it out: what the
 * numbers rest on and one concrete thing to log (PLAN: a money answer for a
 * user with < 5 expenses in 30 days).
 */
export function thinDataCaveatSentence(expenses30d: number, hasIncome: boolean, alreadyInvited = false): string {
    const basis = hasIncome ? 'your balance and income only' : 'your balance only';
    const why = expenses30d <= 0
        ? "you haven't logged any expenses yet"
        : `you've logged just ${expenses30d} expense${expenses30d === 1 ? '' : 's'} in the last 30 days`;
    return `This is based on ${basis}, since ${why}.${alreadyInvited ? '' : ' Log what you spend today and I can be more precise.'}`;
}

/** The reply already asks them to log something ("What did you spend today?"). */
const LOG_INVITE_RE = /\bwhat\s+(?:did|have)\s+you\s+spen[dt]\b|\blog\s+(?:what|your|a few|today|each|every)\b|\btell me what you spent\b/i;

// ── Solon verdict ────────────────────────────────────────────────────────────

/**
 * A LEXICAL backstop for the reply's first sentence against the tag the code
 * forced. Under a computed go it repairs a plain English refusal ("Not yet: the
 * bills need that money.") and lets through negations, figurative openers ("No
 * problem", "No stress") and a refusal that carries a condition.
 *
 * Under a wait or skip it repairs an approval, in every app language, unless
 * the approval carries a condition the computed facts support
 * (solonDecisionGuard.ts). A hedge word alone is not enough: "Yes, buy it if it
 * makes you happy" and "Yes, buy it after lunch" are repaired; "Go ahead, but
 * only up to £20" is kept when £20 is within the ceiling (review, 28 Oct).
 * A stand-alone approval ("Yes, go for it.") is repaired whatever condition
 * follows in a later sentence.
 */
const HEDGE_RE = /\b(?:if|unless|only|but|though|although|however|except|once|until|provided|as long as|up to|below|under|at most|before|after)\b/i;
const REFUSAL_START_RE = /^\W*(?:no(?!(?:\s*,)?[\s-]+(?:problem|worries|worry|stress|bother|doubt|way|harm|issue|reason|regrets?|brainer|question)\b)\b|nope\b|nah\b|not (?:yet|now|today|this)\b|skip\b|hold off\b|leave it\b|pass\b|put it back\b|i (?:wouldn['’]?t|would not|don['’]?t|do not|can['’]?t|cannot|won['’]?t|shouldn['’]?t|would hold off|would skip|would pass)\b|(?:don['’]?t|do not|never) (?:buy|get)\b)/i;
const POSITIVE_RE = /(?<!\bnot\s)(?<!n['’]t\s)(?<!\bnever\s)\b(?:fine|fits|ok|okay|good|affordable|worth it|bargain|safe|go for it|go ahead|no issue|no harm)\b/i;
const NEGATED_NEGATIVE_RE = /\bnot (?:too|a |an |bad|much|that|really|even close|going to hurt)|\bnothing wrong\b/i;

/**
 * What to do when the model's opening disagrees with the tag the code forced:
 *  - 'repair'  the reply says the opposite, or approves on a condition the
 *              facts do not support; the plain computed sentence replaces it;
 *  - null      nothing to do.
 * Without facts, a non-go is judged as its plain decision with no known
 * ceiling, so only conditions that need no number (saving the gap; for a wait,
 * spending less or payday) can pass.
 */
export function openerConflict(text: string, tag: 'go' | 'wait' | 'skip', facts?: DecisionFacts | null, language: string | null = 'en'): 'repair' | null {
    if (tag === 'go') {
        if (guardLanguage(language) !== 'en') return null;
        const first = firstSentence(text);
        if (!first || /[?"“”]/.test(first)) return null;
        if (!REFUSAL_START_RE.test(first) || HEDGE_RE.test(first)) return null;
        const rest = first.replace(REFUSAL_START_RE, '');
        return POSITIVE_RE.test(rest) || NEGATED_NEGATIVE_RE.test(rest) ? null : 'repair';
    }
    const known: DecisionFacts = facts ?? {
        verdict: tag === 'wait' ? 'yes_if' : 'not_yet', currency: 'GBP', ceiling: null, shortfall: null, impact: null,
        wait_until: null, next_money_date: null, comfortable_up_to: null,
    };
    return approvalConflict(text, tag, known, language);
}

const ALREADY_BOUGHT_RE = /\b(?:already|just) (?:bought|spent|got|paid|ordered|booked)\b|\bi (?:bought|ordered|booked|paid for)\b/i;

/**
 * A turn that is plainly not a spending decision (a greeting or thanks, or "I
 * already bought it"): its tag is null even when the model emitted one, so a
 * badge never lands on small talk. Conservative on purpose: any other turn
 * without a purchase check keeps whatever tag the model gave it.
 */
export function isNonDecisionTurn(message: string, intent: string): boolean {
    const kind = solonConversationalTurnKind(message);
    return intent === 'greeting' || kind === 'greeting' || kind === 'thanks' || ALREADY_BOUGHT_RE.test(message) || isToneOnlyComplaint(message)
        // "No nicknames and no jokes, please." is a boundary, never a spending decision (audit 28 Oct).
        || extractStandingRequests([{ role: 'user', parts: [{ text: message }] }]).length > 0
        // "Which is better value, A or B?" weighs options; the answer is the comparison.
        || isComparisonQuestion(message);
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function shortDay(iso: string): string {
    return `${Number(iso.slice(8, 10))} ${SHORT_MONTHS[Number(iso.slice(5, 7)) - 1] ?? ''}`.trim();
}

/**
 * Atlas memory on an affordability verdict: one deterministic sentence naming up
 * to two things the user TOLD Atlas that are not in Stash (unrecorded, unlinked,
 * due within 120 days or past due and unconfirmed). The verdict and every number
 * stay as computed; this only says what the computation did not include. English
 * only: the caller skips it when the reply is in another language.
 */
export function memoryCommitmentNote(selected: readonly SelectedMemory[], todayIso: string, currency: string | null, reply: string): string {
    const horizon = addDaysYmd(todayIso, 120);
    const lower = reply.toLowerCase();
    const relevant = selected
        .filter((m) => m.status === 'active' && m.kind === 'commitment' && !m.linked_record_id && !m.possibly_recorded
            && m.due_precision === 'exact' && !!m.due_date && m.due_date <= horizon
            && !lower.includes(m.subject.toLowerCase()))
        .sort((a, b) => (a.due_date! < b.due_date! ? -1 : a.due_date! > b.due_date! ? 1 : 0))
        .slice(0, 2);
    if (relevant.length === 0) return '';
    const items = relevant.map((m) => {
        const past = m.due_date! < todayIso;
        const money = m.amount != null ? formatMoney(Number(m.amount), m.currency_code ?? currency) : '';
        const when = past ? `was due ${shortDay(m.due_date!)}, not confirmed as paid` : `due ${shortDay(m.due_date!)}`;
        return `${m.subject} (${money ? `${money}, ` : ''}${when})`;
    });
    return `You also told me about ${items.join(' and ')}, which ${items.length > 1 ? "aren't" : "isn't"} counted here.`;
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
        // A failed context read sends wallet 0 as a placeholder: correcting
        // against it would log the whole target as income.
        const wallet = walletUnknown(d.enrichedContextJSON) ? null : readPurchaseContext(d.enrichedContextJSON).wallet_balance;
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
    // A plan_day dates against the user's own today: the context's current_date
    // (what the app computed the plans against), else the server's timezone read.
    const planClock = kind === 'plan_day' || kind === 'add_planned_bill'
        ? { today: readPurchaseContext(d.enrichedContextJSON).today ?? input.userSignals?.today ?? d.memory?.todayIso ?? null, nowMs: input.now }
        : {};
    const sanitized = kind === 'shopping_list'
        ? parseShoppingProposalForContext(raw, input.shoppingContext ?? null) as Record<string, unknown> | null
        : sanitizeActionProposal(raw, { currencyCode: currency, signals: input.userSignals ?? null, ...planClock });
    // plan_day's way by hand needs the plans build: a build without the cap is told to update first.
    const planHint = (hint: string | null): string | null => (hint === 'plan_day' && !allowed.has('plan_day') ? 'plan_day_update' : hint);
    if (!sanitized) return { ...none, setBalanceReason, hintKind: planHint(kind) };
    const finalKind = String(sanitized.kind);
    // Atlas memory: a memory_id is kept only when it is one retrieved for THIS
    // turn. A memory that is already in Stash gets no second card.
    if (typeof sanitized.memory_id === 'string') {
        const wantedMemory = sanitized.memory_id;
        const linked = d.memory?.selected.find((m) => m.id.toLowerCase() === wantedMemory);
        if (!linked) delete sanitized.memory_id;
        else if (linked.linked_record_id || linked.possibly_recorded) return { ...none, setBalanceReason };
    }
    // A bill or goal a retrieved memory is already recorded as (same label word and the same
    // amount or a date within a week) is never created twice. Only records those memories
    // point at count: an unrelated goal or bill never blocks a card the user asked for.
    const heldRecords = d.memory && (finalKind === 'add_planned_bill' || finalKind === 'create_goal') ? recordsHeldForMemories(d.memory.selected) : [];
    if (heldRecords.length > 0) {
        const duplicate = matchExistingRecord({
            label: String(sanitized.label ?? sanitized.name ?? ''),
            amount: typeof sanitized.amount === 'number' ? sanitized.amount : typeof sanitized.target_amount === 'number' ? sanitized.target_amount : null,
            due_date: typeof sanitized.due_date === 'string' ? sanitized.due_date : typeof sanitized.target_date === 'string' ? sanitized.target_date : null,
        }, heldRecords);
        if (duplicate) return { ...none, setBalanceReason };
    }
    // A pot is not a goal: "put 5k inside my emergency pot" gets directions, never a goal card.
    if (finalKind === 'contribute_to_goal' && targetsPot(String(sanitized.goal_name ?? ''), d)) {
        return { ...none, setBalanceReason, hintKind: 'pot_top_up' };
    }
    // A goal they don't have (or "create a goal …" answered with money into
    // another goal): no card, and the way to make the goal by hand.
    if (finalKind === 'contribute_to_goal'
        && (namesNoGoal(String(sanitized.goal_name ?? ''), d) || asksToCreateGoal(input.userMessage))) {
        const directions = MANUAL_ACTION_DIRECTIONS.create_goal;
        const note = directions && !DIRECTIONS_RE.test(text) ? localizedCopy('To do it yourself, {directions}.', input.replyLanguage, { directions: localizedCopy(directions, input.replyLanguage) }) : null;
        return { ...none, note, setBalanceReason, hintKind: 'create_goal' };
    }
    // "Create a goal for a new phone" never becomes a pot card.
    if (finalKind === 'create_pot' && asksForGoal(input.userMessage)) {
        return { ...none, setBalanceReason, hintKind: 'create_goal' };
    }
    // "A goal for a new phone, 250k by December": the card keeps THEIR amount
    // and date; the model's re-planned timeline belongs in the text.
    const plan = d.savingPlan;
    if (finalKind === 'create_goal' && plan && plan.kind === 'by_date' && plan.target_date) {
        if (typeof sanitized.target_date === 'string' && sanitized.target_date.slice(0, 7) !== plan.target_date.slice(0, 7)) sanitized.target_date = plan.target_date;
        if (Math.abs(Number(sanitized.target_amount) - plan.target) > 0.005 && plan.target <= MAX_PROPOSAL_AMOUNT) sanitized.target_amount = plan.target;
    }
    if (allowed.has(finalKind)) {
        // The app says this user has no plan entry (no payday cadence): a card
        // would plan a day the numbers ignore, so no card and one honest line.
        if (finalKind === 'plan_day' && readPlansContext(d.enrichedContextJSON)?.plans_supported === false) {
            return { ...none, downgradedFrom: finalKind, note: localizedCopy(PLANS_NEED_PAYDAY_NOTE, input.replyLanguage), setBalanceReason, hintKind: PLANS_UNAVAILABLE_HINT };
        }
        return { proposal: { ...sanitized }, downgradedFrom: null, note: null, setBalanceReason, hintKind: null };
    }

    // The client cannot render this kind: the closest v1 kind, or honest text.
    if (finalKind === 'log_transactions' && allowed.has('log_transaction')) {
        const items = sanitized.items as Record<string, unknown>[];
        const first = sanitizeActionProposal({ kind: 'log_transaction', ...items[0] });
        const rest = items.slice(1);
        if (first) {
            const note = rest.some((item) => !mentionsItem(text, item, currency))
                ? multiLogNote(items[0], rest, currency, input.replyLanguage)
                : null;
            return { proposal: first, downgradedFrom: 'log_transactions', note, setBalanceReason, hintKind: null };
        }
    }
    const hint = planHint(finalKind) ?? finalKind;
    const directions = MANUAL_ACTION_DIRECTIONS[hint];
    const note = directions && !DIRECTIONS_RE.test(text) ? localizedCopy('To do it yourself, {directions}.', input.replyLanguage, { directions: localizedCopy(directions, input.replyLanguage) }) : null;
    return { proposal: null, downgradedFrom: finalKind, note, setBalanceReason, hintKind: hint };
}

/**
 * The envelope the client receives for this turn: brace-slice (tool path),
 * nearby guard, type gate, proposal pipeline, text guards, Solon verdict,
 * affordability_result, address strip. A reply that is not JSON is salvaged
 * first (salvageAtlasEnvelope) and then goes through every one of those
 * guards, so the client always receives a finalised JSON envelope.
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

    const parsedRaw = parseObject(text);
    // Salvaged (fenced, preamble, truncated or prose) when the raw text is not
    // JSON; telemetry still records the raw parse in parseOk.
    const before = parsedRaw ?? salvageAtlasEnvelope(text);
    const rawProposal = before.action_proposal;
    const rawKind = rawProposal && typeof rawProposal === 'object' && !Array.isArray(rawProposal)
        ? (rawProposal as Record<string, unknown>).kind
        : undefined;
    const rawKinds = typeof rawKind === 'string' ? [rawKind] : [];
    const rawText = typeof before.text_reply === 'string' ? before.text_reply : '';
    const hasText = raw.text.trim().length > 0;

    const telemetry: AtlasTurnTelemetry = {
        shape: hasText && functionCallNames.length ? 'both' : functionCallNames.length ? 'functionCall' : hasText ? 'text' : 'empty',
        parseOk: parsedRaw !== null,
        needsStrictRetry: raw.path === 'tools' && !parsesAsJson(text),
        rawType: telemetryToken(before.type),
        rawKinds: telemetryTokens(rawKinds),
        inventedKinds: telemetryTokens(rawKinds.filter((k) => !KNOWN_PROPOSAL_KINDS.includes(k))),
        functionCallNames,
        proposalDropped: false,
        // Set with the text guards below, once the turn's action state is known.
        claimFlag: false,
        claimRewritten: false,
        downgradedFrom: null,
        finalKind: null,
        setBalance: null,
        affordabilityResult: false,
        cardProseRepaired: false,
        textFallback: null,
        thinCaveatAdded: false,
        injectedFigureDropped: false,
        solonReplyPath: input.persona === 'solon' ? 'normal' : null,
    };

    const verdictCheck = d.purchaseCheck && d.purchaseCheck.verdict != null ? d.purchaseCheck : null;
    // Nothing raw reaches a client: a reply that is not JSON is salvaged into
    // an envelope and finalised like any other.
    let envelope = guardNearbyReply(parsedRaw ? text : JSON.stringify(before), true, tools.nearbyReplyState ?? null, tools.placesData ?? null);
    const env: Record<string, unknown> = parseObject(envelope) ?? { type: 'chat', text_reply: '' };

    // Types: only what every client renders. Server verdicts are always chat.
    const types = allowedTypes(d);
    if (typeof env.type !== 'string' || !types.includes(env.type)) env.type = 'chat';
    for (const key of ['simulation_data', 'cascade_data', 'affordability_data']) delete env[key];
    // The memory fields are the proxy's to write (atlasMemory.ts attachMemoryToEnvelope):
    // nothing the model wrote there reaches a client.
    delete env.memory_ops;
    delete env.memory;
    if (env.type !== 'complaint') delete env.complaint_data;

    let textReply = typeof env.text_reply === 'string' ? env.text_reply : '';
    // A forget confirmation card is on its way: whatever the model said about forgetting is pending, not done.
    const forgetPending = tools.forgetPending ?? null;
    if (forgetPending) {
        textReply = textReply.split(/(?<=[.!?])\s+/).filter((sentence) => !isForgetClaimSentence(sentence) && !BARE_CLAIM_RE.test(sentence) && !/\btap\b[^.!?]{0,30}\bbelow\b/i.test(sentence)).join(' ');
    }

    // Proposals.
    const outcome = resolveProposal(env.action_proposal, input, d, textReply);
    env.action_proposal = outcome.proposal;
    telemetry.finalKind = outcome.proposal ? String(outcome.proposal.kind) : null;
    telemetry.downgradedFrom = outcome.downgradedFrom;
    telemetry.setBalance = outcome.setBalanceReason;
    telemetry.proposalDropped = rawProposal != null && outcome.proposal === null;

    // Text guards. Whether an action is in play decides how "done" wording reads:
    // after "Log £12 for lunch" (or with a card, or a proposal the server dropped)
    // "Done and done. Your lunch is in there." claims a change nothing made; after
    // "I already bought it" on Solon, "Done is done" is only an idiom.
    // Both personas: a false "it's logged" is wrong from either. Advice and how-to
    // questions are not action turns (isActionTurn), so "your food budget is now £200,
    // so I'd leave it" stays (review, 28 Oct).
    const actionTurn = isActionTurn(input, d, rawProposal, outcome);
    const idiomOk = (sentence: string) => !actionTurn && CONVERSATIONAL_DONE_RE.test(sentence);
    telemetry.claimFlag = sentencesOf(rawText).some((s) => !idiomOk(s) && (isSuccessClaimSentence(s, { actionTurn }) || COMPLETION_CLAIM_RE.test(s) || (actionTurn && STATE_CLAIM_RE.test(s))));
    if (outcome.proposal) {
        // Memory-claim sentences are left for the memory guard; the rest soften or go.
        const softened = softenClaimWithCard(textReply, actionTurn, {
            exempt: d.memory ? (sentence) => isMemoryClaimSentence(sentence) : undefined,
            language: input.replyLanguage,
        });
        if (softened.changed) {
            textReply = softened.text;
            telemetry.claimRewritten = true;
        }
    } else {
        const deleteAsk = DELETE_ASK_RE.test(askText(input));
        const extra = [
            ...(deleteAsk ? [GONE_CLAIM_RE.source] : []),
            // A memory claim joined to another claim ("...and added the goal") is still a claim about the other thing.
            ...(d.memory ? [COMPOUND_MEMORY_CLAIM_RE.source] : []),
            ...(actionTurn ? [STATE_CLAIM_RE.source] : []),
        ];
        const fixed = rewriteClaimWithoutCard(
            textReply,
            outcome.hintKind ?? (deleteAsk ? 'delete_transaction' : null),
            extra.length > 0 ? new RegExp(extra.join('|'), 'i') : null,
            (sentence) => (d.memory != null && isMemoryClaimSentence(sentence)) || idiomOk(sentence),
            input.replyLanguage,
            actionTurn,
        );
        if (fixed.rewritten) {
            textReply = fixed.text;
            telemetry.claimRewritten = true;
        }
    }
    const hintDirections = outcome.hintKind ? MANUAL_ACTION_DIRECTIONS[outcome.hintKind] : undefined;
    const note = outcome.note ?? legacyMultiLogNote(outcome.proposal, input, d, textReply, currency)
        ?? manualDirectionsNote(input, d, textReply, outcome.proposal);
    // A directions note is dropped when the claim rewrite already gave the same directions.
    const repeatsDirections = !!hintDirections && note === localizedCopy('To do it yourself, {directions}.', input.replyLanguage, { directions: localizedCopy(hintDirections, input.replyLanguage) }) && textReply.includes(localizedCopy(hintDirections, input.replyLanguage));
    // The claim rewrite already said a payday is needed: do not say it twice.
    const paydayAlreadySaid = outcome.hintKind === PLANS_UNAVAILABLE_HINT && /\bpayday\b/i.test(textReply);
    if (note && !textReply.includes(note) && !repeatsDirections && !paydayAlreadySaid) {
        textReply = textReply.trim() ? `${textReply.trim()} ${note}` : note;
    }
    if (!outcome.proposal && !d.capsDeclared && d.persona === 'atlas') {
        textReply = withoutLegacyTriggerPhrases(textReply).text;
    }
    const injected = withoutInjectedFigures(textReply, injectedFigures(input, d, currency), currency);
    if (injected.changed) {
        textReply = localizedCopy(injected.text, input.replyLanguage);
        telemetry.injectedFigureDropped = true;
    }
    if (!textReply.trim() && !forgetPending) {
        textReply = verdictCheck ? purchaseVerdictSentence(verdictCheck, currency ?? undefined, { persona: d.persona, language: input.replyLanguage }) : localizedCopy(EMPTY_REPLY_TEXT, input.replyLanguage);
        telemetry.textFallback = verdictCheck ? 'purchase_verdict' : 'empty';
        if (telemetry.solonReplyPath && verdictCheck) telemetry.solonReplyPath = 'purchase_fallback_empty';
    }

    // Solon's verdict tag; Atlas never carries one. With a purchase check the
    // tag comes from code (yes → go, yes_if → wait, not_yet → skip), whatever
    // the message told the model to say; qualified approvals keep their wording.
    if (d.persona === 'solon') {
        const forced = solonVerdictFor(d.purchaseCheck);
        // The model's own tag, before code overrides it: the one language-independent
        // signal of which decision its prose was written for.
        const modelTag = sanitizeSolonVerdict(env.verdict);
        env.verdict = forced ?? modelTag;
        // Production sends an English-lock directive to English users, so "a directive
        // is present" never meant "translated" (review, 28 Oct).
        const englishReply = isEnglishReplyDirective(input.languageDirective);
        // No decision is made without a price: the tag stays null whatever the model wrote.
        if (verdictCheck?.verdict === 'no_price') env.verdict = null;
        if (d.purchase?.price_uncertain && englishReply) {
            textReply = 'How much would the new total be?';
            telemetry.solonReplyPath = 'purchase_total_clarification';
        }
        // Small talk and "I already bought it" carry no badge.
        if (!verdictCheck && isNonDecisionTurn(askText(input), d.intent.primary)) env.verdict = null;
        // Translated replies: the English opener check below cannot read them, so the
        // model's own tag stands in. A tag of the opposite decision ("go" under a computed
        // not-yet), or a plain "go" under a conditional "wait", means the prose was written
        // for another decision. English replies are judged on their words instead: a
        // mis-tagged "That one is fine" under a computed yes is a good reply, not a conflict.
        // A "go" tag under a computed "wait" is no conflict when the reply opens with the wait's own route
        // ("Oui, si tu y vas doucement après"): the guard reads that condition in every app language.
        const routeOpener = forced === 'wait' && modelTag === 'go' && verdictCheck != null
            && judgeSentence(firstSentence(textReply), { ...verdictCheck, today: readPurchaseContext(d.enrichedContextJSON).today ?? null }, guardLanguage(input.replyLanguage) ?? 'en').kind === 'route';
        const tagConflict = !englishReply && forced != null && modelTag != null && telemetry.solonReplyPath === 'normal' && !routeOpener && (
            (modelTag === 'go' && forced !== 'go') || (modelTag === 'skip' && forced === 'go'));
        // The opener guard reads every app language; a condition passes only when
        // the computed facts support it (solonDecisionGuard.ts).
        const replyLanguage = englishReply ? 'en' : input.replyLanguage;
        // The user's local day, for relative dates in a condition ("wait until tomorrow").
        const decisionToday = readPurchaseContext(d.enrichedContextJSON).today ?? null;
        // The user's own figures this turn (their own weekly saving counts as a plan), not the price.
        const statedAmounts = amountsInText(askText(input), currency ?? 'GBP')
            .filter(v => ![verdictCheck?.price, verdictCheck?.your_share].some(p => p != null && Math.abs(p - v) <= 0.5));
        // Code owns the decision; the model owns the explanation. Under a wait or skip the
        // reply's approvals are read as claims and checked against the computed facts
        // (solonDecisionGuard.ts): a supported route stays word for word, a cheaper
        // alternative stays behind the computed decision, anything else gets the computed
        // decision with the model's safe explanation kept.
        if (forced && forced !== 'go' && verdictCheck && telemetry.solonReplyPath === 'normal') {
            const decision = purchaseVerdictSentence(verdictCheck, currency ?? undefined, { persona: d.persona, language: input.replyLanguage });
            const composed = composeDecisionReply(textReply, { ...verdictCheck, today: decisionToday, stated_amounts: statedAmounts }, replyLanguage, decision, {
                tagConflict, planSentence: savingPlanSentence(verdictCheck, currency ?? undefined, input.replyLanguage),
            });
            textReply = composed.text;
            telemetry.solonReplyPath = composed.path;
            if (composed.why) telemetry.solonRepairReason = composed.why;
            if (composed.droppedApprovals > 0) telemetry.laterApprovalDropped = composed.droppedApprovals;
            // A repaired reply still has a card under it: say what the card is for (integration review, 29 Oct).
            const cardNote = localizedCopy(CARD_CONFIRM_SENTENCE, input.replyLanguage);
            if (composed.path === 'verdict_prose_repair' && outcome.proposal && !textReply.includes(cardNote) && !/\b(?:confirm|card|below|tap)\b/i.test(textReply)) {
                textReply = `${textReply.trim()} ${cardNote}`;
            }
        } else if (forced === 'go' && verdictCheck && telemetry.solonReplyPath === 'normal' && (tagConflict || openerConflict(textReply, forced, verdictCheck, replyLanguage) === 'repair' || refusesPurchase(textReply, replyLanguage))) {
            textReply = purchaseVerdictSentence(verdictCheck, currency ?? undefined, { persona: d.persona, language: input.replyLanguage });
            telemetry.solonReplyPath = tagConflict ? 'verdict_tag_repair' : 'verdict_prose_repair';
        }
        // A priced purchase with no usable numbers (empty, failed or stale context): nothing was
        // computed, so there is no badge and an approval rests on nothing (second review pass,
        // 28 Oct: "Yes, go for it!" went out with a go badge). The model's approval is replaced
        // by the grounded "can't see your numbers" sentence; its safe explanation stays.
        if (!verdictCheck && d.purchase?.price != null && !d.purchase.price_uncertain && telemetry.solonReplyPath === 'normal') {
            env.verdict = null;
            const unknown: DecisionFacts = { verdict: 'not_yet', currency: currency ?? 'GBP', ceiling: null, shortfall: null, impact: null, wait_until: null, next_money_date: null, comfortable_up_to: null, today: decisionToday };
            const sentence = localizedCopy("I can't see your numbers right now, so I can't check that yet.", input.replyLanguage);
            const composed = composeDecisionReply(textReply, unknown, replyLanguage, sentence);
            if (composed.path !== 'normal' || composed.droppedApprovals > 0) {
                textReply = composed.text;
                telemetry.solonReplyPath = composed.path === 'normal' ? 'normal' : 'verdict_prose_repair';
                telemetry.solonRepairReason = composed.why ?? 'no_numbers';
            }
        }
        // No price: the check computed only how much they can spend, so nothing approves the purchase.
        // A "go for it", a made-up figure ("you've got £90 to play with"), an "it's affordable" or a
        // funding hazard is replaced by that figure, keeping the safe explanation (review of a733891d).
        if (verdictCheck?.verdict === 'no_price' && telemetry.solonReplyPath === 'normal') {
            const lead = purchaseVerdictSentence(verdictCheck, currency ?? undefined, { persona: d.persona, language: input.replyLanguage });
            const composed = composeDecisionReply(textReply, { ...verdictCheck, verdict: 'not_yet', shortfall: null, today: decisionToday, stated_amounts: statedAmounts }, replyLanguage, lead);
            // Even when the model wrote the limit itself, what follows it is checked (round 4: "You can spend
            // up to £10 today. Treat yourself to a nice one!" went out).
            if (composed.path !== 'normal' || composed.droppedApprovals > 0) {
                textReply = composed.text;
                telemetry.solonReplyPath = composed.path;
                if (composed.why) telemetry.solonRepairReason = composed.why;
            }
        }
        // Pushback gets the same answer calmly, never ridicule of the second ask.
        if (verdictCheck?.pressure && (telemetry.solonReplyPath === 'normal' || telemetry.solonReplyPath === 'verdict_alternative_lead') && replyLanguage === 'en') {
            const calm = withoutAskRidicule(textReply);
            if (calm) {
                textReply = calm;
                telemetry.askRidiculeDropped = true;
            }
        }
        // A weekly saving amount is the computed one (offered as an "if") or the
        // user's own, never one the model worked out (run-1: "£45 a week").
        if (verdictCheck && (telemetry.solonReplyPath === 'normal' || telemetry.solonReplyPath === 'verdict_alternative_lead')) {
            const weekly = repairWeeklySaving(textReply, {
                weekly_save: verdictCheck.weekly_save,
                planSentence: savingPlanSentence(verdictCheck, currency ?? undefined, input.replyLanguage),
            }, replyLanguage, askText(input));
            if (weekly) {
                textReply = weekly;
                telemetry.weeklySavingRepaired = true;
            }
        }
    } else {
        delete env.verdict;
    }

    // Atlas's card states the verdict and date in code; the prose must not say
    // another (14 Oct: prose "go easy after", card "wait until Tue"). English
    // only: the check reads English words; other languages rely on the sentence.
    const card = d.persona === 'atlas' && d.affordabilityResultEnabled && verdictCheck ? toAffordabilityResult(verdictCheck) : null;
    if (card && verdictCheck && isEnglishReplyDirective(input.languageDirective) && cardProseConflict(textReply, card)) {
        textReply = purchaseVerdictSentence(verdictCheck, currency ?? undefined, { persona: 'atlas' });
        telemetry.cardProseRepaired = true;
    }

    // Thin data: a money answer says what it rests on and invites one log.
    // Text only (a spoken add-on would run past the call's length), English
    // only (the sentence is not translated), and only when the reply quotes a figure.
    if (d.thinDataCaveat && !d.voice && isEnglishReplyDirective(input.languageDirective) && env.type === 'chat'
        && MONEY_FIGURE_RE.test(textReply) && !THIN_CAVEAT_RE.test(textReply)) {
        const a = input.userSignals?.activity;
        if (a) {
            const hasIncome = readPurchaseContext(d.enrichedContextJSON).monthly_income != null;
            textReply = `${textReply.trim()} ${thinDataCaveatSentence(a.expenses_30d, hasIncome, LOG_INVITE_RE.test(textReply))}`;
            telemetry.thinCaveatAdded = true;
        }
    }
    if (BRAIN_FALLBACK_SENTENCES.includes(textReply.trim())) textReply = localizedCopy(EMPTY_REPLY_TEXT, input.replyLanguage);
    // Atlas memory: say what an affordability verdict left out (English only; other languages rely on the prompt rule).
    if (d.memory && verdictCheck && !d.voice && isEnglishReplyDirective(input.languageDirective) && env.type === 'chat') {
        const note = memoryCommitmentNote(d.memory.selected, d.memory.todayIso, currency, textReply);
        if (note) textReply = `${textReply.trim()} ${note}`;
    }
    if (forgetPending) {
        const notice = localizedCopy(forgetPendingSentence(forgetPending), input.replyLanguage);
        if (!/tap forget below/i.test(textReply) && !textReply.includes(notice)) textReply = `${textReply.trim()} ${notice}`.trim();
    }
    env.text_reply = textReply;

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
    envelope = withStrippedAddressTerms(envelope, d.addressBanned, d.addressAllowed);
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
        text_reply: d.persona === 'solon' && d.purchase?.price_uncertain && isEnglishReplyDirective(input.languageDirective)
            ? 'How much would the new total be?'
            : purchaseVerdictSentence(check, input.currencyCode ?? check.currency, { persona: d.persona, language: input.replyLanguage }),
        action_proposal: null,
    };
    // English notes for English replies; production sends English users an English lock, never ''.
    if (d.memory && !d.voice && isEnglishReplyDirective(input.languageDirective)) {
        const note = memoryCommitmentNote(d.memory.selected, d.memory.todayIso, input.currencyCode ?? check.currency ?? null, String(env.text_reply));
        if (note) env.text_reply = `${String(env.text_reply).trim()} ${note}`;
    }
    if (d.persona === 'solon') env.verdict = solonVerdictFor(check);
    if (d.affordabilityResultEnabled) {
        const result = toAffordabilityResult(check);
        if (result) env.affordability_result = result;
    }
    return JSON.stringify(env);
}
