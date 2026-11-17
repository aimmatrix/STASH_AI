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
