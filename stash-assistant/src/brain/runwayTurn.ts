// "This has to last until..." in the chat (task 13.2). Rules only, no model. RUNWAY_ENABLED=1 only (runwayOn; run 8, question 167: its
// own switch, CATEGORY_PLAN_ENABLED no longer turns it on): the router asks runwayOn first, so with the flag unset it never calls this
// and behaves exactly as before.
//
//   "I've got £120 until the 15th" / "£80 has to last till Friday" / "I have ₦20,000 to last me until payday on the 28th"
//     -> one line: "That's about £20 a day until Sun 15 Nov (6 days)." (run 8, question 168: always the full date). The figure is the engine's (engine/runway.ts, the app's
//        runwayDailyFigure); no model writes or changes it.
//
// An ANSWER ONLY. It does not replace the week, change the budget, log a spend, or store anything (nothing is read from or written to
// `state`): a sentence that says what a person HAS is not money spent (PLAN.md 8.2: "money they have" is a not-spend).
//
// FAIL-SAFE (a user's sentence: log nothing, store nothing, reply with one short line or one question, or say nothing):
//  - the sentence must be a plain statement of what the person has to last: an "I've got / I have / I only have / I'm left with" or an
//    "it has to last / needs to last / to last me" shape, one readable amount in the account's currency, then a day. Anything else
//    (a spend or a past tense, a question, a negative, another person, two amounts, a bare "£120 until the 15th") returns null and the
//    router reads the text as before: an extra turn here would be a new way to mis-read a sentence. (Task 12.2: the router's hook passes
//    `bare: true`, which also reads a bare "£120 until the 15th" whose tail is a day: FORM_BARE_UNTIL. Called without it, as before.);
//  - an amount that cannot be read whole, or "my money has to last till Friday" with no amount: one question, nothing guessed;
//  - no day, a day that has passed, a day that could be two ("Friday" on a Friday, "next Friday" on a Monday, a 31st in a 30-day month),
//    or a day more than a year away: one question that says how to answer in one go (nothing is stored, so the reply is a fresh
//    sentence). Never a guessed day.
// Days are calendar days in the person's own zone (clock.ts: IsoDay arithmetic, never milliseconds), so a month end or a clock change
// cannot move a count.
import type { CurrencyCode, IsoDay, Pence, UserState } from '../types';
import { addDays, daysInMonth, diffDays, toLocalIsoDay, weekdayOf } from '../clock';
import { featureOn } from '../features';
import { hasUnclearMoney, moneyMentions, threshold, withCurrency } from '../money';
import { runwayAnswer, isRealDay } from '../engine/runway';
import { checkMessage } from '../copy/format';
import { runwayAskAmount, runwayAskDate, runwayAskPast, runwayLine } from '../copy/runway';

type Env = Record<string, string | undefined>;

/**
 * The runway answer is on only when RUNWAY_ENABLED is exactly '1' (features.ts). Run 8, question 167: runway has its own switch, and
 * CATEGORY_PLAN_ENABLED alone no longer turns it on. It still stores nothing.
 */
export function runwayOn(env: Env = process.env): boolean {
  return featureOn(env, 'RUNWAY_ENABLED');
}

/**
 * "until the 5th" said on the 10th: the 5th of NEXT month (true) or ask (false). Nobody means yesterday, and the answer shows the full
 * date it chose ("Sat 5 Dec"), so a wrong guess is visible. Run 8, question 168: kept, and every answer names the full date.
 */
export const ROLL_PAST_ORDINAL_TO_NEXT_MONTH = true;

/**
 * "until 3 Jan" said in December is next January when that is no more than this many days away; a month-and-day already past this year
 * and further away than that next year (said on 12 Nov: "until 5 Nov") is a day that has passed: asked about.
 */
export const NEXT_YEAR_WITHIN_DAYS = 92;

/** What a sentence says. null from readRunwaySentence = not a runway sentence at all. */
export type RunwayRead =
  | { kind: 'ok'; amount: Pence; endDay: IsoDay }
  | { kind: 'ask_date'; amount: Pence }
  | { kind: 'ask_past'; amount: Pence }
  | { kind: 'ask_amount' };

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
const MONTH_WORDS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const WEEKDAY_NUM: Record<string, number> = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 };
const WEEKDAY_WORDS = 'mon(?:day)?|tue(?:s|sday)?|wed(?:s|nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?';

/** Words that make a sentence not a plain statement of what is to last: spending, past tense, hypotheticals, negatives, a past "last ...". */
const NOT_A_STATEMENT = new RegExp(
  "n't\\b|\\b(?:not|no|never|none|spent|bought|buy|cost|costs|sent|owe|owes|owed|saved|earned|received|won|lost|"
  + 'withdrew|lent|borrowed|gave|had|was|were|did|lasted|lasts|ago|if|when|whether|might|could|would|can|cannot|maybe|wish|hope)\\b'
  // (Hardening round 3, rig T3 RUN-3: "until last Friday" is a runway with a past day, asked again by readRunwayDay; "last Friday" alone
  // is still a past statement.)
  + `|\\b(?<!\\b(?:until|till|til|'til)\\s+)last\\s+(?:week|month|night|year|weekend|${WEEKDAY_WORDS})\\b`,
  'i',
);

const FILLER_START = /^(?:(?:ok|okay|so|hi|hey|hello|right|well|yeah|yes|btw|just|stash|actually|anyway)[,.!]?\s+)+/;
const FILLER_END = /(?:,?\s+(?:please|pls|thanks|thank you|thx))$/;

// The statement shapes. `§` stands for the one amount (replaced before matching), so no figure is ever read from these patterns.
const POSS = "(?:(?:i|we)(?:'ve|ve)|(?:i|we)(?:\\s+(?:only|just|still|now|currently))*\\s+have)(?:\\s+(?:only|just|still|now|currently|got))*";
const LEFT_WITH = "(?:i'?m|i\\s+am|we're|we\\s+are)\\s+(?:only\\s+)?left\\s+with";
const OWNER = `(?:${POSS}|${LEFT_WITH})`;
const DET = '(?:(?:the|my|this|our)\\s+)?';
const LAST = "(?:(?:has|have)\\s+(?:got\\s+)?to|(?:will|'ll)\\s+have\\s+to|must|needs?\\s+to|got\\s+to|to)\\s+last(?:\\s+(?:me|us))?";
const UNTIL = "(?:until|till|til|'til)";
const THROUGH = `(?:to\\s+(?:get|see|take|tide)\\s+(?:me|us)\\s+(?:over\\s+)?(?:through(?:\\s+to)?|to|till|until|til)|${UNTIL})`;

const FORM_LAST_SUBJECT = new RegExp(`^${DET}§(?:\\s+left)?\\s+${LAST}(.*)$`);
const FORM_OWNER_LAST = new RegExp(`^${OWNER}\\s+§(?:\\s+left)?\\s+${LAST}(.*)$`);
const FORM_NEED_LAST = /^(?:(?:i|we)\s+(?:need|want)|(?:i'll|i\s+will|we'll)\s+need)\s+§\s+to\s+last(?:\s+(?:me|us))?(.*)$/;
const FORM_OWNER_UNTIL = new RegExp(`^${OWNER}\\s+§(?:\\s+left)?(?:\\s+to\\s+(?:spend|live\\s+on))?\\s+${THROUGH}\\s+(.+)$`);
const FORM_LEFT_UNTIL = new RegExp(`^(?:only\\s+)?§\\s+left\\s+${UNTIL}\\s+(.+)$`);
/**
 * Task 12.2 (the router's runway hook only, `bare: true`): a bare "£120 until Friday" / "£150 till the 15th": the amount first, then
 * "until" and a day, nothing else. Without this the rules log it as a £120 spend labelled "until friday". FAIL-SAFE (a user's
 * sentence): it is read only when the day itself is readable (or plainly past or two-way); any other tail ("£20 until 6pm", "£5 till
 * payday") returns null and the router reads the text exactly as before. A spending word anywhere (NOT_A_STATEMENT: spent, bought,
 * cost…) or any word before the amount ("paid £120 until Friday") is not this shape, so a spend stays a spend.
 */
const FORM_BARE_UNTIL = new RegExp(`^(?:only\\s+)?§\\s+${UNTIL}\\s+(.+)$`);
const FORM_MONEY_LAST = /^(?:my|the|our)\s+(?:money|cash)\s+(?:has|have|needs?)\s+to\s+last(.*)$/;

/** Before the day: a payday phrase ("payday on the 28th", "my salary is on Friday", "I get paid on the 25th"). */
const PAYDAY_PREFIX = /^(?:(?:my|the)\s+)?(?:next\s+)?(?:payday|pay\s*day|pay\s*date|salary|wages?|pay)(?:\s+(?:is|being|which\s+is|falls))?(?:\s+on)?\s*|^(?:i|we)(?:'m|\s+am|\s+get|\s+got)\s+(?:(?:my\s+)?(?:wages|salary)|paid)(?:\s+on)?\s*/;
const TAIL_WORD = new RegExp(`^\\s*(?:${UNTIL}|through(?:\\s+to)?|up\\s+to|to|by|into|for)\\s+`);

/** True when `s` mentions a day-like thing ("payday", "next month"...): an unreadable day after "I've got £120 until ..." is then worth one question. */
const DATE_CUE = /\b(?:pay|paid|payday|salary|wages?|month|week|weekend|fortnight|christmas|\d)/;

type DayRead = { kind: 'day'; day: IsoDay } | { kind: 'past' } | { kind: 'ambiguous' } | { kind: 'none' };

function pad(n: number): string {
  return String(n).padStart(2, '0');
}
function dayOf(y: number, m: number, d: number): IsoDay | null {
  const s = `${y}-${pad(m)}-${pad(d)}`;
  return isRealDay(s) ? s : null;
}
const wdNum = (w: string): number => WEEKDAY_NUM[w.slice(0, 3)];

/** A month and day (and maybe a year) as a day: this year, or next year when that is soon (NEXT_YEAR_WITHIN_DAYS), else it has passed. */
function monthDay(today: IsoDay, d: number, m: number, year?: number): DayRead {
  const ty = Number(today.slice(0, 4));
  if (year !== undefined) {
    const day = dayOf(year, m, d);
    if (!day) return { kind: 'none' };
    return day < today ? { kind: 'past' } : { kind: 'day', day };
  }
  const here = dayOf(ty, m, d);
  if (!here) return { kind: 'none' };
  if (here >= today) return { kind: 'day', day: here };
  const next = dayOf(ty + 1, m, d);
  return next && diffDays(today, next) <= NEXT_YEAR_WITHIN_DAYS ? { kind: 'day', day: next } : { kind: 'past' };
}

/** "the 15th" with no month: this month when it is still to come (or today), else next month (ROLL_PAST_ORDINAL_TO_NEXT_MONTH). */
function ordinalDay(today: IsoDay, d: number): DayRead {
  if (d < 1 || d > 31) return { kind: 'none' };
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  if (d > daysInMonth(y, m)) return { kind: 'ambiguous' }; // a 31st in a 30-day month: the 30th, or next month's 31st? ask
  const here = dayOf(y, m, d) as IsoDay;
  if (here >= today) return { kind: 'day', day: here };
  if (!ROLL_PAST_ORDINAL_TO_NEXT_MONTH) return { kind: 'past' };
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const next = dayOf(ny, nm, d);
  return next ? { kind: 'day', day: next } : { kind: 'ambiguous' };
}

/** A weekday: the next one after today. Today's own weekday, and "next <weekday>" when it could mean this week's, are ambiguous. */
function weekday(today: IsoDay, word: string, modifier: string | undefined): DayRead {
  const wd = wdNum(word);
  const now = weekdayOf(today);
  const delta = (wd - now + 7) % 7;
  if (modifier === 'this') return { kind: 'day', day: addDays(today, delta) };
  if (modifier === 'next') {
    if (wd > now) return { kind: 'ambiguous' }; // "next Friday" on a Monday: this Friday, or the one after?
    return { kind: 'day', day: addDays(today, delta === 0 ? 7 : delta) };
  }
  if (delta === 0) return { kind: 'ambiguous' }; // "till Friday" on a Friday: today, or a week away?
  return { kind: 'day', day: addDays(today, delta) };
}

/** The day a phrase names ("the 15th", "Friday", "5 Dec", "28/11", "the end of the month", "tomorrow"), relative to `today`. Exported for tests. */
/** `monthFirst` (hardening C6, MON-5): a person in the US or Canada writes 12/05 for 5 December. */
export function readRunwayDay(phrase: string, today: IsoDay, monthFirst = false): DayRead {
  let s = phrase.trim().replace(/[,;:.]+$/, '').trim();
  s = s.replace(PAYDAY_PREFIX, '').trim();
  s = s.replace(/^(?:on|the\s+day\s+of)\s+/, '').trim();
  s = s.replace(/\s+(?:inclusive|at\s+the\s+latest)$/, '').trim();
  if (s === '') return { kind: 'none' };

  if (s === 'today' || s === 'tonight') return { kind: 'day', day: today };
  if (s === 'tomorrow') return { kind: 'day', day: addDays(today, 1) };
  if (s === 'yesterday') return { kind: 'past' };
  // Hardening round 3 (rig T3 RUN-3): "until last Friday", "till last week" are past days: asked again, never read as a past spend.
  if (new RegExp(`^last\\s+(?:${WEEKDAY_WORDS}|week|weekend|month|night)$`).test(s)) return { kind: 'past' };
  if (/^(?:the\s+)?(?:end\s+of\s+(?:the|this)\s+month|month\s*end|end\s+of\s+month)$/.test(s)) {
    const y = Number(today.slice(0, 4));
    const m = Number(today.slice(5, 7));
    return { kind: 'day', day: dayOf(y, m, daysInMonth(y, m)) as IsoDay };
  }

  const checkWd = (read: DayRead, wdWord: string | undefined): DayRead => {
    if (read.kind !== 'day' || !wdWord) return read;
    return weekdayOf(read.day) === wdNum(wdWord) ? read : { kind: 'ambiguous' }; // "Friday the 20th" when the 20th is not a Friday
  };

  let m = new RegExp(`^(?:(this|next)\\s+)?(${WEEKDAY_WORDS})$`).exec(s);
  if (m) return weekday(today, m[2], m[1]);

  // "Friday 28th", "the 28th", "28th": a day of the month, this month or next (an optional weekday must agree).
  m = new RegExp(`^(?:(${WEEKDAY_WORDS})\\s+)?(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)$`).exec(s)
    ?? new RegExp(`^(?:(${WEEKDAY_WORDS})\\s+)?the\\s+(\\d{1,2})$`).exec(s);
  if (m) return checkWd(ordinalDay(today, Number(m[2])), m[1]);

  // "5 Dec", "5th of December 2026", "Fri 5 Dec"
  m = new RegExp(`^(?:(${WEEKDAY_WORDS})\\s+)?(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_WORDS})(?:\\s+(\\d{4}))?$`).exec(s);
  if (m) return checkWd(monthDay(today, Number(m[2]), MONTHS[m[3]], m[4] ? Number(m[4]) : undefined), m[1]);
  // "Dec 5", "December 5th 2026"
  m = new RegExp(`^(?:(${WEEKDAY_WORDS})\\s+)?(${MONTH_WORDS})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+(\\d{4}))?$`).exec(s);
  if (m) return checkWd(monthDay(today, Number(m[3]), MONTHS[m[2]], m[4] ? Number(m[4]) : undefined), m[1]);
  // "28/11", "28/11/26", "28/11/2026" (day first: the UK and Nigerian way); "11/28" month first in the US and Canada (hardening C6).
  m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(s);
  if (m) {
    const year = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : undefined;
    const [day, month] = monthFirst ? [Number(m[2]), Number(m[1])] : [Number(m[1]), Number(m[2])];
    if (month < 1 || month > 12) return { kind: 'none' };
    return monthDay(today, day, month, year);
  }
  return { kind: 'none' };
}

/** Replaces the one unreadable amount ('£ 1 500', '£1.5 m', '£12M&S') with § so a statement shape can still be recognised. */
const UNREADABLE_AMOUNT = /(?:£|₦|(?<![a-z])(?:gbp|ngn))\s?\d[\d,.'’  ]*[a-z]{0,3}\b|\d[\d,.]*\s?(?:quid|pounds?|naira|ngn|gbp)(?![a-z])/i;

function normalise(masked: string): string {
  let t = masked.toLowerCase().replace(/[’‘]/g, "'").replace(/[\s ]+/g, ' ').trim().replace(/[.!\s]+$/, '').trim();
  t = t.replace(FILLER_START, '').replace(FILLER_END, '').trim();
  return t;
}

/** The shapes in order; each returns what follows the day-marker words (or null when the shape does not fit). */
function restAfterShape(t: string, bare = false): { rest: string; lastForm: boolean; bare?: true } | null {
  for (const re of [FORM_LAST_SUBJECT, FORM_OWNER_LAST, FORM_NEED_LAST]) {
    const m = re.exec(t);
    if (m) return { rest: m[1] ?? '', lastForm: true };
  }
  for (const re of [FORM_OWNER_UNTIL, FORM_LEFT_UNTIL]) {
    const m = re.exec(t);
    if (m) return { rest: m[1] ?? '', lastForm: false };
  }
  if (bare) {
    const m = FORM_BARE_UNTIL.exec(t);
    if (m) return { rest: m[1] ?? '', lastForm: false, bare: true };
  }
  return null;
}

/**
 * What a sentence says about money that has to last until a day, or null when it is not such a sentence. `today` is the person's own
 * calendar day. `currency`, when given, is the account's: an amount written in the other currency is not read here (the router has
 * its own line for that), so it is null. `bare` (task 12.2, the router's hook): also read a bare "£120 until Friday" (FORM_BARE_UNTIL).
 */
export function readRunwaySentence(raw: string, today: IsoDay, currency?: CurrencyCode, o: { bare?: boolean; monthFirst?: boolean } = {}): RunwayRead | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 240 || raw.includes('?')) return null;
  const mentions = moneyMentions(raw);
  let unclear = hasUnclearMoney(raw);
  if (unclear && mentions.length === 1) {
    // "£120 until 5 Dec" and "£120 till 28/11" read as a RANGE ("£120 until 5"): a day straight after the marker word is not a second
    // figure. Only that one cause is set aside; digits left over after the amount ('£1 500') and every other unclear shape still count.
    const at = mentions[0].end;
    unclear = hasUnclearMoney(`${raw.slice(0, at)}${raw.slice(at).replace(/^(\s*(?:until|till|til|'til|’til)\s+)(\d)/i, '$1x$2')}`);
  }

  if (unclear || mentions.length === 0) {
    // An amount that is not readable whole, or none at all: a question only when the rest plainly is a "this has to last" sentence.
    const masked = unclear ? raw.replace(UNREADABLE_AMOUNT, '§ ') : raw;
    const t = normalise(masked);
    if (NOT_A_STATEMENT.test(t)) return null;
    if (unclear && t.includes('§') && restAfterShape(t)) return { kind: 'ask_amount' }; // (never the bare shape: an unclear bare amount reads as before)
    if (!unclear && FORM_MONEY_LAST.test(t)) return { kind: 'ask_amount' };
    return null;
  }
  if (mentions.length !== 1) return null; // two amounts: which one is to last? Nothing is guessed (the router reads it as before)
  const mention = mentions[0];
  if (currency && mention.currency && mention.currency !== currency) return null;
  if (mention.pence > threshold('amount_cap', currency ?? 'GBP')) return null;

  const t = normalise(`${raw.slice(0, mention.index)}§${raw.slice(mention.end)}`);
  if (NOT_A_STATEMENT.test(t)) return null;
  const shape = restAfterShape(t, o.bare === true);
  if (!shape) return null;
  const amount = mention.pence;
  if (shape.bare) {
    // FAIL-SAFE (FORM_BARE_UNTIL): only a tail that is a day (or plainly a past or two-way one) makes a bare amount a runway.
    const read = readRunwayDay(shape.rest.trim(), today, o.monthFirst === true);
    if (read.kind === 'day') return { kind: 'ok', amount, endDay: read.day };
    if (read.kind === 'past') return { kind: 'ask_past', amount };
    if (read.kind === 'ambiguous') return { kind: 'ask_date', amount };
    return null;
  }

  const restTrim = shape.rest.trim();
  // The "has to last" shapes leave whatever follows ("until Friday", "the week", "10 days", nothing); the "got ... until" shapes
  // already consumed the marker word, so their rest is the day phrase itself.
  let phrase: string | null = restTrim;
  if (shape.lastForm) {
    const tail = TAIL_WORD.exec(restTrim);
    phrase = tail ? restTrim.slice(tail[0].length) : null;
  }
  if (phrase === null || phrase === '') return { kind: 'ask_date', amount }; // "has to last the week", "to last 10 days": no day given
  const read = readRunwayDay(phrase, today, o.monthFirst === true);
  if (read.kind === 'day') return { kind: 'ok', amount, endDay: read.day };
  if (read.kind === 'past') return { kind: 'ask_past', amount };
  if (read.kind === 'ambiguous') return { kind: 'ask_date', amount };
  // Not a day we can read ("until payday"): one question when the sentence is a "has to last" one, or names something day-like.
  return shape.lastForm || DATE_CUE.test(phrase) ? { kind: 'ask_date', amount } : null;
}

/**
 * The runway reply for a text, or null when the text is not one (the router then reads it as before). Pure: nothing is read from or
 * written to `state`, no spend is logged, the week is not touched, nothing is sent here (the router sends the reply).
 */
export function runwayTurn(
  _state: UserState,
  raw: string,
  ctx: { now: Date; timeZone: string; currency: CurrencyCode; /** Task 12.2: the router's hook also reads a bare "£120 until Friday". */ bare?: boolean },
): { reply: string } | null {
  let today: IsoDay;
  try {
    today = toLocalIsoDay(ctx.now, ctx.timeZone);
  } catch {
    return null; // an unknown time zone: no day to count from, so no figure
  }
  if (!isRealDay(today)) return null;
  // Hardening C6 (MON-5): a person in the US or Canada (the country they live in, else their bank's) writes dates month first.
  const country = (_state.profile?.homeCountry ?? _state.profile?.country ?? '').toUpperCase();
  const read = withCurrency(ctx.currency, () => readRunwaySentence(raw, today, ctx.currency, { bare: ctx.bare === true, monthFirst: country === 'US' || country === 'CA' }));
  if (!read) return null;
  const reply = withCurrency(ctx.currency, () => {
    if (read.kind === 'ask_amount') return runwayAskAmount();
    if (read.kind === 'ask_past') return runwayAskPast(read.amount);
    if (read.kind === 'ask_date') return runwayAskDate(read.amount);
    const answer = runwayAnswer(read.amount, ctx.currency, read.endDay, ctx.now, ctx.timeZone);
    // Over a year away, or the engine would not count it: ask rather than show a figure for a day that is probably a typo.
    return answer ? runwayLine(answer, today) : runwayAskDate(read.amount);
  });
  return checkMessage(reply, 'reply').length === 0 ? { reply } : null;
}
