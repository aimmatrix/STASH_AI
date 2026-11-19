// The words for a photo (task 10.3). One or two short sentences, kind and plain, at most one '?' each. Every amount comes in as an
// argument (the receipt's printed total once it has reconciled, or the account's own figures) and is written by the money formatter in
// the person's own currency (the caller runs these inside withCurrency).
import type { CurrencyCode, Pence } from '../types';
import { currentCurrency, formatExact } from '../money';

/**
 * "5 items": the things bought, a line's quantity counted ("Lemonade x2" is two; brain/receiptTurn.ts itemCount). Finish build (19 Nov,
 * live): four lines with one "x2" read as "5 items" against the four on the paper, so when quantities make the count differ from the
 * lines printed, both are said: "5 items on 4 lines".
 */
const items = (n: number, lines?: number): string => `${n} ${n === 1 ? 'item' : 'items'}${lines !== undefined && lines > 0 && lines !== n ? ` on ${lines} ${lines === 1 ? 'line' : 'lines'}` : ''}`;
const whose = (shop: string | null): string => (shop ? `your ${shop} receipt` : 'your receipt');
const Got = (shop: string | null, n: number, lines?: number): string => `Got ${whose(shop)}, ${items(n, lines)}.`;

/** A picture that is not a receipt or a banking app screen. */
export const PHOTO_OTHER_LINE = "That doesn't look like a receipt. I can read receipts from shops and restaurants.";

/**
 * A banking app screen. Task 13.1 replaces this branch (receiptTurn.ts) with reading the payments; until then one line, nothing added.
 */
export const SCREENSHOT_NOT_YET_LINE = "That looks like a banking app screen. I can't add payments from those yet.";

/** A receipt that does not add up to its own total (or could not be read at all), or "no" to its tax question: nothing is kept. */
/** Hardening C19: the model said the shop or the total was not clearly legible. Nothing kept. */
export const RECEIPT_UNCLEAR = "I couldn't read that clearly. Try a sharper photo, or type what it says.";

export const RECEIPT_NOT_RECONCILED_LINE = "I couldn't make that receipt add up to its total. Could you send a flatter photo, or type what you got?";

/**
 * Question 132: lines short of the printed total by a tax-shaped gap (receipts/receipt.ts missingTaxGap). The exact words of the brief:
 * "The items come to £13.20 and the total is £15.20. Add the £2.00 as tax?". Pounds are shown with their pence here (£2.00, not £2), so
 * the three figures read alike and add up on the page; naira stay whole (formatExact).
 */
export function receiptTaxAsk(i: { items: Pence; total: Pence; tax: Pence }): string {
  return `The items come to ${withPence(i.items)} and the total is ${withPence(i.total)}. Add the ${withPence(i.tax)} as tax?`;
}
/**
 * Question 132 rework: a gap of at most 50p in GB is more likely a bag or another small charge than tax ("Add the £0.10 as a charge
 * (like a bag)?"). Kept exactly as a tax yes (one line, never shared).
 */
export function receiptChargeAsk(i: { items: Pence; total: Pence; tax: Pence }): string {
  return `The items come to ${withPence(i.items)} and the total is ${withPence(i.total)}. Add the ${withPence(i.tax)} as a charge (like a bag)?`;
}
const withPence = (p: Pence): string => (currentCurrency() === 'NGN' || Math.round(p) % 100 !== 0 ? formatExact(p) : `${formatExact(p)}.00`);

const CURRENCY_WORD: Record<CurrencyCode, string> = { GBP: 'pounds', NGN: 'naira', CAD: 'Canadian dollars', USD: 'US dollars' };

/** A receipt in a currency Stash does not keep at all ('EUR', 'USD'). (GBP against NGN gets the existing currency line, afford.ts.) */
export function receiptOtherCurrency(i: { code: string; mine: CurrencyCode }): string {
  return `That receipt is in ${i.code} and your Stash is in ${CURRENCY_WORD[i.mine]}, so I haven't added it.`;
}

/** Linked silently to the bank payment or the spend they logged: nothing new is counted. */
export function receiptLinked(i: { shop: string | null; count: number; lines?: number; total: Pence; from: 'bank' | 'cash' }): string {
  const what = i.from === 'bank' ? 'the payment from your bank' : 'what you told me';
  return `${Got(i.shop, i.count, i.lines)} It matches the ${formatExact(i.total)} in ${what}, so it's already counted.`;
}

/** The receipt answered the waiting basket question ("What did you get?"). */
export function receiptAnswersBasket(i: { shop: string | null; count: number; lines?: number; total: Pence }): string {
  return `Thanks, that's ${i.shop ? `your ${i.shop} shop` : 'that shop'}: ${items(i.count, i.lines)} for ${formatExact(i.total)}. It's already counted.`;
}

/** No payment matches: the one question. Nothing is logged without the yes. */
export function receiptAddAsk(i: { shop: string | null; count: number; lines?: number; total: Pence; when: 'today' | 'yesterday' }): string {
  return `${Got(i.shop, i.count, i.lines)} Add this ${formatExact(i.total)} to ${i.when}'s spending?`;
}

/** No payment matches and the receipt is from a day Stash does not add to (older than yesterday, or before the last review). */
export function receiptKeptOnly(i: { shop: string | null; count: number; lines?: number }): string {
  return `${Got(i.shop, i.count, i.lines)} I've kept the items, but I only add spending from today or yesterday.`;
}

/**
 * The same receipt again. Its total is said when the receipt has one (live retest, 19 Nov 2026: a receipt sent again with "how much was
 * this" got only "I already have your Co-op receipt." and the question went unanswered).
 */
export function receiptAlreadyHave(i: { shop: string | null; total?: Pence }): string {
  return i.total !== undefined && i.total > 0 ? `I already have ${whose(i.shop)} (${formatExact(i.total)}).` : `I already have ${whose(i.shop)}.`;
}

/** "No" to "Add this £15.20 to today's spending?". */
export const RECEIPT_NOT_ADDED_LINE = "Okay, I haven't added it. I've kept the items.";

/** "Yes", but the bank payment has come in since the question: linked, nothing logged on top of it. */
export function receiptBankCameIn(i: { total: Pence }): string {
  return `The ${formatExact(i.total)} has just come in from your bank, so it's already counted.`;
}

/** "Yes", but the receipt's spend is already in (they logged it since, or it was linked meanwhile): nothing logged on top of it. */
export function receiptAlreadyCounted(i: { total: Pence }): string {
  return `The ${formatExact(i.total)} is already counted, so I haven't added it again.`;
}

/** A cash log of the same total that does not name the shop: "Is this the £15.20 taxi you told me about?" (one question). */
export function receiptCashAsk(i: { shop: string | null; count: number; lines?: number; total: Pence; what: string | null }): string {
  return `${Got(i.shop, i.count, i.lines)} Is this the ${formatExact(i.total)}${i.what ? ` ${i.what}` : ''} you told me about?`;
}

/** Yes to that: the receipt goes with the log, nothing new is counted. */
export function receiptCashLinked(): string {
  return "Thanks, I've put the receipt with it, so it's already counted.";
}

/**
 * Words beside the photo that name another spend ("also spent £4 on coffee"): only the receipt was read. No question mark: it goes
 * into a reply that may already hold the receipt's one question.
 */
export function captionNotRead(i: { amounts: Pence[] }): string {
  return i.amounts.length === 1
    ? `I've only read the receipt. Send the ${formatExact(i.amounts[0])} on its own and I'll add it.`
    : "I've only read the receipt. Send the other spends on their own and I'll add them.";
}

/** A photo while sign-up is still going: nothing is read. */
export const PHOTO_DURING_SIGNUP_LINE = "I'll read photos once you're set up. Let's finish that first.";
