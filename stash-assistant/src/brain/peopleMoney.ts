// PEOPLE_MONEY_ENABLED=1 (owner, 3 Dec 2026; engine/income.ts PEOPLE_MONEY_RULE): the ONE question about the money people send
// ("People like A Usman send you money. Want me to plan your week on about £700 a month from them?"), and where the chat brings it up:
//   - at sign-up, in place of "Is there money I'm missing?" (whose yes could change nothing: Stash only counts money it can see);
//   - when they ask about their pay and there is no regular pay to name (router.ts, the pay-day turn);
//   - on a message going out anyway or as its own, as every queued question is (scheduler.ts withQuestion, events.ts).
// It is answered as every question is (router.ts answerPending): a yes plans the week on it at once, and "undo" takes that back.
// With the switch unset no such question exists, so every function here returns nothing.
import type { Question, UserState } from '../types';
import { peopleMoneyOn } from '../features';
import { peopleMoneyAnswer, peopleMoneyMonthly } from '../engine/income';
import { refresh } from './context';

/** The people-money question while it waits to be asked. */
export function peopleQuestion(state: UserState): Question | undefined {
  if (!peopleMoneyOn()) return undefined;
  return state.questions.find((q) => q.kind === 'people_in' && q.status === 'queued');
}

/**
 * As peopleQuestion, and a question that was let go unanswered is brought back with today's figure (they are asking about their pay, so it
 * is the answer they need). Nothing when it was answered, when another question is waiting for its answer, or when it no longer applies.
 */
export function peopleQuestionAgain(state: UserState, now: Date): Question | undefined {
  if (!peopleMoneyOn() || peopleMoneyAnswer(state.rules ?? []) !== undefined) return undefined;
  const asked = state.questions.find((q) => q.status === 'asked');
  if (asked) return asked.kind === 'people_in' ? asked : undefined; // (its own question, still open, is simply said again)
  const old = state.questions.find((q) => q.kind === 'people_in');
  if (old?.status === 'skipped') {
    old.status = 'queued';
    delete old.askedAt;
    refresh(state, now);
  }
  return peopleQuestion(state);
}

/** The question went out in the message just sent. */
export function peopleQuestionAsked(state: UserState, q: Question, now: Date): void {
  const live = state.questions.find((x) => x.id === q.id) ?? q;
  live.status = 'asked';
  live.askedAt = now.toISOString();
}

/** A yes was given: what the people's money is planned on, in pence a month. Undefined otherwise (and with the switch unset). */
export function peopleMoneyPlanned(state: UserState): number | undefined {
  if (!peopleMoneyOn() || peopleMoneyAnswer(state.rules ?? []) !== 'yes' || !state.analysis) return undefined;
  const a = state.analysis;
  const counted = a.incomes.filter((s) => s.people && s.counted);
  return counted.length > 0 ? peopleMoneyMonthly(a.txns, counted, a.asOf) : undefined;
}
