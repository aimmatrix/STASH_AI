// Run 10 task 28 (CONVO_TOPIC_ENABLED=1 only): the lines Stash says about a kept subject ("I want to go to Dubai"). Same rules as the
// rest of copy: pure functions, every figure comes in as an argument, one '?' at most, kind plain words.
import type { Pence } from '../types';
import { money } from './format';

/** A trip with no time said yet. */
export const ASK_WHEN = 'When are you thinking of going?';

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
