// The basket question's words (task 10.2) and the priced reply (task 10.4).
// Each question holds exactly one '?' and rides another message (scheduler.ts withQuestion), so it has no greeting of its own.
// Amounts come from the bank payment, written by the engine's money formatter in the person's own currency.
// The priced reply is composed here from checked evidence only (rule A): no model writes any of it, so no price can be altered on
// the way out. Every figure comes in as an argument; every shown price says where it came from.
import type { IsoDay, LoyaltyScheme, Pence } from '../types';
import { formatExact } from '../money';
import { formatDayMonth } from '../clock';
import { joinList } from '../engine/questions';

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

/** Run 7 final review, finding 1: the yes to "Is that part of…?" after the spend was logged: it is taken back out. No question. */
export function basketPartOfTakenOut(i: { amount: Pence }): string {
  return `Okay, I've taken the ${formatExact(i.amount)} back out.`;
}

/** The no to "Is that part of…?" after the spend was logged: it stays counted. No question. */
export function basketPartOfKept(i: { amount: Pence }): string {
  return `Okay, the ${formatExact(i.amount)} stays as its own spend.`;
}

// ---- task 10.4 --------------------------------------------------------------------------------------------------------------------

/**
 * A bare "1" or "yes" to the open "What did you get?" (it has no options): asked once more, plainly, with its one '?'
 * (10.2 reviewer note a: never "Just reply with the number").
 */
export function basketWhatAgain(i: { photos: boolean }): string {
  return `What did you get? A quick list${i.photos ? ' or a photo of the receipt' : ''} works.`;
}

/** How a loyalty price is named in a line ("£1.10 with Clubcard"). */
const LOYALTY_WORD: Record<LoyaltyScheme, string> = {
  clubcard: 'Clubcard', nectar: 'Nectar', more: 'More Card', lidl_plus: 'Lidl Plus', asda_rewards: 'Asda Rewards',
};

/** The reply's one question when a loyalty price was found and Stash does not know whether the person has the card. */
export function loyaltyAsk(scheme: LoyaltyScheme): string {
  switch (scheme) {
    case 'clubcard': return 'Do you have a Clubcard?';
    case 'nectar': return 'Do you have a Nectar card?';
    case 'more': return 'Do you have a More Card?';
    case 'lidl_plus': return 'Do you use Lidl Plus?';
    case 'asda_rewards': return 'Do you use Asda Rewards?';
  }
}

/** The answer to "Do you have a Clubcard?". */
export function loyaltyNoted(i: { scheme: LoyaltyScheme; has: boolean }): string {
  return i.has ? `Noted, I'll lead with ${LOYALTY_WORD[i.scheme]} prices.` : "Noted, I'll stick to the regular prices.";
}

/** One priced line as the reply shows it. Every amount is evidence (or the person's own typed price), never worked out by a model. */
export interface BasketLineView {
  /** The person's own words for it ('pizzas'). */
  name: string;
  quantity: number;
  /** Where the price came from: their receipt, their own typed price, the shared book, or a page read online. */
  from: 'receipt' | 'typed' | 'book' | 'search';
  /** Shown as "about" (everything but the person's own receipt matched whole, and their own typed price). */
  about: boolean;
  /** The typed line as typed (from 'typed'). */
  typedLine?: Pence;
  /** The regular price of one, and the loyalty price of one with its scheme (not 'typed'). */
  regular?: Pence;
  loyalty?: Pence;
  scheme?: LoyaltyScheme;
  /** The person has the card: the loyalty price leads. */
  leadLoyalty: boolean;
  /** The day the price was seen (the receipt's day, the book row's, the page's). */
  seen?: IsoDay;
  /** Question 118: at a small-format shop this price is the main shop's ("Tesco price; Express can be higher"). */
  fallback?: { main: string; format: string };
}

/**
 * Brands spelt with a capital inside the word. The basket keeps the person's words in lower case, so without these "McVitie's
 * digestives" came back as "Mcvitie's digestives" (live basket check, 17 Nov 2026). Keyed by the word's letters only.
 */
const BRAND_SPELLINGS: Readonly<Record<string, string>> = {
  mcvities: "McVitie's", mccoys: "McCoy's", kitkat: 'KitKat', 'm&s': 'M&S', pg: 'PG',
};

/** 'Pizzas', 'Warburtons toastie': the person's words with a capital, nothing that would read as a question or as formatting. */
export function shownItem(name: string): string {
  const s = name.replace(/[?*#|_`<>]/g, '').replace(/\s+/g, ' ').trim()
    .split(' ').map((w, i, all) => {
      const key = w.toLowerCase().replace(/[^\p{L}\p{N}&]/gu, '');
      // "PG" only as PG Tips: "pg" alone could be anything.
      if (key === 'pg' && (all[i + 1] ?? '').toLowerCase() !== 'tips') return w;
      return BRAND_SPELLINGS[key] ?? w;
    }).join(' ');
  return s ? s.charAt(0).toLocaleUpperCase('en-GB') + s.slice(1) : s;
}

/**
 * 'Milk £1.65 (your receipt, 3 Nov)'; 'Chicken £5.50 (you said)'; 'Bread about £1.40, or £1.10 with Clubcard (seen 5 Nov)';
 * at Tesco Express from Tesco's rows (question 118): 'Bread about £1.40 (Tesco price; Express can be higher, seen 5 Nov)';
 * with the card: 'Bread about £1.10 with Clubcard, £1.40 without (seen 5 Nov)'; 'Pizzas x2 about £3.50 each (seen online 12 Nov)'.
 */
export function basketLine(v: BasketLineView): string {
  const name = `${shownItem(v.name)}${v.quantity > 1 ? ` x${v.quantity}` : ''}`;
  if (v.from === 'typed') return `${name} ${formatExact(v.typedLine ?? 0)} (you said)`;
  const each = v.quantity > 1 ? ' each' : '';
  const about = v.about ? 'about ' : '';
  const regular = formatExact(v.regular ?? 0);
  let price = `${about}${regular}${each}`;
  if (v.loyalty !== undefined && v.scheme) {
    const card = `${formatExact(v.loyalty)}${each} with ${LOYALTY_WORD[v.scheme]}`;
    price = v.leadLoyalty ? `${about}${card}, ${regular} without` : `${about}${regular}${each}, or ${card}`;
  }
  const when = v.seen ? formatDayMonth(v.seen) : '';
  const mark = v.from === 'receipt' ? `your receipt${when ? `, ${when}` : ''}` : v.from === 'book' ? `seen ${when}` : `seen online ${when}`;
  const fallback = v.fallback ? `${v.fallback.main} price; ${v.fallback.format} can be higher, ` : '';
  return `${name} ${price} (${fallback}${mark.trim()})`;
}

/** The header of the priced reply. */
export function basketPricedHead(i: { shop: string }): string {
  return `Here's what I could price from your ${i.shop} shop:`;
}

/** Items with no evidence: listed, never estimated. `more`: how many are not named (the reply ran out of room). */
export function basketUnknown(i: { names: string[]; more: number }): string {
  const names = i.names.map((n) => shownItem(n).toLowerCase());
  if (names.length === 0) return `No price yet for ${i.more} more.`;
  return `No price yet for ${joinList(i.more > 0 ? [...names, `${i.more} more`] : names)}.`;
}

/**
 * What the priced lines come to, against the bank's total. Never a total that claims to be the bank's: the bank's figure is named as
 * theirs, and the lines' sum is what the lines come to.
 */
export function basketCovered(i: { covered: Pence; bankTotal: Pence; shop: string; about: boolean }): string {
  const covered = `${i.about ? 'about ' : ''}${formatExact(i.covered)}`;
  return i.covered <= i.bankTotal
    ? `That comes to ${covered} of your ${formatExact(i.bankTotal)} at ${i.shop}.`
    : `Those come to ${covered}, and your bank shows ${formatExact(i.bankTotal)}.`;
}

/** The one insight: the same item cheaper at another shop (from the book or the person's own receipts). */
export function basketCheaperAt(i: { name: string; shop: string; amount: Pence; seen: IsoDay }): string {
  return `${shownItem(i.name)} was ${formatExact(i.amount)} at ${i.shop} on ${formatDayMonth(i.seen)}.`;
}

/** The other insight: the line that came to the most (no figure: it is already in its line). */
export function basketBiggest(i: { name: string }): string {
  return `${shownItem(i.name)} was the biggest part of it.`;
}
