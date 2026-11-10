// The deterministic rules parser (PLAN.md 7.1 step 2): covers the bulk of real
// traffic with no LLM. Pure functions only: the date comes in through ctx.today.
import type { Category, FlowState, Intent, IntentResult, IsoDay, Pence, Question } from '../types';
import { daysInMonth, addDays } from '../clock';
import { MONEY_SOURCE, moneyMentions, parseMoney } from '../money';
import { guessCategory, intentKey } from './intents';
import type { NotSpendKind } from '../copy/replies';

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------

/**
 * Lower-case, tidy punctuation. Keeps £, ₦, decimals, thousands commas, apostrophes and '&' (an amount read from this text must see
 * what parseMoney sees: '£1m&s' is M&S, not a million, and turning the '&' into a space would make it '£1m s').
 */
export function normaliseText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^\p{L}\p{N}£₦$€.,'%/:&\s-]/gu, ' ')
    .replace(/[.,]+(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const LEADING_FILLER = /^(?:hey|hi|hello|hiya|yo|ok|okay|so|um|erm|well|stash|please|pls|just|lol|haha+|lmao|right so|quick question|help me(?: to)?|can you tell me|could you tell me|can you|could you|tell me|i want to know|i'?d like to know|id like to know)\s+/;
const TRAILING_FILLER = /\s+(?:please|pls|thanks|thank you|thx|ta|mate|stash)$/;

function stripFiller(t: string): string {
  let out = t;
  for (let i = 0; i < 3; i++) {
    const next = out.replace(LEADING_FILLER, '').replace(TRAILING_FILLER, '');
    if (next === out || next.length === 0) break;
    out = next;
  }
  return out;
}

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

const QUESTION_START = /^(?:what|whats|what's|why|how|hows|how's|when|where|which|who|can|could|should|would|will|is|are|am|do|does|did|any)\b/;

/** True when the text reads as a question rather than a statement or command. */
export function isOpenQuestion(raw: string): boolean {
  const t = stripFiller(normaliseText(raw));
  if (t.split(' ').length < 2) return false;
  return raw.includes('?') || QUESTION_START.test(t);
}

// ---------------------------------------------------------------------------
// Money in text
// ---------------------------------------------------------------------------

const BARE_FOLLOW = '(?=\\s+(?:on|for|at|in|into|to|towards?|cash|card|today|earlier|yesterday|this|last|and|just|so)\\b|$)';
const NOT_AMOUNT_AFTER = '(?!\\s*(?:st|nd|rd|th|am|pm|%|days?|weeks?|months?|years?|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))';
// A bare number read by the patterns below must be the WHOLE number written: never the '12' of '12,500', '12.505' or (a naira user's
// spaced thousands) '15 000'. FAIL-SAFE (a user's sentence): when more of the number follows, read nothing (the caller asks).
const NOT_CUT = '(?![.,]\\d|\\s\\d{3}(?!\\d))';

/** First money amount in text: '£12', '4.50', '12 quid', or a bare number after 'spent/paid/...'. */
export function amountOf(raw: string): Pence | null {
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

/** Any amount (money.ts MONEY_SOURCE, so it always agrees with parseMoney) or a bare number. */
const AMOUNT_TOKEN = new RegExp(`(?:${MONEY_SOURCE})|\\b\\d+(?:\\.\\d{1,2})?\\b`, 'gi');

const LABEL_STOP = new Set([
  'i', "i've", 'ive', "i'd", 'just', 'spent', 'spend', 'spending', 'paid', 'pay', 'bought', 'buy', 'got', 'had', 'cost', 'costs', 'me',
  'cash', 'card', 'on', 'for', 'at', 'a', 'an', 'some', 'the', 'my', 'about', 'around', 'roughly', 'today', 'earlier', 'this',
  'morning', 'afternoon', 'tonight', 'only', 'it', 'was', 'that', 'in', 'of', 'to', 'and', 'with', 'quid', 'pounds', 'pound', 'gbp', 'k',
  'picked', 'up', 'grabbed', 'treated', 'myself', 'log', 'add', 'put', 'down', 'were', 'is', 'are',
]);

function labelFrom(t: string): string | undefined {
  // An '&' inside a name stays ('m&s'); one standing alone or left at a word's edge once the amount is gone ('£20&£10 on lunch',
  // '£12&change') is not part of the label.
  const words = t.replace(AMOUNT_TOKEN, ' ').replace(/[£₦]/g, ' ').replace(/(?<!\p{L})&|&(?!\p{L})/gu, ' ').split(/\s+/).filter((w) => w && !LABEL_STOP.has(w));
  if (words.length === 0) return undefined;
  const label = words.join(' ').slice(0, 30).trim();
  return label.length > 0 ? label : undefined;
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
  } else if (/\bchristmas\b|\bxmas\b/.test(t)) {
    result = nextOccurrence(12, 25, today);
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
  n = n.replace(/\s+(?:goal|fund|pot|savings?)$/, '').trim();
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

/** Pulls name / target / date out of a goal phrase. Each part is undefined when not said. */
export function parseGoalPhrase(raw: string, today: IsoDay, original: string = raw): { name?: string; target?: Pence; targetDate?: IsoDay } {
  const t = normaliseText(raw);
  const out: { name?: string; target?: Pence; targetDate?: IsoDay } = {};
  let target = parseMoney(t);
  if (target === null) {
    const m = t.match(new RegExp(`\\b(?:save|saving|aside|goal(?: of)?|target(?: of)?|need|want)\\s+(?:up\\s+)?(?:about |around |roughly )?(\\d{2,9}(?:\\.\\d{1,2})?)\\b${NOT_CUT}${NOT_AMOUNT_AFTER}`));
    if (m) target = Math.round(Number(m[1]) * 100);
  }
  // "£50 a week for a wedding" is how fast, not how much: leave the target to be asked.
  const perPeriod = new RegExp(`(?:${AMOUNT_TOKEN.source})\\s*(?:a|per|every|each)\\s+(?:week|wk|month|fortnight)\\b|\\b(?:weekly|monthly)\\b`).test(t);
  if (target !== null && target > 0 && !perPeriod) out.target = target;
  const stop = '(?=\\s+(?:by|before|until|till|in\\s+\\d|in\\s+(?:a|an|one|two|three|four|five|six)\\b|on|from|next|this|for|that|and|so)\\b|$)';
  // "so I can go to Italy", "to go Italy", "so we can buy a car"
  {
    const lead = '\\b(?:so (?:that )?(?:i|we) can|so i could|in order to|to)\\s+';
    const purpose = t.match(new RegExp(`${lead}(?:go|travel|fly|head|get away)\\s+(?:to |on |for )?(?:a |an |my |the |our )?(.+?)${stop}`))
      ?? t.match(new RegExp(`${lead}(?:buy|get|afford|pay for|treat (?:myself|me|us) to)\\s+(?:a |an |my |the |our |some )?(.+?)${stop}`));
    const name = purpose ? cleanGoalName(purpose[1].replace(AMOUNT_TOKEN, ' '), original) : undefined;
    if (name) out.name = name;
  }
  const nm = t.match(new RegExp(`\\b(?:for|towards?)\\s+(?:a |an |my |the |our |some )?(.+?)${stop}`));
  if (nm && !out.name) {
    const name = cleanGoalName(nm[1].replace(AMOUNT_TOKEN, ' '), original);
    if (name) out.name = name;
  }
  // "goal: £800 holiday", "new pot £300 christmas": the words left over are the name.
  if (!out.name) {
    const bare = t.match(/^(?:new |start (?:a )?|set (?:a )?)?(?:savings? )?(?:goal|pot|fund)\b:?\s*(.+)$/);
    if (bare) {
      const words = bare[1].replace(AMOUNT_TOKEN, ' ').replace(/[£₦]/g, ' ').split(/\s+/)
        .filter((w) => w && !['for', 'of', 'to', 'a', 'an', 'my', 'the', 'by', 'in'].includes(w) && !MONTHS[w]);
      if (words.length >= 1 && words.length <= 3) {
        const name = cleanGoalName(words.join(' '), original);
        if (name) out.name = name;
      }
    }
  }
  const date = parseTargetDate(t, today);
  if (date) out.targetDate = date;
  return out;
}

// ---------------------------------------------------------------------------
// Topics that are not intents: advice, "can I afford", other open questions
// ---------------------------------------------------------------------------

const ADVICE_RE = /\b(invest\w*|crypto\w*|bitcoin|btc|ethereum|loans?|credit cards?|mortgages?|pensions?|tax(?:es)?|isas?|stocks?|shares|etfs?|trading|forex|savings accounts?|interest rates?|remortgag\w*)\b/;

/** True when the text asks about investing, borrowing, tax and the like. Council tax and student loan bills are not advice. */
export function isAdviceRequest(raw: string): boolean {
  const t = normaliseText(raw).replace(/\bcouncil tax\b/g, ' ').replace(/\bstudent loan\b/g, ' ');
  return ADVICE_RE.test(t);
}

// "is £12 ok for lunch?", "would £40 be too much?": asking, never logging (task 4.1).
const AFFORD_RE = /\b(afford|can i (?:buy|get|spend|have|treat)|could i (?:buy|get|spend)|should i (?:buy|get|spend)|is it (?:ok|okay|alright|fine) to (?:buy|spend|get)|am i (?:ok|okay) to (?:buy|spend|get)|enough (?:for|to buy)|worth buying)\b|^(?:is|are|would|will|does|do)\b.{0,30}\b(?:ok|okay|alright|fine|too much|too expensive|a lot|reasonable|worth it)\b/;
const TIME_WORD = /^(?:this|today|tonight|tomorrow|now|right|or|and|if|when|at|before|after|please)\b/;
const LABEL_END = '(?=\\s+(?:this|today|tonight|tomorrow|now|right|or|and|if|when|at|before|after|please)\\b|$)';

export type Topic =
  | { kind: 'advice' }
  | { kind: 'afford'; amount: Pence; label?: string }
  | { kind: 'open' };

/** What a low-confidence message is really about, so the router never needs the LLM to guess. */
export function detectTopic(raw: string): Topic | null {
  if (isAdviceRequest(raw)) return { kind: 'advice' };
  const t = normaliseText(raw);
  const amount = parseMoney(t) ?? amountOf(t);
  if (AFFORD_RE.test(t) && amount !== null) {
    let label: string | undefined;
    const after = t.slice(t.search(AMOUNT_TOKEN) >= 0 ? t.search(AMOUNT_TOKEN) : 0)
      .replace(AMOUNT_TOKEN, ' ').replace(/^[\s£₦]+/, '').replace(/^(?:be |a |is )?(?:ok|okay|alright|fine|too much|too expensive|a lot|reasonable|worth it)\b\s*/, '');
    const m = after.match(new RegExp(`^(?:on |for )?(?:a |an |the |some )?([a-z][a-z' -]{1,30}?)${LABEL_END}`));
    if (m && !LABEL_STOP.has(m[1].trim()) && !TIME_WORD.test(m[1].trim())) label = m[1].trim();
    if (!label) {
      const b = t.match(/afford\s+(?:a |an |the |some |to buy |to get )?([a-z][a-z' -]{1,30}?)\s+(?:for|at|costing|that costs|which costs)\b/);
      if (b && !LABEL_STOP.has(b[1].trim())) label = b[1].trim();
    }
    return { kind: 'afford', amount, ...(label ? { label } : {}) };
  }
  if (isOpenQuestion(raw)) return { kind: 'open' };
  return null;
}

// ---------------------------------------------------------------------------
// The parser
// ---------------------------------------------------------------------------

export interface RulesContext {
  pendingQuestion?: Question; flow?: FlowState; today: IsoDay;
  /** Stash's last message (sent a moment ago) ended in a question that no question or flow object is waiting on: a short reply with a number is its answer, not a spend. */
  justAsked?: boolean;
}

/**
 * `notSpend`: the text has an amount in it that is NOT a spend (a bill, money in, a plan...): nothing is logged and the router says why.
 * `specific`: the alternatives are real readings of the text (a lone amount, "daily"), not guesses: with no model they are still offered.
 */
type Res = IntentResult & { alternatives?: Intent[]; notSpend?: { kind: NotSpendKind; amount?: Pence }; specific?: true };

function res(intent: Intent, confidence: number, alternatives?: Intent[], specific?: true): Res {
  return { intent, confidence, source: 'rules', ...(alternatives && alternatives.length ? { alternatives } : {}), ...(specific ? { specific } : {}) };
}

/** An amount that is not a spend: unknown, so nothing acts on it, with the reason for the reply. */
function notSpendRes(kind: NotSpendKind, amount?: Pence): Res {
  return { intent: { type: 'unknown' }, confidence: 0.3, source: 'rules', notSpend: { kind, ...(amount !== undefined ? { amount } : {}) } };
}

const PAUSE_RE = /^(?:stop|pause|unsubscribe|mute|quit|opt out|stop it)(?:\s+(?:it|all|messages?|texts?|texting|texting me|messaging|messaging me|everything|please|now|for now|the messages|the texts))*$|^(?:stop|leave me alone|stop messaging me|stop texting me)$/;
const RESUME_RE = /^(?:resume|start|unpause|restart|start again|start up again|unmute|turn me back on|carry on|unstop|start messages?|resume messages?|un pause)$/;
const YES_RE = /^(?:yes|y|yeah|yea|yep|yup|ya|aye|sure|ok|okay|k|kk|yes please|do it|go ahead|go for it|confirm|confirmed|sounds good|that'?s right|thats right|correct|right|absolutely|definitely|of course|fine|alright|agreed|start it|yes start it|yes,? start it|yes start|let'?s do it|lets do it|please do|yes i do|yeah sure|sure thing|that works|works for me)$/;
const NO_RE = /^(?:no|n|nope|nah|no thanks|no thank you|cancel|never mind|nevermind|dont|don't|not now|keep it|leave it|nope thanks|no way|not really|i'?m good)$/;
const GREETING_RE = /^(?:hi|hello|hey|hiya|yo|hey there|hi there|hello there|good (?:morning|afternoon|evening)|morning|evening|afternoon|sup|howdy|heya)(?: stash)?$/;
const THANKS_RE = /^(?:thanks|thank you|thx|ta|cheers|ta very much|many thanks|brilliant|great|perfect|nice|cool|lovely|awesome|amazing|good|sweet|got it|noted|cheers stash|great thanks|nice one|legend|love it)(?: stash| so much| a lot| very much| mate| a lot stash)?$/;
const HELP_RE = /^(?:help|menu|commands|options|what can you do|what do you do|how does this work|how do i use this|how do you work|what are you|who are you|what is this|instructions)$|^help\b/;
const NUMBER_RE = /^(?:option |number |no\.? |#|choice )?([1-9])(?:[.)])?(?: please| thanks)?$/;
const NUMBER_WORD_RE = /^(one|two|three|four|first|second|third|fourth)$/;
const NUMBER_WORD_KEY: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', first: '1', second: '2', third: '3', fourth: '4' };

const SPEND_VERB = /\b(spent|spend|paid|pay|bought|buy|cost|costs|got|grabbed|picked up|had|treated|splashed)\b/;

// ---------------------------------------------------------------------------
// What counts as a spend (task 4.1). A sentence with an amount in it is a spend only when it says the person spent it: money in,
// a bill they are describing, a debt, a plan and a day that is not today are not. Each rule matches a MEANING ("is my rent",
// "went up to", "owes me"), not one sentence.
// FAIL-SAFE (a user's sentence): when it might not be a spend it logs NOTHING and gets one short line (copy/replies.ts notASpend).
// Nothing is dropped quietly, and no amount is ever invented or changed.
// ---------------------------------------------------------------------------

/** Money coming in: pay, a bonus, a refund, "mum sent me", "got £15 back from Amazon". Held out of spending (money in is never a spend). */
const MONEY_IN = /\b(?:got paid|get paid|gets paid|paid me|pays me|paying me|pay ?day|salary|wages?|bonus|received|earned|gave me|sent me|transferred me|refund(?:ed)?|cash ?back|reimburse\w*|money back|pocket money|earn(?:s|ed|ing)?|i'?m paid|i am paid|my (?:pay|income|allowance|stipend|pension|benefits?|earnings|commission)|back from)\b|\bgot\b.{0,30}\bback\b|\bgave\b.{0,15}\bback\b/;
/** "got £20 from mum": money received. ("got a coffee £3" is a spend: only an amount straight after "got" and then "from" is money in.) */
const GOT_FROM = new RegExp(`\\bgot\\s+(?:${MONEY_SOURCE})\\s+from\\b`);
/** Money between people: owed, lent, borrowed, paid back to someone. Neither the person's income nor their spending until they say so. */
const OWED = /\b(?:owes? me|owed me|i owe|owe|lent|lend(?:ing)?|loaned?|borrow(?:ed|ing)?|iou)\b|\b(?:paid|pay|paying|repaid|repay)\b.{0,20}\bback\b/;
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
const RECURRING = new RegExp(`(?:${MONEY_SOURCE})\\s*(?:a|per|every|each)\\s+(?:week|wk|month|fortnight|year)\\b`);
/** A price or amount being described, not paid: "went up to", "is now", "now costs". */
const PRICE_CHANGE = /\b(?:went|goes|going|gone) (?:up|down)\b|\b(?:has|have) (?:risen|increased|dropped|fallen)\b|\b(?:increased|rose|rising|dropped|fell)\b|\b(?:is|are) now\b|\bnow costs?\b/;
/**
 * Said about the future or not for sure: a plan word ("going to", "might", "maybe", "thinking of", "planning to", "I'll", "would like to",
 * "fancy") followed by ANY verb, or "tomorrow" / "next week". The meaning is "not done yet", so the verb does not matter ("might go for a
 * £20 meal", "might go to the cinema, £12"). FAIL-SAFE: a plan with an amount in it is never logged as spent.
 */
const PLAN = /\b(?:going to|gonna|about to|planning to|planning on|plan to|thinking of|thinking about|considering|hoping to|want to|wanna|need to|have to|might|maybe|perhaps|may(?! \d)|could|fancy|i'?ll|i will|will|would like to|i'?d like to)\b.{0,40}\b[a-z]{2,}\b|\btomorrow\b|\bnext (?:week|month|year|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/;
const MONTH_NAME = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const WEEKDAY = '(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)';
/** A day that is not today: Stash logs spends for today only, so it never files "last friday" under today. ("yesterday" and "last night" are loosely today's: accepted limit.) */
const OTHER_DAY = new RegExp(`\\blast (?:week|month|year|weekend|${WEEKDAY})\\b|\\b(?:\\d+|a|an|one|two|three|few|couple of) (?:days?|weeks?|months?|years?) ago\\b|\\b(?:in|last|next|this|since|back in|during) ${MONTH_NAME}\\b|\\bon ${WEEKDAY}s?\\b|\\bon the \\d{1,2}(?:st|nd|rd|th)\\b`);
/** The person did it: they spent, paid, bought, had. (Not "cost"/"costs": "my rent costs £650" describes a bill.) */
const ACTION = /\b(?:spent|spend|spending|paid|pay|bought|buy|got|grabbed|picked up|had|treated|splashed|cost me|ordered)\b/;

/** A past doing word ("spent", "paid", "bought", "cost me", "got" (not "got to")) earlier in the text: what follows is a comment on a spend, not a plan. */
const DONE_BEFORE = /\b(?:spent|paid|bought|cost me|got(?! to\b)|grabbed|treated)\b/;
/** The text is about the future. A plan word that comes AFTER a past doing word ("paid £12 for lunch, will do better tomorrow") does not make the spend a plan. */
function isPlan(t: string): boolean {
  const m = PLAN.exec(t);
  return !!m && !DONE_BEFORE.test(t.slice(0, m.index));
}

/** Why this text is not a spend, or null when it may be one. `acts`: the text has a doing word. */
function notSpendKind(t: string, acts: boolean): NotSpendKind | null {
  if (MONEY_IN.test(t) || GOT_FROM.test(t)) return 'money_in';
  if (OWED.test(t)) return 'owed';
  if (!acts && (REGULAR_NOUN.test(t) || RECURRING.test(t) || PRICE_CHANGE.test(t))) return 'regular';
  if (isPlan(t)) return 'plan';
  if (OTHER_DAY.test(t)) return 'other_day';
  return null;
}

/**
 * The amount in a text, whether it said what it is, and (when two readings disagree) the other one.
 * A bare '8.30', '5k' or '12.05' (no sign or word) could be a time, a distance or a date: it counts as a spend only with a doing word
 * ("spent 4.50 on coffee"). money.ts reads every amount (and drops a clock time like "the 7.45 train"): this adds no pattern. Order:
 *  1. the amount straight after a doing word ("spent 12.50", "paid £8", "cost me 900") is the spend, whatever else is in the text
 *     ("spent 12.50 on lunch, only £20 left" is £12.50; "spent 25.00 on dinner plus a £5 tip" is £25);
 *  2. otherwise an amount with a sign or a currency word ("caught the 7.45 train, cost me £12"... the time is already dropped);
 *  3. a bare amount and a signed one that disagree, with neither rule deciding, are `conflict`: the caller logs NOTHING and asks which.
 */
const DOING_BEFORE_AMOUNT = /\b(?:spent|spend|paid|pay|bought|buy|cost(?: me)?)\s+(?:(?:about|around|roughly|only|just|up)\s+)*/g;
function readAmount(t: string): { pence: Pence; signed: boolean; conflict?: Pence } | null {
  const mentions = moneyMentions(t);
  DOING_BEFORE_AMOUNT.lastIndex = 0;
  for (let m = DOING_BEFORE_AMOUNT.exec(t); m; m = DOING_BEFORE_AMOUNT.exec(t)) {
    const at = m.index + m[0].length;
    const direct = mentions.find((x) => x.index === at);
    if (direct) return { pence: direct.pence, signed: direct.currency !== undefined };
    // a bare whole number straight after the doing word ("spent 20 on lunch"): amountOf's own verb-and-number reading
    // (same follow-on rules as amountOf: "bought 2 tickets" is a count, "spent 20 on lunch" is an amount)
    const bare = t.slice(at).match(new RegExp(`^(\\d{1,9}(?:\\.\\d{1,2})?)\\b${NOT_CUT}${NOT_AMOUNT_AFTER}${BARE_FOLLOW}`));
    if (bare && Number(bare[1]) > 0) return { pence: Math.round(Number(bare[1]) * 100), signed: false };
  }
  const signed = mentions.find((x) => x.currency !== undefined);
  const bare = mentions.find((x) => x.currency === undefined);
  if (signed) return { pence: signed.pence, signed: true, ...(bare && bare.pence !== signed.pence ? { conflict: bare.pence } : {}) };
  if (bare) return { pence: bare.pence, signed: false };
  const p = amountOf(t);
  return p === null ? null : { pence: p, signed: false };
}

/**
 * "Yeah that works, and I want to set a goal…": a yes or no to the waiting
 * question followed by something else. Returns the reply and the rest (raw), or
 * null when the message isn't shaped like that.
 */
export function splitLeadingReply(raw: string): { reply: 'confirm' | 'decline'; rest: string } | null {
  const words = String(raw ?? '').trim().split(/\s+/);
  for (let k = Math.min(4, words.length - 2); k >= 1; k--) {
    const head = normaliseText(words.slice(0, k).join(' '));
    const rest = words.slice(k).join(' ').replace(/^[\s,.;:!-]+/, '').replace(/^(?:and|also|plus|but|then|oh and)\s+/i, '');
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

/** Does this text clearly ask for one of the "other" intents (not an answer to a question)? */
export function parseRules(raw: string, ctx: RulesContext): Res {
  const base = normaliseText(raw ?? '');
  if (!base) return res({ type: 'unknown' }, 0);
  const hasQ = (raw ?? '').includes('?');
  const t = stripFiller(base);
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
  if (YES_RE.test(t)) return res({ type: 'confirm' }, 0.95);
  if (NO_RE.test(t)) return res({ type: 'decline' }, 0.95);

  // Small talk, help, explain
  if (GREETING_RE.test(base)) return res({ type: 'smalltalk' }, 0.9);
  if (THANKS_RE.test(base) || THANKS_RE.test(t)) return res({ type: 'smalltalk' }, 0.9);
  if (HELP_RE.test(t)) return res({ type: 'help' }, 0.95);
  if (/\bwhy\b/.test(t) || /\bhow did you (?:work|get|calculate|come up|figure|know)/.test(t)
    || /\bhow (?:is|was|'?s) (?:that|it|this) (?:worked|calculated|figured|worked out)/.test(t)
    || /\bhow do you (?:know|work (?:it|that) out|calculate)/.test(t) || /^(?:explain|explain that|explain please|show (?:me )?(?:the )?(?:maths|math|working|workings))$/.test(t)) {
    return res({ type: 'explain' }, 0.92);
  }

  // Putting money into a goal (before goal creation: 'put £20 in holiday')
  if (amount !== null) {
    const amt = `(?:${MONEY_SOURCE}|\\d[\\d,]*(?:\\.\\d{1,2})?)`;
    const put = t.match(new RegExp(`\\b(?:put|add(?:ed)?|mov(?:e|ed)|pop(?:ped)?|stick|stuck|transfer(?:red)?|chuck(?:ed)?|throw|threw)\\s+(?:in\\s+)?(?:another\\s+)?${amt}\\s+(?:in|into|to|towards?|onto)\\s+(?:my\\s+|the\\s+|our\\s+)?(.+)$`))
      ?? t.match(new RegExp(`\\b(?:save|set aside|put aside|stash)\\s+${amt}\\s+(?:into|towards?)\\s+(?:my\\s+|the\\s+|our\\s+)?(.+)$`))
      ?? t.match(new RegExp(`^${amt}\\s+(?:in|into|to|towards?)\\s+(?:my\\s+|the\\s+)?(.+?)(?:\\s+(?:goal|pot|fund))?$`));
    if (put && !hasQ) {
      const goalName = cleanGoalName(put[1]);
      return res({ type: 'goal_add_money', ...(goalName ? { goalName } : {}), amount }, 0.9);
    }
  }

  // Goals
  if (/^(?:my )?goals?$|^(?:show|list|see|check|view|what are|how are|how'?s|hows|how is)(?: me)?(?: all)?(?: of)? (?:my )?(?:savings? )?goals?(?: going| doing)?$/.test(t)
    || /\bhow much (?:have i|did i|i'?ve) (?:saved|put (?:away|aside))\b/.test(t) || /^(?:my )?savings$/.test(t)) {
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
    || /\bwhat'?s (?:left|remaining)\b/.test(t) || /\bam i (?:on track|ok|okay|over|under|doing ok|overspending)\b/.test(t) || /\bweek so far\b/.test(t)) {
    if (/\btoday\b/.test(t) && /\b(left|remaining|spare)\b/.test(t)) return res({ type: 'spend_today' }, 0.85);
    return res({ type: 'week_status' }, 0.92);
  }
  if (amount === null && (/\b(?:bills?|coming out|going out|upcoming|direct debits?|standing orders?)\b/.test(t)
    || /\bwhat'?s due\b|\bwhat do i (?:owe|have to pay)\b|\b(?:due|payments?) (?:this|next|today|tomorrow)\b|\bwhen (?:is|are) (?:my|the)\b.*\bdue\b/.test(t))) {
    return res({ type: 'upcoming_bills' }, 0.9);
  }

  // Starting a goal
  const questionish = hasQ || QUESTION_START.test(t);
  if (/^(?:new|start|set|create|add|make)(?: me)?(?: a| another| my)?(?: new)?(?: savings?)? goal$|^(?:i )?(?:want|need|would like|'?d like) (?:to )?(?:set|start|make|create) (?:a )?(?:new )?(?:savings? )?goal$/.test(t)) {
    return res({ type: 'set_goal' }, 0.92);
  }
  const startsGoal = /\b(?:set|start|make|create|open)\s+(?:me\s+)?(?:up\s+)?(?:a\s+|an\s+|another\s+|my\s+)?(?:new\s+)?(?:savings?\s+)?(?:goal|pot|fund)\b/.test(t)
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
  const reading = readAmount(t);
  const acts = ACTION.test(t);
  if (reading && !questionish) {
    const why = notSpendKind(t, acts);
    // A question is waiting and the text is not about doing something ("it's my rent, £650"): it is the answer, and the answer code reads it.
    if (why && ctx.pendingQuestion && !acts) return res({ type: 'answer', questionId: ctx.pendingQuestion.id, freeText: raw.trim() }, 0.7);
    if (why) return notSpendRes(why, reading.pence);
  }
  // Stash just asked something ("How much is your rent?") and nothing is waiting for the answer: "£650" or "650 rent" is that
  // answer, not a spend. FAIL-SAFE: a short reply with a number, right after a question, is never logged.
  if (ctx.justAsked && !acts && !questionish && /\d/.test(t) && t.split(' ').length <= 4) {
    return notSpendRes('answer', reading?.pence);
  }

  // A bare amount and a signed amount that disagree, and no doing word says which is the spend: log NOTHING and ask (both are offered).
  // FAIL-SAFE: never pick one of two amounts for the person.
  if (reading?.conflict !== undefined && !questionish) {
    const both: Intent[] = [{ type: 'log_spend', amount: reading.pence }, { type: 'log_spend', amount: reading.conflict }];
    return res({ type: 'unknown' }, 0.4, both, true);
  }

  // Logging a spend. A bare number ('8.30', '5k', '12.05') says nothing about what it is: it needs a doing word ('spent 4.50').
  const loggable = reading && (reading.signed || acts) ? reading.pence : null;
  if (loggable !== null && !questionish) {
    const label = labelFrom(t);
    const labelWords = label ? label.split(' ').length : 0;
    const intent: Intent = { type: 'log_spend', amount: loggable, ...(label ? { label, category: guessCategory(label) as Category } : {}) };
    if (SPEND_VERB.test(t)) return res(intent, 0.9);
    if (labelWords >= 1 && labelWords <= 3) return res(intent, 0.85);
    if (labelWords === 0) {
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

  const alternatives = weakSignals(t, loggable);
  return res({ type: 'unknown' }, alternatives.length ? 0.3 : 0.15, alternatives);
}
