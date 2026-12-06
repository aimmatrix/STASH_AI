// Words for what Stash notices in a person's spending (brain/noticing.ts, NOTICING_ENABLED=1 only). Plain and kind: a habit is said
// as a fact with its own figures, never as something done wrong, and never with a question mark (so it can ride on any message).
// Every figure comes from the notice; nothing is worked out here except a half or a difference of figures the notice holds.
import type { ChargeType, Every, Notice, NoticeTopic, Subject } from '../brain/noticing';
import type { Pence } from '../types';
import { SMALL_WINDOW_DAYS } from '../brain/noticing';
import { NO_SPEND } from '../brain/aims';
import { formatExact, sym } from '../money';
import { listBlock, money, paragraphs } from './format';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** A kind of spending as a message names it ("spending on takeaways"). */
export const TOPIC_SAID: Record<NoticeTopic, string> = {
  meal_out: 'eating out', takeaway: 'takeaways', coffee: 'coffee shops', taxis: 'taxis', entertainment: 'entertainment',
  groceries: 'groceries', shopping: 'shopping',
};

const EVERY_SAID: Record<Every, string> = {
  most_days: 'most days', twice_week: 'about twice a week', weekly: 'about once a week', three_month: 'about 3 times a month',
  fortnightly: 'about every 2 weeks', three_weekly: 'about every 3 weeks', monthly: 'about once a month',
};

const isShop = (s: Subject): s is Extract<Subject, { shop: string }> => 'shop' in s;

/** "you eat out about every 2 weeks", "you spend at Amazon about once a week". */
function rhythmWords(subject: Subject, every: Every): string {
  const how = EVERY_SAID[every];
  if (isShop(subject)) return `you spend at ${subject.shop} ${how}`;
  if (subject.id === 'meal_out') return `you eat out ${how}`;
  if (subject.id === 'takeaway') return `you get a takeaway ${how}`;
  if (subject.id === 'taxis') return `you take a taxi ${how}`;
  return `you spend on ${TOPIC_SAID[subject.id]} ${how}`;
}

/** Where small payments were made: a shop's name, or "coffee shops". */
const placeOf = (subject: Subject): string => (isShop(subject) ? subject.shop : TOPIC_SAID[subject.id]);

const CHARGE_SAID: Record<ChargeType, string> = {
  overdraft: 'mostly for your overdraft', unpaid: 'mostly for payments that were late or did not go through',
  abroad: 'mostly for paying in another currency', account: 'mostly the fee for the account itself',
};

/** "the last 3 months", "the last 6 weeks". */
function spanWords(days: number): string {
  return days >= 85 ? 'the last 3 months' : `the last ${Math.floor(days / 7)} weeks`;
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const monthList = (n: Extract<Notice, { kind: 'creeping' | 'easing' }>): string =>
  n.months.map((m) => `${money(m.total)} in ${MONTHS[m.month - 1]}`).join(', ');

export const OPEN = "Something I've noticed:";
export const OPEN_GOOD = "Something good I've noticed:";

/** The fact itself, as one or two sentences that follow "Something I've noticed:". */
function fact(n: Notice): string {
  switch (n.kind) {
    case 'rhythm':
      return `${rhythmWords(n.subject, n.every)}, around ${money(n.typical)} a time${n.mostly ? ` (mostly ${n.mostly})` : ''}. That comes to about ${money(n.monthly)} a month, ${money(n.yearly)} a year.`;
    case 'small':
      return `${n.count} small payments at ${placeOf(n.subject)}${n.mostly ? ` (mostly ${n.mostly})` : ''} in the last ${SMALL_WINDOW_DAYS} days, ${money(n.total)} in all. At that pace it's about ${money(n.yearly)} a year.`;
    case 'big_day':
      return n.day === 'weekend'
        ? `you spend more at weekends. A usual Saturday or Sunday is about ${money(n.high)}, against about ${money(n.usual)} on a weekday.`
        : `${WEEKDAYS[n.day - 1]} is your biggest spending day. A usual ${WEEKDAYS[n.day - 1]} is about ${money(n.high)}, against about ${money(n.usual)} on other days.`;
    case 'after_pay':
      return `the week after payday is your biggest. You spend about ${money(n.firstWeek)} in it, against about ${money(n.usualWeek)} in a usual week.`;
    case 'creeping':
      return `spending on ${TOPIC_SAID[n.subject.id]} has gone up three months running: ${monthList(n)}.`;
    case 'easing':
      return `spending on ${TOPIC_SAID[n.subject.id]} has come down three months running: ${monthList(n)}. That's ${money(n.months[0].total - n.months[2].total)} a month less than in ${MONTHS[n.months[0].month - 1]}.`;
    case 'charges':
      return `your bank has taken ${money(n.total)} in fees and interest over ${spanWords(n.days)} (${n.count} charges)${n.mostly ? `, ${CHARGE_SAID[n.mostly]}` : ''}.`;
    case 'price_up':
      return `${n.name} went up from ${formatExact(n.from)} to ${formatExact(n.to)} a month in ${MONTHS[n.month - 1]}. That's ${money(n.yearly)} more a year.`;
  }
}

/**
 * The line after the fact: what it means for them, never what they ought to do. With a goal on the go (`goal`, its name) a rhythm or
 * small payments are said in the goal's terms, the one lever that is theirs to pull.
 */
function soWhat(n: Notice, goal?: string): string {
  switch (n.kind) {
    case 'rhythm': {
      const per = n.every === 'most_days' || n.every === 'twice_week' || n.every === 'weekly' ? 'a week' : n.every === 'monthly' ? null : 'a month';
      if (goal && per) return `One fewer ${per} would be about ${money(n.typical)} more for ${goal}.`;
      return "Nothing you need to change. It just helps to know it's coming.";
    }
    case 'small':
      if (goal) return `Half of that would be about ${money(Math.floor(n.total / 200) * 100)} a month more for ${goal}.`;
      return 'Small ones are the easiest to miss.';
    case 'big_day': return 'Worth having in mind when you plan your week.';
    case 'after_pay': return 'Evening that out would leave more for the days before your next pay.';
    case 'creeping': return "Just so you can see where it's heading.";
    case 'easing': return 'Nice work.';
    case 'charges': return "They're easy to miss on a statement.";
    case 'price_up': return 'Worth a look if you still use it.';
  }
}

/**
 * Monday's line, in the week message: a habit that usually comes round this week (brain/noticing.ts habitDueIn), so the week's amount
 * is read with it in mind. A fact about their own pattern, never a nudge to spend or not to. No '?'.
 */
export function dueThisWeek(n: Extract<Notice, { kind: 'rhythm' }>): string {
  const what = isShop(n.subject) ? `spend at ${n.subject.shop}`
    : n.subject.id === 'meal_out' ? 'eat out' : n.subject.id === 'takeaway' ? 'get a takeaway' : n.subject.id === 'taxis' ? 'take a taxi' : `spend on ${TOPIC_SAID[n.subject.id]}`;
  return `Going by your usual pattern, this is a week you ${what}, around ${money(n.typical)}.`;
}

/** Said under the first notices a person gets: where the rest are, and how to stop these. */
export const HOW_TO = 'Text "my habits" to see what else I\'ve spotted, or "stop the habit texts" if you\'d rather not get these.';

/** The same without the way to stop them: said when notification choices are not switched on (NOTIFY_PREFS_ENABLED unset), so nothing is promised that is not read. */
export const HOW_TO_LIST = 'Text "my habits" to see what else I\'ve spotted.';
/** How to tell Stash a habit they want to change (brain/aims.ts). */
export const INVITE = 'If you\'d like to change one, tell me, like "I want fewer takeaways".';

// ---- not sure: asked, never assumed ------------------------------------------------------------------------------------------------

/** The question itself (also how a later yes or no is known to be about it). */
export const ASK_MARK = 'Is that a regular thing for you?';
/** A rhythm Stash is not sure about, as a question (the one '?' of its message). */
export function noticeAsk(n: Extract<Notice, { kind: 'rhythm' }>): string {
  return `I might be wrong on this one, so I'll ask: it looks like ${rhythmWords(n.subject, n.every)}, around ${money(n.typical)} a time. ${ASK_MARK}`;
}
/** They said yes: it is a habit. */
export function askYes(n: Extract<Notice, { kind: 'rhythm' }>): string {
  return `Thanks, that helps. It comes to about ${money(n.monthly)} a month. ${INVITE}`;
}
/** They said yes, and the payments have since stopped showing it. */
export const ASK_YES_PLAIN = `Thanks, that helps. ${INVITE}`;
/** They said no, or "that's not right" about one Stash had said. */
export const ASK_NO = "Thanks for telling me. I'll leave that one out.";

// ---- a habit they want to change (brain/aims.ts) -------------------------------------------------------------------------------------

const AIM_SAID: Record<NoticeTopic, { less: string; stop: string }> = {
  takeaway: { less: 'fewer takeaways', stop: 'no more takeaways' },
  meal_out: { less: 'eating out less', stop: 'no more eating out' },
  coffee: { less: 'fewer coffees out', stop: 'no more coffees out' },
  taxis: { less: 'fewer taxis', stop: 'no more taxis' },
  entertainment: { less: 'less on entertainment', stop: 'nothing on entertainment' },
  groceries: { less: 'less on groceries', stop: 'less on groceries' },
  shopping: { less: 'less shopping', stop: 'no more shopping' },
};
const times = (n: number): string => (n === 1 ? '1 time' : `${n} times`);

/** An aim as the words need it: a kind of spending (`topic`) or one shop (`shop`, its name), less or none, and a weekly limit if they gave one. */
export interface AimSaid {
  topic: string; shop?: string; mode: 'less' | 'stop'; usualWeek: Pence; usualTimes: number;
  target?: { times?: number; amount?: Pence };
}
/** What an aim is set against right now: `days` since it was set (7 at most) with what went on it in them. `stale`: the bank has not been read lately, so nothing can be counted. */
export interface AimNow { days: number; total: Pence; times: number; stale?: boolean }

const NO_SPEND_NAME = 'no-spend days';
const aimName = (a: AimSaid): string => (a.topic === NO_SPEND ? NO_SPEND_NAME : a.shop ?? TOPIC_SAID[a.topic as NoticeTopic]);
/** "2 no-spend days a week", "1 no-spend day a week". */
const noSpendAim = (n: number): string => `${n} no-spend ${n === 1 ? 'day' : 'days'} a week`;
/** What a no-spend day is, said once when the aim is set: so a day with a bill going out still counts. */
export const NO_SPEND_MEANS = "That's a day with no card payments (bills don't count).";
/** A limit is said as they gave it: pence are kept when they named them. */
const limitWords = (t: NonNullable<AimSaid['target']>): string => (t.amount !== undefined ? `${t.amount % 100 === 0 ? money(t.amount) : formatExact(t.amount)} a week` : `${t.times} a week`);
/** "fewer takeaways", "less at Amazon", "takeaways, 1 a week at most". */
function aimPhrase(a: AimSaid): string {
  if (a.topic === NO_SPEND) return noSpendAim(a.target?.times ?? 1);
  if (a.target) return `${aimName(a)}, ${limitWords(a.target)} at most`;
  if (a.shop) return a.mode === 'stop' ? `nothing at ${a.shop}` : `less at ${a.shop}`;
  return AIM_SAID[a.topic as NoticeTopic][a.mode];
}

/** "Got it: fewer takeaways." with what it has been costing, so the aim starts from their own figure. */
export function aimSet(a: AimSaid): string {
  const head = `Got it: ${aimPhrase(a)}.`;
  if (a.topic === NO_SPEND) {
    const before = a.usualTimes < 0 ? '' : a.usualTimes === 0 ? ' Lately most of your weeks have had none.' : ` Lately you've had about ${a.usualTimes} a week.`;
    return `${head} ${NO_SPEND_MEANS}${before} I'll tell you each week how it's going. Text "my aims" to see it any time.`;
  }
  if (a.usualWeek <= 0) return `${head} I've not seen much spending on ${aimName(a)} in the last 8 weeks, so you're starting from a good place. I'll tell you each week how it's going.`;
  return `${head} Over the last 8 weeks ${aimName(a)} came to about ${money(a.usualWeek)} a week (${times(a.usualTimes)} in all). I'll tell you each week how it's going. Text "my aims" to see it any time.`;
}

/** One aim as a line: the last days against what it was before, or against the limit they set. Never a telling-off: a week that went over is only its figures. */
export function aimLine(a: AimSaid, now: AimNow): string {
  const name = cap(aimName(a));
  if (now.stale) return `${name}: I've not seen any new payments from your bank lately, so I can't count this yet.`;
  if (a.topic === NO_SPEND) {
    // (At LEAST this many: a week that fell short is only its figures, as with a limit that went over.)
    const want = a.target?.times ?? 1;
    const aim = `Your aim is ${want} a week`;
    if (now.days <= 0) return `${name}: you set this today. ${aim}.`;
    const span = now.days >= 7 ? 'the last 7 days' : now.days === 1 ? 'since yesterday' : `the last ${now.days} days`;
    return `${name}, ${span}: ${now.times}. ${aim}${now.times >= want ? (now.days >= 7 ? ', so you made it' : ', so you\'re there already') : ''}.`;
  }
  const usual = a.usualWeek > 0 ? ` Before, it was about ${money(a.usualWeek)} a week` : '';
  if (now.days <= 0) return `${name}: you set this today.${a.target ? ` Your limit is ${limitWords(a.target)}.` : usual ? `${usual}.` : ''}`;
  const span = now.days >= 7 ? 'the last 7 days' : now.days === 1 ? 'since yesterday' : `the last ${now.days} days`;
  const spent = now.times === 0 ? 'nothing' : `${money(now.total)} (${times(now.times)})`;
  const head = `${name}, ${span}: ${spent}.`;
  if (a.target) {
    const within = a.target.amount !== undefined ? now.total <= a.target.amount : now.times <= (a.target.times ?? 0);
    return `${head} Your limit is ${limitWords(a.target)}${within && now.days >= 7 ? ', so you kept to it' : ''}.`;
  }
  if (!usual) return head;
  const kept = Math.floor((a.usualWeek - now.total) / 100) * 100;
  return now.days >= 7 && kept >= 100 && now.total <= a.usualWeek * 0.9 ? `${head}${usual}, so that's about ${money(kept)} kept.` : `${head}${usual}.`;
}

/** A limit set on one they already had: the new limit, then what the days so far came to (the day it was first set is kept). */
export function aimChanged(a: AimSaid, now: AimNow): string {
  const head = `Got it: ${aimPhrase(a)}.`;
  if (now.stale || now.days <= 0) return head;
  const span = now.days >= 7 ? 'the last 7 days' : now.days === 1 ? 'since yesterday' : `the last ${now.days} days`;
  if (a.topic === NO_SPEND) return `${head} So far, ${span}: ${now.times}.`;
  return `${head} So far, ${span}: ${now.times === 0 ? 'nothing' : `${money(now.total)} (${times(now.times)})`}.`;
}

export const AIMS_HEADING = "Here's how it's going:";
export function aimsList(lines: readonly string[]): string {
  return lines.length === 1 ? lines[0] : listBlock(AIMS_HEADING, lines);
}
/** "my aims" with none set. */
export const AIMS_NONE = 'You\'ve not told me one yet. Tell me what you\'d like to change, like "I want fewer takeaways", "one takeaway a week" or "2 no-spend days a week".';
/** A fourth aim: three at once is plenty. */
export function aimsFull(n: number): string {
  return `You've got ${n} on the go, which is plenty to work on at once. Text "drop" and one of them to swap, like "drop takeaways".`;
}
export function aimDropped(a: AimSaid): string {
  return `Done. I've stopped keeping count of ${aimName(a)}.`;
}
export const WHICH_MARK = 'Which spending would you like to change?';
/**
 * They want to change something and did not say what ("I want to spend less"): asked, never guessed. `seen`: up to two regular
 * kinds of spending Stash has noticed, with what each comes to a month, so the question starts from their own money.
 */
export function aimWhich(seen: readonly { topic: NoticeTopic; monthly: Pence }[]): string {
  const from = seen.length === 0 ? ''
    : ` Your biggest regular ${seen.length === 1 ? 'one is' : 'ones are'} ${seen.map((x) => `${TOPIC_SAID[x.topic]} (about ${money(x.monthly)} a month)`).join(' and ')}.`;
  return `${WHICH_MARK}${from} I can keep count of takeaways, eating out, coffee, taxis, shopping, entertainment or groceries, one shop you name, or no-spend days. Tell me like "fewer takeaways".`;
}
/** A habit they want to START that Stash can only see as less of something ("I want to cook at home more"): proposed and asked, never assumed. */
export const PROPOSE_MARK = 'Shall I keep count of that?';
export function aimPropose(topic: NoticeTopic): string {
  return `Good plan. The way that shows up in your money is ${AIM_SAID[topic].less}. ${PROPOSE_MARK}`;
}
export const PROPOSE_NO = 'No problem. If there\'s some spending you\'d like me to keep count of, tell me, like "fewer takeaways".';
/** "I want more no-spend days": how many a week is asked, never guessed (also how a number by itself is known to be the answer). */
export const NO_SPEND_MARK = 'How many no-spend days a week would you like to aim for?';
export const NO_SPEND_ASK = `${NO_SPEND_MARK} ${NO_SPEND_MEANS} Tell me a number, like "2".`;
/** A limit whose number could be pounds or a count ("limit coffee to 10 a week"): asked, never guessed. The answer is the whole sentence again. */
export function limitUnclear(a: { topic?: NoticeTopic; shop?: string }, n: number): string {
  const name = a.shop ?? TOPIC_SAID[a.topic as NoticeTopic];
  return `Is that ${sym()}${n} a week or ${n} times a week? Tell me like "limit ${name} to ${sym()}${n} a week" or "limit ${name} to ${n} times a week".`;
}
/** An aim as one plain sentence for a reply model's facts. */
export function aimFact(a: AimSaid, now: AimNow): string {
  return `They told Stash they want ${aimPhrase(a)}. ${aimLine(a, now)}`;
}

// ---- "stop telling me about coffee" ---------------------------------------------------------------------------------------------------

/** What a switched-off subject is called: a kind of spending, or one of the notices by its kind. */
export const MUTE_SAID: Record<string, string> = {
  ...TOPIC_SAID, charges: 'bank fees', after_pay: 'the week after payday', big_day: 'your biggest spending day', price_up: 'price rises',
};
/** `name`: MUTE_SAID's words for the subject, or a shop's name. */
export function muted(name: string): string {
  return `Done. I won't bring up ${name} again. Text "tell me about ${name.replace(/^(?:the|your) /, '')} again" to undo.`;
}
export function unmuted(name: string): string {
  return `Done. I'll tell you about ${name} again when I spot something.`;
}

/**
 * A notice as its own message, or as a line riding the day's message: "Something I've noticed: you eat out about every 2 weeks…".
 * `howTo`: the first ones end with where the rest are and how to stop them ('list_only': where the rest are).
 */
export function noticeText(n: Notice, o: { goal?: string; howTo?: boolean | 'list_only' } = {}): string {
  const body = `${n.kind === 'easing' ? OPEN_GOOD : OPEN} ${fact(n)} ${soWhat(n, o.goal)}`;
  return o.howTo ? paragraphs(body, o.howTo === 'list_only' ? HOW_TO_LIST : HOW_TO) : body;
}

/** A notice as one line of the list ("what have you noticed"). */
export function noticeLine(n: Notice): string {
  switch (n.kind) {
    case 'rhythm': return `${cap(rhythmWords(n.subject, n.every))}, around ${money(n.typical)} a time: about ${money(n.monthly)} a month.`;
    case 'small': return `${n.count} small payments at ${placeOf(n.subject)} in the last ${SMALL_WINDOW_DAYS} days: ${money(n.total)}.`;
    case 'big_day':
      return n.day === 'weekend'
        ? `Weekends cost you more: about ${money(n.high)} a day, against ${money(n.usual)} on a weekday.`
        : `${WEEKDAYS[n.day - 1]} is your biggest day: about ${money(n.high)}, against ${money(n.usual)} on other days.`;
    case 'after_pay': return `The week after payday: about ${money(n.firstWeek)}, against ${money(n.usualWeek)} in a usual week.`;
    case 'creeping': return `${cap(TOPIC_SAID[n.subject.id])}: up three months running (${n.months.map((m) => money(m.total)).join(', ')}).`;
    case 'easing': return `${cap(TOPIC_SAID[n.subject.id])}: down three months running (${n.months.map((m) => money(m.total)).join(', ')}).`;
    case 'charges': return `${money(n.total)} in bank fees and interest over ${spanWords(n.days)}.`;
    case 'price_up': return `${n.name} went up from ${formatExact(n.from)} to ${formatExact(n.to)} a month.`;
  }
}

export const LIST_HEADING = "Here's what I've noticed in your spending:";
export const LIST_CLOSING = INVITE;
/** Too little of their bank has been read for a habit to show. */
export const NOT_YET = "I've not seen enough of your payments to spot habits yet. Give me a few weeks and I'll tell you what I find.";
/** Enough has been read, and nothing stands out. */
export const NOTHING = "Nothing stands out right now: no habit that's costing more than you'd expect. I'll tell you when I spot one.";

/**
 * The reply to "what have you noticed": the notices as a list, the costliest first. `ask`: one Stash is not sure about, asked in
 * place of the closing line (a message has one question at most).
 */
export function noticedList(notices: readonly Notice[], ask?: Extract<Notice, { kind: 'rhythm' }>): string {
  if (notices.length === 0 && ask) return noticeAsk(ask);
  return listBlock(LIST_HEADING, notices.map(noticeLine), ask ? noticeAsk(ask) : LIST_CLOSING);
}

/** A notice as one plain sentence for a reply model's facts (brain/openChat.ts): the fact only, no opening and no advice. */
export function noticeFact(n: Notice): string {
  return cap(fact(n));
}
