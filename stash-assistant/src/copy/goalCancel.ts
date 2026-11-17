// Hardening C13: what Stash says when a goal is cancelled by rule (brain/goalCancel.ts). The cancel itself is copy/messages.ts
// goalUpdate 'cancelled' ("Okay, I've dropped Holiday. Your week is back to £1,360.").

/** Several goals and none named. */
export const whichGoal = (names: string[]): string => `Which goal? You've got ${names.slice(0, 4).join(', ')}. Say "cancel my ${names[0]} goal".`;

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
