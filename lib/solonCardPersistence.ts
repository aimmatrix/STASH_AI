/**
 * lib/solonCardPersistence.ts
 *
 * A Solon action card survives leaving and reopening the chat (review, 29 Oct,
 * finding 5). No schema change: a reply that carries a proposal is already
 * stored as its full envelope in chat_history.content (chatHistoryContentFor),
 * so the card is rebuilt from that row on reopen, and its done / pending state
 * comes from the write's own idempotent receipt:
 *
 *   log_transaction(s)  transactions.external_id = local:<message id>[:<i>]
 *   create_goal / pot   atlas_plan_action_receipts (user_id, reference)
 *   contribute_to_goal  goal_contributions.request_id (uuidv5 of the card)
 *   plan_day            no reference-keyed receipt: the device's applied list only
 *
 * The next turn's history then says what is known about each card, so the
 * model never re-proposes a card the user already confirmed (a second row) and
 * never says "nothing was saved" without evidence (review P2, 29 Oct):
 *
 *   unconfirmed  shown, and the receipts (or, for a card this device showed
 *                live and never started, the device itself) say no write landed
 *   in_flight    this device is writing it right now
 *   partial      some rows of a multi-log saved; item-level outcomes kept
 *   confirmed    every write landed (the applied list, or the receipts)
 *   unknown      no evidence either way: the receipt read failed, the kind has
 *                no reference-keyed receipt (plan_day) and this device cannot
 *                vouch for it, or a write started and its outcome was lost
 *
 * A missing local "applied" entry is never read as "nothing was written": a
 * card that started a write leaves an attempt record (lib/appliedProposals).
 * Retries always reuse the keys above, so finishing a card never adds a row.
 */

import { v5 as uuidv5 } from 'uuid';
import { supabase } from './supabase';
import { parseActionProposal, type ActionProposal } from './api/geminiWrapper';
import { txnExternalIdForLocalId } from './txnIdempotency';
import {
    appliedProposalKey,
    hydrateAppliedProposals,
    isProposalApplied,
    isProposalWriteInFlight,
    markProposalApplied,
    proposalAttempt,
    proposalStateRevision,
} from './appliedProposals';

/** The namespace every action card's request ids are minted in (ActionProposalCard). */
export const PROPOSAL_REQUEST_NAMESPACE = '6b1f3a7e-2c4d-4e8a-9b0f-5d6c7e8f9a10';

/** contribute_to_goal's idempotency key: one per user + card + goal. */
export function goalContributionRequestId(userId: string, proposalRef: string, goalId: string): string {
    return uuidv5(`goal-contribution:${userId}:${proposalRef}:${goalId}`, PROPOSAL_REQUEST_NAMESPACE);
}

/** The kinds whose card is rebuilt on reopen: what Solon text chat may propose. */
const RESTORABLE_KINDS = new Set(['log_transaction', 'log_transactions', 'create_goal', 'create_pot', 'contribute_to_goal', 'plan_day']);

/**
 * The proposal a stored Solon reply carried, validated exactly as a live reply
 * is (parseActionProposal). null for a plain-text row, a user row, a kind Solon
 * does not propose, or anything malformed.
 */
export function restoredSolonProposal(
    row: { role: string; content: string },
    currencyCode?: string | null,
): ActionProposal | null {
    if (row.role !== 'assistant') return null;
    const trimmed = typeof row.content === 'string' ? row.content.trim() : '';
    if (!trimmed.startsWith('{')) return null;
    let raw: unknown;
    try {
        raw = JSON.parse(trimmed);
    } catch {
        return null;
    }
    if (!raw || typeof raw !== 'object') return null;
    const proposal = parseActionProposal((raw as Record<string, unknown>).action_proposal, currencyCode);
    return proposal && RESTORABLE_KINDS.has(proposal.kind) ? proposal : null;
}

/** Where a card stands. See the header for what each state means. */
export type CardItemOutcome = 'saved' | 'not_saved' | 'unknown';
export type CardWriteState =
    | { state: 'unconfirmed' }
    | { state: 'in_flight' }
    | { state: 'partial'; items: CardItemOutcome[] }
    | { state: 'confirmed' }
    | { state: 'unknown' };

/** What the server receipts say: the item positions found, or that they could not be read. */
export type ProposalReceipts = { read: true; saved: number[] } | { read: false };

/** How many writes the card makes: one per row of a multi-log, otherwise one. */
export function cardWriteCount(proposal: ActionProposal): number {
    return proposal.kind === 'log_transactions' ? proposal.items.length : 1;
}

/** The kinds whose write leaves a receipt keyed by the card (header table). */
export function hasProposalReceipt(proposal: ActionProposal): boolean {
    return proposal.kind === 'log_transaction' || proposal.kind === 'log_transactions'
        || proposal.kind === 'create_goal' || proposal.kind === 'create_pot' || proposal.kind === 'contribute_to_goal';
}

const normalizeGoalName = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/** The goal a contribute_to_goal card names, matched exactly as the card matches it. */
export function proposalGoalId(proposal: ActionProposal, goals: readonly { id: string; name: string }[]): string | null {
    if (proposal.kind !== 'contribute_to_goal') return null;
    const wanted = normalizeGoalName(proposal.goal_name);
    return goals.find((g) => normalizeGoalName(g.name) === wanted)?.id ?? null;
}

/**
 * Read the card's receipts: which of its writes already landed, by item
 * position. { read: false } when the kind has no reference-keyed receipt, the
 * goal is unknown, or the read failed: the caller then knows nothing more.
 */
export async function readProposalReceipts(
    userId: string,
    proposalRef: string,
    proposal: ActionProposal,
    opts: { goalId?: string | null } = {},
): Promise<ProposalReceipts> {
    try {
        switch (proposal.kind) {
            case 'log_transaction':
            case 'log_transactions': {
                const refs = proposal.kind === 'log_transaction'
                    ? [proposalRef]
                    : proposal.items.map((_item, i) => `${proposalRef}:${i}`);
                const ids = refs.map(txnExternalIdForLocalId);
                const { data, error } = await supabase
                    .from('transactions')
                    .select('external_id')
                    .eq('user_id', userId)
                    .in('external_id', ids);
                if (error || !Array.isArray(data)) return { read: false };
                const found = new Set(data.map((r: { external_id?: string | null }) => r.external_id));
                return { read: true, saved: ids.flatMap((id, i) => (found.has(id) ? [i] : [])) };
            }
            case 'create_goal':
            case 'create_pot': {
                const { data, error } = await supabase
                    .from('atlas_plan_action_receipts')
                    .select('reference')
                    .eq('user_id', userId)
                    .eq('reference', proposalRef)
                    .maybeSingle();
                if (error) return { read: false };
                return { read: true, saved: data ? [0] : [] };
            }
            case 'contribute_to_goal': {
                if (!opts.goalId) return { read: false };
                const { data, error } = await supabase
                    .from('goal_contributions')
                    .select('id')
                    .eq('contributor_id', userId)
                    .eq('request_id', goalContributionRequestId(userId, proposalRef, opts.goalId))
                    .maybeSingle();
                if (error) return { read: false };
                return { read: true, saved: data ? [0] : [] };
            }
            default:
                return { read: false };
        }
    } catch {
        return { read: false };
    }
}

export type ProposalReceiptState = 'done' | 'partial' | 'pending' | 'unknown';

/**
 * The receipts as one word: 'partial' when a multi-log landed some rows (the
 * card's retry logs the rest, idempotently), 'unknown' when they could not be
 * read. Kept for callers that only need the summary.
 */
export async function proposalReceiptState(
    userId: string,
    proposalRef: string,
    proposal: ActionProposal,
    opts: { goalId?: string | null } = {},
): Promise<ProposalReceiptState> {
    const receipts = await readProposalReceipts(userId, proposalRef, proposal, opts);
    if (!receipts.read) return 'unknown';
    const total = cardWriteCount(proposal);
    if (receipts.saved.length >= total) return 'done';
    return receipts.saved.length > 0 ? 'partial' : 'pending';
}

/**
 * Everything known about a card, combined. `receipts` null = not read because
 * not needed: a card this device showed live and never started a write for,
 * so the device itself is the evidence that nothing was written.
 */
export function resolveCardWriteState(input: {
    total: number;
    applied: boolean;
    inFlight: boolean;
    attempt: { saved: number[] } | null;
    receipts: ProposalReceipts | null;
}): CardWriteState {
    if (input.applied) return { state: 'confirmed' };
    if (input.inFlight) return { state: 'in_flight' };
    const total = Math.max(1, input.total);
    const localSaved = new Set(input.attempt?.saved ?? []);
    const receiptSaved = new Set(input.receipts?.read ? input.receipts.saved : []);
    const items: CardItemOutcome[] = Array.from({ length: total }, (_x, i) => {
        if (localSaved.has(i) || receiptSaved.has(i)) return 'saved';
        if (input.receipts === null || input.receipts.read) return 'not_saved';
        return 'unknown';
    });
    if (items.every((o) => o === 'saved')) return { state: 'confirmed' };
    if (items.some((o) => o === 'saved')) return { state: 'partial', items };
    return items.every((o) => o === 'not_saved') ? { state: 'unconfirmed' } : { state: 'unknown' };
}

/**
 * The card's state once a receipt read comes back, from the device's state as
 * it is NOW (never as it was when the read started). `revisionAtRead` is
 * proposalStateRevision(key) taken before the read. If the device learned
 * something meanwhile (a write started, settled or was applied), the read is
 * an older snapshot: rows it found still count (a row never disappears), but
 * its "not found" is no longer evidence, so those items are unknown until a
 * fresh read. `stale` tells the caller not to keep or act on that read.
 */
export function cardWriteStateAfterRead(
    key: string,
    total: number,
    receipts: ProposalReceipts | null,
    revisionAtRead: number,
): { state: CardWriteState; stale: boolean } {
    const stale = receipts !== null && proposalStateRevision(key) !== revisionAtRead;
    let attempt = proposalAttempt(key);
    let evidence = receipts;
    if (stale && receipts?.read) {
        attempt = { ...(attempt ?? { at: 0, settled: true }), saved: [...new Set([...(attempt?.saved ?? []), ...receipts.saved])] };
        evidence = { read: false };
    }
    const state = resolveCardWriteState({
        total,
        applied: isProposalApplied(key),
        inFlight: isProposalWriteInFlight(key),
        attempt,
        receipts: evidence,
    });
    return { state, stale };
}

/**
 * Whether the device alone can vouch for a card: only one it showed live and
 * never started a write for. A card rebuilt from storage may have been
 * confirmed elsewhere; a started write may have landed.
 */
export function cardNeedsReceiptRead(restored: boolean, attempt: unknown): boolean {
    return restored || attempt != null;
}

const RECEIPT_READ_TIMEOUT_MS = 3000;
/** A read that came back (saved or not) is reused for a minute, so every send does not read every card again. */
const RECEIPT_REUSE_MS = 60_000;
const recentReceipts = new Map<string, { at: number; revision: number; receipts: ProposalReceipts }>();

function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
    return new Promise<T>((resolve) => {
        const timer = setTimeout(() => resolve(fallback), ms);
        p.then((v) => { clearTimeout(timer); resolve(v); }, () => { clearTimeout(timer); resolve(fallback); });
    });
}

/**
 * The state of every Solon card in the history about to be sent, keyed by the
 * card's message id. Receipts are read only where the device cannot vouch for
 * the card, in parallel, each capped by a timeout (a slow read is "unknown",
 * never "nothing saved"). A card the receipts show fully saved is remembered
 * as applied, so its card and later turns agree without another read.
 */
export async function solonCardStatesForHistory(
    userId: string,
    cards: readonly { ref: string; proposal: ActionProposal; restored: boolean; goalId?: string | null }[],
    opts: { timeoutMs?: number } = {},
): Promise<Map<string, CardWriteState>> {
    await hydrateAppliedProposals();
    const timeoutMs = opts.timeoutMs ?? RECEIPT_READ_TIMEOUT_MS;
    const entries = await Promise.all(cards.map(async (card): Promise<[string, CardWriteState]> => {
        const key = appliedProposalKey(userId, card.ref);
        const total = cardWriteCount(card.proposal);
        const attempt = proposalAttempt(key);
        const applied = isProposalApplied(key);
        const inFlight = isProposalWriteInFlight(key);
        const revision = proposalStateRevision(key);
        let receipts: ProposalReceipts | null = null;
        if (!applied && !inFlight && cardNeedsReceiptRead(card.restored, attempt)) {
            const recent = recentReceipts.get(key);
            // Reused only while this device has not written for the card since.
            if (recent && Date.now() - recent.at < RECEIPT_REUSE_MS && !attempt && recent.revision === revision) {
                receipts = recent.receipts;
            } else {
                receipts = await withTimeout(
                    readProposalReceipts(userId, card.ref, card.proposal, { goalId: card.goalId ?? null }),
                    timeoutMs,
                    { read: false } as ProposalReceipts,
                );
            }
        }
        // Everything local is re-read after the await: a save can finish while the read is out.
        const { state, stale } = cardWriteStateAfterRead(key, total, receipts, revision);
        if (receipts?.read && !stale) recentReceipts.set(key, { at: Date.now(), revision, receipts });
        if (state.state === 'confirmed' && !isProposalApplied(key)) markProposalApplied(key);
        return [card.ref, state];
    }));
    return new Map(entries);
}

/**
 * The chat screen's call: the card state of every Solon reply in the history
 * about to be sent (the messages as the screen holds them).
 */
export function solonCardStatesForMessages(
    userId: string,
    messages: readonly { id: string; role: string; actionProposal?: ActionProposal | null; restoredCard?: boolean }[],
    goals: readonly { id: string; name: string }[],
    opts: { timeoutMs?: number } = {},
): Promise<Map<string, CardWriteState>> {
    const cards = messages.flatMap((m) => (m.role === 'assistant' && m.actionProposal
        ? [{ ref: m.id, proposal: m.actionProposal, restored: m.restoredCard === true, goalId: proposalGoalId(m.actionProposal, goals) }]
        : []));
    return solonCardStatesForHistory(userId, cards, opts);
}

/** Appended to a model turn that carried a card, so the next turn knows where it stands. */
export const CARD_CONFIRMED_NOTE = '[Card: the user confirmed this and it is saved. Do not offer it again.]';
export const CARD_PENDING_NOTE = '[Card: shown to the user, not confirmed yet. Nothing was saved.]';
export const CARD_IN_FLIGHT_NOTE = '[Card: the user tapped confirm and it is still saving. Do not say it is saved yet, and do not offer it again.]';
export const CARD_UNKNOWN_NOTE = '[Card: it is not known whether this was saved. Do not say it was or was not, and do not offer it again; the user can check the card.]';

/** Positions as words, never digits: the server reads figures out of history. */
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

function positions(indexes: number[]): string {
    const words = indexes.map((i) => ORDINALS[i] ?? 'later');
    const list = words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
    return `the ${list} ${words.length === 1 ? 'item' : 'items'}`;
}

/** The note for a card part of whose rows saved: which, by position only. */
export function partialCardNote(items: readonly CardItemOutcome[]): string {
    const at = (o: CardItemOutcome) => items.flatMap((x, i) => (x === o ? [i] : []));
    const saved = at('saved');
    const notSaved = at('not_saved');
    const unknown = at('unknown');
    const parts = ['[Card: only part of this was saved.', `Saved: ${positions(saved)}.`];
    if (notSaved.length > 0) parts.push(`Not saved: ${positions(notSaved)}.`);
    if (unknown.length > 0) parts.push(`Not known: ${positions(unknown)}.`);
    parts.push('Do not offer the saved items again; the user can finish the rest with Try again on this card.]');
    return parts.join(' ');
}

/** The one note for each state. */
export function cardStateNote(state: CardWriteState): string {
    switch (state.state) {
        case 'confirmed': return CARD_CONFIRMED_NOTE;
        case 'unconfirmed': return CARD_PENDING_NOTE;
        case 'in_flight': return CARD_IN_FLIGHT_NOTE;
        case 'partial': return partialCardNote(state.items);
        case 'unknown': return CARD_UNKNOWN_NOTE;
    }
}

/**
 * The history text of a model turn that carried a card. No amounts or names in
 * the note: the server reads figures out of history (purchase threads), and the
 * card's own numbers are already in the reply it follows. `state` true/false is
 * the old confirmed/unconfirmed pair, still accepted.
 */
export function historyTextWithCardState(text: string, hasCard: boolean, state: boolean | CardWriteState): string {
    if (!hasCard) return text;
    const resolved: CardWriteState = typeof state === 'boolean'
        ? (state ? { state: 'confirmed' } : { state: 'unconfirmed' })
        : state;
    return `${text.trim()} ${cardStateNote(resolved)}`.trim();
}
