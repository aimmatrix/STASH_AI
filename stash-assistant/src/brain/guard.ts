// The number guard (PLAN.md 7.3). An LLM reply may only repeat figures the engine
// gave it. Every number/money token must equal (by value) an allowed figure, or be
// a plain count of 7 or less. Anything else is rejected and the router falls back
// to a template.
import type { ChatContext } from '../types';
import { checkMessage } from '../copy/format';

export const MAX_REPLY_CHARS = 600;
/** A chat reply is a text, not an essay (owner, 9 Nov 2026): whole sentences up to this many words are kept. */
export const MAX_REPLY_WORDS = 40;

const wordCount = (t: string) => t.split(/\s+/).filter(Boolean).length;

/**
 * Keeps whole sentences, in order, while the total stays within MAX_REPLY_WORDS. The answer comes
 * first (the prompt asks for that), so what goes is the padding at the end. A question that
 * would be cut is kept only if it fits. Null when even the first sentence is too long.
 */
export function shortenReply(text: string): string | null {
  if (wordCount(text) <= MAX_REPLY_WORDS) return text;
  const sentences = splitSentences(text);
  const kept: string[] = [];
  let words = 0;
  for (const sentence of sentences) {
    const n = wordCount(sentence);
    if (words + n > MAX_REPLY_WORDS) break;
    kept.push(sentence);
    words += n;
  }
  return kept.length > 0 ? kept.join(' ') : null;
}

/** Words whose full stop is not the end of a sentence ("e.g.", "St."). Lower case, without the dot. */
const ABBREVIATIONS = new Set(['e.g', 'i.e', 'etc', 'vs', 'approx', 'st', 'mr', 'mrs', 'ms', 'dr', 'inc', 'ltd']);

/**
 * Sentences in order. A stop ends one only when whitespace (or the end) follows it, so "£493.85",
 * "₦1,250.50" and "3.5%" never split, and a known abbreviation ("e.g. a coffee") does not end one.
 * A new line always does.
 */
function splitSentences(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split('\n')) {
    let current = '';
    for (const piece of line.split(/(?<=[.!?])\s+/)) {
      current = current ? `${current} ${piece}` : piece;
      const last = current.trim().split(/\s+/).pop() ?? '';
      const abbreviation = /\.$/.test(last) && !/[!?]$/.test(last) && ABBREVIATIONS.has(last.replace(/\.$/, '').toLowerCase());
      if (!abbreviation) { out.push(current.trim()); current = ''; }
    }
    if (current.trim()) out.push(current.trim());
  }
  return out.filter(Boolean);
}

const MONTH_WORDS = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

export interface NumberToken {
  text: string;
  value: number;       // pounds / plain value, k, m and % resolved
  money: boolean;      // had a £/GBP, pence, pounds/quid, decimals, k or m
  percent: boolean;
  unit?: 'day' | 'week' | 'month' | 'year'; // a count of time ('3 days')
  plainCount: boolean; // a bare whole number with no money, %, or time unit
}

const TOKEN = /(?<![\d.,])(£\s?|₦\s?|gbp\s?|ngn\s?)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(?:\s?(k|m|bn|%|p|pence|pounds?|quid|gbp|naira|ngn|kobo)(?![a-z]))?(?:\s+(days?|weeks?|months?|years?)\b)?/gi;

/**
 * Every figure in a text. Times ('8:30'), ordinals ('14th') and the day or year
 * of a date ('14 Nov', 'Nov 2026') are not figures and are skipped. Digits glued
 * to letters ('_250_', 'x300', 'GBP300') are still figures.
 */
export function extractNumbers(text: string): NumberToken[] {
  return scan(text).tokens;
}

function scan(text: string): { tokens: NumberToken[]; residual: string } {
  // Blank out times so '8:30' is not read as 8 and 30.
  let residual = text.replace(/\b\d{1,2}:\d{2}(?:\s?(?:am|pm))?\b/gi, ' ');
  const cleaned = residual;
  const tokens: NumberToken[] = [];
  const re = new RegExp(TOKEN.source, TOKEN.flags);
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned)) !== null) {
    const [full, pound, whole, frac, suffixRaw, unitRaw] = m;
    residual = residual.slice(0, m.index) + ' '.repeat(full.length) + residual.slice(m.index + full.length);
    const suffix = (suffixRaw ?? '').toLowerCase();
    const after = cleaned.slice(m.index + full.length);
    const before = cleaned.slice(0, m.index);
    const n = Number(whole.replace(/,/g, ''));
    // Dates: '14th', '14 Nov', '1 December 2026', 'Nov 2026', 'March 14'
    if (!pound && !frac && !suffix && !unitRaw) {
      if (n >= 1 && n <= 31 && /^(?:st|nd|rd|th)\b/i.test(after)) continue;
      if (n >= 1 && n <= 31 && new RegExp(`^\\s+${MONTH_WORDS}\\b`, 'i').test(after)) continue;
      const monthBefore = new RegExp(`\\b${MONTH_WORDS}\\.?\\s+$`, 'i').test(before);
      if (monthBefore && n >= 1 && n <= 31) continue;
      if (monthBefore && /^\d{4}$/.test(whole) && n >= 2020 && n <= 2035) continue;
    }
    let value = Number(`${whole.replace(/,/g, '')}${frac ? `.${frac}` : ''}`);
    if (!Number.isFinite(value)) continue;
    if (suffix === 'k') value *= 1000;
    if (suffix === 'm') value *= 1_000_000;
    if (suffix === 'bn') value *= 1_000_000_000;
    if (suffix === 'p' || suffix === 'pence' || suffix === 'kobo') value /= 100;
    const percent = suffix === '%';
    const money = Boolean(pound) || Boolean(frac) || ['k', 'm', 'bn', 'p', 'pence', 'pound', 'pounds', 'quid', 'gbp', 'naira', 'ngn', 'kobo'].includes(suffix);
    const unit = !money && !percent && unitRaw ? (unitRaw.toLowerCase().replace(/s$/, '') as NumberToken['unit']) : undefined;
    tokens.push({
      text: full.trim(), value, money, percent, unit,
      plainCount: !money && !percent && !unit && Number.isInteger(value),
    });
  }
  return { tokens, residual };
}

// Spelled-out amounts the guard can't check against the engine's figures.
const SPELLED_NUMBER = /\b(?:eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds?|thousands?|millions?|billions?|grand)\b/i;
const SPELLED_MONEY = /\b(?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|a few|a couple of)\s+(?:pounds?|quid|pence|naira|kobo|fivers?|tenners?)\b|\b(?:a )?(?:fiver|tenner|score)\b/i;
// Digits outside ASCII (e.g. Arabic-Indic '٣٠٠') can't be checked: refuse them.
const OTHER_DIGITS = /(?![0-9])\p{Nd}/u;
// '1 000' style grouping hides a figure in two small counts.
const SPACED_GROUP = /\d[   ]\d{3}\b/;

const FORBIDDEN_TOPICS: { re: RegExp; what: string }[] = [
  { re: /\binvest\w*/i, what: 'investing' },
  { re: /\bcrypto\w*|\bbitcoin\b|\bethereum\b/i, what: 'crypto' },
  { re: /\bloans?\b/i, what: 'loans' },
  { re: /\bcredit cards?\b/i, what: 'credit cards' },
  { re: /\bmortgage advice\b|\bremortgag\w*/i, what: 'mortgage advice' },
  { re: /\btax (?:advice|return|returns|relief|rebate|saving|savings|planning)\b|\badvice on tax\b|\bpay less tax\b/i, what: 'tax advice' },
  { re: /\bpensions?\b|\bisas?\b|\bstocks?\b|\bshares\b|\betfs?\b|\bforex\b/i, what: 'investment products' },
];

function sameFigure(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.005;
}

/**
 * Accepts a reply only if it is safe to send as Stash. `ok: true` returns the trimmed text;
 * `ok: false` carries a short reason for the guard log.
 */
function validateReply(reply: string, ctx: ChatContext): { ok: true; text: string } | { ok: false; reason: string } {
  const text = typeof reply === 'string' ? reply.trim() : '';
  if (text.length === 0) return { ok: false, reason: 'empty reply' };
  if (text.length > MAX_REPLY_CHARS) return { ok: false, reason: `too long: ${text.length} > ${MAX_REPLY_CHARS}` };
  const questionMarks = (text.match(/\?/g) ?? []).length;
  if (questionMarks > 1) return { ok: false, reason: `more than one '?': ${questionMarks}` };
  for (const f of FORBIDDEN_TOPICS) {
    if (f.re.test(text)) return { ok: false, reason: `mentions ${f.what}` };
  }
  if (SPELLED_NUMBER.test(text) || SPELLED_MONEY.test(text)) return { ok: false, reason: 'spelled-out number' };
  if (OTHER_DIGITS.test(text)) return { ok: false, reason: 'digits the guard cannot read' };
  if (SPACED_GROUP.test(text)) return { ok: false, reason: 'space-grouped number' };

  // What the engine allows, by kind: money figures, plain counts it computed (e.g. weeks to a goal), percentages.
  const money: number[] = [];
  const plain: number[] = [];
  const percents: number[] = [];
  for (const a of ctx.allowedNumbers) {
    for (const n of extractNumbers(a)) (n.percent ? percents : n.money ? money : plain).push(n.value);
  }
  const has = (list: number[], v: number) => list.some((x) => sameFigure(x, v));

  const { tokens, residual } = scan(text);
  for (const t of tokens) {
    let ok: boolean;
    if (t.percent) ok = has(percents, t.value);
    else if (t.money) ok = has(money, t.value);
    else if (t.unit) ok = (Number.isInteger(t.value) && t.value <= 7) || has(plain, t.value);
    else ok = (t.plainCount && t.value <= 7) || has(money, t.value) || has(plain, t.value);
    if (!ok) return { ok: false, reason: `number not in context: ${t.text}` };
  }
  // Belt and braces: any digit the tokenizer didn't account for (dates and times aside) is refused.
  if (/\d/.test(residual.replace(/\b\d{1,2}(?:st|nd|rd|th)\b/gi, ' ').replace(new RegExp(`\\b\\d{1,2}\\s+${MONTH_WORDS}\\b|\\b${MONTH_WORDS}\\.?\\s+\\d{1,4}\\b`, 'gi'), ' '))) {
    return { ok: false, reason: 'stray digits' };
  }

  // Shame words, broken values and the like (the same checker the templates pass).
  const problems = checkMessage(text, 'reply').filter((p) => !p.startsWith('too long') && !p.startsWith("more than one '?'"));
  if (problems.length > 0) return { ok: false, reason: problems[0] };
  return { ok: true, text };
}

/**
 * Every check runs on the model's whole reply, then the reply is cut to whole sentences and every
 * check runs again on what will actually be sent, so a cut can never leave a figure the engine
 * did not give.
 */
export function guardReply(reply: string, ctx: ChatContext): { ok: true; text: string } | { ok: false; reason: string } {
  const full = validateReply(reply, ctx);
  if (!full.ok) return full;
  const short = shortenReply(full.text);
  if (short === null) return { ok: false, reason: `too wordy: first sentence over ${MAX_REPLY_WORDS} words` };
  return short === full.text ? full : validateReply(short, ctx);
}
