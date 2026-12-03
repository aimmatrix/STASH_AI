// Pence helpers and money formatting. All money in the prototype is integer
// minor units (pence for GBP, kobo for NGN). The engine never needs to know the
// currency; only formatting and parsing do, and they read it from the user being
// served (withCurrency), defaulting to GBP.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { CurrencyCode, Pence } from './types';

const CURRENT = new AsyncLocalStorage<CurrencyCode>();

/** The currency of the user this code is running for (GBP outside any withCurrency). */
export function currentCurrency(): CurrencyCode {
  return CURRENT.getStore() ?? 'GBP';
}

/** Runs fn with every format/parse call inside it (including across awaits) using this currency. */
export function withCurrency<T>(currency: CurrencyCode | undefined, fn: () => T): T {
  return CURRENT.run(currency ?? 'GBP', fn);
}

// A Canadian or an American sees their own money as plain '$' ('$20', never 'CA$20'): each only ever sees their own currency.
export const CURRENCY_SYMBOL: Record<CurrencyCode, string> = { GBP: '£', NGN: '₦', CAD: '$', USD: '$' };

/** CAD and USD: the dollar currencies (NORTH_AMERICA_BANKS_ENABLED). A '$' typed by one of their people is their own currency. */
export function isDollar(currency: CurrencyCode): boolean {
  return currency === 'CAD' || currency === 'USD';
}

/** '£' or '₦' for the current user. */
export function sym(): string {
  return CURRENCY_SYMBOL[currentCurrency()];
}

const GROUPED = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });

// ---------------------------------------------------------------------------
// THRESHOLDS: every money cut-off, written once per currency (task 2.4). The engine's numbers are minor units, and a pound is
// worth about 2,000 naira, so a limit written as '500' (five pounds) would be five naira for a naira user. Each value here is
// in the currency's own minor units. GBP values are exactly what the code held before this table. NGN values default to about
// 2,000 x the pound value rounded to a clean figure (OWNER QUESTION: confirm or change them; nothing else needs touching).
// USD and CAD (NORTH_AMERICA_BANKS_ENABLED) start from the pound value x about 1.25 (USD) and x about 1.75 (CAD), rounded to tidy
// figures; the "one whole unit" guards (round_step, show_minor_below, event_pool_min) stay one dollar (OWNER QUESTION: confirm them).
// A new money cut-off is added HERE, never as a bare number in the engine, copy, brain or scheduler.
// ---------------------------------------------------------------------------
export const THRESHOLDS = {
  /** The largest single amount a user can type (log, goal or goal top-up). GBP 1,000,000; NGN 2,000,000,000 (goals above N1,000,000 are fine). */
  amount_cap: { GBP: 100_000_000, NGN: 200_000_000_000, USD: 125_000_000, CAD: 175_000_000 },
  /** The step daily and weekly figures are rounded to (floorToPound, ceilToPound, roundToPound): one whole unit of the currency. NGN is also one whole naira (OWNER QUESTION: round naira figures to N100?). */
  round_step: { GBP: 100, NGN: 100, USD: 100, CAD: 100 },
  /** Below this, formatMoney still shows the minor unit ('£4.50'). NGN is pinned at N10 by test/linking.spec.ts ('₦4.50'); real naira amounts are far above it, so naira shows whole naira. */
  show_minor_below: { GBP: 1000, NGN: 1000, USD: 1000, CAD: 1000 },
  /** A bill under this shows its pence ('Netflix £12.99'). Naira never shows kobo, so the NGN value has no visible effect. */
  bill_exact_below: { GBP: 2000, NGN: 4_000_000, USD: 2500, CAD: 3500 },
  /** From this up a week's spent/left figure is rounded to a whole unit in the weekly review (spent up, left down). */
  whole_figure_from: { GBP: 1000, NGN: 2_000_000, USD: 1000, CAD: 1000 },
  /** The weekly review calls a category "about usual" when it is within this much of usual. */
  about_usual_band: { GBP: 300, NGN: 600_000, USD: 400, CAD: 500 },
  /** The weekly review's second bill is named only when it is at least this big. */
  second_bill_min: { GBP: 2000, NGN: 4_000_000, USD: 2500, CAD: 3500 },
  /**
   * Less than this left for an event day and the days after it: no event figure at all. It is a "one whole unit" guard (the figure is
   * floored to whole units, so under one unit it would read 0), not a purchasing-power limit: so NGN is one naira, not 2,000 x. (An existing
   * test, test/memory-product.spec.ts, also runs a naira user on pound-sized figures and needs a figure to show.)
   */
  event_pool_min: { GBP: 100, NGN: 100, USD: 100, CAD: 100 },
  /** An event day's one-off stretch is shown only when it beats the usual day by this much ("under £5 of room is not worth a second number"). */
  event_stretch_min: { GBP: 500, NGN: 1_000_000, USD: 600, CAD: 900 },
  /** SAFE_TO_SPEND_ENABLED: going over today's amount by less than this (and less than a tenth of it) is not worth a text. */
  over_note_min: { GBP: 200, NGN: 400_000, USD: 250, CAD: 350 },
  /** SAFE_TO_SPEND_ENABLED: a day counts as a day out when eating out and entertainment on it come to at least this (a coffee is not a night out). */
  outing_day_min: { GBP: 1000, NGN: 2_000_000, USD: 1250, CAD: 1750 },
  /** The smallest weekly amount Stash suggests putting into a goal when no date is given. */
  goal_min_weekly: { GBP: 100, NGN: 200_000, USD: 100, CAD: 200 },
  /** Less than this left at the end of the week: no "put the rest in a goal" offer. */
  leftover_min: { GBP: 100, NGN: 200_000, USD: 100, CAD: 200 },
  /** The control panel's scripted demo spends are written in these units (3, 15, 40... of them). */
  scenario_unit: { GBP: 100, NGN: 200_000, USD: 100, CAD: 200 },
} as const satisfies Record<string, Record<CurrencyCode, Pence>>;

export type ThresholdName = keyof typeof THRESHOLDS;

/** A money cut-off in the minor units of `currency` (the current user's when not given). */
export function threshold(name: ThresholdName, currency: CurrencyCode = currentCurrency()): Pence {
  return THRESHOLDS[name][currency];
}

/** Pounds (may be fractional) to integer pence. */
export function toPence(pounds: number): Pence {
  return Math.round(pounds * 100);
}

/** Round down to a whole pound (whole naira for a naira user), in minor units. floorToPound(23032) === 23000. */
export function floorToPound(p: Pence): Pence {
  const step = threshold('round_step');
  return Math.floor(p / step) * step;
}

/** Round up to a whole pound (in pence). */
export function ceilToPound(p: Pence): Pence {
  const step = threshold('round_step');
  return Math.ceil(p / step) * step;
}

/** Round half up to a whole pound (in pence). */
export function roundToPound(p: Pence): Pence {
  const step = threshold('round_step');
  return Math.round(p / step) * step;
}

/**
 * The house money format (PLAN.md section 7):
 * whole pounds from £10 up ('£260', '£1,234'), pence under £10 ('£4.50', '£5').
 * Negative amounts get a leading minus ('-£4.50'); copy usually words these instead.
 */
export function formatMoney(p: Pence): string {
  const sign = p < 0 ? '-' : '';
  const abs = Math.abs(Math.round(p));
  const s = sym();
  if (abs >= threshold('show_minor_below')) return `${sign}${s}${GROUPED.format(Math.round(abs / 100))}`;
  if (abs % 100 === 0) return `${sign}${s}${abs / 100}`;
  return `${sign}${s}${(abs / 100).toFixed(2)}`;
}

/** Always to the penny when there are pence: '£12.99', '£1,234.50', '£850'. Naira: whole naira. */
export function formatExact(p: Pence): string {
  const sign = p < 0 ? '-' : '';
  const abs = Math.abs(Math.round(p));
  // Naira is always shown in whole naira with thousands commas, never kobo ('₦1,500,000').
  if (currentCurrency() === 'NGN') return `${sign}${sym()}${GROUPED.format(Math.round(abs / 100))}`;
  const pounds = Math.floor(abs / 100);
  const rest = abs % 100;
  return `${sign}${sym()}${GROUPED.format(pounds)}${rest ? '.' + String(rest).padStart(2, '0') : ''}`;
}

/**
 * Live retest, 3 Dec 2026 (owner's Chase and Monzo): "£29 in all" for a week whose payments came to £29.25, with nothing saying it was
 * rounded. What was SPENT in a period is said to the penny while it is under 100 whole units (the figure a person checks against their
 * banking app); from 100 up it is the house format, whole pounds ('£1,502').
 */
export function formatSpent(p: Pence): string {
  return Math.abs(Math.round(p)) < 100 * 100 ? formatExact(p) : formatMoney(p);
}

// ---------------------------------------------------------------------------
// Reading money out of a user's words. ONE pattern (MONEY_SOURCE) is used by parseMoney and by the amount patterns in
// brain/rules.ts, so they always agree on what an amount is. Amounts come out as minor units (pence or kobo).
//
// What counts:
//  - a sign before the number: '£12', '₦5,000', 'NGN 500000', 'NGN500,000', 'gbp 20' (the sign says the currency);
//  - a word after it: '12 quid', '5 pounds', '500000 NGN', '2000 naira', '5k', '1.5m naira', '1.5 million naira';
//  - a scale (task 8.6): k, thousand and grand (x1,000) with or without a sign or word; m / mn / million (x1,000,000) and bn / billion
//    (x1,000,000,000) ONLY with a sign or a currency word ('2m' alone could be minutes or metres), so '£1.5m', '₦1.5 million', '₦5 thousand',
//    '₦2 billion', '£3 grand' and '1.5m naira' are read whole. A single m must be attached to the number and not followed by a letter or
//    '&' ('£12 M&S', '£5 m and s', '£4.50 M&S meal deal' are not millions);
//  - a bare decimal with two places ('4.50'): the amount's currency is not said.
// Thousands are commas ('₦1,500,000'). A SPACE as the thousands separator counts only in groups of exactly three digits, and only when a
// currency word, a linking word ('on', 'for'), punctuation or the end follows: '₦200 100 times', '£5 10 times' and 'spent 20 on 3 coffees'
// never merge. For NAIRA it counts straight after the sign (with or without a space) or straight before a naira word ('₦ 500 000',
// '500 000 naira'). For POUNDS (task 8.6) it counts when the digits touch the sign ('£1 500 on rent', '£5 000') or come straight before a
// pound word ('1 500 quid'); '£ 500 000' (a space after the sign) is still read as before (£500), and is reported unclear (below).
//
// FAIL-SAFE (a user's sentence: log nothing when unsure). An amount that cannot be read WHOLE is never read as a smaller (or bigger)
// figure: it is not an amount at all, or it is read but flagged, and `hasUnclearMoney` says so, so the rules log nothing and ask:
//  - digits left over after a space ('₦1500 000', '£ 1 500 on rent', '£1500 000');
//  - a scale word the pattern did not take ('₦5 m', '£1.5 m', '₦5 thousands', '£2 mil'; a whole pound amount before a lone 'm' is read
//    as before, '£12 m' is £12, pinned by test/naira.spec.ts);
//  - another thousands separator ('£1'500', '₦5.000.000' reads nothing); a sign or currency word with digits next to it that no amount
//    covers ('£12M&S', '£2,000x');
//  - a range ('£10-15', '£10 to £15', '10–15 quid', 'between £10 and £15', '£10 or £15', '£10/15').
// ---------------------------------------------------------------------------
const SP = '[ \\u00a0\\u2007\\u2009\\u202f]';
const NUM = '(?:\\d{1,3}(?:,\\d{3})+|\\d+)';
// A space between groups of three is read only when what comes after the digits is the end, punctuation, a currency word or a plain linking
// word ('₦500 000 for rent', '£1 500 on rent'): '₦200 100 times' is not ₦200,100 (a count of times), it is unsure, so it is not merged
// (FAIL-SAFE: never a bigger figure).
// DOLLAR_WORDS: read only for a person whose own currency is CAD or USD (NORTH_AMERICA_BANKS_ENABLED); for everyone else the pattern is
// exactly the pound-and-naira one it always was, so a '$' or 'dollars' typed to a pound or naira Stash reads as it always did.
const DOLLAR_WORDS = 'dollars?|bucks?|cad|usd';
const spFollow = (extra: string) => `(?=${SP}*$|[.,;:!?)]|${SP}+(?:on|for|at|in|to|and|from|per|each|by|with|via|today|yesterday|tonight|this|last|naira|ngn|quid|pounds?|gbp${extra})\\b)`;
const spaced = (extra: string) => `\\d{1,3}(?:${SP}\\d{3})+(?![\\d])${spFollow(extra)}`;
const numSp = (extra: string) => `(?:\\d{1,3}(?:,\\d{3})+|${spaced(extra)}|\\d+)`;
const NUM_SP = numSp('');
const WORD = 'quid|pounds?|gbp|naira|ngn';
// k, thousand, grand, mn, million, bn and billion may follow a space ('£2 k', '₦1.5 million', '₦5 thousand'); a single m only counts when it is
// attached to the number ('£1.5m') and is not followed by a letter, a digit or an '&' that does not start another amount: '£12 M&S',
// '£1M&S', '£5 m and s' and '£4.50 M&S meal deal' are not millions, but '₦1.5m&₦2m' is still ₦1.5m (the '&' there starts a second amount).
// The '&' rule lives on the single m ONLY: every other amount may be followed by '&' ('£2,000&£500', '£12&change' are £2,000 and £12).
const M_ALONE = 'm(?![a-z0-9_]|&(?!\\s*[£₦\\d]))';
const SCALE = 'k|thousand|grand|mn|million|bn|billion';
const MULT = (s: string) => `(?:(?<m${s}>${M_ALONE}|\\s?(?:${SCALE})))?`;
const END = '(?![a-z0-9_])';
// WHOLE closes the number (after any decimal part): no digit and no ',', '.' or apostrophe followed by a digit may come next. So when
// something later in a pattern fails (a letter straight after the amount), the regex can NEVER back off to a shorter reading of the same
// number: '£2,000x' is nothing (never £2), '£12.505' is nothing (never £12 or £12.50), '₦1,50' is nothing (never ₦1), '£1'500' is nothing.
// FAIL-SAFE (a user's sentence): an amount we cannot read whole reads as nothing, never as a smaller (or bigger) figure.
const WHOLE = "(?![\\d]|[.,'’]\\d)";
/** The amount pattern with named groups (scanning). */
const MONEY_NAMED = [
  // 1. a pound sign first: '£12', '£1.5m', 'gbp20k', '£1 500' (spaced thousands only when the digits touch the sign)
  `(?<pre>£|(?<![a-z])gbp)(?:(?<n1>${NUM_SP})|\\s(?<n1s>${NUM}))(?:\\.(?<f1>\\d{1,2}))?${WHOLE}${MULT('1')}${END}`,
  // 1b. a naira sign first: '₦1.5m', 'NGN 500,000', '₦ 500 000'
  `(?<pre2>₦|(?<![a-z])ngn)\\s?(?<n1b>${NUM_SP})(?:\\.(?<f1b>\\d{1,2}))?${WHOLE}${MULT('1b')}${END}`,
  // 2. a space-grouped number straight before a currency word: '500 000 naira', '1 500 quid'
  `(?<![\\d.,£₦'’])(?<n2n>\\d{1,3}(?:${SP}\\d{3})+(?![\\d]))(?:\\.(?<f2n>\\d{1,2}))?${WHOLE}\\s*(?<w2n>${WORD})${END}`,
  // 3. a word or a scale after it: '12 quid', '500000 NGN', '5k', '5 thousand', '1.5m naira'
  `(?<![\\d.,£₦'’])(?<n2>${NUM})(?:\\.(?<f2>\\d{1,2}))?${WHOLE}(?:(?<m2>${M_ALONE}|\\s*(?:${SCALE}))(?:\\s*(?<w2>${WORD}))?|\\s*(?<w3>${WORD}))${END}`,
  // 4. a bare decimal with two places: '4.50', '1,200.50'
  `(?<![\\d.,'’])(?<n3>${NUM})\\.(?<f3>\\d{2})${WHOLE}\\b`,
].join('|');
/**
 * The same pattern for a person whose own money is dollars (CAD or USD): a dollar sign first ('$20', 'C$20', 'CA$20', 'US$20', 'CAD 20',
 * 'usd20'), and 'dollars' / 'bucks' / 'cad' / 'usd' after a number. '$' and 'dollars' are their own currency; C$/CA$/CAD is Canadian and
 * US$/USD American, so the other dollar is "another currency" the way '€20' is.
 */
const DOLLAR_NUM_SP = numSp(`|${DOLLAR_WORDS}`);
const DOLLAR_WORD = `${WORD}|${DOLLAR_WORDS}`;
const MONEY_NAMED_DOLLAR = [
  `(?<pre>£|(?<![a-z])gbp)(?:(?<n1>${DOLLAR_NUM_SP})|\\s(?<n1s>${NUM}))(?:\\.(?<f1>\\d{1,2}))?${WHOLE}${MULT('1')}${END}`,
  `(?<pre2>₦|(?<![a-z])ngn)\\s?(?<n1b>${DOLLAR_NUM_SP})(?:\\.(?<f1b>\\d{1,2}))?${WHOLE}${MULT('1b')}${END}`,
  `(?<pre3>(?<![a-z])(?:ca|c|us)\\$|\\$|(?<![a-z])(?:cad|usd))(?:(?<n1c>${DOLLAR_NUM_SP})|\\s(?<n1cs>${NUM}))(?:\\.(?<f1c>\\d{1,2}))?${WHOLE}${MULT('1c')}${END}`,
  `(?<![\\d.,£₦$'’])(?<n2n>\\d{1,3}(?:${SP}\\d{3})+(?![\\d]))(?:\\.(?<f2n>\\d{1,2}))?${WHOLE}\\s*(?<w2n>${DOLLAR_WORD})${END}`,
  `(?<![\\d.,£₦$'’])(?<n2>${NUM})(?:\\.(?<f2>\\d{1,2}))?${WHOLE}(?:(?<m2>${M_ALONE}|\\s*(?:${SCALE}))(?:\\s*(?<w2>${DOLLAR_WORD}))?|\\s*(?<w3>${DOLLAR_WORD}))${END}`,
  `(?<![\\d.,$'’])(?<n3>${NUM})\\.(?<f3>\\d{2})${WHOLE}\\b`,
].join('|');
/** The same pattern with no capturing groups, to embed in a larger expression without shifting its own group numbers. */
export const MONEY_SOURCE = MONEY_NAMED.replace(/\(\?<(?![=!])[a-z0-9]+>/g, '(?:');
const MONEY_SOURCE_DOLLAR = MONEY_NAMED_DOLLAR.replace(/\(\?<(?![=!])[a-z0-9]+>/g, '(?:');
/** MONEY_SOURCE for the current person: the dollar pattern for a CAD or USD person, the pound-and-naira one (unchanged) for anyone else. */
export function moneySource(currency: CurrencyCode = currentCurrency()): string {
  return isDollar(currency) ? MONEY_SOURCE_DOLLAR : MONEY_SOURCE;
}

/** One amount found in a text. `currency` is set only when the text said which one. */
export interface MoneyMention { pence: Pence; currency?: CurrencyCode; index: number; end: number }

const CURRENCY_OF: Record<string, CurrencyCode> = {
  '£': 'GBP', gbp: 'GBP', quid: 'GBP', pound: 'GBP', pounds: 'GBP', '₦': 'NGN', ngn: 'NGN', naira: 'NGN',
  'c$': 'CAD', 'ca$': 'CAD', cad: 'CAD', 'us$': 'USD', usd: 'USD',
};
/** Said with no country: the person's own dollars (read only by the dollar pattern, so only for a CAD or USD person). */
const OWN_DOLLAR = new Set(['$', 'dollar', 'dollars', 'buck', 'bucks']);
const MULTIPLIER: Record<string, number> = {
  k: 1000, thousand: 1000, grand: 1000, m: 1_000_000, mn: 1_000_000, million: 1_000_000, bn: 1_000_000_000, billion: 1_000_000_000,
};
const LEFTOVER = new RegExp(`^${SP}\\d{3}(?!\\d)`);
const LEFTOVER_RUN = new RegExp(`^(?:${SP}*[\\d.,]*\\d)+[\\p{L}\\p{N}_]*`, 'u');
const LEADING_DIGITS = new RegExp(`\\d${SP}+$`);
/**
 * Digits left over after a pound amount that a reader could take as its thousands ('£ 1 500 on rent', '£1500 000', '£1 500 rent', '£5 000
 * car'): three digits after a space, unless a count or a unit follows them ('£5 100 times', '£20 200 miles', '£12 200ml', '£15 100%':
 * test/naira.spec.ts pins those as the first amount). Rework round 1: any word may follow, not only a linking word.
 */
const CUT_AFTER = new RegExp(`^${SP}\\d{3}(?![\\d])(?!${SP}*(?:%|(?:times?|x|miles?|km|kms|metres?|meters?|calories|cals?|kcal|ml|l|g|kg|grams?|steps|people|followers|views|points|pages|words|minutes?|mins?|hours?|hrs?|days?|weeks?|seconds?|secs?)(?![a-z])))`, 'i');
/** A scale word straight after an amount that the pattern did not take: '₦5 m', '£1.5 m', '₦5 thousands', '£2 mil', '£3 bil'. */
const SCALE_AFTER = /^\s*(?:m|mil|mill|mio|mln|mn|millions?|b|bil|bn|billions?|thousands?|grand|k|tn|trillions?)(?![a-z0-9_])/i;
/** A shop written with an '&' or 'and' between two letters ('m&s', 'm and s', "m'n's", 'b&q'): a name, not a scale. */
const SHOP_AFTER = /^\s*[a-z]\s*(?:&|and|'?n'?)\s*[a-z](?![a-z0-9_])/i;
/** Two figures given as a range or a choice ('£10-15', '£10 to £15', '£10 or 15', '£10/15'): which one was spent is not said. */
const RANGE_AFTER = /^\s*(?:-|–|—|~|\/|to|or|till|until)\s*(?:£|₦|gbp|ngn)?\s?\d/i;
const RANGE_AFTER_DOLLAR = /^\s*(?:-|–|—|~|\/|to|or|till|until)\s*(?:£|₦|gbp|ngn|cad|usd|(?:ca|c|us)?\$)?\s?\d/i;
const RANGE_BEFORE = /\d\s?(?:k|m|bn)?\s*(?:-|–|—|~|\/|to|or)\s*$/i;
const BETWEEN = /\bbetween\s+(?:£|₦|gbp\s?|ngn\s?)?\d[\d,.]*\s?(?:k|m|bn|quid|pounds?|naira)?\s+and\s+(?:£|₦|gbp\s?|ngn\s?)?\d/i;
const BETWEEN_DOLLAR = /\bbetween\s+(?:£|₦|gbp\s?|ngn\s?|cad\s?|usd\s?|(?:ca|c|us)?\$)?\d[\d,.]*\s?(?:k|m|bn|quid|pounds?|naira|dollars?|bucks?)?\s+and\s+(?:£|₦|gbp\s?|ngn\s?|cad\s?|usd\s?|(?:ca|c|us)?\$)?\d/i;
/** A currency sign, or a currency word, with a digit next to it: an amount must cover it, or the text holds an amount we could not read. */
const SIGN_DIGIT = /(?:£|₦|(?<![a-z])(?:gbp|ngn))\s?\d|\d\s?(?:quid|pounds?|naira|ngn|gbp)(?![a-z])/gi;
const SIGN_DIGIT_DOLLAR = /(?:£|₦|\$|(?<![a-z])(?:gbp|ngn|cad|usd))\s?\d|\d\s?(?:quid|pounds?|naira|ngn|gbp|dollars?|bucks?|cad|usd)(?![a-z])/gi;

// "at 8.30", "the 7.45 train", "till 6.30", "8.30 pm", "the 7.30 showing": a time of day, not a price. A price follows a doing word
// ("spent 4.50") or has a sign. (A price after "the" or before one of these nouns is read as a time: FAIL-SAFE, nothing is logged.)
const TIME_BEFORE = /\b(?:at|by|around|until|till|before|after|about|from|@|the)\s*$/i;
const TIME_AFTER = /^\s*(?:am|pm|a\.m\.?|p\.m\.?|o'?clock|ish|train|bus|tram|coach|flight|ferry|showing|screening|film|movie|show|performance|meeting|call|class|lesson|session|appointment|game|match|kick-?off|booking|reservation|slot|service|lecture|shift|tonight|this evening)(?![a-z])/i;
/** '8.30' read as a time: an hour 0-23 and minutes 00-59, with 'at/by/until...' before it or 'am/pm' after it. A price like '12.99' (99 is not a minute) is never a time. */
function isClockTime(text: string, start: number, end: number, hour: string, minute: string | undefined): boolean {
  if (minute === undefined || Number(hour) > 23 || Number(minute) > 59) return false;
  return TIME_BEFORE.test(text.slice(0, start)) || TIME_AFTER.test(text.slice(end));
}

/** Every amount in a text, and whether some amount in it could not be read whole (FAIL-SAFE list above). */
function scanMoney(text: string): { found: MoneyMention[]; unclear: boolean } {
  const own = currentCurrency();
  const dollar = isDollar(own);
  const re = new RegExp(dollar ? MONEY_NAMED_DOLLAR : MONEY_NAMED, 'gi');
  const rangeAfter = dollar ? RANGE_AFTER_DOLLAR : RANGE_AFTER;
  const out: MoneyMention[] = [];
  let unclear = false;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const g = m.groups ?? {};
    const whole = (g.n1 ?? g.n1s ?? g.n1b ?? g.n1c ?? g.n1cs ?? g.n2n ?? g.n2 ?? g.n3 ?? '0').replace(/[,\s    ]/g, '');
    const frac = g.f1 ?? g.f1b ?? g.f1c ?? g.f2n ?? g.f2 ?? g.f3;
    const mult = (g.m1 ?? g.m1b ?? g.m1c ?? g.m2 ?? '').trim().toLowerCase();
    const word = (g.w2n ?? g.w2 ?? g.w3 ?? '').toLowerCase();
    const pre = (g.pre ?? g.pre2 ?? g.pre3 ?? '').toLowerCase();
    const sign = pre || word;
    const after = text.slice(m.index + m[0].length);
    // A million or a billion alone is not money ('2m', '5 m'): it needs a sign or a currency word.
    if ((MULTIPLIER[mult] ?? 0) >= 1_000_000 && !sign) continue;
    const currency = !sign ? undefined : dollar && OWN_DOLLAR.has(sign) ? own : CURRENCY_OF[sign];
    if (currency === 'NGN') {
      // FAIL-SAFE (naira only): digits left over after a space ('₦1500 000', '₦200 100 times') are ambiguous: not an amount. The scan
      // then skips the whole run of leftover digits (and anything attached to them), so the END of an unclear number ('₦1 500k' ->
      // '500k', '₦1500 500 naira' -> '500 naira') is never read as an amount of its own: that would be a smaller figure than written.
      if (LEFTOVER.test(after)) {
        re.lastIndex = m.index + m[0].length + (LEFTOVER_RUN.exec(after)?.[0].length ?? 0);
        unclear = true;
        continue;
      }
    }
    // FAIL-SAFE: an amount before a currency word or scale, straight after other digits and a space ('1 5000 naira', '1500 500 quid',
    // '3 12 quid') may be the end of a longer spaced number: unclear, so not an amount (never a smaller figure than written).
    if (!pre && (word || mult) && LEADING_DIGITS.test(text.slice(0, m.index))) { unclear = true; continue; }
    // FAIL-SAFE (task 8.6): a scale word the pattern did not take ('₦5 m', '£1.5 m', '₦5 thousands'): the figure may be a million times
    // bigger, so it is not an amount. A shop name ('£5 m and s', 'b&q') is not a scale. A whole pound amount before a lone 'm' ('£12 m')
    // is read as before (test/naira.spec.ts pins it), and so is every amount whose scale was taken ('£2 k').
    if (!mult && SCALE_AFTER.test(after) && !SHOP_AFTER.test(after)) {
      const loneM = /^\s*m(?![a-z0-9_])/i.test(after);
      if (!(loneM && currency === 'GBP' && frac === undefined)) { unclear = true; continue; }
    }
    // A bare decimal with no sign or word ('8.30') that is written as a clock time ('at 8.30', '8.30 pm') is a time, not money.
    // FAIL-SAFE (a user's sentence): a time we mistake for money would be logged as a spend, so it is read as no amount.
    if (g.n3 !== undefined && isClockTime(text, m.index, m.index + m[0].length, whole, frac)) continue;
    let p = Number(whole) * 100 + (frac ? Number(frac.padEnd(2, '0')) : 0);
    if (mult) p *= MULTIPLIER[mult];
    if (!Number.isFinite(p) || p <= 0 || !Number.isSafeInteger(p)) continue;
    // Read, but not whole for certain: digits left after a pound amount ('£ 1 500 on rent'), or one end of a range ('£10-15').
    if (currency !== 'NGN' && CUT_AFTER.test(after)) unclear = true;
    if (rangeAfter.test(after) || RANGE_BEFORE.test(text.slice(0, m.index))) unclear = true;
    out.push({ pence: p, ...(currency ? { currency } : {}), index: m.index, end: m.index + m[0].length });
  }
  if ((dollar ? BETWEEN_DOLLAR : BETWEEN).test(text)) unclear = true;
  // A sign or currency word with a digit beside it that no amount covers ('£12M&S', '£2,000x', '£1'500', '1'500 quid'): not read whole.
  for (const s of text.matchAll(dollar ? SIGN_DIGIT_DOLLAR : SIGN_DIGIT)) {
    const at = s.index ?? 0;
    if (!out.some((x) => at >= x.index && at < x.end)) unclear = true;
  }
  return { found: out, unclear };
}

/** Every amount in a text, left to right. */
export function moneyMentions(text: string): MoneyMention[] {
  return scanMoney(text).found;
}

/**
 * True when the text holds an amount that cannot be read whole (FAIL-SAFE list above: digits left after a space, a scale word not taken,
 * another thousands separator, a sign no amount covers, a range). The rules log nothing for such a sentence and ask instead.
 */
export function hasUnclearMoney(text: string): boolean {
  return scanMoney(text).unclear;
}

/**
 * Parse the first money amount in free text ('₦5,000' and '5000 naira' too): '£12', '12.50', '£1,200', '4.50 coffee',
 * '12 quid', '£2k', '₦1.5m', 'NGN 500000', '₦ 500 000'. Returns positive minor units, or null when there is no amount.
 */
export function parseMoney(text: string): Pence | null {
  return moneyMentions(text)[0]?.pence ?? null;
}

/**
 * The first amount in `text` that is written in a currency other than `mine` ('₦500,000' on a pound account, '£20' or '20 quid'
 * on a naira one), or null. A bare number has no currency, so it is never foreign: it uses the account's.
 */
export function foreignMoney(text: string, mine: CurrencyCode = currentCurrency()): (MoneyMention & { currency: CurrencyCode }) | null {
  // FAIL-SAFE (task 8.6): a text with an amount that cannot be read whole ('£ 1 500' to a naira person) never has a figure shown back
  // from it (that would be £1): no currency line; the rules then give the not-sure line and log nothing.
  const scan = scanMoney(text);
  if (scan.unclear) return null;
  const found = scan.found.find((m) => m.currency !== undefined && m.currency !== mine);
  return found ? { ...found, currency: found.currency as CurrencyCode } : null;
}

/** An amount shown in a given currency, whoever is being served ('₦500,000' for a pound user's mistyped naira). */
export function formatIn(currency: CurrencyCode, p: Pence): string {
  return withCurrency(currency, () => formatMoney(p));
}
