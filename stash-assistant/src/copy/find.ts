// Wording for Atlas search in the chat (task 10.1). Same rules as the rest of copy: pure functions, every figure comes in as an
// argument, one '?' at most, kind plain words, no shame words. Nothing here is written by a model: the result is composed from
// the checked offers and the engine's own figure (rule A, BUILD-LOOP-RESUME-4).
import type { Pence } from '../types';
import { formatDayMonth, formatDayShort } from '../clock';
import { currentCurrency, formatExact } from '../money';
import { maskAccountLike } from '../engine/categoryLibrary';
import { formatMoney as formatAnyCurrency, minorUnitFactor } from '../search/money';
import { moneyTokens } from '../search/offers';
import { isKnownShop } from '../search/knownShops';
import { FIND_LIMIT, bold, checkMessage, money, moneyLeft } from './format';

/** The offer at the end of a "can I afford it" answer that fits (asked once per item, through the ledger). */
export const FIND_OFFER_LINE = 'Want me to find some?';

/** The first of the two replies: sent at once, before the search runs. */
export function lookingNow(): string {
  return "I'm searching now. I'll get back to you with what I find.";
}

export function stillSearching(): string {
  return "I'm still searching. I'll get back to you when it's ready.";
}

/**
 * Terra round 2 (R4): "any cheaper?" while the search still runs: no second search; the running one already looks at the low end, and
 * keeps to the limit they said.
 */
export function stillLookingCheaper(forWhat: string, limited: boolean): string {
  return `Your search for ${forWhat} is still running. I'll send you the cheapest I find${limited ? ', all under that' : ''}.`;
}

/**
 * An item Stash will not search for: adult products, weapons, vapes and tobacco, alcohol, gambling products (search/blocked.ts; one
 * line for all of them, task 15.2). Advice never gets here: it gets the usual "can't advise" line.
 */
export function findBlocked(): string {
  return "That's not something I can look for, sorry.";
}

/**
 * HOME_COUNTRY_ENABLED markets: how an example limit is typed in each search currency (as search/intent.ts reads it on that search:
 * "$60" is the market's own dollar). Pounds are the run 7 examples, so a UK search reads exactly as before.
 */
const EXAMPLE_LIMITS: Readonly<Record<string, { one: string; lo: string; hi: string }>> = {
  GBP: { one: '£60', lo: '£30', hi: '£50' },
  NGN: { one: '₦60,000', lo: '₦30,000', hi: '₦50,000' },
  USD: { one: '$60', lo: '$30', hi: '$50' },
  CAD: { one: '$60', lo: '$30', hi: '$50' },
  AUD: { one: '$60', lo: '$30', hi: '$50' },
  NZD: { one: '$60', lo: '$30', hi: '$50' },
  EUR: { one: '€60', lo: '€30', hi: '€50' },
  CHF: { one: 'CHF 60', lo: 'CHF 30', hi: 'CHF 50' },
};
const exampleLimits = (currency: string) => EXAMPLE_LIMITS[currency] ?? EXAMPLE_LIMITS.GBP;

/** The search currencies in words, for the lines that name one ("Prices are in Canadian dollars"). Unknown: its ISO code. */
const CURRENCY_WORDS: Readonly<Record<string, string>> = {
  GBP: 'pounds', NGN: 'naira', USD: 'US dollars', CAD: 'Canadian dollars', AUD: 'Australian dollars', NZD: 'New Zealand dollars',
  EUR: 'euros', CHF: 'Swiss francs',
};
export const currencyWords = (currency: string): string => CURRENCY_WORDS[currency] ?? currency;

/** The sentence asked for a search but named nothing to search for. `currency` = the search's (pounds when not given, as before). */
export function findWhat(currency = 'GBP'): string {
  return `What should I look for? Try "find me running shoes under ${exampleLimits(currency).one}".`;
}

/** Live findings L5: a gift with no thing named ("a birthday present for my mum, about 25 quid"): one question, what they like. */
export const GIFT_ASK_LEAD = 'What sort of thing';
export function findGiftWhat(who: 'she' | 'he' | 'they', limit?: string): string {
  const verb = who === 'they' ? 'do they like' : `does ${who} like`;
  return `${GIFT_ASK_LEAD} ${verb}? I'll look for gift ideas${limit ? ` around ${limit}` : ''}.`;
}

/** A typed limit that could not be read whole ("under £ 1 500", "£10-ish"). No limit is guessed. `currency` as findWhat. */
export function findUnclearAmount(currency = 'GBP'): string {
  const e = exampleLimits(currency);
  return `I couldn't read that limit. Try "under ${e.one}" or "${e.lo} to ${e.hi}".`;
}

/**
 * HOME_COUNTRY_ENABLED=1: a limit typed in another currency than the shops where they live price in ("under £50" on a Canadian
 * search). Nothing is converted and nothing is fetched. `place` reads after "in" ('Canada', 'the US').
 */
export function findLimitIn(place: string, currency: string): string {
  return `Shops in ${place} price in ${currencyWords(currency)}, so send your limit in those, like "under ${exampleLimits(currency).one}".`;
}

/** HOME_COUNTRY_ENABLED=1: they live where Stash cannot search yet. `place` reads after "in" ('India', 'the UAE'). No fetch. */
export function findNotThere(place: string): string {
  return `I can't search shops in ${place} yet.`;
}

/**
 * HOME_COUNTRY_ENABLED=1: the result's prices are in another currency than the person's own week, so there is no leave line (Stash
 * never converts or guesses a rate) and this note stands in its place.
 */
export function findPricesIn(currency: string): string {
  return `Prices are in ${currencyWords(currency)}, so I can't say what it leaves in your week.`;
}

/**
 * A price in the search's currency. The person's own currency (or none given): the house format, exactly as before ('£14.99',
 * '₦28,000'). Any other (a HOME_COUNTRY_ENABLED market): that currency's own sign or code ('CA$49.99', '€19.50', 'CHF 49.90'),
 * never the person's own sign.
 */
export function priceIn(minor: Pence, currency?: string): string {
  if (!currency || currency === currentCurrency()) return formatExact(minor);
  return formatAnyCurrency(minor / minorUnitFactor(currency), currency);
}

/** Not a UK pound account: search only covers UK shops for now. */
export function findOnlyUk(): string {
  return 'I can only search UK shops in pounds for now.';
}

/** Search is switched off, has no key, has no model to read pages, or is paused after a provider error. */
/** Hardening C11 (UX-18): searching is switched off for this Stash (SEARCH_ENABLED unset): "yet", never "try again later". */
export function findNotYet(): string {
  return "I can't search shops yet, so I haven't logged that as spending.";
}

/**
 * Search is off for now: paused after a provider error (an hour), or the service's daily ceiling (back at midnight UTC).
 * R8-11 / R7-6 (23 Nov 2026): it says when, like findQuotaUsed, and that the rest of Stash still works. "Tomorrow" is true for both.
 * (The minute's limit has its own line now, findBusy.)
 */
export function findOff(): string {
  return "Shop search is off for now. Ask me again tomorrow, and everything else still works.";
}

/**
 * Production readiness (R7-6, Builder F): search is busy for a minute (the service's per-minute burst, or another of their finds still
 * running). The daily ceiling and the hour's pause keep findOff ("tomorrow").
 */
export function findBusy(): string {
  return "Shop search is busy. Ask me again in a minute, and everything else still works.";
}

/** The person's own daily count is spent. */
export function findQuotaUsed(): string {
  return "That's all the searching I can do for you today. Try again tomorrow.";
}

/** The search failed on our side (the person's count was given back). */
export function findFailed(): string {
  return "I couldn't reach the shops just now. Try again in a bit.";
}

/** Nothing passed the checks: one line and one suggestion, never a made-up option. `cap` is the limit the person typed, if any. */
export function findNothing(i: { cap: Pence | null; inclusive?: boolean; currency?: string }): string {
  const cap = i.cap !== null && i.currency && i.currency !== currentCurrency() ? priceIn(i.cap, i.currency) : i.cap !== null ? money(i.cap) : '';
  return i.cap !== null
    ? `Nothing ${i.inclusive ? 'up to' : 'under'} ${cap} passed my checks, so I won't guess. A higher limit might find some.`
    : 'Nothing I found passed my checks, so I won\'t guess. A plainer name, like "air fryer", might find some.';
}

/** One checked option. `price` is the amount the page text shows (evidence.priceText), `seen` the day the page was read (YYYY-MM-DD),
 *  `total` item + delivery + fees when every part is confirmed, else null. */
export interface FindOptionView {
  title: string;
  price: Pence;
  shop: string;
  url: string;
  seen: string;
  delivery: 'free' | 'extra' | 'unknown';
  total: Pence | null;
  /** The search's currency (HOME_COUNTRY_ENABLED markets). Unset or the person's own: shown in the house format, as before. */
  currency?: string;
}

const MAX_TITLE = 60;
const MAX_SHOP = 30;

/** A title or shop name from a page, tidied: no line breaks, no '?', no markdown, kept short. (shownName adds the money rules.) */
export function tidyName(s: string, max: number): string {
  const one = String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/[?*#|_`<>]/g, '').replace(/\s+/g, ' ').trim();
  if (one.length <= max) return one;
  const cut = one.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.-]+$/, '')}…`;
}

/** Messaging apps turn bare merchant domains into a second homepage preview.
 * Keep the merchant as plain words; the checked product URL is the only link. */
function shopLabel(shop: string): string {
  const names: Record<string, string> = { 'bmstores.co.uk': 'B&M', 'marksandspencer.com': 'Marks & Spencer' };
  return shop.replace(/\b(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?:\/[^\s]*)?/gi,
    (_whole, host: string) => names[host.toLowerCase()] ?? host.split('.')[0].replace(/-/g, ' '));
}

/** One figure, and a range of two ("10-12", "10 to 12"). */
const NUM = String.raw`\d[\d,]*(?:\.\d+)?`;
const RANGE = String.raw`${NUM}(?:\s*(?:-|–|—|to)\s*${NUM})?`;
/**
 * An amount written with a currency sign or code ("£39.99", "~£10", "£10-£12", "GBP 20", "$15"), with a money word after it
 * ("20 pounds", "10–12 quid"), or in pence ("99p", "999p", "9.99p"; a screen resolution such as "1080p" is not pence).
 */
const AMOUNT = String.raw`(?:[~≈]\s*)?(?:(?:[£$€₦]|\b(?:gbp|usd|eur|ngn)\b)\s?${NUM}(?:\s?[km]\b)?(?:\s*(?:-|–|—|to)\s*(?:[£$€₦]\s?)?${NUM}(?:\s?[km]\b)?)?|\b${RANGE}\s?(?:pounds?|quid|pence|gbp|usd|eur|ngn|naira|dollars?|euros?)\b|\b(?!(?:480|576|720|1080|1440|2160|4320)p\b)${NUM}p\b)`;
/** Price words: "was £39.99", "only 9.99", "save £5", "save 20%", "RRP 20". */
const PRICE_WORD = String.raw`(?:was|now|only|just|save|from|rrp|reduced\s+to|down\s+to)`;
/** Each amount becomes CUT, so a figure left touching where one was cut ("9." of "9.99p", "10" of "10-12 quid") can be seen. */
const CUT = '\u0001';
const AMOUNT_RE = new RegExp(String.raw`(?:\b${PRICE_WORD}\s*|\b(?:for|at)\s+)?${AMOUNT}`, 'gi');
const WORD_NUMBER_RE = new RegExp(String.raw`\b${PRICE_WORD}\s+[~≈]?\s*${RANGE}(?:\s?%)?(?:\s+off)?`, 'gi');
/** A figure left right next to a cut amount (joined by nothing, a dash, "to", "or", "and"). */
const LEFT_BESIDE_CUT = new RegExp(String.raw`\d[\d.,]*\s*(?:[-–—~≈/]|to|or|and)?\s*${CUT}|${CUT}\s*(?:[-–—~≈/.,]|to|or|and)?\s*\d`, 'i');
/** A size unit that may follow a decimal: short ones only touching the figure (9.99in, 1.7L), words with or without a space. */
const UNIT_TOUCH = String.raw`(?:l|ml|g|kg|m|cm|mm|in|w|kw|v|oz|lbs?|gb|tb|mah|ghz|mhz|"|”)`;
const UNIT_WORD = String.raw`(?:litres?|liters?|millilitres?|inch(?:es)?|cm|mm|kg|ml|grams?|kilograms?|watts?|volts?|metres?|meters?|ghz|mhz|mah|kw)`;
/** A bare price-shaped figure ("9.99") that is not a size. */
const BARE_PRICE_RE = new RegExp(String.raw`(?<![\d.])\d+\.\d{2}(?![\d.])(?!${UNIT_TOUCH}(?![a-z])|\s?${UNIT_WORD}\b)`, 'i');

/**
 * A page title or shop name as it may be shown beside a checked price (rule A), or null when it cannot be. The model wrote it, so
 * every money amount in it is taken out ("Quest Kettle, was £39.99, only £9.99 today" -> "Quest Kettle, today"), and so are phone
 * numbers, emails and account-like numbers (maskAccountLike). FAIL-SAFE: the option is left out, never shown with an amount nothing
 * checked, when anything that still looks like a price is left: a sign beside a figure, a money token, a bare "9.99" that is not a
 * size, a figure left beside a cut amount ("9." of "9.99p", "10" of "10–12 quid"), or a figure ending in a bare point.
 */
export function shownName(s: string, max: number): string | null {
  const cut = maskAccountLike(String(s ?? ''))
    .replace(/\[(?:number|phone|email)\]/g, ' ')
    .replace(AMOUNT_RE, ` ${CUT} `)
    .replace(WORD_NUMBER_RE, ` ${CUT} `);
  if (LEFT_BESIDE_CUT.test(cut)) return null;
  const stripped = cut
    .split(CUT).join(' ')
    // Symbols left on their own once their figure went ("save 20%" -> "%", "~£10" -> "~").
    .replace(/(^|\s)[~≈%+*/]+(?=\s|$)/g, '$1')
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s+([,;:.!])/g, '$1')
    .replace(/([,;:])(?:\s*[,;:.])+/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:.\-–—/~≈%]+|[\s,;:\-–—/~≈%]+$/g, '');
  const name = tidyName(stripped, max);
  if (!name) return null;
  if (/[£$€₦]\s?\d|\d\s?[£$€₦]/.test(name) || moneyTokens(name, 'GBP').length > 0 || BARE_PRICE_RE.test(name) || /(?<![\d.])\d+\.(?!\d)/.test(name)) return null;
  return name;
}

/** Query words that only track the click: dropped from a shown link. Any other query word keeps the link out (see showableLink). */
const TRACKING_PARAM = /^(?:utm_[a-z_]+|gclid|gclsrc|dclid|fbclid|msclkid|mc_cid|mc_eid|ref|ref_|referrer|tag|affid|aff_id|cmpid|cm_mmc|srsltid|_ga)$/i;

/**
 * The link as it can be shown: https only, tracking words dropped. Null when anything else is left in the query: a '?' would be a
 * second question mark in the message (one '?' a message, PLAN.md 1.2 rule 3), and dropping a real query word ("variant=…") could
 * land on a different product at another price. FAIL-SAFE: that option is left out, never shown with a changed link.
 */
export function showableLink(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  for (const key of [...u.searchParams.keys()]) if (TRACKING_PARAM.test(key)) u.searchParams.delete(key);
  u.hash = '';
  const text = u.toString();
  return text.includes('?') ? null : text;
}

/** Round 6 X item 5: after the name of a shop that is not on the retailer lists (search/knownShops.ts). */
export const CHECK_SHOP = '(check this shop before paying)';

/** 'Quest Kettle: £14.99 at Kettle Shop, plus delivery (seen 12 Nov) https://…'. Null when the link cannot be shown. */
export function optionLine(o: FindOptionView): string | null {
  const link = showableLink(o.url);
  const title = shownName(o.title, MAX_TITLE);
  const shop = shownName(shopLabel(o.shop), MAX_SHOP);
  if (!link || !title || !shop) return null;
  const delivery = o.delivery === 'free' ? ', free delivery' : o.delivery === 'extra' ? ', plus delivery' : ', delivery not shown';
  // Hardening round 6 X item 5 (review LLM-9): a shop on none of the retailer lists is still shown, with this note after its name.
  const check = isKnownShop(link) ? '' : ` ${CHECK_SHOP}`;
  return `${title}: ${priceIn(o.price, o.currency)} at ${shop}${check}${delivery} (seen ${formatDayMonth(o.seen)}) ${link}`;
}

/** The engine's own line: what the cheapest option, delivery included, leaves this week. Only when it fits. */
export function findLeaves(i: { left: Pence; single: boolean }): string {
  return `${i.single ? 'That' : 'The cheapest'}, with delivery, would leave you ${bold(moneyLeft(i.left))} for the rest of the week.`;
}

/**
 * Task 16.2: the head's note on a find answered from memory, by when its prices were checked in the person's own time zone: an earlier
 * calendar day ('yesterday', or the day itself when 2 or more days back), or the same day more than 12 hours ago ('today').
 */
export type FindChecked = 'today' | 'yesterday' | { day: string };
export const FIND_CHECKED_YESTERDAY = ', prices checked yesterday';
export const FIND_CHECKED_EARLIER_TODAY = ', prices checked earlier today';

/** The note itself (', prices checked on Tue 10 Nov' for a day 2 or more days back). */
export function findCheckedNote(c: FindChecked): string {
  return c === 'today' ? FIND_CHECKED_EARLIER_TODAY : c === 'yesterday' ? FIND_CHECKED_YESTERDAY : `, prices checked on ${formatDayShort(c.day)}`;
}

/**
 * The second reply: up to 3 options, one per line, then the engine's leave line when every shown option has a confirmed total and the
 * cheapest fits what is left this week (`remainingWeek`, the engine's figure read when the reply is sent; null = no leave line). Kept inside FIND_LIMIT by dropping options from the
 * end; `checked` (a find answered from memory, task 16.2) adds findCheckedNote to the head; an option line that would break a copy rule on its own (a banned word or a broken value in a page title) is left out, never
 * rewritten. Null when no option can be shown (the caller then sends findNothing).
 */
export function findResult(i: {
  options: FindOptionView[]; remainingWeek: Pence | null; checked?: FindChecked;
  /** A line in the leave line's place (findPricesIn), when the prices are in another currency. */
  note?: string;
  /**
   * A last paragraph after the result (the one-time home question, brain/homeTurn.ts). Options are dropped from the end to make room
   * for it inside FIND_LIMIT; when even one option leaves no room, the result goes without it (the caller checks with endsWith).
   */
  tail?: string;
  /**
   * Terra test (20 Nov 2026): what the search was for ("kettle, under £30"), said first when the result lands after the person has
   * texted again, so it never reads as the answer to that later text.
   */
  forWhat?: string;
}): string | null {
  const lines: { o: FindOptionView; line: string }[] = [];
  for (const o of i.options) {
    const line = optionLine(o);
    // (Length is FIND_LIMIT's job below, not the 600 of an ordinary reply.)
    if (line && checkMessage(line, 'reply').filter((p) => !p.startsWith('too long')).length === 0) lines.push({ o, line });
    if (lines.length === 3) break;
  }
  for (let n = lines.length; n > 0; n--) {
    const shown = lines.slice(0, n);
    const totals = shown.map((x) => x.o.total);
    const cheapest = totals.every((t): t is Pence => t !== null) ? Math.min(...totals) : null;
    const week = i.remainingWeek;
    const left = cheapest !== null && week !== null && week > 0 && week - cheapest >= 0 ? week - cheapest : null;
    const found = i.forWhat ? `${n === 1 ? 'here is one I found' : `here are ${n} I found`}` : `${n === 1 ? 'Here is one I found' : `Here are ${n} I found`}`;
    const head = `${i.forWhat ? `Your search for ${i.forWhat}: ` : ''}${found}${i.checked ? findCheckedNote(i.checked) : ''}:`;
    const text = [head, ...shown.map((x) => x.line), ...(left !== null ? [findLeaves({ left, single: n === 1 })] : []), ...(i.note ? [i.note] : [])].join('\n');
    if (i.tail) {
      const withTail = `${text}\n\n${i.tail}`;
      if (withTail.length <= FIND_LIMIT) return withTail;
      continue;
    }
    if (text.length <= FIND_LIMIT) return text;
  }
  // No room for the tail with even one option: the result as it would be without it.
  return i.tail ? findResult({ ...i, tail: undefined }) : null;
}
