// The number guard (PLAN.md 7.3). An LLM reply may only repeat figures the engine
// gave it. Every number/money token must equal (by value) an allowed figure, or be
// a plain count of 7 or less. Anything else is rejected and the router falls back
// to a template.
import type { ChatContext } from '../types';
import { checkMessage } from '../copy/format';

export const MAX_REPLY_CHARS = 600;

const MONTH_WORDS = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

export interface NumberToken {
  text: string;
  value: number;       // pounds / plain value, k and % resolved
  money: boolean;      // had a £, pence suffix, decimals, or a k
  percent: boolean;
  plainCount: boolean; // a bare whole number with no £, %, decimals or k
}

/**
 * Every figure in a text. Times ('8:30'), ordinals ('14th') and numbers that are part of a date
 * ('14 Nov', 'Nov 2026') are not figures and are skipped.
 */
export function extractNumbers(text: string): NumberToken[] {
  // Blank out times so '8:30' is not read as 8 and 30.
  const cleaned = text.replace(/\b\d{1,2}:\d{2}(?:\s?(?:am|pm))?\b/gi, ' ');
  const out: NumberToken[] = [];
  const re = /(?<![\w.])(£\s?)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(?:\s?(k\b|%|p\b))?/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned)) !== null) {
    const [full, pound, whole, frac, suffixRaw] = m;
    const suffix = (suffixRaw ?? '').toLowerCase();
    const after = cleaned.slice(m.index + full.length);
    const before = cleaned.slice(0, m.index);
    // Dates: '14th', '14 Nov', '1 December 2026', 'Nov 2026', 'March 14'
    if (!pound && !frac && !suffix) {
      if (/^(?:st|nd|rd|th)\b/i.test(after)) continue;
      if (new RegExp(`^\\s+${MONTH_WORDS}\\b`, 'i').test(after)) continue;
      if (new RegExp(`\\b${MONTH_WORDS}\\.?\\s+$`, 'i').test(before) && Number(whole) <= 31) continue;
      if (new RegExp(`\\b${MONTH_WORDS}\\.?\\s+$`, 'i').test(before) && /^\d{4}$/.test(whole)) continue;
    }
    let value = Number(`${whole.replace(/,/g, '')}${frac ? `.${frac}` : ''}`);
    if (!Number.isFinite(value)) continue;
    if (suffix === 'k') value *= 1000;
    if (suffix === 'p') value /= 100;
    const percent = suffix === '%';
    const money = Boolean(pound) || Boolean(frac) || suffix === 'k' || suffix === 'p';
    out.push({
      text: full.trim(), value, money, percent,
      plainCount: !money && !percent && Number.isInteger(value),
    });
  }
  return out;
}

const SPELLED_BIG = /\b(?:hundred|thousand|million|billion|grand)\b/i;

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
export function guardReply(reply: string, ctx: ChatContext): { ok: true; text: string } | { ok: false; reason: string } {
  const text = typeof reply === 'string' ? reply.trim() : '';
  if (text.length === 0) return { ok: false, reason: 'empty reply' };
  if (text.length > MAX_REPLY_CHARS) return { ok: false, reason: `too long: ${text.length} > ${MAX_REPLY_CHARS}` };
  const questionMarks = (text.match(/\?/g) ?? []).length;
  if (questionMarks > 1) return { ok: false, reason: `more than one '?': ${questionMarks}` };
  for (const f of FORBIDDEN_TOPICS) {
    if (f.re.test(text)) return { ok: false, reason: `mentions ${f.what}` };
  }
  if (SPELLED_BIG.test(text)) return { ok: false, reason: 'spelled-out large number' };

  const allowed = new Set<number>();
  for (const a of ctx.allowedNumbers) for (const n of extractNumbers(a)) allowed.add(n.value);
  // An allowed entry that is just a bare number ('230') is a figure too.
  for (const a of ctx.allowedNumbers) {
    const bare = Number(a.replace(/[£,\s]/g, ''));
    if (a.trim() !== '' && Number.isFinite(bare)) allowed.add(bare);
  }
  for (const token of extractNumbers(text)) {
    if (token.plainCount && token.value <= 7) continue;
    const ok = [...allowed].some((v) => sameFigure(v, token.value));
    if (!ok) return { ok: false, reason: `number not in context: ${token.text}` };
  }

  // Shame words, broken values and the like (the same checker the templates pass).
  const problems = checkMessage(text, 'reply').filter((p) => !p.startsWith('too long') && !p.startsWith("more than one '?'"));
  if (problems.length > 0) return { ok: false, reason: problems[0] };
  return { ok: true, text };
}
