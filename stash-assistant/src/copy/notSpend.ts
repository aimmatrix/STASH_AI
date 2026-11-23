// Hardening C17: "split £60 dinner" with nobody named is never a £60 spend labelled "split dinner" (rig T2 SPLIT-3).
import type { Pence } from '../types';
import { currentCurrency, formatExact, formatMoney, withCurrency } from '../money';
import type { CurrencyCode } from '../types';
import { exampleAmount } from './format';

/** Splitting is on: who with, as a sentence that works. Nothing logged. */
export const splitWho = (amount: Pence, what: string): string =>
  `Who are you splitting the ${formatExact(amount)} with? Say "split ${formatExact(amount)} ${what} with Jay".`.replace(/  +/g, ' ');

/** Hardening round 4 (rig R3-T2 SPLIT-10): "I split a pizza" with no amount and nobody named. Nothing logged. */
export const splitHowMuchLine = (): string => `How much was it, and who with? Say "split ${exampleAmount(2_400, 'lunch')} pizza with Jay".`;
// R8-5: kept for callers not yet moved to the function above; it is the pound form only (a naira user must get the function's).
export const SPLIT_HOW_MUCH = withCurrency('GBP', splitHowMuchLine);

/** Splitting is off: nothing logged, and how to log it if it was all theirs. */
export const splitOff = (amount: Pence, what: string): string =>
  `I can't split bills yet, so I haven't counted ${formatExact(amount)}. If it was all yours, say "spent ${formatExact(amount)}${what ? ` on ${what}` : ''}".`;

/** "Jay paid 10" with no split or IOU for Jay. Nothing logged; both ways to say it are given. */
export const whoPaid = (name: string, amount: Pence): string =>
  `Did ${name} pay you back ${formatExact(amount)}? Say "${name} paid me back ${formatExact(amount)}". If you spent it, say "spent ${formatExact(amount)} on…".`;

/** Hardening round 3 (rig T5 EDGE-2): a long text that ends in a spend. Nothing logged until a yes. */
export const longSpendAsk = (amount: Pence, label?: string): string => `Did you spend ${formatExact(amount)}${label ? ` on ${label}` : ''}? Reply yes or no.`;

/** Hardening round 3 (rig T5 EDGE-26): "Bill paid me" with no amount and nothing Bill owes. Nothing saved. */
export const paidHowMuch = (name: string): string => `How much did ${name} pay you? Say "${name} paid me back ${exampleAmount(1_000, 'haircut')}".`;

/** Hardening C1 (rig T5): "spent -£5 on lunch". Nothing logged. */
/** Merge M3 (Part 3): "spent £5 on no": a reply word is never what was bought. Nothing logged; how to say it. */
export function replyWordThing(amount: string): string {
  return `I haven't logged the ${amount}: what was it on? Say it like "spent ${amount} on lunch".`;
}
export const negativeLine = (): string => `I can't log a negative amount. If you got money back, say "got ${exampleAmount(500, 'haircut')} back from Tesco".`;
// R8-5: kept for callers not yet moved to the function above; it is the pound form only (a naira user must get the function's).
export const NEGATIVE = withCurrency('GBP', negativeLine);

/** Hardening C1 (live 8.3): "spent €20 on lunch" on a pound account. Nothing logged. `mine` is the account's money in words ("pounds"). */
export const otherCurrency = (typed: string, mine: string): string => `I only count ${mine}, so I haven't counted ${typed}. Tell me the amount in ${mine}.`;

/**
 * Hardening round 5 (rig R4-T1 GOAL-9, GOAL-10): a wish to buy something ("buy a new phone", "I want a new phone, around £600"). Nothing
 * logged, no goal started: the way to save for it, with their price, or an example one. `example` is the example price's text ("£300").
 */
export const wish = (item: string, price: string): string => `Want to save for it? Say "save ${price} for ${/^[aeiou]/.test(item) ? 'an' : /[^s]s$/.test(item) ? 'some' : 'a'} ${item}".`;

/** Terra fix (20 Nov 2026, T5#14): a spend far bigger than their usual week is checked before it is counted. */
export const bigSpendAsk = (amount: string, label?: string): string => `That's a big one: ${amount}${label ? ` on ${label}` : ''}. Shall I count it? Reply yes or no.`;
/** Terra fix (T5#21): a work cost they will claim back is left out of their week unless they say to count it. */
export const claimBackAsk = (amount: string, label?: string): string => `You'll claim that back, so I've left ${amount}${label ? ` on ${label}` : ''} out of your week. Want it counted anyway? Reply yes or no.`;
/** Terra round 2 (R5): "dont count it" (or no) to the claim-back question: it stays out. */
export const claimBackKept = (amount: string, label?: string): string => `Okay, the ${amount}${label ? ` on ${label}` : ''} stays out.`;
/** Terra fix (T4#29): a partner's spend on a joint card is the household's money: asked, never assumed either way. */
export const jointCardAsk = (amount: string, label?: string): string => `Was that from money you share? Reply yes to count ${amount}${label ? ` on ${label}` : ''}, or no to leave it out.`;
/** Terra fix (T5#36): a conversion asked for. Nothing logged. */
const MONEY_WORD: Record<CurrencyCode, string> = { GBP: 'pounds', NGN: 'naira', USD: 'US dollars', CAD: 'Canadian dollars' };
/** R8-5: the account's own money, in words ("pounds" for a pound account, "naira" for a naira one). */
export const convertLine = (currency: CurrencyCode = currentCurrency()): string => `I can't convert between currencies, so I haven't logged anything. I count spending in ${MONEY_WORD[currency]}.`;
// R8-5: kept for callers not yet moved to the function above; it is the pound form only (a naira user must get the function's).
export const CONVERT_LINE = convertLine('GBP');
/** Terra fix (T5#13): "spent 0 on lunch". */
export const zeroSpendLine = (): string => `${formatMoney(0)} is nothing to log, so I haven't added anything.`;
// R8-5: kept for callers not yet moved to the function above; it is the pound form only (a naira user must get the function's).
export const ZERO_SPEND = withCurrency('GBP', zeroSpendLine);
/** Terra fix (T5#15): "spent 12.345 on coffee": the figure to the penny is asked about. */
export const pennyAsk = (amount: string, label?: string): string => `Did you mean ${amount}${label ? ` on ${label}` : ''}? Reply yes or no.`;
