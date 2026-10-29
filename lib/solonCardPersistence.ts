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
 * The next turn's history then says whether each card was confirmed, so the
 * model never re-proposes a card the user already confirmed (a second row).
 */

import { v5 as uuidv5 } from 'uuid';
import { supabase } from './supabase';
import { parseActionProposal, type ActionProposal } from './api/geminiWrapper';
import { txnExternalIdForLocalId } from './txnIdempotency';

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

export type ProposalReceiptState = 'done' | 'pending' | 'unknown';

/**
 * Whether the write this card would make already happened, read from its
 * receipt. 'unknown' when the kind has no reference-keyed receipt or the read
 * failed: the caller then keeps whatever it already knew (never shows done on a
 * guess, never re-enables a card it knows is done).
 */
export async function proposalReceiptState(
    userId: string,
    proposalRef: string,
    proposal: ActionProposal,
    opts: { goalId?: string | null } = {},
): Promise<ProposalReceiptState> {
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
                if (error || !Array.isArray(data)) return 'unknown';
                const found = new Set(data.map((r: { external_id?: string | null }) => r.external_id));
                // Partly logged stays pending: the card's retry logs the rest, idempotently.
                return ids.every((id) => found.has(id)) ? 'done' : 'pending';
            }
            case 'create_goal':
            case 'create_pot': {
                const { data, error } = await supabase
                    .from('atlas_plan_action_receipts')
                    .select('reference')
                    .eq('user_id', userId)
                    .eq('reference', proposalRef)
                    .maybeSingle();
                if (error) return 'unknown';
                return data ? 'done' : 'pending';
            }
            case 'contribute_to_goal': {
                if (!opts.goalId) return 'unknown';
                const { data, error } = await supabase
                    .from('goal_contributions')
                    .select('id')
                    .eq('contributor_id', userId)
                    .eq('request_id', goalContributionRequestId(userId, proposalRef, opts.goalId))
                    .maybeSingle();
                if (error) return 'unknown';
                return data ? 'done' : 'pending';
            }
            default:
                return 'unknown';
        }
    } catch {
        return 'unknown';
    }
}

/** Appended to a model turn that carried a card, so the next turn knows where it stands. */
export const CARD_CONFIRMED_NOTE = '[Card: the user confirmed this and it is saved. Do not offer it again.]';
export const CARD_PENDING_NOTE = '[Card: shown to the user, not confirmed yet. Nothing was saved.]';

/**
 * The history text of a model turn that carried a card. No amounts or names in
 * the note: the server reads figures out of history (purchase threads), and the
 * card's own numbers are already in the reply it follows.
 */
export function historyTextWithCardState(text: string, hasCard: boolean, confirmed: boolean): string {
    if (!hasCard) return text;
    return `${text.trim()} ${confirmed ? CARD_CONFIRMED_NOTE : CARD_PENDING_NOTE}`.trim();
}
