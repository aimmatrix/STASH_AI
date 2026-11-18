// Fix round 3 (item 10, 18 Nov 2026): which part of a spend sentence holds the money actually spent, read by rules before anything else
// reads the sentence.
//
//  - focusSpend: a sentence with a comment first ("i know i shouldn't but £40 on games", "no idea why but bought £20 socks", "didn't plan
//    to but spent £18 on wine"), or several figures where only one was spent ("would've been £40 but got a discount, paid £30", "was
//    going to spend £20 but spent £35"): the part that reports the spend, to be read as the whole text.
//  - twoSpendParts: two spends in one text ("spent £12 on lunch and £5 on coffee", "£8 cinema and £6 popcorn", "spent £10 on lunch, then
//    £5 on coffee"): each part made to stand alone ("£5 on coffee" -> "spent £5 on coffee"). The router logs both only when the rules are
//    sure of each; otherwise the sentence is read as today (the menu).
// FAIL-SAFE: anything that does not fit these shapes exactly returns null and the sentence is read as before.
import { spendVerdict } from './spendClause';

const FIGURE = /[£₦$€]\s?\d|\b\d+(?:\.\d{1,2})?\s?(?:quid|pounds?|p)\b/i;
const FIGURE_COUNT = /[£₦$€]\s?\d[\d,]*(?:\.\d{1,2})?|\b\d[\d,]*(?:\.\d{1,2})?\s?(?:quid|pounds?)\b/gi;
const PAST_SPEND = /\b(?:spent|paid|bought|blew|dropped|splashed(?: out)?|forked out|came to|cost me|ended up (?:spending|paying)|wasted|got)\b/i;
/** A figure that was never spent: what it would have been, was going to be, or usually is. */
const WOULD_BE = /\b(?:would|should|could|might)(?:'?ve| have)? been\b|\b(?:was|were) (?:meant|supposed|going) to be\b|\b(?:usually|normally) (?:costs?|is|are|£)/i;
/** Words that make a sentence something other than a plain spend report: a question, a split, money between people, a goal… */
const NOT_PLAIN = /\?|\b(?:split|owe|owes|owed|lent|borrow\w*|refund\w*|back|save|saving|savings|goal|pot|budget|transfer|send|sent|rent|bill|bills|salary|paid me|pays me|got paid|earned|won|sold|each|per|a week|a month|weekly|monthly|every|tomorrow|tonight|later|next|between|change|left|or|instead|sale|discount|off|deposit|reduced|down from)\b/i;

function figures(s: string): number {
  return (s.match(FIGURE_COUNT) ?? []).length;
}

/** The part of `raw` that reports the spend, or null when the whole sentence should be read as it is. */
export function focusSpend(raw: string): string | null {
  const text = String(raw ?? '').trim();
  if (!text || /\?/.test(text) || figures(text) === 0) return null;
  // "<a comment> but <the spend>": the comment holds no figure, the part after "but" holds one figure and nothing else of its own.
  const but = /^(.{2,60}?)\s*,?\s+but\s+(.+)$/i.exec(text);
  if (but && !FIGURE.test(but[1]) && figures(but[2]) === 1 && !/\bbut\b/i.test(but[2]) && but[1].trim().split(/\s+/).length <= 8
    && !NOT_PLAIN.test(but[2]) && spendVerdict(but[2]) === null && !/\b(?:just|nearly|almost)\s*$/i.test(but[1])) {
    return but[2].trim();
  }
  // Several figures, each in its own clause: exactly one reports money spent, every other is a would-be or not-done figure.
  const parts = text.split(/\s*[,;]\s*|\s+but\s+|\.\s+/i).map((p) => p.trim()).filter(Boolean);
  const withFigure = parts.filter((p) => FIGURE.test(p));
  if (withFigure.length < 2 || withFigure.some((p) => figures(p) !== 1)) return null;
  const spent = withFigure.filter((p) => PAST_SPEND.test(p) && !WOULD_BE.test(p) && spendVerdict(p) === null);
  const unspent = withFigure.filter((p) => WOULD_BE.test(p) || spendVerdict(p) === 'not_done' || spendVerdict(p) === 'negated');
  if (spent.length !== 1 || spent.length + unspent.length !== withFigure.length || NOT_PLAIN.test(spent[0])) return null;
  return spent[0].replace(/^(?:and|then|so)\s+/i, '');
}

const VERB_AT_START = /^(?:i\s+|we\s+|just\s+|also\s+)*(spent|paid|bought|got|grabbed|had)\b/i;

/** Two spends in one text, each made to stand alone; null for anything else. */
export function twoSpendParts(raw: string): [string, string] | null {
  const text = String(raw ?? '').trim().replace(/[.!]+$/, '');
  if (!text || NOT_PLAIN.test(text) || figures(text) !== 2 || spendVerdict(text) !== null) return null;
  // (Never at a bare "&": "£20&£10 on lunch" is one amount glued to another, read as today.)
  const m = /^(.+?)(?:\s*,\s*(?:and\s+)?(?:then\s+)?|\s+and\s+(?:then\s+)?(?:also\s+)?|\s+then\s+|\s+plus\s+|\s+\+\s+)(.+)$/i.exec(text);
  if (!m) return null;
  const [a, b] = [m[1].trim(), m[2].trim()];
  if (figures(a) !== 1 || figures(b) !== 1) return null;
  // The second part says its own figure first ("£5 on coffee", "£6 popcorn") or its own doing word ("spent £5 on coffee").
  if (!/^(?:another\s+|a\s+)?[£₦$€]\s?\d/.test(b) && !VERB_AT_START.test(b)) return null;
  const verb = VERB_AT_START.exec(a)?.[1];
  // ("£50 jacket, paid £30 in the sale": a price, then what was paid. Only a doing word in the first part may carry to the second.)
  if (!verb && VERB_AT_START.test(b)) return null;
  const second = verb && !VERB_AT_START.test(b) ? `${verb.toLowerCase()} ${b.replace(/^another\s+/i, '')}` : b;
  return [a, second];
}
