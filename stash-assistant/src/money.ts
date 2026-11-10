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

export const CURRENCY_SYMBOL: Record<CurrencyCode, string> = { GBP: '£', NGN: '₦' };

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
// A new money cut-off is added HERE, never as a bare number in the engine, copy, brain or scheduler.
// ---------------------------------------------------------------------------
export const THRESHOLDS = {
  /** The largest single amount a user can type (log, goal or goal top-up). GBP 1,000,000; NGN 2,000,000,000 (goals above N1,000,000 are fine). */
  amount_cap: { GBP: 100_000_000, NGN: 200_000_000_000 },
  /** The step daily and weekly figures are rounded to (floorToPound, ceilToPound, roundToPound): one whole unit of the currency. NGN is also one whole naira (OWNER QUESTION: round naira figures to N100?). */
  round_step: { GBP: 100, NGN: 100 },
  /** Below this, formatMoney still shows the minor unit ('£4.50'). NGN is pinned at N10 by test/linking.spec.ts ('₦4.50'); real naira amounts are far above it, so naira shows whole naira. */
  show_minor_below: { GBP: 1000, NGN: 1000 },
  /** A bill under this shows its pence ('Netflix £12.99'). Naira never shows kobo, so the NGN value has no visible effect. */
  bill_exact_below: { GBP: 2000, NGN: 4_000_000 },
  /** From this up a week's spent/left figure is rounded to a whole unit in the weekly review (spent up, left down). */
  whole_figure_from: { GBP: 1000, NGN: 2_000_000 },
  /** The weekly review calls a category "about usual" when it is within this much of usual. */
  about_usual_band: { GBP: 300, NGN: 600_000 },
  /** The weekly review's second bill is named only when it is at least this big. */
  second_bill_min: { GBP: 2000, NGN: 4_000_000 },
  /**
   * Less than this left for an event day and the days after it: no event figure at all. It is a "one whole unit" guard (the figure is
   * floored to whole units, so under one unit it would read 0), not a purchasing-power limit: so NGN is one naira, not 2,000 x. (An existing
   * test, test/memory-product.spec.ts, also runs a naira user on pound-sized figures and needs a figure to show.)
   */
  event_pool_min: { GBP: 100, NGN: 100 },
  /** An event day's one-off stretch is shown only when it beats the usual day by this much ("under £5 of room is not worth a second number"). */
  event_stretch_min: { GBP: 500, NGN: 1_000_000 },
  /** The smallest weekly amount Stash suggests putting into a goal when no date is given. */
  goal_min_weekly: { GBP: 100, NGN: 200_000 },
  /** Less than this left at the end of the week: no "put the rest in a goal" offer. */
  leftover_min: { GBP: 100, NGN: 200_000 },
  /** The control panel's scripted demo spends are written in these units (3, 15, 40... of them). */
  scenario_unit: { GBP: 100, NGN: 200_000 },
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
 * The house money format (PLAN.md section 9):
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

// ---------------------------------------------------------------------------
// Reading money out of a user's words. ONE pattern (MONEY_SOURCE) is used by parseMoney and by the amount patterns in
// brain/rules.ts, so they always agree on what an amount is. Amounts come out as minor units (pence or kobo).
//
// What counts:
//  - a sign before the number: '£12', '₦5,000', 'NGN 500000', 'NGN500,000', 'gbp 20' (the sign says the currency);
//  - a word after it: '12 quid', '5 pounds', '500000 NGN', '2000 naira', '5k', '1.5m naira', '1.5 million naira';
//  - k (thousand) with or without a sign or word; m / mn / million (million) ONLY with a sign or a currency word ('2m' alone could be
//    minutes or metres), so '£1.5m', '₦1.5m', '₦1.5 million' and '1.5m naira' are 1,500,000. A single m must be attached to the
//    number and not followed by a letter or '&' ('£12 M&S', '£5 m and s', '£4.50 M&S meal deal' are not millions);
//  - a bare decimal with two places ('4.50'): the amount's currency is not said.
// Thousands are commas ('₦1,500,000'). A SPACE as the thousands separator ('₦ 500 000', '500 000 naira') counts only for NAIRA
// (never for pounds), only straight after the naira sign or straight before a naira word, only in groups of exactly three digits,
// and only when a currency word, a linking word ('on', 'for'), punctuation or the end follows: '₦200 100 times', '£5 10 times' and
// 'spent 20 on 3 coffees' never merge. FAIL-SAFE: when digits after a space are left over on a naira amount ('₦1500 000'), the text
// is ambiguous, so it is not an amount at all (a user's sentence we are unsure of logs nothing; the caller asks).
// ---------------------------------------------------------------------------
const SP = '[ \\u00a0\\u202f]';
const NUM = '(?:\\d{1,3}(?:,\\d{3})+|\\d+)';
// A space between groups of three is read ONLY for naira (a pound user's "£5 100 times" is £5 and "100 times", as it always was), and
// only when what comes after the digits is the end, punctuation, a currency word or a plain linking word ('₦500 000 for rent'):
// '₦200 100 times' is not ₦200,100 (a count of times), it is unsure, so it is not merged (FAIL-SAFE: never a bigger figure).
const SP_FOLLOW = `(?=${SP}*$|[.,;:!?)]|${SP}+(?:on|for|at|in|to|and|from|per|each|by|with|via|today|yesterday|tonight|this|last|naira|ngn)\\b)`;
const NUM_SP = `(?:\\d{1,3}(?:,\\d{3})+|\\d{1,3}(?:${SP}\\d{3})+(?![\\d])${SP_FOLLOW}|\\d+)`;
const WORD = 'quid|pounds?|gbp|naira|ngn';
// k, mn and million may follow a space ('£2 k', '₦1.5 million'); a single m only counts when it is attached to the number ('£1.5m')
// and is not followed by a letter, a digit or an '&' that does not start another amount: '£12 M&S', '£1M&S', '£5 m and s' and
// '£4.50 M&S meal deal' are not millions, but '₦1.5m&₦2m' is still ₦1.5m (the '&' there starts a second amount). The '&' rule lives on
// the single m ONLY: every other amount may be followed by '&' ('£2,000&£500', '£12&change' are £2,000 and £12).
const M_ALONE = 'm(?![a-z0-9_]|&(?!\\s*[£₦\\d]))';
const MULT = (s: string) => `(?:(?<m${s}>${M_ALONE}|\\s?(?:k|mn|million)))?`;
const END = '(?![a-z0-9_])';
// WHOLE closes the number (after any decimal part): no digit and no ',' or '.' followed by a digit may come next. So when something later
// in a pattern fails (a letter straight after the amount), the regex can NEVER back off to a shorter reading of the same number:
// '£2,000x' is nothing (never £2), '£12.505' is nothing (never £12 or £12.50), '₦1,50' is nothing (never ₦1).
// FAIL-SAFE (a user's sentence): an amount we cannot read whole reads as nothing, never as a smaller (or bigger) figure.
const WHOLE = '(?![\\d]|[.,]\\d)';
/** The amount pattern with named groups (scanning). */
const MONEY_NAMED = [
  // 1. a pound sign first: '£12', '£1.5m', 'gbp20k'
  `(?<pre>£|(?<![a-z])gbp)\\s?(?<n1>${NUM})(?:\\.(?<f1>\\d{1,2}))?${WHOLE}${MULT('1')}${END}`,
  // 1b. a naira sign first: '₦1.5m', 'NGN 500,000', '₦ 500 000'
  `(?<pre2>₦|(?<![a-z])ngn)\\s?(?<n1b>${NUM_SP})(?:\\.(?<f1b>\\d{1,2}))?${WHOLE}${MULT('1b')}${END}`,
  // 2. a space-grouped number straight before a naira word: '500 000 naira'
  `(?<![\\d.,£₦])(?<n2n>\\d{1,3}(?:${SP}\\d{3})+(?![\\d]))(?:\\.(?<f2n>\\d{1,2}))?${WHOLE}\\s*(?<w2n>naira|ngn)${END}`,
  // 3. a word or k/m after it: '12 quid', '500000 NGN', '5k', '1.5m naira'
  `(?<![\\d.,£₦])(?<n2>${NUM})(?:\\.(?<f2>\\d{1,2}))?${WHOLE}(?:(?<m2>${M_ALONE}|\\s*(?:k|mn|million))(?:\\s*(?<w2>${WORD}))?|\\s*(?<w3>${WORD}))${END}`,
  // 4. a bare decimal with two places: '4.50', '1,200.50'
  `(?<![\\d.,])(?<n3>${NUM})\\.(?<f3>\\d{2})${WHOLE}\\b`,
].join('|');
/** The same pattern with no capturing groups, to embed in a larger expression without shifting its own group numbers. */
export const MONEY_SOURCE = MONEY_NAMED.replace(/\(\?<(?![=!])[a-z0-9]+>/g, '(?:');

/** One amount found in a text. `currency` is set only when the text said which one. */
export interface MoneyMention { pence: Pence; currency?: CurrencyCode; index: number; end: number }

const CURRENCY_OF: Record<string, CurrencyCode> = {
  '£': 'GBP', gbp: 'GBP', quid: 'GBP', pound: 'GBP', pounds: 'GBP', '₦': 'NGN', ngn: 'NGN', naira: 'NGN',
};
const MULTIPLIER: Record<string, number> = { k: 1000, m: 1_000_000, mn: 1_000_000, million: 1_000_000 };
const LEFTOVER = new RegExp(`^${SP}\\d{3}(?!\\d)`);
const LEFTOVER_RUN = new RegExp(`^(?:${SP}*[\\d.,]*\\d)+[\\p{L}\\p{N}_]*`, 'u');
const LEADING_DIGITS = new RegExp(`\\d${SP}+$`);

// "at 8.30", "the 7.45 train", "till 6.30", "8.30 pm", "the 7.30 showing": a time of day, not a price. A price follows a doing word
// ("spent 4.50") or has a sign. (A price after "the" or before one of these nouns is read as a time: FAIL-SAFE, nothing is logged.)
const TIME_BEFORE = /\b(?:at|by|around|until|till|before|after|about|from|@|the)\s*$/i;
const TIME_AFTER = /^\s*(?:am|pm|a\.m\.?|p\.m\.?|o'?clock|ish|train|bus|tram|coach|flight|ferry|showing|screening|film|movie|show|performance|meeting|call|class|lesson|session|appointment|game|match|kick-?off|booking|reservation|slot|service|lecture|shift|tonight|this evening)(?![a-z])/i;
/** '8.30' read as a time: an hour 0-23 and minutes 00-59, with 'at/by/until...' before it or 'am/pm' after it. A price like '12.99' (99 is not a minute) is never a time. */
function isClockTime(text: string, start: number, end: number, hour: string, minute: string | undefined): boolean {
  if (minute === undefined || Number(hour) > 23 || Number(minute) > 59) return false;
  return TIME_BEFORE.test(text.slice(0, start)) || TIME_AFTER.test(text.slice(end));
}

/** Every amount in a text, left to right. */
export function moneyMentions(text: string): MoneyMention[] {
  const re = new RegExp(MONEY_NAMED, 'gi');
  const out: MoneyMention[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const g = m.groups ?? {};
    const whole = (g.n1 ?? g.n1b ?? g.n2n ?? g.n2 ?? g.n3 ?? '0').replace(/[,   ]/g, '');
    const frac = g.f1 ?? g.f1b ?? g.f2n ?? g.f2 ?? g.f3;
    const mult = (g.m1 ?? g.m1b ?? g.m2 ?? '').trim().toLowerCase();
    const word = (g.w2n ?? g.w2 ?? g.w3 ?? '').toLowerCase();
    const pre = (g.pre ?? g.pre2 ?? '').toLowerCase();
    const sign = pre || word;
    // 'm' / 'million' alone is not money ('2m', '5 m'): it needs a sign or a currency word.
    if (MULTIPLIER[mult] === 1_000_000 && !sign) continue;
    const currency = sign ? CURRENCY_OF[sign] : undefined;
    if (currency === 'NGN') {
      // FAIL-SAFE (naira only): digits left over after a space ('₦1500 000', '₦200 100 times') are ambiguous: not an amount. The scan
      // then skips the whole run of leftover digits (and anything attached to them), so the END of an unclear number ('₦1 500k' ->
      // '500k', '₦1500 500 naira' -> '500 naira') is never read as an amount of its own: that would be a smaller figure than written.
      const after = text.slice(m.index + m[0].length);
      if (LEFTOVER.test(after)) {
        re.lastIndex = m.index + m[0].length + (LEFTOVER_RUN.exec(after)?.[0].length ?? 0);
        continue;
      }
      // FAIL-SAFE (naira only): a naira-word amount straight after other digits and a space ('1 5000 naira', '1500 500 naira') may be
      // the end of a longer spaced number: unclear, so not an amount (never a smaller figure than written).
      if (!pre && LEADING_DIGITS.test(text.slice(0, m.index))) continue;
    }
    // A bare decimal with no sign or word ('8.30') that is written as a clock time ('at 8.30', '8.30 pm') is a time, not money.
    // FAIL-SAFE (a user's sentence): a time we mistake for money would be logged as a spend, so it is read as no amount.
    if (g.n3 !== undefined && isClockTime(text, m.index, m.index + m[0].length, whole, frac)) continue;
    let p = Number(whole) * 100 + (frac ? Number(frac.padEnd(2, '0')) : 0);
    if (mult) p *= MULTIPLIER[mult];
    if (!Number.isFinite(p) || p <= 0 || !Number.isSafeInteger(p)) continue;
    out.push({ pence: p, ...(currency ? { currency } : {}), index: m.index, end: m.index + m[0].length });
  }
  return out;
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
  const found = moneyMentions(text).find((m) => m.currency !== undefined && m.currency !== mine);
  return found ? { ...found, currency: found.currency as CurrencyCode } : null;
}

/** An amount shown in a given currency, whoever is being served ('₦500,000' for a pound user's mistyped naira). */
export function formatIn(currency: CurrencyCode, p: Pence): string {
  return withCurrency(currency, () => formatMoney(p));
}
