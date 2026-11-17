// Hardening C12: after a text that stood alone while a goal was being set up (brain/router.ts routeParked), the goal is offered again in
// one line, with a way out. One question each.

/** The goal set aside, by what it waits for. `name` absent: "your goal". */
export function goalStill(awaiting: 'name' | 'target' | 'date' | 'confirm', name?: string, wholeWeek = false): string {
  const goal = name ? `the ${name} goal` : 'your goal';
  // (wholeWeek, hardening C2: a goal that would take the whole week has no "start it" option.)
  if (awaiting === 'confirm') return wholeWeek ? `Still want ${goal}? Reply 2 to change it, or 3 to cancel.` : `Still want ${goal}? Reply 1 to start it, or 3 to cancel.`;
  if (awaiting === 'date') return `Still setting up ${goal}: by when? Reply with a month like "March", SKIP, or CANCEL.`;
  if (awaiting === 'target') return `Still setting up ${goal}: how much? Or reply CANCEL.`;
  return 'Still setting up a goal: what is it for? Or reply CANCEL.';
}

/** Something new was opened instead, so the goal being set up is let go. */
export function goalLetGo(name?: string): string {
  return name ? `I've left the ${name} goal for now. Start it again any time.` : "I've left that goal for now. Start it again any time.";
}

/** Hardening C7 (UX-1): a bare yes or number after Stash's question timed out. Nothing saved. */
export const TIMED_OUT = "That question timed out, so I haven't saved anything. Tell me again and I'll ask afresh.";

/** Hardening C8 (UX-5): "cancel" while a question waited (a split's "who with?", a set-up question). The question is closed. */
export const DROPPED = 'Okay, dropped that.';

/** Hardening C10 (UX-17): a message plainly in another language. */
export const ENGLISH_ONLY = 'I only understand English for now. Try "I spent £12 on lunch" or "help".';
