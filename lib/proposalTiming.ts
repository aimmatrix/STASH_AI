/**
 * lib/proposalTiming.ts
 *
 * When a proposal card's write happens, and whether a card is too old to apply.
 *
 * A card can be confirmed long after the reply that carried it: a Solon card is
 * rebuilt when the chat is reopened (lib/solonCardPersistence.ts). The write must
 * record what the user meant, not when they finally tapped:
 *
 *   log_transaction(s)  The spend happened when they told Stash about it. A log
 *                       proposal has no date field of its own, so the row is dated
 *                       at the reply that carried the card (never later than now).
 *   create_goal / pot   Creating it late is still what they asked for: no change.
 *   contribute_to_goal  Moves wallet money NOW, against today's balance. A card
 *                       from an earlier day is stale: it expires.
 *   plan_day            Plans a named day. Once that day has passed the plan cannot
 *                       apply, and it must never be moved onto today: it expires.
 *
 * An expired card says so and offers no Confirm; it never applies silently.
 * Days are the user's LOCAL calendar days (utils/calendarDays, DST-safe).
 */

import type { ActionProposal } from './api/geminiWrapper';
import { dayNumberFromKey, localDayNumber } from '../utils/calendarDays';

function parseInstant(iso: string | null | undefined): Date | null {
    if (typeof iso !== 'string' || !iso) return null;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * The timestamp a logged row is written with: the reply's own time when the card
 * came from a stored reply, else now. Never in the future (a skewed clock).
 */
export function logTimestampFor(proposedAt: string | null | undefined, now: Date = new Date()): string {
    const at = parseInstant(proposedAt);
    if (!at || at.getTime() > now.getTime()) return now.toISOString();
    return at.toISOString();
}

/**
 * True when a still-pending card must not be applied any more:
 *  - plan_day for a day before today (local);
 *  - contribute_to_goal proposed on an earlier local day than today.
 * Other kinds never expire. A card with no known proposal time (a live reply on
 * this screen) only expires by its own date (plan_day).
 */
export function isProposalExpired(
    proposal: ActionProposal,
    opts: { proposedAt?: string | null; now?: Date } = {},
): boolean {
    const now = opts.now ?? new Date();
    const today = localDayNumber(now);
    switch (proposal.kind) {
        case 'plan_day': {
            const day = dayNumberFromKey(proposal.date);
            return day != null && day < today;
        }
        case 'contribute_to_goal': {
            const at = parseInstant(opts.proposedAt);
            return !!at && localDayNumber(at) < today;
        }
        default:
            return false;
    }
}

/** What an expired card says instead of offering Confirm. */
export const EXPIRED_CARD_TEXT = 'This offer has expired, so nothing was changed. Ask again if you still want it.';
