// "The last thing that happened" for one person: the single rule both the router's undo (router.ts isLastThing) and the automatic budget
// change's undo (planTurn.ts planAutoTurn) read (run 9 task 20.1). A change notes how long the conversation was (messages in, messages
// out) when it was made; it is still the last thing only while the conversation is exactly that long again, plus the message being read.
import { createHash } from 'node:crypto';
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

/**
 * Polish run (17 Nov 2026): a short fingerprint of what the person has told Stash to keep or change (their logs and every payment's
 * amount, day and kind, goals, answers, settings, notes, reply style, splits, debts, plans, payees). Messages, the thread, the cached
 * analysis and question timings are left out, so a question asked and answered in between ("what can I spend today?") leaves it the same,
 * while any change (a setting, a skipped question, a plan told, a new log) moves it. Used only to decide whether "undo" may act at once.
 */
export function changeMark(state: UserState): string {
  const some = <T>(xs: readonly T[] | undefined): readonly T[] | undefined => (xs && xs.length ? xs : undefined);
  const p = state.profile;
  const kept = {
    txns: state.txns.map((t) => [t.id, t.amount, t.date, t.category, t.type, t.description]),
    rules: state.rules,
    // (Only answered or skipped questions: the analysis adds and asks new ones on its own as figures move.)
    questions: state.questions.filter((q) => q.status === 'answered' || q.status === 'skipped').map((q) => [q.id, q.status, q.answer]),
    goals: state.goals,
    profile: [p.name, p.dailyReminders, p.paused, p.stopped, p.homeCountry, p.homeTz, p.currency, p.email],
    // (An empty list is the same as none: a read can create one.)
    memories: some(state.memories), style: state.replyStyle, knowledge: some(state.knowledge), splits: some(state.splits), owes: some(state.owes),
    payee: state.payee, payLinks: some(state.payLinks), categoryPlan: state.categoryPlan, sends: some(state.scheduledSends),
    undo: (state.undo ?? []).map((r) => [r.at, !!r.undone]),
  };
  return createHash('sha256').update(JSON.stringify(kept)).digest('hex').slice(0, 24);
}

/** Stash's own answers to a text: anything else (a reminder, an alert, a review) is a message of its own. */
const ANSWER_KINDS = new Set(['reply', 'question', 'answer_ack', 'goal_update', 'goal_confirm', 'link', 'budget']);

/**
 * Polish run: since the turn noted at `mark`, Stash sent only answers to the person's own texts (no reminder, alert or review of its own
 * between, which "undo" or "delete that" could be about). FAIL-SAFE: no mark, or messages trimmed off since, is false.
 */
export function onlyAnswersSince(state: Pick<UserState, 'inbox' | 'outbox' | 'threadTrimmed'>, mark: TurnMark | undefined): boolean {
  if (!mark) return false;
  const inFrom = mark.inbox - (state.threadTrimmed?.inbox ?? 0);
  const outFrom = mark.outbox - (state.threadTrimmed?.outbox ?? 0);
  if (inFrom < 0 || outFrom < 0) return false;
  // (The message being read now is already in the inbox and is not one of them.)
  const firstIn = inFrom < state.inbox.length - 1 ? state.inbox[inFrom].at : undefined;
  return state.outbox.slice(outFrom).every((m) => ANSWER_KINDS.has(m.kind) && !!firstIn && m.at >= firstIn);
}

/**
 * Fix round 2 (N3): the open flow's question has just been sent (by the scheduler, sign-up or linking, outside a turn): what the thread
 * looked like then, so any message Stash sends after it means a bare answer is no longer an answer to it (router.ts otherSentSinceAsked).
 */
export function markFlowAsked(state: UserState): void {
  const flow = state.flow;
  if (!flow) return;
  state.flowAsk = { type: flow.type, ...(flow.at ? { flowAt: flow.at } : {}), out: threadLength(state).outbox };
}
