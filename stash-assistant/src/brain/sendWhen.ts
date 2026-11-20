// SEND_LATER_ENABLED=1 (owner request, 17 Nov 2026): the time in "send £20 to Jay tomorrow at 11am", read by rules only.
//
// readWhen takes the whole message and, when it starts or ends with a time, returns the message without it (then read as a send by
// sendMoneyTurn.ts readSendSentence, exactly as before) and the instant the approval link should go:
//   "in 1 minute", "in 30 seconds", "in 2 hours", "in half an hour", "in an hour", "in 3 days"
//   "tomorrow", "tomorrow morning", "tonight", "this evening", "on Friday", "next Friday"         (no time: morning 09:00, afternoon
//   "at 3pm", "at 15:30", "by 11am", "tomorrow at 11", "tomorrow by 11am", "11am tomorrow",     14:00, evening 18:00, tonight 20:00,
//   "Friday 9am", "at noon", "at midnight"                                                       a plain day 09:00)
//   "next week" (its Monday), "at the weekend" (Saturday), "at the end of the month", "on the 1st", "on 1 December", "on December 1st"
//   (each at 09:00 unless a time is said; one that is today with no time is an ordinary send)
//   and the same at the start: "tomorrow at 11 send £20 to Jay".
// "by 11am" sends the link BY_LEAD_MS (15 minutes) before, so there is time to approve it; the read-back says the real time it goes.
// Times are the person's own wall clock (bank/countries.ts timeZoneFor). An hour with no am/pm: 7 to 11 is morning, 12 is noon, 1 to 6
// is afternoon, unless only the other one is still ahead today. A time already gone today with no day named is tomorrow.
//
// FAIL-SAFE (a user's sentence): anything that does not read cleanly is null and the message is read exactly as before; nothing is ever
// booked from a guess. A day with a time already gone ("today at 9am" at 10am) is 'past', more than MAX_AHEAD_MS away 'too_far'.
import { addDays, localAt, localParts, toLocalIsoDay } from '../clock';
import type { IsoDay } from '../types';

/** "by 11am": the link goes this long before. */
export const BY_LEAD_MS = 15 * 60 * 1000;
/** The furthest ahead a payment can be booked. */
export const MAX_AHEAD_DAYS = 31;
export const MAX_AHEAD_MS = MAX_AHEAD_DAYS * 24 * 60 * 60 * 1000;
/** A time this close (or already gone, after a slow YES) is not booked: the link goes straight away, as an ordinary send. */
export const NOW_SLACK_MS = 30 * 1000;

export interface When {
  /** The message without the time words. */
  rest: string;
  /** When the approval link goes. */
  dueAt: Date;
  /** The time the person named when it differs from dueAt ("by 11am"). */
  targetAt?: Date;
}
export type WhenRead = When | 'past' | 'too_far' | null;

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty five': 45, fifty: 50, sixty: 60, ninety: 90,
};
const UNIT_MS: Record<string, number> = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000, w: 7 * 86_400_000 };
const unitKey = (u: string): string => (u.startsWith('s') ? 's' : u.startsWith('mi') || u === 'm' ? 'm' : u.startsWith('h') ? 'h' : u.startsWith('d') ? 'd' : 'w');

const NUM = String.raw`(\d{1,3}|${Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length).join('|')})`;
const UNIT = String.raw`(seconds?|secs?|minutes?|mins?|m|hours?|hrs?|h|days?|weeks?)`;
const REL = String.raw`in\s+(?:(half an hour|an hour and a half|a couple of minutes|a few minutes)|${NUM}\s*${UNIT})`;
const WEEKDAY = String.raw`(?:mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)`;
const PART = String.raw`(?:morning|afternoon|evening|night)`;
const MONTH = String.raw`(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)`;
const ORD = String.raw`\d{1,2}(?:st|nd|rd|th)`;
/**
 * Action words gaps (20 Nov 2026): "next week", "at the weekend", "at the end of the month", "on the 1st", "on 1 December", "on the 1st of
 * December", "on December 1st". No capturing groups inside (the shapes count groups); dayOf reads the words.
 */
const DATE = String.raw`(?:on\s+the\s+|on\s+|the\s+)${ORD}(?:\s+of)?(?:\s+${MONTH})?|(?:on\s+)?${ORD}(?:\s+of)?\s+${MONTH}|(?:on\s+)?\d{1,2}\s+${MONTH}|(?:on\s+)?${MONTH}\s+(?:the\s+)?\d{1,2}(?:st|nd|rd|th)?`;
const WIDE = String.raw`next\s+week|(?:at|on|over|this)\s+(?:the\s+)?weekend|(?:at\s+)?(?:the\s+)?end\s+of\s+(?:the\s+|this\s+)?month|${DATE}`;
const DAY = String.raw`(${WIDE}|today|tonight|tomorrow(?:\s+${PART})?|tmrw|tmr|tomoz|2moro|this\s+${PART}|(?:on\s+|next\s+|this\s+)?${WEEKDAY}(?:\s+${PART})?)`;
const TIME = String.raw`(noon|midday|midnight|\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm|a\.m\.?|p\.m\.?)?)`;
/** A time that is plainly a time on its own (no "at" before it): it has am/pm, minutes, or is a word. */
const STRICT_TIME = String.raw`(noon|midday|midnight|\d{1,2}(?:[:.]\d{2})\s*(?:am|pm|a\.m\.?|p\.m\.?)?|\d{1,2}\s*(?:am|pm|a\.m\.?|p\.m\.?))`;
const PREP = String.raw`(at|by|before|around|@)`;

/** The phrase shapes, each as [regex body, which groups are what]. Tried at the end of the message, then at its start. */
const SHAPES: { re: string; read: (m: string[]) => Parts }[] = [
  { re: REL, read: (m) => ({ rel: { fixed: m[1], n: m[2], unit: m[3] } }) },
  // "tomorrow by 11am", "friday 9am", "tomorrow at 11", "tomorrow"
  { re: String.raw`${DAY}(?:\s+${PREP}?\s*${TIME})?`, read: (m) => ({ day: m[1], prep: m[2], time: m[3] }) },
  // "by 11am tomorrow", "at 3pm", "at 11 on friday"
  { re: String.raw`${PREP}\s*${TIME}(?:\s+${DAY})?`, read: (m) => ({ prep: m[1], time: m[2], day: m[3] }) },
  // "11am tomorrow", "3:30pm"
  { re: String.raw`${STRICT_TIME}(?:\s+${DAY})?`, read: (m) => ({ time: m[1], day: m[2] }) },
];

interface Parts { rel?: { fixed?: string; n?: string; unit?: string }; day?: string; prep?: string; time?: string }

const END = SHAPES.map((s) => ({ re: new RegExp(String.raw`^(.*?\S)\s+${s.re}$`, 'i'), read: s.read, at: 'end' as const }));
const START = SHAPES.map((s) => ({ re: new RegExp(String.raw`^${s.re}\s*,?\s+(\S.*)$`, 'i'), read: s.read, at: 'start' as const }));

/**
 * The time at the start or end of `raw`, resolved in `tz` from `now`. `accept` says whether what is left is a send (sendMoneyTurn.ts
 * readSendSentence); the longest time phrase it accepts wins ("send £20 to Jay at 3pm tomorrow" is 3pm tomorrow, not 9am). Null: no time
 * there, or one that does not read cleanly (the message is then read as before).
 */
export function readWhen(raw: string, now: Date, tz: string, accept: (rest: string) => boolean = () => true): WhenRead {
  const s = String(raw ?? '').replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');
  if (!s || s.length > 160) return null;
  const found: { rest: string; parts: Parts }[] = [];
  for (const shape of [...END, ...START]) {
    const m = shape.re.exec(s);
    if (!m) continue;
    // End shapes: group 1 is the rest and the shape's groups follow; start shapes: the shape's groups, then the rest last.
    const rest = (shape.at === 'end' ? m[1] : m[m.length - 1]).trim().replace(/[,\s]+$/, '');
    const groups = shape.at === 'end' ? ['', ...m.slice(2)] : m.slice(0, m.length - 1);
    found.push({ rest, parts: shape.read(groups) });
  }
  found.sort((a, b) => a.rest.length - b.rest.length);
  for (const f of found) {
    if (!accept(f.rest)) continue;
    const at = resolve(f.parts, now, tz);
    if (at === null) continue;
    if (at === 'past' || at === 'too_far') return at;
    return { rest: f.rest, ...at };
  }
  return null;
}

function resolve(p: Parts, now: Date, tz: string): { dueAt: Date; targetAt?: Date } | 'past' | 'too_far' | null {
  if (p.rel) {
    const ms = relMs(p.rel);
    if (ms === null) return null;
    if (ms > MAX_AHEAD_MS) return 'too_far';
    return { dueAt: new Date(now.getTime() + ms) };
  }
  const today = toLocalIsoDay(now, tz);
  const dayWord = p.day?.toLowerCase().replace(/\s+/g, ' ').trim();
  const day = dayWord ? dayOf(dayWord, today, now, tz) : undefined;
  if (dayWord && !day) return null;
  // A date, the weekend or the month's end that is today, with no time: not later, an ordinary send ("on the 16th" on the 16th).
  if (dayWord && day === today && !p.time && wideDay(dayWord)) return { dueAt: now };
  const part = dayWord ? partOf(dayWord) : undefined;
  let hhmm: string | null;
  if (p.time) {
    const t = timeOf(p.time, part);
    if (!t) return null;
    hhmm = t.ambiguous ? pickAmbiguous(t.hour, t.minute, day ?? today, now, tz, !!part) : fmt(t.hour, t.minute);
  } else {
    if (!dayWord) return null;
    if (dayWord === 'today') return { dueAt: now }; // "today" alone: not later, an ordinary send
    hhmm = fmt(PART_HOURS[part ?? 'plain'], 0);
  }
  if (!hhmm) return null;
  let target: Date;
  if (hhmm === '24:00') target = localAt(addDays(day ?? today, 1), '00:00', tz);
  else target = localAt(day ?? today, hhmm, tz);
  // No day named and the time already gone today: tomorrow.
  if (!day && target.getTime() <= now.getTime()) target = hhmm === '24:00' ? target : localAt(addDays(today, 1), hhmm, tz);
  if (target.getTime() <= now.getTime() - NOW_SLACK_MS) return 'past';
  const by = p.prep?.toLowerCase() === 'by' || p.prep?.toLowerCase() === 'before';
  const due = by ? new Date(Math.max(now.getTime(), target.getTime() - BY_LEAD_MS)) : target;
  if (due.getTime() - now.getTime() > MAX_AHEAD_MS) return 'too_far';
  return by ? { dueAt: due, targetAt: target } : { dueAt: due };
}

const PART_HOURS: Record<string, number> = { morning: 9, afternoon: 14, evening: 18, night: 20, plain: 9 };

function partOf(dayWord: string): string | undefined {
  if (dayWord === 'tonight') return 'night';
  return /(morning|afternoon|evening|night)$/.exec(dayWord)?.[1];
}

function relMs(r: NonNullable<Parts['rel']>): number | null {
  if (r.fixed) {
    const f = r.fixed.toLowerCase();
    return f === 'half an hour' ? 30 * 60_000 : f === 'an hour and a half' ? 90 * 60_000 : f === 'a couple of minutes' ? 2 * 60_000 : 3 * 60_000;
  }
  const word = (r.n ?? '').toLowerCase();
  const n = /^\d+$/.test(word) ? Number(word) : NUMBER_WORDS[word];
  if (!n || n <= 0 || !r.unit) return null;
  return n * UNIT_MS[unitKey(r.unit.toLowerCase())];
}

const WEEKDAY_NUM: Record<string, number> = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 7 };

const WIDE_RE = new RegExp(String.raw`^(?:${WIDE})$`);
/** One of the wider day words: a date, "next week", the weekend, the month's end. */
const wideDay = (w: string): boolean => WIDE_RE.test(w);

const MONTH_NUM: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const daysIn = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();
const isoOf = (y: number, m: number, d: number): IsoDay => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` as IsoDay;

/**
 * "next week": its Monday. "the weekend": the coming Saturday (today on a Saturday or Sunday). "the end of the month": its last day.
 * A date: "the 1st" is the next 1st (today counts); with a month, that day this year, or next year once it has gone. A day the month
 * does not have ("the 31st" in November) is undefined: nothing is guessed.
 */
function wideDayOf(w: string, today: IsoDay, now: Date, tz: string): IsoDay | undefined {
  const weekday = localParts(now, tz).weekday; // 1 Monday .. 7 Sunday
  if (/^next week$/.test(w)) return addDays(today, 8 - weekday);
  if (/weekend$/.test(w)) return weekday >= 6 ? today : addDays(today, 6 - weekday);
  const [y, m, d] = today.split('-').map(Number);
  if (/end of/.test(w)) return isoOf(y, m, daysIn(y, m));
  const num = /(\d{1,2})/.exec(w);
  if (!num) return undefined;
  const dd = Number(num[1]);
  const monthWord = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/.exec(w.replace(/\d{1,2}(?:st|nd|rd|th)?/g, ' '));
  if (dd < 1 || dd > 31) return undefined;
  if (monthWord) {
    const mm = MONTH_NUM[monthWord[1]];
    const year = mm < m || (mm === m && dd < d) ? y + 1 : y;
    return dd <= daysIn(year, mm) ? isoOf(year, mm, dd) : undefined;
  }
  // No month: this month when the day is still ahead (or today), else next month.
  const [ny, nm] = dd >= d ? [y, m] : m === 12 ? [y + 1, 1] : [y, m + 1];
  return dd <= daysIn(ny, nm) ? isoOf(ny, nm, dd) : undefined;
}

function dayOf(w: string, today: IsoDay, now: Date, tz: string): IsoDay | undefined {
  if (wideDay(w)) return wideDayOf(w, today, now, tz);
  if (w === 'today' || w === 'tonight' || w.startsWith('this ') && !/\b(mon|tue|wed|thu|fri|sat|sun)/.test(w)) return today;
  if (/^(tomorrow|tmrw|tmr|tomoz|2moro)/.test(w)) return addDays(today, 1);
  const m = /^(on |next |this )?(mon|tue|wed|thu|fri|sat|sun)/.exec(w);
  if (!m) return undefined;
  const want = WEEKDAY_NUM[m[2]];
  const nowDay = localParts(now, tz).weekday;
  let ahead = (want - nowDay + 7) % 7;
  if (ahead === 0 && m[1]?.trim() === 'next') ahead = 7;
  // A weekday that is today: today (a time already gone then reads as 'past', and the person can say "next Friday").
  return addDays(today, ahead);
}

function timeOf(t: string, part?: string): { hour: number; minute: number; ambiguous: boolean } | null {
  const s = t.toLowerCase().replace(/\s+/g, '').replace(/\./g, (d, i, all: string) => (/\d/.test(all[i - 1] ?? '') && /\d/.test(all[i + 1] ?? '') ? ':' : ''));
  if (s === 'noon' || s === 'midday') return { hour: 12, minute: 0, ambiguous: false };
  if (s === 'midnight') return { hour: 24, minute: 0, ambiguous: false };
  const m = /^(\d{1,2})(?::(\d{2}))?(am|pm)?$/.exec(s);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = m[2] ? Number(m[2]) : 0;
  if (minute > 59) return null;
  if (m[3]) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (m[3] === 'pm' ? 12 : 0);
    return { hour, minute, ambiguous: false };
  }
  if (hour > 23) return null;
  if (hour === 0 || hour > 12) return { hour, minute, ambiguous: false };
  // "tonight at 8", "this evening at 7", "tomorrow afternoon at 3": the part of the day decides.
  if (part === 'night' || part === 'evening' || part === 'afternoon') return { hour: hour === 12 ? 12 : hour + 12, minute, ambiguous: false };
  if (part === 'morning') return { hour: hour === 12 ? 0 : hour, minute, ambiguous: false };
  return { hour, minute, ambiguous: true };
}

const fmt = (h: number, m: number): string => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

/** An hour 1 to 12 with no am/pm: 7 to 11 morning, 12 noon, 1 to 6 afternoon; on today, the other one when only it is still ahead. */
function pickAmbiguous(hour: number, minute: number, day: IsoDay, now: Date, tz: string, _part: boolean): string {
  const am = hour % 12;
  const pm = am + 12;
  const preferred = hour >= 7 && hour <= 11 ? am : pm;
  const other = preferred === am ? pm : am;
  const ahead = (h: number): boolean => localAt(day, fmt(h, minute), tz).getTime() > now.getTime();
  if (!ahead(preferred) && ahead(other)) return fmt(other, minute);
  return fmt(preferred, minute);
}

// ---------------------------------------------------------------------------
// Saying when
// ---------------------------------------------------------------------------

const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "11am", "10:45am", "2:05pm", "12pm" (noon), "12am" (midnight). */
export function clockWords(at: Date, tz: string): string {
  const p = localParts(at, tz);
  if (p.hour === 0 && p.minute === 0) return 'midnight';
  const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  const mins = p.minute ? `:${String(p.minute).padStart(2, '0')}` : '';
  return `${h12}${mins}${p.hour < 12 ? 'am' : 'pm'}`;
}

/**
 * When, in plain words from `now`: "in 30 seconds (2:05pm)", "in 5 minutes (2:10pm)", "today at 6pm", "tomorrow at 11am",
 * "on Friday at 9am", "on Mon 7 Dec at 9am".
 */
export function whenWords(at: Date, now: Date, tz: string): string {
  const ms = at.getTime() - now.getTime();
  const clock = clockWords(at, tz);
  if (ms < 60 * 60 * 1000) {
    if (ms < 60_000) {
      const secs = Math.max(1, Math.round(ms / 1000));
      return `in ${secs} second${secs === 1 ? '' : 's'} (${clock})`;
    }
    const mins = Math.round(ms / 60_000);
    return `in ${mins} minute${mins === 1 ? '' : 's'} (${clock})`;
  }
  const today = toLocalIsoDay(now, tz);
  const day = toLocalIsoDay(at, tz);
  if (day === today) return `today at ${clock}`;
  if (day === addDays(today, 1)) return `tomorrow at ${clock}`;
  const p = localParts(at, tz);
  const within = Date.UTC(p.year, p.month - 1, p.day) - Date.parse(`${today}T00:00:00Z`) < 7 * 86_400_000;
  if (within) return `on ${WEEKDAY_NAMES[p.weekday - 1]} at ${clock}`;
  return `on ${WEEKDAY_NAMES[p.weekday - 1].slice(0, 3)} ${p.day} ${MONTHS[p.month - 1]} at ${clock}`;
}

// ---------------------------------------------------------------------------
// A payment was booked or cancelled: brain/sendLater.ts re-arms its timer (a signal, so sendMoneyTurn.ts never imports sendLater.ts)
// ---------------------------------------------------------------------------

let bookedListener: (() => void) | null = null;
export function onBookedChange(fn: (() => void) | null): void { bookedListener = fn; }
export function bookedChanged(): void { try { bookedListener?.(); } catch { /* a timer that cannot be armed: the tick still fires it */ } }
