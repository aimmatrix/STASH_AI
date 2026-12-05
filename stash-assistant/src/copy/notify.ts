// Words for "customise my notifications" (brain/notifyTurn.ts, NOTIFY_PREFS_ENABLED=1 only). Plain, short, no question mark: each
// line says what will or will not arrive from now on, in the words the list uses, so the person can say them back to change it.
import type { NotifyKind } from '../brain/notifyPrefs';
import { bulletLines, paragraphs } from './format';

/**
 * Said once at sign-up, in the first look (copy/safeToSpend.ts firstLook), so a new person knows the choice is theirs from the first
 * day. No '?', so the first look's own question may follow it. "my notifications" answers with the list and the words to change it.
 */
export const CHOOSE_AT_SIGNUP = 'You choose what I text you, like a text each time money comes in. Say "my notifications" to see them all.';
/** The help reply's line for the same thing (copy/replies.ts coreHelp). */
export const HELP_LINE = 'Choose what I text you: "my notifications" or "text me when money comes in"';

/** Each message as the list names it. */
export const NAME: Record<NotifyKind, string> = {
  money_in: 'Each time money comes in',
  week: 'Monday morning: your amount for the week',
  daily: 'Each morning: what you can spend that day',
  recap: "Sunday evening: your week's recap",
  over: "When you go over a day's amount",
  bills: 'Two days before a big bill',
  subs: 'The day before each subscription',
  ask: "A question when I spot a payment I can't place",
  noticed: "About once a week: a habit I've spotted in your spending",
};

const ON: Record<NotifyKind, string> = {
  // (Honest about the delay: the bank is read four times a day, scheduler.ts moneyInReadDue.)
  money_in: "I'll text you each time money comes in. I check your bank a few times a day, so it can be a few hours after it lands.",
  week: "I'll text you every Monday morning with your amount for the week.",
  daily: "I'll text you each morning at about 8:30 with what you can spend that day.",
  recap: "I'll send your week's recap every Sunday evening.",
  over: "I'll tell you when you go over a day's amount.",
  bills: "I'll give you a heads-up two days before a big bill.",
  subs: "I'll text you the day before each subscription comes out.",
  ask: "I'll ask when I spot a payment I can't place.",
  noticed: "I'll text you about once a week when I spot a habit in your spending.",
};

const OFF: Record<NotifyKind, string> = {
  money_in: 'No more texts when money comes in.',
  week: "No more Monday text with your week's amount.",
  daily: 'No more morning texts.',
  recap: 'No more Sunday recap.',
  over: "I won't text you when you go over a day's amount.",
  bills: 'No more heads-ups before a big bill.',
  subs: 'No more subscription reminders.',
  ask: "I won't text you questions about new payments.",
  noticed: 'No more texts about habits I spot. You can still ask "what have you noticed".',
};

const ALREADY_ON: Record<NotifyKind, string> = {
  money_in: 'You already get a text each time money comes in.',
  week: 'You already get the Monday text with your amount for the week.',
  daily: 'You already get the morning text with what you can spend that day.',
  recap: 'You already get the Sunday recap.',
  over: "You're already told when you go over a day's amount.",
  bills: 'You already get a heads-up before a big bill.',
  subs: 'You already get a reminder the day before each subscription.',
  ask: "I already ask when I spot a payment I can't place.",
  noticed: 'You already get a text when I spot a habit in your spending.',
};

const ALREADY_OFF: Record<NotifyKind, string> = {
  money_in: 'Texts when money comes in are already off.',
  week: 'The Monday text is already off.',
  daily: 'The morning texts are already off.',
  recap: 'The Sunday recap is already off.',
  over: "The text when you go over a day's amount is already off.",
  bills: 'The bill heads-up is already off.',
  subs: 'Subscription reminders are already off.',
  ask: 'Questions about new payments are already off.',
  noticed: 'Texts about habits I spot are already off.',
};

export const SEE_ALL = 'Say "my notifications" to see everything I send.';
/** Said when "weekly updates" turned the Monday text off and the Sunday recap is still on: the other weekly message, and how to stop it. */
export const RECAP_STILL = 'Your Sunday recap still comes. Say "stop the Sunday recap" to turn that off too.';
const ALWAYS = "I'll always tell you if your bank link ends or a payment has a problem.";

export interface Changed { kind: NotifyKind; on: boolean; changed: boolean }

/** The reply to one or more changes: one line each, in the order asked. */
export function changed(items: readonly Changed[], o: { recapStill?: boolean } = {}): string {
  const lines = items.map((i) => (i.changed ? (i.on ? ON : OFF) : (i.on ? ALREADY_ON : ALREADY_OFF))[i.kind]);
  const any = items.some((i) => i.changed);
  if (lines.length === 1) return `${any ? 'Done. ' : ''}${lines[0]}${o.recapStill ? ` ${RECAP_STILL}` : ''} ${SEE_ALL}`;
  return paragraphs(any ? 'Done.' : null, lines.join('\n'), o.recapStill ? RECAP_STILL : null, SEE_ALL);
}

/** "turn off all notifications". */
export function allOff(): string {
  return `Done, all of those are off. I'll still answer when you text me, and I'll still tell you if your bank link ends, a payment has a problem, or something you asked me to remind you about comes up. ${SEE_ALL}`;
}

/** "turn everything back on": every message except the two that are only ever asked for (the morning text and the money-in text). */
export function allOn(): string {
  return `Done, the usual texts are back on. ${SEE_ALL}`;
}

/**
 * "my notifications": what is on and what is off, and how to change one. `lead` replaces the first line when the list answers
 * something else (a request it could not place, or a text Stash cannot send).
 */
export function list(on: readonly NotifyKind[], off: readonly NotifyKind[], lead = "Here's what I text you without being asked."): string {
  return paragraphs(
    lead,
    on.length > 0 ? `On:\n${bulletLines(on.map((k) => NAME[k]))}` : null,
    off.length > 0 ? `Off:\n${bulletLines(off.map((k) => NAME[k]))}` : null,
    `To change one, just tell me, like "text me when money comes in" or "stop the Sunday recap". ${ALWAYS}`,
  );
}

export const MENU_LEAD = 'You can pick which texts I send you.';
export const NO_SPEND_TEXTS = "I can't text you each time you spend yet. Here's what I can send.";
