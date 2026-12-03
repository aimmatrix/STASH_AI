// Conversation push (17 Nov 2026, tester D, 3.2 out of 5: "it repeatedly answered questions with the wrong period or lost the subject of
// a follow-up"). How a QUESTION is read: what it names (a period, a kind of spending, a goal, an account), whether it leans on the last
// turns (a follow-up or a correction), and whether one of the rules' fixed replies answers it exactly as asked.
//
// THE RULE (router.ts questionTurn uses it): a text that asks something, or follows up on the last turns, is read by the model FIRST
// unless the rules OWN it: the text (filler words dropped) is one of the canonical phrasings of the fixed reply the rules would give,
// with nothing left over: no period, kind, goal or account name, comparison, or "then / again / instead / actually / no I meant" the
// fixed reply would ignore. Everything here only reads text; nothing is changed, and a text that changes something (a spend, money into
// a goal, a split, an answer to an open question) never gets here (router.ts checks first).
import type { Goal, Intent, UserState } from '../types';
import { normaliseText } from './rules';
import { CATEGORY_WORDS } from './planTurn';

/** Words that add nothing to what is asked ("pls", "rn", "exactly"). Dropped before a text is compared with a canonical phrasing. */
// (Terra test, 20 Nov 2026: "bro how much did i blow on takeaways last week fr": bro, bruv, fr, ngl and fam are filler too.)
const FILLER = /\b(?:please|pls|plz|mate|stash|hey|hi|hiya|ok|okay|so|um|erm|right now|rn|atm|at the moment|now|just|quickly|quick|exactly|currently|lol|tbh|again pls|bro|bruv|fr|ngl|fam)\b/g;

/**
 * Review fix 3 (sweep): the short forms and slips people type for a period or a question word ("this mnth", "in jan", "wat did i spend
 * yday", "hw much"), read as the words the shapes and periodOf know. Whole words only; "may" and "march" are never shortened here.
 */
const TYPOS: [RegExp, string][] = [
  // (Terra test, 20 Nov 2026: "hw mch lft tdy". Before "hw", which reads "how" only before "much".)
  [/\b(?:mch|muh|mutch)\b/g, 'much'], [/\b(?:lft|lef)\b(?= (?:today|for|this|to|of|in|on|till|until|after|tdy|tday)\b|$)/g, 'left'],
  [/\b(?:mnth|mth|mnt|monh|moth)\b/g, 'month'], [/\b(?:wk|wek|weeek)\b/g, 'week'], [/\b(?:wat|wot|wht|waht)\b/g, 'what'],
  [/\b(?:hw|hwo|ho)\b(?= much| many| am| is| are| did| do)/g, 'how'], [/\b(?:spnd|spedn|spned)\b/g, 'spend'], [/\b(?:spnt|spet)\b/g, 'spent'],
  [/\bjan\b/g, 'january'], [/\b(?:feb|febuary)\b/g, 'february'], [/\bapr\b/g, 'april'], [/\bjun\b/g, 'june'], [/\bjul\b/g, 'july'],
  [/\baug\b/g, 'august'], [/\b(?:sept|sep|septmber|setpember|septemebr)\b/g, 'september'], [/\b(?:oct|ocotber|octber)\b/g, 'october'],
  [/\b(?:nov|novmber|novemeber)\b/g, 'november'], [/\b(?:dec|decmber|decemebr)\b/g, 'december'], [/\b(?:ytd)\b/g, 'this year so far'],
  [/\b(?:yesterdy|yesturday|yeserday)\b/g, 'yesterday'], [/\b(?:tday|tdy|todya)\b/g, 'today'],
];
export function fixTypos(t: string): string {
  let out = t;
  for (const [re, w] of TYPOS) out = out.replace(re, w);
  return out;
}

/** Lower case, one space, no end punctuation, "what's" for "whats", filler dropped. */
export function tidyAsk(raw: string): string {
  return fixTypos(normaliseText(String(raw ?? ''))).replace(/[?!.,]+/g, ' ').replace(/\bwhats\b/g, "what's").replace(/\bhows\b/g, "how's")
    .replace(FILLER, ' ').replace(/\s+/g, ' ').trim();
}

/** A question in form: a question mark, or it opens with a question word ("what", "how", "am", "any"…). */
const QUESTION = /\?|^(?:(?:and|but|so|ok|okay|also|then|hey)\s+)?(?:what|whats|what's|when|where|which|who|why|how|hows|how's|can|could|should|would|is|isn't|are|am|do|does|did|will|tell|show|give|any|explain)\b/i;

/**
 * A follow-up or a correction that leans on the last turns: "and plaid?", "what about the other one", "no, this month", "i meant the
 * italy goal", "is that bad", "why?", "explain that a bit more", "before then?", "how much have i spent today then".
 */
const FOLLOW_LEAD = /^(?:and|but|also|plus|what about|how about|wbu|then|no|nah|nope|i meant|i mean|meant|actually|sorry|wait|oh|ok and|okay and|so what about)\b/;
const FOLLOW_ANY = /\b(?:the other (?:one|goal|account|bank|card)|that one|this one|then\??$|instead|again\??$|is (?:that|it|this) (?:bad|good|ok|okay|alright|normal|a lot|too much|enough|high|low|fine|right)|was (?:that|it) (?:bad|good|ok|a lot|too much)|why\b|how come|explain|what (?:do|does) (?:you|that|it) mean|more detail|say more|tell me more|before then|after then|since then|by then|till then|until then|what does that mean)\b/;

export function followUpShape(raw: string): boolean {
  const t = normaliseText(String(raw ?? '')).replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  // (A bare "no", "and", "ok": a lead word alone is a reply, not a follow-up.)
  return (FOLLOW_LEAD.test(t) && t.split(' ').length >= 2) || FOLLOW_ANY.test(t);
}

/** A correction: "no, this month", "no i meant the italy goal", "i meant last week", "actually this month". */
export function correctionShape(raw: string): boolean {
  const t = normaliseText(String(raw ?? '')).replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  return /^(?:(?:no|nah|nope|not that|wrong|sorry)\b(?! thanks| thank you| worries| problem| ta\b)|i meant\b|i mean\b|meant\b|what i meant\b|i was asking\b|i asked\b|actually\b(?! never ?mind| leave it| forget))/.test(t)
    && t.split(' ').length >= 2;
}

/**
 * Review fix 1 (finding 6): a correction of Stash's last ANSWER ("no i meant last week", "no, this month", "actually the other one"), as
 * opposed to a "no" answering a question followed by a new request ("no where did my money go last week"), whose "no" is the answer.
 */
export function correctsLast(raw: string): boolean {
  const t = normaliseText(String(raw ?? '')).replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  return /^(?:(?:no|nah|nope|sorry)\s+)?(?:i (?:meant|mean|was asking|asked)|what i meant|not that|actually)\b/.test(t)
    || /^(?:no|nah|nope)\s+(?:(?:for|in|about|on) )?(?:this|last|the other|today|yesterday|that one|the (?:\w+ )?one)\b(?:\s+\w+){0,3}$/.test(t);
}

export function questionShape(raw: string): boolean {
  return QUESTION.test(String(raw ?? '').trim());
}

// ---------------------------------------------------------------------------------------------------------------------------------
// What a question names
// ---------------------------------------------------------------------------------------------------------------------------------

export type PeriodKey = 'today' | 'yesterday' | 'this_week' | 'last_week' | 'this_month' | 'last_month' | 'same_days_last_month' | 'before_pay'
  | 'last_7_days' | 'last_30_days' | 'typical';
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** A month by name or short name, as typed ("march", "mar", "sept"). */
const MONTH_RE = 'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec';
function monthNumOf(w: string): number {
  const i = MONTHS.findIndex((m) => m === w || m.startsWith(w));
  return i >= 0 ? i + 1 : 0;
}

/**
 * A typical amount, not a period (review fix 1, finding 9): "what do I spend on food a month", "my monthly spend", "per week", "usually",
 * "on average". Never "this month": the code has no stated average for it, so it is the model's (or the rules'), never a code answer.
 * ("my weekly budget / amount" is the week's own amount, a noun, and stays this week.)
 */
const TYPICAL = / (?:a|per|each|every) (?:month|week) | monthly | weekly | usually | usual | normally | typically | typical | on average | average | avg /;
const WEEK_AMOUNT = / weekly (?:budget|amount|allowance|limit) /g;

/**
 * A period as askRead reads it: a key, a month by name (1..12, with its year when one is typed: "December 2025"), "the last N days"
 * (2 to 90), and (review fix 3, finding 4) "N weeks / days / months ago", "this year" / "last year", a weekend, and "the week / month /
 * day before" (relative to the period of the last question: askAnswers.ts resolves it).
 */
export type Period = { key: PeriodKey } | { month: number; year?: number } | { lastDays: number } | { weeksAgo: number } | { daysAgo: number }
  | { monthsAgo: number } | { year: 'this' | 'last' } | { weekend: 'last' | 'this' } | { before: 'week' | 'month' | 'day' | 'any' }
  // Review fix 4 (L2, L3): a UK tax year (6 April on), since a day of the year, a quarter, a calendar year by number, one day of the year
  // by name, the week before such a day, and a period still to come (no spending can be seen in it).
  | { taxYear: 'this' | 'last' } | { since: DayName } | { quarter: number; year?: number } | { calYear: number }
  | { weekBefore: DayName } | { future: 'week_after_next' }
  // Open items (19 Nov, MR2b N14 f, g, F8): a named day said as last / this / next year's or with its year ("last christmas", "christmas
  // 2025", "next christmas"), and a date by day and month ("5 march 2026", "1st jan", "jan 1"). `dayYear` / `y`: the year typed.
  | { day: DayName; dayYear?: number; which?: 'last' | 'this' | 'next' } | { date: { m: number; d: number; y?: number } }
  // Live retest, 3 Dec 2026: "food from 1 to 3 November" was answered about this week. Two dates ("from 1 to 3 november", "1 nov to 3
  // dec", "between the 1st and the 3rd of november"), and everything since one ("since 20 november").
  | { span: { from: DayMonth; to: DayMonth } } | { sinceDate: DayMonth };
export type DayMonth = { m: number; d: number; y?: number };

/** Review fix 4 (L2): days of the year a period can be named by, with their month and day. */
export const DAY_NAMES = {
  christmas: { m: 12, d: 25, name: 'Christmas' }, christmas_eve: { m: 12, d: 24, name: 'Christmas Eve' }, boxing_day: { m: 12, d: 26, name: 'Boxing Day' },
  new_years_eve: { m: 12, d: 31, name: "New Year's Eve" }, new_years_day: { m: 1, d: 1, name: "New Year's Day" }, halloween: { m: 10, d: 31, name: 'Halloween' },
  valentines: { m: 2, d: 14, name: "Valentine's Day" }, bonfire_night: { m: 11, d: 5, name: 'Bonfire Night' },
} as const;
export type DayName = keyof typeof DAY_NAMES;
/** The words for each day of the year (the regex part), longest first. */
export const DAY_WORDS: [string, DayName][] = [
  ['christmas eve', 'christmas_eve'], ['xmas eve', 'christmas_eve'], ['christmas day', 'christmas'], ['xmas day', 'christmas'], ['christmas', 'christmas'], ['xmas', 'christmas'],
  ['boxing day', 'boxing_day'], ["new year'?s eve", 'new_years_eve'], ['nye', 'new_years_eve'], ["new year'?s day", 'new_years_day'], ['nyd', 'new_years_day'], ['halloween', 'halloween'],
  ["valentine'?s(?: day)?", 'valentines'], ['bonfire night', 'bonfire_night'], ['guy fawkes(?: night)?', 'bonfire_night'],
];
export const DAY_RE = DAY_WORDS.map(([w]) => w).join('|');
function dayNameOf(w: string): DayName | null {
  for (const [re, k] of DAY_WORDS) if (new RegExp(`^(?:${re})$`).test(w)) return k;
  return null;
}

const COUNT_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, couple: 2, 'a couple of': 2, 'a few': 3 };
const COUNT = '(\\d{1,2}|a couple of|a few|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)';
const countOf = (w: string): number => (/^\d+$/.test(w) ? Number(w) : COUNT_WORDS[w] ?? NaN);

/** The period a text names, first found; a month by name as { month: 1..12 }. Null when none. */
export function periodOf(raw: string): Period | null {
  // (Review fix 2: "the past fortnight" is the last 14 days.)
  // (Review fix 4, L2: "this fortnight" is the 14 days to today too.)
  const t = ` ${tidyAsk(raw)} `.replace(/ (?:7|seven) days /g, ' 7 days ').replace(/ (?:30|thirty) days /g, ' 30 days ').replace(/ (?:past|last|this|the) fortnight /g, ' last 14 days ');
  if (/ (?:same days|same time|this point|so far) last month /.test(t)) return { key: 'same_days_last_month' };
  // Review fix 3 (finding 4): "2 weeks ago", "a month ago", "three days ago"; "a fortnight ago" is two weeks.
  { const n = new RegExp(` ${COUNT} (week|day|month)s? ago `).exec(t.replace(/ a fortnight ago /g, ' 2 weeks ago '));
    if (n) { const k = countOf(n[1]); if (k >= 1 && k <= 24) return n[2] === 'week' ? { weeksAgo: k } : n[2] === 'day' ? (k === 1 ? { key: 'yesterday' } : { daysAgo: k }) : { monthsAgo: k }; } }
  { const n = / (?:past|last) (\d{1,2}) days /.exec(t); if (n && n[1] !== '7' && n[1] !== '30' && Number(n[1]) >= 2 && Number(n[1]) <= 90) return { lastDays: Number(n[1]) }; }
  if (/ (?:before|till|until|til|up to) (?:then|payday|pay day|i get paid|i'm paid|my pay|my salary|salary|pay) /.test(t)) return { key: 'before_pay' };
  // Review fix 4 (L2, L3): a period still to come; the week before a named day; since a named day; a tax year; a quarter; one named day.
  if (/ (?:the )?week after next /.test(t)) return { future: 'week_after_next' };
  { const b = new RegExp(` the week (?:before|leading up to|running up to) (${DAY_RE}) `).exec(t); if (b) { const k = dayNameOf(b[1]); if (k) return { weekBefore: k }; } }
  { const b = new RegExp(` since (${DAY_RE}) `).exec(t); if (b) { const k = dayNameOf(b[1]); if (k) return { since: k }; } }
  if (/ (?:this|the|current|the current) tax year /.test(t)) return { taxYear: 'this' };
  if (/ (?:last|previous|the last|the previous) tax year /.test(t)) return { taxYear: 'last' };
  { const q = / (?:q|quarter )([1-4])(?: (20\d{2}))? /.exec(t) ?? / (?:the )?(first|second|third|fourth) quarter(?: of (20\d{2}))? /.exec(t);
    if (q) { const n = /^\d$/.test(q[1]) ? Number(q[1]) : ({ first: 1, second: 2, third: 3, fourth: 4 } as Record<string, number>)[q[1]] ?? 0;
      if (n >= 1) return q[2] ? { quarter: n, year: Number(q[2]) } : { quarter: n }; } }
  // (Open items, 19 Nov: "last christmas", "this christmas", "next christmas", "christmas 2025", "on boxing day last year": read before the
  // plain named day.)
  { const b = new RegExp(` (?:(?:on|over|at|for|during|in|by|until|till|before) )?(?:(last|this|next) )(${DAY_RE})(?: (20\\d{2}))? `).exec(t)
      ?? new RegExp(` (?:(?:on|over|at|for|during|in|by|until|till|before) )?()(${DAY_RE}) (20\\d{2}) `).exec(t);
    if (b) { const k = dayNameOf(b[2]); if (k) return { day: k, ...(b[1] ? { which: b[1] as 'last' | 'this' | 'next' } : {}), ...(b[3] ? { dayYear: Number(b[3]) } : {}) }; } }
  { const b = new RegExp(` (?:on|over|at|for|during|in) (${DAY_RE}) `).exec(t) ?? new RegExp(`^ (?:what about |how about |and )?(${DAY_RE}) $`).exec(t); if (b) { const k = dayNameOf(b[1]); if (k) return { day: k }; } }
  // (Live retest, 3 Dec 2026: two dates, or since one, read before the one date below.)
  { const sp = spanOf(t); if (sp) return sp; }
  // (Open items, 19 Nov: a date by day and month, "on 5 march 2026", "the 1st of jan", "jan 1st", "by 1st jan".)
  { const mon = `(${MONTH_RE})`;
    const a = new RegExp(` (?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${mon}(?: (20\\d{2}))? `).exec(t);
    const b = a ? null : new RegExp(` ${mon} (?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?:,)?(?: (20\\d{2}))? `).exec(t);
    const d = a ? Number(a[1]) : b ? Number(b[2]) : 0;
    const m = a ? monthNumOf(a[2]) : b ? monthNumOf(b[1]) : 0;
    const y = a ? a[3] : b ? b[3] : undefined;
    if (d >= 1 && d <= 31 && m >= 1) return { date: { m, d, ...(y ? { y: Number(y) } : {}) } }; }
  // (Review fix 4, L4: "and before that?", "and the one before?": one step back from the last period asked, whatever its unit.)
  if (/^ (?:and |what about |how about )?(?:before that|the one before(?: that)?|the (?:one|time) before) $/.test(t)) return { before: 'any' };
  // (Review fix 4, H4: "the day before yesterday", "the week / month before last" are fixed days, read BEFORE "the day before" (relative to
  // the last question), which would otherwise take them: "today" then "the day before yesterday" was answered as yesterday.)
  if (/ the day before yesterday | the day before yday /.test(t)) return { daysAgo: 2 };
  if (/ the week before last /.test(t)) return { weeksAgo: 2 };
  if (/ the month before last /.test(t)) return { monthsAgo: 2 };
  // ("and the week before?": the week before the one last asked about.)
  { const b = / the (week|month|day) before(?: that)? /.exec(t); if (b && !/ the (?:week|month|day) before (?:last|then|payday|pay|yesterday|yday) /.test(t)) return { before: b[1] as 'week' | 'month' | 'day' }; }
  // ("in the past week", "the last 7 days": the seven days to today, said as such; never the Monday-to-Sunday week before this one.)
  if (/ (?:past|last) 7 days | past week /.test(t)) return { key: 'last_7_days' };
  if (/ (?:past|last) 30 days | past month /.test(t)) return { key: 'last_30_days' };
  // ("this year", "so far this year", "last year": a calendar year.)
  if (/ (?:this|the) year | so far this year | year to date /.test(t) && !/ (?:a|per|each|every) year /.test(t)) return { year: 'this' };
  if (/ (?:last|previous) year /.test(t)) return { year: 'last' };
  // ("over the weekend", "last weekend", "this weekend", "at the weekend": Saturday and Sunday.)
  if (/ (?:last|previous) weekend /.test(t)) return { weekend: 'last' };
  if (/ this weekend /.test(t)) return { weekend: 'this' };
  if (/ (?:over|at|on|during|for) the weekend | the weekend /.test(t)) return { weekend: 'last' };
  if (TYPICAL.test(t.replace(WEEK_AMOUNT, ' '))) return { key: 'typical' };
  if (/ (?:last|previous) month /.test(t)) return { key: 'last_month' };
  if (/ (?:this|the) month | (?:so far )?this month /.test(t) && !/ last month /.test(t)) return { key: 'this_month' };
  if (/ (?:last|previous) week /.test(t)) return { key: 'last_week' };
  if (/ (?:this|the) week | weekly (?:budget|amount|allowance|limit) /.test(t)) return { key: 'this_week' };
  if (/ yesterday | yday /.test(t)) return { key: 'yesterday' };
  if (/ today | so far today | tonight /.test(t)) return { key: 'today' };
  for (let i = 0; i < MONTHS.length; i++) {
    const m = new RegExp(` (?:in |for |during )?${MONTHS[i]}(?: (20\\d{2}))? `).exec(t);
    if (m && !(MONTHS[i] === 'may' && !/ (?:in|for|during) may /.test(t))) return m[1] ? { month: i + 1, year: Number(m[1]) } : { month: i + 1 };
  }
  // (Review fix 4, L2: a year by number, "in 2025". Decided: only "the week after next" is read as a period still to come; "next week",
  // "tomorrow" keep their old readings, the room to spend and the afford answers, which already speak of them.)
  { const y = / (?:in|for|during|of|over) (20\d{2}) | (20\d{2}) $/.exec(t); if (y) return { calYear: Number(y[1] ?? y[2]) }; }
  return null;
}

const ORD = '(?:st|nd|rd|th)?';
const JOIN = '(?:to|until|till|til|through|thru|and|up to)';
/** How two dates, or "since" one, may be written: what periodOf reads and what the whole-text shapes let through (askWhole.ts PERIOD). */
export const SPAN_RE = [
  // "from 1 to 3 november (2026)", "between the 1st and the 3rd of november", "1 to 3 nov"
  `(?:from |between |on |for |in |during |over )?(?:the )?\\d{1,2}${ORD} ${JOIN} (?:the )?\\d{1,2}${ORD}(?: of)? (?:${MONTH_RE})(?:,? 20\\d{2})?`,
  // "from 1 november to 3 december (2026)", "1 nov through 3 nov"
  `(?:from |between |on |for |in |during |over )?(?:the )?\\d{1,2}${ORD}(?: of)? (?:${MONTH_RE})(?:,? 20\\d{2})? ${JOIN} (?:the )?\\d{1,2}${ORD}(?: of)? (?:${MONTH_RE})(?:,? 20\\d{2})?`,
  // "from november 1 to 3", "nov 1 to nov 3 (2026)"
  `(?:from |between |on |for |in |during |over )?(?:${MONTH_RE}) (?:the )?\\d{1,2}${ORD} ${JOIN} (?:(?:${MONTH_RE}) )?(?:the )?\\d{1,2}${ORD}(?:,? 20\\d{2})?`,
  // "since 20 november", "since the 20th of nov", "since nov 20", "from 20 november" (to today)
  `(?:since|from) (?:the )?\\d{1,2}${ORD}(?: of)? (?:${MONTH_RE})(?:,? 20\\d{2})?`,
  `(?:since|from) (?:${MONTH_RE}) (?:the )?\\d{1,2}${ORD}(?:,? 20\\d{2})?`,
].join('|');

/** Two dates, or since one, in a tidied text (" ... " with one space each side). Null when none, or a day or month that cannot be. */
function spanOf(t: string): Period | null {
  const mon = `(${MONTH_RE})`;
  const day = `(?:the )?(\\d{1,2})${ORD}`;
  const yr = '(?:,? (20\\d{2}))?';
  const ok = (d: number, m: number) => d >= 1 && d <= 31 && m >= 1;
  const dm = (d: string, m: string, y?: string): DayMonth => ({ m: monthNumOf(m), d: Number(d), ...(y ? { y: Number(y) } : {}) });
  const span = (from: DayMonth, to: DayMonth): Period | null => (ok(from.d, from.m) && ok(to.d, to.m) ? { span: { from, to } } : null);
  // (A hyphen between two days or dates, "1-3 november", "1 nov - 3 nov", reads as "to".)
  const x = t.replace(/(\d(?:st|nd|rd|th)?|[a-z]) ?[-–—] ?(?=(?:the )?\d{1,2}(?:st|nd|rd|th)?\b)/g, '$1 to ');
  let m = new RegExp(` (?:from |between |on |for |in |during |over )?${day}(?: of)? ${mon}${yr} ${JOIN} ${day}(?: of)? ${mon}${yr} `).exec(x);
  if (m) return span(dm(m[1], m[2], m[3] ?? m[6]), dm(m[4], m[5], m[6]));
  m = new RegExp(` (?:from |between |on |for |in |during |over )?${day} ${JOIN} ${day}(?: of)? ${mon}${yr} `).exec(x);
  if (m) return span(dm(m[1], m[3], m[4]), dm(m[2], m[3], m[4]));
  m = new RegExp(` (?:from |between |on |for |in |during |over )?${mon} ${day} ${JOIN} (?:${mon} )?${day}${yr} `).exec(x);
  if (m) return span(dm(m[2], m[1], m[5]), dm(m[4], m[3] ?? m[1], m[5]));
  m = new RegExp(` (?:since|from) ${day}(?: of)? ${mon}${yr} `).exec(x);
  if (m) { const d = dm(m[1], m[2], m[3]); return ok(d.d, d.m) ? { sinceDate: d } : null; }
  m = new RegExp(` (?:since|from) ${mon} ${day}${yr} `).exec(x);
  if (m) { const d = dm(m[2], m[1], m[3]); return ok(d.d, d.m) ? { sinceDate: d } : null; }
  return null;
}

/** The kinds of spending a text names, as the plan's categories, each with the word they used. Bills and rent too. */
export function kindsOf(raw: string): { word: string; category: string }[] {
  let t = ` ${tidyAsk(raw)} `;
  const out: { word: string; category: string }[] = [];
  // ("eating out", "food shopping" before "food" and "shopping": longest words first, each found one blanked out.)
  // (Review fix 3, finding 3: never a shop or brand: "uber" is the shop's own payments, not all transport.)
  const words: [string, string][] = ([...CATEGORY_WORDS.filter(([w]) => !['other', 'fun', 'meals', 'subs', 'everything else', 'other stuff', 'other spending'].includes(w)).map(([w, c]) => [w, c] as [string, string]),
    ['bills', 'Bills'], ['rent', 'Housing'], ['housing', 'Housing'], ['coffee', 'Food'], ['coffees', 'Food'], ['takeout', 'Food']] as [string, string][])
    .sort((a, b) => b[0].length - a[0].length);
  // (Terra test, 20 Nov 2026: "groceries vs eating out" names two parts of food, each kept: a part of a kind, SUB_KIND, is its own.)
  const keyOf = (w: string, c: string) => SUB_KIND[w] ?? c;
  for (const [w, c] of words) {
    const re = new RegExp(` ${w.replace(/ /g, ' ')} `);
    if (re.test(t)) { if (!out.some((o) => keyOf(o.word, o.category) === keyOf(w, c))) out.push({ word: w, category: c }); t = t.replace(re, ' '); }
  }
  return out;
}

/**
 * Terra test (20 Nov 2026): the words that name PART of a kind of spending, answered from the payments themselves (askAnswers.ts
 * subKindOf): eating out and groceries are parts of food, fuel and petrol a part of transport.
 */
export type SubKind = 'eating_out' | 'groceries' | 'fuel';
export const SUB_KIND: Readonly<Record<string, SubKind>> = {
  'eating out': 'eating_out', restaurants: 'eating_out', takeaways: 'eating_out', takeaway: 'eating_out', takeout: 'eating_out',
  takeouts: 'eating_out', 'dining out': 'eating_out', 'meals out': 'eating_out', lunches: 'eating_out', coffee: 'eating_out', coffees: 'eating_out',
  groceries: 'groceries', grocery: 'groceries', 'food shopping': 'groceries', 'grocery shopping': 'groceries',
  fuel: 'fuel', petrol: 'fuel',
};

/** Goals as the person has them (active or paused). */
export function openGoals(state: UserState): Goal[] {
  return state.goals.filter((g) => g.status === 'active' || g.status === 'paused');
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The goals a piece of text names: by whole name (longest first, each blanked out), else by a word of one name no other goal has. */
export function goalsNamedIn(text: string, goals: readonly Goal[]): Goal[] {
  let t = ` ${normaliseText(String(text ?? '')).replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ')} `;
  const found: Goal[] = [];
  for (const g of [...goals].sort((a, b) => b.name.length - a.name.length)) {
    const re = new RegExp(` ${esc(normaliseText(g.name))}s? `, 'g');
    if (re.test(t)) { found.push(g); t = t.replace(re, ' '); }
  }
  for (const g of goals) {
    if (found.includes(g)) continue;
    const own = normaliseText(g.name).split(' ').filter((w) => w.length > 3 && !goals.some((o) => o !== g && normaliseText(o.name).split(' ').includes(w)));
    if (own.some((w) => new RegExp(` ${esc(w)}s? `).test(t))) found.push(g);
  }
  return found;
}

/** The last few messages before this one (Stash's and theirs), newest first. */
function recentTexts(state: UserState, n = 4): string[] {
  const all = [...(state.inbox ?? []).map((m) => ({ at: m.at, text: m.text })), ...(state.outbox ?? []).map((m) => ({ at: m.at, text: m.text }))];
  return all.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, n).map((m) => String(m.text ?? ''));
}

/**
 * The ONE goal a question is about: named ("italy"), "the other one" (the goal not named in the last messages, with two goals), or
 * "it" / "that goal" (the one goal the last messages named). Null when it cannot be told for sure (then the question is not a one-goal
 * question for the code: the model, or the goals list, answers it).
 */
export function oneGoalAsked(raw: string, state: UserState): Goal | null {
  const goals = openGoals(state);
  if (goals.length === 0) return null;
  const named = goalsNamedIn(raw, goals);
  if (named.length === 1) return named[0];
  if (named.length > 1) return null;
  const t = ` ${tidyAsk(raw)} `;
  // (The text being read is the newest inbox entry once recorded: left out, so only what came before counts.)
  const before = recentTexts(state, 5).filter((x) => x.trim() !== String(raw ?? '').trim());
  const inThread = (): Goal[] => { for (const x of before) { const g = goalsNamedIn(x, goals); if (g.length > 0) return g; } return []; };
  if (/ the other (?:one|goal)? ?/.test(t) && / (?:goal|one|left|saved|save|more|need|track|how much) /.test(t)) {
    const said = inThread();
    if (goals.length === 2 && said.length === 1) return goals.find((g) => g !== said[0]) ?? null;
    return null;
  }
  if (/ (?:it|that goal|this goal|that one|the goal) /.test(t)) {
    const said = inThread();
    return said.length === 1 ? said[0] : goals.length === 1 && / goal /.test(t) ? goals[0] : null;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Does a fixed reply own this text?
// ---------------------------------------------------------------------------------------------------------------------------------

/** The canonical phrasings of each fixed reply (after tidyAsk). A text the rules read as that reply is owned only if it is one of these. */
const CANONICAL: Partial<Record<Intent['type'], RegExp[]>> = {
  week_status: [
    /^(?:how am i doing|how'?s my week(?: going| looking)?|how is my week(?: going| looking)?|how'?s it going|how am i getting on)(?: this week)?$/,
    /^(?:am i (?:ok|okay|alright|on track)(?: this week)?|status|week|my week|week status|weekly budget|what'?s my (?:weekly )?budget(?: this week)?|what is my (?:weekly )?budget)$/,
    /^(?:how much (?:have i|did i) spend|how much have i spent|what have i spent)(?: so far)? this week$/,
    /^(?:how much (?:is|have i got|do i have) left|what'?s left|how much can i spend|what can i spend)(?: this week| for the week)$/,
  ],
  spend_today: [
    /^(?:what can i spend|how much can i spend|what'?s left|how much (?:is )?left|how much have i got(?: left)?|what have i got(?: left)?)(?: for)? today$/,
    /^(?:today|daily (?:amount|budget)|today'?s amount|how much can i spend|what can i spend|how much have i got)$/,
  ],
  upcoming_bills: [
    /^(?:bills|my bills|upcoming bills|direct debits|what'?s coming out|what'?s due|any bills|what bills (?:are|have i got)(?: due| coming up| coming out)?)(?: this week| soon| coming up)?$/,
    /^what (?:direct debits|bills) (?:have i got|are) (?:coming up|due)(?: this week)?$/,
  ],
  goals_list: [
    /^(?:goals|my goals|savings goals|my savings goals|show(?: me)? my(?: savings)? goals|what are my(?: savings)? goals|what goals do i have|list my goals|do i have any goals|what am i saving(?: up)? for|how are my(?: savings)? goals(?: doing| going| looking)?|how close am i to(?: my)? goals|what about my(?: savings)? goals)$/,
  ],
  explain: [/^(?:how did you work (?:that|it) out|how do you work out my (?:week|budget)|explain my (?:week|budget)|how is my (?:week|budget) worked out|why is my budget(?: so)? (?:low|high|small))$/],
  help: [/^(?:help|what can you do|what else can you do|how does this work)$/],
};

/** Intents whose fixed reply has nothing a question could name beyond itself: owned whenever the text is not a follow-up. */
const NO_SLOTS = new Set<Intent['type']>(['smalltalk', 'help', 'daily_on', 'daily_off', 'pause', 'resume']);

/**
 * True when the rules' fixed reply for `intent` answers this text exactly as asked (see the rule at the top). `handler` names a fixed
 * handler that read it before the intents do ('accounts': "what's in my chase"; 'plan': "how's food"), whose own slots are its own.
 */
export function rulesOwnQuestion(raw: string, intent: Intent['type'], o: { handler?: 'accounts' | 'plan' } = {}): boolean {
  if (followUpShape(raw) || correctionShape(raw)) return false;
  const t = tidyAsk(raw);
  if (!t) return true;
  if (o.handler === 'accounts') return periodOf(raw) === null && kindsOf(raw).length === 0 && !/\b(?:goal|spent|spend|budget|left|afford|enough)\b/.test(t);
  if (o.handler === 'plan') { const p = periodOf(raw); return (p === null || ('key' in p && p.key === 'this_week')) && !/\b(?:compared?|than|usual|normal|why|should)\b/.test(t); }
  if (NO_SLOTS.has(intent)) return true;
  return (CANONICAL[intent] ?? []).some((re) => re.test(t));
}

/**
 * A question plain enough for a code answer to own it outright (router.ts runs askedAnswerTurn before the model for these): not a
 * follow-up or a correction, one period at most, no comparison, judgement or why, and short. Anything more goes to the model first.
 */
export function plainForCode(raw: string): boolean {
  if (followUpShape(raw) || correctionShape(raw)) return false;
  const t = ` ${tidyAsk(raw)} `;
  if (t.trim().split(' ').length > 14) return false;
  if (/ (?:compared?|than|vs|versus|usual|normally|normal|average|why|should|could|would|enough|bad|worse|better|instead|and|or|but) /.test(t)) return false;
  const periods = [/ (?:last|previous|past) month /, / (?:this|the) month /, / (?:last|previous|past) week /, / (?:this|the) week /, / yesterday /, / today /, / before (?:then|payday|pay day) /]
    .filter((re) => re.test(t)).length;
  return periods <= 1;
}
