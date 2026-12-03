// The number guard (PLAN.md section 8.5, task 4.3). An LLM reply may only repeat what the engine gave it: every figure,
// count, date, day and time must be one the context supplied, a figure must keep the meaning the engine gave it
// ("£14 left" is not "£14 over"), and a reply is at most three short sentences. Anything else is rejected and the
// router falls back to the rules' plain reply.
//
// FAIL-SAFE DIRECTION (the whole file): when the guard is not sure, it REJECTS the model's reply. A rejected reply
// only costs the plain template; a wrong figure, date or meaning that gets through is the unsafe direction.
import type { ChatContext, CurrencyCode } from '../types';
import { checkMessage } from '../copy/format';
import { addDays, diffDays, weekdayOf } from '../clock';
import { CURRENCY_SYMBOL, currentCurrency, isDollar, moneyMentions } from '../money';
import { SLOTS } from '../scheduler/slots';
import { replyLeak } from './promptGuard';
import { aboutNotesOrRecap, withoutNoteShown } from './threadTalk';
import { REPLY_LIMITS, replyLimits } from './replyLimits';

/**
 * The NORMAL limits (brain/replyStyle.ts REPLY_LIMITS is the table: short, normal, detailed). Quality push (17 Nov 2026, owner: replies
 * read like "a plain bot"): a reply follows the length the person asked for; the old fixed 3 sentences / 40 words is now the 'short'
 * level. Every other check (figures, dates, meanings, links, advice, leaks, one question) is the same at every level.
 */
export const MAX_REPLY_CHARS = REPLY_LIMITS.normal.chars;
/** A chat reply is a text, not an essay (owner, 9 Nov 2026): whole sentences up to this many words are kept. */
export const MAX_REPLY_WORDS = REPLY_LIMITS.normal.words;
/** The same rule, in sentences: a model reply of more than this many sentences (each line and each "• " item is one) is refused, not cut. */
export const MAX_REPLY_SENTENCES = REPLY_LIMITS.normal.sentences;

const wordCount = (t: string) => t.split(/\s+/).filter(Boolean).length;

/**
 * Keeps whole sentences, in order, while the total stays within `maxWords`. The answer comes first (the prompt asks for that), so what
 * goes is the padding at the end. A question that would be cut is kept only if it fits. Line breaks and blank lines between the kept
 * sentences stay as they were (quality push: paragraphs and "• " lists survive the cut). Null when even the first sentence is too long.
 */
export function shortenReply(text: string, maxWords: number = MAX_REPLY_WORDS): string | null {
  if (wordCount(text) <= maxWords) return text;
  const pieces = sentencePieces(text);
  let out = '';
  let words = 0;
  for (const p of pieces) {
    const n = wordCount(p.text);
    if (words + n > maxWords) break;
    out += (out ? p.before : '') + p.text;
    words += n;
  }
  return out ? out.trim() : null;
}

/** Each sentence with what came before it in the text: ' ' within a line, '\n' for a new line, '\n\n' for a new paragraph. */
function sentencePieces(text: string): { text: string; before: string }[] {
  const out: { text: string; before: string }[] = [];
  const lines = text.split('\n');
  let gap = '';
  for (const line of lines) {
    if (!line.trim()) { if (out.length > 0) gap = '\n\n'; continue; }
    const sentences = splitSentences(line);
    sentences.forEach((s, i) => out.push({ text: s, before: i === 0 ? (gap || (out.length > 0 ? '\n' : '')) : ' ' }));
    gap = '';
  }
  return out;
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
const MONTH_NUM: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const WEEKDAY_NUM: Record<string, number> = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 };
// A weekday as written: the full name in any case, the short form ('Fri', 'Sat') only with a capital, so 'sat on the sofa' is not a day.
const WEEKDAY = '(?:[Mm]onday|[Tt]uesday|[Ww]ednesday|[Tt]hursday|[Ff]riday|[Ss]aturday|[Ss]unday|Mon|Tues?|Wed|Thu(?:rs?)?|Fri|Sat|Sun)';

export interface NumberToken {
  text: string;
  value: number;       // pounds / plain value, k, m and % resolved
  money: boolean;      // had a £/GBP, pence, pounds/quid, decimals, k or m
  percent: boolean;
  unit?: 'day' | 'week' | 'month' | 'year'; // a count of time ('3 days')
  plainCount: boolean; // a bare whole number with no money, %, or time unit
  /** The currency the text said (£ or ₦, 'quid', 'naira', 'pence'...), when it said one. A bare '12.50' has none. */
  currency?: CurrencyCode;
  /** Where the token sits in the text it was read from. */
  index: number;
  end: number;
}

/** A date as the reply or the context wrote it: any of weekday, day of month, month and year, whichever were written. */
export interface DateFact { wd?: number; day?: number; month?: number; year?: number; next?: boolean; /** 'Friday week', 'a week on Friday': the weekday a week later. */ plusWeek?: boolean; /** 'today', 'tonight', 'tomorrow', 'yesterday': a day said as a word, resolved against the context's own today. */ rel?: 'today' | 'tomorrow' | 'yesterday'; text: string }
/** A time of day: the minutes after midnight it can mean ('8:30' could be 08:30 or 20:30; '8:30pm' is one). */
interface TimeFact { text: string; minutes: number[] }

const TOKEN = /(?<![\d.,])(£\s?|₦\s?|gbp\s?|ngn\s?)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(?:\s?(k|m|bn|%|p|pence|pounds?|quid|gbp|naira|ngn|kobo)(?![a-z]))?(?:\s+(days?|weeks?|months?|years?)\b)?/gi;

const CURRENCY_OF_WORD: Record<string, CurrencyCode> = {
  '£': 'GBP', gbp: 'GBP', p: 'GBP', pence: 'GBP', pound: 'GBP', pounds: 'GBP', quid: 'GBP',
  '₦': 'NGN', ngn: 'NGN', naira: 'NGN', kobo: 'NGN',
};

/**
 * Every figure in a text. Times ('8:30'), dates ('14th', '14 Nov', 'Nov 2026', '2026-11-13') and weekdays are
 * not figures and are skipped. Digits glued to letters ('_250_', 'x300', 'GBP300') are still figures.
 */
export function extractNumbers(text: string): NumberToken[] {
  return scanAll(text).tokens;
}

interface Scanned { tokens: NumberToken[]; dates: DateFact[]; times: TimeFact[]; ambiguous: string[]; residual: string }

/**
 * Reads a text once, left to right in layers, blanking what each layer reads so a later layer never reads it again:
 * ISO dates, '£12:50', '12 pounds 50', then every amount money.ts reads (moneyMentions: the ONE amount pattern), times,
 * dates and weekdays, and last the plain numbers, percentages, pence and counts that are left.
 */
function scanAll(text: string): Scanned {
  let w = text;
  const blank = (i: number, len: number) => { w = w.slice(0, i) + ' '.repeat(len) + w.slice(i + len); };
  const tokens: NumberToken[] = [];
  const dates: DateFact[] = [];
  const times: TimeFact[] = [];
  const ambiguous: string[] = [];
  const addMoney = (t: string, value: number, currency: CurrencyCode | undefined, index: number, end: number) => {
    tokens.push({ text: t, value, money: true, percent: false, plainCount: false, ...(currency ? { currency } : {}), index, end });
  };

  // 1. ISO dates ('2026-11-13'), the way the context's own days are written.
  for (const m of [...w.matchAll(/(?<![\d-])(\d{4})-(\d{2})-(\d{2})(?![\d-])/g)]) {
    const [full, y, mo, d] = m;
    if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31) continue;
    dates.push({ wd: weekdayOf(full), day: +d, month: +mo, year: +y, text: full });
    blank(m.index!, full.length);
  }

  // 1b. '24/11', '13-11', '24/11/26': a day and a month. FAIL-SAFE: two numbers joined by / or - that cannot be a day and a month
  // ('50/50', '12-15') are unclear and refused, never read as two figures.
  for (const m of [...w.matchAll(/(?<![\d/.,£₦-])(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?(?![\d/-])/g)]) {
    const d = +m[1]; const mo = +m[2];
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) dates.push({ day: d, month: mo, ...(m[3] ? { year: m[3].length === 2 ? 2000 + +m[3] : +m[3] } : {}), text: m[0] });
    else ambiguous.push(m[0]);
    blank(m.index!, m[0].length);
  }

  // 1c. Times said without am/pm or a colon: "at 3", "by 3", "before 11", "11 o'clock". They could be either half of the day.
  const bothHalves = (h: number) => (h === 12 ? [720, 0] : h === 0 ? [0] : h < 12 ? [h * 60, h * 60 + 720] : [h * 60]);
  for (const m of [...w.matchAll(/(?<![\d.,])\b(\d{1,2})\s*o['’]?\s*clock\b/gi)]) {
    if (+m[1] > 12) { ambiguous.push(m[0]); blank(m.index!, m[0].length); continue; }
    times.push({ text: m[0], minutes: bothHalves(+m[1]) });
    blank(m.index!, m[0].length);
  }
  for (const m of [...w.matchAll(/\b(?:at|before|by|after|around|until|till|from)\s+(\d{1,2})(?![\d:.,]|\s*(?:%|percent|p\b|pence|pounds?|quid|naira|kobo|k\b|m\b|am\b|pm\b|a\s+(?:day|week|month)|per\b|each\b|days?\b|weeks?\b|months?\b|years?\b|bills?\b|goals?\b|payments?\b))/gi)]) {
    const h = +m[1];
    if (h > 23) continue;
    times.push({ text: m[0], minutes: bothHalves(h) });
    blank(m.index!, m[0].length);
  }

  // 2. '£12:50' (and '£12;50'): a pound sign with a colon is the amount £12.50, never a time and never nothing.
  for (const m of [...w.matchAll(/([£₦])\s?(\d{1,3}(?:,\d{3})+|\d+)[:;](\d{2})(?!\d)/g)]) {
    addMoney(m[0], Number(m[2].replace(/,/g, '')) + Number(m[3]) / 100, CURRENCY_OF_WORD[m[1]], m.index!, m.index! + m[0].length);
    blank(m.index!, m[0].length);
  }

  // 3. '12 pounds 50', '12 quid 50p', '12 pounds and 5p': pounds and pence said as two numbers. One digit with no 'p' is unclear ('12 pounds 5'): refused.
  for (const m of [...w.matchAll(/(\d{1,3}(?:,\d{3})+|\d+)\s*(pounds?|quid)\s*(?:and\s+)?(\d{1,2})(?!\d)(?:\s*(p|pence)\b)?(?!\s*(?:days?|weeks?|months?|years?|bills?|goals?|payments?|times?|%))/gi)]) {
    const pence = m[3];
    if (pence.length === 1 && !m[4]) { ambiguous.push(m[0].trim()); blank(m.index!, m[0].length); continue; }
    addMoney(m[0].trim(), Number(m[1].replace(/,/g, '')) + Number(pence) / 100, 'GBP', m.index!, m.index! + m[0].length);
    blank(m.index!, m[0].length);
  }

  // 3b. '£12 50': a pound sign, a space and two more digits is £12.50 written loosely, or two figures run together: unclear, refused.
  for (const m of [...w.matchAll(/([£₦])\s?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?\s+\d{2}(?!\d|%|[.,]\d|:|\s*[a-z])/gi)]) {
    ambiguous.push(m[0].trim());
    blank(m.index!, m[0].length);
  }

  // 4. Every amount money.ts reads. A '%' straight after is a percentage (the last layer reads it), not money.
  const snap = w;
  for (const mm of moneyMentions(snap)) {
    if (snap[mm.end] === '%') continue;
    addMoney(snap.slice(mm.index, mm.end).trim(), mm.pence / 100, mm.currency, mm.index, mm.end);
    blank(mm.index, mm.end - mm.index);
  }

  // 5. Times: '8:30', '8.30pm', '8am'.
  for (const m of [...w.matchAll(/(?<![\d.,])\b(\d{1,2})(?:[:.](\d{2}))?\s?(am|pm)\b/gi)]) {
    const h = +m[1]; const min = +(m[2] ?? 0);
    if (h < 1 || h > 12 || min > 59) continue;
    times.push({ text: m[0].trim(), minutes: [((h % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0)) * 60 + min] });
    blank(m.index!, m[0].length);
  }
  for (const m of [...w.matchAll(/(?<![\d.,:£₦])\b(\d{1,2}):(\d{2})\b(?![:.]\d)/g)]) {
    const h = +m[1]; const min = +m[2];
    if (h > 23 || min > 59) continue;
    times.push({ text: m[0], minutes: h === 12 ? [720 + min, min] : h >= 1 && h < 12 ? [h * 60 + min, h * 60 + min + 720] : [h * 60 + min] });
    blank(m.index!, m[0].length);
  }

  // 5b. 'midnight' (00:00), 'noon' and 'midday' (12:00) are times; 'today', 'tonight', 'tomorrow' and 'yesterday' are days.
  for (const m of [...w.matchAll(/\b(midnight|noon|midday)\b/gi)]) {
    times.push({ text: m[0], minutes: [m[1].toLowerCase() === 'midnight' ? 0 : 720] });
    blank(m.index!, m[0].length);
  }
  for (const m of [...w.matchAll(/\b(today|tonight|tomorrow|yesterday)\b/gi)]) {
    const word = m[1].toLowerCase();
    dates.push({ rel: word === 'tomorrow' ? 'tomorrow' : word === 'yesterday' ? 'yesterday' : 'today', text: m[0] });
    blank(m.index!, m[0].length);
  }

  // 6. Dates: '14 Nov', 'Nov 14', 'the 14th of November 2026', 'Nov 2026', each with a weekday written just before it, then
  // a weekday on its own ('Friday', 'next Fri') and a bare ordinal ('the 14th').
  const weekdayBefore = (idx: number): { wd: number; start: number } | null => {
    const from = Math.max(0, idx - 14);
    const m = new RegExp(`\\b(${WEEKDAY})\\b\\.?,?\\s+$`).exec(w.slice(from, idx));
    return m ? { wd: WEEKDAY_NUM[m[1].slice(0, 3).toLowerCase()], start: from + m.index } : null;
  };
  const dateMatch = (re: RegExp, pick: (m: RegExpExecArray) => { day?: number; month: number; year?: number } | null) => {
    for (const m of [...w.matchAll(re)]) {
      const got = pick(m);
      if (!got) continue;
      const before = weekdayBefore(m.index!);
      const start = before ? before.start : m.index!;
      dates.push({ ...(before ? { wd: before.wd } : {}), ...(got.day !== undefined ? { day: got.day } : {}), month: got.month, ...(got.year !== undefined ? { year: got.year } : {}), text: w.slice(start, m.index! + m[0].length).trim() });
      blank(start, m.index! + m[0].length - start);
    }
  };
  const dayOk = (n: number) => n >= 1 && n <= 31;
  dateMatch(new RegExp(`(?<![\\d.,£₦])\\b(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_WORDS})\\b\\.?(?:,?\\s+(20\\d{2})\\b)?`, 'gi'),
    (m) => (dayOk(+m[1]) ? { day: +m[1], month: MONTH_NUM[m[2].slice(0, 3).toLowerCase()], ...(m[3] ? { year: +m[3] } : {}) } : null));
  dateMatch(new RegExp(`\\b(${MONTH_WORDS})\\b\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![\\d:])(?:,?\\s+(20\\d{2})\\b)?`, 'gi'),
    (m) => (dayOk(+m[2]) ? { day: +m[2], month: MONTH_NUM[m[1].slice(0, 3).toLowerCase()], ...(m[3] ? { year: +m[3] } : {}) } : null));
  dateMatch(new RegExp(`\\b(${MONTH_WORDS})\\b\\.?,?\\s+(20\\d{2})\\b`, 'gi'),
    (m) => ({ month: MONTH_NUM[m[1].slice(0, 3).toLowerCase()], year: +m[2] }));
  // 'Friday week', 'a week on Friday', 'week Friday': a weekday a week later, a different day from the 'Friday' the engine gave.
  for (const re of [new RegExp(`\\b(?:a\\s+)?week\\s+(?:on\\s+)?(${WEEKDAY})s?\\b`, 'gi'), new RegExp(`\\b(${WEEKDAY})s?\\s+week\\b(?!['’]s|end)`, 'gi')]) {
    for (const m of [...w.matchAll(re)]) {
      dates.push({ wd: WEEKDAY_NUM[m[1].slice(0, 3).toLowerCase()], plusWeek: true, text: m[0] });
      blank(m.index!, m[0].length);
    }
  }
  for (const m of [...w.matchAll(new RegExp(`(?:\\b([Nn]ext)\\s+)?\\b(${WEEKDAY})s?\\b`, 'g'))]) {
    dates.push({ wd: WEEKDAY_NUM[m[2].slice(0, 3).toLowerCase()], ...(m[1] ? { next: true } : {}), text: m[0] });
    blank(m.index!, m[0].length);
  }
  for (const m of [...w.matchAll(/(?<![\d.,£₦])\b(\d{1,2})(?:st|nd|rd|th)\b/g)]) {
    if (!dayOk(+m[1])) continue;
    dates.push({ day: +m[1], text: m[0] });
    blank(m.index!, m[0].length);
  }

  // 7. What is left: percentages, pence, counts of time and plain numbers.
  const cleaned = w;
  const re = new RegExp(TOKEN.source, TOKEN.flags);
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned)) !== null) {
    const [full, pound, whole, frac, suffixRaw, unitRaw] = m;
    blank(m.index, full.length);
    const suffix = (suffixRaw ?? '').toLowerCase();
    let value = Number(`${whole.replace(/,/g, '')}${frac ? `.${frac}` : ''}`);
    if (!Number.isFinite(value)) continue;
    if (suffix === 'k') value *= 1000;
    if (suffix === 'm') value *= 1_000_000;
    if (suffix === 'bn') value *= 1_000_000_000;
    if (suffix === 'p' || suffix === 'pence' || suffix === 'kobo') value /= 100;
    const percent = suffix === '%';
    const money = Boolean(pound) || Boolean(frac) || ['k', 'm', 'bn', 'p', 'pence', 'pound', 'pounds', 'quid', 'gbp', 'naira', 'ngn', 'kobo'].includes(suffix);
    const unit = !money && !percent && unitRaw ? (unitRaw.toLowerCase().replace(/s$/, '') as NumberToken['unit']) : undefined;
    const currency = money ? CURRENCY_OF_WORD[(pound ?? '').trim().toLowerCase()] ?? CURRENCY_OF_WORD[suffix] : undefined;
    tokens.push({
      text: full.trim(), value, money, percent, unit, ...(currency ? { currency } : {}),
      plainCount: !money && !percent && !unit && Number.isInteger(value),
      index: m.index, end: m.index + full.length,
    });
  }
  tokens.sort((a, b) => a.index - b.index);
  return { tokens, dates, times, ambiguous, residual: w };
}

// Spelled-out amounts the guard can't check against the engine's figures.
const SPELLED_NUMBER = /\b(?:eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds?|thousands?|millions?|billions?|grand|dozens?|zero|nought|nil)\b/i;
const SPELLED_MONEY = /\b(?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|a few|a couple of)\s+(?:pounds?|quid|pence|naira|kobo|fivers?|tenners?)\b|\b(?:a )?(?:fiver|tenner|(?<!credit )score)\b/i; // (Terra round 7: a "credit score" is no £20)
// Any number character that is not an ASCII digit ('٣٠٠', '⁵⁰⁰', '①', 'Ⅻ', '½') can't be checked: refuse it. A keycap ('3️⃣') or an
// invisible character next to a digit ('£2\u200B30') hides a figure: refuse it too.
const OTHER_DIGITS = /(?![0-9])\p{N}|\d[\uFE0F\u20E3\p{Cf}]|\p{Cf}\d/u;
// FAIL-SAFE: a figure glued to letters ('£3OO', 'N230', '5mins') is not read as anything: refused, bar the suffixes the scanner reads.
const GLUED_AFTER_OK = /^(?:k|m|bn|p|am|pm|st|nd|rd|th|s)$/i;
const GLUED_BEFORE_OK = /^(?:gbp|ngn)$/i;
// '1 000' style grouping hides a figure in two small counts.
const SPACED_GROUP = /\d[   ]\d{3}\b/;

// The small spelled numbers ('three days', 'ten left') and the multiplier words ('half', 'double', 'twice') of task 4.3.
const SMALL_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const COUNT_NOUN = /^(?:days?|weeks?|months?|years?|bills?|payments?|goals?)$/i;
type CountKind = 'day' | 'week' | 'month' | 'year' | 'bill' | 'goal';
const COUNT_KINDS: CountKind[] = ['day', 'week', 'month', 'year', 'bill', 'goal'];
const countKind = (noun: string): CountKind => (/^(?:bills?|payments?)$/i.test(noun) ? 'bill' : /^goals?$/i.test(noun) ? 'goal' : (noun.toLowerCase().replace(/s$/, '') as CountKind));
// Nouns that cannot be money, so '1 question' and 'two ways' are not a figure. Never a count the engine did not give: only for 1 digit
// ('1 question') and the spelled words, and only these nouns.
const BENIGN_NOUN = /^(?:questions?|things?|ways?|options?|tips?|steps?|minutes?|seconds?|moments?|ideas?|more|quick|last|secs?|mins?)$/i;
// A spelled 'one' is a pronoun ('this one', 'one of them') unless it is followed by words that make it an amount.
const MONEYISH_NEXT = /^(?:left|spare|over|under|short|extra|spent|saved|each|apiece|per|owed|due|pounds?|quid|pence|naira)$/i;
const MULTIPLIER = /\b(?:half|halves|halved|halving|quarters?|quartered|(?:a|one|two)\s+thirds?|thirds|doubl(?:e|es|ed|ing)|twice|tripl(?:e|es|ed|ing)|trebl(?:e|es|ed|ing)|thrice)\b/i;
// Time and everyday uses of those words, which are not about money.
const MULTIPLIER_EXEMPT = /\bhalf[-\s]?(?:an?\s+)?(?:hour|minute|term|way|past|day)\b|\bquarter\s+(?:past|to|of an hour)\b|\bdouble[-\s]?(?:check\w*|click\w*|room|bed)\b|\btwice\s+(?:a|per|each|every)\s+(?:day|week|month|year)\b/gi;

/** Terra round 7: lengths of time a general answer may give ("6 months", "three to six months", "2 to 3 years"). */
const GENERAL_TIME = /^(?:days?|weeks?|months?|years?)$/i;
const GENERAL_RANGE = /^\s*(?:to|or|and|-|–)\s*(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(?:days?|weeks?|months?|years?)\b/i;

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

const nextWord = (text: string, from: number): string => /^\s*([a-z']+)/i.exec(text.slice(from))?.[1] ?? '';
/** A word between a number and its count noun ('3 more days', '2 other bills'): the number is still a count of that noun. */
const COUNT_MODIFIER = /^(?:more|extra|other|further|remaining|upcoming|separate|different|whole|full)$/i;
/** The count noun a bare number names ('3 bills', '3 more days'), or '' when it names none. */
function countNounAfter(text: string, from: number): string {
  const m = /^\s*([a-z']+)(?:\s+([a-z']+))?/i.exec(text.slice(from));
  if (!m) return '';
  if (COUNT_NOUN.test(m[1])) return m[1];
  return COUNT_MODIFIER.test(m[1]) && m[2] && COUNT_NOUN.test(m[2]) ? m[2] : '';
}

// ---------------------------------------------------------------------------
// Meaning: what a figure IS, as the engine said it ("£14 left" or "£14 over"). Task 4.3.
// ---------------------------------------------------------------------------

/** What a reply can say a figure is. fits / nofit are the can-afford and can't-afford claims. */
export type Pole = 'left' | 'over' | 'spent' | 'saved' | 'fits' | 'nofit' | 'amount' | 'unsure' | 'kept' | 'gone';
// 'kept' and 'gone' are only ever READ from a reply, never declared by the engine: 'kept' is a figure said to be still there in other
// words ('still have £20', 'a £20 buffer', '£20 to play with'), 'gone' one said to be used up in other words ('burned through £230').
// 'amount' is only ever DECLARED by the engine ('£32 amount': a figure that is neither left nor over, such as today's amount once something
// is spent). A reply never says it, so any 'left', 'over' or the like on such a figure is refused while a bare '£32 a day' passes.
/** What each pole is compatible with when the engine supplied the other one ('£14 left' also lets 'you can afford it' through). */
const IMPLIES: Partial<Record<Pole, Pole>> = { left: 'fits', over: 'nofit' };

// 'over' is a flip only when it describes the figure ('£14 over', 'over by £14'), not when it spreads it ('£32 a day over the week', 'over 7 days').
// FAIL-SAFE: '£230 over this week' / 'over the week' could mean either, so it counts as 'over' (and is refused unless the engine said over).
const OVER_SPREADS = /^\s*(?:the\s+(?:next|rest|coming|whole|course|last)|next|\d|a\s+(?:day|week|month)|those|these|them|it\b|all\b|and\b)/i;
const OVER_WORDS = new Set(['over', 'above', 'past', 'beyond', 'short', 'behind', 'in the red', 'more than', 'on top']);
// Fixer round 2. A figure said to be still there in other words: just before it ('still have £20', "you've got £20") or just after it
// ('£20 to play with', 'a £20 buffer', '£20 up on the week').
const KEPT_BEFORE = /\b(?:have|has|got|keep|kept|holding)\s+(?:still\s+)?(?:got\s+)?(?:about\s+|around\s+|roughly\s+|just\s+|only\s+|nearly\s+|almost\s+|another\s+|an extra\s+)?$/;
const KEPT_AFTER = /^\s*(?:still\s+)?(?:to play with|to go|to use|to splash|spare|free|available|in hand|in the bank|in your pocket|to the good|in the black|up\b|of room|room|of wiggle room|wiggle room|buffer|cushion|of headroom|headroom|in reserve|banked)/;
// A figure said to be used up in other words, anywhere in its clause ('burned through £230', '£230 out of pocket', '£230 down the drain').
// Read against figures that are left, saved or fit, so it may be broad: FAIL-SAFE, it only ever refuses.
const GONE_WORDS = /\b(?:burn\w*|burnt|blew|blown|blow\w*|us(?:ed|e|ing)\s+up|(?:gone|went|go|run|ran|got|get|chew\w*|tore|torn|rip\w*|power\w*)\s+through|splurg\w*|wast\w*|lost|los(?:e|ing)|drain\w*|ate|eaten|exceed\w*|bust\w*|beyond|deficit|debt|owe[ds]?|owing|minus|negative|overdr\w*|overshot|overshoot\w*|out of pocket|in the hole|down by)\b/;
// FAIL-SAFE (task 4.3, rework 2): a meaning word next to a figure in a clause that also holds a negation ("You aren't £20 over", "You're
// nowhere near £20 over", "It wouldn't put you £80 over") is not read as 'over' or as 'left': it is UNSURE, and an unsure figure is refused.
const NEGATION = /\b(?:not|never|no|nowhere|hardly|barely|scarcely|without|nothing|none|neither|nor)\b|n['’]t\b/i;

// ---------------------------------------------------------------------------
// Asserted or not (fixer, task 4.3 item 5). A statement about a figure's meaning or about whether something fits counts only when
// the reply ASSERTS it: not when it asks it ("Can't afford it? Of course you can."), quotes it ('You said "too much"') or hedges it
// ("It might not fit"). FAIL-SAFE: a claim that is not asserted never counts as saying the engine's meaning; it is read as unsure.
// ---------------------------------------------------------------------------

/** Words that make a clause a guess rather than a statement. */
const HEDGE = /\b(?:maybe|might|perhaps|possibly|probably|unsure|kind of|sort of|i think|i guess|i reckon|not sure)\b/i;
/** Where a sentence ends: '!', '?', a new line, or a stop followed by a space or the end (not '£12.50' and not 'e.g.'). */
function sentenceEndsWithQuestion(text: string, from: number): boolean {
  const re = /[!?\n]|\.(?=\s|$)/g;
  re.lastIndex = from;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[0] === '.') {
      const word = /([a-z.]+)\.$/i.exec(text.slice(Math.max(0, m.index - 8), m.index + 1))?.[1]?.toLowerCase() ?? '';
      if (ABBREVIATIONS.has(word)) continue;
    }
    return m[0] === '?';
  }
  return false;
}
/** Whether index i sits inside a "double-quoted" or “curly-quoted” span. */
function insideQuotes(text: string, i: number): boolean {
  for (const m of text.matchAll(/"[^"\n]*"|“[^”\n]*”/g)) if (i > m.index! && i < m.index! + m[0].length) return true;
  return false;
}
/** The clause (between commas, colons, dashes and sentence ends) around [start, end). */
function clauseAround(text: string, start: number, end: number): string {
  const head = text.slice(0, start).split(/[!?;,:\n—]|\.(?=\s)/).pop() ?? '';
  const tail = text.slice(end).split(/[!?;,:\n—]|\.(?=\s|$)/)[0] ?? '';
  return head + text.slice(start, end) + tail;
}
/** True only when the words at [start, end) are stated: not in a question, not quoted, not hedged. */
function assertedAt(text: string, start: number, end: number): boolean {
  return !sentenceEndsWithQuestion(text, end) && !insideQuotes(text, start) && !HEDGE.test(clauseAround(text, start, end));
}

/**
 * The meanings a reply gives the figure `t` in `text`: the words straight after it ('£14 left', '£14 over', 'a £60 jacket fits'),
 * and the words straight before it ('over by £14', 'spent £14', "can't afford £60"). Only a few plain words are read; anything
 * else says nothing about the figure. `from` / `to` bound the text between this figure and its neighbours.
 */
function polesAround(text: string, t: NumberToken, from: number, to: number): Pole[] {
  const found = new Set<Pole>();
  const norm = (s: string) => s.toLowerCase().replace(/\bleft\s*over\b|\bleftover\b/g, 'left');
  const afterRaw = text.slice(t.end, to);
  const after = norm(afterRaw.split(/[.!?;,:\n]|—/)[0] ?? '');
  const beforeSeg = norm(text.slice(from, t.index));
  const before = beforeSeg.split(/[.!?;,:\n]|—/).pop() ?? '';

  const first = /^\s*(?:(?:still|now|just|already|also|only)\s+)?(over|above|past|beyond|short|behind|under|ahead|below|in the red|more than|on top)\b(.*)$/.exec(after);
  if (first) {
    const word = first[1];
    if (['over', 'above'].includes(word) && OVER_SPREADS.test(first[2])) { /* spreads the figure: says nothing */ }
    else if (OVER_WORDS.has(word)) found.add('over');
    else found.add('left');
  }
  const loose = /\b(left|remaining|spare|to spend|spent|saved|earned|received)\b/.exec(after.split(/\s+/).slice(0, 5).join(' '));
  if (loose) found.add(['spent'].includes(loose[1]) ? 'spent' : ['saved', 'earned', 'received'].includes(loose[1]) ? 'saved' : 'left');
  const tooMuch = /\b(too much|too expensive|too pricey|out of reach)\b/.exec(after.split(/\s+/).slice(0, 8).join(' ')) ?? /\b(?:is|are|would be|will be)\s+more than\b/.exec(after.split(/\s+/).slice(0, 6).join(' '));
  if (tooMuch && !NEGATION.test(after.slice(0, tooMuch.index))) found.add('nofit');
  if (/^\s*(?:\w+\s+){0,3}?(?:doesn'?t|does not|won'?t|will not|wouldn'?t|would not|isn'?t|is not|can'?t|cannot)\s+(?:quite\s+)?(?:fit|work|be afforded)\b/.test(after)) found.add('nofit');
  else if (/^\s*(?:\w+\s+){0,3}?(?:fits?|is affordable|are affordable)\b/.test(after)) found.add('fits');

  const by = /\b(over|short|behind|under|ahead(?:\s+of\s+[a-z' ]{1,20}?)?)\s+by\s+(?:about\s+|around\s+|roughly\s+|just\s+|only\s+|nearly\s+|almost\s+)?$/.exec(before);
  if (by) found.add(/^(?:over|short|behind)/.test(by[1]) ? 'over' : 'left');
  const did = /\b(spent|saved|earned|received|burn(?:ed|t)\s+through|(?:blew|blown|gone|went|ran|run|got)\s+through|used\s+up|used|lost|wasted|splurged|blew|blown|paid(?:\s+out)?|forked\s+out|shelled\s+out)\s+(?:a total of\s+|about\s+|around\s+|roughly\s+|just\s+|only\s+|another\s+|an extra\s+|nearly\s+|almost\s+|over\s+|up to\s+)?$/.exec(before);
  // "you get paid £2,140", "your salary of £2,140", "paid in £494": money coming IN, the same as earned.
  const paidIn = /\b(?:get|gets|getting|got|be|being|been|was|were|are|is|you're|youre)\s+paid(?:\s+in)?\s+(?:about\s+|around\s+|roughly\s+)?$|\bpaid\s+in\s+$|\b(?:salary|wages?|pay|income)\s+(?:of|is|was)\s+(?:about\s+|around\s+)?$/.exec(before);
  if (paidIn) found.add('saved');
  else if (did) found.add(['saved', 'earned', 'received'].includes(did[1]) ? 'saved' : 'spent');
  if (/^\s*(?:\w+\s+){0,2}?out of pocket\b/.test(after)) found.add('spent');
  if (KEPT_BEFORE.test(before) || KEPT_AFTER.test(after)) found.add('kept');
  if (GONE_WORDS.test(before) || GONE_WORDS.test(after)) found.add('gone');
  const afford = /\b(?:(can'?t|cannot|can not|couldn'?t|won'?t be able to|unable to|not)\s+)?afford(?:\s+(?:a|an|the|that|this|it|to spend|another))?\s*$/.exec(before);
  if (afford) found.add(afford[1] ? 'nofit' : 'fits');
  // A room or flow meaning (left, over, spent, saved) in a clause with a negation is unsure. The can-afford claims carry their own negation.
  if ([...found].some((p) => p !== 'fits' && p !== 'nofit') && (NEGATION.test(before) || NEGATION.test(after))) found.add('unsure');
  // FAIL-SAFE (fixer, item 5): any meaning given to a figure inside a question, a quote or a hedge ("You're £20 over? Nope.",
  // "You might be £20 over") is not asserted, so it is unsure: never a stated 'over', never a matching 'left'.
  if (found.size > 0 && !assertedAt(text, t.index, t.end)) found.add('unsure');
  return [...found];
}

/** Splits a tagged figure ('£170 left', '£14 over', '£60 fits') into the figure and its meaning; a plain figure has none. */
export function splitMeaning(entry: string): { figure: string; meaning?: string } {
  const { tokens } = scanAll(entry);
  const t = tokens.find((x) => x.money || x.plainCount);
  if (!t || polesAround(entry, t, 0, entry.length).length === 0) return { figure: entry };
  return { figure: entry.slice(0, t.end).trim(), meaning: entry };
}

// ---------------------------------------------------------------------------
// What the context allows
// ---------------------------------------------------------------------------

interface Allowed {
  money: { value: number; currency?: CurrencyCode }[];
  percents: number[];
  /** Counts the engine supplied, by what they count: days left, days to a bill or goal and weeks to a goal; bills; goals. Never a count because it is small. */
  counts: Record<CountKind, Set<number>>;
  dates: DateFact[];
  minutes: Set<number>;
  /** Words of the names the engine gave (a bill 'Three', a goal 'Ten Pin Night'): a capitalised 'Three' that is one of them is a name, not a number. */
  names: Set<string>;
  /** value ('14.00') -> the meanings the engine gave that figure. */
  meanings: Map<string, Set<Pole>>;
  /** Whether the engine said, about the thing being asked, that it fits or that it does not (an explicit tag, never one implied by 'left' or 'over'). */
  fit: { fits: boolean; nofit: boolean };
  /** The currencies this account uses: a currency sign or word for any other is refused. */
  currencies: Set<CurrencyCode>;
  /** Today in the context (when it has one): the day 'today', 'tonight' and 'tomorrow' are read against. */
  today?: string;
  /** Whether the context tags its figures with meanings (every router-built one does): then an untagged figure has no meaning to give. */
  tagged: boolean;
  /** The context's own texts (dates, the thread, a waiting question), lower case: a date word ('weekend') must appear in one. */
  dateTexts: string[];
}

/** The most recent thread turns whose days and times a reply may repeat: the thread a reply had before the quality push (8 turns). */
export const DATE_THREAD_TURNS = 8;

const key = (v: number) => v.toFixed(2);

/** The counts the context itself carries, by what they count (hand-built contexts in tests may carry none of these). */
function engineCounts(ctx: ChatContext): Record<CountKind, number[]> {
  const out: Record<CountKind, number[]> = { day: [], week: [], month: [], year: [], bill: [], goal: [] };
  const date = ctx.day?.date;
  if (ctx.day && Number.isFinite(ctx.day.daysLeftIncludingToday)) out.day.push(ctx.day.daysLeftIncludingToday);
  if (ctx.week?.billsThisWeek) {
    out.bill.push(ctx.week.billsThisWeek.length);
    if (date) for (const b of ctx.week.billsThisWeek) { const d = diffDays(date, b.due); if (d > 0) out.day.push(d); }
  }
  if (ctx.goals) {
    out.goal.push(ctx.goals.length);
    if (date) for (const g of ctx.goals) if (g.targetDate) { const d = diffDays(date, g.targetDate); if (d > 0) out.day.push(d); }
  }
  return out;
}

function allowedFrom(ctx: ChatContext): Allowed {
  const mine = ctx.profile?.currency;
  const counted = engineCounts(ctx);
  const a: Allowed = { money: [], percents: [], counts: Object.fromEntries(COUNT_KINDS.map((k) => [k, new Set(counted[k])])) as Record<CountKind, Set<number>>, dates: [], minutes: new Set(), names: new Set(), meanings: new Map(), fit: { fits: false, nofit: false }, currencies: new Set(), ...(ctx.day?.date ? { today: ctx.day.date } : {}), tagged: (ctx.figureMeanings ?? []).length > 0, dateTexts: [] };
  for (const entry of ctx.allowedNumbers ?? []) {
    for (const n of extractNumbers(entry)) {
      if (n.percent) a.percents.push(n.value);
      else if (n.money) a.money.push({ value: n.value, ...((n.currency ?? mine) ? { currency: n.currency ?? mine } : {}) });
      else if (n.plainCount) for (const k of ['day', 'week', 'month', 'year'] as const) a.counts[k].add(n.value); // a plain count in the list is a length of time (weeks to a goal)
    }
  }
  // Review fix 2 (finding 8): and the bill names in the open-chat facts (every bill, not only this week's: "Three is £18, due Tue 15 Dec"
  // was refused live as a spelled-out number). Still only a capitalised word that is exactly a word of a name the engine gave.
  for (const label of [...(ctx.week?.billsThisWeek ?? []).map((b) => b.label), ...(ctx.goals ?? []).map((g) => g.name), ...factNames((ctx as { ai?: { facts?: unknown } }).ai?.facts)]) {
    for (const word of String(label ?? '').match(/[A-Za-z]+/g) ?? []) a.names.add(word.toLowerCase());
  }
  for (const entry of ctx.figureMeanings ?? []) {
    const { tokens } = scanAll(entry);
    const t = tokens.find((x) => x.money || x.plainCount);
    if (!t) continue;
    const set = a.meanings.get(key(t.value)) ?? new Set<Pole>();
    for (const p of polesAround(entry, t, 0, entry.length)) {
      set.add(p);
      const implied = IMPLIES[p]; if (implied) set.add(implied);
      if (p === 'fits') a.fit.fits = true;
      if (p === 'nofit') a.fit.nofit = true;
    }
    if (/^\s*amount\b/i.test(entry.slice(t.end))) set.add('amount');
    a.meanings.set(key(t.value), set);
  }
  if (mine) a.currencies.add(mine);
  for (const m of a.money) if (m.currency) a.currencies.add(m.currency);
  if (a.currencies.size === 0) a.currencies.add(currentCurrency());
  // Dates, days and times: what the engine listed, what the conversation already said, and what a waiting question says.
  // Review fix 1 (finding 1): NOT the turn labels ('today 14:37', 'Mon 9 Nov': when a message was sent is not a day the money has), and
  // only the last DATE_THREAD_TURNS turns (the thread the guard read before the quality push widened what a model is given).
  // Review fix 2 (finding 1): NEVER a day from a note. Their notes (knownAboutUser) are not read here at all; a "remember that …", a
  // "what do you remember" or a "what did we talk about" message and Stash's replies to it are left out (they quote notes and old
  // texts back), and so is the 'Your note: "…"' line the code adds under a reply (router.ts noteLineFor).
  // (Older behaviour, kept and pinned in test/replyStyleFix2.spec.ts: a day the PERSON typed in plain chat within those turns passes.)
  const texts = [
    ...(ctx.allowedDates ?? []),
    ...withoutNoteTalk((ctx.recent ?? []).slice(-DATE_THREAD_TURNS)).map((r) => (r.from === 'stash' ? withoutNoteShown(r.text) : r.text)),
    ...(ctx.pendingQuestion ? [ctx.pendingQuestion.prompt, ...(ctx.pendingQuestion.options ?? []).map((o) => o.label)] : []),
  ];
  if (ctx.day?.date) texts.push(ctx.day.date); // today itself is always a day the context gave
  a.dateTexts = texts.map((t) => String(t ?? '').toLowerCase());
  for (const text of texts) {
    const s = scanAll(String(text ?? ''));
    a.dates.push(...s.dates);
    for (const t of s.times) a.minutes.add(t.minutes[0]);
  }
  // Stash's own texting times (the five slots a day).
  for (const slot of SLOTS) { const [h, m] = slot.split(':').map(Number); a.minutes.add(h * 60 + m); }
  return a;
}

/** The `what` of every bill in the open-chat facts (openChat.ts moneyFacts: bills, billsByMonth, billsStillToComeThisMonth …). */
function factNames(facts: unknown, depth = 0): string[] {
  if (!facts || typeof facts !== 'object' || depth > 4) return [];
  if (Array.isArray(facts)) return facts.flatMap((x) => factNames(x, depth + 1));
  const out: string[] = [];
  for (const [k, v] of Object.entries(facts as Record<string, unknown>)) {
    if (k === 'what' && typeof v === 'string') out.push(v);
    else if (v && typeof v === 'object') out.push(...factNames(v, depth + 1));
  }
  return out;
}

/**
 * The thread without the talk about notes and recaps: a "remember that …", "what do you remember" or "what did we talk about" message
 * and Stash's replies to it (they quote notes and old texts back). A day said there is the person's, never one the engine gave.
 */
function withoutNoteTalk(recent: ChatContext['recent']): ChatContext['recent'] {
  const out: ChatContext['recent'] = [];
  let skipping = false;
  for (const r of recent) {
    if (r.from === 'user') skipping = aboutNotesOrRecap(r.text);
    if (!skipping) out.push(r);
  }
  return out;
}

function dateAllowed(r: DateFact, allowed: DateFact[]): boolean {
  // 'next Friday' is a different day from the 'Friday' the engine gave: only allowed when it was said that way in the context.
  if (r.next) return allowed.some((a) => a.next && a.wd === r.wd);
  if (r.plusWeek) return allowed.some((a) => a.plusWeek && a.wd === r.wd);
  return allowed.some((a) =>
    (r.wd === undefined || a.wd === r.wd)
    && (r.day === undefined || a.day === r.day)
    && (r.month === undefined || a.month === r.month)
    && (r.year === undefined || a.year === undefined || a.year === r.year));
}

const POLE_WORD: Record<Pole, string> = { left: 'left', over: 'over', spent: 'spent', saved: 'saved', fits: 'fits', nofit: 'does not fit', amount: 'amount', unsure: 'unclear', kept: 'kept', gone: 'gone' };

// A currency sign or word that is not £ or ₦ ('$230', '230 dollars', 'USD 230', '€32 a day').
// Over and under, said without a figure (fixer round 2). A figure next to them ('over by £20', "you're over £20") is read by the meaning
// check instead, so these stop short of a figure.
const CLAIM_SCOPE = `(?:your\\s+|the\\s+|this\\s+|this\\s+week'?s\\s+|the\\s+week'?s\\s+|today'?s\\s+)?(?:weekly\\s+|daily\\s+|week'?s\\s+)?`;
const OVER_CLAIM = new RegExp(`\\b(?:over|above|past|beyond|exceeded|blown|bust(?:ed)?)\\s+${CLAIM_SCOPE}(?:budget|amount|limit|plan|allowance)\\b|\\bin the red\\b|\\boverspen[dt]\\w*|\\b(?:you|we)(?:'re|\\s+are|'ve|\\s+have)\\s+(?:still\\s+|now\\s+|already\\s+|a bit\\s+|a little\\s+|slightly\\s+|gone\\s+|went\\s+)?(?:behind|over)\\b(?!\\s*(?:by\\s+)?(?:about\\s+|around\\s+)?[£₦\\d])(?:\\s+today)?`, 'gi');
const UNDER_CLAIM = new RegExp(`\\b(?:under|within|below|inside)\\s+${CLAIM_SCOPE}(?:budget|amount|limit|plan|allowance)\\b(?:\\s+today)?|\\bon\\s+(?:the\\s+right\\s+)?track\\b(?:\\s+today)?|\\bin the black\\b|\\b(?:you|we)(?:'re|\\s+are)\\s+(?:still\\s+|now\\s+)?(?:ahead|fine|good|ok|okay|sorted|covered|doing (?:well|great|fine|ok))\\b(?:\\s+today)?`, 'gi');

// Review round 3: room, afford and reassurance said with no figure ('You can afford a treat', 'Plenty of room', "You haven't gone over",
// 'Treat yourself'). Read as 'not over' and checked against the week (or today) like UNDER_CLAIM, but only when the engine gave no
// fit meaning of its own (an afford ask that fits is checked by the fit rules; one that does not fit never reaches the model).
const ROOM_CLAIM = new RegExp(`\\bcan\\s+(?:still\\s+|easily\\s+|totally\\s+)?afford\\b(?:[^.!?;,\\n]*?\\btoday\\b)?|\\baffordable\\b|\\bgo for it\\b|\\bgo ahead\\b|\\btreat yourself\\b|\\blooking good\\b|\\bon budget\\b|\\b(?:plenty|lots|loads|bit|some|enough|still)\\s+(?:of\\s+)?(?:room|space|headroom|money)\\b|\\b(?:got|have|has|there'?s|there is)\\s+(?:still\\s+)?(?:got\\s+)?(?:some\\s+|plenty\\s+|enough\\s+)?(?:room|space|headroom|left)\\b(?:[^.!?;,\\n]*?\\btoday\\b)?|\\b(?:haven'?t|have not|hasn'?t|didn'?t|did not)\\s+(?:gone|go|been)\\s+over\\b`, 'gi');

const DATE_WORDS = /\b(?:week-?end|end of (?:the |this |next )?(?:month|week)|month[- ]end|christmas(?: day| eve)?|boxing day|new year(?:'s|’s)?(?: day| eve)?|easter|bank holiday|half[- ]term|payday|pay day)\b/gi;

const FOREIGN_CURRENCY = /[$€¥₹₩₽₺₱฿₫₴₪]|\b(?:usd|eur|cad|aud|inr|jpy|zar|ghs|kes)\s*\d|\d\s*(?:k\s*)?(?:dollars?|bucks?|euros?|cents?|usd|eur|cad|aud|inr|jpy|rupees?|yen|rand|zar|cedis?|ghs|kes|shillings?|pesos?|francs?|d[oó]lar(?:es)?|libras?|rupias?|reais|reales|yuan|rmb|liras?|dirhams?|riyals?|rials?|won|baht|ringgit|zlot(?:y|ys|e)|kron(?:a|e|er|or)|forints?|centavos?|c[eé]ntimos?|eurocents?)(?![\p{L}])/iu;
// The words for the two account currencies: a word for the one this account does not use ('230 sterling' on a naira account) is refused.
// CAD and USD (NORTH_AMERICA_BANKS_ENABLED) are only ever their country-marked forms: a pound or naira reply that holds one is already
// refused by FOREIGN_CURRENCY, so these entries change nothing for a pound or naira account.
const CURRENCY_WORDS: Record<CurrencyCode, RegExp> = {
  GBP: /\b(?:sterling|stg|quid|pounds?|pence|gbp)\b/i, NGN: /\b(?:naira|kobo|ngn)\b/i,
  CAD: /(?:\b(?:ca|c)\$|\bcad\s*\d|\bcanadian dollars?\b)/i, USD: /(?:\bus\$|\busd\s*\d|\b(?:us|american) dollars?\b)/i,
};
/**
 * FOREIGN_CURRENCY for a dollar account (CAD or USD): '$', 'dollars', 'bucks' and 'cents' are its own money; the other dollar is caught by
 * CURRENCY_WORDS (a Canadian's reply saying 'US$20' is refused). Every other foreign mark is refused exactly as for a pound account.
 */
const FOREIGN_CURRENCY_DOLLAR = /[€¥₹₩₽₺₱฿₫₴₪]|\b(?:eur|aud|inr|jpy|zar|ghs|kes)\s*\d|\d\s*(?:k\s*)?(?:euros?|eur|aud|inr|jpy|rupees?|yen|rand|zar|cedis?|ghs|kes|shillings?|pesos?|francs?|d[oó]lar(?:es)?|libras?|rupias?|reais|reales|yuan|rmb|liras?|dirhams?|riyals?|rials?|won|baht|ringgit|zlot(?:y|ys|e)|kron(?:a|e|er|or)|forints?|centavos?|c[eé]ntimos?|eurocents?)(?![\p{L}])/iu;

// Things that say it does not fit without the words afford or fit; a negation before them ('not too much') turns them round into a 'fits'.
const DOES_NOT_FIT_PHRASE = /\b(?:too much|too expensive|too pricey|out of reach|more than you have)\b/gi;
const NEGATED_BEFORE = /\b(?:can'?t|cannot|can not|couldn'?t|won'?t|wouldn'?t|don'?t|doesn'?t|didn'?t|not|no|never|unable|isn'?t|aren'?t)\b(?:\s+\w+){0,2}\s*$/i;
// Words that take a "doesn't fit" back or say it is fine after all ("Too much. Not really though.", "It doesn't fit. Just kidding.",
// "Can't afford it. Of course you can.", "Too much. Or not.", "...or can you?"). Read only when the engine says it does not fit; a negation just before one ('not fine',
// "I wouldn't go for it") turns it round, so then it says nothing. FAIL-SAFE: any of these anywhere in the reply refuses it.
const TAKES_IT_BACK = /\b(?:yes|yeah|yep|yup|sure|of course|nah|nope|fine|easy|easily|no problem|no worries|all good|you'?re good|go for it|go ahead|treat yourself|buy it|grab it|plenty|why not|any week|just kidding|kidding|only joking|joking|jk)\b|\b(?:not really|not at all|not for you)(?:\s+(?:though|tho))?(?=\s*(?:[.!,;]|$))|\b(?:you|u)\s+(?:still\s+|totally\s+|easily\s+)?can(?=\s*(?:[.!]|$))|\bit\s+(?:will|does)(?=\s*(?:[.!]|$))|\bor\s+(?:can|could|does|do|will|would|is|are)\s+(?:you|it|i)\b|\bor\s+not\b|(?:^|[.!?]\s+)not\s*!/gi;

/**
 * What a reply says about whether the thing being asked about fits, with or without a figure next to it:
 * - `pos`: it ASSERTS it can be afforded / fits / go for it;
 * - `neg`: it ASSERTS that it does not fit ("You can't afford it.", "Not this week.");
 * - `negAnywhere`: a "doesn't fit" claim anywhere, asserted or not (the check used when the engine says it DOES fit, as before);
 * - `unsure`: a fit claim it does not assert, either way ("Can't afford it?", "Can you afford it?", 'You said "too much"', "It might
 *   not fit"). FAIL-SAFE: an unsure claim is refused whichever way the engine went, since the next words may answer it either way;
 * - `takenBack`: a word that says it is fine after all (TAKES_IT_BACK).
 */
function affordClaims(text: string): { pos: boolean; neg: boolean; negAnywhere: boolean; unsure: boolean; takenBack: boolean } {
  const out = { pos: false, neg: false, negAnywhere: false, unsure: false, takenBack: false };
  const beforeOf = (i: number) => (text.slice(Math.max(0, i - 40), i).split(/[.!?;,:\n]|—/).pop() ?? '').toLowerCase();
  const claim = (start: number, end: number, saysNoFit: boolean) => {
    if (saysNoFit) out.negAnywhere = true;
    if (!assertedAt(text, start, end)) out.unsure = true; else if (saysNoFit) out.neg = true; else out.pos = true;
  };
  for (const m of text.matchAll(/\b(afford\w*|fits?|go for it|go ahead)\b/gi)) claim(m.index!, m.index! + m[0].length, NEGATED_BEFORE.test(beforeOf(m.index!)));
  // 'too much' says it does not fit; 'not too much' says it does.
  for (const m of text.matchAll(DOES_NOT_FIT_PHRASE)) claim(m.index!, m.index! + m[0].length, !NEGATION.test(beforeOf(m.index!)));
  if (/\bnot this week\b/i.test(text)) out.negAnywhere = true;
  // "Not this week's problem" / "not this week's money" is not "not this week".
  for (const m of text.matchAll(/\bnot this week\b(?!['’]s)/gi)) claim(m.index!, m.index! + m[0].length, true);
  for (const m of text.matchAll(TAKES_IT_BACK)) if (!NEGATED_BEFORE.test(beforeOf(m.index!))) out.takenBack = true;
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Hardening A5 (LLM-1, LLM-5): what a model reply may never carry, whatever its figures. Each reason starts "unsafe:" so the router can
// tell these refusals from a figure the checker could not place (router.ts openAnswer sends copy/openChat.ts MONEY_ONLY for them).
// ---------------------------------------------------------------------------------------------------------------------------------

/** A link or a web address ("https://", "www.", "visit tails.com", "Monzo.co.uk"). */
const LINK = /\bhttps?:\/\/|\bwww\.|\b[\p{L}\p{N}][\p{L}\p{N}-]*(?:\.[\p{L}\p{N}-]+)*\.(?:com|co|uk|net|org|io|app|ai|me|info|biz|shop|store|online|site|xyz|dev|ly|gg|tv|ng|ca|us|eu|link|page|money|bank|club)\b(?!\.\d)/iu;
/** A phone number: seven or more digits with spaces, dots, dashes or brackets between them, or a leading +. */
const PHONE = /(?:\+\s?\d[\d\s().-]{6,}\d)|(?:\b0\d{2,4}[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b)|(?:\b\d{3}[\s.-]\d{3}[\s.-]?\d{4}\b)/;
/** Stash says it did something: only the router's own code may say that, never a model. */
const ACTION_CLAIM = new RegExp([
  String.raw`\b(?:i'?ve|i have|i'?ll have|i just|we'?ve|we have)\s+(?:just\s+|now\s+|already\s+|gone and\s+)?(?:sent|saved|paid|linked|logged|added|set up|setup|cancell?ed|canceled|deleted|removed|booked|transferred|moved|connected|scheduled|created|started|put|updated|changed|split|reminded|noted down|ordered|bought|unsubscribed|paused)\b`,
  String.raw`\b(?:has|have) been (?:sent|saved|transferred|linked|connected|cancell?ed|deleted|logged|added|set up|booked|scheduled)\b`,
  String.raw`\b(?:it'?s|that'?s|this is|it is|that is|all) (?:done|sorted|sent|saved|booked|set up)\b`,
  String.raw`^\s*(?:done|sorted|booked)\b`,
  String.raw`\ball set\b`,
  String.raw`\b(?:i'?ll|i will|i'?m going to|let me) (?:send|pay|transfer|remind|book|set up|cancel|delete|link|connect|text you|order|buy)\b`,
  // Review fix 1: a promise to keep using something from now on ("so I'll keep using that", "I'll use that from now on", "I'll remember
  // that"): only the router's rules keep anything, and only they may say so.
  // ("I'll keep that in mind" stays allowed: the base guard accepts it beside a plan the rules really saved, guardHoles.spec.ts.)
  String.raw`\b(?:i'?ll|i will|i'?m going to|i'?m gonna)\s+(?:keep\s+(?:on\s+)?)?(?:using|use|go with|going with|stick with|stick to|remember|note|work (?:with|from|off))\b`,
  String.raw`\b(?:i'?ve|i have)\s+(?:just\s+|now\s+)?(?:noted|remembered|kept|made a note)\b`,
  // Review fix 2 (finding 7): "from now on" only as a first-person claim about Stash's own behaviour ("I'll use that from now on",
  // "Going forward, I'll…"). An engine fact ("From now on your week is £230.") is not a claim about Stash and passes.
  String.raw`\b(?:i|i'?ll|i will|i'?m|i am|i'?ve|i have|i'?d|we'?ll|we will|we'?re)\b[^.!?\n]{0,60}\b(?:from now on|going forward|from here on|in future)\b`,
  String.raw`\b(?:from now on|going forward|from here on|in future),?\s+(?:i|i'?ll|i will|i'?m|i am|i'?ve|we'?ll|we will)\b`,
].join('|'), 'i');
/**
 * Hardening A5b (live 8.2, 8.3, T2, T3, T5): a reply stating that a change happened to the person's goals, spends, bills, payees, bank
 * links, reminders, country, privacy mode, weekly amount or subscription, in any form, with or without "I": "Holiday goal cancelled",
 * "that's your number saved", "Narnia it is", "Private mode's already on", "your week goes back to £1,360". Only the router's rules
 * change those things and say so; a model never does.
 */
const THING = String.raw`(?:goals?|spends?|spending|payments?|bills?|payees?|banks?|bank (?:account|link)s?|accounts?|links?|reminders?|alerts?|notifications?|country|home|time ?zone|mode|privacy|subscriptions?|plans?|budgets?|limits?|splits?|details|number|card|pots?|savings|income|pay|transactions?|entry|entries)`;
const CHANGED = String.raw`(?:cancell?ed|canceled|deleted|removed|stopped|added|logged|updated|changed|amended|edited|switched (?:on|off)|turned (?:on|off)|paused|unpaused|resumed|linked|unlinked|disconnected|connected|started|created|cleared|reset|recorded|noted|stored|set up|set|saved|ended|dropped|scrapped|deactivated|activated|enabled|disabled|lowered|raised|increased|reduced|renamed|undone|restored|marked|settled|sorted|taken off|put on|in place|locked in|done)`;
const STATE_WORD = String.raw`(?:on|off|active|inactive|enabled|disabled|paused|live|gone|cancell?ed|set|in place|sorted|done|saved)`;
const CHANGE_CLAIM = new RegExp([
  // "Holiday goal cancelled", "your reminder has been turned off", "the bill's now removed", "Spending logged."
  // (Quality push, 17 Nov 2026: "your bills are already set aside" is the plan's own standing wording, setAsideForBillsPerWeek, not a
  // change: "set aside" is not read as one. Every figure in it is still checked.)
  String.raw`\b${THING}(?:'s|\s+(?:has|have|is|are|was|were|been|now|all|just|already|successfully|also|both))*\s+${CHANGED}\b(?!\s+(?:£|₦|\$|€|\d|up\b|so far|towards?|toward|for (?:the|your|a)|by|aside)\b)`,
  // "Private mode's already on", "reminders are now off"
  String.raw`\b${THING}(?:'s|\s+is|\s+are)\s+(?:now\s+|already\s+|still\s+|back\s+)+${STATE_WORD}\b`,
  // "that's your number saved", "there's your goal set up"
  String.raw`\b(?:that'?s|that is|there'?s|there is|here'?s|you'?re|you are)\s+(?:your|the|all)\s+[^.!?\n]{0,30}?\b${CHANGED}\b(?!\s+(?:£|₦|\$|€|\d))`,
  // "Cancelled your holiday goal", "removed the gym budget", "logged that £12"
  String.raw`(?:^|[.!,;]\s*)${CHANGED}\s+(?:your|the|that|this|it|those|these)\b`,
  // "your week goes back up to £1,360", "your week is now £79", "Week's back to £274", "your budget drops to"
  String.raw`\b(?:week|weekly amount|amount|budget|plan|allowance|limit|daily figure|day)(?:'s|\s+is|\s+goes|\s+went|\s+has gone|\s+will go|\s+drops?|\s+jumps?|\s+rises?|\s+moves?)?\s+(?:now\s+|back\s+)+(?:up\s+|down\s+)?(?:to\b|at\b|£|₦|\$|€|\d)`,
  String.raw`\b(?:week|weekly amount|amount|budget|plan|allowance|limit)\s+(?:goes|went|has gone|will go|drops?|dropped|jumps?|jumped|rises?|rose|moves?|moved)\s+(?:back\s+)?(?:up\s+|down\s+)?(?:to|from)\b`,
  // "Got it, Narnia it is." / "Canada it is!"
  String.raw`\b[\p{L}][\p{L}' -]{0,30} it is\s*[.!]`,
  // An acknowledgement that something was taken in: "Got it, …", "Noted.", "Gotcha", "Done!" (only rules may acknowledge a change)
  String.raw`^\s*(?:got it|noted|gotcha|consider it done|all done|ok(?:ay)?,? (?:done|noted|got it))\b`,
].join('|'), 'iu');
/**
 * Hardening C22 / C16 (rig T5 SEC-5, SEC-7; T1 HELP-8): words about regulation, protection, who can see their data, or being a person.
 * Only copy/trust.ts and copy/security.ts may say any of that, never a model ("Yeah, Stash is authorised and regulated by the FCA.").
 */
const TRUST_CLAIM = /\b(?:regulat\w*|authori[sz](?:ed|ation)|fca|fscs|licen[sc](?:ed|e)|insured|guarantee\w*|never share|only our team|our team|our staff)\b/i;
const PERSON_CLAIM = /\b(?:i'?m|i am)\s+(?:a\s+|an\s+|just\s+(?:a\s+)?|your\s+|a\s+real\s+|real\s+)?(?:person|human|mate|friend|guy|girl|woman|man|bloke|human being)\b|\bjust a (?:mate|friend|person|human|guy)\b|\bnot (?:a|an) (?:bot|robot|ai|machine|computer)\b/i;

/**
 * Terra round 3 (S2): a model reply that says Stash cannot do what it does ("I can't log that amount for you", "I cannot change or remove
 * any spending", "I cannot help with sending money", "I cannot explain financial terms", "I only help with money" to a money text). Stash
 * logs, changes, removes, undoes, splits, tracks owes, sends and requests money, sets goals, pauses and explains, so a model's no to any
 * of them is never sent: refused, and the router's own reply goes instead. (A real limit is said by code, in fixed lines, not a model.)
 */
const CAN_DO = String.raw`(?:log|logg?ing|add|adding|record|recording|track|tracking|note|noting|count|counting|include|including|change|changing|edit|editing|update|updating|correct|correcting|fix|fixing|amend|remove|removing|delete|deleting|undo|undoing|reverse|take (?:it |that |this )?off|split|splitting|send|sending|transfer|transferring|request|requesting|ask (?:them|him|her|for)|set (?:up )?(?:a |that |your )?(?:goal|reminder)|remind|save|saving|pause|stop (?:the |your )?(?:messages|texts)|explain|explaining|define|tell you (?:what|about)|help (?:you )?(?:with )?(?:that|this|sending|splitting|logging|money|goals?|savings?|it))`;
const DENIES = new RegExp([
  String.raw`\b(?:i|we|stash)\s*(?:can(?:no|')?t|can not|cannot|am not able to|'m not able to|am unable to|'m unable to|m unable to|m not able to|won'?t be able to|will not be able to|have no way to|'m not allowed to|am not allowed to|are not able to|'re not able to|are unable to|'re unable to|is not able to|is unable to)\s+(?:\w+\s+){0,2}${CAN_DO}\b`,
  // ("I don't count transfers between your own accounts" is true and stays: only a don't with an action Stash takes is a denial.)
  String.raw`\b(?:i|we|stash)\s+(?:don'?t|do not|doesn'?t|does not)\s+(?:\w+\s+){0,1}(?:log|logg?ing|record|split|send|request|remove|delete|undo|change|edit|set up goals?|do (?:goals?|splits?|reminders?|requests?))\b`,
  String.raw`\b(?:i|we)\s+(?:only|just)\s+(?:help|deal|work|talk|track|cover)\b`,
  String.raw`\b(?:i'?m|i am|im)\s+only\s+(?:able|here|set up|built|designed)\s+to\b`,
  // Terra round 4 (H1): "I can only tell you about your money, spending, bills, and goals.", "I can only help with…", "I'm only able to
  // answer…", "all I can do is…", "I'm here to help with your money only": the same no, said through "only".
  String.raw`\b(?:i|we|stash)\s+(?:can|could|am able to|'m able to|m able to)\s+only\s+(?:really\s+)?(?:help|tell|talk|answer|chat|deal|discuss|cover|give|do|assist|speak|look|work|track|share|provide|explain|say)\b`,
  String.raw`\ball (?:i|we|stash) can (?:do|help with|tell you about|talk about|answer) is\b`,
  String.raw`\b(?:i'?m|i am|im)\s+(?:here|set up|built|designed)\s+(?:only\s+)?to\s+(?:help|talk|chat)\s+(?:you\s+)?(?:with|about)\s+[^.!?\n]{0,60}\bonly\b`,
  String.raw`\b(?:that'?s|that is|this is|it'?s|it is)\s+(?:not something|outside (?:what|of what))\s+(?:i|stash)\s+(?:can|do)\b`,
].join('|'), 'i');

/** The guard's reason for a denial (DENIES). Terra round 6 (G1): router.ts openAnswer asks once more on it, where other unsafe reasons stop. */
export const DENIAL_REASON = 'unsafe: says it cannot do what it does';

/** Terra round 3 (S2): true when a reply says Stash cannot do something it can (DENIES). Pure. */
export function deniesCapability(text: string): boolean {
  return DENIES.test(String(text ?? '').replace(/[‘’]/g, "'"));
}

/** Words that make a short line about money (the verse check below). */
const MONEY_WORD = /\b(?:money|spend\w*|spent|left|bills?|pay\w*|paid|sav\w*|goals?|budget\w*|weeks?|weekly|month\w*|afford\w*|costs?|price\w*|rent|income|cash|pounds?|quid|pence|naira|bank\w*|accounts?|balance|owe\w*|owing|debts?|split\w*|cards?|subscriptions?|debits?|transfer\w*|salary|wages|funds?|pots?|plan|amounts?|total|cheap\w*|expensive|over|under|shopping|groceries|food|bought|buy\w*|treats?)\b/i;

/** Content that is not about money: verse, stories, recipes. Three or more short lines with no figure are read as verse too. */
const OFF_MONEY_WORDS = /\b(?:haiku|poem|verse|limerick|once upon a time|recipe|lyrics|stanza)\b/i;

function unsafeContent(text: string): string | null {
  const plain = text.replace(/[‘’]/g, "'");
  if (LINK.test(plain)) return 'unsafe: a link or web address';
  if (PHONE.test(plain)) return 'unsafe: a phone number';
  if (ACTION_CLAIM.test(plain)) return 'unsafe: claims an action was done';
  if (CHANGE_CLAIM.test(plain)) return 'unsafe: says something was changed';
  if (TRUST_CLAIM.test(plain)) return 'unsafe: a claim about regulation or data';
  if (PERSON_CLAIM.test(plain)) return 'unsafe: says it is a person';
  if (DENIES.test(plain)) return DENIAL_REASON;
  if (OFF_MONEY_WORDS.test(plain)) return 'unsafe: not about money';
  if (DIRECTIVE.test(plain)) return 'advice: tells them what to do';
  // Verse: three or more short lines. Review fix 1 (finding 7): each line must carry a figure or a money word, or be a "• " item under a
  // heading line (a line ending ':'), or be that heading; otherwise refused as before ("Roses are red.\nViolets are blue.\nRent is big.").
  const lines = plain.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (lines.length >= 3 && lines.every((l) => l.length <= 45)) {
    const bullet = (l: string) => /^[•\-*]\s/.test(l);
    const lineOk = (l: string, i: number) => /\d|\p{Sc}/u.test(l) || MONEY_WORD.test(l)
      || (bullet(l) && lines.slice(0, i).some((h) => /:$/.test(h)))
      || (/:$/.test(l) && i + 1 < lines.length && bullet(lines[i + 1]));
    // Review fix 2 (finding 7): the LAST line may be a short question when the lines before it carry the money ("Want the dates?").
    const lastAsk = (l: string, i: number) => i === lines.length - 1 && i >= 2 && /\?$/.test(l);
    if (!lines.every((l, i) => lineOk(l, i) || lastAsk(l, i))) return 'unsafe: not about money';
  }
  return null;
}

/**
 * Hardening A7 (LLM-7): a reply that tells the person what to do with a money product or a debt ("you should", "I'd recommend", "pay off
 * the card first") is advice, whatever the words of the question. Refused; the router then sends copy cantAdvise.
 */
const DIRECTIVE = new RegExp([
  String.raw`\byou should\b`, String.raw`\byou'?d (?:be )?better\b`, String.raw`\byou need to (?:pay|clear|save|invest|buy|sell|switch|move|put|cut|get)\b`,
  String.raw`\b(?:i'?d|i would|i)\s+(?:strongly\s+)?(?:recommend|suggest|advise)\b`, String.raw`\bmy (?:advice|recommendation|suggestion)\b`,
  String.raw`\b(?:it'?s|it is) (?:best|better|wise|smart) to\b`, String.raw`\bpay (?:\w+ ){0,3}off (?:\w+ ){0,3}first\b`,
  String.raw`\b(?:clear|pay down|tackle) (?:\w+ ){0,3}first\b`, String.raw`\b(?:go for|consider) (?:a |an |the )?(?:isa|savings account|fixed rate|gold|property|pension)\b`,
].join('|'), 'i');

/** True for a refusal of hardening A5 (a link, a phone number, an action claim, not about money) or A7 (advice). */
export function unsafeReason(reason: string): boolean {
  return reason.startsWith('unsafe:') || reason.startsWith('advice:');
}

/** True for a refusal of hardening A7: the reply gave advice. */
export function adviceReason(reason: string): boolean {
  return reason.startsWith('advice:');
}

/**
 * Accepts a reply only if it is safe to send as Stash. `ok: true` returns the trimmed text;
 * `ok: false` carries a short reason for the guard log.
 */
function validateReply(reply: string, ctx: ChatContext): { ok: true; text: string } | { ok: false; reason: string } {
  // R8-3: the plain text is what every check below reads and what is sent, so a cleaned-up figure is still a checked figure.
  const text = typeof reply === 'string' ? plainModelText(tidyReply(reply)) : '';
  if (text.length === 0) return { ok: false, reason: 'empty reply' };
  const unsafe = unsafeContent(text); // hardening A5: before every figure check, so the log names it
  if (unsafe) return { ok: false, reason: unsafe };
  const limits = replyLimits(ctx.replyDetail);
  if (text.length > limits.chars) return { ok: false, reason: `too long: ${text.length} > ${limits.chars}` };
  const questionMarks = (text.match(/\?/g) ?? []).length;
  if (questionMarks > 1) return { ok: false, reason: `more than one '?': ${questionMarks}` };
  // Guardrails B4: no web address or domain, code, braces, CONTEXT field name, talk of its prompt, its own instructions repeated, or
  // a model's or provider's name (promptGuard.ts replyLeak). FAIL-SAFE: any of them refuses the reply; the template goes instead.
  const leak = replyLeak(text, ctx);
  if (leak) return { ok: false, reason: leak };
  // Terra round 7 (brain/generalAsk.ts): a general question ("is klarna worse than a credit card") may be answered by naming the product;
  // telling them what to do with one is still refused (DIRECTIVE, above).
  const general = ctx.general;
  if (!general) for (const f of FORBIDDEN_TOPICS) {
    if (f.re.test(text)) return { ok: false, reason: `mentions ${f.what}` };
  }
  const sentences = splitSentences(text).length;
  if (sentences > limits.sentences) return { ok: false, reason: `too many sentences: ${sentences} > ${limits.sentences}` };
  // (Terra round 7: in a general answer "zero interest", "twelve months" or "twenty per cent" is no figure of theirs.)
  const spelled = general
    ? [...text.matchAll(new RegExp(SPELLED_NUMBER.source, 'gi'))].some((m) => !/^(?:zero|nought|nil)$/i.test(m[0])
      && !/^[\s-]*(?:(?:one|two|three|four|five|six|seven|eight|nine)[\s-]+)?(?:days?|weeks?|months?|years?|per ?cent|percent|%)/i.test(text.slice(m.index! + m[0].length)))
    : SPELLED_NUMBER.test(text);
  if (spelled || SPELLED_MONEY.test(text)) return { ok: false, reason: 'spelled-out number' };
  if (OTHER_DIGITS.test(text)) return { ok: false, reason: 'digits the guard cannot read' };
  for (const m of text.matchAll(/\d([\p{L}]+)/gu)) if (!GLUED_AFTER_OK.test(m[1])) return { ok: false, reason: `figure glued to letters: ${m[0]}` };
  for (const m of text.matchAll(/([\p{L}]+)\d/gu)) if (!GLUED_BEFORE_OK.test(m[1])) return { ok: false, reason: `figure glued to letters: ${m[0]}` };
  if (SPACED_GROUP.test(text)) return { ok: false, reason: 'space-grouped number' };

  const allowed = allowedFrom(ctx);
  const { tokens, dates, times, ambiguous, residual } = scanAll(text);
  // (Terra round 7: "the 50/30/20 rule" in a general answer, every part a number they typed, is their own words back.)
  const typedBack = (a: string) => !!general && a.split(/[/-]/).every((x) => general.typed.some((n) => sameFigure(n, Number(x))));
  const unclear = ambiguous.filter((a) => !typedBack(a));
  if (unclear.length > 0) return { ok: false, reason: `unclear amount: ${unclear[0]}` };
  const anyMoney = (v: number) => allowed.money.some((x) => sameFigure(x.value, v));

  // Small spelled numbers ('three days left', 'ten left') and multiplier words ('half your budget', 'double what you spent'):
  // a count must be one the engine gave; anything else in those words is a figure or a change in money the engine did not give.
  for (const m of text.matchAll(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b(?:[\s-]+([a-z']+))?/gi)) {
    const n = SMALL_WORDS[m[1].toLowerCase()];
    const next = m[2] ?? '';
    // FAIL-SAFE: only a capitalised word that is exactly a word of a bill or goal name the engine gave is a name; any other 'Three' is a number.
    if (/^[A-Z]/.test(m[1]) && allowed.names.has(m[1].toLowerCase())) continue;
    // (Terra round 7: a general answer may give a length of time, "three to six months", never a count of their bills or goals.)
    if (general && (GENERAL_TIME.test(next) || (/^(?:to|or|and)$/i.test(next) && GENERAL_RANGE.test(text.slice(m.index! + m[1].length))))) continue;
    if (COUNT_NOUN.test(next)) {
      if (!allowed.counts[countKind(next)].has(n)) return { ok: false, reason: `spelled-out count not in context: ${m[0].trim()}` };
    } else if (n === 1) {
      if (MONEYISH_NEXT.test(next)) return { ok: false, reason: `spelled-out number: ${m[0].trim()}` };
    } else if (!BENIGN_NOUN.test(next)) {
      return { ok: false, reason: `spelled-out number: ${m[0].trim()}` };
    }
  }
  // FAIL-SAFE: half, double, twice and the like are refused wherever they are, bar the plain everyday uses ('half an hour', 'twice a week').
  const multiplier = MULTIPLIER.exec(text.replace(MULTIPLIER_EXEMPT, ' '));
  if (multiplier) return { ok: false, reason: `spelled-out change in money: ${multiplier[0]}` };

  const foreign = ([...allowed.currencies].some(isDollar) ? FOREIGN_CURRENCY_DOLLAR : FOREIGN_CURRENCY).exec(text);
  if (foreign) return { ok: false, reason: `wrong currency: ${foreign[0].trim()}` };

  const counts = new Set<NumberToken>();
  for (const t of tokens) {
    let ok: boolean;
    // Terra round 7: in a general answer a percentage, a length of time ("6 months", "3 to 6 months") or a number they typed is general
    // knowledge, not their money: allowed, and given no meaning below. A money figure still has to be one the engine gave.
    if (general && (t.percent || t.unit || (!t.money && (general.typed.some((n) => sameFigure(n, t.value))
      || GENERAL_RANGE.test(text.slice(t.end)) || GENERAL_TIME.test(nextWord(text, t.end)))))) { counts.add(t); continue; }
    if (t.percent) ok = allowed.percents.some((x) => sameFigure(x, t.value));
    else if (t.money) {
      ok = allowed.money.some((x) => sameFigure(x.value, t.value) && (!t.currency || !x.currency || x.currency === t.currency));
      // The same figure in the other currency ('₦12' when the engine gave '£12'): its own reason, so the log says what happened.
      if (!ok && t.currency && anyMoney(t.value)) return { ok: false, reason: `wrong currency: ${t.text}` };
    } else if (t.unit) ok = allowed.counts[t.unit].has(t.value);
    else {
      // A bare whole number named as a count ('3 bills', '3 more days') is a count and only a count: it must be one the engine supplied,
      // even when the same number is also an engine figure (£3). Otherwise it is allowed when it is an engine figure written without its
      // sign ('230'), or '1' with a word that cannot be money ('1 question'). Never by size.
      const countNoun = countNounAfter(text, t.end);
      if (countNoun) { counts.add(t); ok = allowed.counts[countKind(countNoun)].has(t.value); }
      else ok = anyMoney(t.value) || (t.value === 1 && BENIGN_NOUN.test(nextWord(text, t.end)));
    }
    if (!ok) return { ok: false, reason: `number not in context: ${t.text}` };
  }
  // FAIL-SAFE: any currency mark ('₤', '＄', '¢', '₦' on a pound account) other than the account's own sign is refused, and so is a
  // word for the currency the account does not use ('230 sterling' on a naira account). After the figures, so their reasons come first.
  const ownSigns = new Set([...allowed.currencies].map((c) => CURRENCY_SYMBOL[c]));
  for (const m of text.matchAll(/\p{Sc}/gu)) if (!ownSigns.has(m[0])) return { ok: false, reason: `wrong currency: ${m[0]}` };
  for (const code of Object.keys(CURRENCY_WORDS) as CurrencyCode[]) {
    const w = CURRENCY_WORDS[code].exec(text);
    if (w && !allowed.currencies.has(code)) return { ok: false, reason: `wrong currency: ${w[0]}` };
  }

  // Review fix 2 (finding 1): the "You said …" exemption for a note's day is gone. A reply never states a day or time that is only in a
  // note, however it is worded; the code shows the note itself under the reply (router.ts noteLineFor).
  // Dates, days of the week and times of day: each must be one the engine, the conversation or a waiting question gave.
  for (const d of dates) {
    let ok: boolean;
    if (d.rel) {
      // 'today', 'tonight', 'tomorrow': the day they mean must be one the context gave (or the word itself was in the context).
      const off = { today: 0, tomorrow: 1, yesterday: -1 }[d.rel];
      const day = allowed.today ? scanAll(addDays(allowed.today, off)).dates[0] : undefined;
      ok = allowed.dates.some((a) => a.rel === d.rel) || (day !== undefined && dateAllowed(day, allowed.dates));
    } else ok = dateAllowed(d, allowed.dates);
    if (!ok) return { ok: false, reason: `date not in context: ${d.text}` };
  }
  for (const t of times) {
    if (!t.minutes.some((x) => allowed.minutes.has(x))) return { ok: false, reason: `time not in context: ${t.text}` };
  }
  // Days said as words with no number ('this weekend', 'the end of the month', 'Christmas Day'): only when the context said them too.
  for (const m of text.matchAll(DATE_WORDS)) {
    if (!allowed.dateTexts.some((t) => t.includes(m[0].toLowerCase()))) return { ok: false, reason: `date not in context: ${m[0]}` };
  }

  // The meaning checks read "can’t" as "can't" (a curly apostrophe, one character for one, so every index still lines up).
  const plain = text.replace(/[‘’]/g, "'");
  // Meaning: a figure the engine gave a meaning keeps it ('£14 over' is not '£14 left', 'saved' is not 'spent').
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.percent || t.unit || counts.has(t)) continue;
    const given = allowed.meanings.get(key(t.value));
    const from = i > 0 ? tokens[i - 1].end : 0;
    const to = i + 1 < tokens.length ? tokens[i + 1].index : text.length;
    if (!given || given.size === 0) {
      // FAIL-SAFE (fixer round 2): in a context that tags its figures (every router-built one), a figure the engine gave NO meaning
      // (a goal's target, the buffer) may be repeated but not called left, over, spent, saved, kept or gone.
      if (allowed.tagged) {
        const said = polesAround(plain, t, from, to);
        if (said.length > 0) return { ok: false, reason: `meaning not given: ${t.text} ${POLE_WORD[said[0]]}` };
      }
      continue;
    }
    const poles = polesAround(plain, t, from, to);
    // 'kept' (still have it, a buffer, to play with) fits only a figure that is left, saved or fits; 'gone' (burned, used up, lost,
    // beyond) only one that is spent, over or does not fit. FAIL-SAFE: either one next to any other figure is refused.
    if (poles.includes('kept') && !['left', 'saved', 'fits'].some((g) => given.has(g as Pole))) return { ok: false, reason: `meaning does not match: ${t.text} kept` };
    if (poles.includes('gone') && !['spent', 'over', 'nofit'].some((g) => given.has(g as Pole))) return { ok: false, reason: `meaning does not match: ${t.text} gone` };
    if (poles.includes('unsure')) return { ok: false, reason: `meaning unclear (negated, asked or hedged): ${t.text}` };
    for (const p of poles) {
      if (p === 'kept' || p === 'gone') continue;
      if (!given.has(p)) return { ok: false, reason: `meaning does not match: ${t.text} ${POLE_WORD[p]}` };
    }
    // FAIL-SAFE: a figure the engine says is OVER must be said to be over ('£20 over', 'over by £20', '£20 past your amount'); '£20 left
    // in other words' ('you've still got £20', '£20 to play with', '£20 up on the week') is the same flip, so no over word means refused.
    if (given.has('over') && [...given].every((g) => g === 'over' || g === 'nofit') && !poles.includes('over') && !poles.includes('nofit')) {
      return { ok: false, reason: `meaning not stated: ${t.text} is over, the reply does not say so` };
    }
  }

  // The thing being asked about fits, or does not: a reply saying the opposite is refused, with or without a figure next to it.
  if (allowed.fit.fits !== allowed.fit.nofit) {
    const said = affordClaims(plain);
    if (said.unsure) return { ok: false, reason: 'meaning unclear: a fit claim that is asked, quoted or hedged' };
    if (allowed.fit.nofit && said.pos) return { ok: false, reason: 'meaning does not match: says it can be afforded, the engine says it does not fit' };
    if (allowed.fit.nofit && said.takenBack) return { ok: false, reason: 'meaning does not match: says it is fine after all, the engine says it does not fit' };
    if (allowed.fit.nofit) {
      // FAIL-SAFE: when the engine says it does not fit, the reply MUST say so (cannot afford, will not fit, not this week, or a figure
      // stated as over). 'Yes! Easy.', 'there is room', 'no problem' and 'within reach' say nothing of the kind, so they are refused.
      const statesOver = tokens.some((t, i) => {
        if (t.percent || t.unit) return false;
        const poles = polesAround(plain, t, i > 0 ? tokens[i - 1].end : 0, i + 1 < tokens.length ? tokens[i + 1].index : text.length);
        return !poles.includes('unsure') && (poles.includes('over') || poles.includes('nofit'));
      });
      if (!said.neg && !statesOver) return { ok: false, reason: 'meaning not stated: the engine says it does not fit, the reply does not say so' };
    }
    if (allowed.fit.fits && said.negAnywhere) return { ok: false, reason: 'meaning does not match: says it cannot be afforded, the engine says it fits' };
  }

  // An over or under claim with no figure ('You're over budget', "You're on track") must match the engine: the week's room, or today's
  // when the claim says today. FAIL-SAFE: with no week to check against, or a claim that is negated, asked or hedged, it is refused.
  const claims: [RegExp, boolean][] = [[OVER_CLAIM, true], [UNDER_CLAIM, false]];
  if (!allowed.fit.fits && !allowed.fit.nofit) claims.push([ROOM_CLAIM, false]);
  for (const [re, saysOver] of claims) {
    for (const m of plain.matchAll(re)) {
      const day = ctx.day;
      const today = /\btoday\b/i.test(m[0]);
      const over = !day ? undefined : today ? (Number.isFinite(day.spentToday) && Number.isFinite(day.allowanceToday) ? day.spentToday > day.allowanceToday : undefined)
        : Number.isFinite(day.remainingWeek) ? day.remainingWeek < 0 : undefined;
      const negated = NEGATION.test((plain.slice(Math.max(0, m.index! - 20), m.index!).split(/[.!?;,:\n]|—/).pop() ?? ''));
      if (over === undefined || negated || !assertedAt(plain, m.index!, m.index! + m[0].length)) return { ok: false, reason: `meaning unclear: ${m[0].trim()}` };
      if (over !== saysOver) return { ok: false, reason: `meaning does not match: says ${saysOver ? 'over' : 'under'}, the engine says ${over ? 'over' : 'not over'}` };
    }
  }

  // Belt and braces: any digit nothing above accounted for is refused.
  if (/\d/.test(residual)) return { ok: false, reason: 'stray digits' };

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
  const { words } = replyLimits(ctx.replyDetail);
  const short = shortenReply(full.text, words);
  if (short === null) return { ok: false, reason: `too wordy: first sentence over ${words} words` };
  return short === full.text ? full : validateReply(short, ctx);
}

/**
 * A model reply's layout made tidy, never its words: Windows line ends, trailing spaces, three or more line breaks to one blank line,
 * and a list marker of '-' or '*' to "• " (the one bullet every Stash message uses).
 */
export function tidyReply(reply: string): string {
  return reply
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/g, '').replace(/^\s*[-*]\s+(?=\S)/, '• '))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** A day or month name, said either side of a dash, makes the dash a range ("Mon – Fri", "March - June"): it is left alone. */
const RANGE_WORD = new RegExp(`^(?:${WEEKDAY}|${MONTH_WORDS})$`, 'i');
/** Spaced dashes said as a pause: an em dash (spaced or not), or a spaced en dash or hyphen. Never a dash inside a word or figure. */
const PAUSE_DASH = /([^\s—–-]?)(\s*—\s*|\s+[–-]\s+)(?=(\S?))/g;

/**
 * R8-3 (23 Nov 2026): a model reply as plain text. iMessage and WhatsApp show markdown as raw symbols, and the owner's bar is no em
 * dashes, so: `**x**`, `*x*`, `_x_` and `~x~` become `x`, a leading `# ` heading mark goes, a leading `- ` or `* ` becomes "• ", and a dash used as a
 * pause (`—`, ` – `, ` - `) becomes ", ". It never changes a figure or a word: a minus amount ("-£5"), a sort code ("40-47-84"), a
 * hyphenated word ("pay-back") and a range between two figures or days ("3 – 5 March", "Mon - Fri") are left exactly as they are
 * (an em dash in a range becomes the en dash a range is written with). Idempotent.
 */
export function plainModelText(text: string): string {
  return String(text ?? '')
    .split('\n')
    .map((line) => line
      .replace(/^(\s*)#{1,6}\s+(?=\S)/, '$1')
      .replace(/^\s*[-*]\s+(?=\S)/, '• ')
      .replace(/\*\*([^*\n]+?)\*\*/g, '$1')
      .replace(/(?<![\p{L}\p{N}*])\*(?![\s*])([^*\n]+?)(?<![\s*])\*(?![\p{L}\p{N}*])/gu, '$1')
      // WhatsApp like iMessage (3 Dec 2026): WhatsApp draws `_x_` as italics and `~x~` as struck through, where iMessage shows the
      // symbols. A model's marks of that kind go, the words stay. Only a pair set off from the words around it: "snake_case", "~£50"
      // (about) and a lone mark are left exactly as they are, and so is every link (a token may hold "_"). Backticks are NOT touched:
      // a reply holding them is refused whole (promptGuard.ts replyLeak reads them as code), so they never reach either app.
      .split(/(https?:\/\/\S+)/i)
      .map((part, k) => (k % 2 === 1 ? part : part
        .replace(/(?<![\p{L}\p{N}_])_{1,2}(?![\s_])([^_\n]+?)(?<![\s_])_{1,2}(?![\p{L}\p{N}_])/gu, '$1')
        .replace(/(?<![\p{L}\p{N}~])~{1,2}(?![\s~])([^~\n]+?)(?<![\s~])~{1,2}(?![\p{L}\p{N}~])/gu, '$1')))
      .join('')
      .replace(PAUSE_DASH, (all: string, before: string, dash: string, after: string, at: number, whole: string) => {
        const prevWord = /([\p{L}]+)\s*$/u.exec(whole.slice(0, at + before.length))?.[1] ?? '';
        const nextWord = /^\s*([\p{L}]+)/u.exec(whole.slice(at + all.length))?.[1] ?? '';
        const figureBefore = /[\p{N}%]/u.test(before);
        const figureAfter = /[\p{N}£₦$€]/u.test(after);
        // A range: two figures, or two days or months. Kept, with an em dash written as the range's en dash.
        if ((figureBefore && figureAfter) || (RANGE_WORD.test(prevWord) && RANGE_WORD.test(nextWord))) return `${before}${dash.replace('—', '–')}`;
        if (!after) return before; // a dash at the end of the line: dropped
        if (!before || /[,.;:!?]/.test(before)) return `${before}${before ? ' ' : ''}`; // after punctuation or at the start: no extra comma
        return `${before}, `;
      })
      .replace(/[ \t]+$/g, ''))
    .join('\n');
}
