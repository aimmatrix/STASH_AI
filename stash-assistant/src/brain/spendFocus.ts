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
const PAST_SPEND = /\b(?:spent|paid|bought|charged(?: me)?|blew|dropped|splashed(?: out)?|forked out|came to|cost me|ended up (?:spending|paying)|wasted|got)\b/i;
/** A figure that was never spent: what it would have been, was going to be, or usually is. */
const WOULD_BE = /\b(?:would|should|could|might)(?:'?ve| have)? been\b|\b(?:was|were) (?:meant|supposed|going|gonna) to (?:be|cost)\b|\b(?:was|were) gonna (?:be|cost)\b|\b(?:usually|normally) (?:costs?|is|are|£)/i;
/** Words that make a sentence something other than a plain spend report: a question, a split, money between people, a goal… */
const NOT_PLAIN = /\?|\b(?:split|owe|owes|owed|lent|borrow\w*|refund\w*|back|save|saving|savings|goal|pot|budget|transfer|send|sent|rent|bill|bills|salary|paid me|pays me|got paid|earned|won|sold|each|per|a week|a month|weekly|monthly|every|tomorrow|tonight|later|next|between|change|left|or|instead|sale|discount|off|deposit|reduced|down from)\b/i;

export function figures(s: string): number {
  return (s.match(FIGURE_COUNT) ?? []).length;
}

/** The part of `raw` that reports the spend, or null when the whole sentence should be read as it is. */
export function focusSpend(raw: string): string | null {
  const text = String(raw ?? '').trim();
  if (!text || /\?/.test(text) || figures(text) === 0) return null;
  // "<a comment> but <the spend>": the comment holds no figure, the part after "but" holds one figure and nothing else of its own.
  // (Production readiness, R1-5: the comma and its spaces are one group, so a long run of spaces is not split many ways.)
  const but = /^(.{2,60}?)(?:\s*,)?\s+but\s+(.+)$/i.exec(text);
  // (Merge M2, XR4-5: a yes or no before "but make it £40" is a reply with a changed amount, not a comment: read whole, by the open
  // question. "yes but £40 on games" is still the spend after the "but".)
  if (but && !FIGURE.test(but[1]) && !(REPLY_ONLY.test(but[1].trim()) && CHANGE_AFTER_BUT.test(but[2].trim())) && figures(but[2]) === 1 && !/\bbut\b/i.test(but[2]) && but[1].trim().split(/\s+/).length <= 8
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
  // (Fix round 4, item 10: "ended up paying £42" is "paid £42": "ended" is no label.)
  // (Merge M2, polish fix5 left-over: "should have been £15 but they charged £18": the £18 alone, as a bare amount, so it is asked about
  // ("Log £18 you spent?"), never logged unasked and never summed with the £15.)
  return spent[0].replace(/^(?:and|then|so)\s+/i, '').replace(/^(?:(?:i|we)\s+)?ended up (?:paying|spending)\b/i, 'paid')
    .replace(/^(?:(?:they|he|she|it|the \w+)\s+)?charged(?:\s+(?:me|us))?\s+/i, '');
}

/** A reply and nothing more: "yes", "no", "ok", "yeah sorry". */
const REPLY_ONLY = /^(?:yes|yeah|yea|yep|yup|ya|ok|okay|sure|no|nope|nah)\b[\s,!.]*(?:(?:actually|sorry|lol|thanks|mate|please|wait|hmm+|erm+|um+|oh)\b[\s,!.]*)*$/i;

/** "make it £40", "change that to £40", "£40", "£40 instead": an amount said back changed. */
const CHANGE_AFTER_BUT = /^(?:(?:can you |could you |please )?(?:make|change|put|set) (?:it|that|this)\b|(?:it was|it'?s|its|it is|should be|it should be) [£$€₦]?\d|[£$€₦]?\d[\d,]*(?:\.\d{1,2})?k?(?: instead)?$)/i;

const VERB_AT_START = /^(?:i\s+|we\s+|just\s+|also\s+)*(spent|paid|bought|got|grabbed|had)\b/i;

/**
 * Fix round 4 (H-3): words that make a second figure part of the first, said for someone else, on another day, or not meant: "£12 of it
 * was wine", "£15 of that on shots", "£20 was for jay", "£10 of it was jay's", "£50 this week and £10 today", "lol jk". Such a text is
 * never logged as separate spends (it is read as today: the menu).
 */
const NOT_SEPARATE = /\b(?:of (?:it|that|this|them|which|those)|(?:was|were|is|are)\b|this week|last week|this month|last month|yesterday|last night|the other day|earlier this|on (?:mon|tues|wednes|thurs|fri|satur|sun)day|lol|lmao|jk|joking|kidding|voucher|vouchers|cashback|cash back|gift ?card)/i;
/** A figure with nothing after it, or only a time word: "£3", "£10 today", "£50 this week". No thing was named. */
const NO_THING = /^(?:(?:i\s+|we\s+|just\s+|also\s+|another\s+)*(?:spent|paid|bought|got|grabbed|had)\s+)?(?:a\s+|another\s+)?(?:[£₦$€]\s?\d[\d,]*(?:\.\d{1,2})?|\d[\d,]*(?:\.\d{1,2})?\s?(?:quid|pounds?))(?:\s+(?:today|now|too|as well|again|more|extra|total|in total|each time))?$/i;
/** "for jay", "for sam": "for" and one bare word that is no thing Stash knows (no article, no category word) reads as a person. */
const FOR_SOMEONE = /\bfor\s+(?!(?:a|an|the|my|our|some|two|three|me|us|it)\b)([\p{L}][\p{L}'-]*)\s*$/iu;
const KNOWN_THING = /\b(?:taxi|uber|bolt|cab|bus|train|tube|tram|fuel|petrol|diesel|parking|ticket|tickets|fare|travel|flight|lunch|dinner|breakfast|brunch|coffee|latte|tea|food|snacks?|pub|drinks?|beer|wine|pizza|takeaway|meal|groceries|sandwich|cake|haircut|gym|cinema|film|games?|clothes|shoes|trainers|gifts?|presents?|books?|petrol|parking|shots|sweets|crisps|popcorn|chips|burger|kebab|cocktails?|lottery|charity)\b/i;

/** Each part has its own thing: "£5 on coffee", "£6 popcorn", "a £4 latte"; never a bare figure, never "for <a person>". */
function namesAThing(part: string): boolean {
  if (NO_THING.test(part.trim())) return false;
  const who = FOR_SOMEONE.exec(part)?.[1];
  if (who && !KNOWN_THING.test(who)) return false;
  return true;
}

/**
 * Two or three spends in one text, each made to stand alone; null for anything else. Fix round 4 (H-3, item 10): only when EVERY part is
 * plainly a spend of its own (its own figure and its own thing, nothing tying it to another part, to another day or to someone else).
 */
export function spendParts(raw: string): string[] | null {
  const text = String(raw ?? '').trim().replace(/[.!]+$/, '');
  const n = figures(text);
  if (!text || NOT_PLAIN.test(text) || NOT_SEPARATE.test(text) || n < 2 || n > 3 || spendVerdict(text) !== null) return null;
  // (Never at a bare "&" with no spaces: "£20&£10 on lunch" is one amount glued to another, read as today.)
  const parts = text.split(/\s*,\s*(?:and\s+)?(?:then\s+)?|\s+(?:and|&)\s+(?:then\s+)?(?:also\s+)?|\s+then\s+|\s+plus\s+|\s+\+\s+/i).map((x) => x.trim()).filter(Boolean);
  if (parts.length !== n || parts.some((x) => figures(x) !== 1) || !parts.every(namesAThing)) return null;
  const [first, ...rest] = parts;
  // Every later part says its own figure first ("£5 on coffee", "£6 popcorn") or its own doing word ("spent £5 on coffee").
  if (rest.some((b) => !/^(?:another\s+|a\s+)?[£₦$€]\s?\d/.test(b) && !VERB_AT_START.test(b))) return null;
  const verb = VERB_AT_START.exec(first)?.[1];
  // ("£50 jacket, paid £30 in the sale": a price, then what was paid. Only a doing word in the first part may carry to the next.)
  if (!verb && rest.some((b) => VERB_AT_START.test(b))) return null;
  return [first, ...rest.map((b) => (verb && !VERB_AT_START.test(b) ? `${verb.toLowerCase()} ${b.replace(/^another\s+/i, '')}` : b))];
}

/**
 * The thing a part names, for a label when the rules give none ("bought a £4 card": the rules keep "card" out of labels, it is usually how
 * someone paid). The words after the figure, without a leading on/for/at/a; undefined when there are none or more than three.
 */
export function partThing(part: string): string | undefined {
  const m = /(?:[£₦$€]\s?\d[\d,]*(?:\.\d{1,2})?|\d[\d,]*(?:\.\d{1,2})?\s?(?:quid|pounds?))\s+(.+)$/i.exec(part.trim());
  const words = m?.[1].replace(/^(?:(?:on|for|at)\s+)?(?:(?:an?|the|some|my)\s+)?/i, '').trim();
  if (!words || words.split(/\s+/).length > 3 || !/^[\p{L}][\p{L}' -]*$/u.test(words)) return undefined;
  return words.toLowerCase();
}

/** Two spends in one text, each made to stand alone; null for anything else (spendParts with exactly two parts). */
export function twoSpendParts(raw: string): [string, string] | null {
  const parts = spendParts(raw);
  return parts && parts.length === 2 ? [parts[0], parts[1]] : null;
}

/**
 * Fix round 4 (item 10): the places a text may be cut into a spend and something else said with it ("spent £12 on lunch, how much is
 * left today?", "put £50 in my holiday pot and spent £8 on lunch"): at a comma, a full stop, a dash, "and", "&" or "also". Each cut gives
 * the part before and the part after (without a joining "and"/"also"/"then"). The router decides which, if any, it acts on.
 */
export function cutsOf(raw: string): { left: string; right: string }[] {
  const text = String(raw ?? '').trim();
  const out: { left: string; right: string }[] = [];
  const sep = /\s*[,;]\s*(?:(?:and|also|then)\s+)*|(?<!\d)[.!]\s+|\s+[-–—]\s+|\s+(?:and|&)\s+(?:(?:also|then)\s+)?|\s+also\s+/gi;
  for (const m of text.matchAll(sep)) {
    const left = text.slice(0, m.index).trim().replace(/[.!,]+$/, '');
    const right = text.slice((m.index ?? 0) + m[0].length).trim().replace(/^(?:and|also|then)\s+/i, '');
    if (left && right) out.push({ left, right });
  }
  return out;
}
