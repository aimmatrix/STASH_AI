// Words for "remind Jay to pay me" (brain/remindTurn.ts). Stash never messages the people who owe (rule C, splitTurn.ts): it gives the
// person one message to forward. Amounts are shown to the penny (pageAmount), names as the person typed them. One '?' at most.
import type { CurrencyCode, Pence } from '../types';
import { pageAmount } from '../split/page';
import { currentCurrency, formatMoney } from '../money';

/** One thing a person still owes: a share of a split or a pay request with their name on it. */
export interface RemindItem { leftMinor: Pence; currency: CurrencyCode; label?: string; claimed: boolean; link?: string }

const amt = (p: Pence, currency: CurrencyCode): string => pageAmount(p, currency);
/** Said without "the" ("for dinner"); anything else gets it ("for the gig"). A shop's own name takes none ("for Nandos"). */
const NO_ARTICLE = /^(?:dinner|lunch|breakfast|brunch|supper|tea|drinks|food|coffee|coffees|takeaway|groceries|shopping|petrol|fuel|rent|bills)$/;
const forLabel = (label?: string): string => (!label ? '' : NO_ARTICLE.test(label.toLowerCase()) || /^\p{Lu}/u.test(label) ? ` for ${label}` : ` for the ${label}`);
const what = (i: RemindItem): string => `${amt(i.leftMinor, i.currency)}${forLabel(i.label)}`;
const andList = (xs: string[]): string => (xs.length <= 1 ? xs[0] ?? '' : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** At most this many things go in one reminder (newest first); the line says how many were left out. */
export const REMIND_MAX_ITEMS = 3;

/**
 * The line before the message to forward: "Jay owes you £30 for dinner. I can't message Jay myself, so forward the next message to them."
 * A share Jay marked as paid on the page is said so ("If it hasn't come in, …"): the person decides whether to send it.
 */
export function remindLine(name: string, items: RemindItem[], more = 0): string {
  const forward = `I can't message ${name} myself, so forward the next message to them.`;
  if (items.length === 1 && items[0].claimed) {
    return `${name} marked the ${what(items[0])} as paid. If it hasn't come in, forward the next message to them as a reminder.`;
  }
  const extra = more > 0 ? ` There ${more === 1 ? 'is 1 more' : `are ${more} more`}: say "who owes me" to see everything.` : '';
  if (items.length === 1) return `${name} owes you ${what(items[0])}. ${forward}${extra}`;
  const currency = items[0].currency;
  const total = items.reduce((n, i) => n + i.leftMinor, 0);
  const sameCurrency = items.every((i) => i.currency === currency);
  const head = sameCurrency ? `${name} owes you ${amt(total, currency)}: ${andList(items.map(what))}.` : `${name} owes you ${andList(items.map(what))}.`;
  return `${head} ${forward}${extra}`;
}

/** The message to forward, written as the person: "Hi Jay, just a reminder about the £30 for dinner. You can pay me here: <link>". */
export function remindForward(name: string, items: RemindItem[]): string {
  if (items.length === 1) {
    const i = items[0];
    return `Hi ${name}, just a reminder about the ${what(i)}.${i.link ? ` You can pay me here: ${i.link}` : ''}`;
  }
  const rows = items.map((i) => `${what(i)}${i.link ? `: ${i.link}` : ''}`);
  return `Hi ${name}, just a reminder about what's still to pay me:\n${rows.join('\n')}`;
}

/**
 * Nothing open with that name. With requests on, how to ask for money; otherwise how to note it. Nothing is saved.
 * "I can't see anything Jay owes you. To ask Jay for money, say "request £20 from Jay"."
 */
/** The "request £20 from Jay" example, per currency (as copy/format.ts exampleMoney does for its own examples). */
const EXAMPLE_OWED: Record<CurrencyCode, Pence> = { GBP: 2_000, NGN: 1_000_000, USD: 2_000, CAD: 2_500 };

export function nothingOwed(name: string, requests: boolean): string {
  // Production readiness (R8-5): the example amount is in the person's own currency, never a hard-coded £.
  const eg = formatMoney(EXAMPLE_OWED[currentCurrency()]);
  return requests
    ? `I can't see anything ${name} owes you. To ask ${name} for money, say "request ${eg} from ${name}".`
    : `I can't see anything ${name} owes you. To keep track of it, say "${name} owes me ${eg}".`;
}
