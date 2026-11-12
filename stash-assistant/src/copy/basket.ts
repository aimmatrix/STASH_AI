// The basket question's words (task 10.2). Task 10.4 adds the priced reply here.
// Each question holds exactly one '?' and rides another message (scheduler.ts withQuestion), so it has no greeting of its own.
// Amounts come from the bank payment, written by the engine's money formatter in the person's own currency.
import type { Pence } from '../types';
import { formatExact } from '../money';

/** How many usual items the "Same as usual (…)?" question names. */
export const USUAL_ITEMS_SHOWN = 3;

/**
 * "You were at Tesco again, £15.20. What did you get? A quick list or a photo of the receipt works."
 * `photos`: a receipt photo can be read (MEDIA_ENABLED); otherwise only a list is offered.
 */
export function basketQuestion(i: { shop: string; amount: Pence; photos: boolean }): string {
  return `You were at ${i.shop} again, ${formatExact(i.amount)}. What did you get? A quick list${i.photos ? ' or a photo of the receipt' : ''} works.`;
}

/** "Tesco again, £15.20. Same as usual (milk, bread, chicken)?" */
export function basketSameAsUsual(i: { shop: string; amount: Pence; items: string[] }): string {
  return `${i.shop} again, ${formatExact(i.amount)}. Same as usual (${i.items.slice(0, USUAL_ITEMS_SHOWN).join(', ')})?`;
}

/** The options of the "Same as usual?" question (the open question has none: a list or a photo answers it). */
export const SAME_AS_USUAL_OPTIONS = ['Yes, same as usual', 'No, something else'] as const;

/**
 * The note in the answer's acknowledgement ("Got it, <note> Your week stays £230."). Each starts with "I" so it joins "Got it,".
 * No figure and no question: the answer changes nothing in the week.
 */
export function basketNoted(i: { shop: string; how: 'list' | 'usual' | 'nothing' }): string {
  if (i.how === 'usual') return `I've noted your usual ${i.shop} shop.`;
  if (i.how === 'list') return `I've noted what you got at ${i.shop}.`;
  return "I'll leave that one.";
}

/** A typed spend while a basket question waits, that may be the same shop: "Is that part of the £15.20 at Tesco?" */
export function basketPartOf(i: { shop: string; amount: Pence }): string {
  return `Is that part of the ${formatExact(i.amount)} at ${i.shop}?`;
}
