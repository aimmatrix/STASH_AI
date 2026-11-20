// Terra fix (20 Nov 2026, FINDINGS A and B): the everyday ways people word a spend, a correction or a removal that the rules did not read
// ("5.50 coffee", "tesco 34.67", "log petrol 20", "twelve pounds on a takeaway", "20 at pret, 8 at greggs and 4.50 at costa", "2 coffees
// 3.40 each", "cancel the last thing i logged", "undo that 100 quid i didnt spend it"). Each is said again in the plain form the rules and
// the correction code already read surely ("spent £5.50 on coffee", "undo that", "delete the £100"), so every check those forms pass
// (amount cap, same-payment question, undo, the dated-spend rule) applies unchanged. Pure functions; the router decides when to use them
// (never while a question waits for a free-text answer: "rent 650" to "How much is your rent?" is that answer, not a spend).
// FAIL-SAFE (a user's sentence): anything these shapes do not match whole is returned as null and read exactly as before.
import { normaliseText } from './rules';
import { guessCategory } from './intents';
import { fixByNameCanon, WORK_FOR } from './referBack';

/** Openers that carry nothing ("bro log petrol 20", "pls add 5 coffee"). */
const OPENER = /^(?:(?:bro|bruh|mate|pls|please|plz|yo|oi|hey|hi|just|um|erm|can you|could you|can u|could u|cn u)\s+)+/;
/** A reply word first ("ok £12 lunch and £3 bus", "yes delete it"): it may answer what is open, so the text is read as before. */
const REPLY_FIRST = /^(?:yes|yeah|yea|yep|yup|yh|ya|no|nah|nope|ok|okay|sure|fine|alright|cool)\b/;

/** Words said at the end for their sound ("innit", "lol", "tbh"), taken off before a spend is read. */
const FILLER_TAIL = /(?:\s+(?:innit|init|lol|lmao|haha+|tbh|fr|ngl|x+|bruv))+$/;

/** A figure as typed with no sign: "5", "5.50", "1,250", "1.2k". */
const FIG = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d{1,6}(?:\\.\\d{1,2})?k?)';
const SIGN = '([£€$])?';

/** The thing bought: one to four words, an article allowed first. */
const THING = "((?:(?:a|an|the|some|my)\\s+)?[a-z][a-z'&-]*(?:\\s+[a-z][a-z'&-]*){0,3})";

/** Words that make "thing" no thing bought: an amount owed, kept, moved, per period, a time, a count, a reply word, or money in. */
const NOT_A_THING = new RegExp('\\b(?:to|into|towards?|each|left|back|owe|owes|owed|lent|me|you|him|her|them|us|per|week|weeks|month|months|year|years|day|days|'
  + 'today|tonight|yesterday|tomorrow|am|pm|mins?|minutes?|hours?|hrs?|times|people|percent|pounds?|quid|euros?|dollars?|bucks|cash|savings?|goal|pot|fund|isa|'
  + 'somewhere|something|anything|anywhere|everywhere|someone|somebody|nothing|stuff and|'
  + 'yes|yeah|no|nah|ok|okay|what|whats|how|why|when|where|which|who|is|are|was|were|can|could|should|would|will|did|do|does|'
  + 'got|made|earned|sent|received|sold|won|saved|took|withdrew|income|salary|wages?|refund|budget|limit|left|remaining|balance|instead|actually|'
  + 'spent|spend|paid|pay|bought|buy|log|add|undo|delete|remove|cancel|split|between|ways|with|and|it|that|this|as|then|total|change)\\b');

/** Everyday buys (the router's EVERYDAY_BUY, plus a few shop words): a whole number beside one of these is a spend. */
const EVERYDAY = /\b(?:lunch|breakfast|brunch|dinner|tea|coffees?|latte|snacks?|sandwich|meal deal|takeaway|pints?|drinks?|groceries|grocery|food shop|food|petrol|fuel|diesel|parking|uber|taxi|cab|bus|bus fare|train|tube|haircut|gym|cinema|shopping|chippy|kebab|pizza|nandos|maccies|mcdonalds|kfc|greggs|pret|costa|starbucks|tesco|asda|aldi|lidl|sainsburys|morrisons|waitrose|coop|co-op|boots|primark|amazon|spotify|netflix)\b/;

const NUM_UNITS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const NUM_TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const TENS_RE = '(?:twenty|thirty|forty|fourty|fifty|sixty|seventy|eighty|ninety)';
const UNIT_RE = '(?:one|two|three|four|five|six|seven|eight|nine)';
const TEEN_RE = '(?:ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen)';
/** "twelve", "fourty", "forty five", "twenty-two", "a hundred", "two hundred and fifty". Never "a" or "one" alone. */
const NUM_WORDS = `((?:a|one|two|three|four|five)\\s+hundred(?:\\s+and\\s+(?:${TENS_RE}(?:[- ]${UNIT_RE})?|${TEEN_RE}|${UNIT_RE}))?|${TENS_RE}(?:[- ]${UNIT_RE})?|${TEEN_RE}|(?:two|three|four|five|six|seven|eight|nine))`;

function wordsToNumber(w: string): number | undefined {
  const t = w.replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  const h = /^(a|one|two|three|four|five) hundred(?: and (.+))?$/.exec(t);
  if (h) {
    const head = h[1] === 'a' ? 1 : NUM_UNITS[h[1]];
    const tail = h[2] ? wordsToNumber(h[2]) : 0;
    return tail === undefined ? undefined : head * 100 + tail;
  }
  const parts = t.split(' ');
  if (parts.length === 1) return NUM_UNITS[t] ?? NUM_TENS[t];
  if (parts.length === 2 && NUM_TENS[parts[0]] !== undefined && NUM_UNITS[parts[1]] !== undefined && NUM_UNITS[parts[1]] < 10) return NUM_TENS[parts[0]] + NUM_UNITS[parts[1]];
  return undefined;
}

/** Spelled amounts said as money: "spent fourty on groceries", "twelve pounds on a takeaway", "paid twenty quid". */
function spelledAmounts(t: string): string {
  if (/\d/.test(t)) return t; // (a figure is typed already: "chuck twenty quid at the holiday fund £20" is not two amounts)
  let out = t.replace(new RegExp(`\\b${NUM_WORDS}\\s+(?:pounds?|quid|squid)\\b`, 'g'), (m, w: string) => {
    const n = wordsToNumber(w);
    return n === undefined ? m : `£${n}`;
  });
  out = out.replace(new RegExp(`\\b(spent|paid|spend|blew|dropped|cost me)\\s+${NUM_WORDS}(?=\\s+(?:on|at|for|in)\\b|\\s*$)`, 'g'), (m, verb: string, w: string) => {
    const n = wordsToNumber(w);
    return n === undefined ? m : `${verb} £${n}`;
  });
  return out;
}

/** The figure as the rules read it (a "k" kept: "£1.2k"). */
const signed = (sign: string | undefined, fig: string): string => `${sign ?? '£'}${fig}`;

interface Part { sign?: string; fig: string; prep?: string; thing: string; /** the figure came first */ first?: true }

/** A buying word before the thing ("grabbed a", "just bought some"): never part of its label. */
const BUY_LEAD = /^(?:i\s+)?(?:just\s+)?(?:grabbed|bought|ordered|picked up|got myself|treated myself to|had)\s+(?:(?:a|an|some|the|my|me a|myself a)\s+)?/;

/** One spend part: "5.50 coffee", "tesco 34.67", "20 at pret", "£3.20 meal deal". */
function partOf(x: string): Part | null {
  const a = new RegExp(`^${SIGN}${FIG}\\s+(?:(on|at|for|in)\\s+)?${THING}$`).exec(x);
  if (a) return { ...(a[1] ? { sign: a[1] } : {}), fig: a[2], ...(a[3] ? { prep: a[3] } : {}), thing: a[4], first: true };
  const b = new RegExp(`^${THING}\\s+${SIGN}${FIG}$`).exec(x);
  // (Terra round 6, G5: "grabbed a burrito 9.50" is £9.50 on "burrito", never on "grabbed a burrito": the buying word and its "a" go.)
  if (b) return { ...(b[2] ? { sign: b[2] } : {}), fig: b[3], thing: b[1].replace(BUY_LEAD, '') || b[1] };
  return null;
}

/** Plainly a spend: a thing that is no time, count, person or money-in word, with a figure that is money by its shape or its thing. */
function sure(p: Part, strong: boolean): boolean {
  const bare = p.thing.replace(/^(?:a|an|the|some|my)\s+/, '');
  if (NOT_A_THING.test(bare) || /\d/.test(bare)) return false;
  if (Number(p.fig.replace(/[,k]/g, '')) <= 0) return false;
  if (p.sign || /\.\d{2}$|k$/.test(p.fig)) return true;
  // ("3 pints", "log 2 coffees": a whole number before the thing with no "on" is a count, never a price)
  if (p.first && !p.prep) return false;
  if (strong || p.prep === 'at') return true;
  return EVERYDAY.test(bare) || guessCategory(bare) !== 'Other';
}

const said = (p: Part): string => `${signed(p.sign, p.fig)} ${p.prep ?? 'on'} ${p.thing}`;

/** "2 coffees 3.40 each", "3 pints at 5.50 each", "two coffees £3.40 each": the total, said as one spend. */
function eachTotal(t0: string): string | null {
  const t = t0.replace(/^(?:i\s+)?(?:just\s+)?(?:bought|got|had|ordered|grabbed)\s+/, '');
  const m = new RegExp(`^(\\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|a couple of)\\s+((?!at\\b|for\\b)[a-z][a-z'-]*(?:\\s+(?!at\\b|for\\b)[a-z][a-z'-]*)?)\\s+(?:at\\s+|for\\s+|@\\s*)?${SIGN}(\\d{1,4}(?:\\.\\d{1,2})?)\\s+(?:each|a piece|apiece|ea)$`).exec(t);
  if (!m) return null;
  const n = /^\d+$/.test(m[1]) ? Number(m[1]) : m[1] === 'a couple of' ? 2 : NUM_UNITS[m[1]];
  const each = Math.round(Number(m[4]) * 100);
  if (!n || n < 2 || n > 20 || each <= 0 || NOT_A_THING.test(m[2])) return null;
  const total = n * each;
  const fig = total % 100 === 0 ? String(total / 100) : (total / 100).toFixed(2);
  return `spent ${m[3] ?? '£'}${fig} on ${m[1] === 'a couple of' ? 2 : n} ${m[2]}`;
}

/**
 * The spend, said the plain way the rules read surely, or null. `t` is one message; several spends in it are kept apart ("spent £20 at
 * pret, £8 at greggs and £4.50 at costa": each logged on its own, router twoSpendsTurn).
 */
export function spendWording(raw: string): string | null {
  // (Terra round 5, F2: "parts for the boiler 43.20 innit": a word said at the end for its sound changes nothing about the spend.)
  const t0 = normaliseText(raw ?? '').replace(/[.!]+$/, '').trim().replace(FILLER_TAIL, '').trim();
  if (!t0 || /\?/.test(raw ?? '') || REPLY_FIRST.test(t0)) return null;
  const base = t0.replace(OPENER, '');
  const spelled = spelledAmounts(base);
  let t = spelled;
  let strong = false;
  // "log petrol 20", "add 5 coffee", "note down £12 lunch": the word says it is a spend. Never "add £20 to holiday" (a goal top-up).
  const cmd = /^(?:log|add|record|note(?: down)?|put down|stick down|track)\s+(?:that\s+)?(?:i\s+)?(?:spent\s+)?(.+)$/.exec(t);
  if (cmd) {
    if (/\b(?:to|into|in|towards?)\s+(?:my\s+|the\s+)?[a-z]/.test(cmd[1]) && !/\b(?:on|at|for)\b/.test(cmd[1])) return null;
    t = cmd[1];
    strong = true;
  }
  const each = eachTotal(t);
  if (each) return each;
  // "£4.20 for lunch but mate paid me half back": their half.
  const half = new RegExp(`^(?:spent\\s+|paid\\s+)?${SIGN}(\\d{1,4}(?:\\.\\d{1,2})?)\\s+(?:on|for)\\s+${THING}\\s+but\\s+(?:my\\s+)?[a-z]+\\s+(?:paid|gave|sent)\\s+(?:me\\s+)?(?:back\\s+)?half(?:\\s+back)?(?:\\s+of\\s+it)?$`).exec(t);
  if (half) {
    const pence = Math.round(Number(half[2]) * 100);
    const mine = Math.round(pence / 2);
    if (pence > 1) return `spent ${half[1] ?? '£'}${(mine / 100).toFixed(2).replace(/\.00$/, '')} on ${half[3]}`;
  }
  // A figure in euros or dollars ("€25 on a train ticket in paris", "25 euros on dinner"): said as a spend, so the one pounds-only line
  // answers it (the rules never count another currency).
  const foreign = /^([€$])\s?(\d[\d,]*(?:\.\d{1,2})?)\s+(on|at|for)\s+(.+)$/.exec(t) ?? (() => {
    const m = /^(\d[\d,]*(?:\.\d{1,2})?)\s+(euros?|dollars?|usd|eur)\s+(on|at|for)\s+(.+)$/.exec(t);
    return m ? [m[0], /^(?:euros?|eur)$/.test(m[2]) ? '€' : '$', m[1], m[3], m[4]] : null;
  })();
  if (foreign) return `spent ${foreign[1]}${foreign[2]} ${foreign[3]} ${foreign[4]}`;
  // A spend, then a question about the week with no question mark ("spent 4 on coffee lol whats left now"): the question is marked, so
  // the router logs the spend and answers the question (spendPlusTurn).
  const ask = /^(.*\b(?:spent|paid|bought)\b.*\d.*?)\s+(?:(?:lol|haha+|lmao|so|and|now|ok)\s+)*((?:what'?s|whats|how much|how'?s|hows|am i|what is|wats|wots)\b.*)$/.exec(t);
  if (ask && !/\d/.test(ask[2])) return `${ask[1].replace(/\b(spent|paid|bought)\s+(\d)/, '$1 £$2')}, ${ask[2]}?`;
  // Several spends: two or three parts, each plainly one. (Cut on the text as typed: normaliseText drops the commas.)
  const typed = String(raw ?? '').toLowerCase().replace(/[.!]+$/, '').trim();
  const pieces = (cmd ? typed.replace(/^.*?\b(?:log|add|record|note(?: down)?|put down|stick down|track)\s+(?:that\s+)?(?:i\s+)?(?:spent\s+)?/, '') : typed.replace(OPENER, ''))
    .split(/\s*,\s*(?:and\s+)?|\s+(?:and|&|plus|n)\s+/).map((x) => spelledAmounts(normaliseText(x).replace(/[.!]+$/, '').trim())).filter(Boolean);
  if (pieces.length >= 2 && pieces.length <= 3) {
    const first = pieces[0].replace(/^(?:i\s+)?(?:spent|paid)\s+/, '');
    const parts = [first, ...pieces.slice(1)].map(partOf);
    if (parts.every((p): p is Part => !!p && sure(p, strong))) {
      const shown = parts.map(said);
      return `spent ${shown.length === 2 ? shown.join(' and ') : `${shown[0]}, ${shown[1]} and ${shown[2]}`}`;
    }
    return null;
  }
  const one = partOf(t);
  if (one && sure(one, strong) && (!one.sign || strong)) return `spent ${said(one)}`;
  // Money in or out with a bare figure ("my mum sent me 50", "got a refund of 30 from asos", "took out 40 cash", "made 85 on deliveroo"):
  // the figure is money, so the rules' own not-spending line answers it. Only one figure in the text.
  if ((t.match(/\d+/g) ?? []).length === 1 && !/[£€$₦]/.test(t)) {
    const money = t.replace(/\b(sent me|gave me|paid me|transferred me|refund of|refunded me|refunded|made|earned|took out|withdrew|withdrawn|got out|cashed out|got paid|received)\s+(\d[\d,]*(?:\.\d{1,2})?)\b(?!\s*(?:%|days?|weeks?|hours?|times?|people|items?|orders?|deliveries|drops|jobs|trips))/, '$1 £$2');
    if (money !== t) return money;
  }
  return !cmd && spelled !== base ? spelled : null;
}

/** A count of people: "4", "four". */
const COUNT = '(\\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)';
const countOf = (w: string): number | undefined => (/^\d+$/.test(w) ? Number(w) : NUM_UNITS[w] ?? (w === 'ten' ? 10 : undefined));
/** A money figure with its words ("84", "£84", "84 quid"). */
const MONEY = `${SIGN}(\\d{1,5}(?:\\.\\d{1,2})?)(?:\\s?(?:quid|pounds?))?`;
/** The thing a bill was for: one to three words, no figure, no person or money word. */
const BILL_THING = "([a-z][a-z'&-]*(?:\\s+[a-z][a-z'&-]*){0,2})";
const OTHERS = '(?:mates|friends|people|others|colleagues|of them|pals|guys|girls|lads|family members|workmates|housemates|flatmates)';
const TOTAL = '(?:total|in total|altogether|all in|all together|overall)';
const I_PAID = '(?:i paid|i paid for it|i paid it|i covered it|i got it|i paid the lot|i paid for everyone|paid by me)';

/**
 * Terra round 2 (R3): the everyday ways people say they paid a bill shared by several ("dinner was 84 split between 4 of us, i paid", "split
 * the bill 4 ways, 84 total", "we were 4, i paid 84 for dinner", "i covered dinner for 3 mates, 60 total"), said the way the split code
 * reads surely: "split £84 dinner 4 ways" (it asks who with, then reads back each share). Null for anything else. Pure.
 */
export function splitWording(raw: string): string | null {
  const t = normaliseText(raw ?? '').replace(/[.!]+$/, '').trim().replace(OPENER, '').replace(/\s*,\s*/g, ' ');
  if (!t || /\?/.test(raw ?? '') || REPLY_FIRST.test(t) || t.split(' ').length > 18) return null;
  const say = (sign: string | undefined, fig: string, ways: number | undefined, thing?: string): string | null => {
    if (!ways || ways < 2 || ways > 10 || Number(fig) <= 0) return null;
    const what = thing?.replace(/^(?:the|a|an|our|my)\s+/, '').trim();
    if (what && (NOT_A_THING.test(what) || /^(?:bill|cost|total|tab|it|that|this)$/.test(what))) return `split ${signed(sign, fig)} ${ways} ways`;
    return `split ${signed(sign, fig)}${what ? ` ${what}` : ''} ${ways} ways`;
  };
  // "dinner was 84 split between 4 of us, i paid", "the meal came to £84 split 4 ways and i paid"
  let m = new RegExp(`^(?:the\\s+|our\\s+)?${BILL_THING}\\s+(?:was|came to|cost|cost us|were)\\s+${MONEY}\\s+(?:and\\s+)?(?:we\\s+)?(?:split|shared|divided)(?:\\s+it)?\\s+(?:between|among|by|with)?\\s*${COUNT}(?:\\s+of us|\\s+ways|\\s+people)?(?:\\s+(?:and\\s+|but\\s+)?${I_PAID})?$`).exec(t);
  if (m) return say(m[2], m[3], countOf(m[4]), m[1]);
  // "split the bill 4 ways 84 total", "split dinner 4 ways, £84 in total"
  m = new RegExp(`^split\\s+(?:the\\s+|our\\s+)?(bill|cost|total|tab|dinner|lunch|meal|food|drinks|takeaway|taxi|uber|pizza|breakfast|brunch)\\s+${COUNT}\\s+ways\\s+${MONEY}(?:\\s+${TOTAL})?$`).exec(t);
  if (m) return say(m[3], m[4], countOf(m[2]), m[1]);
  // "we were 4, i paid 84 for dinner", "there were 4 of us and i paid £84 for dinner"
  m = new RegExp(`^(?:we were|there were|there was)\\s+${COUNT}(?:\\s+of us)?\\s+(?:and\\s+)?i\\s+(?:paid|covered|spent)\\s+${MONEY}(?:\\s+(?:for|on)\\s+(?:the\\s+)?${BILL_THING})?$`).exec(t);
  if (m) return say(m[2], m[3], countOf(m[1]), m[4]);
  // "i paid 84 for dinner for 4 of us", "i paid £84 for dinner for the 4 of us"
  m = new RegExp(`^i\\s+(?:paid|covered|spent)\\s+${MONEY}\\s+(?:for|on)\\s+(?:the\\s+)?${BILL_THING}\\s+for\\s+(?:the\\s+|all\\s+)?${COUNT}\\s+of us$`).exec(t);
  if (m) return say(m[1], m[2], countOf(m[4]), m[3]);
  // "i covered dinner for 3 mates, 60 total", "i paid for drinks for 3 friends 45 in total": three others and me, four ways.
  m = new RegExp(`^i\\s+(?:covered|paid for|got|bought|picked up)\\s+(?:the\\s+)?${BILL_THING}\\s+for\\s+(?:me\\s+and\\s+)?(?:my\\s+)?${COUNT}\\s+${OTHERS}\\s+${MONEY}(?:\\s+${TOTAL})?$`).exec(t);
  if (m) { const n = countOf(m[2]); return say(m[3], m[4], n === undefined ? undefined : n + 1, m[1]); }
  return null;
}

/** A figure for a removal: "100 quid", "£1,000,000", "that million", "a grand". */
function removalAmount(t: string): string | undefined {
  if (/\b(?:that|the|a)\s+million\b/.test(t)) return '£1000000';
  if (/\b(?:that|the|a)\s+grand\b/.test(t)) return '£1000';
  const m = /(?:^|\s)([£€$]?\d[\d,]*(?:\.\d{1,2})?k?)(?:\s?(?:quid|pounds?))?(?=\s|$)/.exec(t);
  return m ? (/^[£€$]/.test(m[1]) ? m[1] : `£${m[1]}`) : undefined;
}

/** Words that ask for a spend to go: removed, not counted, a mistake. */
const REMOVE_WORD = /\b(?:undo|delete|remove|cancel|scrap|bin|get rid of|take (?:it |that )?off|take (?:it |that )?out)\b/;
const NOT_SPENT = /\b(?:(?:i\s+)?(?:didn'?t|did not|never)\s+(?:spend|spent)\s+(?:it|that|this)|(?:don'?t|do not|dont)\s+count\s+(?:it|that|this)|(?:shouldn'?t|should not)\s+(?:have\s+)?(?:been\s+)?(?:counted|logged|added)|(?:was|is|it'?s|its|that'?s|thats)\s+a\s+(?:typo|mistake)|(?:it'?s|its|that'?s|thats|it was|that was)\s+(?:a\s+)?work\s+(?:expense|thing|cost)|(?:i'?ll|ill|i will|i'm|im)\s+(?:claim|claiming|expense|expensing)\s+(?:it|that)\s+back)\b/;
/** The whole text says the spend just logged is not to be counted (Terra round 5, F2). */
const NOT_LOGGED = new RegExp('^(?:'
  + "(?:don'?t|dont|do not|no need to)\\s+(?:log|count|add|include|record|track|keep)\\s+(?:that|it|this)(?:\\s+one)?(?:\\s+(?:then|after all|in))?"
  + "|(?:that|this|it)(?:\\s+one)?\\s+(?:doesn'?t|does not|shouldn'?t|should not|won'?t|wont|dont|don'?t)\\s+count"
  + '|take (?:that|it|this)(?: one)? (?:off|out)'
  + '|(?:i\\s+)?(?:paid|got it|bought it|paid for it|paid for that|got that)\\s+(?:with|using|on)\\s+(?:a\\s+|my\\s+|some\\s+)?(?:gift ?cards?|vouchers?|gift vouchers?|points|clubcard points|nectar points|store credit)'
  + "|(?:it was|it'?s|its|that was)\\s+(?:on|with|paid with|paid on|paid for with|bought with)\\s+(?:a\\s+|my\\s+)?(?:gift ?card|voucher|gift voucher|store credit|points)"
  + '|(?:i\\s+)?used\\s+(?:a\\s+|my\\s+)?(?:gift ?card|voucher|gift voucher|store credit|points)(?:\\s+(?:for it|for that|on it|on that))?'
  + ')$');
/** A reason said after it ("…, it was a gift card", "… cos i returned it"): it changes nothing about the removal. */
const REASON_TAIL = /\s+(?:it was|it'?s|its|was|i used|used|i paid with|paid with|cos|coz|cause|because|bc|as|since|i returned it|returned it|i got it free|got it free|it was free|my mate paid|someone else paid)\b.*$/;
/** Never about a spend: a goal, the account, a bank, a subscription, a split, a reminder. */
const NOT_A_SPEND_REMOVAL = /\b(?:first|second|third|fourth|other one|both|goal|goals|pot|account|data|bank|everything|all|reminders?|notifications?|messages?|texts?|subscriptions?|membership|split|disney|netflix|spotify|plan|budget|direct debit|standing order|payment to|transfer)\b/;

/**
 * Terra round 2 (R5): "its a work expense, dont count it", "dont count it", "leave it out", "no dont count that": the whole text says not
 * to count the spend being talked about, with no figure and nothing else asked. At a "Want it counted anyway? Reply yes or no." it is the no.
 */
export function dontCountWording(raw: string): boolean {
  const t = normaliseText(raw ?? '').replace(/[.!]+$/, '').trim();
  if (!t || /\d|\?/.test(raw ?? '') || t.split(' ').length > 12 || NOT_A_SPEND_REMOVAL.test(t)) return false;
  if (/\b(?:do|please|pls)\s+count\b|\bcount it anyway\b/.test(t) && !/\b(?:don'?t|dont|do not)\s+count\b/.test(t)) return false;
  return NOT_SPENT.test(t) || /\b(?:leave|keep) (?:it|that|this) out\b|\b(?:don'?t|dont|do not) (?:log|add|include|record) (?:it|that|this)\b|\bnot (?:spending|my spending|my money)\b/.test(t);
}

/**
 * "cancel the last thing i logged", "its a work expense, dont count it", "undo that 100 quid i didnt spend it", "that million was a typo can
 * i delete it": said the way the undo code reads them ("undo that", "delete the £100"). The undo code finds the item and asks yes / no when
 * it is not certain (or not the last thing). Null for anything else ("cancel my disney+", "delete my account" are not about a spend).
 */
export function removalWording(raw: string): string | null {
  let t = normaliseText(raw ?? '').replace(/[.!?]+$/, '').trim().replace(OPENER, '');
  // (Terra round 5, F2: "nah dont log that, it was a gift card", "no take that off", "oops that one doesn't count", "paid with a voucher":
  // the spend just talked about is not theirs to count. A reply word first is no reply to anything here, and the reason after it changes
  // nothing. "it was a gift card" alone may be what was bought: read as before.)
  {
    const core = t.replace(/^(?:(?:nah|no|nope|actually|oh|oops|whoops|wait|hmm|ah|sorry|soz|ok|okay)\s+)+/, '');
    if (NOT_LOGGED.test(core) || NOT_LOGGED.test(core.replace(REASON_TAIL, '').trim())) return 'undo that';
  }
  // (Terra round 4, H2: "nah delete the brother one", "no scrap the oyster one": a no before a removal that names its spend is no reply
  // to anything: the removal. A bare "no delete it" stays a reply, read as before.)
  const lead = /^(?:nah|no|nope|actually|oh|ok|okay)\s+(?=(?:delete|remove|scrap|undo|cancel|bin|get rid of)\s+(?:the|that|my)\s+[a-z][a-z']+(?:\s+[a-z][a-z']+)?\s+(?:one|spend|entry)$)/.exec(t);
  if (lead) t = t.slice(lead[0].length);
  if (!t || t.split(' ').length > 16 || REPLY_FIRST.test(t)) return null;
  const remove = REMOVE_WORD.test(t);
  const notSpent = NOT_SPENT.test(t);
  if (!remove && !notSpent) return null;
  if (NOT_A_SPEND_REMOVAL.test(t)) return null;
  // (a new spend said with it, "delete that, i spent 12 on lunch", is read as before)
  if (/\b(?:spent|paid|bought)\s+[£€$]?\d/.test(t)) return null;
  const amount = removalAmount(t);
  // (A removal word alone, "bin off the italy thing", "get rid of that one", may mean a goal or anything else: only one that names the
  // last entry, an amount or a spend's label is about a spend. "didn't spend it", "don't count it", "a typo" always are.)
  const lastEntry = /\b(?:last|latest|newest|most recent)\s+(?:thing|one|entry|spend|item|log|payment)\b|\b(?:that|this|the)\s+(?:spend|entry|log)\b/.test(t);
  const label = remove ? /\b(?:delete|remove|undo|scrap|cancel)\s+(?:the|that|my)\s+([a-z][a-z']{1,20}(?: [a-z][a-z']{1,20})?)\s+(?:one|spend|entry)\b/.exec(t) : null;
  if (!notSpent && !lastEntry && !amount && !label) return null;
  if (amount) return `delete the ${amount}`;
  // "delete the coffee one", "remove the nandos one": the label.
  if (label && !/\b(?:last|latest|first)\b/.test(label[1])) return `delete the ${label[1]}`;
  return 'undo that';
}

/**
 * "nah spotify was 6.99 actually", "oops the coffee was 3.20", "sorry lunch cost 12 actually": a spend already logged, its amount fixed.
 * Said the way the correction code reads it ("the spotify was £6.99"). Only with a word that marks a correction (actually, nah, oops…),
 * so "lunch was 12" alone stays as it was read before.
 */
export function amountFixWording(raw: string): string | null {
  const t = normaliseText(raw ?? '').replace(/[.!]+$/, '').trim();
  const m = new RegExp(`^((?:(?:nah|no|nope|oops|sorry|wait|oh|actually|ah)\\s+)*)(?:the\\s+|my\\s+)?([a-z][a-z' ]{1,25}?)\\s+(?:was|cost|came to|is)\\s+(actually\\s+)?${SIGN}(\\d{1,5}(?:\\.\\d{1,2})?)(\\s+actually)?$`).exec(t);
  if (!m) return null;
  const marked = !!m[1].trim() || !!m[3] || !!m[6];
  const thing = m[2].trim();
  if (!marked || /^(?:it|that|this|which|what|there)$/.test(thing) || NOT_A_THING.test(thing)) return null;
  return `the ${thing} was ${m[4] ?? '£'}${m[5]}`;
}

/** What a reply to an unconfirmed "Log £X on Y? Reply yes or no." says, when it says it in its own words (Terra round 4, H2). */
export type LogAskReply =
  | { kind: 'no' }
  | { kind: 'work' }
  | { kind: 'amount'; amount: string }
  /** It names another spend by its thing ("nah delete the brother one" while oyster is asked): that thing. */
  | { kind: 'other'; label: string; remove: boolean };

/** Softeners round a reply ("nah", "tbh", "lol", "actually"), taken off before it is read. */
const ASK_LEAD = /^(?:(?:nah|no|nope|oh|ah|ok|okay|actually|wait|sorry|soz|oops|hmm|um|erm|tbh|honestly|so|yeah|yea|well|mate|bro|right|hang on|hold on|on second thoughts?)\s+)+/;
const ASK_TAIL = /(?:\s+(?:tbh|tho|though|lol|haha|btw|actually|really|mate|bro|thanks|thx|ta|cheers|please|pls|sorry|soz|then|now|anyway|x+))+$/;
/** Ways of saying "don't log it" to the read-back: never a removal of anything older (nothing was logged). */
const SKIP_IT = /^(?:scrap|bin|drop|cancel|delete|remove|forget|ditch|kill|skip|ignore|lose|leave|undo)(?: (?:it|that|this|that one|this one|the lot|all that))?(?: (?:then|off|out))?$|^(?:don'?t|dont|do not|no need to|no need|not worth it|not worth)(?: (?:bother|worry|log|add|save|record|count|track|include|keep|put))?(?: (?:it|that|this|that one|in|down))*(?: (?:then|after all|in))?$|^(?:never ?mind|nevermind|nvm|nm|not that|no need|not that one|changed my mind|i'?ve changed my mind|change of plan|on second thoughts?|that'?s wrong|thats wrong|wrong|it'?s fine|its fine|leave it out|keep it out|take it off|i didn'?t|i didnt|didn'?t happen|didnt happen)$/;

/**
 * Terra round 4 (H2): a reply to "Log £180 on tyres for the car? Reply yes or no." in the person's own words. "scrap it", "dont bother",
 * "nah delete the oyster one" (its own thing) are the no; "that was for work tbh", "its a work expense", "i'll claim it back" leave it out
 * as a work cost; "the oyster one was 40 not 50", "make it 40", "it was 40", "40 not 50" are the ask again with that amount; a removal
 * that names ANOTHER thing ("nah delete the brother one") is returned as that thing, for the router to answer. Null for anything else
 * (read as before). `label`: the ask's own thing.
 */
export function logAskReply(raw: string, label: string | undefined): LogAskReply | null {
  const typed = normaliseText(raw ?? '').replace(/[.!]+$/, '').trim();
  if (!typed || /\?/.test(raw ?? '') || typed.split(' ').length > 14) return null;
  let t = typed;
  for (let i = 0; i < 3; i++) t = t.replace(ASK_LEAD, '').replace(ASK_TAIL, '').trim();
  if (!t) return null;
  const own = (said: string): boolean => {
    const a = said.replace(/^(?:the|my|that|this)\s+/, '').replace(/\s+(?:one|spend|entry|thing|purchase)$/, '').split(/\s+/).filter((w) => w.length > 2 && !/^(?:for|the|and|on|at)$/.test(w));
    const b = (label ?? '').toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2);
    return a.length > 0 && a.some((w) => b.some((x) => x === w || x.startsWith(w) || w.startsWith(x)));
  };
  // (A work cost: "that was for work tbh", "it's a work expense", "for the van", "i'll claim it back", "work thing".)
  if (new RegExp(`^(?:(?:that|it|this|that one|this one|the [a-z]+(?: [a-z]+)?(?: one)?)\\s+(?:was|is|were|'s|s)\\s+|(?:it'?s|its|that'?s|thats)\\s+)?(?:all\\s+|actually\\s+|really\\s+|just\\s+)?(?:${WORK_FOR})$`).test(t)
    || /^(?:i'?ll|ill|i will|i'?m|im|i am|gonna|going to)\s+(?:claim|claiming|expense|expensing|put|putting)\s+(?:it|that|this)\s+(?:back|on (?:my )?expenses|through (?:work|expenses))$|^(?:work|business|job)\s+(?:paid|pays|is paying|will pay)(?:\s+for it)?$/.test(t)) {
    const named = /^the ([a-z]+(?: [a-z]+)?)(?: one)? /.exec(t)?.[1];
    return !named || own(named) ? { kind: 'work' } : null;
  }
  if (SKIP_IT.test(t) || dontCountWording(t)) return { kind: 'no' };
  // (A removal of a thing by name: the ask's own thing is the no; another thing is handed back.)
  const named = /^(?:delete|remove|scrap|cancel|undo|bin|drop|forget|ditch|skip|don'?t log|dont log|do not log)\s+(?:the|that|my)\s+([a-z][a-z']{1,20}(?: (?!one\b|spend\b|entry\b|thing\b)[a-z][a-z']{1,20})?)(?:\s+(?:one|spend|entry|thing))?(?:\s+(?:then|too|as well))?$/.exec(t);
  if (named) return own(named[1]) ? { kind: 'no' } : { kind: 'other', label: named[1], remove: true };
  // (A new amount for the ask: "the oyster one was 40 not 50", "make it 40", "it was 40", "40 not 50", "should be 40", "40 actually".)
  const canon = fixByNameCanon(t);
  const fix = canon ? /^(?:actually )?the (.+?) was (£[\d,.]+)/.exec(canon) : null;
  if (fix) return own(fix[1]) ? { kind: 'amount', amount: fix[2] } : { kind: 'other', label: fix[1], remove: false };
  const bare = /^(?:(?:make|change|put) (?:it|that)(?: to)?|(?:it|that) (?:was|is|should be|should have been|was only|was actually)|should be|(?:i )?meant|it'?s|its)?\s*(£?\d{1,5}(?:\.\d{1,2})?)(?:\s?(?:quid|pounds?))?(?:\s+not\s+£?\d{1,5}(?:\.\d{1,2})?)?(?:\s+(?:actually|instead|sorry|then))?$/.exec(t);
  // (A figure alone, "40" or "£40", is read as before: never taken as this.)
  if (bare && !/^£?\d{1,5}(?:\.\d{1,2})?$/.test(typed)) return { kind: 'amount', amount: bare[1].startsWith('£') ? bare[1] : `£${bare[1]}` };
  return null;
}
