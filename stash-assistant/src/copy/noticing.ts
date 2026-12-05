// Words for what Stash notices in a person's spending (brain/noticing.ts, NOTICING_ENABLED=1 only). Plain and kind: a habit is said
// as a fact with its own figures, never as something done wrong, and never with a question mark (so it can ride on any message).
// Every figure comes from the notice; nothing is worked out here except a half or a difference of figures the notice holds.
import type { ChargeType, Every, Notice, NoticeTopic, Subject } from '../brain/noticing';
import { SMALL_WINDOW_DAYS } from '../brain/noticing';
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
  }
}

/** Said under the first notices a person gets: where the rest are, and how to stop these. */
export const HOW_TO = 'Text "my habits" to see what else I\'ve spotted, or "stop the habit texts" if you\'d rather not get these.';

/** The same without the way to stop them: said when notification choices are not switched on (NOTIFY_PREFS_ENABLED unset), so nothing is promised that is not read. */
export const HOW_TO_LIST = 'Text "my habits" to see what else I\'ve spotted.';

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
  }
}

export const LIST_HEADING = "Here's what I've noticed in your spending:";
export const LIST_CLOSING = 'Ask me about any of them, like "how do I spend less on takeaways".';
/** Too little of their bank has been read for a habit to show. */
export const NOT_YET = "I've not seen enough of your payments to spot habits yet. Give me a few weeks and I'll tell you what I find.";
/** Enough has been read, and nothing stands out. */
export const NOTHING = "Nothing stands out right now: no habit that's costing more than you'd expect. I'll tell you when I spot one.";

/** The reply to "what have you noticed": the notices as a list, the costliest first. */
export function noticedList(notices: readonly Notice[]): string {
  return listBlock(LIST_HEADING, notices.map(noticeLine), LIST_CLOSING);
}

/** A notice as one plain sentence for a reply model's facts (brain/openChat.ts): the fact only, no opening and no advice. */
export function noticeFact(n: Notice): string {
  return cap(fact(n));
}
