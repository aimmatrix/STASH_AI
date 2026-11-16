// "The last thing that happened" for one person: the single rule both the router's undo (router.ts isLastThing) and the automatic budget
// change's undo (planTurn.ts planAutoTurn) read (run 9 task 20.1). A change notes how long the conversation was (messages in, messages
// out) when it was made; it is still the last thing only while the conversation is exactly that long again, plus the message being read.
import type { UserState } from '../types';

/** How long the conversation was when a change was made (messages in, messages out). */
export interface TurnMark { inbox: number; outbox: number }

/** The conversation's length now, to note with a change. */
export function turnMark(state: Pick<UserState, 'inbox' | 'outbox'>): TurnMark {
  return { inbox: state.inbox.length, outbox: state.outbox.length };
}

/**
 * Is the change noted at `mark` the LAST thing that happened? Nothing from them and nothing from Stash (of any kind) since, apart from the
 * message being read now (already in the inbox). FAIL-SAFE: no mark (an older save) is never the last thing.
 */
export function isLastTurn(state: Pick<UserState, 'inbox' | 'outbox'>, mark: TurnMark | undefined): boolean {
  return !!mark && mark.inbox === state.inbox.length - 1 && mark.outbox === state.outbox.length;
}
