import type { Question } from '../types';
import { withCurrency } from '../money';
import { exampleAmount, singleQuestionMark } from './format';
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

/** Fix round 3 (H3): a text not understood while a question was open: the question is asked again under this line, never dropped. */
export const NOT_CAUGHT = "I didn't catch that.";
/** Polish run (rig B row 37): a bare yes or number after Stash's question closed (something else was said since). Nothing changed. */
export const QUESTION_CLOSED = "That question has closed, so I haven't changed anything. Ask me again if you still want it.";

/**
 * Fix round 1 (review finding 4): a question that waited under "Undo …? Reply yes or no." and is not asked again (it timed out on its
 * own clock, or the reply was a message of its own) is let go, in one line. Nothing was saved from it.
 */
/** Merge M3 (MR1b F1): a "did you mean" menu offering to log a spend, let go by a text of its own. */
export function menuLetGo(amount: string): string {
  return `I haven't logged the ${amount}.`;
}
/** Merge M3 (MR1b F1): "Is that the £12 … from your bank?" let go by a text of its own. */
export const SAME_PAYMENT_LET_GO = "I've kept both.";

/** Terra round 6 (G6): an owe read back and let go unsaved ("Mate owes you £15 for petrol. Shall I save it?"): never called a split. */
export function oweLetGo(who: string, amount: string, label?: string): string {
  return `I haven't saved ${who} owing you ${amount}${label ? ` for ${label}` : ''}. Say it again if you still want it.`;
}

export function heldLetGo(kind: 'goal' | 'split' | 'other', name?: string): string {
  if (kind === 'goal') return goalLetGo(name);
  if (kind === 'split') return "I've let the split question go, so that split isn't saved. Say it again if you still want it.";
  return "I've let the earlier question go, so nothing was saved from it.";
}

/**
 * Fix round 2 (N3): a bare answer to a send-money read-back (or its details or "which one" question) after Stash had sent something else
 * since: the question was closed, nothing was set up.
 */
export const SENT_SINCE_SEND = "I'd sent you something else since, so I haven't sent anything. Say it again if you still want to.";
/** Fix round 2 (N3): the same for the person's own payee details read back ("Put it on your split pages?"): nothing was saved. */
export const SENT_SINCE_PAYEE = "I'd sent you something else since, so I haven't saved anything. Say it again if you still want to.";
/** Fix round 2 (N1): a bare answer to a menu that was dropped when Stash asked something newer. Nothing was done from it. */
export const MENU_CLOSED = "That menu closed when I asked you something else, so I haven't done anything from it. Say it again if you still want it.";

/** Hardening C8 (UX-5): "cancel" while a question waited (a split's "who with?", a set-up question). The question is closed. */
export const DROPPED = 'Okay, dropped that.';

/** Hardening C10 (UX-17): a message plainly in another language. */
export const englishOnlyLine = (): string => `I only understand English for now. Try "I spent ${exampleAmount(1_200, 'lunch')} on lunch" or "help".`;
// R8-5: kept for callers not yet moved to the function above; it is the pound form only (a naira user must get the function's).
export const ENGLISH_ONLY = withCurrency('GBP', englishOnlyLine);

/** Hardening round 3: "cancel" or "never mind" while a set-up question waited. That question is skipped. */
export const SETUP_LEFT = "OK, I'll leave that one.";

/**
 * Hardening round 3: a set-up question offered again in one line after a text that was something of its own. One question, its numbers
 * named, and a way out.
 */
export function setupStill(q: Question): string {
  const options = q.options.map((o) => `${o.key} for ${lowerFirst(o.label)}`);
  const pick = options.length ? ` Reply ${options.length > 1 ? `${options.slice(0, -1).join(', ')} or ${options[options.length - 1]}` : options[0]}, or SKIP.` : ' Or reply SKIP.';
  return `Still open: ${singleQuestionMark(q.prompt)}${pick}`;
}

/** Fix round 5 (H4): "dunno" / "not sure" to a set-up question: asked again once, with one line of help. Nothing is picked. */
export function setupDontKnow(q: Question): string {
  const options = q.options.map((o) => `${o.key} for ${lowerFirst(o.label)}`);
  const pick = options.length ? ` Reply ${options.length > 1 ? `${options.slice(0, -1).join(', ')} or ${options[options.length - 1]}` : options[0]}, or SKIP.` : ' Or reply SKIP.';
  return `No problem. Pick the closest, or SKIP and I'll leave it out. ${singleQuestionMark(q.prompt)}${pick}`;
}

/** Review fix 2 (finding 6): "any questions for me?" with nothing waiting on them. */
export const NOTHING_OPEN = "Nothing's waiting on you right now. Ask me anything about your money.";

/** Hardening round 3: the "How much a week should I plan on?" offered again in one line. */
export const setupAmountStillLine = (): string => `Still open: how much a week should I plan on? Reply with an amount like ${exampleAmount(15_000, 'weekly')}, or SKIP.`;
// R8-5: kept for callers not yet moved to the function above; it is the pound form only (a naira user must get the function's).
export const SETUP_AMOUNT_STILL = withCurrency('GBP', setupAmountStillLine);

function lowerFirst(s: string): string {
  return /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
}

/** Terra fix (20 Nov 2026, T2#E1): "did you actually save that trip thing?" with the goal still waiting for a yes. */
export const goalNotStarted = (name: string): string => `Not yet: the ${name} goal isn't started. Reply 1 to start it, or 3 to cancel.`;
/** Terra fix: the goal asked about is running. */
export const goalRunning = (name: string, saved: string, target: string): string => `Yes, ${name} is running: ${saved} of ${target} saved so far.`;
/** Terra fix: no goal started, none waiting. */
export const noGoalStartedLine = (): string => `No, I haven't started a goal. Say something like "save ${exampleAmount(50_000, 'goal')} for a trip by June" and I'll set it up.`;
// R8-5: kept for callers not yet moved to the function above; it is the pound form only (a naira user must get the function's).
export const NO_GOAL_STARTED = withCurrency('GBP', noGoalStartedLine);
/** Terra fix (T5#8): "what was the question again" with nothing asked. */
export const NOTHING_ASKED = "I haven't asked you anything just now. Ask me anything about your money.";

// Owner test, 21 Nov 2026 (brain/shelf.ts): a question set aside unanswered is kept, so a reply to it later picks it back up.
/** The kept question's one line, on iMessage and WhatsApp (where a message can be replied to): said instead of the let-go line. */
export const KEPT_ASIDE = "I've put the earlier question aside, so nothing's saved from it yet. Reply to it whenever you're ready.";
/** The same for a split read-back. */
export const KEPT_SPLIT = "I've put the split question aside, so that split isn't saved yet. Reply to it whenever you're ready.";
/** Added after another item's own let-go line ("I haven't logged the £12."), when that item is kept. */
export const KEPT_SUFFIX = "Reply to it whenever you're ready.";
/** A send-money read-back picked back up (an inline reply, or a while later): always asked again before anything happens. */
export const RESUME_SEND = 'Picking that payment back up. To be safe, here it is again:';
/** A send-money read-back answered long after it was asked, with nothing in between: asked again, fresh. */
export const STALE_SEND = 'That was a while ago, so to be safe, here it is again:';
/** A set-aside question offered again once the thing that replaced it is over, or asked for ("where were we"). */
export const STILL_FROM_EARLIER = 'Still open from earlier:';
