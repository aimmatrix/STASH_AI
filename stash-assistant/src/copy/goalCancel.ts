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

/**
 * Owner phone test, 17 Nov 2026: several goals could be the one meant. ONE question, the goals as numbered lines, answered by a number,
 * "the first", a name or a figure (brain/goalResolve.ts readGoalPick), with a way out. It never suggests a phrase to type (the old
 * "Say "cancel my Italy holiday goal"" was itself ambiguous and looped). At most 4 goals are offered.
 */
export function whichGoal(goals: Pick<Goal, 'name' | 'saved' | 'target'>[], o: { action: 'cancel' | 'add'; amount?: Pence } = { action: 'cancel' }): string {
  const shown = goals.slice(0, 4);
  const head = o.action === 'cancel' ? 'Which goal should I cancel?' : o.amount !== undefined ? `Which goal should the ${money(o.amount)} go into?` : 'Which goal should it go into?';
  return `${head}\n${shown.map((g, i) => `${i + 1} ${goalChoice(g)}`).join('\n')}\nReply ${replyNumbers(shown.length)}, or "never mind".`;
}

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
