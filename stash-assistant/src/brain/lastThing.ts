// "The last thing that happened" for one person: the single rule both the router's undo (router.ts isLastThing) and the automatic budget
// change's undo (planTurn.ts planAutoTurn) read (run 9 task 20.1). A change notes how long the conversation was (messages in, messages
// out) when it was made; it is still the last thing only while the conversation is exactly that long again, plus the message being read.
import type { UserState } from '../types';
import { threadLength } from '../transport/outbox';

/** How long the conversation was when a change was made (messages in, messages out). */
export interface TurnMark { inbox: number; outbox: number }

/** The conversation's length now, to note with a change. Hardening D10: counts the messages trimmed off the thread too (threadLength). */
export function turnMark(state: Pick<UserState, 'inbox' | 'outbox' | 'threadTrimmed'>): TurnMark {
  return threadLength(state);
}

/**
 * Is the change noted at `mark` the LAST thing that happened? Nothing from them and nothing from Stash (of any kind) since, apart from the
 * message being read now (already in the inbox). FAIL-SAFE: no mark (an older save) is never the last thing.
 */
export function isLastTurn(state: Pick<UserState, 'inbox' | 'outbox' | 'threadTrimmed'>, mark: TurnMark | undefined): boolean {
  const now = threadLength(state);
  return !!mark && mark.inbox === now.inbox - 1 && mark.outbox === now.outbox;
}
