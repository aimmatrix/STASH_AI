// The deterministic rules parser (PLAN.md 7.1 step 2): covers the bulk of real
// traffic with no LLM. Pure functions only: the date comes in through ctx.today.
import type { Category, FlowState, Intent, IntentResult, IsoDay, Pence, Question } from '../types';
import { daysInMonth, addDays, weekdayOf } from '../clock';
import { MONEY_SOURCE, hasUnclearMoney, moneyMentions, moneySource, parseMoney } from '../money';
import type { MoneyMention } from '../money';
import { guessCategory, intentKey } from './intents';
import type { NotSpendKind } from '../copy/replies';
import { RECIPIENT_WORDS } from '../search/contract';
import { beforeFigureInItsClause, openersOff, spendVerdict } from './spendClause';
import { fixByNameCanon } from './referBack';

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------

/** Short forms of "yesterday" (known-bugs fix, 20 Nov 2026): read as the word itself by normaliseText. */
const DAY_SLANG_YESTERDAY = /\b(?:yday|y'day|yest|ystd|ystrdy|yesterdy|yestrday|yesturday|yestaday|yeserday|yestday)\b/g;

/**
 * Lower-case, tidy punctuation. Keeps £, ₦, decimals, thousands commas, apostrophes and '&' (an amount read from this text must see
 * what parseMoney sees: '£1m&s' is M&S, not a million, and turning the '&' into a space would make it '£1m s').
 */
export function normaliseText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    // A dash or tilde between two figures is a range ('£10–15', '£10 ~ £15'): kept as '-', so money.ts still sees it (task 8.6).
    .replace(/(?<=\d)\s*[–—~]\s*(?=[£₦]?\d)/g, '-')
    .replace(/[^\p{L}\p{N}£₦$€.,'%/:&\s-]/gu, ' ')
    .replace(/[.,]+(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    // Known-bugs fix (20 Nov 2026): the short forms people type for yesterday, last night and tonight are read as those words, so a
    // spend "yday" or "last nite" is dated yesterday (DATED_SPEND) and never filed under today. One word for one word (word positions
    // and counts are unchanged). FAIL-SAFE: only spellings that mean nothing else.
    .replace(DAY_SLANG_YESTERDAY, 'yesterday').replace(/\blast (?:nite|nyt)\b/g, 'last night').replace(/\btonite\b/g, 'tonight')
    // Terra fix (20 Nov 2026, T1#11): the misspellings of "spent" and "paid" people type ("spnt 15 on gym") are read as the word, so the
    // spend is logged as "spent 15 on gym" is. One word for one word; only spellings that mean nothing else.
    .replace(SPENT_TYPO, 'spent').replace(/\bpayed\b/g, 'paid')
    // Terra round 2 (R6): the common misspellings of everyday things ("grocceries") are read as the word, so the spend is labelled and
    // filed as "groceries" is. One word for one word; only spellings that mean nothing else.
    .replace(THING_TYPO, (w) => THING_FIX[w] ?? w);
}

/** Terra round 2 (R6): typed forms of everyday things (normaliseText). */
const THING_FIX: Record<string, string> = {
  grocceries: 'groceries', grocerys: 'groceries', grocries: 'groceries', groceires: 'groceries', grocieries: 'groceries', grocereis: 'groceries',
  grocceris: 'groceries', groceriess: 'groceries', groceris: 'groceries', grocerries: 'groceries', groseries: 'groceries', grocerie: 'groceries',
  resturant: 'restaurant', restaraunt: 'restaurant', restraunt: 'restaurant', resteraunt: 'restaurant',
  takeway: 'takeaway', takaway: 'takeaway', takeawy: 'takeaway', takeawya: 'takeaway',
  petorl: 'petrol', pertol: 'petrol', petrl: 'petrol',
  sandwhich: 'sandwich', sanwich: 'sandwich', sandwitch: 'sandwich',
  brekfast: 'breakfast', breakfest: 'breakfast', breakfeast: 'breakfast', breakfat: 'breakfast',
  coffe: 'coffee', cofee: 'coffee', coffie: 'coffee',
  shoping: 'shopping', clohtes: 'clothes', cloths: 'clothes',
};
const THING_TYPO = new RegExp(`\\b(?:${Object.keys(THING_FIX).join('|')})\\b`, 'g');

/** Terra round 2 (R6): the shops a spend's label keeps when said straight after the thing ("groceries at sainsburys"), as people write them. */
const SHOP_SHOWN: Record<string, string> = {
  sainsburys: "sainsbury's", "sainsbury's": "sainsbury's", tesco: 'tesco', asda: 'asda', aldi: 'aldi', lidl: 'lidl', morrisons: 'morrisons',
  waitrose: 'waitrose', 'co-op': 'co-op', coop: 'co-op', iceland: 'iceland', 'm&s': 'm&s', boots: 'boots', superdrug: 'superdrug', primark: 'primark',
  pret: 'pret', greggs: 'greggs', costa: 'costa', starbucks: 'starbucks', nandos: "nando's", "nando's": "nando's", mcdonalds: "mcdonald's",
  "mcdonald's": "mcdonald's", maccies: 'maccies', kfc: 'kfc', subway: 'subway', wetherspoons: 'wetherspoons', spoons: 'spoons', shell: 'shell',
  bp: 'bp', esso: 'esso', texaco: 'texaco', amazon: 'amazon', argos: 'argos', ikea: 'ikea', 'b&m': 'b&m', wilko: 'wilko', zara: 'zara',
  'h&m': 'h&m', next: 'next', 'tk maxx': 'tk maxx', poundland: 'poundland', 'home bargains': 'home bargains', lush: 'lush', 'pizza express': 'pizza express',
};
const SHOP_AFTER = new RegExp(`^\\s+(?:at|from)\\s+(?:the\\s+)?(${Object.keys(SHOP_SHOWN).map((k) => k.replace(/[&'-]/g, (c) => `\\${c}`)).join('|')})(?=\\s|$)`);

/**
 * Terra round 2 (R6): "spent 40 on groceries at sainsburys" keeps the shop: "groceries at sainsbury's". Only a known shop said straight
 * after the thing; never a time or a place ("at 7am", "at work", "at home"). The category was guessed from every word already.
 */
function withShop(r: Res, t: string): Res {
  if (r.intent.type !== 'log_spend' || !r.intent.label) return r;
  const label = r.intent.label;
  const at = t.lastIndexOf(label);
  if (at < 0) return r;
  const m = SHOP_AFTER.exec(t.slice(at + label.length));
  const shop = m ? SHOP_SHOWN[m[1]] : undefined;
  if (!shop || label.includes(shop) || label.includes(m![1]) || `${label} at ${shop}`.length > LABEL_MAX) return r;
  return { ...r, intent: { ...r.intent, label: `${label} at ${shop}` } };
}

/** Terra fix (20 Nov 2026): typed forms of "spent" (normaliseText). */
const SPENT_TYPO = /\b(?:spnt|spet|spnet|sepnt|speant|spendt|spentt|sprnt|spwnt|soent|spejt)\b/g;

const LEADING_FILLER = /^(?:hey|hi|hello|hiya|yo|ok|okay|so|um|erm|well|stash|please|pls|just|lol|haha+|lmao|right so|quick question|help me(?: to)?|can you tell me|could you tell me|can you|could you|tell me|i want to know|i'?d like to know|id like to know)\s+/;
const TRAILING_FILLER = /\s+(?:please|pls|thanks|thank you|thx|ta|mate|stash)$/;

/** The text without leading and trailing filler, and where it starts in `t` (so a position in it can be found in `t`). */
function stripFillerAt(t: string): { text: string; start: number } {
  let out = t;
  let start = 0;
  for (let i = 0; i < 3; i++) {
    const lead = out.replace(LEADING_FILLER, '');
    const next = lead.replace(TRAILING_FILLER, '');
    if (next === out || next.length === 0) break;
    start += out.length - lead.length;
    out = next;
  }
  return { text: out, start };
}

function stripFiller(t: string): string {
  return stripFillerAt(t).text;
}

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

const QUESTION_START = /^(?:what|whats|what's|why|how|hows|how's|when|where|which|who|can|could|should|would|will|is|are|am|do|does|did|any)\b/;

/**
 * Fix round 1 (review finding 3): the only sentences with a "can't"-type start that report a spend already made: "can't believe I
 * (just) spent £40", "couldn't believe we paid £90" (I or we, then a spending word), "I shouldn't have spent £60" and "couldn't
 * resist, £15 on cake" (the last two were logged before the polish run too). Nothing else that starts with or holds a negative before
 * its amount is ever a spend: "can't afford £50 trainers", "can't wait to spend £100", "can't justify £60 on shoes".
 */
const SPEND_REPORT = /^(?:(?:honestly|omg|ugh|wow|seriously|i|i just|i still) )?(?:can'?t|cannot|can not|couldn'?t|could not) (?:even )?believe (?:i|we) (?:just |actually |really )?(?:spent|paid|blew|dropped|forked out)\b|^(?:(?:honestly|omg|ugh|wow|seriously|i|i just|i still) )?(?:can'?t|cannot|can not|couldn'?t|could not) (?:even )?believe (?:the|my|that|this|our) [a-z' ]{1,30}? (?:was|cost|came to|were)\b|^(?:i |we )?(?:really |honestly )?(?:shouldn'?t|should not) have (?:spent|paid|bought|blown|dropped)\b|^(?:i |we )?(?:couldn'?t|could not) resist\b/;
/** A negative before the amount ("can't", "won't", "shouldn't", "mustn't", "cannot", with or without the apostrophe). */
const NEGATIVE_MODAL = /\b(?:can'?t|cannot|can not|couldn'?t|could not|won'?t|will not|wouldn'?t|would not|shouldn'?t|should not|mustn'?t|must not)\b/;

/**
 * Fix round 1: starts like a question, or holds a negative before its first figure, and is no report of a spend made (SPEND_REPORT).
 * Fix round 2 (N2): openers that are never a negation ("won't lie", "can't lie", "couldn't wait", "can't complain": spendClause.ts) are
 * taken off first, and a negative counts only in the CLAUSE that holds the figure: "won't lie, spent £30 on takeaway" and "couldn't
 * help myself, £20 on sweets" are spends; "can't afford £50 trainers" is still not.
 */
/**
 * Production readiness (R1-3): an afford or "money to spend" question said without a "?" ("dinner tonight is 40 quid can i afford it",
 * "got 20 quid to spend", "ok to spend 40 on dinner", "got 50 quid for the weekend, is that enough", "i got 50 quid for friday night") is
 * a question, read as one: never logged as a spend. Not when a spend made is said too ("paid 20 for lunch, can i afford a coffee" still
 * logs the £20).
 */
const AFFORD_UNMARKED = /^(?:for (?:me|us) )?to (?:spend|buy|get)\b|\b(?:can|could) (?:i|we|u) (?:still )?(?:afford|spend)\b|\b(?:i|we) (?:can|could) afford\b|\bafford (?:it|that|this|them|one)\b|\b(?:have|got|has)(?: (?:about|around|like|only|just))? [£$€₦]?\d[\d,.]*k?(?: ?(?:quid|pounds?|bucks|dollars|naira))?(?: (?:left|spare|free))? to spend\b|^(?:(?:is it|its|it'?s|is|am i|are we) )?(?:ok|okay|alright|fine|safe) (?:for (?:me|us) )?to (?:spend|buy|get)\b|\b(?:is|would|will) (?:that|it|this) (?:be )?enough\b|\b(?:have|got)(?: (?:about|around|like))? [£$€₦]?\d[\d,.]*k?(?: ?(?:quid|pounds?|bucks|dollars|naira))? (?:for|to last) (?:(?:the|this|my|a|next) )?(?:weekend|week|month|night(?: out)?|evening|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day(?: night)?)\b/;
const SPENT_TOO = /\b(?:spent|spnt|paid|payed|bought|cost me|charged me|blew|splashed out|treated myself)\b/;
export function affordUnmarked(t: string): boolean {
  return AFFORD_UNMARKED.test(t) && !SPENT_TOO.test(t);
}

function questionOrNegative(t: string, raw?: string): boolean {
  if (SPEND_REPORT.test(t)) return false;
  const lead = openersOff(t);
  if (lead !== t && SPEND_REPORT.test(lead)) return false;
  if (QUESTION_START.test(lead)) return true;
  const own = beforeFigureInItsClause(raw ?? t);
  if (own !== undefined) return NEGATIVE_MODAL.test(own) && !SPEND_REPORT.test(own.trim());
  const figure = lead.search(/[£₦$€]?\d/);
  return NEGATIVE_MODAL.test(figure >= 0 ? lead.slice(0, figure) : lead);
}

/** True when the text reads as a question rather than a statement or command. */
export function isOpenQuestion(raw: string): boolean {
  const t = stripFiller(normaliseText(raw));
  if (t.split(' ').length < 2) return false;
  // (Fix round 2: "can't lie, paid £9 for parking" does not start like a question: the opener is taken off first.)
  const lead = openersOff(t);
  return raw.includes('?') || (QUESTION_START.test(lead) && !SPEND_REPORT.test(t) && !SPEND_REPORT.test(lead));
}

// ---------------------------------------------------------------------------
// Money in text
// ---------------------------------------------------------------------------

const BARE_FOLLOW = '(?=\\s+(?:on|for|at|in|into|to|towards?|cash|card|today|earlier|yesterday|this|last|and|just|so)\\b|$)';
const NOT_AMOUNT_AFTER = '(?!\\s*(?:st|nd|rd|th|am|pm|%|days?|weeks?|months?|years?|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))';
// A bare number read by the patterns below must be the WHOLE number written: never the '12' of '12,500', '12.505' or (a naira user's
// spaced thousands) '15 000'. FAIL-SAFE (a user's sentence): when more of the number follows, read nothing (the caller asks).
const NOT_CUT = "(?![.,'’]\\d|\\s\\d{3}(?!\\d))";

/**
 * First money amount in text: '£12', '4.50', '12 quid', or a bare number after 'spent/paid/...'. Null when the text has no amount, or
 * when readAmount says the amount cannot be taken as typed (task 8.6: one it cannot read whole, '£10-15', '£1.5 m'; or a price each with
 * no total, '£5 per person'). The router checks a model's log against this figure, so a null here means no model reading can log it.
 * FAIL-SAFE (a user's sentence): unsure means no amount, never the nearest figure.
 */
export function amountOf(raw: string): Pence | null {
  const reading = readAmount(normaliseText(raw ?? ''));
  // (and for two figures offered: no model reading may pick one of them, rework round 1)
  if (reading && (reading.unclear || reading.ask || reading.offer)) return null;
  const direct = parseMoney(raw);
  if (direct !== null) return direct;
  const t = normaliseText(raw);
  const m = t.match(new RegExp(`\\b(?:spent|spend|paid|pay|bought|buy|cost(?: me)?|put|save|saving|saved|add|aside)\\s+(?:up\\s+)?(?:about |around |roughly |only |just )?(\\d{1,9}(?:\\.\\d{1,2})?)\\b${NOT_CUT}${NOT_AMOUNT_AFTER}${BARE_FOLLOW}`));
  if (!m) return null;
  const p = Math.round(Number(m[1]) * 100);
  return p > 0 ? p : null;
}

/** A reply that is just an amount ('£400', '400', '12.50', '£2k', '₦1.5m', 'NGN 500000', '₦ 500 000'), money.ts decides what an amount is. */
export function parseBareAmount(raw: string): Pence | null {
  const t = normaliseText(raw).replace(/^(?:about|around|roughly|like|it'?s|its|maybe)\s+/, '');
  const body = t.replace(/\s+(?:a|per)\s+week$/, '');
  const found = moneyMentions(body)[0];
  if (found && found.index === 0 && found.end === body.length) return found.pence;
  // Commas only as thousands ('1,500,000'): '2,50' or '1,2,3' is unclear, so nothing (FAIL-SAFE: never 250 for what may be 2.50).
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(body)) return null;
  const m = body.match(/^(\d[\d,]*)(?:\.(\d{1,2}))?/);
  if (!m) return null;
  const p = Number(m[1].replace(/,/g, '')) * 100 + (m[2] ? Number(m[2].padEnd(2, '0')) : 0);
  return p > 0 ? p : null;
}

/**
 * A pattern built on the amount pattern, for the person being served: money.ts moneySource() is the unchanged pound-and-naira pattern
 * for everyone but a CAD or USD person (NORTH_AMERICA_BANKS_ENABLED), who also has '$20', 'C$20' and '20 dollars' read as amounts.
 */
function perCurrency(make: (money: string) => RegExp): () => RegExp {
  const base = make(MONEY_SOURCE);
  let dollar: RegExp | undefined;
  return () => {
    const src = moneySource();
    return src === MONEY_SOURCE ? base : (dollar ??= make(src));
  };
}
/** The currency signs stripped from a label: '$' too for a dollar person only (a '$' to a pound Stash stays as it always did). */
const SIGNS = perCurrency((src) => (src === MONEY_SOURCE ? /[£₦]/g : /[£₦$]/g));
/** Any amount (money.ts MONEY_SOURCE, so it always agrees with parseMoney) or a bare number. */
const AMOUNT_TOKEN = perCurrency((src) => new RegExp(`(?:${src})|\\b\\d+(?:\\.\\d{1,2})?\\b`, 'gi'));

const LABEL_STOP = new Set([
  'i', "i've", 'ive', "i'd", 'just', 'spent', 'spend', 'spending', 'paid', 'pay', 'bought', 'buy', 'got', 'had', 'cost', 'costs', 'me',
  'cash', 'card', 'on', 'for', 'at', 'a', 'an', 'some', 'the', 'my', 'about', 'around', 'roughly', 'today', 'earlier', 'this',
  'morning', 'afternoon', 'tonight', 'only', 'it', 'was', 'that', 'in', 'of', 'to', 'and', 'with', 'quid', 'pounds', 'pound', 'gbp', 'k',
  'picked', 'up', 'grabbed', 'treated', 'myself', 'log', 'add', 'put', 'down', 'were', 'is', 'are',
]);

/** Where a clause ends in what they typed: a comma or full stop not inside a figure, ; ! ?, or an emoji. */
const CLAUSE_BREAK = /,(?!\d)|\.(?!\d)|[;!?]|\p{Extended_Pictographic}/gu;
/** Polish run (rig A rows 31, 33; D 15): words that end the thing bought ("coffee btw", "a taxi lol never again", "lunch, not bad"). */
const SPEND_LABEL_END = new Set(['lol', 'lmao', 'haha', 'hahaha', 'btw', 'tbh', 'smh', 'again', 'though', 'tho', 'but', 'which', 'so', 'because', 'cos', 'coz', 'cause', 'never', 'x', 'xx',
  'already', 'before', 'after', 'when', 'while', 'until', 'since']); // (fix round 3, N6: "on dinner before I noticed", "for the parking already")
/** The spending word a label comes after ("didnt have breakfast so SPENT £6 on a sandwich"). */
const LABEL_VERB = /^(?:spent|spend|spending|paid|pay|paying|bought|buy|got|grabbed|had|treated|splashed|ordered|cost|costs|blew|dropped|spnt|spet|spen|spnd|payed|wasted|blown|splurged|forked|spnet|sepnt|speant|spendt)$/;
const LABEL_PREP = new Set(['on', 'at', 'for', 'in']);
/**
 * Fix round 2 (N6): never the label, wherever it stands: an interjection ("ugh £18 on uber", "omg £9 on a cocktail"), a word for being
 * charged or splurging, or a pronoun ("they charged me £12"). Kept out of LABEL_STOP: that set also counts the words around an amount
 * (how sure a spend with no spending word is) and gives the category, which must not move.
 */
// (Fix round 3, N6: fillers, interjections, qualifiers, negatives and misspelt spending words too: "bruh £35 on a haircut", "oh well £20
// on wine", "almost £50 on groceries", "no regrets £30 on shoes", "wasted £30 on a gym class", "spnt £15 on lunch".)
const NEVER_LABEL = /^(?:ugh|urgh|omg|oops|whoops|wow|argh|damn|ffs|oof|welp|yikes|honestly|ngl|tbh|splurged?|splurging|charged|charge|caught|came|topped|worth|bruh|bro|oh|well|meh|idk|anyway|lol|smh|not|no|almost|nearly|barely|under|over|like|literally|basically|probably|maybe|actually|regrets?|wasted|wasting|spnt|spet|spen|spnd|payed|didn'?t|didnt|did|think|thought|know|knew|believe|never|can'?t|cant|couldn'?t|couldnt|shouldn'?t|shouldnt|would'?ve|wouldve|would|i'?d|id|we'?d|month|week|year|weekend|end|noticed|realised|realized|innit|bout|spnet|sepnt|speant|spendt|spet|too|aswell|by|lunchtime|teatime|bedtime|midday|noon|wait|also|more|cheeky|yes|yeah|yea|yep|yup|yh|nah|nope|ok|okay|that'?s|thats|it'?s|there'?s|theres|here'?s|heres)$/;
// (Open items, 19 Nov: "that's £20 on shoes" is shoes, never THAT'S.)
// (Fix round 5, L5: "wait £3 on coffee too", "actually £20 more on drinks", "wait, also £4 on cake", "cheeky £7 nandos": never WAIT / MORE / ALSO / CHEEKY.)
// (Merge M2, XR4-6: a reply word is never the label: "£5 on yes coffee" is coffee, "yes and £5 coffee" is coffee.)
/** Merge M2 (XR4-6): words around an amount that are all reply words ("£40 on no", "£40 on no make", "£5 on ok"): no thing named. */
const REPLY_AROUND = /^(?:yes|yeah|yea|yep|yup|yh|ya|no|nah|nope|ok|okay|sure|but|make|it|was|and|then|so|actually)$/;
const REPLY_HEAD = /^(?:yes|yeah|yea|yep|yup|yh|ya|no|nah|nope|ok|okay|sure)$/;
/** Fix round 2 (N6): a pronoun at the front of the words left is the one who did it, never the thing ("they charged me £12"). */
const LEAD_PRONOUN = /^(?:they|he|she|we|you)$/;
/** Fix round 2: a word that starts a comment after the thing bought, after "and" ("on a coat and i love it", "on lunch and can't complain"). */
const COMMENT_START = /^(?:i|i'm|im|i've|ive|we|we're|you|it's|its|that's|thats|can'?t|cant|cannot|couldn'?t|couldnt|won'?t|wont|didn'?t|didnt|shouldn'?t|shouldnt|wouldn'?t|never|not|glad|love|loved|regret|now|still|then)$/;
const AMOUNT_TAIL = /^(?:naira|grand|k|thousand|million|billion|quid|pounds?|bucks|dollars?|p|pence)$/;
/** Words that are not spending but start the part a label follows ("found a £15 top", "they sold me a £30 ticket"). */
const LABEL_ANCHOR = /^(?:found|made|sold|sent|took|won)$/;
/** How long a label may be: cut at a word, never inside one. */
const LABEL_MAX = 30;

/**
 * Every word around the amount but filler (LABEL_STOP), as the label was before the polish run (6328dd37). Fix round 1 (review
 * finding 5): a spend's CATEGORY is still guessed from exactly these words, so a cleaner label never moves a spend to another category
 * ("bought petrol for £50 at shell" stays Transport though its label is now "petrol"), and how sure a spend with no spending word is
 * still goes by how many there are (wordsAround).
 */
function wordsLabel(t: string): string {
  return t.replace(AMOUNT_TOKEN(), ' ').replace(SIGNS(), ' ').replace(/(?<!\p{L})&|&(?!\p{L})/gu, ' ').split(/\s+/).filter((w) => w && !LABEL_STOP.has(w)).join(' ').slice(0, 30).trim();
}

/** How many words the text holds beyond the amount and filler (LABEL_STOP): a short text with no spending word is still a spend. */
function wordsAround(t: string): number {
  return wordsLabel(t).split(' ').filter(Boolean).length;
}

/** Fix round 1 (review finding 5): words that end the run of words that names the thing: never part of it ("lunch from pret"). */
const RUN_END = new Set(['from', 'with', 'w/', 'w', 'off', 'to', 'at', 'via']);
/** Words after on / for / in that name the thing bought ("on lunch", "for parking", "in tips"); at / from name the shop. */
const THING_PREP = new Set(['on', 'for', 'in']);
const SHOP_PREP = new Set(['at', 'from']);
const PERSON_WORD = /^(?:me|him|her|them|us|you|myself|himself|herself|themselves|everyone|everybody)$/;
const RELATION = /^(?:mum|mom|mam|mother|dad|father|parents?|sister|sis|brother|bro|wife|husband|partner|boyfriend|girlfriend|bf|gf|sons?|daughters?|kids?|children|child|baby|nan|nana|gran|grandma|grandad|grandpa|grandparents|aunt|auntie|uncle|cousins?|niece|nephew|friends?|mates?|colleagues?|boss|flatmates?|housemates?|neighbours?|family|fiance|fiancee)$/;

/** For each word of `t` (normalised, maybe with filler or a day taken out), which clause of `raw` it came from. */
function clausesOf(t: string[], raw: string | undefined): number[] {
  if (!raw) return t.map(() => 0);
  const src = raw.split(CLAUSE_BREAK).flatMap((part, k) => normaliseText(part).split(' ').filter(Boolean).map((w) => ({ w, k })));
  let j = 0;
  let last = 0;
  return t.map((w) => {
    let i = j;
    while (i < src.length && src[i].w !== w) i++;
    if (i >= src.length) return last; // (a word not found as typed stays in the clause before it)
    j = i + 1;
    last = src[i].k;
    return last;
  });
}

/** How a payment was made, never the thing bought ("window cleaner £15 cash in hand", "£12 lunch on my card"). */
const PAID_BY = /\b(?:cash in hand|in cash|with cash|by cash|by card|with (?:my |the )?card|on (?:my |the )?(?:debit |credit )?card)\b/g;

/**
 * Polish run (17 Nov 2026, rig A rows 31 and 33, D row 15): the label is the thing bought or the shop, read in the clause that holds the
 * amount logged (`pence`; a clause ends at a comma, a full stop or an emoji): the words straight after the amount ("a £15 top"), else
 * the words after on / at / for / in, up to a word like lol, btw, tbh, again, though, but, which, so, because or "and then"; else the
 * words between the spending word and the amount ("bought a coffee for £3"); else the words before the spending word ("lunch paid £12").
 * Words before the spending word are never part of it when the thing comes after it ("cant believe i spent £40 on dinner" -> "dinner").
 * Never cut inside a word (LABEL_MAX at a word).
 */
function labelFrom(t: string, raw?: string, pence?: Pence): string | undefined {
  const all = t.replace(PAID_BY, ' ').split(/\s+/).filter(Boolean);
  const clause = clausesOf(all, raw);
  const valueOf = (w: string): Pence | null => parseMoney(w) ?? (/^\d[\d,]*(?:\.\d{1,2})?$/.test(w) ? parseBareAmount(w) : null);
  let amountAt = pence !== undefined ? all.findIndex((w) => valueOf(w) === pence) : -1;
  if (amountAt < 0) amountAt = all.findIndex((w) => valueOf(w) !== null);
  const k = amountAt >= 0 ? clause[amountAt] : clause[0];
  const inK = (i: number) => clause[i] === k;
  // The spending word nearest before the amount, in its clause.
  let verb = -1;
  for (let i = 0; i < (amountAt >= 0 ? amountAt : all.length); i++) {
    if (!inK(i)) continue;
    if (LABEL_VERB.test(all[i]) || LABEL_ANCHOR.test(all[i])) verb = i;
    else if (all[i] === 'up' && all[i - 1] === 'picked') verb = i;
  }
  const clauseStart = clause.findIndex((c) => c === k);
  const start = verb >= 0 ? verb + 1 : Math.max(0, clauseStart);
  const clean = (ws: string[]): string[] => {
    const toks = ws.join(' ').replace(/\b(?:came|comes|went|goes) out\b/g, ' ').replace(AMOUNT_TOKEN(), ' ').replace(SIGNS(), ' ')
      // An '&' inside a name stays ('m&s'); one standing alone or left at a word's edge once the amount is gone ('£20&£10 on lunch') is not.
      .replace(/(?<!\p{L})&|&(?!\p{L})/gu, ' ').split(/\s+/).filter(Boolean);
    // (Merge M3, Part 3: "make up" is one thing bought: its "up" is no filler there.)
    const kept = toks.map((w, i) => (!LABEL_STOP.has(w) || (w === 'up' && toks[i - 1] === 'make')) && !NEVER_LABEL.test(w));
    // Terra round 4 (H2): a joining word between two words of the thing stays, with its "the" / "a": "tyres for the car", "sandwich and
    // crisps", "bag of crisps" (were "tyres car", "sandwich crisps").
    const out: string[] = [];
    for (let i = 0; i < toks.length; i++) {
      if (kept[i]) { out.push(toks[i]); continue; }
      if (!/^(?:and|for|of)$/.test(toks[i]) || out.length === 0 || !kept[i - 1]) continue;
      let j = i + 1;
      while (j < toks.length && /^(?:the|a|an|my|some|our)$/.test(toks[j]) && !kept[j]) j++;
      if (j < toks.length && kept[j] && !/^(?:me|him|her|them|us|you)$/.test(toks[j])) { out.push(...toks.slice(i, j)); i = j - 1; }
    }
    return out.filter((w, i, all) => !all.slice(0, i + 1).every((x) => LEAD_PRONOUN.test(x)));
  };
  /** "for my sister", "for him", "for mum": a person the thing was for, never the thing (fix round 1). */
  const forPerson = (i: number): boolean => all[i] === 'for' && (PERSON_WORD.test(all[i + 1] ?? '') || RELATION.test(all[i + 1] ?? '')
    || (/^(?:my|his|her|our|their|your|the)$/.test(all[i + 1] ?? '') && RELATION.test(all[i + 2] ?? '')));
  /**
   * Words from `from` while still in the amount's clause, until an end word, "and then", a word that never belongs to the thing
   * (RUN_END: from / with / off / to / at) or "for <a person>" (fix round 1); with `toPrep`, at on / for / in too.
   */
  const run = (from: number, o: { toPrep?: boolean; to?: number } = {}): string[] => {
    const out: string[] = [];
    for (let i = from; i < (o.to ?? all.length) && inK(i); i++) {
      if (SPEND_LABEL_END.has(all[i]) || (all[i] === 'and' && all[i + 1] === 'then') || RUN_END.has(all[i]) || forPerson(i)) break;
      // (Fix round 2: "then", and "and" before a comment, end it too: "on dinner then went home", "on a coat and i love it".)
      if (all[i] === 'then' || (all[i] === 'and' && COMMENT_START.test(all[i + 1] ?? ''))) break;
      if (o.toPrep && LABEL_PREP.has(all[i])) break;
      out.push(all[i]);
    }
    return out;
  };
  // (The rest of a figure written in words, "3000 naira", "£3 grand", "₦5 thousand", is part of the amount.)
  let past = amountAt + 1;
  while (past < all.length && AMOUNT_TAIL.test(all[past])) past++;
  const afterAmount = () => (amountAt >= start ? clean(run(past, { toPrep: true })) : []);
  /** The words after the first of `preps` (from the spending word on) that give any. */
  const afterPrep = (preps: ReadonlySet<string>) => () => {
    for (let i = start; i < all.length && inK(i); i++) {
      if (!preps.has(all[i]) || forPerson(i)) continue;
      const after = clean(run(i + 1));
      if (after.length) return after;
    }
    return [];
  };
  const between = () => clean(run(start, { to: amountAt >= start ? amountAt : all.length }));
  /**
   * Fix round 1: nothing in the amount's clause, and the next clause only says what it was ("spent £12. lunch", "i spent £12, it was
   * on lunch"): its words. A next clause that says something else ("paid £12, will pay 20 tomorrow") gives none.
   */
  const nextClause = () => {
    const words = all.filter((_, i) => clause[i] === k + 1);
    const m = /^(?:(?:it|that|this) (?:was|is)|it'?s|was) (?:on |for |at |in )?(.+)$/.exec(words.join(' '));
    if (m) return clean(m[1].split(' ').filter((w, i, ws) => !ws.slice(0, i + 1).some((x) => RUN_END.has(x) || SPEND_LABEL_END.has(x))));
    const plain = clean(words);
    return words.length >= 1 && words.length <= 3 && plain.length >= 1 && !/\d/.test(words.join(' '))
      && !/^(?:will|going|gonna|might|should|could|would|need|want|only|not|never|still|and|but|so|then|now|tomorrow|today|yesterday)$/.test(words[0])
      && !COMMENT_START.test(words[0]) ? plain : []; // (fix round 2: "spent £30, can't afford it" has no label)
  };
  // Fix round 1 (review finding 5): the THING bought when one is named, before or after the amount; the shop (at / from) only when no
  // thing is named. With a spending word: straight after the amount ("got a £6 sandwich"), after on / for / in ("spent £5 on coffee"),
  // between the spending word and the amount ("bought petrol for £50 at shell"), the shop, then the words before the spending word
  // ("lunch paid £12"). With none: before the amount ("taxi £12 back home"), after it ("£12 lunch"), then the shop.
  const tries: (() => string[])[] = verb >= 0
    ? [afterAmount, afterPrep(THING_PREP), between, afterPrep(SHOP_PREP), () => clean(all.slice(Math.max(0, clauseStart), verb)), nextClause]
    : [between, afterAmount, afterPrep(THING_PREP), afterPrep(SHOP_PREP), nextClause];
  // (Last, a word glued to the amount itself: "£12&change" -> "change".)
  tries.push(() => clean(all.slice(0, amountAt >= 0 ? amountAt : all.length)), () => (amountAt >= 0 ? clean([all[amountAt]]) : []));
  let words: string[] = [];
  for (const f of tries) { words = f(); if (words.length) break; }
  if (words.length === 0) return undefined;
  let label = words[0];
  for (const w of words.slice(1)) { if (label.length + 1 + w.length > LABEL_MAX) break; label += ` ${w}`; }
  return label;
}

// ---------------------------------------------------------------------------
// Dates for goals
// ---------------------------------------------------------------------------

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
const MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

function iso(y: number, m: number, d: number): IsoDay {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function parts(day: IsoDay): [number, number, number] {
  const [y, m, d] = day.split('-').map(Number);
  return [y, m, d];
}

/** Calendar months added to a day, clamping the day of month. */
export function addMonthsTo(day: IsoDay, n: number): IsoDay {
  const [y, m, d] = parts(day);
  const idx = y * 12 + (m - 1) + n;
  const year = Math.floor(idx / 12);
  const month = (idx % 12) + 1;
  return iso(year, month, Math.min(d, daysInMonth(year, month)));
}

/** The next time a month/day comes round strictly after today (or a given year). */
function nextOccurrence(month: number, dayOfMonth: number, today: IsoDay, year?: number): IsoDay | undefined {
  const [ty] = parts(today);
  const tryYear = (y: number): IsoDay | undefined => (dayOfMonth <= daysInMonth(y, month) ? iso(y, month, dayOfMonth) : undefined);
  if (year !== undefined) return tryYear(year);
  const thisYear = tryYear(ty);
  if (thisYear && thisYear > today) return thisYear;
  return tryYear(ty + 1);
}

const GOAL_WEEKDAYS: Record<string, number> = { monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2, wednesday: 3, wed: 3, thursday: 4, thu: 4, thur: 4, thurs: 4, friday: 5, fri: 5, saturday: 6, sat: 6, sunday: 7, sun: 7 };

/**
 * Hardening C14 (live 8.3 "save £5000 for a car by tomorrow"): near dates a goal question can be answered with. Only whole phrases a
 * person uses for a deadline; anything else stays undefined (the question is asked again, as before).
 */
function nearDate(t: string, today: IsoDay): IsoDay | undefined {
  const [y, mo, d] = parts(today);
  let m: RegExpMatchArray | null;
  if (/(?:^|\b(?:by|before|until|till|for|on)\s+)tomorrow\b/.test(t)) return addDays(today, 1);
  if (/\b(?:in a fortnight|in two weeks' time|a fortnight)\b/.test(t)) return addDays(today, 14);
  if (/(?:^|\b(?:by|before|until|till|for|in|from)\s+)next week\b/.test(t)) return addDays(today, 7);
  if (/(?:^|\b(?:by|before|until|till|for|in|from)\s+)next month\b/.test(t)) return addMonthsTo(today, 1);
  if (/\bend of (?:the |this )?month\b|\bmonth end\b/.test(t)) return iso(y, mo, daysInMonth(y, mo));
  if ((m = t.match(/(?:^|\b(?:by|before|until|till|for|on)\s+)(?:this\s+|next\s+)?(monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat|sunday|sun)\b/))) {
    const wd = GOAL_WEEKDAYS[m[1]];
    const now = new Date(`${today}T12:00:00Z`).getUTCDay() || 7;
    return addDays(today, ((wd - now + 7) % 7) || 7); // the next one strictly after today
  }
  if ((m = t.match(/(?:^|\b(?:by|before|until|till|for|on)\s+)the\s+(\d{1,2})(?:st|nd|rd|th)\b/))) {
    const day = Number(m[1]);
    if (day < 1 || day > 31) return undefined;
    if (day > d && day <= daysInMonth(y, mo)) return iso(y, mo, day);
    const next = addMonthsTo(iso(y, mo, 1), 1);
    const [ny, nm] = parts(next);
    return day <= daysInMonth(ny, nm) ? iso(ny, nm, day) : undefined;
  }
  return undefined;
}

/**
 * A goal date from words. 'by March' = before March starts (the 1st of the next March after today);
 * '14 March' = that day; 'christmas' = 25 Dec; 'in 3 months' = today + 3 months; 'summer' = 1 Jun;
 * 'next year' = 1 Jan. Undefined when nothing date-like is there or the date isn't in the future.
 */
export function parseTargetDate(raw: string, today: IsoDay): IsoDay | undefined {
  const t = normaliseText(raw);
  const [ty] = parts(today);
  let result: IsoDay | undefined;
  let m: RegExpMatchArray | null;

  if ((m = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?\\s+${MONTH_RE}\\b(?:\\s+(\\d{4}))?`)))) {
    result = nextOccurrence(MONTHS[m[2]], Number(m[1]), today, m[3] ? Number(m[3]) : undefined);
  } else if ((m = t.match(new RegExp(`\\b${MONTH_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\s*\\d)(?:\\s+(\\d{4}))?`)))) {
    result = nextOccurrence(MONTHS[m[1]], Number(m[2]), today, m[3] ? Number(m[3]) : undefined);
  } else if ((m = t.match(/\bin\s+(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(day|week|month|year)s?\b/))) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1]];
    if (m[2] === 'day') result = addDays(today, n);
    else if (m[2] === 'week') result = addDays(today, n * 7);
    else if (m[2] === 'month') result = addMonthsTo(today, n);
    else result = addMonthsTo(today, n * 12);
  } else if ((m = t.match(/\b(?:christmas|xmas|crimbo)\s+(?:of\s+)?(20\d{2})\b/))) {
    result = iso(Number(m[1]), 12, 25); // (Terra round 4, H4: "christmas 2027")
  } else if (/\b(?:christmas|xmas|crimbo)\s+(?:of\s+)?next year\b|\bnext year'?s?\s+(?:christmas|xmas)\b|\bnext (?:christmas|xmas|crimbo)\b|\b(?:christmas|xmas) after (?:this one|next)\b/.test(t)) {
    // Terra round 4 (H4): "for Christmas next year", "next Christmas": the Christmas of next year, never the one coming in six weeks.
    result = iso(ty + 1, 12, 25);
  } else if (/\bchristmas\b|\bxmas\b/.test(t)) {
    result = nextOccurrence(12, 25, today);
  } else if ((m = t.match(new RegExp(`\\b${MONTH_RE}\\s+(?:of\\s+)?next year\\b|\\bnext year\\s+(?:in\\s+|by\\s+)?${MONTH_RE}\\b`)))) {
    // (Terra round 3, S5: "by august next year" is 1 Aug of next year, never 1 Jan.)
    result = iso(ty + 1, MONTHS[m[1] ?? m[2]], 1);
  } else if ((m = t.match(new RegExp(`\\b(?:next|this coming|the coming|coming)\\s+${MONTH_RE}\\b`)))) {
    // (Terra round 3, S5: "need 3k by next september": the next September to come.)
    result = nextOccurrence(MONTHS[m[1]], 1, today);
  } else if (/\bend of next year\b/.test(t)) { // (Terra fix, T4#32: "by end of next year" is 31 Dec of next year, never 1 Jan)
    result = iso(ty + 1, 12, 31);
  } else if (/\bnext year\b|\bnew year\b/.test(t)) {
    result = iso(ty + 1, 1, 1);
  } else if (/\bend of (?:the )?year\b|\byear end\b/.test(t)) {
    result = iso(ty, 12, 31);
  } else if (/\bsummer\b/.test(t) || /\b(?:next|this|by|for|in)\s+summ(?:ary|ery)\b/.test(t)) {
    result = nextOccurrence(6, 1, today);
  } else if ((m = t.match(new RegExp(`(?:\\b(?:by|before|until|till|in|for|from|around|early|late|end of|of)\\s+(?:the\\s+)?|^)${MONTH_RE}\\b(?:\\s+(\\d{4}))?(?:\\s|$)`)))) {
    const month = MONTHS[m[1]];
    if (m[2]) result = iso(Number(m[2]), month, 1);
    else result = nextOccurrence(month, 1, today);
  } else if ((m = t.match(/\bend of (?:the year )?(20\d{2})\b/))) {
    result = iso(Number(m[1]), 12, 31); // (production readiness R1-9: "by the end of 2027")
  } else if ((m = t.replace(/[.!?]+$/, '').trim().match(/^(?:(?:by|in|before|until|till|around|for|sometime in|some time in)\s+)?(20\d{2})(?:\s+or\s+(20\d{2}))?$/))) {
    // (Production readiness R1-9: a year said on its own at "By when?", "2030", "by 2027", "2029 or 2030": the end of that year, the
    // later one when two are said.)
    result = iso(Math.max(Number(m[1]), Number(m[2] ?? 0)), 12, 31);
  } else if ((m = t.match(/\b(?:by|in|before|until|till)\s+(20\d{2})\b(?!\s*(?:quid|pounds?|k\b|[£$€₦]))/))) {
    result = iso(Number(m[1]), 12, 31); // ("save 50k for a house by 2030")
  } else if (/\b(?:a|one) year from (?:now|today)\b|\bin a year'?s? time\b|\bthis time next year\b/.test(t)) {
    result = addMonthsTo(today, 12);
  } else if (/\b(?:end of |by the end of |before the end of )?this year\b/.test(t)) {
    result = iso(ty, 12, 31);
  } else {
    result = nearDate(t, today); // hardening C14: "by tomorrow", "by Friday", "by the 31st", "next month", "in a fortnight"
  }
  return result && result > today ? result : undefined;
}

// ---------------------------------------------------------------------------
// Goals in text
// ---------------------------------------------------------------------------

/**
 * A short goal name from the words given. Amounts are dropped, it is cut at a whole word
 * (never mid-number), and the user's own capitals are kept ("Abu Dhabi", "iPhone").
 * `original` is the text as typed, for the capitals when `raw` was already lower-cased.
 */
export function cleanGoalName(raw: string, original: string = raw): string | undefined {
  let n = raw.toLowerCase()
    .replace(new RegExp(`${MONEY_SOURCE}|(?:\\$|€)\\s*\\d[\\d,]*(?:\\.\\d+)?\\s*k?\\b`, 'gi'), ' ')
    .replace(/[^\p{L}\p{N}\s'&-]/gu, ' ').replace(/\s+/g, ' ').trim();
  n = n.replace(/^(?:it'?s |its |that'?s |for |a |an |my |the |our |some )+/, '');
  // (Terra round 4, H4: "for next Christmas", "this summer's holiday": when, never part of the name.)
  n = n.replace(/^(?:next|this|this coming|the next)\s+(?=(?:christmas|xmas|crimbo|summer|birthday|holiday)\b)/, '');
  // (Terra fix: "emergency fund" and "rainy day fund" are names in their own right: the "fund" stays.)
  if (!/^(?:emergency|rainy day) (?:fund|pot)$/.test(n)) n = n.replace(/\s+(?:goal|fund|pot|savings?)$/, '').trim();
  if (!/\p{L}/u.test(n) || n.length === 0) return undefined;
  if (['it', 'goal', 'goals', 'savings', 'saving', 'that', 'this'].includes(n)) return undefined;
  if (n.length > 30) {
    const cut = n.slice(0, 31);
    n = (cut.includes(' ') ? cut.slice(0, cut.lastIndexOf(' ')) : cut.slice(0, 30)).trim();
  }
  const words = n.split(' ').map((w) => {
    const typed = original.match(new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu'));
    return typed && /\p{Lu}/u.test(typed[0]) ? typed[0] : w;
  });
  const out = words.join(' ');
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/** Terra round 4 (H4): a pace said after an amount ("£40 every month", "40 quid monthly", "£25 a fortnight", "£10 every two weeks"). */
const PACE_WORDS = '(?:(?:a|per|every|each)\\s+(?:week|wk|month|fortnight)\\b|every\\s+(?:2|two)\\s+weeks\\b|(?:weekly|monthly|fortnightly|pcm|pw|p/m|p/w)\\b)';

/** Pulls name / target / date out of a goal phrase. Each part is undefined when not said. */
export function parseGoalPhrase(raw: string, today: IsoDay, original: string = raw): { name?: string; target?: Pence; targetDate?: IsoDay } {
  const t = normaliseText(raw);
  const out: { name?: string; target?: Pence; targetDate?: IsoDay } = {};
  // A target we cannot read whole ('£ 1 500', '£10-15k') is not set: it is asked for (FAIL-SAFE, task 8.6: never a smaller figure).
  const unclear = hasUnclearMoney(t);
  let target = unclear ? null : parseMoney(t);
  if (target === null && !unclear) {
    const m = t.match(new RegExp(`\\b(?:save|saving|aside|goal(?: of)?|target(?: of)?|need|want)\\s+(?:up\\s+)?(?:about |around |roughly )?(\\d{2,9}(?:\\.\\d{1,2})?)\\b${NOT_CUT}${NOT_AMOUNT_AFTER}`));
    if (m) target = Math.round(Number(m[1]) * 100);
  }
  // "£50 a week for a wedding" is how fast, not how much: leave the target to be asked.
  // (Terra round 4, H4: every way of saying a pace: "every month", "a month", "per month", "each month", "monthly", "a week", "every week",
  // "weekly", "a fortnight", "fortnightly", "every 2 weeks", "every two weeks", "pcm", "pw".)
  const perPeriod = new RegExp(`(?:${AMOUNT_TOKEN().source})\\s*${PACE_WORDS}|\\b(?:weekly|monthly|fortnightly)\\b|\\b(?:a|per|every|each) (?:week|month|fortnight)\\s+(?:${AMOUNT_TOKEN().source})`).test(t);
  if (target !== null && target > 0 && !perPeriod) out.target = target;
  // Terra round 3 (S5): "save £50 a month towards a holiday next summer": a pace and a date say the target too (the pace times the whole
  // months, or weeks, to that date), so it is offered rather than asked for. A pace with no date still asks how much, as before.
  const paceRead = perPeriod && !unclear ? t.match(new RegExp(`(${AMOUNT_TOKEN().source})\\s*${PACE_WORDS}`))
    ?? t.match(new RegExp(`\\b(?:a|per|every|each)\\s+(week|month|fortnight)\\s+(${AMOUNT_TOKEN().source})`)) : null;
  // ([amount, unit] whichever way round it was said; "monthly" / "pcm" -> month, "every 2 weeks" / "fortnightly" -> fortnight.)
  const pace = paceRead ? paceParts(paceRead) : null;
  // (Intent push, 20 Nov 2026: "in July" is when, never part of the name: "Dubai", not "Dubai in July".)
  const stop = '(?=\\s+(?:need|needs|i need|want|wants|costing|which|about|around|roughly|worth|by|before|until|till|in\\s+\\d|in\\s+(?:a|an|one|two|three|four|five|six)\\b|in\\s+(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|the summer|summer|spring|autumn|winter|easter)\\b|at christmas|on|from|next|this|for|that|and|so)\\b|$)';
  // "so I can go to Italy", "to go Italy", "so we can buy a car"
  {
    const lead = '\\b(?:so (?:that )?(?:i|we) can|so i could|in order to|to)\\s+';
    const purpose = t.match(new RegExp(`${lead}(?:go|travel|fly|head|get away)\\s+(?:to |on |for )?(?:a |an |my |the |our )?(.+?)${stop}`))
      ?? t.match(new RegExp(`${lead}(?:buy|get|afford|pay for|treat (?:myself|me|us) to)\\s+(?:a |an |my |the |our |some )?(.+?)${stop}`));
    const name = purpose ? cleanGoalName(purpose[1].replace(AMOUNT_TOKEN(), ' '), original) : undefined;
    if (name) out.name = name;
  }
  const nm = t.match(new RegExp(`\\b(?:for|towards?)\\s+(?:a |an |my |the |our |some )?(.+?)${stop}`));
  if (nm && !out.name) {
    const name = cleanGoalName(nm[1].replace(AMOUNT_TOKEN(), ' '), original);
    if (name) out.name = name;
  }
  // "goal: £800 holiday", "new pot £300 christmas": the words left over are the name.
  if (!out.name) {
    const bare = t.match(/^(?:new |start (?:a )?|set (?:a )?|set up (?:a )?|make (?:a )?|create (?:a )?|(?:please )?add (?:a |another )?(?:new )?)?(?:savings? )?(?:goal|pot|fund)\b:?\s*(.+)$/);
    if (bare) {
      // Terra fix (20 Nov 2026, T4#32): "set a goal: emergency fund 2000 by end of next year". The name is the words before the date
      // ("by…", "for June"), and a bare figure of two or more digits in it is the target (no other figure was read).
      const head = bare[1].split(/\s+(?:by|before|until|till|in \d|in (?:a|an|one|two|three|four|five|six)\b|next|this)\b/)[0];
      if (out.target === undefined && !perPeriod && !unclear) {
        const fig = head.match(/(?:^|\s)(\d{2,9}(?:\.\d{1,2})?)(?:\s?(?:quid|pounds?))?(?=\s|$)/);
        if (fig && (head.match(/\d+/g) ?? []).length === 1) out.target = Math.round(Number(fig[1]) * 100);
      }
      const words = head.replace(AMOUNT_TOKEN(), ' ').replace(SIGNS(), ' ').split(/\s+/)
        .filter((w) => w && !['for', 'of', 'to', 'a', 'an', 'my', 'the', 'by', 'in'].includes(w) && !MONTHS[w]);
      if (words.length >= 1 && words.length <= 3) {
        const name = cleanGoalName(words.join(' '), original);
        if (name) out.name = name;
      }
    }
  }
  // (Terra round 5, F3: "20 quid a fortnight" is how fast, never "in a fortnight": the pace's own words are no date.)
  const date = parseTargetDate(pace ? t.replace(pace[0], ' ') : t, today);
  if (date) out.targetDate = date;
  if (pace && date && out.target === undefined) {
    const each = parseMoney(pace[1]) ?? parseBareAmount(pace[1]);
    const times = paceTimes(pace[2], today, date);
    if (each && each > 0 && times >= 1) out.target = each * times;
  }
  return out;
}

/** [the pace as said, its figure, its unit] from a pace match, whichever way round it was said. */
function paceParts(paceRead: RegExpMatchArray): readonly [string, string, GoalPace['unit']] {
  const amountFirst = new RegExp(`^${AMOUNT_TOKEN().source}$`).test(paceRead[1].trim());
  const fig = amountFirst ? paceRead[1] : paceRead[2];
  const unit = (amountFirst ? paceRead[0].slice(paceRead[1].length) : paceRead[1]).trim();
  const u = /month|pcm/.test(unit) ? 'month' : /fortnight|2 weeks|two weeks/.test(unit) ? 'fortnight' : 'week';
  return [paceRead[0], fig, u] as const;
}

/** How many times a pace is paid from today to a date ("£25 a week" to a date 13 weeks off: 13). */
export function paceTimes(unit: GoalPace['unit'], today: IsoDay, date: IsoDay): number {
  const days = (Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000;
  return unit === 'month' ? Math.round(days / 30.44) : unit === 'fortnight' ? Math.floor(days / 14) : Math.floor(days / 7);
}

/** A goal's pace: how much each week, fortnight or month. */
export interface GoalPace { each: Pence; unit: 'week' | 'month' | 'fortnight' }

/** Terra round 5 (F3): how long a goal said only as a pace runs ("save 25 a week for festival tickets"), unless a date is said. */
export const PACE_DEFAULT_MONTHS = 3;

/**
 * Terra round 5 (F3): the pace in a goal sentence ("save 25 a week for festival tickets" -> £25 a week), or null (no pace, or a figure
 * that cannot be read whole).
 */
export function goalPaceOf(raw: string): GoalPace | null {
  const t = normaliseText(raw);
  if (hasUnclearMoney(t)) return null;
  const m = t.match(new RegExp(`(${AMOUNT_TOKEN().source})\\s*${PACE_WORDS}`)) ?? t.match(new RegExp(`\\b(?:a|per|every|each)\\s+(week|month|fortnight)\\s+(${AMOUNT_TOKEN().source})`));
  if (!m) return null;
  const [, fig, unit] = paceParts(m);
  const each = parseMoney(fig) ?? parseBareAmount(fig);
  return each && each > 0 ? { each, unit } : null;
}

/**
 * Terra round 5 (F3): a new pace for the goal being set up, said on its own: "make it 30 a week", "30 a week instead", "can we do 30 a
 * week", "actually 40 a month", "up it to 30 a week", "change it to £30 weekly". Null for anything else.
 */
export function goalPaceChange(raw: string): GoalPace | null {
  const t = normaliseText(raw).replace(/[?!.]+$/, '').trim()
    .replace(/^(?:(?:no|nah|ok|okay|actually|hmm|wait|oh|erm|um|sorry|so|right|yeah|yes|maybe)\s+)+/, '')
    .replace(/^(?:make it|make that|change it to|change that to|change to|can we do|could we do|can i do|could i do|let'?s do|lets do|i'?ll do|ill do|do|go for|up it to|drop it to|put it at|set it to|bump it to|i want to do|i'?d rather do|rather|how about|what about)\s+/, '')
    .replace(/\s+(?:instead|then|please|pls|actually|thanks|ta)$/, '');
  const pace = goalPaceOf(t);
  if (!pace) return null;
  return new RegExp(`^(?:£?\\d{1,6}(?:\\.\\d{1,2})?(?:\\s?(?:quid|pounds?))?|a tenner|a fiver)\\s*${PACE_WORDS}$|^(?:a|per|every|each)\\s+(?:week|month|fortnight)\\s+£?\\d{1,6}(?:\\.\\d{1,2})?$`).test(t) ? pace : null;
}

// ---------------------------------------------------------------------------
// Topics that are not intents: advice, "can I afford", other open questions
// ---------------------------------------------------------------------------

const ADVICE_RE = /\b(invest\w*|crypto\w*|bitcoin|btc|ethereum|loans?|credit cards?|mortgages?|pensions?|tax(?:es)?|isas?|stocks?|shares|etfs?|trading|forex|savings accounts?|interest rates?|remortgag\w*)\b/;

/**
 * Hardening A7 (LLM-7): a money-product question asked as advice ("should i pay off my overdraft or build savings first?", "is gold a good
 * buy right now", "which bank is best", "should i buy a house"). Both a framing word (should I, is it worth, a good buy, best,
 * recommend) and a product or debt word are needed, so "what's my overdraft" and "which card did I use most" are still questions about
 * their own money, answered as before.
 */
const ADVICE_TOPIC = /\b(?:overdraft|overdrawn|debts?|gold|silver|propert(?:y|ies)|houses?|home|flat|mortgages?|deposit|insurance|annuit\w*|premium bonds|savings|bank|banks|card|cards|account|accounts|car finance|finance|bnpl|klarna|clearpay|loans?|credit|pensions?|isas?|stocks?|shares|crypto\w*|bitcoin|invest\w*|pay (?:it |this |that |them |my |the )?(?:\w+ )?off|clear (?:it|my|the)|overpay\w*|remortgag\w*|switch(?:ing)? (?:bank|banks|account|energy|provider))\b/;
const ADVICE_FRAME = /\b(?:should i|shall i|should we|do i need to|would you|do you think|what would you|is it (?:better|worth|wise|smart|a good idea|a bad idea|a good time)|good idea|bad idea|best|worth (?:it|buying|getting)|good (?:buy|investment|time|deal|move)|bad (?:buy|investment|time)|recommend\w*|advise|advice)\b/;

/** Terra round 3 (S1, R#E4): "..., not advice about investing it": the words that say advice is NOT wanted are taken off before reading. */
function withoutNotAdvice(t: string): string {
  return t.replace(/\b(?:not|no|dont want|don't want|without|rather than|instead of) (?:\w+ ){0,3}(?:advice|recommendations?|tips)\b.*$/, ' ').trim();
}

export function isAdviceAsk(raw: string): boolean {
  const t = withoutNotAdvice(normaliseText(raw));
  return ADVICE_FRAME.test(t) && ADVICE_TOPIC.test(t) && !weeklySaveAsk(raw) && !saveOrSpendAsk(raw) && !RULE_OF_THUMB.test(t);
}

/**
 * Terra round 7 (brain/generalAsk.ts): "how many months of savings should i have for emergencies", "how much should i keep in savings for
 * a rainy day": a rule of thumb anyone may be told (the open answer), never a product to pick. Naming a product ("in an isa") stays advice.
 */
const RULE_OF_THUMB = /^(?:how much|how many (?:months?|weeks?)|what(?:'s| is|s)? (?:a )?(?:good|normal|sensible|decent) (?:amount|number))\b(?!.*\b(?:isas?|lisa|pensions?|stocks?|shares|(?<!emergency |rainy day )funds?|crypto\w*|bitcoin|invest\w*|premium bonds|bonds?|accounts?)\b).*\bshould (?:i|you|people|someone|we) (?:have|keep|hold|put (?:away|by|aside)|save|set aside)\b.*\b(?:emergenc\w*|rainy day|buffer|cushion|savings|saved)\b/;

/**
 * Terra round 3 (S1): "should i put it in savings or spend it", "save it or spend it?": choosing between keeping money by and spending it
 * is everyday guidance (guidanceTurn.ts), never a product to pick. "should i put my savings in an isa" names a product and stays advice.
 */
const SAVE_OR_SPEND = /\b(?:sav(?:e|ings?)|put (?:it |that |this |some )?(?:away|by|aside|in (?:my |the )?savings?)|keep (?:it|that|some))\b(?: (?:it|that|this|some))? or (?:just )?(?:spend|blow|use)\b|\b(?:spend|blow|use) (?:it|that|this|some)? ?or (?:sav(?:e|ings?)|put (?:it |that |some )?(?:away|by|aside|in (?:my |the )?savings?)|keep (?:it|that|some))\b/;
export function saveOrSpendAsk(raw: string): boolean {
  const t = normaliseText(raw ?? '');
  return SAVE_OR_SPEND.test(t) && !/\b(?:isas?|lisa|stocks?|shares|funds?|crypto\w*|bitcoin|invest\w*|premium bonds|pensions?|bonds?)\b/.test(t);
}

/** Terra round 3 (S1): investing, where any ask about acting on it is advice ("is bitcoin going up", "tell me about buying shares"). */
const INVESTING = /\b(?:invest\w*|crypto\w*|bitcoin|btc|ethereum|stocks?|shares|etfs?|index funds?|trading|forex|day trad\w*)\b/;
/** A definition asked for ("what's an isa", "what does apr mean"): general guidance, never advice (guidanceTurn.ts definitionReply). */
const DEFINITION_ASK = /^(?:(?:so|ok|okay|and|but|wait|um|erm|sorry|quick question)\s+)*(?:what(?:'s| is|s| are)|whats|wat(?:s| is)|wot(?:s| is)|define|explain|meaning of|what does|what do|tell me what)\b/;
const PICK_FRAME = /\b(?:which|what|who|where)\b(?: \w+){0,4} (?:should i|shall i|should we|would you|do you (?:recommend|suggest|rate|think)|is (?:the )?(?:best|better|cheapest|good)|are (?:the )?(?:best|better|cheapest|good)|to (?:get|pick|choose|open|go for|go with|use|buy|take out|switch to|move to))\b|\b(?:best|cheapest|recommend\w*|good (?:one|choice|option|pick))\b/;
/** Products a person picks between. A pick ("which isa should I get", "best savings account") is advice; "my pension" or "my loan" is their own money. */
const PRODUCTS = /\b(?:isas?|lisa|savings accounts?|accounts?|banks?|credit cards?|cards?|loans?|lenders?|mortgages?|pensions? (?:providers?|schemes?|funds?)|providers?|funds?|brokers?|platforms?|apps?|insurers?|insurance|energy (?:deals?|tariffs?|suppliers?)|tariffs?|premium bonds|bonds?)\b/;

/** Their own product ("which card did I use most", "what is my pension"): a question about their money, never a pick. */
const MY_PRODUCT = /\bmy (?:own |current |main |old |new )?(?:isas?|lisa|savings accounts?|savings|accounts?|banks?|credit cards?|cards?|loans?|lenders?|mortgages?|pensions?(?: \w+)?|providers?|funds?|insurance|tariffs?|energy \w+)\b/;

/** Taking out credit ("can i get a loan", "should i apply for a mortgage") and paying less tax ("how do i pay less tax"): advice. */
const BORROW_OR_TAX = /\b(?:can|could|should|shall|do i|would i|will i) (?:i )?(?:get|take out|apply for|have|qualify for|be approved for)\b.*\b(?:loans?|credit cards?|mortgages?|overdraft|car finance|finance|payday loans?)\b|\b(?:take out|taking out|apply for|applying for) (?:a |an |another )?(?:loan|credit card|mortgage|overdraft|payday loan)\b|\b(?:pay less|avoid|avoiding|reduce|reducing|cut|lower|save|save on|saving on|dodge|get out of paying) (?:my |the |any |on |some |much )?(?:income )?tax(?:es)?\b|\btax (?:planning|avoidance|loopholes?|dodge|efficient)\b/;

/**
 * Terra round 3 (S1): the can't-advise line was sent to plain questions that only NAMED a money product ("when will my next pension
 * payment arrive", "whats an isa", "how much should i put aside for tax", "when does my loan come in again"). Advice is only: a should-I or
 * is-it-worth about a product or a debt (isAdviceAsk), a pick between products ("which isa", "best savings account"), or acting on an
 * investment. A product word alone is a question about their own money (data), and "what is X" is a definition (guidance). Pure.
 */
export function needsAdvice(raw: string): boolean {
  const t = withoutNotAdvice(normaliseText(raw ?? ''));
  if (!t) return false;
  if (isAdviceAsk(raw)) return true;
  if (DEFINITION_ASK.test(t) && !PICK_FRAME.test(t) && !ADVICE_FRAME.test(t)) return false;
  if (PICK_FRAME.test(t) && PRODUCTS.test(t) && !MY_PRODUCT.test(t)) return true;
  if (BORROW_OR_TAX.test(t)) return true;
  return INVESTING.test(t) && !/^(?:how much|what) (?:have|did) i\b/.test(t);
}

/** Terra round 2 (R1): putting money by, in the words people use ("put away", "put aside", "set aside", "save"): saving, never investing. */
const SAVE_WORDS = /\b(?:save|saving|put (?:away|aside|by|back)|set (?:aside|away)|stash|put (?:in|into) (?:my |the )?(?:savings|it|that|the pot|pot)|squirrel away)\b/;
const PER_WEEK = /\b(?:a|each|every|per) (?:week|wk)\b|\bweekly\b|\bfor (?:that|it|this|the goal|this goal|that goal)\b/;
/**
 * Terra round 2 (R1): "how much do i need to put away each week for that", "how much should i put aside each week", "how much do i need to
 * save a week": asking the weekly amount a goal takes. No figure in it (a figure is a goal or a top-up of its own). Pure.
 */
export function weeklySaveAsk(raw: string): boolean {
  const t = normaliseText(raw ?? '').replace(/\?+$/, '').trim();
  if (!t || /\d/.test(t) || t.split(' ').length > 16) return false;
  if (/^(?:(?:so|ok|okay|and|but|right|wait)\s+)?how much (?:a|per|each) week(?: is (?:that|it))?$/.test(t)) return true;
  return /^(?:(?:so|ok|okay|and|but|right|wait)\s+)?(?:how much|what)\b/.test(t) && SAVE_WORDS.test(t) && PER_WEEK.test(t);
}

/** True when the text asks about investing, borrowing, tax and the like. Council tax and student loan bills are not advice. */
export function isAdviceRequest(raw: string): boolean {
  // (Review fix 4, L2: "this tax year" is a period, not a tax question.)
  const t = normaliseText(raw).replace(/\bcouncil tax\b/g, ' ').replace(/\bstudent loan\b/g, ' ').replace(/\btax years?\b/g, ' ');
  return ADVICE_RE.test(t) || isAdviceAsk(raw);
}

// "is £12 ok for lunch?", "would £40 be too much?": asking, never logging (task 4.1).
// (Production readiness R1-3: "ok to spend 40 on dinner", "alright to buy a £60 jacket", "got £50 for the weekend, is that enough" too.)
const AFFORD_RE = /\b(afford|can i (?:buy|get|spend|have|treat)|could i (?:buy|get|spend)|should i (?:buy|get|spend)|is it (?:ok|okay|alright|fine) to (?:buy|spend|get)|am i (?:ok|okay) to (?:buy|spend|get)|enough (?:for|to buy)|worth buying|(?:is|would|will) (?:that|it|this) (?:be )?enough)\b|^(?:(?:is it|its|it'?s|is|am i) )?(?:ok|okay|alright|fine|safe) (?:for (?:me|us) )?to (?:buy|spend|get)\b|^(?:is|are|would|will|does|do)\b.{0,30}\b(?:ok|okay|alright|fine|too much|too expensive|a lot|reasonable|worth it)\b/;
/**
 * Production readiness (R1-8): words of the question itself are never the item ("A £40 can i afford it is more than..."). A label is cut
 * at its first question word; with nothing left, the thing named before the amount is used ("dinner tonight is 40 quid" names dinner).
 */
const LABEL_QUESTION_WORD = /\b(?:can|could|should|would|will|do|does|am|is|are|how|what|afford|spend|enough)\b/;
const ITEM_BEFORE_AMOUNT = /^(?:(?:so|ok|okay|right|and|but|hmm|um) )*(?:the |a |an |my |some |our )?([a-z][a-z' -]{1,30}?) (?:(?:tonight|today|tomorrow|this weekend|at the weekend|next week) )?(?:is|was|costs|will be|would be|comes to|is about)\s*$/;
const TIME_WORD = /^(?:this|today|tonight|tomorrow|now|right|or|and|if|when|at|before|after|please)\b/;
const LABEL_END = '(?=\\s+(?:this|today|tonight|tomorrow|now|right|or|and|if|when|at|before|after|please)\\b|$)';

/** Words that only describe a card or a bank account ("my card ends", "sort code"): never an item to afford or find. */
const DETAIL_ITEM_WORDS = new Set([
  'my', 'the', 'a', 'an', 'card', 'cards', 'debit', 'credit', 'end', 'ends', 'ending', 'in', 'with', 'account', 'acc', 'acct', 'number',
  'no', 'sort', 'code', 'sortcode', 'nuban', 'iban', 'bank', 'details', 'detail', 'is', 'and', 'pin', 'long',
]);
/** A card or bank detail named in the message: "card ends 4821", "card ending in 4821", "sort code", "account number", "NUBAN". */
const DETAIL_PHRASE = /\b(?:card (?:ends?|ending|number|no)|sort ?code|account (?:number|no)|acc(?:ount)? no|nuban|iban|bank details)\b/;

/**
 * Run 7 tester (cosmetic): an afford "item" that is only card or account words ("my card ends"), or any item in a message naming a
 * card or bank detail ("…, my card ends 4821 and sort code 12 34 56"), is no item: the reply is about the amount alone and no find is
 * offered for it. SAFE DIRECTION: a plainer reply ("Can I afford £30") never names the person's card or account as a thing to buy.
 */
function detailsNotItem(t: string, label: string): boolean {
  if (DETAIL_PHRASE.test(t)) return true;
  return label.split(/\s+/).every((w) => DETAIL_ITEM_WORDS.has(w));
}

export type Topic =
  | { kind: 'advice' }
  | { kind: 'afford'; amount: Pence; label?: string }
  | { kind: 'open' };

/**
 * Hardening round 5 (rig R4-T1 SPEND-21): "trip to dubai in   weeks" came back from "a £1000 trip to Dubai in 3 weeks" (the figure taken
 * out, the time words left). A time phrase at the end ("in 3 weeks", "next month", "by March") and doubled spaces are taken off, and the
 * words keep the capitals they were typed with ("trip to Dubai"). Undefined when nothing is left.
 */
function affordLabelAsTyped(label: string, raw: string): string | undefined {
  const cut = label
    .replace(/\s+(?:in|within|over|for|by|before|after)\s+(?:\S+\s+){0,2}(?:days?|weeks?|wks?|months?|years?|fortnight)\s*$/, '')
    .replace(/\s+(?:in|within|for)\s*$/, '')
    .replace(/\s+(?:next|this)\s+(?:week|month|year|weekend)\s*$/, '')
    .replace(/\s{2,}/g, ' ').trim();
  if (!cut || LABEL_STOP.has(cut)) return undefined;
  const words = cut.split(' ').map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const typed = String(raw ?? '').match(new RegExp(`\\b${words.join('\\s+')}\\b`, 'i'))?.[0];
  return typed ? typed.replace(/\s+/g, ' ') : cut;
}

/** What a low-confidence message is really about, so the router never needs the LLM to guess. */
export function detectTopic(raw: string): Topic | null {
  // (Terra round 3, S1: needsAdvice, not isAdviceRequest: a product named in a plain question is no advice.)
  if (needsAdvice(raw)) return { kind: 'advice' };
  const t = normaliseText(raw);
  // An amount that cannot be taken as typed ('£10-15', 'tickets £40 each') is no afford figure (task 8.6): the question is answered as an
  // open one. A price each with one count, or two amounts ('3 at £5 each', 'a £2 coffee and a £3 cake'), is asked about as its total.
  const unsure = readAmount(t);
  const amount = unsure && (unsure.unclear || unsure.ask) ? null : (unsure?.offer?.[0] ?? parseMoney(t) ?? amountOf(t));
  if (AFFORD_RE.test(t) && amount !== null) {
    let label: string | undefined;
    const after = t.slice(t.search(AMOUNT_TOKEN()) >= 0 ? t.search(AMOUNT_TOKEN()) : 0)
      .replace(AMOUNT_TOKEN(), ' ').replace(/^[\s£₦]+/, '').replace(/^(?:be |a |is )?(?:ok|okay|alright|fine|too much|too expensive|a lot|reasonable|worth it)\b\s*/, '');
    const m = after.match(new RegExp(`^(?:on |for )?(?:a |an |the |some )?([a-z][a-z' -]{1,30}?)${LABEL_END}`));
    if (m && !LABEL_STOP.has(m[1].trim()) && !TIME_WORD.test(m[1].trim())) label = m[1].trim();
    if (label && LABEL_QUESTION_WORD.test(label)) {
      const cut = label.slice(0, label.search(LABEL_QUESTION_WORD)).trim();
      label = cut && !LABEL_STOP.has(cut) && !TIME_WORD.test(cut) ? cut : undefined;
    }
    if (!label) {
      const before = t.search(AMOUNT_TOKEN()) > 0 ? t.slice(0, t.search(AMOUNT_TOKEN())).replace(/[£₦$€]\s*$/, '').trim() : '';
      const n = ITEM_BEFORE_AMOUNT.exec(before);
      if (n && !LABEL_STOP.has(n[1].trim()) && !LABEL_QUESTION_WORD.test(n[1]) && !/^(?:i|we|it|that|this|there|you)\b/.test(n[1])) label = n[1].trim();
    }
    if (!label) {
      const b = t.match(/afford\s+(?:a |an |the |some |to buy |to get )?([a-z][a-z' -]{1,30}?)\s+(?:for|at|costing|that costs|which costs)\b/);
      if (b && !LABEL_STOP.has(b[1].trim())) label = b[1].trim();
    }
    if (label && detailsNotItem(t, label)) label = undefined;
    if (label) label = affordLabelAsTyped(label, raw);
    return { kind: 'afford', amount, ...(label ? { label } : {}) };
  }
  if (isOpenQuestion(raw)) return { kind: 'open' };
  return null;
}

// ---------------------------------------------------------------------------
// The parser
// ---------------------------------------------------------------------------

/** Known-bugs fix (20 Nov 2026): a place savings go, by name ("savings", "my ISA", "the rainy day fund"). */
const SAVINGS_PLACE = '(?:savings?(?: account| pot)?|saver|(?:lifetime |cash |stocks and shares )?isa|lisa|rainy day(?: fund| pot)?|emergency (?:fund|pot)|piggy bank|pot|goal|fund|premium bonds)\\b';

export interface RulesContext {
  pendingQuestion?: Question; flow?: FlowState; today: IsoDay;
  /** Stash's last message (sent a moment ago) ended in a question that no question or flow object is waiting on: a short reply with a number is its answer, not a spend. */
  justAsked?: boolean;
}

/**
 * `notSpend`: the text has an amount in it that is NOT a spend (a bill, money in, a plan...): nothing is logged and the router says why.
 * `specific`: the alternatives are real readings of the text (a lone amount, "daily"), not guesses: with no model they are still offered.
 */
type Res = IntentResult & { alternatives?: Intent[]; notSpend?: { kind: NotSpendKind; amount?: Pence }; specific?: true; /** an amount the rules will not log and no model may read: the router sends the not-sure line */ unsure?: true };

function res(intent: Intent, confidence: number, alternatives?: Intent[], specific?: true): Res {
  return { intent, confidence, source: 'rules', ...(alternatives && alternatives.length ? { alternatives } : {}), ...(specific ? { specific } : {}) };
}

/** An amount that is not a spend: unknown, so nothing acts on it, with the reason for the reply. */
/** Hardening C15: a wish or a plan, said BEFORE the amount ("I want a new phone, around £600", "thinking of buying a bike for £300"). */
const WISH = /\b(?:i want|i wanna|want a|want an|want to (?:buy|get)|i'?d like|i would like|thinking (?:of|about)|might (?:get|buy|grab)|may (?:get|buy)|planning (?:to|on)|plan to (?:buy|get)|considering|tempted to|hoping to (?:buy|get)|looking (?:at|to) (?:buy|get)|wish(?:ing)? i could)\b/;
const PAST_SPEND = /\b(?:spent|bought|paid|ordered|grabbed|treated myself|got|had)\b/;
/** Hardening C15: money the speaker sent to someone ("I sent Jay £20 for dinner", "transferred £20 to Jay", "gave Jay 20"). */
const SENT_TO = /^(?:i |i've |ive |just |i just )?(?:sent|transferred|gave|lent|bank transferred|paypal(?:l?ed)?|venmo(?:ed)?)\b(?!.*\b(?:savings?|isa|pot|goal|account|my (?:other|own))\b)/;
/** Hardening C17: "Jay paid 10": a person paying (back), never the speaker's spend. Only a capitalised one-word name, the whole text. */
const SOMEONE_PAID = /^([A-Z][a-z'-]{1,20}) (?:paid|sent|gave|transferred|repaid)(?: me)?(?: back)? [£₦$€]?\d[\d,]*(?:\.\d{1,2})?(?:p| quid| pounds?)?$/;
/** Hardening C17: "got £10 from Jay" as the whole text. */
const GOT_FROM_PERSON = /^got [£₦$€]?\d[\d,]*(?:\.\d{1,2})?(?:p| quid| pounds?)? (?:back )?from [a-z][a-z'-]{1,20}$/;
/** Day-to-day things that are bought, so "Uber paid £20" or "Lunch paid £12" is never a person. */
const NOT_A_PERSON = /^(?:lunch|breakfast|dinner|tea|coffee|petrol|fuel|rent|uber|bolt|taxi|card|tesco|asda|aldi|lidl|amazon|netflix|spotify|it|that|this|he|she|they|we|mum|dad)$/i;

/** Hardening C17: "Jay paid 10" (no "me" or "back"): the name and the amount, for the router's question. */
export function someonePaid(raw: string): { name: string; amount: Pence } | null {
  const m = SOMEONE_PAID.exec(String(raw ?? '').trim().replace(/[.!]+$/, ''));
  if (!m || NOT_A_PERSON.test(m[1]) || /\b(?:me|back)\b/i.test(m[0])) return null;
  const t = normaliseText(raw);
  const amount = amountOf(t) ?? parseBareAmount(t.replace(/^.*\s/, ''));
  return amount === null ? null : { name: m[1], amount };
}

/**
 * Fix round 4 (item 10): someone else is the one who spent or paid: "my mate spent £50 on drinks", "jay paid £30 for dinner", "dinner
 * was £60 but jay paid for it", "mum bought me a £20 top". The payer is "my <someone>", a word for a person, or one name-shaped word that
 * is no filler and no shop; never I or we.
 */
const NOT_A_PAYER = new Set(['i', 'ive', "i've", 'id', "i'd", 'we', 'weve', "we've", 'just', 'also', 'finally', 'already', 'then', 'and', 'so', 'ok', 'okay',
  'today', 'yesterday', 'tonight', 'lol', 'literally', 'actually', 'totally', 'only', 'still', 'oh', 'ah', 'ugh', 'omg', 'me', 'u', 'you', 'who',
  'never', 'nearly', 'almost', 'ngl', 'honestly', 'tbh', 'think', 'probably', 'basically', 'prob', 'reckon', 'apparently', 'it', 'that', 'this',
  'which', 'what', 'have', 'had', 'has', 'not', 'didnt', "didn't", 'havent', "haven't", 'should', 'shouldnt', "shouldn't", 'would', 'could', 'might',
  "we'd", 'wed', 'im', "i'm", 'am', 'was', 'were', 'been', 'being', 'is', 'are', 'got', 'get', 'gets', 'getting', 'oops', 'whoops', 'welp', 'well',
  'hmm', 'hm', 'erm', 'um', 'yeah', 'yep', 'yes', 'nah', 'no', 'damn', 'bruh', 'wow', 'haha', 'lmao', 'jeez', 'gosh', 'right', 'again', 'once',
  'twice', 'first', 'later', 'earlier', 'now', 'all', 'both', 'cash', 'card', 'online', 'contactless', 'apple', 'already']);
const PAYER = "(?:my\\s+[a-z']+|[a-z][a-z'-]{1,20})";
const SOMEONE_ELSE_RE = new RegExp(`^${PAYER}\\s+(?:just\\s+|also\\s+)?(?:paid|spent|bought|treated|got|covered)\\b`);
const BUT_PAID_RE = new RegExp(`\\b(?:but|and)\\s+(${PAYER})\\s+(?:paid|got|covered|treated)(?:\\s+(?:for\\s+)?(?:it|that|this|them|me|us|everything|the lot|the bill))?(?:\\s+(?:lol|tho|though|thankfully))?$`);
/** "saw a £40 jumper I liked", "looking at a £300 phone": only seen, nothing bought. */
const LOOKED_RE = /^(?:i\s+|just\s+)*(?:saw|seen|spotted|looked at|looking at|eyeing(?: up)?|eyed up|browsing)\b/;
function payerWord(w: string): boolean {
  const first = w.replace(/^my\s+/, '');
  // (Fix round 5: "mum got me a £30 jumper", "dad bought me lunch": a relation is a payer, though "mum" alone is no person for other readers.)
  return /^my\s/.test(w) || RELATION.test(first) || (!NOT_A_PAYER.has(first) && !NOT_A_PERSON.test(first) && !/ly$/.test(first));
}

/** Hardening C15 / C17: the not-spend reading of words alone (null: read as before; 'unsure': ask). `raw` keeps the capitals. */
function notSpendWords(t: string, raw: string): NotSpendKind | 'unsure' | null {
  // (Saving and goal words are the goal reader's: "I want to save £500 for Italy" starts a goal, below.)
  if (/\b(?:save|saving|savings|goal|pot|fund|put aside|set aside|put away|stash away|need|needs)\b/.test(t)) return null;
  const at = t.search(/[£₦$€]?\d/);
  const wish = WISH.exec(t);
  if (wish && at >= 0 && wish.index < at && !PAST_SPEND.test(t)) return 'plan';
  if (INVOICE_SENT.test(t)) return 'money_in'; // known-bugs fix: an invoice sent is money coming in, not money sent to someone
  if (SENT_TO.test(t)) return 'owed';
  if (GOT_FROM_PERSON.test(t)) return 'money_in';
  const paid = SOMEONE_PAID.exec(String(raw ?? '').trim().replace(/[.!]+$/, ''));
  if (paid && !NOT_A_PERSON.test(paid[1])) return /\b(?:me|back)\b/.test(t) ? 'money_in' : 'unsure';
  // Fix round 4 (item 10): someone else paid, or it was only seen (never "I paid Jay's £30", never "paid me back": money in, above).
  // (Only where nothing else reads it: "Jo paid £12 for my lunch" is money between them, otherDoer's 'owed' line.)
  if (!/\b(?:me back|paid me|owe|owes|split)\b/.test(t) && otherDoer(t) === null) {
    const who = SOMEONE_ELSE_RE.exec(t);
    if (who && payerWord(t.slice(0, who[0].search(/\s+(?:just\s+|also\s+)?(?:paid|spent|bought|treated|got|covered)\b/)))) return 'someone_else';
    const but = BUT_PAID_RE.exec(t);
    if (but && payerWord(but[1])) return 'someone_else';
  }
  if (LOOKED_RE.test(t) && !PAST_SPEND.test(t.replace(LOOKED_RE, ''))) return 'looked';
  return null;
}

function notSpendRes(kind: NotSpendKind, amount?: Pence): Res {
  return { intent: { type: 'unknown' }, confidence: 0.3, source: 'rules', notSpend: { kind, ...(amount !== undefined ? { amount } : {}) } };
}

const PAUSE_RE = /^(?:stop|pause|unsubscribe|mute|quit|opt out|stop it)(?:\s+(?:it|all|messages?|texts?|texting|texting me|messaging|messaging me|everything|please|now|for now|the messages|the texts))*$|^(?:stop|leave me alone|stop messaging me|stop texting me)$/;
// (Production readiness R1-6: the everyday ways too: "turn it back on", "unpause me", "text me again", "resume the texts", "come back".)
const RESUME_RE = /^(?:resume|start|unpause|restart|start again|start up again|unmute|turn me back on|carry on|unstop|start messages?|resume messages?|un pause)$|^(?:(?:please|pls|ok|okay|can you|could you) )?(?:resume|unpause|un pause|unmute|restart|start)(?: (?:me|it|stash|(?:the |my )?(?:texts|messages|messaging|texting)))?(?: (?:again|now|please|pls))*$|^(?:(?:please|pls|ok|okay|can you|could you) )?(?:turn|switch|put) (?:(?:it|me|stash|(?:the |my )?(?:texts|messages)) )?(?:back )?on(?: again)?(?: (?:please|pls|now))?$|^(?:(?:please|pls|ok|okay|can you|could you) )?(?:back on|text me again|message me again|start (?:texting|messaging) (?:me )?again|come back|you can (?:text|message) me again)(?: (?:please|pls|now))?$/;
/**
 * Fix round 3 (C2, H3): the yes and no words, ONE list. Every handler's yes or no comes from answerOf below (parseRules' confirm and decline,
 * yesNoOf), and the router's stale-answer check (router.ts bareAnswer) reads the same function, so a yes a handler would take can never
 * slip past the "Stash has sent something since" check.
 */
export const YES_WORDS = ['yes', 'y', 'yeah', 'yea', 'yep', 'yup', 'ya', 'yh', 'yeh', 'ye', 'yee', 'yas', 'yass', 'yess', 'yesss', 'aye', 'sure', 'ok', 'okay', 'okey',
  'k', 'kk', 'yes please', 'yes pls', 'yes plz', 'do it', 'go ahead', 'go on', 'go on then', 'go for it', 'confirm', 'confirmed', 'sounds good', "that's right",
  'thats right', "that's correct", 'thats correct', 'correct', 'right', 'absolutely', 'definitely', 'of course', 'ofc', 'fine', 'alright', 'all right', 'agreed',
  'start it', 'yes start it', 'yes start', "let's do it", 'lets do it', "let's go", 'lets go', 'please do', 'yes i do', 'i do', 'yeah sure', 'sure thing',
  'that works', 'works for me', 'perfect', 'send it', 'yes send it', 'save it', 'yes it is', 'it is', 'certainly', 'deffo', 'defo', 'totally', 'indeed',
  'yup yup', 'yes yes'];
export const NO_WORDS = ['no', 'n', 'nope', 'nah', 'naw', 'no thanks', 'no thank you', 'cancel', 'never mind', 'nevermind', 'dont', "don't", 'do not', 'not now',
  'keep it', 'leave it', 'nope thanks', 'no way', 'not really', "i'm good", 'im good', 'no ta', 'nah thanks', 'no cheers'];
const wordsRe = (list: readonly string[]): RegExp => new RegExp(`^(?:${list.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "'?")).join('|')})$`);
// (Review fix 4 sweep, conversation: "yes do it", "ok, go ahead", "sure save it": a yes word and a go-ahead said together are a yes.)
const YES_RE = new RegExp(`${wordsRe(YES_WORDS).source}|^(?:yes|yeah|yep|ok|okay|sure),? (?:do it|go ahead|go for it|save it|start it|please do)$`);
const NO_RE = wordsRe(NO_WORDS);
const GREETING_RE = /^(?:hi|hello|hey|hiya|yo|hey there|hi there|hello there|good (?:morning|afternoon|evening)|morning|evening|afternoon|sup|howdy|heya|how are (?:you|u))(?: stash)?$/;
/** "hi", "good morning", "hey stash": the whole text is a greeting (already normalised). */
export function isGreeting(normalised: string): boolean { return GREETING_RE.test(normalised); }
const THANKS_RE = /^(?:thanks|thank you|thx|ta|cheers|ta very much|many thanks|brilliant|great|perfect|nice|cool|lovely|awesome|amazing|good|sweet|got it|noted|cheers stash|great thanks|nice one|legend|love it)(?: stash| so much| a lot| very much| mate| a lot stash)?$/;
// (Owner phone test, 17 Nov 2026: "what else can u help with", "what can you help me with", "how can you help".)
const HELP_RE = /^(?:help|info|information|menu|commands|options|what can you do|what do you do|how does this work|how do i use this|how do you work|what are you|who are you|what is this|instructions|what (?:else )?can (?:you|u) (?:do|help(?: me)?(?: with)?)(?: for me)?|how (?:else )?can (?:you|u) help(?: me)?|what (?:else )?do (?:you|u) do|what are (?:you|u) for|what (?:are|r) (?:you|u) able to do)$|^help\b/;
const NUMBER_RE = /^(?:option |number |no\.? |#|choice |the )?([1-9])(?:[.)])?(?: one)?(?: please| pls| plz| thanks| ta| then| mate)?$/;
const NUMBER_WORD_RE = /^(one|two|three|four|first|second|third|fourth)$/;
/** Fix round 3 (C2): "the first one", "option one", "number two please", "1st". */
const PICK_RE = /^(?:the |option |number |choice )?(one|two|three|four|first|second|third|fourth|1st|2nd|3rd|4th)(?: one| option)?(?: please| pls| plz| thanks| ta| then)?$/;
const PICK_KEY: Record<string, string> = { ...{ one: '1', two: '2', three: '3', four: '4', first: '1', second: '2', third: '3', fourth: '4' }, '1st': '1', '2nd': '2', '3rd': '3', '4th': '4' };
/** Words that may follow a yes and keep it a plain yes: "yeah go on", "yes go for it", "yep send it", "yes that's right", "yes undo it". */
const YES_TAIL = new Set(['please', 'pls', 'plz', 'thanks', 'thank', 'you', 'ta', 'cheers', 'mate', 'x', 'xx', 'go', 'on', 'ahead', 'for', 'it', 'do', 'send', 'save',
  'start', 'split', 'undo', 'remove', 'delete', 'forget', 'log', 'add', 'keep', 'that', "that's", 'thats', 'is', "it's", 'its', 'right', 'fine', 'works', 'sounds',
  'good', 'great', 'correct', 'perfect', 'i', 'all', 'everything', 'them', 'this', 'one', 'then', 'sure', 'definitely', 'absolutely', 'ok', 'okay', 'yes', 'yeah',
  'yep', 'yup', 'lovely', 'cool', 'agreed', 'course', 'of', 'deal', 'done', 'now', 'lol', 'haha', 'mhm', 'innit', 'let', "let's", 'lets', 'ya', 'yh']);
/** Words that may follow a no and keep it a plain no: "nah leave it", "no thanks mate", "no i don't". */
const NO_TAIL = new Set(['please', 'pls', 'thanks', 'thank', 'you', 'ta', 'cheers', 'mate', 'x', 'not', 'now', 'right', 'leave', 'it', 'keep', "don't", 'dont', 'do',
  'cancel', 'that', "that's", 'thats', 'fine', 'good', "i'm", 'im', 'i', 'way', 'really', 'no', 'nope', 'nah', 'all', 'forget', 'never', 'mind', 'lol', 'ok', 'okay']);

export type BareAnswer = { type: 'confirm' } | { type: 'decline' } | { type: 'option'; key: string };

/**
 * Fix round 3 (C2, H3): THE reader of a bare answer: a yes, a no or an option number, alone or with words that only agree ("yeah go on",
 * "yep send it", "1 please", "the first one", "nah leave it"). Null for anything that says more (a figure, a name, a question, a "but").
 * parseRules' confirm, decline and numbered answers come from here; so does router.ts bareAnswer, the stale-answer check.
 */
export function answerOf(raw: string): BareAnswer | null {
  const base = normaliseText(String(raw ?? '')).replace(/[.!]+$/, '').trim();
  if (!base || /\?/.test(String(raw ?? ''))) return null;
  for (const t of new Set([base, stripFiller(base)])) {
    const num = t.match(NUMBER_RE);
    if (num) return { type: 'option', key: num[1] };
    const pick = PICK_RE.exec(t);
    if (pick) return { type: 'option', key: PICK_KEY[pick[1]] };
    if (YES_RE.test(t)) return { type: 'confirm' };
    if (NO_RE.test(t)) return { type: 'decline' };
    const words = t.split(' ').filter(Boolean);
    if (words.length > 7) continue;
    for (let k = Math.min(3, words.length - 1); k >= 1; k--) {
      const head = words.slice(0, k).join(' ');
      const rest = words.slice(k);
      if (YES_RE.test(head) && rest.every((w) => YES_TAIL.has(w))) return { type: 'confirm' };
      if (NO_RE.test(head) && rest.every((w) => NO_TAIL.has(w))) return { type: 'decline' };
    }
  }
  return null;
}
const NUMBER_WORD_KEY: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', first: '1', second: '2', third: '3', fourth: '4' };

// (Fix round 3: "wasted", "blew", "dropped £X" and the misspellings "spnt", "spet", "payed" are spending words too.)
const SPEND_VERB = /\b(spent|spend|paid|pay|bought|buy|cost|costs|got|grabbed|picked up|had|treated|splashed|wasted|blew|spnt|spet|payed|dropped(?= (?:about |like )?[£₦$€]?\d))\b/;

// ---------------------------------------------------------------------------
// What counts as a spend (task 4.1). A sentence with an amount in it is a spend only when it says the person spent it: money in,
// a bill they are describing, a debt, a plan and a day that is not today are not. Each rule matches a MEANING ("is my rent",
// "went up to", "owes me"), not one sentence.
// FAIL-SAFE (a user's sentence): when it might not be a spend it logs NOTHING and gets one short line (copy/replies.ts notASpend).
// Nothing is dropped quietly, and no amount is ever invented or changed.
// ---------------------------------------------------------------------------

/** Money coming in: pay, a bonus, a refund, "mum sent me", "got £15 back from Amazon". Held out of spending (money in is never a spend). */
const MONEY_IN = /\b(?:got paid|get paid|gets paid|paid me|pays me|paying me|pay ?day|salary|wages?|bonus|received|earned|gave me|sent me|transferred me|refund(?:ed)?|cash ?back|reimburse\w*|money back|pocket money|earn(?:s|ed|ing)?|i'?m paid|i am paid|my (?:pay|income|allowance|stipend|pension|benefits?|earnings|commission)|back from)\b|\bgot\b.{0,30}\bback\b|\bgave\b.{0,15}\bback\b/;
/**
 * Task 8.6: money that came from selling, winning, finding or returning something ("sold my bike for £100", "won £50", "found £10",
 * "made £40 in tips", "got sent £20", "took the shoes back, got £60"). Each is read by meaning and NOT when the speaker's own doing word
 * owns the amount ("sold my bike and spent £20 on lunch" logs the £20). Rework round 1: "spent £5 in tips", "found a £15 top in the sale",
 * "made a £20 donation" are spends (a tip, an item's price, a payment): "in tips" needs a getting word, "found" needs a note or a place,
 * "won/made" need the amount straight after them.
 */
const MONEY_IN_86 = perCurrency((MONEY_SOURCE) => new RegExp(
  // (fixer follow-up: "they sold me a £30 ticket" is money out, and "got sent a £60 fine" / "was sent a bill" is a thing, not money)
  "\\b(?:sold|flogged|pawned)\\b(?!\\s+(?:out|me|us)\\b)|\\b(?:winnings|prize money|inherit\\w*|bursary|scholarship)\\b|\\b(?:got|get|gets|was|were|been)\\s+sent\\b(?!\\s+(?:a|an|the|my|another|some)\\b)"
  + "|\\b(?:made|earned|got|took home|received)\\b.{0,25}\\bin tips\\b"
  + "|\\b(?:venmoed|paypall?ed|revoluted|e-?transferred) me\\b"
  + `|\\b(?:won|made|raised|inherited)\\s+(?:(?:about|around|another|an extra|me|us)\\s+)?(?:${MONEY_SOURCE})`
  + `|\\bfound\\s+(?:(?:a|an|another|about|around)\\s+)?(?:${MONEY_SOURCE})(?=\\s*$|[.,!]|\\s+(?:note|coin|on the (?:floor|street|ground|pavement|bus|train)|in (?:my|a|an|the|his|her|an old) (?:pocket|coat|jacket|jeans|bag|wallet|purse|drawer)|down (?:the|a|my) |lying|today|yesterday|earlier|this morning)\\b)`
  + "|\\bwon\\b(?!').{0,30}\\b(?:prize|raffle|bet|lottery|lotto|competition|scratch ?card|bingo|quiz)\\b"
  // "took the shoes back, got £60": something returned and money got for it ("took the train back, £12" stays a spend).
  + `|\\b(?:took|brought|sent|returned|taken)\\b.{0,30}\\bback\\b.{0,15}\\bgot\\s+(?:${MONEY_SOURCE})`,
));
/**
 * "got £20 from mum", "got £100 for my old phone": money received. ("got a coffee £3", "got lunch for £8" and "got £20 for petrol" are
 * spends: only an amount straight after "got", then "from" / "for my..." / "as a gift", counts.)
 */
const GOT_FROM = perCurrency((MONEY_SOURCE) => new RegExp(`\\bgot\\s+(?:${MONEY_SOURCE})\\s+from\\b`));
// Rework round 2: "got £X for my …" is money in only for an occasion or a thing sold ("for my birthday", "for my old phone", "for my bike").
// "got £8 for my lunch", "got £30 for my mum's present" could be a spend: GOT_FOR_UNSURE asks (the not-sure line), never the money-in line.
// Fixer: the occasion or the thing must END the phrase. "got £30 for my phone bill", "got £45 for my watch strap", "got £30 for my christmas
// shopping", "got £20 for her birthday present" are things paid for, so they ask. Only filler may follow ("today", "lol"), a person after an
// occasion ("for my birthday from nan"), or a selling site after a thing ("for my bike on ebay"). An occasion is "my" only ("got £20 for her
// birthday" may be a present bought); a thing is "my" or "our". FAIL-SAFE (a user's sentence): anything else after the word is not money
// in; GOT_FOR_UNSURE asks, so real money out is never told it was not counted.
const GOT_FOR_TAIL = "(?:\\s+(?:today|tonight|yesterday|earlier|finally|at last|this (?:morning|afternoon|evening|week)|last (?:night|week)|lol|haha+|lmao|yay|woo+|x+|innit|please|pls|thanks|ta|mate|stash))*$";
const GOT_FOR_PERSON = "from (?:(?:my|our|the) )?(?:mum|mom|mam|mummy|dad|daddy|parents|nan|nana|nanna|gran|granny|grandma|grandad|grandpa|grandparents|aunt|auntie|aunty|uncle|cousin|brother|sister|bro|sis|family|godmother|godfather|godparents|boyfriend|girlfriend|partner|husband|wife|friends?|mates?|boss|work)";
const GOT_FOR_SITE = "(?:on|at|from|to|through) (?:ebay|vinted|depop|gumtree|cex|(?:facebook |fb )?marketplace)";
const GOT_FOR_MINE = perCurrency((MONEY_SOURCE) => new RegExp(`\\bgot\\s+(?:${MONEY_SOURCE})\\s+(?:`
  + `for my (?:\\d+(?:st|nd|rd|th) )?(?:birthday|bday|b'?day|christmas|xmas|eid|graduation|anniversary)(?: ${GOT_FOR_PERSON})?`
  + `|for (?:my|our) (?:(?:old|used|second-?hand) )?(?:bike|phone|iphone|car|laptop|ps\\d|xbox|console|camera|guitar|tv|sofa|bed|desk|watch|ipad|tablet|trainers|clothes)(?: ${GOT_FOR_SITE})?`
  + `|as a (?:gift|present)(?: ${GOT_FOR_PERSON})?)${GOT_FOR_TAIL}`));
const GOT_FOR_UNSURE = perCurrency((MONEY_SOURCE) => new RegExp(`\\bgot\\s+(?:${MONEY_SOURCE})\\s+for (?:my|our|his|her) `));
/**
 * "£50 back", "£1,800 landed", "it went into my account": money coming back or in, unless the sentence also says the person paid.
 * (Rework round 1: "landed at Heathrow", "returned to work", "came in on the train" are about a trip, not money: the money must be what lands.)
 */
const BACK_IN = perCurrency((MONEY_SOURCE) => new RegExp(`(?:${MONEY_SOURCE})\\s+(?:back|(?:has\\s+|just\\s+)?(?:came in|come in|landed|arrived|cleared))\\b|\\b(?:landed|went|came|arrived|cleared) (?:in|into) my (?:account|bank)\\b|\\bhit my (?:account|bank)\\b`));
/** Doing words that say the person paid: then "back" or "returned" is about a debt or a trip, not money in ("paid £20 back to Sam"). */
const STRONG_SPEND = /\b(?:spent|spend|spending|paid|pay|paying|repaid|repay|bought|buy|cost me|ordered|grabbed|treated|splashed|gave|give|sent|send|lent|owe|owed)\b/;
/** Money between people: owed, lent, borrowed, paid back to someone. Neither the person's income nor their spending until they say so. */
const OWED = /\b(?:owes? me|owed me|i owe|owe|lent|lend(?:ing)?|loaned?|borrow(?:ed|ing)?|iou)\b|\b(?:paid|pay|paying|repaid|repay)\b.{0,20}\bback\b/;
/** The speaker's own doing word owns the amount: "spent £20", "and paid £30", "I bought a £5 coffee" (never "Jo paid £12"). */
const SPEAKER_OWNS = /(?:^|\b(?:i|we|i've|ive|we've|just|also|then|and|already|so|but|i also|i just|finally)\s+)(?:spent|paid|bought|cost me|ordered|grabbed|splashed|dropped|blew|wasted|spnt|payed)\s+(?:out\s+)?(?:(?:a|an|the|some|my|another|about|around|roughly|only|just|like)\s+)*$/;
/**
 * Someone else moved the money (task 8.6): "Sam sent £15 for the pizza", "my mum paid £20", "he bought the drinks, £30". The doer is the
 * first word of the sentence (after "my/the..."), or of a part after "and/but/then/so", or he/she/they anywhere; it is never the speaker
 * ("I", "we", "just", "already"...). Sending or giving is money in. Paying or buying is money between people ONLY when the doer is a
 * person (a family or friend word, he/she/they) or the sentence says it was for the speaker ("Jo paid £12 for my lunch"): rework round 1,
 * "lunch paid £12", "card paid £30 for petrol", "uber paid £20" are the speaker's spends. A sentence where the speaker also paid ("me and
 * Sam paid £30", "he paid for drinks and I paid £20 for food") is the speaker's. FAIL-SAFE: unsure who paid means it is read as a spend
 * (money out is counted), never dropped with a line.
 */
const OTHER_DOER = /(?:^|\b(?:and|but|then|so|because|cos|coz)\s+)(?:(?:my|our|his|her|their|the)\s+)?([a-z][a-z']*)\s+(?:(?:just|already|also|kindly|finally|then)\s+)?(sent|transferred|e-?transferred|venmoed|paypall?ed|gave|paid|bought|covered|chipped in|treated)\b|\b(he|she|they)\s+(?:(?:just|already|also|kindly)\s+)?(sent|transferred|gave|paid|bought|covered|chipped in|treated)\b/;
const SPEAKER = new Set(['i', 'we', "i've", 'ive', "we've", 'weve', "i'd", 'id', "i'm", 'im', 'just', 'already', 'also', 'finally', 'then', 'and', 'so', 'only',
  'actually', 'literally', 'have', 'had', 'today', 'earlier', 'yesterday', 'you', 'u', 'ok', 'okay', 'oh', 'lol', 'never', 'not', 'still', 'once', 'twice',
  'it', 'that', 'this', 'which', 'who', 'what', 'when', 'well', 'yeah', 'yes', 'no', 'me']);
/** Words for a person who is not the speaker. */
const PERSON = new Set(['mum', 'mom', 'mam', 'mummy', 'mommy', 'mother', 'dad', 'daddy', 'father', 'parents', 'nan', 'nana', 'nanna', 'gran', 'granny', 'grandma',
  'grandad', 'granddad', 'grandpa', 'brother', 'bro', 'sister', 'sis', 'aunt', 'auntie', 'aunty', 'uncle', 'cousin', 'son', 'daughter', 'wife', 'husband', 'partner',
  'gf', 'bf', 'girlfriend', 'boyfriend', 'fiance', 'fiancee', 'friend', 'mate', 'mates', 'pal', 'bestie', 'flatmate', 'housemate', 'roommate', 'colleague', 'boss',
  'someone', 'somebody', 'everyone', 'he', 'she', 'they', 'him', 'her', 'them']);
/** The speaker paid too, or with them: "I paid", "we spent", "me and Sam". */
const SPEAKER_TOO = /\b(?:i|we|i've|ive|we've)\s+(?:(?:just|also|then|already|only|finally)\s+)?(?:paid|spent|bought|got|had|grabbed|ordered|picked up|treated myself)\b|\bme and\b|\band me\b|\band i\b/;
/** 'in' when another person sent or gave the money, 'between' when another person paid or bought, null when the speaker did. */
function otherDoer(t: string): 'in' | 'between' | null {
  if (SPEAKER_TOO.test(t)) return null;
  const m = t.match(OTHER_DOER);
  if (!m) return null;
  const who = m[1] ?? m[3];
  const verb = m[2] ?? m[4];
  if (m[1] !== undefined && SPEAKER.has(who)) return null;
  if (/^(?:sent|transferred|e-?transferred|venmoed|paypall?ed|gave)$/.test(verb)) return 'in';
  return PERSON.has(who) || /\b(?:for|bought|treated|got) (?:me|my|us|our)\b/.test(t) ? 'between' : null;
}
/**
 * Things people pay on a regular cycle. A sentence ABOUT one of these ("is my rent", "the broadband is", "rent went up to") WITHOUT a doing
 * word describes a bill. Just the words and an amount ("rent £600") is not a statement and is read as it always was (a log).
 */
const BILL = '(?:rent|mortgage|bills?|council tax|broadband|wifi|internet|electric(?:ity)?|(?:gas|water|phone) bill|insurance|subscriptions?|membership|season ticket|direct debit|standing order|tuition|childcare)';
const REGULAR_NOUN = new RegExp(
  `\\b(?:my|our|the|his|her|their|your)\\s+(?:[a-z]+\\s+)?${BILL}\\b`
  + `|\\b${BILL}(?:\\s+(?:is|are|was|were|went|goes|going|has|have|rose|rises|increased|dropped|now|will|comes?|costs?)|'s)\\b`
  + `|\\b(?:is|are|was|were)\\s+(?:a\\s+)?${BILL}\\b`,
);
/** "£650 a month", "£50 every week": an amount with a cycle is a regular amount. */
const RECURRING = perCurrency((MONEY_SOURCE) => new RegExp(`(?:${MONEY_SOURCE})\\s*(?:a|per|every|each)\\s+(?:week|wk|month|fortnight|year)\\b`));
/** A price or amount being described, not paid: "went up to", "is now", "now costs". */
const PRICE_CHANGE = /\b(?:went|goes|going|gone) (?:up|down)\b|\b(?:has|have) (?:risen|increased|dropped|fallen)\b|\b(?:increased|rose|rising|dropped(?!\s+(?:about\s+|like\s+|another\s+)?[£₦$€]?\d)|fell)\b|\b(?:is|are) now\b|\bnow costs?\b/;
const MONTH_NAME = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const WEEKDAY = '(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)';
/**
 * A day that is not today: Stash logs spends for today only, so it never files "last friday" under today. Task 8.6: "the night before",
 * "the other day" and "at the weekend" are not today either (they used to log today): not logged, one line. "yesterday" and "last night"
 * alone are dated yesterday (DATED_SPEND above). "this morning", "earlier", "tonight" and "today" are today.
 */
/**
 * DATED_SPEND (task 8.6 follow-up): "yesterday", "yesterday evening", "last night" name the day before today. A sentence that names it and
 * no other day is a spend on yesterday (the router logs it there when yesterday is a counted day of this budget week, and asks otherwise).
 * Not "the day before yesterday", and not "the night before" (before what?): those stay other days, which ask. FAIL-SAFE: never today.
 */
const YESTERDAY = /\b(?<!before )(?:yesterday(?:'s)?(?:\s+(?:morning|afternoon|evening|night))?|last night)\b/g;
/**
 * Fixer (follow-up): "yesterday" dates a spend only when it is the time of the spending. "spent £20 on lunch, same as yesterday", "like
 * yesterday", "unlike last night", "cheaper than yesterday" compare with yesterday: the spend is today, and the comparison is dropped before
 * the day is read (and from the label). "since yesterday", "until yesterday", "from yesterday" and "£20 more than yesterday" do not say
 * which day the money went (or whether £20 is the spend or the difference): YESTERDAY_UNCLEAR asks. FAIL-SAFE (a user's sentence): a day
 * that is not clear logs nothing and gets the not-sure line, never today and never yesterday.
 */
const YESTERDAY_REF = /\b(?:(?:just |exactly )?(?:the )?same as|(?:just )?like|unlike|as|(?<!(?:more|less|extra|over|under) )than|compared (?:to|with))\s+(?:(?:i did|we did|it was|on)\s+)?(?:yesterday(?:'s)?|last night)\b/g;
const YESTERDAY_UNCLEAR = /\b(?:since|until|till|from)\s+(?:yesterday|last night)\b|\b(?:more|less|extra|over|under)\s+than\s+(?:yesterday|last night)\b/;
const withoutYesterdayRef = (t: string): string => t.replace(YESTERDAY_REF, ' ').replace(/\s+/g, ' ').trim();
/**
 * Terra fix (20 Nov 2026, T1#10): a day of the last week named by its weekday ("on saturday", "last friday", "sunday night", "on sat"), or
 * "the day before yesterday" / "2 days ago", dates the spend on that day, as "yesterday" does: the router logs it there (DATED_SPEND).
 * Only a weekday said as WHEN: after "on" or "last", or before a part of the day ("sunday roast £15" is a thing; "until friday" is not when).
 * "on friday" said on a Friday is today. FAIL-SAFE: anything else naming a day stays OTHER_DAY (one line, nothing logged).
 */
const PAST_WEEKDAY = /\b(?:(?<!(?:until|till|til|by|before|for|next|this|from|after)\s+)(?:on|last|this past)\s+(monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat|sunday|sun)(?:\s+(?:morning|afternoon|evening|night|lunchtime|lunch))?|(?<!(?:until|till|til|by|before|for|next|this|from|after)\s+)(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s+(?:morning|afternoon|evening|night|lunchtime))\b/;
const DAYS_AGO = /\b(?:the day before yesterday|(2|3|4|5|6|two|three|four|five|six|a couple of|couple of) days ago)\b/;
const AGO_N: Record<string, number> = { 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, two: 2, three: 3, four: 4, five: 5, six: 6, 'a couple of': 2, 'couple of': 2 };
function pastDayPhrase(t: string, today: IsoDay): { day: IsoDay; cut: string } | undefined {
  const ago = DAYS_AGO.exec(t);
  const wd = ago ? null : PAST_WEEKDAY.exec(t);
  const m = ago ?? wd;
  if (!m) return undefined;
  const rest = `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim();
  // (one day named only: "on saturday and sunday", "last friday or saturday" are not one day)
  if (/\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\bon (?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\b/.test(rest) || DAYS_AGO.test(rest)) return undefined;
  if (ago) return { day: addDays(today, -(ago[1] ? AGO_N[ago[1]] : 2)), cut: rest };
  const name = wd![1] ?? wd![2];
  const want = GOAL_WEEKDAYS[name];
  const now = new Date(`${today}T12:00:00Z`).getUTCDay() || 7;
  const back = /^last\b/.test(wd![0]) ? (((now - want + 7) % 7) || 7) : ((now - want + 7) % 7);
  return { day: addDays(today, -back), cut: rest };
}
const withoutPastDay = (t: string, today?: IsoDay): string => (today ? pastDayPhrase(t, today)?.cut ?? t : t);
const withoutYesterday = (t: string, today?: IsoDay): string => withoutPastDay(withoutYesterdayRef(t).replace(YESTERDAY, ' ').replace(/\s+/g, ' ').trim(), today);
/** Words that say today. A sentence naming both yesterday and today ("£10 yesterday and £5 today") asks (rework round 1). */
const TODAY_WORD = /\b(?:today|tonight|this (?:morning|afternoon|evening|lunchtime)|earlier today|just now)\b/;
/** Yesterday's day when the sentence names yesterday (as the time of the spend) and no other day (not today either), else undefined. */
function yesterdayIn(t: string, today: IsoDay): IsoDay | undefined {
  if (YESTERDAY_UNCLEAR.test(t)) return undefined;
  const own = withoutYesterdayRef(t);
  const rest = withoutYesterdayRef(t).replace(YESTERDAY, ' ').replace(/\s+/g, ' ').trim();
  if (rest !== own) return !pastDayPhrase(rest, today) && !OTHER_DAY.test(rest) && !TODAY_WORD.test(rest) ? addDays(today, -1) : undefined;
  // (Terra fix: a weekday of the last week, or "2 days ago"; "on friday" said on a Friday is today, no day.)
  const past = pastDayPhrase(own, today);
  if (!past || OTHER_DAY.test(past.cut) || TODAY_WORD.test(past.cut)) return undefined;
  return past.day === today ? undefined : past.day;
}
/**
 * The day a spend in this text is on, for a reading that did not come from these rules (a model's log, router.ts verifyLlm): `{ day }` for
 * yesterday only, `{}` for today, 'other' when the text names another day, yesterday and today together, or a yesterday that is not clear
 * (YESTERDAY_UNCLEAR). FAIL-SAFE: a model's log for 'other' is not accepted (never filed under today).
 */
export function spendDayIn(raw: string, today: IsoDay): { day?: IsoDay } | 'other' {
  const t = normaliseText(raw ?? '');
  if (YESTERDAY_UNCLEAR.test(t)) return 'other';
  const day = yesterdayIn(t, today);
  if (day) return { day };
  return OTHER_DAY.test(withoutPastDay(withoutYesterdayRef(t), today)) ? 'other' : {};
}
const OTHER_DAY = new RegExp(`\\blast (?:week|month|year|weekend|night|${WEEKDAY})\\b|\\byesterday'?s?\\b|\\b(?:the )?(?:night|day|evening) before(?: last| yesterday)?\\b|\\bthe other (?:day|night)\\b|\\b(?:over|at) the weekend\\b|\\bthe previous (?:day|night|evening)\\b|\\bearlier (?:this|in the) week\\b|\\b(?:\\d+|a|an|one|two|three|few|couple of) (?:days?|nights?|weeks?|months?|years?) ago\\b|\\b(?:in|last|next|this|since|back in|during) ${MONTH_NAME}\\b|\\bon ${WEEKDAY}s?\\b|\\bon the \\d{1,2}(?:st|nd|rd|th)\\b|\\bon (?:the )?\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MONTH_NAME}\\b|\\bon ${MONTH_NAME} \\d{1,2}(?:st|nd|rd|th)?\\b|\\bon \\d{1,2}/\\d{1,2}(?:/\\d{2,4})?\\b`); // (hardening C1, rig T5: "on 3 Nov" too)
/** The person did it: they spent, paid, bought, had. (Not "cost"/"costs": "my rent costs £650" describes a bill.) */
const ACTION = /\b(?:spent|spend|spending|paid|pay|bought|buy|got|grabbed|picked up|had|treated|splashed|cost me|ordered)\b/;

// Task 8.6: amounts that are not spent, read from the words around the amount itself (so "spent £12, saved £5" still logs the £12).
/** "saved £50", "put aside £20", "stashed £30": the doing word owns the amount. */
const SAVE_BEFORE = /\b(?:saved|stashed|squirrell?ed|banked|(?:put|set|stuck|tucked|kept|moved|popped|chucked)\s+(?:aside|away|by))\s+(?:(?:up|about|around|another|an extra|extra|only|just|roughly)\s+)*$/;
/** "put £20 aside", "kept £10 by", "popped £5 in the jar". */
/** Known-bugs fix (20 Nov 2026): "deposited £50", "paid in £50", "banked £50": the doing word just before the amount. */
const DEPOSITED_BEFORE = /\b(?:deposited|paid in|payed in|paid into (?:my|the|our) (?:bank|account|bank account|current account|joint account))\s+(?:(?:about|around|another|an extra|extra|only|just|roughly)\s+)*$/;
const PAID_BEFORE = /\b(?:paid|payed|deposit|deposited)\s+(?:(?:about|around|another|an extra|extra|only|just|roughly)\s+)*$/;
/**
 * "… in", "… into my account", "… into the bank", "… in at the bank": where money paid IN goes, and nothing after it but a time word.
 * Never a shop or a thing bought, and never with a reason after it ("paid £15 into the bank for the fees" is a spend: sentences.spec).
 */
const PAID_IN_AFTER = /^(?:\s+(?:quid|pounds?|naira|dollars?|bucks))?\s+(?:in(?:\s+(?:today|yesterday|earlier|this morning|at the (?:bank|post office|branch|cash ?point|atm)))?$|in ?to (?:my |the |our |a )?(?:own |bank |current |joint |main |other )?(?:account|bank|bank account|monzo|starling|revolut|chase|barclays|lloyds|natwest|halifax|santander|nationwide|hsbc)(?:\s+(?:today|yesterday|earlier|this morning|this afternoon|just now|now|lol))*$)/;
/** After "deposited £50" / "paid in £50": words that make it a payment FOR or AT something, not money into their own account. */
const DEPOSIT_FOR_AFTER = /^(?:\s+(?:quid|pounds?|naira|dollars?|bucks))?\s+(?:for|on|towards?|at|with|to)\b/;
/** An invoice the person sent ("invoiced £200", "sent an invoice for £200", "raised a £200 invoice"). */
const INVOICE_SENT = /\binvoiced\b|\b(?:sent|raised|issued|sending|submitted)\b.{0,25}\binvoices?\b/;
const PUT_BEFORE = /\b(?:put|set|stuck|tucked|kept|keep|moved|popped|chucked|squirrell?ed|stashed|putting|setting)\s+(?:(?:about|around|another|an extra|extra|only|just)\s+)*$/;
const ASIDE_AFTER = /^\s+(?:aside|away|by|to one side|in (?:my |the |a )?(?:savings|piggy bank|jar|pot)|into (?:my |the |a )?(?:savings|piggy bank|jar|pot))\b/;
/** "£340 in my account", "£20 left", "£50 on me": money the person HAS. (Also how a "left" amount is kept out of two-amount spends.) */
const BALANCE_AFTER = /^\s+(?:left|remaining|spare|to last|to spend|to my name|in (?:my |the )?(?:account|bank|wallet|purse|pocket|current account|savings)|on me|in hand|cash (?:left|on me|in hand))\b/;
/** "I've got £50 in cash", "I have £20", "down to £15", "there's £300". */
const HAVE_BEFORE = /\b(?:i'?ve got|i have|i'?ve still got|i still have|have got|still got|only got|i'?m down to|down to|there'?s|there is|i'?m left with|left with)\s+(?:(?:only|about|around|just|still|like|roughly|exactly)\s+)*$/;
/**
 * "took out £50 cash", "withdrew £100", "got £20 out", "£50 from the cashpoint": cash taken out is not spent yet. Read at the amount itself
 * (rework round 1): "took out £50 and spent £30 on drinks" logs the £30, and "cash withdrawal fee £2" is a spend (the fee).
 */
const WITHDRAW_BEFORE = /\b(?:withdr[ae]w\w*|cash ?withdrawals?(?: of)?|(?:took|take|taken|taking|got|get|getting|drew|draw|drawn)\s+out)\s+(?:(?:about|around|another|an extra|some)\s+)?$/;
const OUT_VERB_BEFORE = /\b(?:took|take|taken|got|get|drew|draw)\s+(?:(?:about|around|another)\s+)?$/;
const OUT_AFTER = /^\s+(?:in cash\s+|cash\s+)?out\b/;
const ATM_AFTER = /^\s+(?:in cash\s+|cash\s+)?(?:out\s+)?(?:from|at|out of) (?:the |an? )?(?:atm|cash ?point|cash machine|hole in the wall)\b/;
function withdrawnAt(t: string, a: { index: number; end: number }): boolean {
  const before = t.slice(0, a.index);
  const after = t.slice(a.end);
  return WITHDRAW_BEFORE.test(before) || (OUT_VERB_BEFORE.test(before) && OUT_AFTER.test(after)) || ATM_AFTER.test(after);
}
/** "a pint is £6 here", "the tickets are £40 each", "it's £5 to get in": a price quoted, with no doing word in the sentence. */
/** A price said in the present or the future: "costs £60", "will cost about £900", "it'd be around £50". Never "cost me" (a spend). */
const QUOTE_BEFORE = /\b(?:costs|goes for|sells for|priced at|(?:will|would|gonna|going to|should|might|could|it'?ll|itll|it'?d|itd)\s+(?:cost|be|come to)|comes to)\s+(?:(?:only|about|around|like|just|roughly|maybe|probably)\s+)*$/;
const PRICE_BEFORE = /\b(?:is|are|it'?s|its|they'?re|theyre|costs|goes for|go for|sells for|priced at)\s+(?:(?:only|about|around|like|just|roughly|still)\s+)*$/;
/**
 * A price for ONE of several (task 8.6): "£2.50 each", "£5 per ticket", "£10 a head", "£80 a night". ("£50 per week" is a regular amount,
 * not a unit price.) Never logged as the amount spent.
 */
const UNIT_AFTER = /^\s*(?:each|apiece|a piece|a pop|a head|per head|pp|ea|a go|a person|a ticket|a pint|a bottle|a glass|a night|a plate|per (?!(?:week|wk|month|year|annum|fortnight)\b)[a-z]+)(?![a-z])/;
/** A count written with a times sign: "x2", "2x", "x 3". */
const X_COUNT = /(?<![a-z0-9])(?:x\s?(\d{1,2})|(\d{1,2})\s?x)(?![a-z0-9])/g;
const COUNT_WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
/** After an amount: change or a discount ("paid £20, £5 change", "£5 off"): what was spent is not either figure. */
const CHANGE_AFTER = /^\s+(?:change|off|discount)\b/;
/** Before an amount: "not £9", "instead of £9": that figure is the one NOT meant ("it was £15 not £9"). */
const NOT_BEFORE = /\b(?:not|instead of|rather than)\s+$/;
/**
 * GLUED_AMPERSAND_RULE: an amount with '&' straight after it ('spent £20&£10 on lunch', 'rent £600&bills £100') is read as it was before
 * task 8.6: the first amount, in full. test/naira.spec.ts (1c) pins that reading. OWNER QUESTION: should these ask, like "£20 and £10"?
 */
const GLUED_AMPERSAND = /^&/;

/**
 * How many were bought, when the text says it once and only once: "3 coffees", "two tickets", "x2". Numbers inside an amount, and numbers
 * that are days, times or percentages, are not counts. Null when there is none, or more than one (then the total is not known).
 */
function countIn(t: string, mentions: MoneyMention[]): number | null {
  const free = (i: number) => !mentions.some((m) => i >= m.index && i < m.end);
  const seen = new Set<number>();
  for (const x of t.matchAll(X_COUNT)) if (free(x.index ?? 0)) seen.add(Number(x[1] ?? x[2]));
  for (const n of t.matchAll(/(?<![\d.,:£₦'’])\b(\d{1,2})\b(?![\d]|[.,:'’]\d|\s?x\b|\s*(?:st|nd|rd|th|am|pm|%|k\b|days?|nights?|weeks?|months?|years?|hours?|hrs?|mins?|minutes?|o'?clock))/g)) {
    if (free(n.index ?? 0)) seen.add(Number(n[1]));
  }
  for (const w of t.matchAll(/\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g)) seen.add(COUNT_WORDS[w[1]]);
  const counts = [...seen];
  return counts.length === 1 && counts[0] >= 2 ? counts[0] : null;
}

// ---------------------------------------------------------------------------
// WHICH AMOUNT WAS SPENT (task 4.1, task 8.6). One decision, read top to bottom. A sentence has at most one amount the person SPENT, picked
// by where it sits: after a doing word, before or after a plan word, in the same part of the sentence as "tomorrow".
// FAIL-SAFE (a user's sentence): never a count ("bought 4 for £12"), never a planned amount ("will spend £30 tonight"), never a figure
// the person did not say they spent, never part of a figure. Anything unclear logs NOTHING: one line, or a two-option "Did you mean" menu.
//
//  Words:  PLAN WORD    going to, might, will, I'll, fancy, could, maybe... ("spent maybe £20" is a guess at the price, not a plan)
//          FUTURE TIME  tomorrow, later, next week/month/friday..., and "tonight" with a not-yet doing word ("spend £30 tonight")
//          PAST DOING   spent, paid, bought, cost me, got (not "got to"), grabbed, treated, had (not "had to"), ordered, picked up
//          DOING        spent, spend, paid, pay, bought, buy, cost (me), put, save, saved, saving, add, aside (amountOf's own list)
//          A PART       of the sentence: the words between commas, full stops, '?', '!' or ';' ("got a coffee, £30 dinner tomorrow")
//          EACH         a price for one: '£2.50 each', 'per ticket', 'a head', 'a night', or a count 'x2' / '2x' (UNIT_AFTER, X_COUNT)
//          SAVED        an amount a saving word owns: 'saved £5', 'put £20 aside' (SAVE_BEFORE, PUT_BEFORE + ASIDE_AFTER)
//
//  Can the figure be read whole?                                               -> nothing logged, the router asks (no figure named)
//   U1  an amount money.ts cannot read whole (hasUnclearMoney): digits left     "£ 1 500 on rent", "£1.5 m", "₦5 thousands", "£1'500",
//       after a space, a scale word not taken, a range or a choice             "£10-15", "£10 to £15", "between £10 and £15", "£10 or £15"
//       (money.ts reads "£1 500", "£5 000", "₦5 thousand", "₦2 billion", "£3 grand" whole: those go on down the table)
//  Is it a plan?                                                              -> nothing logged, the plan line
//   P1  a plan word, and no past doing word before it                         "might buy a £50 jacket", "I'll pay £30 tomorrow"
//   P2  an amount after a plan word is planned                                "bought lunch for £8, will spend £30 tonight": £30
//   P3  an amount in the same part as a future-time word is planned, unless   "got a coffee, £30 dinner tomorrow": £30
//       it comes straight after a past doing word ("spent £12 ... tomorrow")
//   P4  every amount is planned                                               "got a haircut, might buy a £60 jacket"
//  Which amount did they spend? (only amounts P2/P3 kept, only doing words before the first plan word)
//   LB  a bare figure listed after another, once a doing word has a bare     "spent 12 on lunch and 5 on coffee": 12 and 5; "paid 30 for
//       number of its own: after and/plus/then/also, or straight after a      petrol, 5 for parking": 30 and 5 (LISTED_BARE; feeds M2)
//       word, then "on"/"for" and a word
//   IN1 money in at its own amount (inAt: "won £5", "got £20 from mum",       "won £5 but spent £10 on tickets": £10; "got £20 from mum, lunch
//       "sold it for £100", "£500 bonus") and money HELD (heldAt: "£20         £8": £8; "spent £10 on lunch and got £5 back": ask; "got £30
//       left", "I've got £20", "balance is £300") are never summed or         for my birthday and spent £10": ask; "my balance is £300 after
//       picked beside a spend. Money back, change, or "got £X for my ..."     paying £50": £50
//       beside a spend leaves the amount spent unknown: ask
//   E1  an EACH price: never the price on its own. One count and no other     "3 coffees at £2.50 each": offer £7.50 or £2.50; "£3 coffee x2":
//       amount -> offer the total (count x price) first and the price          £6 or £3; "bought 4 at £3 each": £12 or £3
//       second; otherwise ask                                                  "tickets £40 each", "£5 per person for 2 or 3 of us": ask
//   S1  a real money mention (sign, currency word, k, or two decimals)        "spent 12.50 on lunch, only £20 left": £12.50
//       straight after the first doing word that has a number after it         "paid £8 for parking till 6.30": £8
//       (not a SAVED amount)
//   S2  a bare whole number straight after that doing word: the amount,       "spent 20 on lunch": £20; "bought 2 coffees for £7": £7 (S3:
//       but if a DIFFERENT signed amount was also spent -> conflict (menu)      "2 coffees" is not a bare amount); "bought 4 for £12": menu
//   M1  two or more signed amounts spent (not one that is held or IN1, not a  "a £2 coffee and a £3 cake": offer £5 or £2; "spent £20 on lunch
//       SAVED one, not one after "not"): offer the sum first and, second, the  and £5 on parking": £25 or £20; "£12 lunch, £12 drinks": £24 or
//       amount the doing word owns (else the first); with "change"/"off"       £12; "paid £20, £5 change": ask; "it was £15 not £9": S3, £15;
//       after one of them, ask. An amount glued to '&' keeps S1/S3             "spent £20&£10 on lunch": £20 (pinned); "£50 jacket, paid £30 in
//       (GLUED_AMPERSAND_RULE)                                                 the sale": £80 or £30 (never £50 alone)
//   M2  no signed amount, two or more plain figures spent (bare after a        "spent 12 on lunch and 5 on coffee": £17 or £12; "lunch 8.99 and
//       doing word, LB, or two-decimal): the sum first and, second, the        coffee 3.50": £12.49 or £8.99; "paid 1500 for transport and 700
//       one the doing word owns (else the first); "change"/"off" -> ask        for data": ₦2,200 or ₦1,500
//   S3  no doing word decides: the first signed amount (not a held, IN1 or     "caught the 7.45 train, cost me £12": £12; "coffee 4.50 and a
//       SAVED one, when there is another); a different unsigned one ->         £3 muffin": menu; "I've got £20 left after spending £15 on
//       conflict (menu)                                                         lunch": £15
//   S4  the first unsigned amount ('4.50', '5k'): the caller logs it only with a doing word
// Whether the amount picked was spent at all (money in, a debt, a bill, a saving, a balance, cash taken out, a price quoted, a plan,
// another day) is notSpendKind's, read after this table.
// ---------------------------------------------------------------------------

const PLAN_WORD = /\b(?:going to|gonna|about to|planning to|planning on|plan to|thinking of|thinking about|considering|hoping to|want to|wanna|need to|have to|might|(?<!\b(?:spent|paid|bought|cost|cost me|was|were) )(?:maybe|perhaps)|may(?! \d)|could|fancy|i'?ll|i will|will|would like to|i'?d like to)\b(?=.{0,40}\b[a-z]{2,}\b)/;
const FUTURE_TIME = new RegExp(`\\b(?:tomorrow|later|next (?:week|month|year|weekend|${WEEKDAY}))\\b`);
const NOT_YET_DOING = /\b(?:spend|spending|pay|paying|buy|buying)\b/;
const PAST_DOING = /\b(?:spent|paid|bought|cost me|got(?! to\b)|grabbed|treated|had(?! to\b)|ordered|picked up|wasted|blew|spnt|spet|payed)\b/;
/** An amount owned by a past doing word: "spent £12", "had a £30 dinner", "bought another 2 pints" (the text before the amount ends so). */
const PAST_OWNS = /\b(?:spent|paid|bought|cost me|got|grabbed|had|ordered|picked up|treated myself to)\s+(?:(?:a|an|the|some|my|another|about|around|roughly|only|just|maybe|perhaps)\s+)*$/;
const DOING = /\b(?:spent|spend|paid|pay|bought|buy|cost(?: me)?|put|save|saving|saved|add|aside)\s+(?:(?:about|around|roughly|only|just|up|maybe|perhaps)\s+)*/g;
const BARE_AT = new RegExp(`^(\\d{1,9}(?:\\.\\d{1,2})?)\\b${NOT_CUT}${NOT_AMOUNT_AFTER}${BARE_FOLLOW}`);
/** Where the parts of a sentence break: ", ", ". ", "? ", "! ", "; " (not before a digit: '₦500, 000' stays one number). */
const PART_BREAK = /(?:[,;!?]+|\.)\s+(?!\d)/;

/**
 * The start of each part after the first, as positions in `t` (the normalised text from `start` on). Each part is normalised on its own;
 * if they do not join back into exactly the whole normalised text, the sentence is read as one part (FAIL-SAFE: P3 then reaches every
 * amount next to a future-time word, so it only ever logs less).
 */
function partStarts(raw: string, base: string, start: number): number[] {
  const parts = raw.split(PART_BREAK).map(normaliseText).filter(Boolean);
  if (parts.join(' ') !== base) return [];
  const out: number[] = [];
  let at = 0;
  for (const p of parts) {
    if (at - start > 0) out.push(at - start);
    at += p.length + 1;
  }
  return out;
}

type Amount = { pence: Pence; index: number; end: number; signed: boolean; unsigned: boolean; afterDoing: boolean };
/**
 * What readAmount found. `pence` is the amount picked as typed (`at`/`end`: where it sits in the text). `plan`: every amount was planned
 * (P1-P4). `conflict`: two spent amounts disagree (S2, S3). `offer`: log nothing and offer these two figures (E1, M1). `unclear`: a figure
 * that cannot be read whole (U1; `pence` is 0 and never shown). `ask`: log nothing and ask, naming no figure (E1, M1).
 */
type Reading = { pence: Pence; signed: boolean; at: number; end: number; conflict?: Pence; plan?: true; offer?: [Pence, Pence]; unclear?: true; ask?: true;
  /** Fix round 5 (M4): the M1 sum's two parts (the doing word's first), so a menu can offer the parts instead of their sum. */
  parts?: [Pence, Pence]; /** the offer's first figure is a sum of two or more spent (M1, M2) */ summed?: true };

/** Does a saving word own this amount ("saved £5", "put £20 aside")? */
function savedAt(t: string, a: { index: number; end: number }): boolean {
  const before = t.slice(0, a.index);
  return SAVE_BEFORE.test(before) || (PUT_BEFORE.test(before) && ASIDE_AFTER.test(t.slice(a.end)));
}
/** An amount that is not spent where it stands: saved, or cash taken out. */
const keptAt = (t: string, a: { index: number; end: number }): boolean => savedAt(t, a) || withdrawnAt(t, a);

// ---------------------------------------------------------------------------
// MONEY IN AT AN AMOUNT, and THE SPEND SIGNAL (task 8.6 fixer follow-up). One rule for every not-spend reason that is not a debt, a bill, a
// plan or another day (money in, "back", won, sold, a balance, cash taken out, a saving): when the text ALSO says the person spent, the
// reason never says "haven't counted". If the amount picked is the one spent it is logged; otherwise the not-sure line. "haven't counted"
// stays only for a text with no spend signal at all.
// FAIL-SAFE (a user's sentence): a missed money in costs one question (accepted); money out dropped with "haven't counted" is not.
// ---------------------------------------------------------------------------

/** Money that is not a purchase, said as a noun. */
const INCOME_NOUN = "(?:pocket money|birthday money|salary|wages?|bonus|refund|allowance|stipend|pension|benefits|earnings|commission|winnings|cash ?back|income|pay ?(?:check|cheque|packet|slip))";
/** Words before an amount that make it money coming in: "won £5", "sold my bike for £100", "mum sent me £50", "a refund of £12". */
const IN_BEFORE = new RegExp(
  "\\b(?:won|made|raised|earned|received|inherited|got paid|get paid|gets paid|was paid|were paid|i'?m paid|(?:paid|pays|paying) (?:me|us)"
  + "|(?:sent|gave|given|transferred|venmoed|paypall?ed|revoluted|e-?transferred) (?:me|us)|refund(?:ed)?(?: of)?|cash ?back(?: of)?"
  + "|(?:got|get|gets|was|were|been) sent|(?:sold|flogged|pawned) (?!(?:me|us)\\b).{0,30}?\\bfor)\\s+(?:(?:about|around|another|an extra|extra|only|just|like)\\s+)*$"
  // "won a £50 voucher", "found a £10 note": an article is allowed only here ("got sent a £60 fine" is a bill, not money).
  + "|\\b(?:won|found)\\s+(?:(?:a|an|another|about|around)\\s+)*$"
  // "pocket money £10", "my salary of ₦150,000", "bonus was £500" (not "tip": "left a £5 tip" is money out)
  + `|\\b${INCOME_NOUN}(?:\\s+(?:of|was|is|were|came to))?\\s+(?:(?:about|around|only|just)\\s+)*$`,
);
/** "£500 bonus", "£10 pocket money": the amount names money coming in. */
const INCOME_AFTER = new RegExp(`^\\s+(?:(?:a|my)\\s+)?${INCOME_NOUN}\\b`);
/** "got £20 from mum", "got £15 back", "got £40 in tips": money got. ("got £8 for my lunch" is not known either way: GOT_FOR_MAYBE.) */
const GOT_BEFORE = /\b(?:got|get|gets|getting|was given|been given|given)\s+(?:(?:about|around|another|an extra|extra|only|just)\s+)*$/;
const GOT_IN_AFTER = /^\s+(?:back|from|in tips|refund(?:ed)?|cash ?back|as a (?:gift|present))\b/;
const GOT_FOR_MAYBE = /^\s+for (?:my|our|his|her)\b/;
/** "£1,800 landed", "£12 refunded": the money itself came in. (Not "£6 back": "£6 there and £6 back" is a trip.) */
const LANDED_AFTER = /^\s+(?:(?:has\s+|just\s+)?(?:came in|come in|landed|arrived|cleared)|refunded)\b/;
/** Is this amount money coming in, by the words right around it? */
function inAt(t: string, a: { index: number; end: number }): boolean {
  const before = t.slice(0, a.index);
  const after = t.slice(a.end);
  return IN_BEFORE.test(before) || (GOT_BEFORE.test(before) && GOT_IN_AFTER.test(after)) || LANDED_AFTER.test(after) || INCOME_AFTER.test(after);
}
/** "got £30 for my birthday": money in or a spend, not known (GOT_FOR_MINE / GOT_FOR_UNSURE read the whole sentence). */
const gotForAt = (t: string, a: { index: number; end: number }): boolean => GOT_BEFORE.test(t.slice(0, a.index)) && GOT_FOR_MAYBE.test(t.slice(a.end));

/**
 * Words that may stand right next to an amount without saying what it bought: joining words, the speaker, doing words (read by
 * SPEND_BEFORE instead), time words, and words for money that is not a purchase ("bonus", "back", "left", "cash"). ANY OTHER word right
 * before or after the amount in its part of the sentence ("taxi £12", "£6 bus", "£10 of petrol", "a £60 parking fine", "balance bike
 * £40") is a thing paid for: the spend signal. FAIL-SAFE: a word not on this list makes the sentence ask, never drop money out.
 */
const NEUTRAL = new Set([
  'a', 'an', 'the', 'some', 'another', 'about', 'around', 'roughly', 'only', 'just', 'like', 'over', 'under', 'nearly', 'almost', 'exactly',
  'maybe', 'perhaps', 'extra', 'more', 'less', 'whole', 'full', 'total', 'all', 'both', 'each', 'apiece', 'per', 'every', 'worth', 'of', 'in', 'into',
  'on', 'at', 'by', 'from', 'to', 'for', 'with', 'without', 'and', 'or', 'but', 'so', 'then', 'plus', 'also', 'still', 'too', 'already', 'again',
  'now', 'here', 'there', 'today', 'tonight', 'yesterday', 'earlier', 'later', 'tomorrow', 'week', 'month', 'year', 'day', 'night', 'morning',
  'afternoon', 'evening', 'lol', 'haha', 'x', 'xx', 'yay', 'ok', 'okay', 'nice', 'finally', 'innit', 'mate', 'please', 'thanks', 'ta', 'stash',
  "there's", 'theres', "here's", 'heres', 'balance', 'current',
  'i', "i've", 'ive', "i'm", 'im', "i'd", 'we', "we've", 'you', 'me', 'us', 'my', 'our', 'his', 'her', 'their', 'your', 'it', "it's", 'its',
  'that', "that's", 'thats', 'this', 'is', 'are', 'be', 'been', 'being', 'am', 'has', 'have', 'had', 'got', 'get', 'gets', 'getting', 'gotten',
  'back', 'left', 'remaining', 'spare', 'cash', 'quid', 'pounds', 'pound', 'naira', 'k', 'away', 'aside', 'out', 'up', 'down', 'off', 'not',
  // doing words: what they say is read by SPEND_BEFORE (spend) or IN_BEFORE (money in), never by the word list
  'spent', 'spend', 'spending', 'paid', 'pay', 'paying', 'pays', 'bought', 'buy', 'cost', 'costs', 'ordered', 'grabbed', 'splashed', 'treated',
  'was', 'were', 'won', 'win', 'made', 'make', 'earned', 'earn', 'earning', 'received', 'receive', 'found', 'find', 'sold', 'flogged', 'pawned',
  'sent', 'send', 'transferred', 'gave', 'give', 'given', 'venmoed', 'raised', 'inherited', 'refunded', 'reimbursed', 'saved', 'save', 'stashed',
  'banked', 'withdrew', 'withdrawn', 'took', 'taken', 'take', 'drew', 'put', 'set', 'kept', 'keep', 'moved', 'popped', 'stuck', 'chucked',
  'owe', 'owes', 'owed', 'lent', 'lend', 'borrowed', 'came', 'come', 'landed', 'arrived', 'cleared', 'went', 'hit',
  // money that is not a purchase
  'salary', 'wage', 'wages', 'pay', 'bonus', 'refund', 'tip', 'tips', 'cashback', 'winnings', 'prize', 'pension', 'allowance', 'stipend',
  'benefits', 'income', 'earnings', 'commission', 'change', 'money', 'note', 'notes', 'coin', 'savings', 'account', 'bank', 'wallet', 'purse',
  'pocket', 'note', 'hand', 'transfer',
]);
/**
 * A doing word in the same part of the sentence, before the amount, that says the person spent ("spent", "paid", "bought", "cost",
 * "topped up", "sold me", "charged me"), or "was/were" straight before it ("drinks were £30"). Not "got paid", "paid me", "my pay", "pay day",
 * "paid back" (money in, or a debt).
 */
const SPEND_BEFORE = new RegExp(
  "(?<!\\b(?:got|get|gets|getting|was|were|been|be|being|am|i'?m|im|is|are|my|the|our|your|his|her|their|take home|sick|holiday)\\s)"
  + "\\b(?:spent|spend|spending|paid|pay|paying|bought|buy|buying|ordered|cost|costs|cost me|splashed out|topped up|top up|topup|treated myself)\\b"
  + "(?!\\s+(?:me|us|back|day|slip|rise|packet|cheque)\\b)"
  + "|\\b(?:sold|charged|billed|fined) (?:me|us)\\b"
  + "|\\b(?:was|were)(?:\\s+(?:only|about|around|like|just|roughly))*$",
);
/** Where the part of `t` holding position `i` starts and ends (partStarts). */
function partAround(t: string, parts: number[], i: number): [number, number] {
  let s = 0;
  let e = t.length;
  for (const p of parts) {
    if (p <= i) s = p;
    else { e = p; break; }
  }
  return [s, e];
}
/** Does the text say this amount was spent: a thing paid for right next to it, or a spending doing word before it in its part? */
function spendAt(t: string, parts: number[], a: { index: number; end: number }): boolean {
  const [s, e] = partAround(t, parts, a.index);
  const before = t.slice(s, a.index).trim();
  const after = t.slice(a.end, Math.max(a.end, e)).trim().replace(/^(?:worth\s+)?of\s+/, '');
  const thing = (w: string | undefined) => w !== undefined && /^\p{L}[\p{L}'-]*$/u.test(w) && !NEUTRAL.has(w);
  // A word beside the amount is no spend signal when money coming in or held follows within two words ("£12 uber refund", "£500 christmas
  // bonus", "£30 lunch money", "there's £80 in my account"). A spending doing word still is.
  // FAIL-SAFE: such a text keeps its money-in or balance reading (held, never logged as a spend).
  const near = !INCOME_NEAR.test(t.slice(a.end, Math.max(a.end, e)));
  return (near && (thing(before.split(' ').pop()) || thing(after.split(' ')[0]))) || SPEND_BEFORE.test(before);
}
/** Money in or held named within two words after an amount (spendAt). */
const INCOME_NEAR = new RegExp(`^(?:\\s+[\\p{L}'-]+){0,2}?\\s+(?:${INCOME_NOUN}|rebate|bursary|scholarship|grant|student loan|refunded|reimburse\\w*|[\\p{L}]+ money|in (?:my|the) (?:account|bank))(?![\\p{L}])`, 'u');
/** Fix round 5 (M4): the second figure is part of the first: "£10 of it", "of that", "my share", "including a £5 tip", "within that". */
const PART_OF_WHOLE = /\b(?:of (?:it|that|this|which|them)|my (?:share|bit|half|part|portion)|(?:was|were) mine|including|incl|inc|within that|out of that|of the total)\b/;
/** "my balance is £300", "I've got £20", "£20 left": money the person HAS at this amount. Never summed with, or picked over, a spend. */
const BALANCE_BEFORE = /\bbalance\s+(?:is|was|of|now|is now|says)\s+(?:(?:only|about|around|just|still)\s+)*$/;
const heldAt = (t: string, a: { index: number; end: number }): boolean => {
  const before = t.slice(0, a.index);
  return BALANCE_AFTER.test(t.slice(a.end)) || HAVE_BEFORE.test(before) || BALANCE_BEFORE.test(before);
};
/** "£5 on me", "£15 cash in hand": money held, or paid ("drinks on me", "paid cash in hand"). */
const PAID_HELD_AFTER = /^\s+(?:on me|(?:in )?cash in hand)\b/;
/** "took £5 out of my wallet for a coffee", "took out £50 for drinks": cash out FOR something is about to be, or was, spent. */
const CASH_FOR_AFTER = /^\s+(?:(?:in\s+)?cash\s+)?(?:out\s+)?(?:of (?:my|the|his|her|a) (?:wallet|purse|pocket)\b|(?:from|at|out of) (?:the |an? )?(?:atm|cash ?point|cash machine|hole in the wall)\s+for\b|for\b)/;
/** After a bare number: another figure as a range or a choice ('spent 10 to 15', 'paid 20-25', '10 or 12'). */
const BARE_RANGE_AFTER = /^\s*(?:-|to|or|\/)\s*(?:£|₦)?\d/;
/** A bare figure listed after another one: 'spent 12 on lunch and 5 on coffee', 'paid 30 for petrol, 5 for parking'. */
// (after a joining word, or straight after a word: the normalised text has lost the comma of 'lunch, 5 on coffee')
const LISTED_BARE = /(?:\b(?:and|plus|then|also)\s+(?:another\s+)?|(?<=[a-z] ))(\d{1,9}(?:\.\d{1,2})?)(?![\d.,'’])\s+(?:on|for)\s+(?=[a-z])/g;

/** The decision in the table above. `parts`: where the parts of `t` start (partStarts). */
function readAmount(t: string, parts: number[] = []): Reading | null {
  // U1: an amount we cannot read whole. Nothing else in the sentence is read either: a part of it would be a smaller figure than written.
  if (hasUnclearMoney(t)) return { pence: 0, signed: false, at: 0, end: 0, unclear: true };
  // Hardening round 3 (rig T5 EDGE-18): "spent 12.505" (three places after the point) and "spent 2,50" (a comma used as the point) are
  // figures that cannot be read whole: never £12.50 or £250, and never an off-money line.
  if (/(?<![\d.,])\d+\.\d{3,}(?![\d])|(?<![\d.,])\d{1,3},\d{1,2}(?![\d,])/.test(t)) return { pence: 0, signed: false, at: 0, end: 0, unclear: true };
  // Every amount, left to right: a money mention, or a bare number straight after a doing word ('spent 20', 'bought 4').
  const mentions = moneyMentions(t);
  const amounts: Amount[] = mentions.map((x) => ({ pence: x.pence, index: x.index, end: x.end, signed: x.currency !== undefined, unsigned: x.currency === undefined, afterDoing: false }));
  DOING.lastIndex = 0;
  for (let m = DOING.exec(t); m; m = DOING.exec(t)) {
    const at = m.index + m[0].length;
    const mention = amounts.find((a) => a.index === at);
    if (mention) { mention.afterDoing = true; continue; }
    const bare = t.slice(at).match(BARE_AT);
    if (bare && Number(bare[1]) > 0) {
      // U1 for a bare number: 'spent 10 to 15 on lunch' is a range, never the 10.
      if (BARE_RANGE_AFTER.test(t.slice(at + bare[1].length))) return { pence: 0, signed: false, at: 0, end: 0, unclear: true };
      amounts.push({ pence: Math.round(Number(bare[1]) * 100), index: at, end: at + bare[1].length, signed: false, unsigned: false, afterDoing: true });
    }
  }
  // A bare figure listed after another ('... and 5 on coffee', 'spent 12 on lunch, 5 on coffee'): a second amount
  // spent (M2). Only once a doing word has a bare number of its own.
  if (amounts.some((a) => a.afterDoing)) {
    // (the joining words hold no digit, so the first place the figure appears in the match is the figure)
    const listed = [...t.matchAll(LISTED_BARE)].map((m) => ({ at: (m.index ?? 0) + m[0].indexOf(m[1]), n: m[1] }));
    for (const { at, n } of listed) {
      if (Number(n) > 0 && !amounts.some((a) => at >= a.index && at < a.end)) {
        amounts.push({ pence: Math.round(Number(n) * 100), index: at, end: at + n.length, signed: false, unsigned: false, afterDoing: false });
      }
    }
  }
  if (amounts.length === 0) return null;
  amounts.sort((a, b) => a.index - b.index);
  const pick = (a: Amount): Reading => ({ pence: a.pence, signed: a.signed, at: a.index, end: a.end });

  // (Fix round 2, N2: "not gonna lie" is an opener, never a plan: blanked, positions kept.)
  const planWord = PLAN_WORD.exec(t.replace(/\bnot (?:gonna|going to) lie\b/g, (m) => ' '.repeat(m.length)));
  const planAt = planWord ? planWord.index : Infinity;
  // P1: a plan word with no past doing word before it: the whole sentence is not done yet.
  if (planWord && !PAST_DOING.test(t.slice(0, planAt))) return { ...pick(amounts[0]), plan: true };

  const partOf = (i: number) => parts.filter((p) => p <= i).length;
  const ends = [...parts, t.length + 1];
  const partText = (k: number) => t.slice(k === 0 ? 0 : parts[k - 1], ends[k] - 1);
  const futurePart = (k: number) => {
    const words = partText(k);
    return FUTURE_TIME.test(words) || (/\btonight\b/.test(words) && NOT_YET_DOING.test(words) && !PAST_DOING.test(words));
  };
  const planned = (a: Amount) => a.index > planAt // P2
    || (futurePart(partOf(a.index)) && !PAST_OWNS.test(t.slice(0, a.index))); // P3
  const spent = amounts.filter((a) => !planned(a));
  // P4: nothing left that was spent.
  if (spent.length === 0) return { ...pick(amounts[0]), plan: true };

  const money = spent.filter((a) => a.signed || a.unsigned);
  // E1: a price for one of several. Never logged on its own: the total (one clear count, no other amount) is offered first, else ask.
  const each = money.find((a) => UNIT_AFTER.test(t.slice(a.end)));
  const xCount = [...t.matchAll(X_COUNT)].length > 0;
  if (each || (xCount && money.length > 0)) {
    const price = each ?? money[0];
    const others = money.filter((a) => a !== price && !BALANCE_AFTER.test(t.slice(a.end)));
    const count = others.length === 0 && (each || money.length === 1) ? countIn(t, mentions) : null;
    return count !== null ? { ...pick(price), offer: [price.pence * count, price.pence] } : { ...pick(price), ask: true };
  }

  // IN1 (fixer follow-up): money coming in at its own amount ("won £5", "got £20 from mum", "sold it for £100") is never summed or picked
  // beside a spend. Beside a spend, money back ("got £5 back"), change, or "got £X for my ..." leaves the amount spent unknown: ask.
  const incoming = (a: Amount) => inAt(t, a) || gotForAt(t, a);
  const going = spent.filter((a) => !incoming(a) && !keptAt(t, a) && !heldAt(t, a));
  if (going.length > 0 && spent.some((a) => (inAt(t, a) && /^\s+(?:back|change)\b/.test(t.slice(a.end))) || gotForAt(t, a))) {
    return { ...pick(going[0]), ask: true };
  }
  // S1 / S2: the first doing word (before any plan word) with a number straight after it, that is not a saving (nor money in, when
  // another doing word has one: "won 5 but spent 10").
  const doing = spent.find((a) => a.afterDoing && !keptAt(t, a) && !incoming(a)) ?? spent.find((a) => a.afterDoing && !keptAt(t, a));
  const bareDoing = doing !== undefined && !doing.unsigned && !doing.signed;
  if (doing && bareDoing) {
    // S2: a bare whole number. A different signed amount that was also spent ("bought 4 for £12", "spent 20 on lunch, £5 left"): ask.
    // (The signed amount is offered first; the bare number second. Neither is logged until the person picks.)
    const other = spent.find((a) => a.signed && a.pence !== doing.pence && !incoming(a));
    if (other) return { ...pick(other), signed: true, conflict: doing.pence };
  }
  // M1: two or more signed amounts spent ("a £2 coffee and a £3 cake"): never only the first. The sum is offered first, the first second.
  // Not M1: an amount that is "left", a saving, a figure said NOT to be it ("£15 not £9"), or one glued to '&' (GLUED_AMPERSAND_RULE).
  const counted = (a: Amount) => !heldAt(t, a) && !keptAt(t, a) && !NOT_BEFORE.test(t.slice(0, a.index)) && !incoming(a);
  const several = spent.filter((a) => a.signed && counted(a));
  if (several.length >= 2 && !several.some((a) => GLUED_AMPERSAND.test(t.slice(a.end)))) {
    const first = doing && doing.signed ? doing : several[0];
    if (spent.some((a) => CHANGE_AFTER.test(t.slice(a.end)))) return { ...pick(first), ask: true };
    const sum = several.reduce((n, a) => n + a.pence, 0);
    // The second option is the amount the doing word owns, when one does ("£50 jacket, paid £30 in the sale": £80 or £30, never £50).
    const other = several.length === 2 ? several.find((a) => a !== first) : undefined;
    return { ...pick(first), offer: [sum, first.pence], summed: true, ...(other ? { parts: [first.pence, other.pence] as [Pence, Pence] } : {}) };
  }
  // M2 (rework round 1): no signed amount, and two or more plain figures spent ("spent 12 on lunch and 5 on coffee", "lunch 8.99 and
  // coffee 3.50", "paid 1500 for transport and 700 for data"): the sum first, the first second. Never only the first.
  const plain = spent.filter((a) => !a.signed && counted(a));
  if (!spent.some((a) => a.signed) && plain.length >= 2) {
    const firstPlain = doing && plain.includes(doing) ? doing : plain[0];
    if (spent.some((a) => CHANGE_AFTER.test(t.slice(a.end)))) return { ...pick(firstPlain), ask: true };
    const otherPlain = plain.length === 2 ? plain.find((a) => a !== firstPlain) : undefined;
    return { ...pick(firstPlain), offer: [plain.reduce((n, a) => n + a.pence, 0), firstPlain.pence], summed: true,
      ...(otherPlain ? { parts: [firstPlain.pence, otherPlain.pence] as [Pence, Pence] } : {}) };
  }
  if (doing) return pick(doing); // S1
  // S3: the first signed amount (not a saving, when there is another); a different unsigned one ('coffee 4.50 and a £3 muffin') is a conflict.
  // (fixer follow-up: not one that is "left" or "on me" when another was spent: "I've got £20 left after spending £15 on lunch" is the £15)
  const signed = spent.find((a) => a.signed && !keptAt(t, a) && !incoming(a) && !heldAt(t, a))
    ?? spent.find((a) => a.signed && !keptAt(t, a) && !incoming(a)) ?? spent.find((a) => a.signed && !keptAt(t, a)) ?? spent.find((a) => a.signed);
  const unsigned = spent.find((a) => a.unsigned);
  if (signed) return { ...pick(signed), ...(unsigned && unsigned.pence !== signed.pence ? { conflict: unsigned.pence } : {}) };
  // S4
  return unsigned ? pick(unsigned) : null;
}

/**
 * Why this text is not a spend, or null when it may be one. `acts`: the text has a doing word. `reading`: readAmount's decision (its
 * `at`/`end` say where the amount picked sits, so a saving, a balance or a quoted price is read from the words around THAT amount).
 * FAIL-SAFE (a user's sentence): each kind logs nothing and gets one line (copy/replies.ts notASpend). Task 8.6 added savings, balances,
 * cash taken out and quoted prices; they reuse the 'answer' line ("Thanks. I haven't counted £50 as spending.").
 */
const HABIT = /^(?:i|we)\s+(?:usually\s+|normally\s+|generally\s+|typically\s+|probably\s+|tend to\s+|always\s+)?(?:spend|pay)\b(?=.*\b(?:a|per|each|every)\s+(?:day|week|month|year|weekend|fortnight)\b)|^(?:i|we)\s+(?:usually|normally|generally|typically|always|tend to)\s+(?:spend|pay)\b/;
const RETURNED = /\b(?:returned|took back|taken back|sent back)\b(?!\s+(?:to|from|home|on)\b)|\btook\s+(?:the|my|a|an|those|them|it)\b.{0,25}\bback\b/;
function notSpendKind(t: string, acts: boolean, reading: Reading, parts: number[] = [], today?: IsoDay): NotSpendKind | 'unsure' | null {
  const before = t.slice(0, reading.at);
  const after = t.slice(reading.end);
  const strong = STRONG_SPEND.test(t);
  // Fix round 3 (item 10): what they usually spend ("I spend about £40 a week on food") is a habit, never a spend today: the plan line.
  if (HABIT.test(t)) return 'plan';
  // Fix round 3 (item 10): "returned the £40 jeans": money back, never a spend. (No money-in record exists for a typed return.)
  if (RETURNED.test(t) && !/\b(?:spent|paid|bought)\b/.test(t)) return 'money_in';
  // The 8.6 readings (money in by meaning, another person paying) never take an amount the speaker's own doing word owns ("sold my bike,
  // spent £20 on lunch" logs the £20). FAIL-SAFE: money out the person says they spent is counted, never dropped with a line.
  const owned = SPEAKER_OWNS.test(before);
  const other = owned ? null : otherDoer(t);
  // THE SPEND SIGNAL (see spendAt). `here`: the amount picked is itself spent (and not money in, saved or taken out where it stands).
  // `anywhere`: some amount in the text is. A money-in or 'answer' reason with a spend signal never says "haven't counted": with `here`
  // the reason is passed over (the amount goes on to be logged, or offered), otherwise the not-sure line.
  const at = { index: reading.at, end: reading.end };
  const here = !reading.unclear && spendAt(t, parts, at) && !inAt(t, at) && !gotForAt(t, at) && !keptAt(t, at);
  const anywhere = here || moneyMentions(t).some((m) => spendAt(t, parts, m) && !inAt(t, m) && !gotForAt(t, m) && !keptAt(t, m));
  const held = (kind: NotSpendKind): NotSpendKind | 'unsure' | null | undefined => (!anywhere ? kind : here ? undefined : 'unsure');
  if (MONEY_IN.test(t) || GOT_FROM().test(t) || (!owned && (MONEY_IN_86().test(t) || GOT_FOR_MINE().test(t))) || (BACK_IN().test(t) && !strong) || other === 'in') {
    const k = held('money_in');
    if (k !== undefined) return k;
  }
  if (OWED.test(t) || other === 'between') return 'owed';
  if (!acts && (REGULAR_NOUN.test(t) || RECURRING().test(t) || PRICE_CHANGE.test(t))) return 'regular';
  // Task 8.6, only where the amount would otherwise be logged (a signed amount, or a doing word): a bare '12.05' stays "not sure".
  if (reading.signed || acts) {
    // 15 Nov (conversation use cases): "it costs £1000", "the ticket costs £60", "it'll cost about £900": a price said in the present
    // or future, with no spending word, is a quote, not money spent. spendAt reads the verb itself as an item word, so it is checked
    // here first. Only when it is the one amount in the text. FAIL-SAFE: "lunch cost £12" (past) and "it cost me £50" still log.
    if (!acts && !strong && QUOTE_BEFORE.test(before) && moneyMentions(t).length === 1) return 'answer';
    const [, partEnd] = partAround(t, parts, reading.at);
    let k: NotSpendKind | 'unsure' | null | undefined;
    if (SAVE_BEFORE.test(before) || (PUT_BEFORE.test(before) && ASIDE_AFTER.test(after))) k = held('answer'); // saved, not spent
    // Known-bugs fix (20 Nov 2026): money paid INTO their own account or savings ("deposited £50", "paid in £50", "paid £50 into my
    // account") was logged as spending. It is the person's own money moved, never a spend. (Naming a savings place, "paid £50 into
    // savings", is read earlier as money for a goal: parseRules.) FAIL-SAFE: only these shapes; "paid £200 deposit on the flat" and
    // "£30 deposit for the venue" are still spends.
    // (With another amount in the text, "paid in £50 and spent £10 on lunch", which is which is asked: never one dropped quietly.)
    // ("deposited £50 for the flat", "paid in £20 at the pub": a deposit paid on something, or a spend said oddly: asked, never dropped.)
    else if (DEPOSITED_BEFORE.test(before) || (PAID_BEFORE.test(before) && PAID_IN_AFTER.test(after))) {
      k = moneyMentions(t).length > 1 || (!PAID_IN_AFTER.test(after) && DEPOSIT_FOR_AFTER.test(after)) ? 'unsure' : 'answer';
    }
    else if (withdrawnAt(t, at)) { // cash taken out, not spent yet; "took £5 out of my wallet for a coffee" asks
      k = CASH_FOR_AFTER.test(t.slice(reading.end, Math.max(reading.end, partEnd))) ? 'unsure' : held('answer');
    } else if (!strong && (/\bbalance\b/.test(t) || BALANCE_AFTER.test(after) || HAVE_BEFORE.test(before))) { // money the person has
      // "£5 on me for the bus", "£15 cash in hand": maybe paid, maybe held. Without "I've got / I have" before it, ask.
      k = !HAVE_BEFORE.test(before) && PAID_HELD_AFTER.test(after) && !here ? 'unsure' : held('answer');
    } else if (!acts && PRICE_BEFORE.test(before)) k = held('answer'); // a price quoted ("a pint is £6 here"; "my balance is £300 after paying £50" asks)
    if (k !== undefined) return k;
  }
  // Known-bugs fix (20 Nov 2026): an invoice they SENT is money coming in; "invoice £200" with no doing word does not say whether they
  // paid it or sent it, so it is asked about. "paid the £200 invoice" is still a spend. FAIL-SAFE: unsure logs nothing.
  if (INVOICE_SENT.test(t) && !owned) return 'money_in';
  // ("deposit £50" and nothing more: a deposit paid on something, or money paid in? Not said: ask.)
  if (!acts && /\bdeposit\s+$/.test(before) && !after.trim()) return 'unsure';
  if (!acts && /\binvoices?\b/.test(t)) return 'unsure';
  if (reading.plan) return 'plan';
  if (OTHER_DAY.test(withoutYesterday(t, today))) return 'other_day'; // a yesterday-only sentence is dated instead (DATED_SPEND)
  return null;
}

/** Words that may start a sentence or stand for the speaker: never a payee. */
const NOT_A_PAYEE = new Set(['i', "i'm", 'im', "i've", 'ive', "i'd", "i'll", 'my', 'the', 'a', 'an', 'our', 'his', 'her', 'their', 'me', 'him', 'them', 'us', 'it', 'that', 'this']);

/**
 * May a sentence that is not a spend ("£650 is my rent", "my salary is £2000 a month", "she owes me £30") be taken as the answer to the
 * question that is waiting? Only when it is about THAT question's money:
 *  - every figure in it is a figure the question itself names ("that £200 was my wages" to "J SMITH has sent you £200 ..."), and
 *  - every payee it names (a capitalised name, or the word after "from") is named in the question too.
 * (A sentence with no figure never reaches here: "that's my salary" / "it's pay from work" answer as free text, as they always did.)
 * FAIL-SAFE (a remembered answer): a sentence about other money applied to the waiting question would file the wrong payee (J SMITH
 * counted as income because "my salary is £2000"). Unsure means NOT an answer: the sentence gets its own one-line not-spend reply, nothing
 * is recorded and the question stays asked (it can be answered next). A question that names no amount takes no figure.
 */
function answersWaiting(raw: string, t: string, q: Question, reading: Reading): boolean {
  const asked = normaliseText(q.prompt);
  const named = new Set(moneyMentions(asked).map((m) => m.pence));
  const figures = [reading.pence, ...(reading.conflict !== undefined ? [reading.conflict] : []), ...moneyMentions(t).map((m) => m.pence)];
  if (!figures.every((p) => named.has(p))) return false;
  const askedWords = new Set(asked.split(' '));
  const words = String(raw).trim().split(/\s+/);
  const payees = [
    ...words.slice(1).filter((w) => /^\p{Lu}/u.test(w)).map((w) => normaliseText(w)),
    ...[...t.matchAll(/\bfrom\s+(?:(?:my|the|a|an|our|his|her|their)\s+)?([\p{L}'&-]+)/gu)].map((m) => m[1]),
  ].filter((w) => w && !NOT_A_PAYEE.has(w));
  if (!payees.every((w) => askedWords.has(w))) return false;
  return namesNobodyElse(raw, askedWords);
}

/** Doing words for money passing between people: whoever stands next to one is a payee. */
const GIVING_VERB = /^(?:pay|pays|paying|paid|send|sends|sending|sent|give|gives|giving|gave|owe|owes|owing|owed|lend|lends|lending|lent|loan|loans|loaned|transfer|transfers|transferred|transferring)$/;
/** Words that name nobody: the speaker, "it/that/this", articles and a few fillers. */
const NOBODY = new Set(['i', "i'm", 'im', 'me', 'my', 'it', "it's", 'its', 'that', "that's", 'thats', 'this', 'the', 'a', 'an', 'our', 'us', 'back', 'also', 'still', 'usually', 'always', 'just', 'now',
  'is', 'was', 'are', 'were', 'be', 'been']);
/** A job or pay word, allowed only straight after "my", "the" or "our" ("my job pays me", "the rent"). */
const OWN_MONEY_WORD = new Set(['job', 'work', 'employer', 'company', 'workplace', 'firm', 'wages', 'wage', 'salary', 'pay', 'rent', 'allowance', 'bills']);
const POSSESSIVE = new Set(['my', 'the', 'our']);

/**
 * Does a sentence that passes money between people ("Tesco pays me £200", "Sam owes me £200", "I owe Sam £200") name only the speaker
 * and the question's own payee? Every word before a giving word (in the same part of the sentence) and every word after it up to the
 * amount must name nobody (NOBODY), be "my/the/our <job or pay word>", or be a word of the question itself ("J Smith pays me £200").
 * FAIL-SAFE (a remembered answer): no list of names can be complete and people type names in lowercase, so this does not look for
 * names; it allows only words known to name nobody else. Unsure means NOT an answer: the sentence gets its own line and the question
 * stays asked (at worst the person is asked once more). A sentence with no giving word ("that £200 was my wages") is not affected.
 */
function namesNobodyElse(raw: string, askedWords: Set<string>): boolean {
  for (const part of String(raw).split(/[,;!?]+|\.(?=\s|$)/)) {
    const words = normaliseText(part).split(' ').filter(Boolean);
    const ok = (k: number) => {
      const w = words[k];
      return NOBODY.has(w) || askedWords.has(w) || /^[£₦$€\d]/.test(w) || (OWN_MONEY_WORD.has(w) && k > 0 && POSSESSIVE.has(words[k - 1]));
    };
    for (let i = 0; i < words.length; i++) {
      if (!GIVING_VERB.test(words[i])) continue;
      for (let k = 0; k < i; k++) if (!ok(k)) return false;
      for (let k = i + 1; k < words.length && !/^[£₦$€\d]/.test(words[k]); k++) if (!ok(k)) return false;
    }
  }
  return true;
}

/**
 * Hardening A3 (LLM-2): the yes or no a rule can see in the text: the whole text, or its first one to three words with nothing after them
 * that turns it ("yeah go on then", "nah not now"; never "yes but not that one"). Null when there is none: a model's "confirm" or
 * "decline" is then not taken (router.ts verifyLlm).
 */
export function yesNoOf(raw: string): 'confirm' | 'decline' | null {
  const t = normaliseText(String(raw ?? '')).trim();
  if (YES_RE.test(t)) return 'confirm';
  if (NO_RE.test(t)) return 'decline';
  const a = answerOf(raw);
  if (a?.type === 'confirm' || a?.type === 'decline') return a.type;
  const words = t.split(' ').filter(Boolean);
  for (let k = Math.min(3, words.length - 1); k >= 1; k--) {
    const head = words.slice(0, k).join(' ');
    const rest = words.slice(k).join(' ');
    if (YES_RE.test(head) && !/\b(?:but|not|no|never|don'?t|dont|isn'?t|wasn'?t|nah|nope|cancel|wait|unless|depends|maybe|sort of|kind of)\b/.test(rest)) return 'confirm';
    if (NO_RE.test(head) && !/\b(?:but|yes|yeah|actually|wait|unless|depends|maybe)\b/.test(rest)) return 'decline';
  }
  return null;
}

/**
 * "Yeah that works, and I want to set a goal…": a yes or no to the waiting
 * question followed by something else. Returns the reply and the rest (raw), or
 * null when the message isn't shaped like that.
 */
export function splitLeadingReply(raw: string): { reply: 'confirm' | 'decline'; rest: string } | null {
  if (answerOf(raw)) return null; // (fix round 3: "yeah go on" is one answer, not a yes and then something else)
  const words = String(raw ?? '').trim().split(/\s+/);
  for (let k = Math.min(4, words.length - 2); k >= 1; k--) {
    const head = normaliseText(words.slice(0, k).join(' '));
    // (Review fix 4 sweep: polite words after the yes / no, "yeah go on, …", "yes thanks and …", "no thanks, …", are part of the reply.)
    const rest = words.slice(k).join(' ').replace(/^[\s,.;:!-]+/, '')
      .replace(/^(?:(?:go on|go ahead|go for it|do it|save it|start it|thanks|thank you|cheers|ta|please|pls|ok|okay|sure|not now|not today)\b[\s,.;:!-]*)+/i, '')
      .replace(/^(?:(?:and|also|plus|but|then|oh and)\s+)+/i, '');
    if (rest.split(/\s+/).filter(Boolean).length < 2) continue;
    const reply = YES_RE.test(head) ? 'confirm' : NO_RE.test(head) ? 'decline' : null;
    if (!reply) continue;
    // "yeah that works": both words are a yes, so drop any further yes (or no) words too.
    const more = splitLeadingReply(rest);
    return { reply, rest: more && more.reply === reply ? more.rest : rest };
  }
  return null;
}

/** Likely meanings of a message the rules were not sure about (best first). */
function weakSignals(t: string, amount: Pence | null): Intent[] {
  const out: Intent[] = [];
  const add = (i: Intent) => { if (!out.some((o) => intentKey(o) === intentKey(i))) out.push(i); };
  if (amount !== null) add({ type: 'log_spend', amount });
  if (/\b(spend|afford|allow|allowed|today|daily|much|budget)\b/.test(t)) add({ type: 'spend_today' });
  if (/\b(week|left|doing|status|so far|spent|remaining|track)\b/.test(t)) add({ type: 'week_status' });
  if (/\b(bill|bills|due|pay|paying|coming|going out|rent|subscription|subscriptions)\b/.test(t)) add({ type: 'upcoming_bills' });
  if (/\b(goal|goals|save|saving|savings|target)\b/.test(t)) add({ type: 'goals_list' });
  if (/\b(remind|reminder|reminders|morning)\b/.test(t)) add({ type: 'daily_on' });
  if (/\b(how|why|work|worked)\b/.test(t)) add({ type: 'explain' });
  if (/\b(help|what can|menu)\b/.test(t)) add({ type: 'help' });
  return out;
}

/** Words a goals question may end with ("my goals atm", "what goals do I have currently"). */
const GOALS_TAIL = String.raw`(?:\s+(?:atm|rn|right now|now|currently|at the moment|at the min|so far|then|again|pls|please|thanks|lol|going|doing|looking|looking like|coming along|status|update|progress|list|please))*`;
const GOALS_ASK: RegExp[] = [
  // "what are my goals atm", "whats my goals looking like", "what r my savings goals", "which goals have i got"
  new RegExp(String.raw`^(?:what|which|wat|wot|whats|what's|wats)(?:\s+(?:are|r|is|were))?(?:\s+(?:my|me|all my|all of my))?\s+(?:current\s+|savings?\s+)?goals?(?:\s+(?:do|have|did|hav)\s+i(?:\s+(?:have|got|hav|set|set up|got going))?(?:\s+got)?)?${GOALS_TAIL}$`),
  // "do i have any goals", "have i got any goals", "have i set any goals"
  new RegExp(String.raw`^(?:do|have|did)\s+i(?:\s+(?:have|got|hav|set|set up|still have))?(?:\s+got)?\s+(?:any|some|my)?\s*(?:savings?\s+)?goals?(?:\s+(?:set|set up|on|going|running))?${GOALS_TAIL}$`),
  // "my goals atm", "my savings goals please"
  new RegExp(String.raw`^(?:my|me)\s+(?:savings?\s+)?goals?${GOALS_TAIL}$`),
  // "show me my goals", "can i see my goals", "list my goals pls", "give me my goals"
  new RegExp(String.raw`^(?:(?:can|could|may)\s+i\s+)?(?:show|list|see|check|view|give|send|pull up)(?:\s+(?:me|us))?(?:\s+(?:all|all of|both of))?\s+(?:my|the|me my)\s+(?:current\s+|savings?\s+)?goals?${GOALS_TAIL}$`),
  // "how are my goals looking", "hows my savings goals"
  new RegExp(String.raw`^(?:how|hows|how's)(?:\s+(?:are|is|r))?\s+(?:my|all my)\s+(?:savings?\s+)?goals?${GOALS_TAIL}$`),
  // "how close am i to my goals", "how far off my goals am i", "where am i with my goals", "how am i doing on my goals"
  /^(?:how close am i to|how far am i from|where am i (?:with|at with|on)|how am i (?:doing|getting on) (?:on|with)) (?:my|all my) (?:savings? )?goals?$/,
  // "what am i saving for", "what am i saving up for", "remind me what im saving for", "what's my saving for"
  /^(?:remind me )?what (?:am i|i'?m|im|are we) sav(?:ing|in) (?:up )?(?:for|towards?)(?: again| atm| rn| right now| now)?$/,
];

/** Owner phone test, 17 Nov 2026: a plain ask to see their goals, in everyday words. Never with "your", an amount or a doing word. */
export function goalsListAsk(t: string): boolean {
  if (/\b(?:your|ur|you)\b/.test(t) || /\b(?:set|start|new|create|add|make|cancel|delete|remove|drop|scrap|stop)\s+(?:a|an|another|my|the)?\s*(?:new\s+)?goal/.test(t)) return false;
  return GOALS_ASK.some((re) => re.test(t));
}

/** Does this text clearly ask for one of the "other" intents (not an answer to a question)? */
export function parseRules(raw: string, ctx: RulesContext): Res {
  return withShop(parseRulesRead(raw, ctx), normaliseText(raw ?? ''));
}

function parseRulesRead(raw: string, ctx: RulesContext): Res {
  const base = normaliseText(raw ?? '');
  if (!base) return res({ type: 'unknown' }, 0);
  const hasQ = (raw ?? '').includes('?');
  const { text: t, start } = stripFillerAt(base);
  const amount = amountOf(t);
  const hasContext = Boolean(ctx.pendingQuestion || ctx.flow);

  // Exact short forms
  if (/^(?:skip|skip it|skip this|skip that|pass|not sure|dont know|don't know|no idea|no rush|none|not bothered|no date)$/.test(t)) {
    return res({ type: 'answer', questionId: ctx.pendingQuestion?.id, freeText: 'skip' }, 0.95);
  }
  if (PAUSE_RE.test(t)) return res({ type: 'pause' }, 0.97);
  if (RESUME_RE.test(t)) return res({ type: 'resume' }, 0.97);

  // Daily reminders: needs the word daily/morning plus an on or off word.
  if (/\b(daily|every morning|each morning|morning (?:text|texts|reminder|reminders|message|messages|nudge|update))\b/.test(t)
    && !/\b(amount|allowance|budget|spend|limit|figure|number|how much|what)\b/.test(t)) {
    if (/\b(off|disable|stop|cancel|no more|don'?t|dont|unsubscribe|quit|switch off|turn off|not)\b/.test(t)) return res({ type: 'daily_off' }, 0.95);
    if (/\b(on|enable|start|yes|switch on|turn on|please|send|want|give)\b/.test(t)) return res({ type: 'daily_on' }, 0.95);
    return res({ type: 'unknown' }, 0.35, [{ type: 'daily_on' }, { type: 'daily_off' }], true);
  }

  // Numbered replies and yes/no
  const num = t.match(NUMBER_RE);
  if (num) return res({ type: 'answer', questionId: ctx.pendingQuestion?.id, optionKey: num[1] }, hasContext ? 0.97 : 0.9);
  if (NUMBER_WORD_RE.test(t) && hasContext) {
    return res({ type: 'answer', questionId: ctx.pendingQuestion?.id, optionKey: NUMBER_WORD_KEY[t] }, 0.9);
  }
  // Fix round 3 (C2, H3): the one shared reader (answerOf): "yeah go on", "yes go for it", "yh", "yes that's right" are a yes here too.
  const yn = hasQ ? null : answerOf(base);
  if (yn?.type === 'confirm') return res({ type: 'confirm' }, 0.95);
  if (yn?.type === 'decline') return res({ type: 'decline' }, 0.95);
  if (yn?.type === 'option' && hasContext) return res({ type: 'answer', questionId: ctx.pendingQuestion?.id, optionKey: yn.key }, 0.9);

  // Small talk, help, explain
  if (GREETING_RE.test(base)) return res({ type: 'smalltalk' }, 0.9);
  if (THANKS_RE.test(base) || THANKS_RE.test(t)) return res({ type: 'smalltalk' }, 0.9);
  if (HELP_RE.test(t)) return res({ type: 'help' }, 0.95);
  if (/\bwhy\b/.test(t) || /\bhow did you (?:work|get|calculate|come up|figure|know)/.test(t)
    || /\bhow (?:is|was|'?s) (?:that|it|this) (?:worked|calculated|figured|worked out)/.test(t)
    || /\bhow do you (?:know|work (?:it|that) out|calculate)/.test(t) || /^(?:explain|explain that|explain please|show (?:me )?(?:the )?(?:maths|math|working|workings))$/.test(t)) {
    return res({ type: 'explain' }, 0.92);
  }

  // Hardening C15 / C17 (rig T1 GOAL-10, SPEND-16; T2 SPLIT-5): wanting, sending to someone and being paid back are never a spend.
  {
    // "Jay paid me back 10" (a bare figure, which amountOf leaves alone): money in, whatever the figure's form.
    const paid = SOMEONE_PAID.exec(String(raw ?? '').trim().replace(/[.!]+$/, ''));
    if (paid && !NOT_A_PERSON.test(paid[1]) && /\b(?:me|back)\b/.test(t)) return notSpendRes('money_in', parseBareAmount(t.replace(/^.*\s/, '')) ?? amount ?? undefined);
  }
  if (amount !== null && !hasQ && !questionOrNegative(t, raw)) {
    const told = notSpendWords(t, raw);
    if (told === 'unsure') return { ...res({ type: 'unknown' }, 0.2), unsure: true }; // "Jay paid 10": paid you back, or for something? ask
    if (told) return notSpendRes(told, amount);
  }

  // Terra fix (20 Nov 2026, T5#36): "convert 100 pounds to euros", "how much is £50 in dollars": a sum, never a spend (the router says so).
  if (CONVERT_ASK.test(t)) return res({ type: 'unknown' }, 0.2);

  // Putting money into a goal (before goal creation: 'put £20 in holiday')
  if (amount !== null) {
    const amt = `(?:${moneySource()}|\\d[\\d,]*(?:\\.\\d{1,2})?)`;
    const put = t.match(new RegExp(`\\b(?:put|add(?:ed)?|mov(?:e|ed)|pop(?:ped)?|stick|stuck|transfer(?:red)?|chuck(?:ed)?|throw|threw)\\s+(?:in\\s+)?(?:another\\s+)?${amt}\\s+(?:in|into|to|towards?|onto)\\s+(?:my\\s+|the\\s+|our\\s+)?(.+)$`))
      ?? t.match(new RegExp(`\\b(?:save|set aside|put aside|stash)\\s+${amt}\\s+(?:into|towards?)\\s+(?:my\\s+|the\\s+|our\\s+)?(.+)$`))
      ?? t.match(new RegExp(`^${amt}\\s+(?:in|into|to|towards?)\\s+(?:my\\s+|the\\s+)?(.+?)(?:\\s+(?:goal|pot|fund))?$`))
      // Known-bugs fix (20 Nov 2026): "paid £50 into savings", "deposited £50 into my ISA" were logged as spending. Only a savings
      // place by name (never "paid £5 in tesco", "paid £20 into the kitty"): read exactly as "put £50 into savings" is.
      ?? t.match(new RegExp(`\\b(?:paid|payed|deposit(?:ed)?)\\s+${amt}\\s+in ?to\\s+(?:my\\s+|the\\s+|our\\s+|a\\s+)?(${SAVINGS_PLACE}.*|.+\\s(?:pot|fund|goal|savings|isa|saver))$`));
    if (put && !hasQ) {
      const goalName = cleanGoalName(put[1]);
      return res({ type: 'goal_add_money', ...(goalName ? { goalName } : {}), amount }, 0.9);
    }
  }

  // Goals
  if (/^(?:my )?goals?$|^(?:show|list|see|check|view|what are|how are|how'?s|hows|how is)(?: me)?(?: all)?(?: of)? (?:my )?(?:savings? )?goals?(?: going| doing)?$/.test(t)
    || /\bhow much (?:have i|did i|i'?ve) (?:saved|put (?:away|aside))\b/.test(t) || /^(?:my )?savings$/.test(t) || (amount === null && goalsListAsk(t))) {
    return res({ type: 'goals_list' }, t === 'goal' ? 0.6 : 0.92, t === 'goal' ? [{ type: 'set_goal' }] : undefined);
  }

  // Questions about today / the week / bills
  const dayWords = /\b(today|tonight|a day|per day|each day|daily|now)\b/.test(t);
  if (/\bwhat can i spend\b/.test(t) || /\bhow much (?:can|could|may) i spend\b/.test(t) || /\bhow much (?:do i have|have i got|am i (?:allowed|able) to spend|can i have)\b/.test(t)
    || /\b(?:today'?s?|daily|my day'?s?|per day|a day) (?:amount|allowance|budget|spend|limit|figure|number)\b/.test(t)
    || /^(?:today|spend today|what today|my daily|daily amount|daily budget|todays amount|today'?s amount)$/.test(t)
    || /\bwhat'?s my (?:daily|day)\b/.test(t) || (/^(?:what|how much)\b/.test(t) && /\btoday\b/.test(t) && /\b(spend|have|got|left|allowed|budget|allowance)\b/.test(t))) {
    if (/\bweek\b/.test(t) && !dayWords) return res({ type: 'week_status' }, 0.85);
    return res({ type: 'spend_today' }, 0.93);
  }
  if (/\bhow(?:'?s| is| am i| are we| was)\b.*\b(?:doing|going|week|looking|tracking)\b/.test(t)
    || /\bhow much (?:have i|did i|i'?ve|i have) (?:spent|spend|used)\b/.test(t)
    || /\bhow much\b.*\b(?:left|remaining|spare)\b/.test(t)
    || /^(?:status|my week|this week|week|my status|summary|balance|my balance|progress|how much left|what'?s left|whats left)$/.test(t)
    || /^(?:what'?s|whats|what is|show me|how is|how'?s|hows) (?:my|the) week(?: (?:looking|like|looking like|at|so far|been))?$/.test(t)
    || /\bwhat'?s (?:left|remaining)\b/.test(t) || /\bam i (?:on track|ok|okay|over|under|doing ok|overspending)\b/.test(t) || /\bweek so far\b/.test(t)) {
    if (/\btoday\b/.test(t) && /\b(left|remaining|spare)\b/.test(t)) return res({ type: 'spend_today' }, 0.85);
    return res({ type: 'week_status' }, 0.92);
  }
  if (amount === null && (/\b(?:bills?|coming out|going out|upcoming|direct debits?|standing orders?)\b/.test(t)
    || /\bwhat'?s due\b|\bwhat do i (?:owe|have to pay)\b|\b(?:due|payments?) (?:this|next|today|tomorrow)\b|\bwhen (?:is|are) (?:my|the)\b.*\bdue\b/.test(t))) {
    return res({ type: 'upcoming_bills' }, 0.9);
  }

  // Starting a goal
  const questionish = hasQ || questionOrNegative(t, raw) || affordUnmarked(t);
  if (/^(?:new|start|set|create|add|make)(?: me)?(?: a| another| my)?(?: new)?(?: savings?)? goal$|^(?:i )?(?:want|need|would like|'?d like) (?:to )?(?:set|start|make|create) (?:a )?(?:new )?(?:savings? )?goal$/.test(t)) {
    return res({ type: 'set_goal' }, 0.92);
  }
  const startsGoal = /\b(?:set|start|make|create|open)\s+(?:me\s+)?(?:up\s+)?(?:a\s+|an\s+|another\s+|my\s+)?(?:new\s+)?(?:savings?\s+)?(?:goal|pot|fund)\b|^(?:please\s+)?add\s+(?:a\s+|an\s+|another\s+)?(?:new\s+)?(?:savings?\s+)?(?:goal|pot)\b/.test(t)
    || (amount !== null && /^(?:new\s+)?(?:savings?\s+)?(?:goal|pot)\b/.test(t));
  // "I need £200 for my mum's birthday", "want to go to Italy, need about £500": money wanted, not spent.
  const wantsMoneyFor = (parseMoney(t) ?? amount) !== null && /\b(?:need|needs|want|wanna|hoping|trying|gotta)\b/.test(t)
    && /\b(?:for|towards?|to (?:go|travel|fly|visit|get away))\b/.test(t) && !SPEND_VERB.test(t);
  const saveWords = /\b(?:save|saving|savings goal|put aside|set aside|put away|putting away|stash away|squirrel away|save up)\b/.test(t);
  if (!questionish && (startsGoal || saveWords || wantsMoneyFor) && !MONEY_IN.test(t) && !OWED.test(t)) {
    const g = parseGoalPhrase(t, ctx.today, raw);
    const intent: Intent = {
      type: 'set_goal',
      ...(g.name ? { name: g.name } : {}),
      ...(g.target ? { target: g.target } : {}),
      ...(g.targetDate ? { targetDate: g.targetDate } : {}),
    };
    const known = Number(Boolean(g.name)) + Number(Boolean(g.target));
    return res(intent, known >= 1 ? 0.9 : 0.75);
  }

  // A bare amount while a question is waiting is most likely the answer to it
  if (ctx.pendingQuestion && parseBareAmount(t) !== null) {
    return res({ type: 'answer', questionId: ctx.pendingQuestion.id, freeText: raw.trim() }, 0.75);
  }

  // What counts as a spend (task 4.1). FAIL-SAFE: unsure means nothing is logged; the router says so in one line.
  const readParts = partStarts(raw ?? '', base, start);
  const reading = readAmount(t, readParts);
  const acts = ACTION.test(t);
  // U1 (task 8.6): a figure that cannot be read whole ('£10-15', '£ 1 500', '£1.5 m') logs nothing, and no line names a part of it. The
  // router asks (amountOf is null for it, so no model reading can log it either). FAIL-SAFE (a user's sentence).
  if (reading?.unclear && !questionish) return { ...res({ type: 'unknown' }, 0.2), unsure: true };
  if (reading && !questionish) {
    const why = notSpendKind(t, acts, reading, readParts, ctx.today);
    // A not-spend reason beside a spend that is not the amount picked (THE SPEND SIGNAL): ask, never "haven't counted".
    if (why === 'unsure') return { ...res({ type: 'unknown' }, 0.2), unsure: true };
    // "got £8 for my lunch": got it, or spent it? Not said: ask (FAIL-SAFE: never the money-in line, never dropped).
    if (!why && GOT_FOR_UNSURE().test(t) && !SPEAKER_OWNS.test(t.slice(0, reading.at))) return { ...res({ type: 'unknown' }, 0.2), unsure: true };
    // Two days in one sentence ("£10 yesterday and £5 today"): which amount is which day is not said, so ask (rework round 1).
    if (!why && withoutYesterday(t, ctx.today) !== withoutYesterdayRef(t) && TODAY_WORD.test(withoutYesterday(t, ctx.today))) return { ...res({ type: 'unknown' }, 0.2), unsure: true };
    // "spent £50 since yesterday", "£20 more than yesterday": which day, or which figure, is not said (YESTERDAY_UNCLEAR): ask.
    if (!why && YESTERDAY_UNCLEAR.test(t)) return { ...res({ type: 'unknown' }, 0.2), unsure: true };
    // A question is waiting and the text is not about doing something ("it's my rent, £650"): it is the answer, and the answer code reads
    // it, but only when the sentence is about THAT question's money (answersWaiting). Otherwise it gets its own not-spend line and the
    // question stays asked.
    if (why && ctx.pendingQuestion && !acts && answersWaiting(raw ?? '', t, ctx.pendingQuestion, reading)) {
      return res({ type: 'answer', questionId: ctx.pendingQuestion.id, freeText: raw.trim() }, 0.7);
    }
    if (why) return notSpendRes(why, reading.pence);
  }
  // Stash just asked something ("How much is your rent?") and nothing is waiting for the answer: "£650" or "650 rent" is that
  // answer, not a spend. FAIL-SAFE: a short reply with a number, right after a question, is never logged.
  if (ctx.justAsked && !acts && !questionish && /\d/.test(t) && t.split(' ').length <= 4) {
    return notSpendRes('answer', reading?.pence);
  }

  // A bare amount and a signed amount that disagree, and no doing word says which is the spend: log NOTHING and ask (both are offered).
  // The same for a price each (E1: the total, then the price) and two amounts spent (M1: the sum, then the first).
  // FAIL-SAFE: never pick one of two amounts for the person.
  // Fix round 5 (M4): never a summed option when the second figure is part of the first ("dinner was £60, my share was £30", "£40 shop
  // and £15 of that was booze") or while a question is open (with a split read-back open, "spent £8 on lunch and add £30 to holiday" was
  // "Log £38"): the parts are offered instead; with three or more figures, nothing is offered and it is asked about.
  const partsOnly = reading?.summed === true && (hasContext || PART_OF_WHOLE.test(t));
  if (partsOnly && !reading?.parts && !questionish) return { ...res({ type: 'unknown' }, 0.2), unsure: true };
  const pair = (partsOnly ? reading?.parts : undefined) ?? reading?.offer ?? (reading?.conflict !== undefined ? [reading.pence, reading.conflict] : undefined);
  if (pair && !questionish) {
    const on = yesterdayIn(t, ctx.today);
    const both: Intent[] = [{ type: 'log_spend', amount: pair[0], ...(on ? { day: on } : {}) }, { type: 'log_spend', amount: pair[1], ...(on ? { day: on } : {}) }];
    return res({ type: 'unknown' }, 0.4, both, true);
  }
  // E1 / M1 with no figure worth offering ('tickets £40 each', '£5 per person', 'paid £20, £5 change'): log nothing and ask. amountOf is
  // null for these, so no model reading can log the price on its own. FAIL-SAFE (a user's sentence).
  if (reading?.ask && !questionish) return { ...res({ type: 'unknown' }, 0.2), unsure: true };

  // Logging a spend. A bare number ('8.30', '5k', '12.05') says nothing about what it is: it needs a doing word ('spent 4.50').
  const loggable = reading && !reading.unclear && !reading.ask && !reading.offer && (reading.signed || acts) ? reading.pence : null;
  // Hardening C1 (rig T5): a spend is read only from a short sentence. A long text ending "spent 12 on lunch" logged £12 with a label made
  // of the filler; now it is asked about.
  // Fix round 2 (N5): "nearly spent £40 on a coat", "I'd spend £20 on that", "would've paid £25": no money was spent. The plan line;
  // nothing logged. (A negative governing the spend, or "…, glad I didn't", is the router's "haven't logged anything": spendNegated.)
  if (loggable !== null && !questionish && spendVerdict(raw ?? t) === 'not_done') return notSpendRes('plan', loggable);
  if (loggable !== null && !questionish && t.split(' ').length > 30) return { ...res({ type: 'unknown' }, 0.2), unsure: true };
  if (loggable !== null && !questionish) {
    const on = yesterdayIn(t, ctx.today);
    const label = labelFrom(on ? withoutYesterday(t, ctx.today) : withoutPastDay(withoutYesterdayRef(t), ctx.today), raw, loggable);
    // (How sure a spend with no spending word is still goes by every word left around the amount, as before the polish run: a long
    // sentence with no "spent" is asked about, whatever its label now is.)
    const labelWords = wordsAround(on ? withoutYesterday(t, ctx.today) : withoutPastDay(withoutYesterdayRef(t), ctx.today));
    // (Fix round 1, review finding 5: the category from every word around the amount, as before the label rewrite: never moved by it.)
    const basis = wordsLabel(on ? withoutYesterday(t, ctx.today) : withoutPastDay(withoutYesterdayRef(t), ctx.today));
    // (Merge M2, XR4-6: only reply words around the amount name no thing: asked about, as a bare "£40" is; never "£40 on no".)
    const around = basis.split(' ').filter(Boolean);
    const replyOnly = around.length > 0 && around.every((w) => REPLY_AROUND.test(w)) && around.some((w) => REPLY_HEAD.test(w));
    const intent: Intent = { type: 'log_spend', amount: loggable, ...(label && !replyOnly ? { label } : {}), ...(basis ? { category: guessCategory(basis) as Category } : {}), ...(on ? { day: on } : {}) };
    if (SPEND_VERB.test(t)) return res(intent, 0.9);
    if (labelWords >= 1 && labelWords <= 3 && !replyOnly) return res(intent, 0.85);
    if (labelWords === 0 || replyOnly) {
      const others = weakSignals(t, loggable).filter((i) => i.type !== 'log_spend');
      const alts: Intent[] = [{ type: 'goal_add_money', amount: loggable }, ...others];
      return res(intent, 0.55, alts.slice(0, 2), true);
    }
    return res({ type: 'unknown' }, 0.4, weakSignals(t, loggable), true);
  }

  // Free text answering a question or flow
  const open = questionish && t.split(' ').length >= 2;
  if (!open && (ctx.pendingQuestion || ctx.flow?.type === 'free_text_answer'
    || (ctx.flow?.type === 'goal' && ctx.flow.awaiting !== 'confirm'))) {
    return res({ type: 'answer', questionId: ctx.pendingQuestion?.id, freeText: raw.trim() }, 0.7);
  }

  // Hardening round 6 X item 2 (rig R5-T5 EDGE-5): a lone figure with no sign ("12", "12.50") is offered like "£12": log it, or add it to
  // a goal. Nothing is logged until they pick. (An open question or flow took it above; so did a question Stash just asked.)
  const lone = LONE_AMOUNT.test(t) ? parseBareAmount(t) : null;
  if (lone !== null) return res({ type: 'log_spend', amount: lone }, 0.55, [{ type: 'goal_add_money', amount: lone }], true);

  const alternatives = weakSignals(t, loggable);
  return res({ type: 'unknown' }, alternatives.length ? 0.3 : 0.15, alternatives);
}

/** Terra fix (20 Nov 2026, T5#36): a currency conversion asked for: never a spend. */
export const CONVERT_ASK = /^(?:can you |could you |pls |please )?(?:convert|exchange|change)\b.*\b(?:to|into|in)\s+(?:euros?|eur|dollars?|usd|naira|yen|pesos?|francs?|rupees?|lira|zloty|dirhams?|pounds?|gbp|sterling)\b|^(?:how much|what) is [£€$]?\d[\d,.]*(?:\s?(?:pounds?|quid|euros?|dollars?))? (?:in|to) (?:euros?|eur|dollars?|usd|naira|yen|pounds?|gbp)\b/;

/** Round 6 X item 2: the whole text is one figure, with or without a currency sign ("12", "£12", "12.50", "1,200"). */
export const LONE_AMOUNT = /^[£$€₦]?\s?\d[\d,]*(?:\.\d{1,2})?$/;

/** Round 6 X item 2: is this text a lone amount ("12", "£12.50")? Read by rule; the model is never asked about one. */
export function isLoneAmount(raw: string): boolean {
  const t = normaliseText(raw).replace(/[.!]+$/, '').trim();
  return LONE_AMOUNT.test(t) && parseBareAmount(t) !== null;
}

// ---------------------------------------------------------------------------
// Undo and correct (task 4.2)
// ---------------------------------------------------------------------------
//
// "undo", "that's wrong", "that was rent, not spending", "make that £15", "the £12 was food, not transport", "that was yesterday".
// Read by rules only (no model), and only whole short sentences: a correction changes the person's own record, so a sentence that is
// merely LIKE one ("it was my rent" as the answer to a question) must not be taken for it. Every amount a correction names is read
// by the existing bare-amount reader (parseBareAmount), never invented. FAIL-SAFE (a user's sentence): anything these patterns do not
// match as a whole is not a correction; the router then treats it as it always did.

/** What the item really was, when it was not spending. */
export type CorrectionKind = 'rent' | 'bill' | 'income' | 'savings' | 'own' | 'other';
export type TxnCorrection =
  | { type: 'kind'; kind: CorrectionKind; amount?: Pence; explicit: boolean }
  /** Fix round 4 (H-5): `label`: "the lunch was £14 not £12" names the spend by its label; only a recent spend of the person's own with that label is the one. */
  | { type: 'amount'; to: Pence; from?: Pence; label?: string; explicit: boolean }
  | { type: 'category'; to: Category; from?: Category; amount?: Pence; explicit: boolean }
  | { type: 'day'; day: IsoDay; word: string; amount?: Pence; explicit: boolean };
/**
 * `explicit`: the sentence carries enough to be a correction even while a question is waiting (it names the amount, says "not spending",
 * "not X", "make that", "should be"). A bare "it was £15" or "it was for food" is not: with a question waiting it is that question's answer.
 */
export type Correction =
  | { type: 'undo'; older: boolean }
  /** "undo the £12 lunch", "undo the £20 in Holiday", "undo my answer": names the change, so it need not be the last thing that happened. */
  | { type: 'undo_ref'; amount?: Pence; words: string[]; /** Fix round 4 (item 11): "undo the coffee": only a word or two naming a recent spend ('undo' when the word was undo). */ label?: 'undo' | 'other' }
  | { type: 'wrong'; fix?: TxnCorrection }
  | TxnCorrection;

const UNDO_RE = new RegExp(
  "^(?:undo(?: (?:that|it|this|the last(?: one| thing| entry| change)?|last (?:one|thing|entry|change)|my last(?: one| entry)?))?"
  + "|take (?:that|it) back"
  + "|(?:delete|remove) (?:that|it|the last(?: one| thing| entry)?|last (?:one|entry))"
  + "|scrap that"
  + "|that was a mistake(?: sorry| my bad)?)$",
);
const UNDO_OLDER_RE = /^undo (?:the )?(?:(?:one|thing|entry|change) before(?: that| the last(?: one)?| it| this)?|previous(?: one| thing| entry| change)?)$/;
const WRONG_RE = new RegExp(
  "^(?:(?:no|nope|nah)\\s+)?(?:(?:that|it)(?:'?s|\\s+(?:is|was))\\s+(?:wrong|incorrect|not right|not correct|not what i (?:said|meant))"
  + "|(?:that|it)\\s+(?:isn'?t|wasn'?t|is not|was not)\\s+(?:right|correct|what i (?:said|meant)))(?:\\s+(.*))?$",
);

const AMT_SRC = `(?:[£₦$€]\\s?\\d[\\d,]*(?:\\.\\d{1,2})?[km]?|\\d[\\d,]*(?:\\.\\d{1,2})?(?:\\s?(?:quid|pounds?|naira|gbp|ngn))?)`;
const AMT = `(${AMT_SRC})`;
const UNDO_REF_RE = new RegExp(`^(?:undo|delete|remove|scrap|take back)\\s+(?:the\\s+|my\\s+)?(?:${AMT}(?:\\s+(.+))?|(.+\\s+goal)|(answer))$`);
const UNDO_LABEL_RE = /^(?:undo|delete|remove|scrap|take off|take back|get rid of)\s+(?:the|my|that)\s+([a-z][a-z']{1,20}(?: [a-z][a-z']{1,20})?)(?:\s+(?:one|spend|please|pls|thanks))?$/;
const REF_STOP = new Set(['on', 'in', 'for', 'to', 'into', 'the', 'a', 'an', 'my', 'some', 'of']);
const BE = "(?:that|it|this)(?:'?s|\\s+(?:is|was))?";

const amountToken = (tok: string | undefined): Pence | undefined => (tok === undefined ? undefined : (parseBareAmount(tok) ?? undefined));

const AMOUNT_FORMS: { re: RegExp; to: number; from?: number; explicit: boolean }[] = [
  // "make that £15", "change it to £15"
  // (Open items, 19 Nov: "log it as £15", "put it down as £15", "count it as £15": the last spend's new amount, never "£15 on as".)
  { re: new RegExp(`^(?:log|put|record|count|enter|save|mark|have)\\s+(?:that|it|this|the last one)(?:\\s+down)?\\s+as\\s+${AMT}$`), to: 1, explicit: true },
  { re: new RegExp(`^(?:make|change|set|update|correct|fix|amend)\\s+(?:that|it|this|the last one)(?:\\s+(?:to|be|into|as))?\\s+${AMT}$`), to: 1, explicit: true },
  // "it was £15 not £12"
  // (fix round 3, item 10: "actually it was £18 not £12", "sorry it was £18 not £12")
  { re: new RegExp(`^(?:(?:actually|sorry|oops|oh|no|wait)\\s+)?${BE}\\s+(?:(?:actually|really|only|about)\\s+)?${AMT}\\s+not\\s+${AMT}$`), to: 1, from: 2, explicit: true },
  // "it should be £15 (not £12)"
  { re: new RegExp(`^(?:(?:that|it|this)\\s+)?(?:should be|should have been|should'?ve been|shouldve been|was meant to be|is meant to be)\\s+${AMT}(?:\\s+not\\s+${AMT})?$`), to: 1, from: 2, explicit: true },
  // "actually £15", "it was actually £15"
  { re: new RegExp(`^(?:${BE}\\s+)?actually\\s+${AMT}$`), to: 1, explicit: true },
  // "the £12 should be £15", "the £12 was actually £15"
  { re: new RegExp(`^(?:the\\s+)?${AMT}\\s+(?:should be|should have been|should'?ve been|was actually|is actually|was really)\\s+${AMT}$`), to: 2, from: 1, explicit: true },
  // "it was £15": bare, so not a correction while a question is waiting
  { re: new RegExp(`^${BE}\\s+${AMT}$`), to: 1, explicit: false },
  // Fix round 5 (M5): "it came to £16", "it cost £16": bare too (with "actually" round it, it is a correction)
  { re: new RegExp(`^(?:that|it|this)\\s+(?:came to|cost)\\s+${AMT}$`), to: 1, explicit: false },
];

const CAT_NAMES: [RegExp, Category][] = [
  [/^foods?$/, 'Food'], [/^transport$/, 'Transport'], [/^housing$/, 'Housing'], [/^bills?$/, 'Bills'], [/^shopping$/, 'Shopping'],
  [/^entertainment$/, 'Entertainment'], [/^health$/, 'Health'], [/^subscriptions?$/, 'Subscriptions'], [/^savings?$/, 'Savings'], [/^other$/, 'Other'],
];
/** A word or two for a category: a category's own name, or what guessCategory knows ('taxi', 'lunch'). Anything else is undefined: never guessed. */
function categoryFromWords(words: string | undefined): Category | undefined {
  const w = (words ?? '').trim().replace(/^(?:the|a|an|my|some)\s+/, '');
  if (!w) return undefined;
  for (const [re, c] of CAT_NAMES) if (re.test(w)) return c;
  const guessed = guessCategory(w);
  return guessed === 'Other' ? undefined : guessed;
}
const CAT_LEAD = '(?:for\\s+|under\\s+|in\\s+|as\\s+|a\\s+|an\\s+|the\\s+)?';
const CAT_FORMS: { re: RegExp; to: number; from?: number; amount?: number; explicit: boolean }[] = [
  // "the £12 was for food, not transport"
  { re: new RegExp(`^the\\s+${AMT}\\s+(?:was|is|were)\\s+(?:actually\\s+)?${CAT_LEAD}([a-z]+(?: [a-z]+)?)(?:\\s+not\\s+${CAT_LEAD}([a-z]+(?: [a-z]+)?))?$`), amount: 1, to: 2, from: 3, explicit: true },
  // "that was food, not transport"
  { re: new RegExp(`^${BE}\\s+(?:actually\\s+)?${CAT_LEAD}([a-z]+(?: [a-z]+)?)\\s+not\\s+${CAT_LEAD}([a-z]+(?: [a-z]+)?)$`), to: 1, from: 2, explicit: true },
  // "make that food", "put it under transport"
  { re: new RegExp(`^(?:make|put|file|move|change)\\s+(?:that|it|this)\\s+(?:(?:under|in|into|to|as)\\s+)?([a-z]+(?: [a-z]+)?)$`), to: 1, explicit: true },
  // "it was for food": bare
  { re: new RegExp(`^${BE}\\s+(?:for|under|in)\\s+([a-z]+(?: [a-z]+)?)$`), to: 1, explicit: false },
];

const KIND_WORDS: [CorrectionKind, string][] = [
  ['rent', '(?:rent|mortgage)(?: payment)?'],
  ['bill', '(?:bills?|direct debits?|standing orders?|subscriptions?|council tax|utility bills?|utilit(?:y|ies))'],
  ['income', '(?:income|pay|wages?|salary|money (?:coming )?in|paid in)'],
  ['savings', '(?:(?:a )?(?:transfer|payment|move) (?:to|into) (?:my )?(?:savings(?: pot| account)?|saving|pot|isa)|(?:savings(?: pot| account)?|saving|pot|isa))'],
  // (Terra round 3, S5: "the £70 was for work", "it was a work cost": a cost of their job, out of their everyday spending.)
  ['other', '(?:(?:work|business|job)(?: (?:cost|expense|thing|purchase|stuff))?|expense)'],
  ['own', '(?:(?:a )?(?:transfer|move)(?: (?:to|between) (?:my )?(?:own|other|another)(?: accounts?)?)?|(?:to|into) (?:my )?(?:own|other) account|between my accounts|my own (?:account|money))'],
];
const NOT_SPEND = '(?:a\\s+)?(?:spend|spending|spent)';
const KIND_HEAD = new RegExp(
  `^(?:the\\s+${AMT}\\s+(?:was|is)|(?:that|it|this)(?:'?s|\\s+(?:was|is))|(?:that|it|this)\\s+(?:wasn'?t|isn'?t|was not|is not))\\s+(.+)$`,
);
const KIND_HEAD_NEG = /^(?:that|it|this)\s+(?:wasn'?t|isn'?t|was not|is not)\s/;

function kindFrom(t: string): TxnCorrection | null {
  const head = t.match(KIND_HEAD);
  if (!head) return null;
  const amount = amountToken(head[1]);
  const rest = head[2].replace(/^(?:actually|really|just)\s+/, '');
  // "that wasn't spending", "that's not spending": nothing says what it was, so it is only taken out of spending.
  if (KIND_HEAD_NEG.test(t) || /^not\s/.test(rest)) {
    if (new RegExp(`^(?:not\\s+)?${NOT_SPEND}$`).test(rest)) return { type: 'kind', kind: 'other', ...(amount !== undefined ? { amount } : {}), explicit: true };
    return null;
  }
  for (const [kind, words] of KIND_WORDS) {
    const re = new RegExp(`^(?:(?:a|an|my|the|for|to|just|actually)\\s+)*${words}(?:\\s+(?:payment|transfer|money))?(?:\\s+(?:and\\s+)?(?:is\\s+)?not\\s+${NOT_SPEND}(?:\\s+for spending)?)?$`);
    if (re.test(rest)) return { type: 'kind', kind, ...(amount !== undefined ? { amount } : {}), explicit: amount !== undefined || /\bnot\s/.test(rest) };
  }
  return null;
}

const WEEKDAYS: Record<string, number> = { monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, sunday: 7 };
const DAY_FORM = new RegExp(
  `^(?:${BE}|the\\s+${AMT}\\s+(?:was|is)|make\\s+(?:that|it|this))\\s+(?:actually\\s+)?(?:on\\s+)?(yesterday|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday)$`,
);

function dayFrom(t: string, today: IsoDay): TxnCorrection | null {
  const m = t.match(DAY_FORM);
  if (!m) return null;
  const word = m[2];
  let day: IsoDay;
  if (word === 'today') day = today;
  else if (word === 'yesterday') day = addDays(today, -1);
  else day = addDays(today, -((weekdayOf(today) - WEEKDAYS[word] + 7) % 7)); // the latest such day up to today: never one still to come
  const amount = amountToken(m[1]);
  return { type: 'day', day, word, ...(amount !== undefined ? { amount } : {}), explicit: true };
}

/**
 * Fix round 4 (H-5): the words people put round a correction: "no wait", "sorry", "oops", "my bad", "correction:", "actually" before it,
 * "sorry", "actually", "my bad" after it. Taken off (as many as there are) so the correction itself is read; `marked` says one was there.
 */
const CORR_LEAD = /^(?:no wait|nope|wait|hang on|sorry|soz|oops|whoops|my bad|my mistake|correction|actually|oh|ah)(?:\s*[:,-])?\s+/;
/** Fix round 5 (M5): a laugh after it ("it was £14 actually lol") is taken off first; it marks nothing on its own. */
const LAUGH_TAIL = /\s+(?:lol|lmao|haha+)$/;
const CORR_TAIL = /\s+(?:sorry|soz|actually|my bad|my mistake|oops)$/;
function correctionMarked(t: string): { core: string; marked: boolean } {
  let core = t.replace(LAUGH_TAIL, '').trim() || t;
  let marked = false;
  for (let i = 0; i < 4; i += 1) {
    const next = core.replace(CORR_LEAD, '').replace(CORR_TAIL, '').trim();
    if (next === core || !next) break;
    core = next;
    marked = true;
  }
  return { core, marked };
}
/** "£15 not £12", and, with a marker round it, a bare "£15" ("correction: £16", "£15 actually", "sorry £15"). */
const AMOUNT_NOT_RE = new RegExp(`^${AMT}\\s+not\\s+${AMT}$`);
const AMOUNT_BARE_RE = new RegExp(`^(?:it'?s\\s+|its\\s+)?${AMT}$`);
/** "the lunch was £14 not £12", "the coffee was actually £3": a label, then the right amount. */
const LABEL_AMOUNT_RE = new RegExp(`^the\\s+([a-z][a-z' ]{1,30}?)\\s+(?:was|is|cost|came to)\\s+(?:actually\\s+|really\\s+|only\\s+)?${AMT}(?:\\s+not\\s+${AMT})?$`);
/** Fix round 5 (M5): "lunch was actually £15": without "the" only with "actually" / "really" in it (a bare "lunch was £15" is a spend). */
const LABEL_BARE_RE = new RegExp(`^([a-z][a-z' ]{1,30}?)\\s+(?:was|is|cost|came to)\\s+${AMT}$`);
const LABEL_ACTUALLY_RE = new RegExp(`^([a-z][a-z' ]{1,30}?)\\s+(?:was|is|cost|came to)\\s+(?:actually|really)\\s+${AMT}(?:\\s+not\\s+${AMT})?$`);

/** Fix round 4 (H-5): the correction forms this round adds, on the text with its markers taken off. */
function markedCorrection(core: string, marked: boolean, today: IsoDay): TxnCorrection | null {
  const body = bodyCorrection(core, today);
  if (body) return body.type === 'amount' && marked ? { ...body, explicit: true } : body;
  const not = core.match(AMOUNT_NOT_RE);
  if (not) {
    const to = amountToken(not[1]);
    const from = amountToken(not[2]);
    return to === undefined || from === undefined ? null : { type: 'amount', to, from, explicit: true };
  }
  const bare = marked ? core.match(AMOUNT_BARE_RE) : null;
  if (bare) {
    const to = amountToken(bare[1]);
    return to === undefined ? null : { type: 'amount', to, explicit: true };
  }
  // (Open items, 19 Nov, MR2b N11: "actually lunch was £15": said as a fix, the label needs no "the".)
  const bareNamed = marked ? core.match(LABEL_BARE_RE) : null;
  if (bareNamed && !/^(?:it|that|this|total|price|cost|amount|bill|rent|i|we|you|he|she|they)$/.test(bareNamed[1].trim())) {
    const to = amountToken(bareNamed[2]);
    if (to !== undefined) return { type: 'amount', to, label: bareNamed[1].trim(), explicit: true };
  }
  const named = core.match(LABEL_AMOUNT_RE) ?? core.match(LABEL_ACTUALLY_RE);
  if (named) {
    // (Terra round 4, H2: "the oyster one was 40 not 50": "one" only says it is an entry, never part of its name.)
    const label = named[1].trim().replace(/\s+(?:one|spend|entry|item|purchase|payment|expense)$/, '');
    // (A category or a kind is not a label: "the bill was £60" is no correction of a spend called "bill".)
    const to = amountToken(named[2]);
    const from = amountToken(named[3]);
    if (to === undefined || (named[3] !== undefined && from === undefined) || /^(?:the\s+)?(?:it|that|this|total|price|cost|amount|bill|rent)$/.test(label)) return null;
    return { type: 'amount', to, ...(from !== undefined ? { from } : {}), label, explicit: from !== undefined || marked };
  }
  return null;
}

function bodyCorrection(t: string, today: IsoDay): TxnCorrection | null {
  for (const f of AMOUNT_FORMS) {
    const m = t.match(f.re);
    if (!m) continue;
    const to = amountToken(m[f.to]);
    if (to === undefined) return null; // an amount we cannot read for certain: not a correction
    const from = f.from ? amountToken(m[f.from]) : undefined;
    return { type: 'amount', to, ...(from !== undefined ? { from } : {}), explicit: f.explicit };
  }
  // A kind ("rent, not spending") is read before a category: 'bill' is both a kind and a category's name, and the kind wins.
  const kind = kindFrom(t);
  if (kind) return kind;
  const day = dayFrom(t, today);
  if (day) return day;
  for (const f of CAT_FORMS) {
    const m = t.match(f.re);
    if (!m) continue;
    const to = categoryFromWords(m[f.to]);
    if (!to) return null; // a word that is no category: not a correction (never guessed)
    const from = f.from ? categoryFromWords(m[f.from]) : undefined;
    const amount = f.amount ? amountToken(m[f.amount]) : undefined;
    return { type: 'category', to, ...(from ? { from } : {}), ...(amount !== undefined ? { amount } : {}), explicit: f.explicit || amount !== undefined };
  }
  return null;
}

/** Is this text an undo or a correction? Pure; `today` is the user's own day. Null means it is not one: route it as usual. */
export function parseCorrection(raw: string, today: IsoDay): Correction | null {
  const base = normaliseText(raw ?? '');
  if (!base) return null;
  const t = stripFiller(base);
  if (!t) return null;
  if (UNDO_OLDER_RE.test(t)) return { type: 'undo', older: true };
  if (UNDO_RE.test(t)) return { type: 'undo', older: false };
  const ref = t.match(UNDO_REF_RE);
  if (ref) {
    const amount = amountToken(ref[1]);
    const words = (ref[2] ?? ref[3] ?? ref[4] ?? '').split(/\s+/).filter((w) => w && !REF_STOP.has(w));
    if (ref[1] !== undefined && amount === undefined) return null; // an amount we cannot read for certain: nothing is named
    return { type: 'undo_ref', ...(amount !== undefined ? { amount } : {}), words };
  }
  // Fix round 4 (item 11): "undo the coffee", "remove the lunch": a recent spend named by its label (the router finds it, or routes the
  // text as before: "delete my account" names no spend). Never a split ("undo the dinner split": splitTurn) or a goal.
  const byLabel = t.match(UNDO_LABEL_RE);
  if (byLabel && !/\b(?:split|goal|goals|answer|account|data|bank|everything|all|reminders?|notifications?|messages?|card|subscription)\b/.test(byLabel[1])) {
    const words = byLabel[1].split(/\s+/).filter((w) => w && !REF_STOP.has(w));
    if (words.length) return { type: 'undo_ref', words, label: /^undo\b/.test(t) ? 'undo' : 'other' };
  }
  const wrong = /^(?:(?:no|nope|nah)\s+)?wrong$/.test(t) ? ([t, ''] as RegExpMatchArray) : t.match(WRONG_RE);
  if (wrong) {
    const rest = stripFiller((wrong[1] ?? '').trim());
    if (!rest) return { type: 'wrong' };
    // "no that's wrong, it was £15": the sentence says what it should be, so that is applied (and it is explicit by being said as a fix).
    const fix = bodyCorrection(rest, today);
    if (fix) return { type: 'wrong', fix: { ...fix, explicit: true } };
    // "that's wrong, sorry" is just "that's wrong". But "that's wrong of him" / "it's wrong to spend so much" is a remark about something
    // else, not an undo: it is not a correction at all (FAIL-SAFE: nothing is removed on a sentence that only starts like one).
    return /^(?:sorry|my bad|i'?m sorry)$/.test(rest) ? { type: 'wrong' } : null;
  }
  // Merge M2 (XR4-6): "no it was £40", "nah make it £15", "yes but make it £40": a reply word before an amount correction leads it; never
  // a spend labelled "no". (Only an amount said as a correction: "no £30" alone stays a no and an amount, read by the open question.)
  const replyLead = /^(?:no|nah|nope|yes|yeah|yep|ok|okay)[\s,]+(?:but\s+)?(.+)$/.exec(t);
  if (replyLead) {
    const body = bodyCorrection(stripFiller(replyLead[1].trim()), today);
    if (body?.type === 'amount') return { ...body, explicit: true };
  }
  const { core, marked } = correctionMarked(t);
  const read = markedCorrection(core, marked, today);
  if (read) return read;
  // Terra round 3 (S4): a fix named by its thing in any wording ("I made a mistake earlier, the butcher was £12.40 not £14.20", "it was
  // the coffee that was wrong, it was 6.90", "change the butcher expense from £14.20 to £12.40"): read as its plain form.
  const canon = fixByNameCanon(t);
  if (!canon) return null;
  const again = correctionMarked(canon);
  return markedCorrection(again.core, again.marked, today);
}

/**
 * Live findings L2 (19 Nov 2026): the plain words a person uses right after logging a spend to fix its amount, which parseCorrection does
 * not read: "no i meant 30", "i meant 30", "i meant £30 not £20", "no 30", "no, 30", "no sorry 30". The router reads these ONLY with
 * nothing open (no flow, question, read-back or ask of any kind), and hands them to the same correct() / fixItem path as "actually it
 * was 30", so which spend may change, the time window and the yes / no ask when it is not the last thing are exactly that path's.
 * With anything open, "no 30" stays a no and an amount for the open question to read, as before. Null for anything else, and for a
 * bare 1 to 4 (an option number).
 */
const MEANT_RE = new RegExp(`^(?:(?:no|nah|nope)[\\s,.]+)?(?:sorry[\\s,.]+)?(?:i\\s+)?meant\\s+${AMT}(?:\\s+not\\s+${AMT})?$`);
const NO_AMOUNT_RE = new RegExp(`^(?:no|nah|nope)[\\s,.]+(?:sorry[\\s,.]+)?${AMT}$`);
export function meantCorrection(raw: string): Correction | null {
  const t = normaliseText(raw ?? '').replace(/[.!]+$/, '').trim();
  // (A bare 1 to 4 with no currency, "no 1", "i meant 2", reads as an option number, never a new amount.)
  if (!t || /(?:^|\s)[1-4]$/.test(t)) return null;
  const m = t.match(MEANT_RE);
  if (m) {
    const to = amountToken(m[1]);
    const from = m[2] !== undefined ? amountToken(m[2]) : undefined;
    if (to === undefined || (m[2] !== undefined && from === undefined)) return null;
    return { type: 'amount', to, ...(from !== undefined ? { from } : {}), explicit: true };
  }
  const n = t.match(NO_AMOUNT_RE);
  if (n) {
    const to = amountToken(n[1]);
    return to === undefined ? null : { type: 'amount', to, explicit: true };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Find sentences (task 10.1). Read only when SEARCH_ENABLED=1: the router's find hook (brain/findTurn.ts) is the only caller, and it
// returns before calling this with the flag off.
// ---------------------------------------------------------------------------

/**
 * Leads that ask Stash to look for something to buy: "find me running shoes under £60", "where's cheapest for an air fryer",
 * "any good headphones up to £40". Matched on the text with its case kept (a capitalised name still reads as a name later), at the
 * very start of the sentence after a greeting or "can you". Each lead is followed by the rest of the sentence, which is returned.
 */
const FIND_LEADS: RegExp[] = [
  /^i (?:want|need|would like) to buy\s+(.+)$/i,
  /^(?:find|search for|search|look for|shop for|track down|hunt down)\s+(?:(?:me|us)\s+)?(.+)$/i,
  /^(?:i'?m\s+|i am\s+|im\s+)?(?:looking|searching|shopping) for\s+(.+)$/i,
  /^where(?:'s|s| is)?\s+(?:the\s+)?cheapest(?:\s+(?:place|shop|website|site))?(?:\s+(?:for|to buy|to get))?\s+(.+)$/i,
  /^where can i (?:buy|get|find)\s+(.+?\s+(?:cheap|cheaper|cheapest|for less)\b.*)$/i,
  /^(?:what'?s|whats|what is)\s+(?:the\s+)?cheapest\s+(.+)$/i,
  /^cheapest\s+(.+)$/i,
  /^any good\s+(.+)$/i,
  /^recommend\s+(?:(?:me|us)\s+)?(.+)$/i,
  /^(?:the\s+)?best\s+(.+?\s+(?:under|below|up to|upto|for under|for less than)\s+.+)$/i,
];

/** Openers taken off the front before a lead is looked for ("hey, can you help me find…"). */
const FIND_OPENER = /^(?:(?:hey|hi|hello|hiya|ok|okay|so|um|right|stash|please|pls)[,!.]?\s+|(?:can|could|would|will) you\s+(?:please\s+)?|help me(?: to)?\s+)/i;

/** "find my receipt", "look for my keys": a possessive is only who it is for when a person follows it ("find my mum a scarf"). */
const OWNER_WORD = /^(?:my|our|your|his|her|their)\s+(\S+)/i;

/**
 * The words after a find lead, case kept, or null when the sentence is not a find. FAIL-SAFE (a user's sentence): null whenever it is
 * not plainly a request to look for something to buy; the cost is that the person words it again, never a search they did not ask for.
 * Not finds: "find my receipt", "I can't find my card", "found £10", "where's my money gone", "find out what I spent", "search my
 * spending". (Whether what follows names a product is decided after this, in findTurn.ts.)
 */
export function findPhrase(raw: string): string | null {
  let t = String(raw ?? '').replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim().replace(/[\s?.!]+$/, '');
  for (let i = 0; i < 4; i++) {
    const next = t.replace(FIND_OPENER, '');
    if (next === t) break;
    t = next;
  }
  for (const re of FIND_LEADS) {
    const m = re.exec(t);
    if (!m) continue;
    if (/^i (?:want|need|would like) to buy\b/i.test(t) && /\b(?:not yet|later|don'?t search|do not search|never mind)\b/i.test(t)) return null;
    // A stated purchase budget is a search ceiling, never a logged expense.
    let rest = m[1].trim().replace(/^((?:a|an|the)\s+)?([£₦$€]\d+(?:,\d{3})*(?:\.\d{1,2})?)\s+(.+)$/i, '$1$3 up to $2');
    // Live test, 17 Nov 2026: "buy my mom a handbag £30" got "I couldn't read that limit". One bare amount at the end, with no limit
    // word before it, is the budget: "handbag up to £30". Anything else (two amounts, "£30-ish") is left to the limit reader.
    const tail = /^(.*\p{L}.*?)[\s,:-]+([£₦$€]\d+(?:,\d{3})*(?:\.\d{1,2})?)$/u.exec(rest);
    if (tail && !/[£₦$€]\s?\d|\b(?:under|below|less than|up to|upto|max|maximum|for|around|about|roughly|from|over|above|than|between|to|and|of|is|within|budget|at|most|cost|costs|costing|priced|price)\s*$/i.test(tail[1])) {
      rest = `${tail[1]} up to ${tail[2]}`;
    }
    if (!rest) return null;
    const owner = OWNER_WORD.exec(rest);
    // "find my card" names the person's own thing, not one to buy. FAIL-SAFE: only a person word after it keeps it a find.
    if (owner && !RECIPIENT_WORDS.has(owner[1].toLowerCase().replace(/['’]s$/, ''))) return null;
    return rest;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Splitting a bill (task 11.1, SPLIT_ENABLED=1 only: brain/splitTurn.ts is the only caller, and only with the flag on)
// ---------------------------------------------------------------------------
//
//   "split £60 dinner with Jay and Priya"   -> new: £60, dinner, [Jay, Priya] (three ways: the person always has a share)
//   "split 45 between me and Sam"           -> new: £45, [Sam]
//   "split that with Jay"                   -> new: the spend just logged or the receipt just read, [Jay]
//   "Jay owes me 25 for the gig"            -> owed: Jay, £25, gig
//   "who owes me"                           -> list
//   "Jay paid me" / "Jay paid 10"           -> paid: Jay (all of it) / Jay, £10 (a part)
//   "cancel the dinner split"               -> cancel: dinner
//   "I owe Jay £20"                         -> i_owe (out of scope: one line, nothing saved)
//   "split £90 three ways", "split the bill" -> who (no names: Stash asks who with, nothing saved)
//
// Each pattern matches the WHOLE sentence (after a short polite lead such as "can you" or "please"), so anything extra means it is
// not a split sentence and the router reads it exactly as it did before task 11.1. Names are FIRST NAMES only: "Jay Smith" is
// "Jay" (a surname is never kept). A name must look like a name: a word of letters that is not a pronoun, a group, a family or
// relationship word, or a money word ("split my time between work and uni", "split it between savings and spending" are not splits).
// FAIL-SAFE (a user's sentence): null whenever it is not plainly one of the sentences above; null costs the person one rewording,
// a wrong reading would save a split nobody asked for. Look-alikes that stay null: "split shift", "we split up", "banana split £4",
// "my split ends", "spilt my coffee", "split the difference", "split pea soup £3", "a split second", "flight to Split £120".

export type SplitSentence =
  | { kind: 'new'; totalMinor?: Pence; names: string[]; label?: string; ref?: 'that' }
  | { kind: 'who'; totalMinor?: Pence; label?: string; ref?: 'that' }
  | { kind: 'owed'; name: string; amountMinor: Pence; label?: string }
  | { kind: 'i_owe' }
  | { kind: 'list' }
  | { kind: 'paid'; name: string; amountMinor?: Pence; label?: string }
  | { kind: 'cancel'; label?: string; name?: string; totalMinor?: Pence; ref?: 'that' };

const SPLIT_LEAD = /^(?:(?:hey|hi|hiya|ok|okay|so|right|please|pls|stash|can you|could you|can we|could we|let'?s|lets|i want to|i'?d like to|id like to|i need to|we need to|help me|i wanna|wanna|need to|just)\s+)+/;
const SPLIT_TAIL = /\s+(?:please|pls|thanks|thank you|thx|ta|mate|stash|tonight|today|this (?:evening|afternoon|morning)|earlier|just now)$/;
// (Run 10 open item B2: "split £60 dinner with Jay tonight" was logged as a £60 spend "on split dinner jay". Today's words at the END are
// today's bill: read as the split, which asks before saving anything. "tonight" elsewhere is still another day, as before.)
/** A day other than today: a split is of a bill being split now; any other day is read as before (FAIL-SAFE). */
const SPLIT_OTHER_DAY = /\b(?:yesterday|yday|last night|the night before|tomorrow|tmrw|tonight|next (?:week|month|time)|last (?:week|month|time)|on (?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\w*)\b/;
/** "Jay", "Priya", "O'Neill", "Anne-Marie". */
const NAME_WORD = /^\p{L}[\p{L}'-]{0,29}$/u;
/** Words that are never a first name on a split (FAIL-SAFE: a sentence with one is not a split). No relationship or family word is ever kept as a contact. */
const NOT_A_NAME = new Set([
  'me', 'myself', 'i', 'you', 'your', 'yours', 'my', 'our', 'ours', 'the', 'a', 'an', 'his', 'her', 'hers', 'their', 'theirs', 'him', 'them',
  'they', 'he', 'she', 'us', 'we', 'it', 'its', 'that', 'this', 'these', 'those', 'who', 'what', 'which', 'some', 'any', 'one', 'someone',
  'somebody', 'anyone', 'everyone', 'everybody', 'nobody', 'none', 'all', 'both', 'each', 'other', 'others', 'another', 'people', 'person',
  'friends', 'friend', 'mates', 'mate', 'guys', 'lads', 'girls', 'boys', 'team', 'group', 'squad', 'crew', 'family', 'flatmates', 'flatmate',
  'housemates', 'housemate', 'roommates', 'roommate', 'colleagues', 'colleague', 'coworkers', 'coworker', 'boss', 'neighbour', 'neighbours',
  'mum', 'mom', 'mam', 'mummy', 'dad', 'daddy', 'parents', 'nan', 'nana', 'gran', 'granny', 'grandma', 'grandad', 'grandpa', 'aunt', 'auntie',
  'aunty', 'uncle', 'cousin', 'cousins', 'brother', 'sister', 'bro', 'sis', 'son', 'daughter', 'kids', 'children', 'baby', 'boyfriend',
  'girlfriend', 'partner', 'husband', 'wife', 'hubby', 'wifey', 'bf', 'gf', 'ex', 'fiance', 'fiancee', 'date',
  'savings', 'saving', 'isa', 'pot', 'pots', 'account', 'accounts', 'bank', 'bills', 'bill', 'rent', 'spending', 'food', 'groceries', 'budget',
  'work', 'uni', 'school', 'college', 'home', 'job', 'jobs', 'time', 'everything', 'nothing', 'cash', 'card', 'money', 'half', 'halves',
  'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'and', 'or', 'with', 'for', 'on', 'at', 'in', 'to', 'from', 'of',
  'today', 'tonight', 'now', 'later', 'again', 'too', 'also', 'still', 'please', 'thanks', 'evenly', 'equally', 'fairly',
]);
/** "split it between us", "split with everyone": a split, but who with is not said. */
const GROUP_NAMES = /^(?:us|us all|all of us|the (?:two|three|four|five|six) of us|everyone|everybody|the group|the lads|the girls|the team|my mates|my friends|friends|mates|them|the others)$/;
/** A bill the person points back at: "split that", "split the bill" (the spend just logged or the receipt just read). */
const SPLIT_REF = /^(?:that|this|it|that one|this one|the bill|that bill|this bill|the cost|the total|the receipt|that receipt|the shopping|the lot|the tab)$/;
/** What a split is never of, when no amount is said ("split shift", "split ends", "split the difference", "split my time"). */
const NOT_A_SPLIT_LABEL = /\b(?:shifts?|ends?|screens?|seconds?|decisions?|peas?|lips?|personality|personalities|hairs?|difference|time|times|week|weekend|days?|votes?|atoms?|woods?|logs?|rocks?|seams?|trousers|jeans|pants|heads?|nails?|lanes?|squats?|workouts?|routines?|legs?|sides?|group|team|class|room|up)\b/;
/** "with my friend, " before a name ("with my friend, Muhammad £100"): dropped so the name is read. Never before "and", "for", "at"... */
const FRIEND_BEFORE_NAME = /\b(with|between|among|amongst|and|&|,) (?:my |our )?(?<rel>best friend|bestie|friends?|mates?|pals?|buddy|buddies|flatmates?|housemates?|roommates?|colleagues?|coworkers?|workmates?|brothers?|sisters?|cousins?|bro|sis)(?<comma>,?) (?=(?<word>\p{L}[\p{L}'-]*)(?:(?<after> §| and |, | & | (?:for|on|at) )|(?<end>$)|))/giu;
/** Sign-offs and filler that are never a name, even typed with a capital ("with my mates, Cheers"). */
const NOT_A_NAME_AFTER_FRIEND = /^(?:cheers|thanks|thank|ta|lol|lmao|haha|yeah|yes|innit|xx+|x|mate|pls|please|monthly|weekly|via|as|fifty|evenly|equally|straight|again|too|also|tonight|today|tomorrow|yesterday|later|after|first|instead|then|now|here|there)$/i;

/**
 * "with my friend, Muhammad £100" -> "with Muhammad £100". The relationship words are dropped only when what follows is plainly a
 * name: one word, not a sign-off, and either typed with a capital or followed by the amount ("my friend, muhammad £100"). FAIL-SAFE:
 * "with my mates lol", "with my flatmates monthly", "with my mates Sam's birthday" keep them, so the sentence is not read as a split.
 * Both copies get the same cuts, so they stay aligned.
 */
function dropFriendWords(o: string, t: string): { o: string; t: string } {
  const cuts: [number, number][] = [];
  for (const m of o.matchAll(FRIEND_BEFORE_NAME)) {
    const word = m.groups?.word ?? '';
    const after = m.groups?.after ?? (m.groups?.end === '' ? '' : undefined); // an optional empty group never captures in JS: $ is its own branch
    if (after === undefined || /'s$/i.test(word) || NOT_A_NAME_AFTER_FRIEND.test(word) || NOT_A_NAME.has(word.toLowerCase())) continue;
    // A lowercase word is a name only after ONE friend ("my friend, muhammad", polish run: "my mate sam", "my brother jay"), or before
    // the amount. "my mates lol" is not (more than one, and a sign-off).
    const one = !/(?:s|buddies)$/i.test(m.groups?.rel ?? '') || /^(?:bro|sis)$/i.test(m.groups?.rel ?? '');
    if (!/^\p{Lu}/u.test(word) && after !== ' §' && !one) continue;
    const start = (m.index ?? 0) + m[1].length + 1;
    cuts.push([start, (m.index ?? 0) + m[0].length]);
  }
  let oo = o;
  let tt = t;
  for (const [a, b] of cuts.reverse()) { oo = oo.slice(0, a) + oo.slice(b); tt = tt.slice(0, a) + tt.slice(b); }
  return { o: oo, t: tt };
}
const WAY_WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

/** The text with each amount replaced by '§' (lower case and as typed, the same length), and the amounts in order. Null when an amount cannot be read whole. */
function splitAmounts(o: string): { o: string; t: string; amounts: Pence[] } | null {
  const t = o.toLowerCase();
  if (t.length !== o.length || hasUnclearMoney(t)) return null;
  const spans: { index: number; end: number; pence: Pence }[] = moneyMentions(t).map((m) => ({ index: m.index, end: m.end, pence: m.pence }));
  const bare = /(?<![\d.,£₦\p{L}])\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?(?![\d.,]*\d)|(?<![\d.,£₦\p{L}])\d+(?:\.\d{1,2})?(?![\d.,]*\d)/gu;
  for (const m of t.matchAll(bare)) {
    const index = m.index ?? 0;
    const end = index + m[0].length;
    if (spans.some((s) => index < s.end && end > s.index)) continue;
    const pence = parseBareAmount(m[0]);
    if (pence === null) return null;
    spans.push({ index, end, pence });
  }
  spans.sort((a, b) => a.index - b.index);
  let lo = '';
  let oo = '';
  let at = 0;
  for (const s of spans) {
    lo += `${t.slice(at, s.index)}§`;
    oo += `${o.slice(at, s.index)}§`;
    at = s.end;
  }
  return { o: oo + o.slice(at), t: lo + t.slice(at), amounts: spans.map((s) => s.pence) };
}

/** "Jay", "jay" -> "Jay"; "O'Neill" stays. */
function asFirstName(word: string): string {
  return word === word.toLowerCase() ? word.charAt(0).toLocaleUpperCase('en-GB') + word.slice(1) : word;
}

/** One person as typed ("Jay", "Jay Smith") -> their first name, or null when it is not a person's name. */
function firstNameOf(chunk: string): string | null {
  const words = chunk.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 3) return null;
  if (words.some((w) => !NAME_WORD.test(w) || NOT_A_NAME.has(w.toLowerCase()))) return null;
  return asFirstName(words[0]);
}

/** "Jay and Priya", "Jay, Priya & Sam", "me and Sam" -> first names (the person's own "me" left out). Null when any part is not a name. */
function namesOf(text: string): string[] | 'group' | null {
  const flat = text.trim();
  if (GROUP_NAMES.test(flat.toLowerCase())) return 'group';
  const chunks = flat.split(/\s*,\s*(?:and\s+)?|\s+(?:and|plus|n)\s+|\s*[&+]\s*/i).map((c) => c.trim()).filter(Boolean);
  const names: string[] = [];
  for (const c of chunks) {
    if (/^(?:me|myself|i|me too)$/i.test(c)) continue;
    const name = firstNameOf(c);
    if (!name) return null;
    names.push(name);
  }
  return names.length ? names : null;
}

/** A short label of letters ("dinner", "the gig tickets" -> "gig tickets"), or undefined; null when it is not a label. */
function labelOf(words: string): string | undefined | null {
  const w = words.replace(/^(?:the|our|my|a|an|that|this|for|on)\s+/, '').replace(/\s+/g, ' ').trim();
  if (!w) return undefined;
  if (!/^\p{L}[\p{L}' -]{0,29}$/u.test(w) || w.split(' ').length > 4) return null;
  return w;
}

/** What is split ("£60 dinner", "the £60 dinner", "that", "the taxi"): its amount, label and whether it points back. Null when it is none of these. */
function splitWhat(what: string, amounts: Pence[]): { totalMinor?: Pence; label?: string; ref?: 'that' } | null {
  const count = (what.match(/§/g) ?? []).length;
  if (count > 1) return null;
  // "we had dinner at Nandos £60" -> "dinner at nandos"; "£100 at flat iron" -> "flat iron". A spend verb at the start is not the label.
  const rest = what.replace(/§/, ' ').replace(/\b(?:for|on)\b/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(?:(?:i|we)(?: just)? )?(?:paid|spent|had|got|bought|went for|went to|grabbed|ordered)(?: (?:a|an|some|the))?\b ?/, '')
    .replace(/^at\b ?/, '').replace(/\s+at$/, '').trim();
  const ref = SPLIT_REF.test(rest) || /^(?:that|this|the)$/.test(rest) ? 'that' as const : undefined;
  const label = ref ? undefined : labelOf(rest);
  if (label === null) return null;
  if (count === 0 && !ref && !label) return null;
  if (label && NOT_A_SPLIT_LABEL.test(label)) return null;
  return {
    ...(count === 1 ? { totalMinor: amounts[0] } : {}),
    ...(label ? { label } : {}),
    ...(ref && count === 0 ? { ref } : {}),
  };
}

/**
 * A sentence that plainly asks to split a bill but could not be read whole ("split the bill with my friends from work £100"). The
 * caller asks for it again in the plain form instead of reading it as a spend (it was being read as "a regular bill"). Narrow on
 * purpose: only "split the bill/cost/tab/total" or "split £x" said with "with"/"between" to someone; no look-alike starts this way.
 */
export function looksLikeSplitRequest(raw: string): boolean {
  const core = tidySplitText(raw).core.toLowerCase();
  if (SPLIT_OTHER_DAY.test(core) || /\beach\b|\bper (?:person|head)\b|\b(?:savings|spending)\b/.test(core)) return false;
  // "split the bill with Jay, I paid £60 at Nandos": a spend is said too, so it is read as before (logged), never swallowed here.
  if (/\b(?:paid|spent|payed|bought)\b/.test(core)) return false;
  if (/^split(?:ting)? (?:(?:the|this|that|our|my) )?(?:bill|cost|tab|total|receipt)\b.*\b(?:with|between)\b \S/.test(core)) return true;
  // "split £60 with my mates lol": money and who with, in words that could not be read whole.
  return /^split(?:ting)? (?:the |a |our )?[£₦$€]?\d[\d,.]*(?:\s?(?:quid|pounds?))?\b.*\b(?:with|between)\b \S/.test(core);
}

/** The one amount in a split-like sentence, when there is exactly one ("split the bill with my friends from work £100" -> 10000). */
export function splitLikeAmount(raw: string): Pence | undefined {
  const core = splitWaysOf(raw).text;
  // One amount that says it is money wins over bare numbers ("split £60 with Jay and Sam 3": £60, the 3 is a count).
  const money = moneyMentions(core.toLowerCase());
  if (money.length === 1) return money[0].pence;
  const read = splitAmounts(core);
  return read && read.amounts.length === 1 ? read.amounts[0] : undefined;
}

/** "split £90 3 ways (with Jay)": the count of ways, and the tidied request without it. */
export function splitWaysOf(raw: string): { ways?: number; text: string } {
  const { core } = tidySplitText(raw);
  let ways: number | undefined;
  const text = core.replace(/\s(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten) ways\b/i, (_m, n: string) => {
    ways = /^\d+$/.test(n) ? Number(n) : WAY_WORDS[n.toLowerCase()];
    return '';
  });
  return { ...(ways && ways >= 2 && ways <= 10 ? { ways } : {}), text };
}

/** Short answers that are never a name when Stash has just asked who a split is with. */
const NOT_A_REPLY_NAME = /^(?:yes|yeah|yep|yh|ya|no|nope|nah|ok|okay|k|sure|fine|thanks|thank you|cheers|cancel|stop|help|hi|hello|hey|what|why|how|hmm|idk|dunno|later|nevermind|never mind|forget it|lol|haha|x+|undo|menu|nothing|none|nobody|no one|both|all|everyone|them)$/i;

/**
 * A short answer to "Who is it with?" or "How much was it?" ("Jay and Sam", "with my mate Jay", "£60", "60 quid", "Jay £100",
 * "£100 with Jay"). Returns what it names, or null when it is not such an answer (then the text is read as usual). Pure.
 */
export function parseSplitReply(raw: string, probeWith: (text: string) => SplitSentence | null = parseSplit): { names?: string[]; totalMinor?: Pence; label?: string; correction?: true } | null {
  const tidy = tidySplitText(raw).typed;
  if (!tidy || tidy.length > 80 || NOT_A_REPLY_NAME.test(tidy)) return null;
  // "actually Sam", "sorry, I mean Sam", "no, Sam": a correction (it replaces the names); "and Sam", "also Sam", "plus Sam" add to them.
  const fix = tidy.match(/^(?:(?:actually|sorry|oops|i mean|i meant|no|nah|wait|correction|not \p{L}+)[,.!]?\s+)+/iu);
  const typed = tidy.slice(fix?.[0].length ?? 0).replace(/^(?:(?:and|also|plus|oh and|oh|um|er|erm)[,]?\s+)+/i, '').trim();
  if (!typed || NOT_A_REPLY_NAME.test(typed)) return null;
  const text = typed.replace(/^(?:it'?s |it was |its |it is |that'?s |that was |the total was |total |just |only )+/i, '')
    .replace(/^(?:with|between|among|amongst) /i, '').replace(/^(?:me and |me & )/i, '').trim();
  const read = splitAmounts(text);
  if (!read) return null;
  if (read.amounts.length > 1) return null;
  const totalMinor = read.amounts[0];
  // The words around the amount, without it and its money words ("quid", "pounds", "for it", "in total").
  const words = read.o.replace(/§(?:\s?(?:quid|pounds?|in total|total|altogether))?/i, ' ')
    .replace(/(?:^|\s)(?:with|between|for)\s*$/i, ' ').replace(/^\s*(?:with|between|for)\s/i, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^,|,$/g, '').trim();
  if (!words) return totalMinor !== undefined ? { totalMinor } : null;
  if (NOT_A_REPLY_NAME.test(words)) return null;
  const probe = probeWith(`split £1 with ${words}`);
  // Names only: "spent £5 on coffee" (a label, so a sentence of its own) is never read as a person called "Spent".
  if (probe?.kind !== 'new' || probe.names.length === 0 || probe.label) return null;
  return { names: probe.names, ...(totalMinor !== undefined ? { totalMinor } : {}), ...(fix ? { correction: true as const } : {}) };
}

/**
 * The text of a split sentence, tidied: emoji dropped ("please split £50 with Sam 🙏"), curly quotes straightened, and a misspelt
 * "split" at the start of the request mended ("splt", "spilt the bill", "slpit"). Only the FIRST word after a polite lead is mended, so
 * "I spilt my coffee" and "spilt my coffee" (no "with") stay what they were.
 */
function tidySplitText(raw: string): { typed: string; core: string } {
  const typed = String(raw ?? '').replace(/[’‘`]/g, "'").replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu, ' ')
    .replace(/\s+/g, ' ').trim().replace(/[\s?.!]+$/, '');
  const lead = typed.toLowerCase().match(SPLIT_LEAD)?.[0].length ?? 0;
  let core = typed.slice(lead).replace(/^(?:splt|spilt|slpit|spllit|splitt|spit|splut)(?=\s)/i, 'split')
    // "go halves on £24 for pizza with Sam", "go halves with Sam on £24 pizza", "go 50/50 on £30 with Jay": a split by another name.
    .replace(/^(?:go(?:ing)?|do|we'?ll go|we go) (?:halves|half and half|50\/50|fifty fifty|dutch)(?: on)? (?!with\b)/i, 'split ')
    .replace(/^(?:go(?:ing)?|do|we'?ll go|we go) (?:halves|half and half|50\/50|fifty fifty|dutch) with (.+?) on (.+)$/i, 'split $2 with $1');
  for (let i = 0; i < 2; i++) core = core.replace(new RegExp(SPLIT_TAIL.source, 'i'), '');
  return { typed, core };
}

/** Reads a split sentence (see the table above), or null. Pure: the router decides what an amount belongs to. */
export function parseSplit(raw: string): SplitSentence | null {
  const { typed, core: tidied } = tidySplitText(raw);
  if (!typed || typed.length > 160) return null;
  // "split £90 3 ways with Jay and Sam": the count is checked against the names, and is not an amount.
  let waysCount: number | undefined;
  const core = tidied.replace(/\s(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten) ways(?=\s(?:with|between|among|amongst)\s)/i, (_m, n: string) => {
    waysCount = /^\d+$/.test(n) ? Number(n) : WAY_WORDS[n.toLowerCase()];
    return '';
  });
  const read = splitAmounts(core);
  if (!read) return null;
  // "with my friend, Muhammad", "between me and my mate Jay": the relationship word before a name is dropped (the name is kept).
  // Only when a name follows: "with my mates" alone still reads as no names (FAIL-SAFE). Done the same on both copies, so they stay aligned.
  const { o, t } = dropFriendWords(read.o, read.t);
  const { amounts } = read;
  if (SPLIT_OTHER_DAY.test(t) || /\beach\b|\bper (?:person|head)\b|\b(?:half|halves|percent|%)/.test(t)) return null;
  const at = (m: RegExpMatchArray, name: string): string => {
    const g = m.indices?.groups?.[name];
    return g ? o.slice(g[0], g[1]) : '';
  };

  // "who owes me", "who hasn't paid me back"
  // (Owner phone test, 17 Nov 2026: "does anyone owe me", "anyone owe me money", "how much am I owed", "who owes me what".)
  if (/^(?:(?:does |do )?(?:any ?one|anybody|people|someone|somebody) (?:still )?owes? me(?: money| anything)?|is (?:any ?one|anybody) owing me(?: money| anything)?|who owes me what|how much (?:am i owed|do people owe me|is owed to me)|who (?:do i|should i) (?:need to )?chase(?: for money)?|who owes me(?: money| anything)?|who still owes me(?: money| anything)?|who(?:'s| has|s)? (?:not |n't )?paid(?: me)?(?: back)?(?: yet)?|who hasn'?t paid(?: me)?(?: back)?(?: yet)?|what am i owed|what'?s owed to me|what do people owe me|(?:show |see |list )?(?:me )?my splits|my open splits|open splits|splits)$/.test(t)) {
    return { kind: 'list' };
  }
  // "I owe Jay £20", "I still owe £20 to Jay": money the person owes (out of scope, owner question).
  if (/^i (?:still )?owe\b/.test(t) && amounts.length === 1) return { kind: 'i_owe' };

  // "cancel the dinner split", "delete the split with Jay", "cancel the split for dinner"
  // Live test (17 Nov, Terra R7): "cancel the £30 dinner split with Jay" was read as a NEW £30 split "for the cancel the dinner". The
  // amount may now come before the label (it narrows which split), and "that split" / "this split" points at the one just made.
  const cancel = t.match(/^(?:cancel|delete|remove|scrap|drop|close|forget(?: about)?)\s+(?<det>the |my |that |this |our )?(?:(?<amt>§) )?(?:(?<label>\p{L}[\p{L}' ]{0,29}?) )?split(?: (?:with (?<name>\p{L}[\p{L}'-]{0,29})|for (?:the |my |our )?(?<label2>\p{L}[\p{L}' ]{0,29})))?$/du);
  if (cancel) {
    const label = cancel.groups?.label ?? cancel.groups?.label2;
    const name = cancel.groups?.name ? firstNameOf(at(cancel, 'name')) : undefined;
    if (cancel.groups?.name && !name) return null;
    if (label && (NOT_A_SPLIT_LABEL.test(label) || labelOf(label) === null)) return null;
    const totalMinor = cancel.groups?.amt && amounts.length === 1 ? amounts[0] : undefined;
    const ref = /^(?:that|this) $/.test(cancel.groups?.det ?? '') && !label && !name && totalMinor === undefined ? 'that' as const : undefined;
    return { kind: 'cancel', ...(label ? { label: labelOf(label) ?? undefined } : {}), ...(name ? { name } : {}), ...(totalMinor !== undefined ? { totalMinor } : {}), ...(ref ? { ref } : {}) };
  }
  // FAIL-SAFE: a message that starts by cancelling and names a split is never read as a new split (nor as a spend) when not read above.
  if (/^(?:cancel|delete|remove|scrap|drop|close)\b/.test(t) && /\bsplit\b/.test(t)) return null;

  // "Jay owes me 25 for the gig"
  const owed = t.match(/^(?<name>\p{L}[\p{L}'-]{0,29}(?: \p{L}[\p{L}'-]{0,29})?) (?:still )?owes me (?:another )?§(?: (?:for|from) (?<label>.+))?$/du);
  if (owed && amounts.length === 1) {
    const name = firstNameOf(at(owed, 'name'));
    const label = owed.groups?.label !== undefined ? labelOf(owed.groups.label) : undefined;
    if (!name || label === null || (label && NOT_A_SPLIT_LABEL.test(label))) return null;
    return { kind: 'owed', name, amountMinor: amounts[0], ...(label ? { label } : {}) };
  }

  // "Jay paid me", "Jay's paid", "Jay paid 10", "Jay paid me back £10 for dinner", "Jay sent me £20"
  const paid = t.match(/^(?<name>\p{L}[\p{L}-]{0,29})(?<has>'s| has| just| finally| already| now)* (?:paid|payed|sent|transferred|gave)(?<me> me back| me| back| up)?(?: (?<amt>§))?(?: back)?(?: (?:for|towards) (?<label>.+))?$/du);
  // "I paid £60 for dinner, split with Jay" is a new split, not a repayment ("Jay paid me £10 for dinner split" still is one).
  if (paid && amounts.length <= 1 && !/\bsplit(?: it| that)? (?:with|between)\b/.test(t)) {
    const name = firstNameOf(at(paid, 'name'));
    const label = paid.groups?.label !== undefined ? labelOf(paid.groups.label) : undefined;
    // "Jay paid for dinner" (Jay covered it) and "Jay gave" are not repayments: a repayment says "me", "back", an amount or "has paid".
    const repays = !!paid.groups?.me || !!paid.groups?.amt || (!!paid.groups?.has && !paid.groups?.label);
    if (!name || label === null || !repays || (amounts.length === 1 && !paid.groups?.amt)) return null;
    return { kind: 'paid', name, ...(paid.groups?.amt ? { amountMinor: amounts[0] } : {}), ...(label ? { label } : {}) };
  }

  // New splits. "split £90 three ways" / "split it 3 ways": who with is not said.
  const ways = t.match(/^split(?:ting)? (?<what>.+?) (?<n>§|two|three|four|five|six|seven|eight|nine|ten) ways$/du);
  if (ways) {
    const n = ways.groups?.n;
    // ("3 ways" read the 3 as an amount: it is a count, and the amount is the other one)
    const own = n === '§' ? amounts.slice(0, -1) : amounts;
    const count = n === '§' ? Math.round(amounts[amounts.length - 1] / 100) : WAY_WORDS[n ?? ''];
    if (!count || count < 2 || count > 10 || (n === '§' && amounts[amounts.length - 1] % 100 !== 0)) return null;
    const what = splitWhat(ways.groups?.what ?? '', own);
    return what ? { kind: 'who', ...what } : null;
  }
  // "split that", "split the bill": who with is not said.
  if (/^split(?:ting)? (?:that|this|it|the bill|that bill|the cost|the total|the receipt)$/.test(t)) return { kind: 'who', ref: 'that' };

  // "split £60 dinner with Jay and Priya", "split 45 between me and Sam", "split £60 with Jay for dinner", "split that with Jay"
  // "split the bill with Muhammad £100 at Flat Iron", "split with Jay £60 for dinner": the amount may follow the names.
  const verbFirst = t.match(/^split(?:ting)?(?: (?<what>.+?))? (?:with|between|among|amongst) (?<names>[^§]+?)(?: (?<amt>§))?(?: (?:for|on|at) (?<label2>[^§]+))?$/du);
  // "dinner £60, split with Jay", "£60 taxi split between me and Sam" (an amount must be in the first part)
  const verbAfter = verbFirst ? null : t.match(/^(?<what>[^]*§[^]*?),? split(?: it| that)? (?:with|between) (?<names>.+)$/du);
  const m = verbFirst ?? verbAfter;
  if (!m) return null;
  if (/^up\b/.test(m.groups?.what ?? '')) return null; // "split up with ..."
  const amtAfter = !!m.groups?.amt;
  // An amount after the names must say it is money ("£100", "100 quid"): "split the bill with Jay and Sam 3" is a count, not £3.
  if (amtAfter && (amounts.length !== 1 || !/[£₦$€]\s?\d|\d\s?(?:quid|pounds?|gbp|naira)\b/i.test(core))) return null;
  const whatText = m.groups?.what ?? '';
  const what: { totalMinor?: Pence; label?: string; ref?: 'that' } | null = amtAfter && !whatText ? {} : splitWhat(whatText, amounts);
  if (!what) return null;
  if (amtAfter) {
    if ((whatText.match(/§/g) ?? []).length) return null;
    delete what.ref; // "split the bill with Muhammad £100": the bill is this £100, not the spend just logged
    what.totalMinor = amounts[0];
  }
  if (m.groups?.label2 !== undefined) {
    const label2 = labelOf(m.groups.label2);
    if (!label2 || what.label || NOT_A_SPLIT_LABEL.test(label2)) return null;
    what.label = label2;
  }
  // A second "with" in the label ("split with Jay £60 at the cinema with Sam") hides a person: not read.
  if (what.label && /\b(?:with|between|among|amongst)\b/.test(what.label)) return null;
  const names = namesOf(at(m, 'names'));
  if (names === 'group') return waysCount ? null : { kind: 'who', ...what };
  if (!names) return null;
  if (waysCount !== undefined && waysCount !== names.length + 1) return null; // "3 ways with Jay" does not add up: not read
  return { kind: 'new', names, ...what };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Hardening round 5 (rig R4-T1 GOAL-9, GOAL-10): a wish to buy something ("buy a new phone", "I want a new phone, around £600", "looking
// for new trainers") is never a goal's name and never a spend: it is answered as itself, with the way to save for it. Saving words
// ("save", "goal", "towards", "put aside") make it a goal instead, read as before. Rules only.
// ---------------------------------------------------------------------------------------------------------------------------------

/** Saving words: with these, buying wording is a goal ("save for a new phone"), never a wish. */
export const SAVING_WORDS = /\b(?:save|saving|savings|saved|put aside|set aside|put away|goal|goals|towards?)\b/;

const WISH_LEAD = /^(?:(?:i|i'm|im|i am)\s+)?(?:(?:really|kind of|kinda|so|also|just)\s+)?(?:want(?: to (?:buy|get))?|wanna(?: (?:buy|get))?|need(?: to (?:buy|get))?|would like(?: to (?:buy|get))?|'d like(?: to (?:buy|get))?|d like(?: to (?:buy|get))?|looking for|looking at|after|thinking of (?:buying|getting)|thinking about (?:buying|getting)|gonna (?:buy|get)|going to (?:buy|get)|planning (?:on|to) (?:buy|get)(?:ing)?|plan to (?:buy|get)|buy|get)\s+/;
const WISH_ARTICLE = /^(?:(?:myself|me)\s+)?(?:a|an|some|new)\s+/;
/** Things wanted that are not things to buy ("I need a minute", "I want a refund"). */
const NOT_AN_ITEM = /^(?:help|hand|minute|min|sec|second|moment|word|chat|hug|refund|receipt|reminder|budget|plan|split|goal|bank|link|loan|break from|rest|nap|lie in|answer|reply|recap|list|look|go|try|job|raise|pay rise)\b/;
/** "around £600", ", about 600", "for £600", "£600ish" at the end of a wish: the price said. */
const WISH_PRICE = /\s*(?:[,-]\s*)?(?:(?:for|at|around|about|roughly|maybe|costing|that costs|which costs|it's|its|it is|like|probably|approx|approximately)\s+)*[£$€₦]?\s?\d[\d,]*(?:\.\d{1,2})?\s?(?:k|quid|pounds?)?(?:\s?ish)?$/;

export interface BuyingWish { item: string; amount?: Pence }

/** "buy a new phone" → { item: 'phone' }; "I want a new phone, around £600" → { item: 'phone', amount: 60000 }. Null when it is not one. */
export function buyingWish(raw: string): BuyingWish | null {
  const t = normaliseText(String(raw ?? '')).replace(/[.!]+$/, '').trim();
  if (!t || t.length > 80 || /\?/.test(String(raw ?? '')) || SAVING_WORDS.test(t)) return null;
  if (/\b(?:spent|spend|spending|bought|paid|pay|cost me|afford|split|owe|owed|lent|send|transfer|find|search|cheap|cheapest|deal|deals|price|prices)\b/.test(t)) return null;
  const lead = WISH_LEAD.exec(t);
  if (!lead) return null;
  let rest = t.slice(lead[0].length);
  const priced = WISH_PRICE.exec(rest);
  const amount = priced ? amountOf(priced[0]) : null;
  if (priced) rest = rest.slice(0, priced.index).trim();
  if (!WISH_ARTICLE.test(rest)) return null;
  const item = rest.replace(WISH_ARTICLE, '').replace(/^new\s+/, '').trim();
  if (!item || /\d/.test(item) || item.split(' ').length > 4 || NOT_AN_ITEM.test(item) || /\b(?:in|by|for|to|with|on|at|this|next|today|tomorrow)\b/.test(item)) return null;
  if (!/^[a-z][a-z' -]*$/.test(item)) return null;
  return { item, ...(amount !== null && amount > 0 ? { amount } : {}) };
}
