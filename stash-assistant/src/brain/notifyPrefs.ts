// NOTIFY_PREFS_ENABLED (owner request, 3 Dec 2026): which of the messages Stash sends by itself this person wants. Pure: nothing here
// reads a clock, a store or a model. The scheduler, the reactive rules and the chat turn (brain/notifyTurn.ts) all ask `wants`.
//
//   money_in  a text each time money comes in (brain/moneyInNote.ts)            off until asked for
//   week      Monday 09:00: the week's amount (SAFE_TO_SPEND_ENABLED=1 only)    on
//   daily     08:30 each morning: what they can spend that day                 off until asked for (profile.dailyReminders, as before)
//   recap     Sunday 18:00: the week's recap                                    on
//   over      going over a day's amount, and the evening note that follows it   on
//   bills     two days before a big bill                                        on
//   subs      the day before each subscription                                  as answered at sign-up (flags.subReminders, as before)
//   ask       a question, as its own message, about a payment it cannot place   on
//   noticed   about once a week: a habit spotted in their spending              on (NOTICING_ENABLED=1 only, brain/noticingTurn.ts)
//
// Never switched off here: the bank link ending, a payment problem, the free period, a security notice, and an answer to their own text.
// With the switch unset `wants` gives exactly what was sent before (and never the money-in note), whatever is stored.
import type { UserState } from '../types';
import { noticingOn, notifyPrefsOn, safeToSpendOn } from '../features';

type Env = Record<string, string | undefined>;

export const NOTIFY_KINDS = ['money_in', 'week', 'daily', 'recap', 'over', 'bills', 'subs', 'ask', 'noticed'] as const;
export type NotifyKind = (typeof NOTIFY_KINDS)[number];

type Stored = NonNullable<UserState['flags']['notify']>;
const FIELD: Partial<Record<NotifyKind, keyof Stored>> = { money_in: 'moneyIn', week: 'week', recap: 'recap', over: 'over', bills: 'bills', ask: 'ask', noticed: 'noticed' };
/** On unless turned off: the messages everyone got before the switch. */
const DEFAULT_ON: ReadonlySet<NotifyKind> = new Set<NotifyKind>(['week', 'recap', 'over', 'bills', 'ask', 'noticed']);

/** Does this person want this message? Switch unset: exactly as before (and never the money-in note). */
export function wants(state: UserState, kind: NotifyKind, env: Env = process.env): boolean {
  if (kind === 'daily') return state.profile.dailyReminders === true;
  if (kind === 'subs') return state.flags.subReminders === true;
  if (!notifyPrefsOn(env)) return DEFAULT_ON.has(kind);
  const stored = state.flags.notify?.[FIELD[kind]!];
  return typeof stored === 'boolean' ? stored : DEFAULT_ON.has(kind);
}

/** Turns one message on or off. Returns false when it was already so (nothing is written). */
export function setWant(state: UserState, kind: NotifyKind, on: boolean): boolean {
  if (wants(state, kind) === on) {
    // (A subscription reminder never answered at sign-up reads as off: "off" still records the answer, so it is not asked again.)
    if (kind === 'subs' && state.flags.subReminders === undefined) state.flags.subReminders = on;
    return false;
  }
  if (kind === 'daily') state.profile.dailyReminders = on;
  else if (kind === 'subs') state.flags.subReminders = on;
  else state.flags.notify = { ...(state.flags.notify ?? {}), [FIELD[kind]!]: on };
  return true;
}

/** The messages this person can be sent at all (the Monday week message exists only with SAFE_TO_SPEND_ENABLED=1, a habit text only with NOTICING_ENABLED=1). */
export function kindsFor(env: Env = process.env): NotifyKind[] {
  return NOTIFY_KINDS.filter((k) => (k !== 'week' || safeToSpendOn(env)) && (k !== 'noticed' || noticingOn(env)));
}
