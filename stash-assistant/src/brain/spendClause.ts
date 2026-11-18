// Fix round 2 (N2, N5, 18 Nov 2026): whether a sentence with a spend in it reports money actually spent, read clause by clause.
//
// A negative or a "nearly"/"would"-type word decides a spend only when it sits in the SAME clause as the spending word and governs it
// (directly before it, allowing an adverb): "didn't spend £20", "can't afford £50 trainers", "nearly spent £40", "I'd spend £20". It
// never reaches across a clause: "won't lie, spent £30 on takeaway", "couldn't wait, bought £60 trainers" and "spent £30, can't afford it"
// are spends. Clauses are split at commas, full stops, semicolons and the words and / but / so / then. A later clause that takes the
// spend back ("…, glad I didn't", "…but didn't", "…, then didn't") cancels it.
//
// Reads the raw text (normaliseText drops the commas this needs). Depends on nothing else in brain/, so rules.ts and speechAct.ts can both
// use it.

/** Lower-case, one kind of apostrophe, letters/digits/money signs kept, every other mark a space (the clause marks are split first). */
function tidy(s: string): string {
  return s.toLowerCase().replace(/[’‘`]/g, "'").replace(/[^\p{L}\p{N}£₦$€.'&%\s-]/gu, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
}

/** The clauses of a text: split at , . ; ! ? : (a full stop inside a figure, "£4.50", is no split) and at and / but / so / then. */
export function clausesOf(raw: string): string[] {
  const t = String(raw ?? '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[“”"]/g, ' ');
  return t
    .split(/(?:[,;!?:]|\.(?!\d)|\s[-–—]\s)+|\s+\b(?:and|but|so|then)\b\s+/)
    .map(tidy)
    .filter(Boolean);
}

/**
 * Openers that are never the negation of a spend: "won't lie", "can't lie", "not gonna lie", "ngl", "couldn't help it/myself",
 * "couldn't resist", "couldn't wait", "can't complain", "won't happen again". Taken off the front of a clause (with or without a comma
 * after them: "wont lie spent £12 on lunch").
 */
const OPENER = /^(?:(?:honestly|tbh|ok|okay|omg|ugh|oops|lol|i|we)\s+)*(?:(?:won'?t|wont|will not|can'?t|cant|cannot|can not)\s+lie|not\s+(?:gonna|going to)\s+lie|ngl|(?:couldn'?t|couldnt|could not|can'?t|cant)\s+(?:help\s+(?:it|myself|ourselves)|resist(?:\s+it)?|wait(?!\s+(?:to|for|till|until|til)\b))|can'?t\s+complain|cant\s+complain|(?:couldn'?t|couldnt|could not|can'?t|cant|cannot)\s+not|won'?t\s+happen\s+again|wont\s+happen\s+again)\b\s*/;

/** The clause without its never-a-negation openers. */
export function withoutOpeners(clause: string): string {
  let c = clause;
  for (let i = 0; i < 3; i++) {
    const next = c.replace(OPENER, '');
    if (next === c) break;
    c = next;
  }
  return c;
}

const SPEND_WORD = '(?:spend|spends|spent|spending|buy|buys|bought|buying|pay|pays|paid|paying|splurge|splurged|blow|blew|drop|dropped|order|ordered|get|got|grab|grabbed)';
const SPEND_WORD_RE = new RegExp(`\\b${SPEND_WORD}\\b`);
const NEG = "(?:didn'?t|didnt|did not|never|haven'?t|havent|have not|hasn'?t|hasnt|has not|not|won'?t|wont|will not|wouldn'?t|wouldnt|would not|don'?t|dont|do not|can'?t|cant|cannot|can not|couldn'?t|couldnt|could not|shouldn'?t|shouldnt|should not|mustn'?t|mustnt|must not)";
/** A word that may sit between the negative and the spending word ("didn't really spend", "won't be spending", "can't afford to spend"). */
const BETWEEN = "(?:really|actually|even|just|ever|yet|i|we|be|go|have to|need to|want to|afford to|bother|ever again)";
/**
 * A negative governing the spending word in its clause. "afford" and "justify" are spending words only after a negative ("can't afford
 * £50 trainers", "can't justify spending £60"). Not "get"/"got" (that is "didn't get a refund"). "shouldn't have spent" is a regret: a
 * spend made (rules.ts SPEND_REPORT).
 */
const NEG_GOVERNS = new RegExp(`\\b${NEG}\\s+(?:${BETWEEN}\\s+){0,2}(?:spend|spends|spent|spending|buy|bought|buying|pay|paid|paying|splurge|splurged|blow|blew|order|ordered|afford|justify|justifying)\\b`);
const REGRET = /\b(?:shouldn'?t|shouldnt|should not|wish i hadn'?t|wish we hadn'?t)\s+(?:have\s+)?(?:spent|paid|bought|blown|dropped|ordered)\b/;

/**
 * A "not done" word directly before the spending word in its clause (an adverb may sit between): nearly, almost, about to, going to,
 * gonna, was going to, would, would've, I'd, might, may, could have, thinking of, tempted to, want to, need to, planning to. No money
 * was spent.
 */
const NOT_DONE = new RegExp(`\\b(?:nearly|almost|about to|(?:was|were|am|i'?m|im|is|are)?\\s*going to|gonna|was gonna|would(?:'?ve| have)?|wouldve|might(?:'?ve| have)?|may(?: have)?|could(?:'?ve| have)|couldve|thinking (?:of|about)|tempted to|want to|wanna|need to|planning (?:to|on)|plan to|hoping to|considering|can'?t wait to|cant wait to|cannot wait to)\\s+(?:(?:really|actually|just|probably|definitely|have|of|totally|easily|happily|gladly)\\s+)?${SPEND_WORD}\\b`
  // Fix round 3 (H1): "I'd / we'd" is "would" only before a BASE verb ("I'd spend £20 on that"). Before a past participle it is "had"
  // ("I'd spent £40 before I noticed", "id paid £15 already"): a spend made.
  + `|\\b(?:i'?d|id|we'?d|you'?d)\\s+(?:(?:really|actually|just|probably|definitely|totally|easily|happily|gladly)\\s+)?(?:spend|buy|pay|splurge|blow|drop|order|grab)\\b`);
/** Fix round 3 (H1): "didn't think I'd …", "never thought I'd …": surprise at a spend that was made, never a hypothetical. */
const SURPRISE = /\b(?:didn'?t|didnt|did not|never|wouldn'?t have|wouldnt have)\s+(?:have\s+)?(?:think|thought|imagine|imagined|expect|expected|guess|guessed)\s+(?:that\s+)?(?:i'?d|id|we'?d|i would|we would)\b/;
/** Fix round 3 (H1): a later clause that says the would-be spend happened: "but did", "and did", "but here we are". */
const DID_AFTER = /^(?:(?:but|and|yet|well)\s+)?(?:i\s+|we\s+)?(?:did|did it|did anyway|did though|did tho|still did|went ahead|went for it|(?:yet\s+)?here (?:we|i) are|(?:yet\s+)?here i am|apparently i do|apparently i would)$/;

/** A whole clause that takes the spend before it back: "glad I didn't", "but didn't", "then didn't", "didn't in the end". */
const TAKEN_BACK = /^(?:(?:glad|so glad|thankfully|luckily|but|then|in the end|actually|i'?m glad|im glad)\s+)*(?:i\s+|we\s+)?(?:didn'?t|didnt|did not)(?:\s+(?:in the end|after all|though|tho|buy it|get it|do it|go through with it|bother))?$/;

const FIGURE = /[£₦$€]\s?\d|\b\d/;

export type SpendVerdict = 'negated' | 'not_done' | 'taken_back' | null;

/**
 * What the clauses say about the spend: 'negated' (a negative governs the spending word in the clause holding the first figure, or in the
 * clause with a spending word when there is no figure), 'not_done' (nearly / would / going to … governs it), 'taken_back' (a later
 * clause takes it back), or null (a spend, as far as these words go). Openers never count; a trailing clause never un-logs a spend
 * stated before it (only TAKEN_BACK does).
 */
export function spendVerdict(raw: string): SpendVerdict {
  const parts = clausesOf(raw).map(withoutOpeners);
  if (parts.length === 0) return null;
  let at = parts.findIndex((c) => FIGURE.test(c));
  if (at < 0) at = parts.findIndex((c) => SPEND_WORD_RE.test(c) || /\b(?:afford|justify)\b/.test(c));
  if (at < 0) return null;
  const own = parts[at];
  if (!REGRET.test(own) && !SURPRISE.test(own) && NEG_GOVERNS.test(own)) return 'negated';
  // (A clause with no spending word of its own, "£20 on sweets", leans on the one before it: "nearly, £20 on sweets" is rare; not read.)
  // (Fix round 3, H1: "never thought I'd pay £5…" and "I'd spend £40 … but did" are spends made.)
  if (NOT_DONE.test(own) && !SURPRISE.test(own) && !parts.slice(at + 1).some((c) => DID_AFTER.test(c))) return 'not_done';
  // The spending word may sit in an earlier clause than the figure ("I spent, like, £12"): read that one too, when it is the clause before.
  if (at > 0 && !SPEND_WORD_RE.test(own) && SPEND_WORD_RE.test(parts[at - 1])) {
    const prev = parts[at - 1];
    if (!REGRET.test(prev) && NEG_GOVERNS.test(prev)) return 'negated';
    if (NOT_DONE.test(prev)) return 'not_done';
  }
  if (parts.slice(at + 1).some((c) => TAKEN_BACK.test(c))) return 'taken_back';
  return null;
}

/**
 * The part of the clause holding the first figure that comes before the figure, openers taken off (rules.ts questionOrNegative: a
 * negative counts only there). Undefined when no clause holds a figure.
 */
export function beforeFigureInItsClause(raw: string): string | undefined {
  const parts = clausesOf(raw).map(withoutOpeners);
  const own = parts.find((c) => FIGURE.test(c));
  if (own === undefined) return undefined;
  const m = FIGURE.exec(own);
  return m ? own.slice(0, m.index) : own;
}

/** The text with leading openers taken off ("can't lie, paid £9 for parking" -> "paid £9 for parking"), for the question-start test. */
export function openersOff(t: string): string {
  return withoutOpeners(t);
}
