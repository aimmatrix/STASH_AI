// lib/splitCardCollapse.ts
//
// Which participant cards on the bill detail screen start open.
//
// A bill with a dozen people on it is a wall: for every person a name, their
// share, their status, every line item they picked, and a row of buttons —
// repeated down the page. Folding the detail away turns it back into a ledger
// you can read in one screen. The name still opens the focused per-person
// screen (app/split-bill/person/[participantId].tsx); folding is the other
// half of the same problem — that one answers "what is Alex paying for?",
// this one answers "where does the whole bill stand?".
//
// The rule is: open what needs YOU.
//   * Small bills stay exactly as they were. The wall was never the problem
//     at three people, and nothing regresses for the common case. Same
//     threshold the per-person screen was written against.
//   * Your own unsettled row stays open — Settle up is the one thing you came
//     to do, and it must never be behind a tap.
//   * A row whose payment proof you have to confirm or reject stays open —
//     someone else is blocked on you.
//
// Everything else folds. Routine chasing (send a reminder, mark it paid in
// cash) is one tap away, and a folded row still shows who owes what and where
// it stands — only the detail and the buttons go.

/** Bills at or under this many people render exactly as they always have. */
export const COLLAPSE_ABOVE_PARTICIPANTS = 3;

export interface CardCollapseInput {
    /** How many people are on this bill, including the viewer. */
    participantCount: number;
    /** This row belongs to the person looking at the screen. */
    isMine: boolean;
    /** The viewer created the bill, so they confirm and chase. */
    isCreator: boolean;
    /** Raw participant status ('pending' | 'accepted' | 'paid' | 'declined'). */
    status: string;
    /** No settle/confirm buttons render on this row at all. */
    hideActions: boolean;
    /** They say they have paid and the creditor has not confirmed it yet. */
    pendingProof: boolean;
}

export function cardStartsExpanded(input: CardCollapseInput): boolean {
    if (input.participantCount <= COLLAPSE_ABOVE_PARTICIPANTS) return true;

    // Nothing on this row is waiting on anybody — there is no action to keep
    // in reach, so it folds regardless of whose row it is.
    if (input.hideActions) return false;

    const settled = input.status === 'paid' || input.status === 'declined';
    if (settled) return false;

    if (input.isMine) return true;
    if (input.isCreator && input.pendingProof) return true;
    return false;
}
