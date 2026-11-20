// Run 10 task 28 (CONVO_TOPIC_ENABLED=1 only): the lines Stash says about a kept subject ("I want to go to Dubai"). Same rules as the
// rest of copy: pure functions, every figure comes in as an argument, one '?' at most, kind plain words.
import type { Pence } from '../types';
import { money } from './format';

/** A trip with no time said yet. */
export const ASK_WHEN = 'When are you thinking of going?';

/**
 * Intent push (20 Nov 2026, owner on the demo): "I want to go to Dubai in July" was handed to a model, which answered with the person's
 * OTHER goal ("To reach your £600 goal for your Dubai trip by 1 Mar…"). A new subject is now opened by code: said back, then the one
 * thing missing is asked. `when` is the time as the person gave it ("in July", "in 4 weeks").
 */
export function opening(t: { kind: 'trip' | 'purchase' | 'plan'; label: string; when?: { text: string } }, o: { asked?: boolean } = {}): string {
  // (A question about it, "can I afford a new phone?", needs only the cost to be answered: asked plainly, as before.)
  if (o.asked && !(t.kind === 'trip' && !t.when)) return ASK_COST;
  if (t.kind === 'trip' && !t.when) return `${t.label}, nice. When are you thinking of going?`;
  if (t.kind === 'trip') return `${t.label} ${t.when!.text}, nice. I'll work out how it fits your money. Roughly how much will it cost all in?`;
  return `${t.label.charAt(0).toUpperCase()}${t.label.slice(1)}${t.when ? ` ${t.when.text}` : ''}, got it. I'll work out how it fits your money. Roughly how much will it cost?`;
}

/** The cost is the one thing missing ("can I afford it", or only the when was given). */
export const ASK_COST = 'Roughly how much will it cost?';

/** A reply that fills nothing, with no model: keeps the subject going, never the "Did you mean" menu. */
export const KEEP_GOING = "Tell me roughly what it costs and I'll check it against your week.";

/** The goal offer, once per subject, after the cost answer. */
export const GOAL_OFFER = 'Want me to make it a savings goal?';

/** A no to the goal offer. */
export const GOAL_DECLINED = "No problem, I won't set one up.";

/** A reply that fills nothing, with no model, once the cost is known. */
export function costKnown(i: { label: string }): string {
  return `Okay. Ask "can I afford it" any time and I'll check the ${i.label} against your week.`;
}

/** Two figures given as a range or a choice ("£800 or £1000"): never added up or picked for them. */
export function whichCost(i: { low: Pence; high: Pence }): string {
  return `Is it nearer ${money(i.low)} or ${money(i.high)}?`;
}

/** A cost above the most Stash works with in one go (THRESHOLDS.amount_cap). */
export const COST_TOO_LARGE = "That's more than I can work out in one go. Try a smaller amount?";
