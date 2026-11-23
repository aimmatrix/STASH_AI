// Formatting helpers and the message checker for chat copy (PLAN.md sections 1.2 and 1.3).
// Pure functions only: no I/O, no clock reads, no randomness.
import type { Category, CurrencyCode, IsoDay, OutboundKind, Pence, Question } from '../types';
import { diffDays, formatDayShort } from '../clock';
import { currentCurrency, formatExact, formatMoney, threshold } from '../money';

/** House money format: '£260', '£4.50'. */
export function money(p: Pence): string {
  return formatMoney(p);
}

/**
 * Hardening C2 (MON-10): a "left" or "remaining" figure. Where the house format drops the pence (from £10 up) it rounds DOWN, never up,
 * so £44.50 left reads "£44", not "£45" (money() rounds half up, which is right for spent and over). Under £10 the pence show, as before.
 */
export function moneyLeft(p: Pence): string {
  if (p > 0 && p >= threshold('show_minor_below')) return formatMoney(Math.floor(p / 100) * 100);
  return formatMoney(p);
}

/** Bills under £20 show their pence ('Netflix £12.99'); £20 and over use the house format ('PureGym £25'). (Naira shows whole naira either way.) */
export function billAmount(p: Pence): string {
  return p < threshold('bill_exact_below') ? formatExact(p) : formatMoney(p);
}

/**
 * An example amount for a "like £150" hint, in the user's currency: the pound figure exactly as it was written, and a typical
 * naira figure for the same thing (a naira user must never be told to text "£400"). Minor units; show it with money().
 */
const EXAMPLE_AMOUNTS = {
  weekly: { GBP: 15_000, NGN: 7_500_000, USD: 20_000, CAD: 25_000 },
  goal: { GBP: 40_000, NGN: 20_000_000, USD: 50_000, CAD: 70_000 },
  lunch: { GBP: 1_200, NGN: 500_000, USD: 1_500, CAD: 2_000 },
  haircut: { GBP: 800, NGN: 400_000, USD: 1_000, CAD: 1_500 },
  jacket: { GBP: 6_000, NGN: 3_000_000, USD: 7_500, CAD: 10_000 },
} as const satisfies Record<string, Record<CurrencyCode, Pence>>;
export function exampleMoney(name: keyof typeof EXAMPLE_AMOUNTS): string {
  return formatMoney(EXAMPLE_AMOUNTS[name][currentCurrency()]);
}

/**
 * R8-5 (23 Nov 2026): an example amount in a fixed line, in minor units. On a pound account it is `gbp`, exactly the figure the line was
 * written with (so the UK wording does not change); in any other currency it is the named example (`exampleMoney`), so a naira, US or
 * Canadian person is never told to text "£20" and then refused for copying it.
 */
export function exampleMinor(gbp: Pence, name: keyof typeof EXAMPLE_AMOUNTS): Pence {
  return currentCurrency() === 'GBP' ? gbp : EXAMPLE_AMOUNTS[name][currentCurrency()];
}
/** The same, shown in the house format ('£20' on a pound account, '₦5,000' on a naira one). */
export function exampleAmount(gbp: Pence, name: keyof typeof EXAMPLE_AMOUNTS): string {
  return formatMoney(exampleMinor(gbp, name));
}
/** R8-6: true on a pound account, the one place UK-only pointers (MoneyHelper, HMRC, "your UK bank") belong. */
export function poundAccount(): boolean {
  return currentCurrency() === 'GBP';
}

/** 'Fri 14 Nov' */
export function day(d: IsoDay): string {
  return formatDayShort(d);
}

/** 'Fri' from a day. */
export function shortWeekday(d: IsoDay): string {
  return formatDayShort(d).split(' ')[0];
}

// Ported from constants/Categories.ts @ 33eef132
export const CATEGORY_EMOJI: Record<Category, string> = {
  Food: '🍔',
  Transport: '🚆',
  Housing: '🏠',
  Bills: '💡',
  Shopping: '🛍️',
  Entertainment: '🎬',
  Health: '💊',
  Subscriptions: '🔁',
  Savings: '💰',
  Other: '📦',
};

export const LIMITS = { welcome: 1000, weekly_review: 700, default: 600 } as const;

/**
 * Task 10.1: the length limit for the find result (up to 3 options with their links, then one line), the brief's `LIMITS.find`.
 * Kept beside LIMITS rather than in it, so the existing exact check of LIMITS (test/copy.spec.ts) stays untouched; limitFor() is
 * unchanged (every other reply keeps 600). Only copy/find.ts findResult reads it.
 */
export const FIND_LIMIT = 900;

/** Shame and jargon. Whole-word, case-insensitive. */
export const BANNED_WORDS: string[] = [
  'overspent', 'overspend', 'overspending', 'overspender',
  'failed', 'fail', 'fails', 'failure', 'failing',
  'bad', 'badly', 'naughty', 'irresponsible', 'irresponsibly', 'careless', 'reckless',
  'waste', 'wasted', 'wasteful', 'blew', 'blown', 'splurge', 'splurged',
  'should have', "should've", 'shouldn\'t have', 'shouldn’t have',
  'guilty', 'blame', 'shame', 'ashamed', 'mistake', 'punish',
  'obligation', 'obligations', 'discretionary', 'provisional', 'provisionally',
  'allocation', 'allocate', 'allocated', 'exceeded', 'exceed', 'deficit', 'shortfall',
  'budget breach', 'breach', 'warning', 'overdrawn', 'arrears', 'liability', 'liabilities',
  'committed', 'disposable', 'cashflow', 'cash flow', 'burn rate', 'threshold', 'variance',
  'algorithm', 'non-essential', 'unaffordable', 'insufficient',
];

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const BANNED_REGEXES: { word: string; re: RegExp }[] = BANNED_WORDS.map((word) => ({
  word,
  re: new RegExp(`(?<![a-z'’])${escapeRegex(word.toLowerCase()).replace(/ /g, '\\s+')}(?![a-z'’])`, 'i'),
}));

export function limitFor(kind: OutboundKind): number {
  if (kind === 'welcome') return LIMITS.welcome;
  if (kind === 'weekly_review') return LIMITS.weekly_review;
  return LIMITS.default;
}

/** Problems with a message: empty, too long, more than one '?', a banned word, or formatting that would look broken. [] means fine. */
export function checkMessage(text: string, kind: OutboundKind): string[] {
  if (typeof text !== 'string' || text.trim().length === 0) return ['empty message'];
  const problems: string[] = [];
  const limit = limitFor(kind);
  if (text.length > limit) problems.push(`too long: ${text.length} > ${limit}`);
  const questionMarks = (text.match(/\?/g) ?? []).length;
  if (questionMarks > 1) problems.push(`more than one '?': ${questionMarks}`);
  for (const { word, re } of BANNED_REGEXES) {
    if (re.test(text)) problems.push(`banned word: ${word}`);
  }
  if (/\bundefined\b|\bNaN\b|\[object |\bnull\b|Infinity/.test(text)) problems.push('broken value in text');
  if (text.includes('**')) problems.push('double asterisk');
  if (/^#{1,6}\s/m.test(text)) problems.push('markdown header');
  if (/^\s*\|.*\|\s*$/m.test(text)) problems.push('table');
  return problems;
}

// ---------------------------------------------------------------------------
// Small text helpers shared by messages.ts and replies.ts
// ---------------------------------------------------------------------------

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}

export function plural(n: number, one: string, many: string): string {
  return n === 1 ? `1 ${one}` : `${n} ${many}`;
}

export function bold(s: string): string {
  return `*${s}*`;
}

/**
 * THE name rule (one place, used at sign-up and by every text that greets someone). A name is written the way the person typed
 * it, with spaces tidied: 'Sam', 'McDonald', 'DJ' and 'AMMAD' are left alone. Only a name typed ALL in lower case gets a capital
 * on the first letter of each word (and of each part after a hyphen): 'sam' -> 'Sam', 'mary-jane smith' -> 'Mary-Jane Smith'.
 * A letter after an apostrophe is left as typed ("o'brien" -> "O'brien"), and a name is never lower-cased or re-cased otherwise.
 * Idempotent, so a name already stored in lower case reads the same as one cleaned at sign-up.
 */
/** Every emoji (with its joiners, skin tones and variation selectors). '£', '•' and digits are not emoji. */
const EMOJI = /(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator})(?:\uFE0F|\u200D|\p{Emoji_Modifier}|\p{Extended_Pictographic})*|\uFE0F|\u20E3/gu;

/** A text with its emoji taken out ("no emojis", brain/replyStyle.ts), spaces tidied. ©, ® and ™ are symbols, not decoration: kept. */
export function stripEmoji(text: string): string {
  return text
    .replace(EMOJI, (m) => (/^[©®™]$/.test(m) ? m : ''))
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').replace(/ +([.,!?:;])/g, '$1').replace(/^[ \t]+|[ \t]+$/g, ''))
    .join('\n');
}

export function displayName(raw: string): string {
  const name = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (name !== name.toLowerCase()) return name;
  return name.replace(/(^|[\s-])(\p{L})/gu, (_m, lead: string, ch: string) => `${lead}${ch.toLocaleUpperCase('en-GB')}`);
}

/** 'today', 'tomorrow', or 'on Mon 1 Dec' (as a clause) / 'Mon 1 Dec' (as a list label). */
export function dueWhen(due: IsoDay, today: IsoDay, asClause = true): string {
  const d = diffDays(today, due);
  if (d === 0) return 'today';
  if (d === 1) return 'tomorrow';
  return asClause ? `on ${day(due)}` : day(due);
}

/** Numbered option lines: '1 Part of my income'. */
export function optionLines(q: Question): string {
  return q.options.map((o) => `${o.key} ${o.label}`).join('\n');
}

/** Keep only the last '?' so a prompt never adds a second question mark. */
export function singleQuestionMark(text: string): string {
  const last = text.lastIndexOf('?');
  if (last === -1) return text;
  return text.slice(0, last).replace(/\?/g, '.') + text.slice(last);
}

/**
 * 'Your week is now *£214*, up £46.' / '..., down £12.' / 'Your week stays *£230*.'
 * Rehearsal fix 4 (19 Nov live run): `prorated` (they joined this week, so this week's amount counts only from the day they joined):
 * 'This week's amount, from the day you joined, stays *£131*.', so it is never read as the full weekly amount a goal plan names.
 */
export function weekChange(before: Pence, after: Pence, o: { prorated?: boolean } = {}): string {
  const subject = o.prorated ? "This week's amount, from the day you joined," : 'Your week';
  if (after > before) return `${subject} is now ${bold(money(after))}, up ${money(after - before)}.`;
  if (after < before) return `${subject} is now ${bold(money(after))}, down ${money(before - after)}.`;
  return `${subject} stays ${bold(money(after))}.`;
}

// ---------------------------------------------------------------------------
// Layout (quality push, 17 Nov 2026): one look for every list and every multi-part reply
// ---------------------------------------------------------------------------

/** The bullet every list uses. */
export const BULLET = '• ';

/**
 * Paragraphs with a blank line between them (chat apps show it as space to breathe). Empty parts are dropped, so a part that is only
 * there sometimes can be passed as `cond && text`.
 */
export function paragraphs(...parts: (string | false | null | undefined)[]): string {
  return parts.filter((p): p is string => typeof p === 'string' && p.trim() !== '').map((p) => p.trim()).join('\n\n');
}

/** A list as one item per line, each with the bullet. */
export function bulletLines(items: readonly string[]): string {
  return items.filter((i) => i.trim() !== '').map((i) => `${BULLET}${i.trim()}`).join('\n');
}

/**
 * THE list layout for fixed replies: a heading line, a blank line, one item per line, then (optional) a closing line after a blank
 * line. `listBlock("Coming out this week:", ["Netflix £12.99, Fri"], "All already set aside.")`.
 */
export function listBlock(heading: string, items: readonly string[], closing?: string | false | null): string {
  return paragraphs(heading, bulletLines(items), closing);
}

/** Is this paragraph a list (two or more lines starting with a bullet, '-' or '*' then a space, or a number and a dot)? */
function isList(paragraph: string): boolean {
  return paragraph.split('\n').filter((l) => /^\s*(?:•|-|\*|\d+[.)])\s/.test(l)).length >= 2;
}

/** The most messages one reply is sent as. */
export const MAX_BUBBLES = 3;

/**
 * A reply as the chat messages it is sent as (owner, 17 Nov 2026: the answer, then "Is there something specific…?" on its own).
 * A question that is the last paragraph goes on its own, after the rest; the rest stays one message unless it is over `max` characters,
 * then it is split between paragraphs (a list is never split). Never more than MAX_BUBBLES; one paragraph is one message.
 */
export function replyBubbles(text: string, max: number = LIMITS.default, o: { questionSentence?: boolean } = {}): string[] {
  let paras = text.split(/\n[ \t]*\n/).map((p) => p.trim()).filter(Boolean);
  // `questionSentence` (model replies): a closing question written on the end of the last paragraph ("Sure, with your money. What is
  // it?") is its own paragraph too, so it goes as its own message. Only a whole last sentence, never a list line.
  if (o.questionSentence && paras.length > 0) {
    const last = paras[paras.length - 1];
    const m = /^([\s\S]*?[.!])\s+([A-Z][^.!?\n]{2,140}\?)\s*$/.exec(last);
    if (m && !/^\s*(?:•|-|\*|\d+[.)])\s/m.test(last)) paras = [...paras.slice(0, -1), m[1].trim(), m[2].trim()];
  }
  if (paras.length <= 1) return [text.trim()].filter(Boolean);
  const last = paras[paras.length - 1];
  const askAlone = /\?\s*$/.test(last) && !isList(last) && last.length <= 200 && !last.includes('\n');
  const body = askAlone ? paras.slice(0, -1) : paras;
  const room = MAX_BUBBLES - (askAlone ? 1 : 0);
  const groups: string[] = [];
  for (const p of body) {
    const cur = groups[groups.length - 1];
    if (cur !== undefined && (`${cur}\n\n${p}`.length <= max || groups.length >= room)) groups[groups.length - 1] = `${cur}\n\n${p}`;
    else groups.push(p);
  }
  return askAlone ? [...groups, last] : groups;
}
