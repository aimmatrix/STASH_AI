// The repeat-shop detector (task 10.2): which everyday shops a person goes back to on a rhythm ("about £15 at Tesco every
// other week"), and whether such a habit matters to this week's plan.
//
// Ported from supabase/functions/_shared/atlasCheckinDetect.ts at 1b789c56 (`detectAtlasCheckins`, `habitCadence`,
// `cadenceForMedianGap`, `amountsWithinBand`), with the subscription veto it borrows from
// supabase/functions/_shared/subscriptionDetection.ts at 1b789c56 (`gapsInDays`, `hasStableCadence`, `amountsAreStable`, the
// keyword and membership patterns). Changes from the app:
//  - it reads the assistant's own Txn (minor units, 'YYYY-MM-DD' days), keyed by the price book's shop key (prices/book.ts
//    shopKeyOf), so a habit and a basket at the same shop share one key;
//  - only everyday card payments count: a payment the engine set aside as a bill or a subscription (obligation txn ids), a merchant
//    the library marks as a bill, subscription, rent, debt or savings, own-account moves and savings are never a habit;
//  - the floor for the mean visit is per currency (HABIT_THRESHOLDS, the money.ts THRESHOLDS pattern), never a bare 8;
//  - the cadence names are the assistant's ('fortnightly', not 'biweekly').
//
// Pure and deterministic: no clock read, no I/O. A habit is only ever a reason to ASK (brain/basketAsk.ts). It never becomes a bill,
// never sets anything aside and never changes a figure: nothing in the engine reads this file to make the week or the day.
import type { CurrencyCode, IsoDay, Pence, Txn, WeekPlan, DayState } from '../types';
import { addDays, diffDays } from '../clock';
import { lookupMerchant } from '../fixtures/merchants';
import { shopKeyOf, shopLabel } from '../prices/book';

// ---- tunables (the app's values) ------------------------------------------------------------------------------------------------

/** How far back a habit is read. */
export const HABIT_WINDOW_DAYS = 90;
/** A habit needs at least this many visits inside the window. */
export const HABIT_MIN_VISITS = 4;
/** Every visit within this share of the mean visit. */
export const HABIT_AMOUNT_TOLERANCE = 0.25;
/** The median absolute deviation of the gaps must stay within this share of the median gap ("every other week" is 12 to 16 days). */
export const HABIT_CADENCE_MAD_RATIO = 0.5;

/**
 * Per-currency money cut-offs for habits, in minor units (the money.ts THRESHOLDS pattern: a naira is about 1/2,000 of a pound).
 *  - mean_min: the smallest mean visit worth a question (the app's 8 major units);
 *  - fixed_abs: a "fixed price" spread for a membership or a direct-debit-like charge (the app's 1 unit), and fixed_abs_shop the tighter
 *    one for an everyday shop's own membership signature (the app's 0.5 unit).
 * OWNER QUESTION: confirm the naira values.
 */
export const HABIT_THRESHOLDS: Record<'mean_min' | 'fixed_abs' | 'fixed_abs_shop', Record<CurrencyCode, Pence>> = {
  mean_min: { GBP: 800, NGN: 1_600_000, USD: 1000, CAD: 1400 },
  fixed_abs: { GBP: 100, NGN: 200_000, USD: 100, CAD: 200 },
  fixed_abs_shop: { GBP: 50, NGN: 100_000, USD: 50, CAD: 100 },
};

export type HabitCadence = 'weekly' | 'fortnightly' | 'monthly';

export interface Habit {
  /** The price book's shop key ('TESCO'). */
  shopKey: string;
  /** How it reads in a message ('Tesco'). */
  shop: string;
  cadence: HabitCadence;
  visits: number;
  /** The mean visit, rounded to the minor unit. */
  meanMinor: Pence;
  /** The app's ranking figure: mean x visits seen per month across the 90-day window (conservative for a short history). */
  monthlyMinor: Pence;
  /** What the habit costs in a week at its own rhythm: weekly = the mean, fortnightly = half, monthly = mean x 12 / 52. */
  weeklyMinor: Pence;
  /** The day of the latest visit. */
  lastDay: IsoDay;
  /** The visits, oldest first. */
  txnIds: string[];
}

// ---- small helpers (ported) -------------------------------------------------------------------------------------------------------

/** The app's median: the upper middle of an even list (kept so the ported boundaries hold). */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** Day gaps between consecutive visits, oldest to newest. */
export function gapsInDays(days: IsoDay[]): number[] {
  const sorted = [...days].sort();
  return sorted.slice(1).map((d, i) => diffDays(sorted[i], d));
}

/** A median gap onto a habit rhythm, or null when it fits none (no "monthly" fallback: 3 or 21 days is no habit). */
export function cadenceForMedianGap(medianGap: number): HabitCadence | null {
  if (medianGap >= 5 && medianGap <= 9) return 'weekly';
  if (medianGap >= 12 && medianGap <= 18) return 'fortnightly';
  if (medianGap >= 25 && medianGap <= 40) return 'monthly';
  return null;
}

/** The habit rhythm of a set of visit days, or null when it is too erratic or fits no band. */
export function habitCadence(days: IsoDay[]): HabitCadence | null {
  if (days.length < 2) return null;
  const gaps = gapsInDays(days);
  const med = median(gaps);
  const cadence = cadenceForMedianGap(med);
  if (cadence === null) return null;
  const mad = median(gaps.map((g) => Math.abs(g - med)));
  if (mad > med * HABIT_CADENCE_MAD_RATIO) return null;
  return cadence;
}

/** Every amount within ±tolerance of the mean. */
export function amountsWithinBand(amounts: number[], tolerance: number): boolean {
  if (amounts.length === 0) return false;
  const mags = amounts.map((a) => Math.abs(a));
  const mean = mags.reduce((s, a) => s + a, 0) / mags.length;
  if (mean <= 0) return false;
  return mags.every((a) => Math.abs(a - mean) <= mean * tolerance);
}

// ---- the subscription veto (ported from subscriptionDetection.ts) ----------------------------------------------------------------

const SUBSCRIPTION_KEYWORDS =
  /\b(netflix|spotify|disney|prime video|amazon prime|icloud|apple\.com\/bill|youtube|now tv|sky|adobe|canva|microsoft|google storage|google one|patreon|gym|o2|vodafone|ee|three|insurance|broadband|subscription|membership|chatgpt|openai|dropbox|audible|1password|lastpass|grammarly|amazon music)\b/i;
const DISCRETIONARY_MERCHANTS =
  /\b(deliveroo|uber\s*eats|just\s*eat|justeat|doordash|grubhub|bolt\s*food|mcdonald'?s?|kfc|burger\s*king|five\s*guys|greggs|nando'?s?|domino'?s?|pizza\s*hut|papa\s*john'?s?|wagamama|starbucks|costa|pret|caffe|cafe|coffee|restaurant|takeaway|kebab|chippy|uber|bolt|lyft|free\s*now|addison\s*lee|tesco|sainsbury'?s?|asda|aldi|lidl|morrisons|waitrose|co-?op|iceland|m&s|marks\s*&?\s*spencer|amazon|ebay|etsy|argos|primark|zara|asos|shein|temu|vinted)\b/i;
const MEMBERSHIP_TOKENS =
  /\b(plus|premium|one|pass|club(?:card)?|prime|member(?:ship)?|unlimited|delivery\s*(?:plan|pass|saver)|gold|pro|max|rewards?\s*plus)\b/i;

function cadenceForGap(gap: number): boolean {
  return (gap >= 6 && gap <= 8) || (gap >= 13 && gap <= 15) || (gap >= 26 && gap <= 35) || (gap >= 350 && gap <= 380);
}

/** Dates that look like an automated billing schedule (every gap within 15% of the median, 1 to 10 days). */
function hasStableCadence(days: IsoDay[]): boolean {
  if (days.length < 2) return false;
  const gaps = gapsInDays(days);
  if (gaps.length === 1) return cadenceForGap(gaps[0]);
  const med = median(gaps);
  if (!cadenceForGap(med)) return false;
  const tolerance = Math.min(10, Math.max(1, med * 0.15));
  return gaps.every((g) => Math.abs(g - med) <= tolerance);
}

/** Amounts that look like a fixed price: the spread within `pct` of the mean, or `abs` minor units, whichever is larger. */
function amountsAreStable(amounts: number[], pct: number, abs: number): boolean {
  if (amounts.length === 0) return false;
  const mags = amounts.map((a) => Math.abs(a));
  const avg = mags.reduce((s, a) => s + a, 0) / mags.length;
  return Math.max(...mags) - Math.min(...mags) <= Math.max(abs, avg * pct);
}

/**
 * True when the charges look like a subscription, not a habit. FAIL-SAFE (a bank description): a doubt counts as a subscription,
 * so Stash asks about nothing rather than asking someone to list their Netflix bill. Known subscription words always veto; an
 * everyday brand vetoes only on a membership's exact signature (near-identical amounts on a clean billing cycle, or a membership
 * word in the name); anything else vetoes on stable amounts (10% / one unit) on a clean cycle.
 */
export function looksLikeSubscription(names: string[], amounts: number[], days: IsoDay[], currency: CurrencyCode): boolean {
  if (names.some((n) => SUBSCRIPTION_KEYWORDS.test(n))) return true;
  const everyday = names.some((n) => DISCRETIONARY_MERCHANTS.test(n));
  if (everyday) {
    if (names.some((n) => DISCRETIONARY_MERCHANTS.test(n) && MEMBERSHIP_TOKENS.test(n))) return true;
    return amountsAreStable(amounts, 0.01, HABIT_THRESHOLDS.fixed_abs_shop[currency]) && hasStableCadence(days);
  }
  return amountsAreStable(amounts, 0.1, HABIT_THRESHOLDS.fixed_abs[currency]) && hasStableCadence(days);
}

// ---- detection ------------------------------------------------------------------------------------------------------------------

export interface DetectHabitsInput {
  txns: readonly Txn[];
  asOf: IsoDay;
  currency: CurrencyCode;
  /** Payments the engine set aside as bills or subscriptions (engine/analyse.ts obligationTxnIds): never a habit. */
  obligationTxnIds?: ReadonlySet<string>;
  /** Shop keys never to return (the person said "stop asking about Tesco"). */
  excludeShopKeys?: ReadonlySet<string>;
}

/**
 * An everyday payment that may be part of a shop habit: a card payment out (a pending one too: it is spending), not a bill or a
 * subscription, not savings or an own-account move, at a merchant the library does not mark as a bill, subscription, rent, debt,
 * pay or savings. FAIL-SAFE (a bank description): anything else is left out, so the worst case is one habit not found (one
 * question not asked), never a bill or a transfer asked about as shopping.
 */
export function isHabitPayment(t: Txn, obligationIds: ReadonlySet<string>): boolean {
  // An unproven card payment (Mono's plain debit, Txn.cardProven false) may be a transfer to a person: never a shop habit.
  if (t.amount >= 0 || t.type !== 'card' || t.cardProven === false) return false;
  if (obligationIds.has(t.id)) return false;
  if (t.category === 'Savings' || t.category === 'Bills' || t.category === 'Housing' || t.category === 'Subscriptions') return false;
  const info = lookupMerchant(t.counterparty?.trim() || t.description);
  if (info?.kind !== undefined) return false;
  return true;
}

interface Bucket { amounts: number[]; days: IsoDay[]; ids: string[]; names: string[] }

/**
 * Every repeat-shop habit in the last HABIT_WINDOW_DAYS, best first: at least HABIT_MIN_VISITS visits, a weekly / fortnightly /
 * monthly rhythm from the median gap, every visit within 25% of the mean, a mean at or above the currency's floor, and not a
 * subscription. Ranked by monthly cost, then visits, then shop key (the same input always gives the same order).
 */
export function detectHabits(i: DetectHabitsInput): Habit[] {
  const from = addDays(i.asOf, -HABIT_WINDOW_DAYS);
  const obligationIds = i.obligationTxnIds ?? new Set<string>();
  const buckets = new Map<string, Bucket>();
  for (const t of i.txns) {
    if (t.date < from || t.date > i.asOf) continue;
    if (!isHabitPayment(t, obligationIds)) continue;
    const key = shopKeyOf(t);
    if (!key) continue;
    const b = buckets.get(key);
    const name = (t.counterparty?.trim() || t.description || '').trim();
    if (b) { b.amounts.push(-t.amount); b.days.push(t.date); b.ids.push(t.id); b.names.push(name); }
    else buckets.set(key, { amounts: [-t.amount], days: [t.date], ids: [t.id], names: [name] });
  }

  const out: Habit[] = [];
  for (const [shopKey, b] of buckets) {
    if (i.excludeShopKeys?.has(shopKey)) continue;
    const visits = b.amounts.length;
    if (visits < HABIT_MIN_VISITS) continue;
    const cadence = habitCadence(b.days);
    if (cadence === null) continue;
    if (!amountsWithinBand(b.amounts, HABIT_AMOUNT_TOLERANCE)) continue;
    const mean = b.amounts.reduce((s, a) => s + a, 0) / visits;
    if (mean < HABIT_THRESHOLDS.mean_min[i.currency]) continue;
    if (looksLikeSubscription([shopKey, ...new Set(b.names.filter(Boolean))], b.amounts, b.days, i.currency)) continue;
    const meanMinor = Math.round(mean);
    const weekly = cadence === 'weekly' ? mean : cadence === 'fortnightly' ? mean / 2 : (mean * 12) / 52;
    const order = b.days.map((d, n) => ({ d, id: b.ids[n] })).sort((x, y) => x.d.localeCompare(y.d) || x.id.localeCompare(y.id));
    out.push({
      shopKey,
      shop: shopLabel(shopKey),
      cadence,
      visits,
      meanMinor,
      monthlyMinor: Math.round(mean * (visits / (HABIT_WINDOW_DAYS / 30))),
      weeklyMinor: Math.round(weekly),
      lastDay: order[order.length - 1].d,
      txnIds: order.map((o) => o.id),
    });
  }
  out.sort((a, b) => b.monthlyMinor - a.monthlyMinor || b.visits - a.visits || a.shopKey.localeCompare(b.shopKey));
  return out;
}

// ---- does it matter -------------------------------------------------------------------------------------------------------------

/** A habit matters when it costs at least this share of the weekly figure in a week. */
export const HABIT_SHARE_MIN = 0.1;

export type HabitMatter = 'share' | 'day_over' | 'week_tight' | 'week_over' | 'category_over';

export interface HabitMattersInput {
  habit: Habit;
  /** The new payment at the habit's shop. */
  visit: Txn;
  plan: WeekPlan;
  day: DayState;
  today: IsoDay;
  /**
   * CATEGORY_OVER_HOOK: true when the habit's category is over its own weekly target in the person's category plan. Run 8, question
   * 155: passed by the basket question's caller (brain/events.ts, brain/planTurn.ts categoryOverTargetFor) when a plan is in use.
   */
  categoryOverTarget?: boolean;
}

/**
 * Whether a habit is "hurting the budget or plan", and why: the first that holds of
 *  - 'share': its weekly cost is at least HABIT_SHARE_MIN of the weekly figure (a week of nothing never counts here);
 *  - 'day_over': the visit is today and today is over;
 *  - 'week_over': the week is over;
 *  - 'week_tight': the week is tight (the budget is under 60% of their usual week);
 *  - 'category_over': its category is over its target (Phase 12).
 * Null when none holds: then no basket question is asked.
 */
export function habitMatters(i: HabitMattersInput): HabitMatter | null {
  if (i.plan.budget > 0 && i.habit.weeklyMinor >= HABIT_SHARE_MIN * i.plan.budget) return 'share';
  if (i.visit.date === i.today && i.day.overToday) return 'day_over';
  if (i.day.overWeek) return 'week_over';
  if (i.plan.tight) return 'week_tight';
  if (i.categoryOverTarget === true) return 'category_over';
  return null;
}
