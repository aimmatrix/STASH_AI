// Hardening C13: what Stash says when a goal is cancelled by rule (brain/goalCancel.ts). The cancel itself is copy/messages.ts
// goalUpdate 'cancelled' ("Okay, I've dropped Holiday. Your week is back to £1,360.").
import type { Goal, Pence } from '../types';
import { money } from './format';

/** The goal's one-glance figure for a numbered choice: "Italy holiday (£200 of £1,200)". */
const goalChoice = (g: Pick<Goal, 'name' | 'saved' | 'target'>): string => (g.target > 0 ? `${g.name} (${money(g.saved)} of ${money(g.target)})` : g.name);

/** "Reply 1 or 2", "Reply 1, 2 or 3". */
const replyNumbers = (n: number): string => {
  const nums = Array.from({ length: n }, (_, i) => String(i + 1));
  return nums.length <= 2 ? nums.join(' or ') : `${nums.slice(0, -1).join(', ')} or ${nums[nums.length - 1]}`;
};

/** The most goals a "Which goal?" lists (review fix, finding 6: was 4, so the 5th of 6 could not be picked). */
export const WHICH_MAX = 8;

/** "Reply 1 or 2", "Reply 1, 2 or 3", and from 5 "Reply 1 to 6". */
const replyRange = (n: number): string => (n <= 4 ? replyNumbers(n) : `1 to ${n}`);

/**
 * Owner phone test, 17 Nov 2026: several goals could be the one meant. ONE question, the goals as numbered lines, answered by a number,
 * "the first", a name or a figure (brain/goalResolve.ts readGoalPick), with a way out. It never suggests a phrase to type (the old
 * "Say "cancel my Italy holiday goal"" was itself ambiguous and looped). Review fix (finding 6): as many goals as fit in one message (at
 * most WHICH_MAX), and from 5 goals, or when some are left out, "or say its name" (a name is read against every goal).
 * `shownCount` (out) is how many were listed, for the numbers the answer may use.
 */
export function whichGoal(goals: Pick<Goal, 'name' | 'saved' | 'target'>[], o: { action: 'cancel' | 'add'; amount?: Pence; limit?: number } = { action: 'cancel' }): string {
  const head = o.action === 'cancel' ? 'Which goal should I cancel?' : o.amount !== undefined ? `Which goal should the ${money(o.amount)} go into?` : 'Which goal should it go into?';
  const limit = o.limit ?? 600;
  for (let n = Math.min(goals.length, WHICH_MAX); n >= 1; n--) {
    const shown = goals.slice(0, n);
    const hidden = goals.length - n;
    const named = n > 4 || hidden > 0 ? ' or say its name' : '';
    const more = hidden > 0 ? `\n(and ${hidden} more)` : '';
    const text = `${head}\n${shown.map((g, i) => `${i + 1} ${goalChoice(g)}`).join('\n')}${more}\nReply ${replyRange(n)}${named}, or "never mind".`;
    if (text.length <= limit) return text;
  }
  return `${head}\nSay its name, or "never mind".`;
}

/** How many goals whichGoal lists for these (the numbers 1..n pick among the first n). */
export function whichGoalShown(goals: Pick<Goal, 'name' | 'saved' | 'target'>[], o: { action: 'cancel' | 'add'; amount?: Pence } = { action: 'cancel' }): number {
  const text = whichGoal(goals, o);
  return (text.match(/^\d+ /gm) ?? []).length;
}

/** A number that is not on the "Which goal?" list (review fix, finding 6: was "That question timed out", which was false). */
export const notOnList = (k: number, shown: number): string =>
  `There's no ${k} on that list. Reply ${replyRange(shown)}${shown > 4 ? ' or say its name' : ''}, or "never mind".`;

/** Several goals and none named, while another is still being set up (a draft has no number to pick): which, by name. */
export const whichGoalDraft = (names: string[], draftName: string): string =>
  `Which goal? You've got ${names.slice(0, 4).join(', ')}. Say "cancel my ${names.find((n) => n !== draftName) ?? names[0]} goal", or "cancel" to stop setting up ${draftName}.`;

/** A cancel only a model or a loose name read: asked before anything changes. */
export const cancelAsk = (g: Pick<Goal, 'name' | 'saved' | 'target'>): string => `Cancel your ${goalChoice(g)} goal? Reply yes or no.`;

/** Money into a goal that only a model or a loose name read: asked before anything changes. */
export const addAsk = (amount: Pence, name: string): string => `Add ${money(amount)} to ${name}? Reply yes or no.`;

/** "no" (or "never mind") to a cancel or money-in ask: nothing changed. */
export const goalKept = (name?: string): string => (name ? `OK, ${name} stays as it is.` : 'OK, I\'ve left your goals as they are.');

/** Named one that is not there. */
export const noSuchGoal = (names: string[]): string => `I can't find that goal. You've got ${names.slice(0, 4).join(', ')}.`;

/** No goals at all. */
export const NO_GOALS = "You don't have a goal to cancel.";

/** "undo" after a cancel: the goal is back as it was. */
export const goalBack = (name: string): string => `${name} is back, as it was.`;

/** Hardening round 4 (rig R3-T1 GOAL-12): the running goal was cancelled and a draft of it being set up went with it. */
export const DRAFT_TOO = "I've stopped setting up the new one too.";

/** Hardening round 4: a draft dropped while a running goal has the same name. The running goal is untouched and the reply says so. */
export const draftDropped = (name: string): string => `Okay, I've stopped setting up the new ${name} goal. Your ${name} goal is still on.`;

/**
 * Second review (17 Nov 2026, finding 6b): "stop saving for a bit". Goals can't be paused by text, so nothing changes; it says what can
 * be done instead (cancel one, asked first; or pause Stash's own messages).
 */
export const savingBreak = (names: string[]): string => names.length === 0
  ? "You've got no goals running, so nothing is being saved. To pause my messages, say \"pause\"."
  : `I can't pause saving yet, so nothing has changed. To stop one goal, say "cancel my ${names[0]} goal" (I'll check first). To pause my messages, say "pause".`;

/** Polish run (rig A row 22): "dont cancel my italy holiday goal": nothing changes, said plainly. */
export const goalStays = (name?: string): string => (name ? `Okay, ${name} stays as it is.` : "Okay, I've left your goals as they are.");

/** Polish run (rig D row 13): a goal's target cannot be changed by text: the way, in one line. */
export const targetChangeWay = (i: { name: string; amount: string; by?: string }): string =>
  `You can't change a goal's target by text yet. Cancel it and set it again: "save ${i.amount} for ${i.name}${i.by ? ` by ${i.by}` : ''}".`;

/** Fix round 1 (review finding 2): "undo" while a goal is being set up stops setting it up; nothing older is touched. */
export const draftUndone = (name?: string): string => (name
  ? `Okay, I've stopped setting up the ${name} goal. Nothing was saved.`
  : "Okay, I've stopped setting up that goal. Nothing was saved.");
