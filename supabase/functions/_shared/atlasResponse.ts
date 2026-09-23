// supabase/functions/_shared/atlasResponse.ts
// Everything that happens to an atlas_chat reply between the model and the
// client, as pure functions: the brace-slice repair, the nearby guard, the
// action_proposal and verdict validation, and the address strip. Moved out of
// gemini-proxy/index.ts unchanged so the eval harness grades the envelope a
// real client receives, not the model's raw text.

import { parseShoppingProposal, parseShoppingProposalForContext, type ShoppingContextResolution } from './shoppingPlan.ts';
import { guardNearbyReply, type NearbyReplyState } from './nearbyReplyGuard.ts';
import { withStrippedAddressTerms } from './replyAddressStrip.ts';
import { deriveAtlasTurn, type AtlasTurnInput } from './atlasPrompt.ts';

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

/** The kinds sanitizeActionProposal understands; anything else is dropped. */
export const V1_PROPOSAL_KINDS = [
    'log_transaction', 'update_budget', 'create_goal', 'create_pot', 'contribute_to_goal', 'shopping_list',
] as const;

function proposalString(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 80) return null;
    return trimmed;
}

function proposalAmount(value: unknown): number | null {
    const n = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
    if (!Number.isFinite(n) || n <= 0 || n > MAX_PROPOSAL_AMOUNT) return null;
    return n;
}

export function sanitizeActionProposal(raw: unknown): Record<string, unknown> | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const p = raw as Record<string, unknown>;

    switch (p.kind) {
        case 'shopping_list': { const proposal = parseShoppingProposal(raw); return proposal ? { ...proposal } : null; }
        case 'log_transaction': {
            const amount = proposalAmount(p.amount);
            const description = proposalString(p.description);
            if (amount === null || !description) return null;
            const category = typeof p.category === 'string' && CANONICAL_CATEGORIES.includes(p.category)
                ? p.category
                : 'Other';
            return {
                kind: 'log_transaction',
                amount,
                type: p.type === 'income' ? 'income' : 'expense',
                description,
                category,
            };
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
            if (date != null && (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
                !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) return null;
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
        default:
            return null;
    }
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
 * Normalise the atlas_chat envelope in place: action_proposal (Solon and roast
 * turns always get null) and Solon's verdict (Atlas turns never carry one). A
 * malformed envelope is returned untouched — the client's existing salvage
 * path already handles that.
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

// ── Finalisation ─────────────────────────────────────────────────────────────

/**
 * The model's final answer for the turn. The handler builds it from the SDK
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

/** Facts about the reply BEFORE the sanitisers touched it. */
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
    /** rawKinds the sanitiser does not know (e.g. update_wallet_balance). */
    inventedKinds: string[];
    functionCallNames: string[];
    /** The model wrote a proposal and the client receives none. */
    proposalDropped: boolean;
    /** text_reply claims a change was already made ("I've set…", "done"). */
    claimFlag: boolean;
}

/**
 * "I've done it" wording in a reply. Same pattern as the eval's false_claim
 * check (design/eval-cases.json regex_library.false_claim).
 */
export const COMPLETION_CLAIM_RE = /\b(?:i'?ve|i have|i just|i went ahead and|i'?ll go ahead and)\s+(?:deleted|removed|updated|changed|created|added(?!\s+up)|logged|saved|recorded|corrected|adjusted|edited|moved|transferred|topped up|cleared|set(?!\s+(?:out|aside))|put(?!\s+together))\b|\b(?:has|have|is|was|were)\s+(?:now\s+)?been\s+(?:deleted|removed|updated|changed|created|added|logged|saved|recorded|corrected|adjusted|edited|moved|set)\b|\b(?:all done|logged it|done and dusted)\b|^\s*done\b/im;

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

/**
 * The envelope the client receives for this turn, exactly as the handler
 * produces it: brace-slice (tool path), nearby guard, proposal + verdict
 * validation, address strip. A reply that is not JSON passes through as-is,
 * as it always has (the client salvages it).
 */
export function finalizeAtlasResponse(
    raw: AtlasRawReply,
    input: AtlasTurnInput,
    tools: AtlasToolState = {},
): { envelope: string; telemetry: AtlasTurnTelemetry } {
    const d = deriveAtlasTurn(input);
    const text = raw.path === 'tools' ? sliceJsonEnvelope(raw.text) : raw.text;
    const functionCallNames = (raw.functionCalls ?? []).map((c) => String(c?.name ?? ''));

    const before = parseObject(text);
    const rawProposal = before?.action_proposal;
    const rawKind = rawProposal && typeof rawProposal === 'object' && !Array.isArray(rawProposal)
        ? (rawProposal as Record<string, unknown>).kind
        : undefined;
    const rawKinds = typeof rawKind === 'string' ? [rawKind] : [];
    const rawText = typeof before?.text_reply === 'string' ? before.text_reply : (before ? '' : raw.text);

    let envelope = guardNearbyReply(text, true, tools.nearbyReplyState ?? null, tools.placesData ?? null);
    envelope = withValidatedProposal(envelope, d.allowActionProposal, d.persona, input.shoppingContext ?? null);
    // Last line of defence on terms of address. Deletes only; a reply with
    // nothing to strip comes back byte-identical.
    envelope = withStrippedAddressTerms(envelope, d.addressBanned);

    const after = parseObject(envelope);
    const hasText = raw.text.trim().length > 0;
    return {
        envelope,
        telemetry: {
            shape: hasText && functionCallNames.length ? 'both' : functionCallNames.length ? 'functionCall' : hasText ? 'text' : 'empty',
            parseOk: before !== null,
            needsStrictRetry: raw.path === 'tools' && !parsesAsJson(text),
            rawType: typeof before?.type === 'string' ? before.type : null,
            rawKinds,
            inventedKinds: rawKinds.filter((k) => !(V1_PROPOSAL_KINDS as readonly string[]).includes(k)),
            functionCallNames,
            proposalDropped: rawProposal != null && (after?.action_proposal ?? null) === null,
            claimFlag: COMPLETION_CLAIM_RE.test(rawText),
        },
    };
}
