// "I owe Jay £20" (run 8 task 17.3, owner question 145; OWE_ENABLED=1 only, brain/oweTurn.ts is the only caller). Pure: today, the
// week's figures and the payments are always passed in. Engine figures only, no model.
//
// THE BEST DAY TO PAY. The money a payment uses is the money of the week it lands in, because the bank payment counts as spending in
// that week, once, like any other payment (engine/filters.ts; the owe record itself never counts). The week's figure already has the
// bills set aside (engine/budget.ts: income less bills, goals and the buffer), and Stash holds no bank balance, so "what is left for
// the week" (DayState.remainingWeek, can be negative) is the figure that says whether a payment fits.
//   - today, when paying leaves this week's money at or above zero: "You can pay Jay £20 today and still have £41 for the week.";
//   - "today" (urgent) always wins: today, and Stash says what it does to the week ("puts you £12 over this week");
//   - "this week" and it does not fit today: any day this week does the same to the week (the figure is smoothed over the week), so
//     Stash says so and offers a day to be reminded: payday when the pay lands later this week ("Friday is payday, so you'll have the
//     money then"; it does NOT say payday removes the overspend), else the last day of the week (on the last day itself: today);
//   - a named day ("by Friday", "tomorrow", "next Friday"): that day. In this week it uses this week's money (fits or says how far
//     over); in a later week that week's whole figure;
//   - "no rush" and it does not fit today: the first later week whose figure holds it (a later week starts with its whole figure);
//     inside that week, payday when the pay lands in it, else its first day (Monday). When no week's figure can hold it (the amount is
//     more than a whole week), payday (else next Monday), saying so.
import type { IncomeStream, IsoDay, OweRecord, Pence, Txn, WeekPlan, DayState } from '../types';
import { addDays, diffDays } from '../clock';
import { occurrencesBetween } from './week';
import { bankName } from './questions';
import { businessName, nameAgreement, payerShape } from './splitMatch';

/** At most this many open records a person (task 17.3: "Limits: 10 open"). */
export const OWE_MAX_OPEN = 10;
/** Payday is looked for this far ahead. */
export const PAYDAY_HORIZON_DAYS = 42;
/** A bank payment out is matched to a record for this long after the record was made. */
export const OWE_MATCH_DAYS = 60;

export type OweNeed = NonNullable<OweRecord['need']>;

export type PayDayChoice =
  /** Fits today: `left` is this week's money after paying. */
  | { kind: 'today_fits'; day: IsoDay; left: Pence; /** set for "no rush" only: the line says so (16 Nov 2026) */ need?: 'no_rush' }
  /** Today anyway (urgent, or "this week" with no better day): `over` is how far over this week it puts them (> 0). */
  | { kind: 'today_over'; day: IsoDay; over: Pence; need: 'today' | 'week' }
  /** "This week", not fitting: `day` is payday later this week (`payday`) or the week's last day; `over` is the same whichever day. */
  | { kind: 'week_over'; day: IsoDay; over: Pence; payday: boolean }
  /** A named day: `left` is that day's week's money after paying (< 0: over by that much); `sameWeek`: the day is in this week. */
  | { kind: 'by'; day: IsoDay; left: Pence; sameWeek: boolean; payday: boolean }
  /**
   * A later day. `over`: how far over this week paying TODAY would put them. `payday`: the day is payday. `big`: the amount is more
   * than a whole week's figure, so no week holds it; the easiest day is still named.
   */
  | { kind: 'later'; day: IsoDay; over: Pence; payday: boolean; big: boolean };

/** What is still owed on a record. */
export function oweLeft(r: Pick<OweRecord, 'amountMinor' | 'paidMinor'>): Pence {
  return Math.max(0, r.amountMinor - Math.max(0, r.paidMinor ?? 0));
}

/** The next day a counted income lands after today (within PAYDAY_HORIZON_DAYS), or undefined. */
export function nextPayday(incomes: readonly IncomeStream[], today: IsoDay): IsoDay | undefined {
  let best: IsoDay | undefined;
  for (const s of incomes) {
    if (!s.counted || !s.nextExpected) continue;
    const [first] = occurrencesBetween({ cadence: s.cadence, nextDue: s.nextExpected, ...(s.dayOfMonth !== undefined ? { dayOfMonth: s.dayOfMonth } : {}),
      ...(s.daysOfMonth ? { daysOfMonth: s.daysOfMonth } : {}) }, addDays(today, 1), addDays(today, PAYDAY_HORIZON_DAYS));
    if (first && (!best || first < best)) best = first;
  }
  return best;
}

/** The best day to pay `amount` (see the top). */
export function bestPayDay(i: {
  amountMinor: Pence; need: OweNeed; today: IsoDay; plan: Pick<WeekPlan, 'weekEnd' | 'budget'>; day: Pick<DayState, 'remainingWeek'>;
  payday: IsoDay | undefined;
  /** need 'day' only: the day named (after today). */
  by?: IsoDay;
}): PayDayChoice {
  const leftToday = i.day.remainingWeek - i.amountMinor;
  const payday = i.payday && i.payday > i.today ? i.payday : undefined;
  if (i.need === 'day' && i.by && i.by > i.today) {
    const sameWeek = i.by <= i.plan.weekEnd;
    return { kind: 'by', day: i.by, left: sameWeek ? leftToday : i.plan.budget - i.amountMinor, sameWeek, payday: i.by === payday };
  }
  if (leftToday >= 0) return { kind: 'today_fits', day: i.today, left: leftToday, ...(i.need === 'no_rush' ? { need: 'no_rush' as const } : {}) };
  const over = -leftToday;
  if (i.need === 'today' || i.need === 'day') return { kind: 'today_over', day: i.today, over, need: 'today' };
  if (i.need === 'week') {
    if (payday && payday <= i.plan.weekEnd) return { kind: 'week_over', day: payday, over, payday: true };
    if (i.today < i.plan.weekEnd) return { kind: 'week_over', day: i.plan.weekEnd, over, payday: false };
    return { kind: 'today_over', day: i.today, over, need: 'week' };
  }
  // No rush: the first later week whose figure holds it (every later week starts with the whole weekly figure).
  const nextWeek = addDays(i.plan.weekEnd, 1);
  const inNextWeek = payday && payday >= nextWeek && payday <= addDays(nextWeek, 6) ? payday : undefined;
  if (i.plan.budget >= i.amountMinor) return { kind: 'later', day: inNextWeek ?? nextWeek, over, payday: !!inNextWeek, big: false };
  return { kind: 'later', day: payday ?? nextWeek, over, payday: !!payday, big: true };
}

/**
 * A bank payment out to someone whose name could be this friend's: person-shaped (splitMatch.ts payerShape), with the first name as a
 * word ('full') or, when `initialOk`, only its initial ('J SMITH'). An initial may prompt a question; it never links silently.
 */
function toThem(t: Txn, name: string, initialOk: boolean): boolean {
  if (t.amount >= 0 || t.type === 'transfer_own' || t.type === 'cash_manual') return false;
  const payee = bankName(t);
  if (payerShape(payee) !== 'person') return false;
  const agree = nameAgreement(payee, name);
  return agree === 'full' || (initialOk && agree === 'initial');
}

/**
 * How far a text part ("I paid Jay £10" on the 11th) and the bank payment it was can be apart. Review round 2 (B1): never before the
 * debt was recorded (at most PART_SLACK_BEFORE_RECORD day before the record's day); up to PART_AFTER_DAYS after the part's day (booking lag).
 */
export const PART_SLACK_BEFORE_RECORD = 1;
export const PART_AFTER_DAYS = 3;

/**
 * Review rounds 1 and 2: a part the person told Stash about ("I paid Jay £10") is the same money as a bank payment out to them for that
 * amount, linked SILENTLY (never asked about) only when sure enough:
 *   - dated from the day before the debt was recorded (never an older, unrelated payment) to PART_AFTER_DAYS after the part's day;
 *   - to a person-shaped name with the friend's FULL first name ('JAY OKAFOR'; an initial alone, 'J SMITH', never links silently: it
 *     can still be asked about, bankPaymentFor);
 *   - the payment NEAREST the part's day (ties: the later one). Called at every tick, so when a nearer payment shows later in the window
 *     the part moves to it, and the one it leaves is free again (it may then be asked about).
 * Returns the link each text part should have now (txn id, or undefined for none), by part index; `held` = payments held by anything
 * other than these parts (checks, bank payments said yes to, other records).
 */
export function textPartLinks(r: OweRecord, txns: readonly Txn[], held: ReadonlySet<string>): Map<number, string | undefined> {
  const out = new Map<number, string | undefined>();
  const taken = new Set(held);
  const from = addDays(r.createdDay, -PART_SLACK_BEFORE_RECORD);
  (r.payments ?? []).forEach((p, i) => {
    if (p.via !== 'text') return;
    const to = addDays(p.day, PART_AFTER_DAYS);
    let best: Txn | undefined;
    let bestGap = Infinity;
    for (const t of txns) {
      if (t.amount !== -p.minor || taken.has(t.id) || t.date < from || t.date > to || !toThem(t, r.name, false)) continue;
      const gap = Math.abs(diffDays(p.day, t.date));
      if (gap < bestGap || (gap === bestGap && best && t.date > best.date)) { best = t; bestGap = gap; }
    }
    if (best) taken.add(best.id);
    out.set(i, best?.id);
  });
  return out;
}

/**
 * A bank payment OUT that looks like paying what is left on this record: exactly that amount, on or after the day the record was made
 * (within OWE_MATCH_DAYS), to a name that could be the friend's (toThem), not one the person said was not it, and not one held already
 * (by a record's check or payment, or linked to a part they told Stash about: textPartLinks). The newest such, or undefined.
 * It only ever ASKS ("Looks like you paid Jay £20. Mark it done?"): never marked done without a yes.
 */
export function bankPaymentFor(r: OweRecord, txns: readonly Txn[], o: { today: IsoDay; heldByOthers: ReadonlySet<string> }): Txn | undefined {
  const left = oweLeft(r);
  if (left <= 0) return undefined;
  const last = addDays(r.createdDay, OWE_MATCH_DAYS);
  const not = new Set(r.notTxnIds ?? []);
  let best: Txn | undefined;
  for (const t of txns) {
    if (t.amount !== -left || !toThem(t, r.name, true)) continue;
    if (t.date < r.createdDay || t.date > o.today || t.date > last || not.has(t.id) || o.heldByOthers.has(t.id)) continue;
    if (!best || t.date > best.date) best = t;
  }
  return best;
}

// ---------------------------------------------------------------------------
// Who is never a friend owed money (review round 1, finding 4)
// ---------------------------------------------------------------------------

/** Titles before a name: skipped ("Mr Jay Okafor" is Jay); a title with only a surname ("Dr Smith") is not a first name, so not read. */
export const NAME_TITLES: ReadonlySet<string> = new Set(['dr', 'mr', 'mrs', 'ms', 'miss', 'mx', 'prof', 'sir', 'dame', 'lord', 'lady']);

/**
 * Lenders, banks, card issuers, telcos, utilities, retailers and services a person "owes" that splitMatch.ts businessName does not
 * already catch (it is reused first: business words, legal forms, its brand list). Lower case, one or two words as typed. A debt to one
 * of these is not this feature: the sentence is read exactly as with OWE_ENABLED unset. (Names that are also common first names, such
 * as Chase or Zara, are left out on purpose: "I owe Zara £20" is a friend.)
 */
export const OWE_NOT_PEOPLE: ReadonlySet<string> = new Set([
  // Banks and building societies
  'barclays', 'santander', 'lloyds', 'natwest', 'hsbc', 'halifax', 'nationwide', 'tsb', 'rbs', 'metro bank', 'virgin money', 'coop',
  'co-op', 'first direct', 'monzo', 'starling', 'revolut', 'kroo', 'chase bank', 'yorkshire', 'skipton', 'coventry', 'leeds', 'danske',
  'ulster', 'tesco bank', 'sainsburys bank', 'atom', 'zopa', 'tide',
  // Cards, credit and lenders
  'barclaycard', 'amex', 'american express', 'mbna', 'capital one', 'capitalone', 'vanquis', 'aqua', 'marbles', 'fluid', 'newday',
  'jaja', 'zable', 'tymit', 'provident', 'satsuma', 'lendable', 'novuna', 'creation', 'oakbrook', 'likely loans', 'ratesetter',
  'klarna', 'clearpay', 'laybuy', 'zilch', 'paypal', 'payl8r', 'littlewoods', 'very', 'jd williams', 'studio', 'freemans', 'slc',
  'student finance', 'dvla', 'tv licence', 'tv licensing',
  // Phones, broadband and TV
  'sky', 'bt', 'ee', 'o2', 'vodafone', 'three', 'giffgaff', 'virgin', 'virgin media', 'talktalk', 'plusnet', 'lebara', 'lyca', 'smarty',
  'voxi', 'tesco mobile', 'id mobile', 'hyperoptic', 'community fibre', 'now tv', 'netflix', 'disney', 'spotify', 'youtube',
  // Energy and water
  'british gas', 'octopus', 'edf', 'eon', 'e.on', 'ovo', 'scottish power', 'sse', 'bulb', 'shell energy', 'utilita', 'so energy',
  'thames water', 'severn trent', 'anglian water', 'united utilities', 'yorkshire water', 'southern water', 'wessex water', 'water',
  'gas', 'electric', 'electricity',
  // Shops, games and services
  'next', 'asos', 'boohoo', 'shein', 'ikea', 'wickes', 'screwfix', 'halfords', 'superdrug', 'h&m', 'uniqlo', 'new look', 'river island',
  'apple', 'steam', 'playstation', 'xbox', 'nintendo', 'amazon', 'ebay', 'argos', 'tesco', 'sainsburys', 'asda', 'aldi', 'lidl',
  'morrisons', 'waitrose', 'currys', 'boots', 'primark', 'uber', 'deliveroo', 'just eat', 'justeat', 'airbnb', 'ryanair', 'easyjet',
  'trainline', 'puregym', 'gym', 'the gym', 'dentist', 'doctor', 'vet', 'nhs', 'hmrc', 'council', 'landlord', 'letting agent',
]);

/** Is the name (as typed, one or two words, title already skipped) a lender, bank, telco, utility, shop or business rather than a friend? */
export function notAPerson(name: string): boolean {
  const n = name.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!n) return true;
  // The whole name, or its first word ("Virgin Media", "Sky Mobile"); a second word is a surname and is not looked up ("Jay Leeds").
  if (OWE_NOT_PEOPLE.has(n) || OWE_NOT_PEOPLE.has(n.split(' ')[0])) return true;
  return businessName(n);
}
