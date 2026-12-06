// NOTICING_ENABLED (owner request, 5 Dec 2026: "a brain for the Stash assistant… picking up little habits, little things they wouldn't
// notice about their finances… like a personal accountant looking at every single little detail"): what Stash notices in a person's own
// payments, worked out by rules.
//
//   rhythm     a kind of spending they go back to on a rhythm     "you eat out about every 2 weeks, around £35 a time"
//   small      small payments at one place that add up            "14 small payments at Costa in the last 30 days, £52 in all"
//   big_day    one weekday (or the weekend) that costs the most   "Friday is your biggest spending day"
//   after_pay  the week after payday costs more than the others   "about £210 in it, against about £120 in a usual week"
//   creeping   a kind of spending up three full months running    "£62 in September, £85 in October, £118 in November"
//   easing     the same, coming down (said as the good news it is)
//   charges    what their bank took in fees and interest          "£36 in fees and interest over the last 3 months"
//   price_up   a subscription or bill whose price went up          "Netflix went up from £10.99 to £12.99 in October"
//
// Pure and deterministic: no clock read, no store, no model. Every figure is a sum, a count or a middle value of their own payments.
// FAIL-SAFE (bank descriptions, and a person told something about themselves): each rule is strict, and a doubt means nothing is noticed.
// A habit is only ever SAID (copy/noticing.ts): nothing here sets money aside, changes the week or the day, or becomes a bill.
import type { Analysis, CurrencyCode, IsoDay, Pence, Txn } from '../types';
import { addDays, diffDays, weekStartOf } from '../clock';
import { obligationTxnIds } from '../engine/analyse';
import { spendEffect } from '../engine/filters';
import { HABIT_THRESHOLDS, isHabitPayment, looksLikeSubscription } from '../engine/habits';
import { lookupMerchant } from '../fixtures/merchants';
import { shopKeyOf, shopLabel } from '../prices/book';
import { subKindOf } from './askAnswers';

// ---- tunables -----------------------------------------------------------------------------------------------------------------------

/** How far back a rhythm is read. */
export const RHYTHM_WINDOW_DAYS = 120;
/** Less history than this and no rhythm is said (three visits in three weeks are not a habit yet). */
export const RHYTHM_MIN_HISTORY_DAYS = 42;
/** The gaps between visits may wander this share of the middle gap (the repeat-shop detector's own figure, engine/habits.ts). */
export const RHYTHM_MAD_RATIO = 0.5;
/**
 * NOT SURE (owner, 5 Dec 2026: "whenever Stash is unsure we can have it ask; we don't want it assuming stuff"): a rhythm with fewer
 * visits than a sure one needs, or gaps that wander up to this share of the middle gap, is not said as a fact. It is ASKED
 * ("Is that a regular thing for you?", brain/noticingTurn.ts), and their answer decides.
 */
export const RHYTHM_MAYBE_RATIO = 0.7;
/** A kind-level rhythm names one shop when at least this share of the visits were there. */
export const MOSTLY_SHARE = 0.6;
/** Small payments are counted over this many days. */
export const SMALL_WINDOW_DAYS = 30;
/** At least this many of them at one place. */
export const SMALL_MIN_COUNT = 8;
/** The weekday pattern is read over this many whole weeks (Monday to Sunday), ending last Sunday. */
export const BIG_DAY_WEEKS = 8;
/** The big day costs at least this many times the other days, and held in at least BIG_DAY_WEEKS_HIGH of the weeks. */
export const BIG_DAY_RATIO = 1.8;
export const BIG_DAY_WEEKS_HIGH = 5;
/** The week after payday costs at least this many times a usual week, in every pay month looked at (the last three, two at least). */
export const AFTER_PAY_RATIO = 1.5;
/** Three months running: each month at least this much above (below) the one before, and the last at least CREEP_TOTAL_RATIO the first. */
export const CREEP_STEP_RATIO = 1.1;
export const CREEP_TOTAL_RATIO = 1.4;
/** Bank charges are added up over this many days. */
export const CHARGES_WINDOW_DAYS = 90;

/**
 * Per-currency money cut-offs, in minor units (the engine/habits.ts HABIT_THRESHOLDS pattern: a naira is about 1/2,000 of a pound).
 *  - meal_min: a day's eating out (or entertainment) from this up is a meal out, not a coffee (money.ts outing_day_min's value);
 *  - month_min: a rhythm costing less than this a month is not worth a text;
 *  - small_max: a payment up to this is a small one; small_total_min: what they must come to in SMALL_WINDOW_DAYS;
 *  - gap_min: the least difference worth saying between a big day and the others (and, doubled, a payday week and a usual one);
 *  - creep_min: the least rise (or fall) across the three months;
 *  - charges_min: the least bank charges worth saying.
 * OWNER QUESTION: confirm the naira values.
 */
export const NOTICE_THRESHOLDS: Record<'meal_min' | 'month_min' | 'small_max' | 'small_total_min' | 'gap_min' | 'creep_min' | 'charges_min' | 'price_min', Record<CurrencyCode, Pence>> = {
  meal_min: { GBP: 1000, NGN: 2_000_000, USD: 1250, CAD: 1750 },
  month_min: { GBP: 2000, NGN: 4_000_000, USD: 2500, CAD: 3500 },
  small_max: { GBP: 700, NGN: 1_400_000, USD: 900, CAD: 1200 },
  small_total_min: { GBP: 2500, NGN: 5_000_000, USD: 3000, CAD: 4500 },
  gap_min: { GBP: 1000, NGN: 2_000_000, USD: 1250, CAD: 1750 },
  creep_min: { GBP: 2000, NGN: 4_000_000, USD: 2500, CAD: 3500 },
  charges_min: { GBP: 500, NGN: 1_000_000, USD: 600, CAD: 900 },
  /** price_min: the least a monthly price must have gone up by to be said. */
  price_min: { GBP: 50, NGN: 100_000, USD: 60, CAD: 90 },
};

// ---- what a notice is about ---------------------------------------------------------------------------------------------------------

/** The kinds of everyday spending a notice can name (a shop is named by its own key). */
export const NOTICE_TOPICS = ['meal_out', 'takeaway', 'coffee', 'taxis', 'entertainment', 'groceries', 'shopping'] as const;
export type NoticeTopic = (typeof NOTICE_TOPICS)[number];

/** What a notice is about: a kind of spending, or one shop ('shop:COSTA', with the name a message uses). */
export type Subject = { id: NoticeTopic } | { id: `shop:${string}`; shop: string };

export type Every = 'most_days' | 'twice_week' | 'weekly' | 'three_month' | 'fortnightly' | 'three_weekly' | 'monthly';
export type ChargeType = 'overdraft' | 'unpaid' | 'abroad' | 'account';

interface Base {
  /** The same notice has the same key from one day to the next ('rhythm:meal_out', 'small:shop:COSTA', 'big_day:5', 'charges'). */
  key: string;
  /** Roughly what it comes to in a year, in minor units: the order they are told in. */
  weight: Pence;
}
export type Notice = Base & (
  | { kind: 'rhythm'; subject: Subject; every: Every; times: number; typical: Pence; monthly: Pence; yearly: Pence; mostly?: string;
      /** The day of the last visit and the days from one visit to the next: when the next one is due (habitDueIn). */
      lastDay: IsoDay; stepDays: number;
      /** Stash is not sure this is a habit: it is asked, never said as a fact (RHYTHM_MAYBE_RATIO). */
      unsure?: true }
  | { kind: 'small'; subject: Subject; count: number; total: Pence; yearly: Pence; mostly?: string }
  | { kind: 'big_day'; day: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 'weekend'; high: Pence; usual: Pence }
  | { kind: 'after_pay'; firstWeek: Pence; usualWeek: Pence }
  | { kind: 'creeping' | 'easing'; subject: { id: NoticeTopic }; months: [MonthTotal, MonthTotal, MonthTotal] }
  | { kind: 'charges'; total: Pence; count: number; days: number; mostly?: ChargeType }
  | { kind: 'price_up'; name: string; from: Pence; to: Pence; month: number; yearly: Pence }
);
export type NoticeKind = Notice['kind'];
/** One full calendar month's total, oldest first in a list (`month` is 1 to 12). */
export interface MonthTotal { month: number; total: Pence }

// ---- small helpers -----------------------------------------------------------------------------------------------------------------

/** The middle value; of an even list, the mean of the two middle ones. */
function middle(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
}
const mean = (values: readonly number[]): number => (values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length);
/** Down to a whole unit of the currency (every currency's step is 100 minor units, money.ts round_step). */
const whole = (p: number): Pence => Math.floor(p / 100) * 100;

const TAKEAWAY = /\b(?:deliveroo|uber\W*eats|just\W*eat|doordash|grubhub|bolt\W*food|foodhub|domino'?s?|papa\W*john'?s?|pizza\W*hut|take\W?aways?|kebabs?|chippy)\b/i;
const COFFEE = /\b(?:starbucks|costa|caff[eè]\W*nero|coffee|caf[eé]s?|caffe|espresso|black\W*sheep)\b/i;
const TAXI = /\b(?:uber|bolt|lyft|free\W*now|addison\W*lee|taxis?|cabs?|minicabs?)\b/i;
/**
 * A place to eat by its own name, for a payment the bank gave no kind (a restaurant the merchant library has not met). FAIL-SAFE: only
 * words that are on a restaurant's sign and nothing else's, and only when no kind was set: a "Kitchen" the bank filed under Shopping
 * sells kitchens.
 */
const EATERY = /\b(?:restaurants?|ristorante|trattoria|osteria|pizzeria|brasserie|bistro|steakhouse|tandoori|sushi|ramen|noodles?|dim\W*sum|tapas|taqueria|cantina|gastropub|bar (?:and|&) grill|grill house|chop\W*house|curry house|burger(?:s| bar| joint)|fish (?:and|&) chips)\b/i;

/** The kind of everyday spending a payment is, or null (fuel and anything this file has no word for). */
export function topicOf(t: Txn): NoticeTopic | null {
  const text = `${t.description ?? ''} ${t.counterparty ?? ''}`;
  if (TAKEAWAY.test(text) && (t.category === undefined || t.category === 'Food')) return 'takeaway';
  const sub = subKindOf(t);
  if (sub === 'groceries') return 'groceries';
  if (sub === 'fuel') return null;
  if (sub === 'eating_out') return COFFEE.test(text) ? 'coffee' : 'meal_out';
  if (t.category === 'Transport') return TAXI.test(text) ? 'taxis' : null;
  if (t.category === 'Entertainment') return 'entertainment';
  if (t.category === 'Shopping') return 'shopping';
  if ((t.category === undefined || t.category === 'Other') && EATERY.test(text)) return 'meal_out';
  return null;
}

/** An everyday card payment with what this file reads from it. */
interface Pay { t: Txn; amount: Pence; day: IsoDay; topic: NoticeTopic | null; shopKey: string | null }

/** Fares and fuel are how they get about, not a habit: a tap on the bus every day, a tank a week or a train ticket is never said. */
const getsAbout = (p: Pay): boolean => p.topic === null && (p.t.category === 'Transport' || subKindOf(p.t) === 'fuel');

function monthStartOf(day: IsoDay): IsoDay { return `${day.slice(0, 8)}01` as IsoDay; }
function prevMonthStart(day: IsoDay): IsoDay {
  const y = Number(day.slice(0, 4)); const m = Number(day.slice(5, 7));
  return `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, '0')}-01` as IsoDay;
}

// ---- rhythm --------------------------------------------------------------------------------------------------------------------------

/** A middle gap in days as the words for how often, or null when it fits none. */
export function everyFor(gap: number): Every | null {
  if (gap < 1) return null;
  if (gap <= 2) return 'most_days';
  if (gap <= 4) return 'twice_week';
  if (gap <= 9) return 'weekly';
  if (gap <= 10) return 'three_month';
  if (gap <= 17) return 'fortnightly';
  if (gap <= 24) return 'three_weekly';
  if (gap <= 40) return 'monthly';
  return null;
}

/** An average gap this many times the middle one is a habit with breaks in it: how often is then said from the average. */
export const RHYTHM_LUMPY_RATIO = 1.3;

/** How many visits a rhythm needs inside the window before it is said. */
const MIN_TIMES: Record<Every, number> = { most_days: 10, twice_week: 10, weekly: 6, three_month: 5, fortnightly: 4, three_weekly: 4, monthly: 4 };

interface Visit { day: IsoDay; total: Pence; shopKey: string | null }

/** The payments of one subject as visits: one a day (the day's total, and the shop most of it went to), days under `floor` left out. */
function visitsOf(pays: readonly Pay[], floor: Pence): Visit[] {
  const byDay = new Map<IsoDay, { total: Pence; top: Pay }>();
  for (const p of pays) {
    const d = byDay.get(p.day);
    if (!d) byDay.set(p.day, { total: p.amount, top: p });
    else { d.total += p.amount; if (p.amount > d.top.amount) d.top = p; }
  }
  return [...byDay.entries()].filter(([, v]) => v.total >= floor).map(([day, v]) => ({ day, total: v.total, shopKey: v.top.shopKey }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

interface RhythmFound { every: Every; times: number; typical: Pence; monthly: Pence; mostly?: string; unsure?: true; lastDay: IsoDay; stepDays: number }

/**
 * The rhythm of a list of visits, or null: enough of them, evenly enough apart, still going, and worth saying. `maybe`: one that falls
 * short of sure (three visits, or looser gaps) comes back marked `unsure`, to be asked about; without it, it is null as before.
 */
function rhythmOf(visits: readonly Visit[], o: { last: IsoDay; covered: number; currency: CurrencyCode }, maybe = false): RhythmFound | null {
  if (visits.length < 3) return null;
  const gaps = visits.slice(1).map((v, i) => diffDays(visits[i].day, v.day));
  const gap = middle(gaps);
  const every = everyFor(gap);
  if (every === null) return null;
  const spread = middle(gaps.map((g) => Math.abs(g - gap)));
  const sure = visits.length >= MIN_TIMES[every] && spread <= Math.max(1, gap * RHYTHM_MAD_RATIO);
  if (!sure) {
    const often = every === 'most_days' || every === 'twice_week' || every === 'weekly';
    if (!maybe || visits.length < (often ? 4 : 3) || spread > Math.max(2, gap * RHYTHM_MAYBE_RATIO)) return null;
  }
  // How often it is SAID. The middle gap is the habit's own beat, but a habit with breaks in it ("weekly", with three weeks off twice)
  // happens less often than that: when the average gap is well over the middle one, the average is what is said, so "how often" and
  // "what it comes to a month" agree. (Sample people, 5 Dec 2026: "about once a week, around £15 a time: about £38 a month".)
  const n = visits.length;
  const reach = diffDays(visits[0].day, visits[n - 1].day);
  const avg = reach / (n - 1);
  const lumpy = avg > gap * RHYTHM_LUMPY_RATIO;
  const said = lumpy ? everyFor(Math.round(avg)) : every;
  if (said === null) return null;
  const step = lumpy ? avg : gap;
  // Still going: the last visit is no further back than two of their usual gaps (and a few days).
  if (diffDays(visits[n - 1].day, o.last) > 2 * step + 3) return null;
  const typical = whole(middle(visits.map((v) => v.total)));
  // What it comes to a month WHILE it has been going: the usual visit times how many there are a month over the days the visits span
  // (one gap added for the last), not over the whole window. One dear visit does not move it, and it is what a person would work out
  // from the two figures they are told.
  const span = Math.max(step, reach + step);
  const monthly = whole(typical * (n / span) * 30);
  if (typical <= 0 || monthly < NOTICE_THRESHOLDS.month_min[o.currency]) return null;
  const byShop = new Map<string, number>();
  for (const v of visits) if (v.shopKey) byShop.set(v.shopKey, (byShop.get(v.shopKey) ?? 0) + 1);
  const top = [...byShop.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return {
    every: said, times: visits.length, typical, monthly, lastDay: visits[n - 1].day, stepDays: Math.round(step),
    ...(top && top[1] >= visits.length * MOSTLY_SHARE ? { mostly: shopLabel(top[0]) } : {}), ...(sure ? {} : { unsure: true as const }),
  };
}

const RHYTHM_TOPICS: readonly NoticeTopic[] = ['meal_out', 'takeaway', 'taxis', 'entertainment'];

function rhythms(pays: readonly Pay[], o: { last: IsoDay; covered: number; currency: CurrencyCode }): Notice[] {
  const from = addDays(o.last, -(RHYTHM_WINDOW_DAYS - 1));
  const inWindow = pays.filter((p) => p.day >= from && p.day <= o.last);
  const covered = Math.min(RHYTHM_WINDOW_DAYS, o.covered);
  const floorFor = (topic: NoticeTopic | null): Pence =>
    topic === 'meal_out' || topic === 'entertainment' ? NOTICE_THRESHOLDS.meal_min[o.currency]
      : topic === 'taxis' ? Math.round(HABIT_THRESHOLDS.mean_min[o.currency] / 2) : HABIT_THRESHOLDS.mean_min[o.currency];
  const out: Notice[] = [];
  const said = new Set<NoticeTopic>();
  for (const topic of RHYTHM_TOPICS) {
    const found = rhythmOf(visitsOf(inWindow.filter((p) => p.topic === topic), floorFor(topic)), { last: o.last, covered, currency: o.currency }, true);
    if (!found) continue;
    said.add(topic);
    out.push({ kind: 'rhythm', key: `rhythm:${topic}`, subject: { id: topic }, ...found, yearly: found.monthly * 12, weight: found.monthly * 12 });
  }
  // One shop on its own rhythm, when its kind has none (a kind's rhythm already holds it): never a supermarket (everyone shops for
  // food) or a coffee shop (small payments have their own notice), and never a charge that looks like a subscription.
  const byShop = new Map<string, Pay[]>();
  for (const p of inWindow) {
    if (!p.shopKey || p.topic === 'groceries' || p.topic === 'coffee' || (p.topic !== null && said.has(p.topic))) continue;
    if (getsAbout(p)) continue;
    byShop.set(p.shopKey, [...(byShop.get(p.shopKey) ?? []), p]);
  }
  for (const [shopKey, list] of byShop) {
    const found = rhythmOf(visitsOf(list, floorFor(list[0].topic)), { last: o.last, covered, currency: o.currency });
    if (!found) continue;
    const names = [shopKey, ...new Set(list.map((p) => (p.t.counterparty?.trim() || p.t.description || '').trim()).filter(Boolean))];
    if (looksLikeSubscription(names, list.map((p) => p.amount), list.map((p) => p.day), o.currency)) continue;
    const { mostly: _one, ...rest } = found;
    out.push({ kind: 'rhythm', key: `rhythm:shop:${shopKey}`, subject: { id: `shop:${shopKey}`, shop: shopLabel(shopKey) }, ...rest, yearly: found.monthly * 12, weight: found.monthly * 12 });
  }
  return out;
}

// ---- small payments that add up -----------------------------------------------------------------------------------------------------

function smalls(pays: readonly Pay[], o: { last: IsoDay; covered: number; currency: CurrencyCode }): Notice[] {
  if (o.covered < SMALL_WINDOW_DAYS) return [];
  const from = addDays(o.last, -(SMALL_WINDOW_DAYS - 1));
  const small = pays.filter((p) => p.day >= from && p.day <= o.last && p.amount <= NOTICE_THRESHOLDS.small_max[o.currency]);
  const worth = (list: readonly Pay[]): { count: number; total: Pence } | null => {
    const total = list.reduce((s, p) => s + p.amount, 0);
    return list.length >= SMALL_MIN_COUNT && total >= NOTICE_THRESHOLDS.small_total_min[o.currency] ? { count: list.length, total } : null;
  };
  const out: Notice[] = [];
  const coffee = small.filter((p) => p.topic === 'coffee');
  const coffeeWorth = worth(coffee);
  if (coffeeWorth) {
    const byShop = new Map<string, number>();
    for (const p of coffee) if (p.shopKey) byShop.set(p.shopKey, (byShop.get(p.shopKey) ?? 0) + 1);
    const top = [...byShop.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    out.push({
      kind: 'small', key: 'small:coffee', subject: { id: 'coffee' }, ...coffeeWorth, yearly: whole(coffeeWorth.total * 12), weight: coffeeWorth.total * 12,
      ...(top && top[1] >= coffee.length * MOSTLY_SHARE ? { mostly: shopLabel(top[0]) } : {}),
    });
  }
  const byShop = new Map<string, Pay[]>();
  for (const p of small) {
    if (!p.shopKey || (coffeeWorth && p.topic === 'coffee')) continue;
    if (getsAbout(p)) continue;
    byShop.set(p.shopKey, [...(byShop.get(p.shopKey) ?? []), p]);
  }
  for (const [shopKey, list] of byShop) {
    const w = worth(list);
    if (w) out.push({ kind: 'small', key: `small:shop:${shopKey}`, subject: { id: `shop:${shopKey}`, shop: shopLabel(shopKey) }, ...w, yearly: whole(w.total * 12), weight: w.total * 12 });
  }
  return out;
}

// ---- the big day ---------------------------------------------------------------------------------------------------------------------

function bigDay(txns: readonly Txn[], ids: ReadonlySet<string>, o: { asOf: IsoDay; first: IsoDay; currency: CurrencyCode }): Notice[] {
  const end = addDays(weekStartOf(o.asOf), -1); // last Sunday
  const start = addDays(end, -(BIG_DAY_WEEKS * 7 - 1)); // a Monday
  if (o.first > start) return [];
  const byDay = new Map<IsoDay, number>();
  for (const t of txns) {
    // (The food shop is left out: "Thursday is your biggest day" because that is when they shop for food tells them nothing. So are
    // fuel and fares: the day they fill the car up is how they get about, not a habit.)
    if (t.date < start || t.date > end || subKindOf(t) === 'groceries' || subKindOf(t) === 'fuel' || (t.category === 'Transport' && topicOf(t) === null)) continue;
    const e = spendEffect(t, ids);
    if (e !== 0) byDay.set(t.date, (byDay.get(t.date) ?? 0) + e);
  }
  // weeks[w][d - 1]: what went on everyday spending on weekday d (1 Monday to 7 Sunday) of week w, never below nothing.
  const weeks = Array.from({ length: BIG_DAY_WEEKS }, (_, w) => Array.from({ length: 7 }, (_, d) => Math.max(0, byDay.get(addDays(start, w * 7 + d)) ?? 0)));
  const usualOn = Array.from({ length: 7 }, (_, d) => middle(weeks.map((w) => w[d])));
  const gapMin = NOTICE_THRESHOLDS.gap_min[o.currency];

  const order = usualOn.map((v, d) => ({ v, d })).sort((a, b) => b.v - a.v || a.d - b.d);
  const top = order[0];
  const others = mean(usualOn.filter((_, d) => d !== top.d));
  const weeksHigh = weeks.filter((w) => w[top.d] > mean(w.filter((_, d) => d !== top.d))).length;
  if (others > 0 && top.v >= BIG_DAY_RATIO * others && top.v - others >= gapMin && top.v >= 1.25 * order[1].v && weeksHigh >= BIG_DAY_WEEKS_HIGH) {
    const high = whole(top.v); const usual = whole(others);
    if (usual > 0) return [{ kind: 'big_day', key: `big_day:${top.d + 1}`, day: (top.d + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7, high, usual, weight: (high - usual) * 52 }];
  }
  const weekend = mean([usualOn[5], usualOn[6]]);
  const weekday = mean(usualOn.slice(0, 5));
  if (weekday > 0 && weekend >= BIG_DAY_RATIO * weekday && weekend - weekday >= gapMin && Math.min(usualOn[5], usualOn[6]) >= 1.4 * weekday) {
    const high = whole(weekend); const usual = whole(weekday);
    if (usual > 0) return [{ kind: 'big_day', key: 'big_day:weekend', day: 'weekend', high, usual, weight: (high - usual) * 104 }];
  }
  return [];
}

// ---- the week after payday -----------------------------------------------------------------------------------------------------------

const PAY_KINDS = new Set(['salary', 'wages', 'benefit', 'allowance', 'student_loan']);

function afterPay(a: Analysis, ids: ReadonlySet<string>, o: { asOf: IsoDay; currency: CurrencyCode }): Notice[] {
  const stream = a.incomes
    .filter((s) => s.counted && s.status !== 'excluded' && PAY_KINDS.has(s.kind) && (s.cadence === 'monthly' || s.cadence === 'four_weekly'))
    .sort((x, y) => y.typicalAmount - x.typicalAmount || x.id.localeCompare(y.id))[0];
  if (!stream) return [];
  const payIds = new Set(stream.txnIds);
  const payDays = [...new Set(a.txns.filter((t) => payIds.has(t.id) && t.amount > 0 && t.date <= o.asOf).map((t) => t.date))].sort();
  // Whole pay months only: from one pay day to the day before the next.
  const cycles: { from: IsoDay; len: number }[] = [];
  for (let i = 0; i + 1 < payDays.length; i++) {
    const len = diffDays(payDays[i], payDays[i + 1]);
    if (len >= 21 && len <= 40) cycles.push({ from: payDays[i], len });
  }
  const last = cycles.slice(-3);
  if (last.length < 2) return [];
  const spent = (from: IsoDay, to: IsoDay): number => {
    let s = 0;
    for (const t of a.txns) if (t.date >= from && t.date <= to) s += spendEffect(t, ids);
    return Math.max(0, s);
  };
  const firsts: number[] = []; const usuals: number[] = [];
  for (const c of last) {
    const first = spent(c.from, addDays(c.from, 6));
    const usual = (spent(addDays(c.from, 7), addDays(c.from, c.len - 1)) / (c.len - 7)) * 7;
    if (usual <= 0 || first < AFTER_PAY_RATIO * usual) return [];
    firsts.push(first); usuals.push(usual);
  }
  const firstWeek = whole(mean(firsts)); const usualWeek = whole(mean(usuals));
  if (usualWeek <= 0 || firstWeek - usualWeek < 2 * NOTICE_THRESHOLDS.gap_min[o.currency]) return [];
  return [{ kind: 'after_pay', key: 'after_pay', firstWeek, usualWeek, weight: (firstWeek - usualWeek) * 12 }];
}

// ---- three months running ------------------------------------------------------------------------------------------------------------

/** The account a payment is on, as one key (a second bank or a card linked later has its own history, shorter than the first one's). */
const sourceOf = (t: Txn): string => `${t.bankId ?? ''}|${t.account ?? ''}`;

function threeMonths(allPays: readonly Pay[], txns: readonly Txn[], o: { asOf: IsoDay; currency: CurrencyCode }): Notice[] {
  const m1 = prevMonthStart(o.asOf); const m2 = prevMonthStart(m1); const m3 = prevMonthStart(m2);
  const m4 = prevMonthStart(m3); const m5 = prevMonthStart(m4); const m6 = prevMonthStart(m5);
  // FAIL-SAFE: only accounts whose payments were already being read before the first of the three months. A card linked half way
  // through would otherwise read as spending that went up.
  const firstSeen = new Map<string, IsoDay>();
  for (const t of txns) { const k = sourceOf(t); const d = firstSeen.get(k); if (d === undefined || t.date < d) firstSeen.set(k, t.date); }
  // (And from before the three months BEFORE those: the rise or fall is also set against them, below.)
  const pays = allPays.filter((p) => (firstSeen.get(sourceOf(p.t)) as IsoDay) < m6);
  if (pays.length === 0) return [];
  const ends: [IsoDay, IsoDay][] = [[m3, addDays(m2, -1)], [m2, addDays(m1, -1)], [m1, addDays(monthStartOf(o.asOf), -1)]];
  const min = NOTICE_THRESHOLDS.creep_min[o.currency];
  const out: Notice[] = [];
  for (const topic of NOTICE_TOPICS) {
    const of = pays.filter((p) => p.topic === topic);
    // FAIL-SAFE (sample people, 5 Dec 2026: three months in a row happen by chance about one time in three, and a month with five
    // Saturdays is bigger than one with four): the last month must also be the highest (the lowest) of the last six, by a clear step.
    const earlier = ([[m6, m5], [m5, m4], [m4, m3]] as const).map(([from, next]) => of.filter((p) => p.day >= from && p.day < next).reduce((s, p) => s + p.amount, 0));
    const [a, b, c] = ends.map(([from, to]) => of.filter((p) => p.day >= from && p.day <= to).reduce((s, p) => s + p.amount, 0));
    const months = ends.map(([from], i) => ({ month: Number(from.slice(5, 7)), total: whole([a, b, c][i]) })) as [MonthTotal, MonthTotal, MonthTotal];
    const up = a >= min / 2 && b >= a * CREEP_STEP_RATIO && c >= b * CREEP_STEP_RATIO && c >= a * CREEP_TOTAL_RATIO && c - a >= min;
    // (Down to nothing is not said: a card they stopped using here looks the same as a habit they dropped.)
    const down = c > 0 && a >= min && b <= a / CREEP_STEP_RATIO && c <= b / CREEP_STEP_RATIO && c <= a / CREEP_TOTAL_RATIO && a - c >= min;
    // (The rounded figures must still read as a rise or a fall: "£20, £20, £29" is not three months running.)
    const strict = months[0].total !== months[1].total && months[1].total !== months[2].total;
    const highest = c >= Math.max(...earlier) * CREEP_STEP_RATIO;
    // (A month with nothing on it is not one to be lower than: they had not started, or the card was not in use.)
    const had = earlier.filter((x) => x > 0);
    const lowest = had.length === 0 || c <= Math.min(...had) / CREEP_STEP_RATIO;
    if (up && strict && highest) out.push({ kind: 'creeping', key: `creeping:${topic}`, subject: { id: topic }, months, weight: (c - a) * 12 });
    else if (down && strict && lowest) out.push({ kind: 'easing', key: `easing:${topic}`, subject: { id: topic }, months, weight: (a - c) * 12 });
  }
  return out;
}

// ---- bank charges ---------------------------------------------------------------------------------------------------------------------

const CHARGE_WORDS: [ChargeType, RegExp][] = [
  ['overdraft', /\b(?:arranged |unarranged |unauthori[sz]ed )?overdraft (?:fees?|interest|charges?|usage)\b|\bod (?:interest|fee)\b|\bdebit interest\b|\binterest (?:charged|charge)\b/i],
  ['unpaid', /\b(?:unpaid|returned|bounced) (?:item|transaction|direct debit|dd|standing order|cheque)s?(?: fees?| charges?)?\b|\blate (?:payment )?(?:fees?|charges?)\b/i],
  ['abroad', /\bnon[- ]?(?:sterling|gbp)(?: transaction| trans| purchase| cash)? (?:fees?|charges?)\b|\bforeign (?:currency |exchange |transaction |usage )?(?:fees?|charges?)\b|\bfx fees?\b|\binternational (?:transaction )?fees?\b|\bcash advance fees?\b/i],
  ['account', /\b(?:monthly )?account (?:fees?|charges?)\b|\b(?:account )?maintenance fees?\b/i],
];

/** The kind of bank charge a payment out is, or null. FAIL-SAFE: only the bank's own plain words for a fee or interest. */
export function chargeTypeOf(t: Txn): ChargeType | null {
  // (A card payment the bank itself called one is a purchase; a 'card' filled in for want of anything else, Txn.cardProven false, may be a fee.)
  if (t.amount >= 0 || (t.type === 'card' && t.cardProven !== false) || t.type === 'transfer_own') return null;
  const text = `${t.description ?? ''} ${t.counterparty ?? ''}`;
  return CHARGE_WORDS.find(([, re]) => re.test(text))?.[0] ?? null;
}

function charges(txns: readonly Txn[], o: { last: IsoDay; covered: number; currency: CurrencyCode }): Notice[] {
  const days = Math.min(CHARGES_WINDOW_DAYS, o.covered);
  if (days < 28) return [];
  const from = addDays(o.last, -(days - 1));
  const byType = new Map<ChargeType, number>();
  let total = 0; let count = 0;
  for (const t of txns) {
    if (t.date < from || t.date > o.last) continue;
    const type = chargeTypeOf(t);
    if (!type) continue;
    total -= t.amount; count += 1;
    byType.set(type, (byType.get(type) ?? 0) - t.amount);
  }
  if (count < 2 || total < NOTICE_THRESHOLDS.charges_min[o.currency]) return [];
  const top = [...byType.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return [{ kind: 'charges', key: 'charges', total, count, days, ...(top[1] >= total * MOSTLY_SHARE ? { mostly: top[0] } : {}), weight: Math.round((total / days) * 365) }];
}

/** Every everyday card payment (bills, transfers and unproven card payments are not ones, engine/habits.ts isHabitPayment). */
function paysOf(a: Analysis, ids: ReadonlySet<string>): Pay[] {
  return a.txns.filter((t) => isHabitPayment(t, ids)).map((t) => ({ t, amount: -t.amount, day: t.date, topic: topicOf(t), shopKey: shopKeyOf(t) }));
}

/** What went on one kind of spending from `from` to `to` (both days counted): the total and how many payments. */
export function topicSpent(a: Analysis, topic: NoticeTopic, from: IsoDay, to: IsoDay): { total: Pence; times: number } {
  const list = paysOf(a, obligationTxnIds(a)).filter((p) => p.topic === topic && p.day >= from && p.day <= to);
  return { total: list.reduce((s, p) => s + p.amount, 0), times: list.length };
}

// ---- a price that went up ------------------------------------------------------------------------------------------------------------

/** A price rise is said for this many days after the first payment at the new price. */
export const PRICE_UP_WINDOW_DAYS = 120;

/**
 * A monthly subscription or bill whose price went up. FAIL-SAFE: only a company Stash knows by name (never a person, so a rent paid to
 * a landlord is never named), only when the old price was paid at least twice and the NEW price at least twice (one odd month is not
 * a new price; the engine asks about that one), and a rise of 3% to 100%.
 */
function priceRises(a: Analysis, o: { last: IsoDay; currency: CurrencyCode }): Notice[] {
  const out: Notice[] = [];
  const byId = new Map(a.txns.map((t) => [t.id, t]));
  for (const ob of a.obligations) {
    if (ob.status === 'excluded' || ob.cadence !== 'monthly' || (ob.kind !== 'subscription' && ob.kind !== 'bill')) continue;
    if (!lookupMerchant(ob.key) && !lookupMerchant(ob.label)) continue;
    const pays = ob.txnIds.map((id) => byId.get(id)).filter((t): t is Txn => !!t && t.amount < 0 && t.date <= o.last).sort((x, y) => x.date.localeCompare(y.date));
    const amounts = pays.map((t) => -t.amount);
    const n = amounts.length;
    if (n < 4) continue;
    const to = amounts[n - 1];
    let i = n - 1;
    while (i > 0 && amounts[i - 1] === to) i -= 1;
    if (n - i < 2 || i < 2) continue;
    const from = amounts[i - 1];
    if (amounts[i - 2] !== from || to - from < NOTICE_THRESHOLDS.price_min[o.currency] || to < from * 1.03 || to > from * 2) continue;
    if (diffDays(pays[i].date, o.last) > PRICE_UP_WINDOW_DAYS) continue;
    out.push({ kind: 'price_up', key: `price_up:${ob.key}`, name: ob.label, from, to, month: Number(pays[i].date.slice(5, 7)), yearly: (to - from) * 12, weight: (to - from) * 12 });
  }
  return out;
}

/** What went on one shop (its key, prices/book.ts) from `from` to `to`: the total and how many payments. */
export function shopSpent(a: Analysis, shopKey: string, from: IsoDay, to: IsoDay): { total: Pence; times: number } {
  const list = paysOf(a, obligationTxnIds(a)).filter((p) => p.shopKey === shopKey && p.day >= from && p.day <= to);
  return { total: list.reduce((s, p) => s + p.amount, 0), times: list.length };
}

/** Every shop paid at from `from` to `to` (its key, prices/book.ts) with how many everyday payments. */
export function shopsPaid(a: Analysis, from: IsoDay, to: IsoDay): Map<string, number> {
  const out = new Map<string, number>();
  for (const p of paysOf(a, obligationTxnIds(a))) if (p.shopKey && p.day >= from && p.day <= to) out.set(p.shopKey, (out.get(p.shopKey) ?? 0) + 1);
  return out;
}

/** The days from `from` to `to` (both counted) with an everyday card payment on them. */
export function spendDays(a: Analysis, from: IsoDay, to: IsoDay): Set<IsoDay> {
  return new Set(paysOf(a, obligationTxnIds(a)).filter((p) => p.day >= from && p.day <= to).map((p) => p.day));
}

/** The first day any payment is known from (nothing before it can be counted), or null with no payments. */
export function firstDayOf(a: Analysis): IsoDay | null {
  return a.txns.length === 0 ? null : a.txns.reduce((d, t) => (t.date < d ? t.date : d), a.txns[0].date);
}

/**
 * A habit is "due this week" only when it comes round every two weeks or less often: one that happens every week (or three times a
 * month) is due nearly every week, which is not news on a Monday.
 */
const DUE_EVERY: ReadonlySet<Every> = new Set<Every>(['fortnightly', 'three_weekly', 'monthly']);
/** Its usual visit must cost at least this many times a meal out's least (NOTICE_THRESHOLDS.meal_min) to be worth a line: £20. */
export const DUE_MIN_MEALS = 2;

/**
 * The habit that usually comes round between `from` and `to` (a week, Monday to Sunday): a rhythm Stash is SURE of, every two weeks or
 * less often, costing enough to matter to the week, whose next visit (the last one plus its usual gap) falls in those days. The
 * costliest when there are several; null when none.
 * FAIL-SAFE: a habit already running late (its next visit was due before the week) is not said: it may have stopped, and a habit due
 * last Sunday would otherwise be "this week's" two Mondays running. (Sample people, 6 Dec 2026: "a week you spend at Superdrug,
 * around £8" and the same habit on back-to-back Mondays.)
 */
export function habitDueIn(notices: readonly Notice[], from: IsoDay, to: IsoDay, currency: CurrencyCode): Extract<Notice, { kind: 'rhythm' }> | null {
  const min = NOTICE_THRESHOLDS.meal_min[currency] * DUE_MIN_MEALS;
  for (const n of notices) {
    if (n.kind !== 'rhythm' || n.unsure || !DUE_EVERY.has(n.every) || n.typical < min) continue;
    const next = addDays(n.lastDay, n.stepDays);
    if (next >= from && next <= to) return n;
  }
  return null;
}

/** What a notice is about, as one word a person can switch off ("stop telling me about coffee"): a kind of spending, a shop, or the notice's own kind. */
export function noticeSubject(n: Notice): string {
  return n.kind === 'rhythm' || n.kind === 'small' || n.kind === 'creeping' || n.kind === 'easing' ? n.subject.id : n.kind;
}

// ---- all of them ---------------------------------------------------------------------------------------------------------------------

/**
 * Everything Stash notices in this person's payments as of `a.asOf`, the costliest first (the same input always gives the same
 * order). Today's own payments are left out of every count (the day is not over). One subject gets one notice: small payments at a
 * shop are said as that, not as a rhythm too. A rhythm marked `unsure` is one to ASK about, never to say as a fact.
 */
export function detectNotices(a: Analysis, currency: CurrencyCode): Notice[] {
  const txns = a.txns;
  if (txns.length === 0) return [];
  const first = txns.reduce((d, t) => (t.date < d ? t.date : d), txns[0].date);
  const last = addDays(a.asOf, -1);
  const covered = diffDays(first, a.asOf);
  if (covered < 28) return [];
  const ids = obligationTxnIds(a);
  const pays = paysOf(a, ids).filter((p) => p.day <= last);
  const o = { last, covered, currency };

  const small = smalls(pays, o);
  const smallSubjects = new Set(small.map((n) => (n.kind === 'small' ? n.subject.id : '')));
  const rhythm = covered >= RHYTHM_MIN_HISTORY_DAYS ? rhythms(pays, o).filter((n) => n.kind !== 'rhythm' || !smallSubjects.has(n.subject.id)) : [];
  const all = [
    ...rhythm, ...small,
    ...bigDay(txns, ids, { asOf: a.asOf, first, currency }),
    ...afterPay(a, ids, { asOf: a.asOf, currency }),
    ...threeMonths(pays, txns, { asOf: a.asOf, currency }),
    ...charges(txns, o),
    ...priceRises(a, o),
  ];
  return all.sort((x, y) => y.weight - x.weight || x.key.localeCompare(y.key));
}

// ---- which one to say ----------------------------------------------------------------------------------------------------------------

/** A notice already told is not told again (by itself) for this many days. */
export const NOTICE_REPEAT_DAYS = 56;
/** How many told notices are remembered. */
export const NOTICED_KEEP = 40;

export interface Told { key: string; day: IsoDay }

/** The notices not told in the last NOTICE_REPEAT_DAYS, in their order. */
export function freshNotices(notices: readonly Notice[], told: readonly Told[], today: IsoDay): Notice[] {
  const recent = new Set(told.filter((t) => diffDays(t.day, today) < NOTICE_REPEAT_DAYS).map((t) => t.key));
  return notices.filter((n) => !recent.has(n.key));
}

/**
 * The one to say next: the costliest that is fresh, but not the same kind as the last one told when another kind is waiting (three
 * rhythms in three weeks would read as a list, not as someone paying attention).
 */
export function pickNotice(notices: readonly Notice[], told: readonly Told[], today: IsoDay): Notice | null {
  const fresh = freshNotices(notices, told, today);
  if (fresh.length === 0) return null;
  const lastKey = [...told].sort((a, b) => a.day.localeCompare(b.day)).pop()?.key;
  const lastKind = lastKey?.split(':')[0];
  return fresh.find((n) => n.key.split(':')[0] !== lastKind) ?? fresh[0];
}

/** `told` with these notices added as told on `day` (one entry a key, the newest NOTICED_KEEP kept). */
export function markTold(told: readonly Told[] | undefined, notices: readonly Notice[], day: IsoDay): Told[] {
  const keys = new Set(notices.map((n) => n.key));
  return [...(told ?? []).filter((t) => !keys.has(t.key)), ...notices.map((n) => ({ key: n.key, day }))].slice(-NOTICED_KEEP);
}

/** Every amount a notice's words carry, in minor units (for a reply model's number check, brain/openChat.ts). */
export function noticeAmounts(n: Notice): Pence[] {
  switch (n.kind) {
    case 'rhythm': return [n.typical, n.monthly, n.yearly];
    case 'small': return [n.total, n.yearly];
    case 'big_day': return [n.high, n.usual];
    case 'after_pay': return [n.firstWeek, n.usualWeek];
    case 'creeping': case 'easing': return [...n.months.map((m) => m.total), Math.abs(n.months[2].total - n.months[0].total)];
    case 'charges': return [n.total];
    case 'price_up': return [n.from, n.to, n.yearly];
  }
}

/** Every count a notice's words carry ("14 payments", "4 charges"). */
export function noticeCounts(n: Notice): number[] {
  if (n.kind === 'small') return [n.count, SMALL_WINDOW_DAYS];
  if (n.kind === 'charges') return [n.count, 3, Math.floor(n.days / 7)];
  if (n.kind === 'rhythm') return [2, 3];
  if (n.kind === 'creeping' || n.kind === 'easing') return [3];
  return [];
}
