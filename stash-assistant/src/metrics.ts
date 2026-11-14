// The two numbers the owner watches (Phase 6, task 6.2), worked out from the stored analytics events ONLY (src/analytics.ts): no user
// record is read, so nothing here can see a name, a number or a message. Pure: the events and "now" go in, a small report comes out.
//
// WHO COUNTS: a sign-up is a `signed_up` event with flow 'bank' (the real flow; a demo persona is the simulator, not a customer). Each
// person's own clock starts at their sign-up.
//
// ACTIVATION: the share of sign-ups who linked a bank (`bank_linked`) AND were sent their first budget (`first_budget_sent`), both within
// ACTIVATION_DAYS days of signing up. OWNER QUESTION: is 7 days the right window? Only people whose window has closed by `asOf` count, in
// the top and the bottom of the fraction alike, so a person who signed up yesterday is not counted as "did not activate yet".
//
// WEEK-2 REPLY RATE: of the people who were active in their first week (sent at least one text in days 0 to 6 after signing up), the
// share who sent at least one text in their second week (days 7 to 13). "Active" is read as "texted Stash" because that is the thing
// we can count without reading anything. Only people whose second week has ended by `asOf` count.
import type { AnalyticsEvent, AnalyticsEventName } from './types';

/** How long after signing up a person has to link a bank and get their first budget to count as activated. OWNER QUESTION. */
export const ACTIVATION_DAYS = 7;
const DAY_MS = 86_400_000;

export interface Rate { /** People counted (their window has closed). */ counted: number; /** Of those, who did it. */ done: number; /** done / counted, or null when nobody is counted. */ rate: number | null }

export interface Metrics {
  asOf: string;
  /** How many of each event are stored, and how many sign-ups there are. */
  counts: Partial<Record<AnalyticsEventName, number>>;
  signups: number;
  activation: Rate & { days: number; stillOpen: number };
  week2Reply: Rate & { stillOpen: number };
}

const rate = (done: number, counted: number): number | null => (counted === 0 ? null : done / counted);
const ms = (iso: string): number => Date.parse(iso);

export function computeMetrics(events: readonly AnalyticsEvent[], asOf: Date, activationDays: number = ACTIVATION_DAYS): Metrics {
  const counts: Metrics['counts'] = {};
  const signedUp = new Map<string, number>(); // user -> sign-up time (the first, for a bank-flow sign-up)
  const byUser = new Map<string, AnalyticsEvent[]>();
  for (const e of events) {
    counts[e.name] = (counts[e.name] ?? 0) + 1;
    if (!Number.isFinite(ms(e.at))) continue; // an event with no readable time cannot be placed in anyone's week
    const list = byUser.get(e.user) ?? [];
    list.push(e);
    byUser.set(e.user, list);
    if (e.name === 'signed_up' && e.props.flow === 'bank') {
      const t = ms(e.at);
      const had = signedUp.get(e.user);
      if (had === undefined || t < had) signedUp.set(e.user, t);
    }
  }
  const now = asOf.getTime();
  let aCounted = 0; let aDone = 0; let aOpen = 0;
  let wCounted = 0; let wDone = 0; let wOpen = 0;
  for (const [user, t0] of signedUp) {
    const mine = byUser.get(user) ?? [];
    const within = (name: AnalyticsEventName, fromMs: number, toMs: number): boolean =>
      mine.some((e) => e.name === name && ms(e.at) >= fromMs && ms(e.at) < toMs);

    const activationEnd = t0 + activationDays * DAY_MS;
    if (activationEnd > now) aOpen += 1;
    else {
      aCounted += 1;
      // `<=` the end of the window: the window is the whole of day N, so an event at its last instant counts.
      if (within('bank_linked', t0, activationEnd + 1) && within('first_budget_sent', t0, activationEnd + 1)) aDone += 1;
    }

    const week2End = t0 + 14 * DAY_MS;
    if (week2End > now) { wOpen += 1; continue; }
    if (!within('inbound_message', t0, t0 + 7 * DAY_MS)) continue; // not active in week 1: not in this fraction
    wCounted += 1;
    if (within('inbound_message', t0 + 7 * DAY_MS, week2End)) wDone += 1;
  }
  return {
    asOf: asOf.toISOString(),
    counts,
    signups: signedUp.size,
    activation: { days: activationDays, counted: aCounted, done: aDone, rate: rate(aDone, aCounted), stillOpen: aOpen },
    week2Reply: { counted: wCounted, done: wDone, rate: rate(wDone, wCounted), stillOpen: wOpen },
  };
}

const pct = (r: number | null): string => (r === null ? 'n/a' : `${(r * 100).toFixed(1)}%`);

/** The report as the lines `npm run metrics` prints. Numbers and event names only. */
export function formatMetrics(m: Metrics): string {
  const lines = [`Stash metrics as of ${m.asOf}`, ''];
  const names = Object.keys(m.counts).sort() as AnalyticsEventName[];
  lines.push(`Events stored: ${names.length === 0 ? 'none yet' : names.map((n) => `${n} ${m.counts[n]}`).join(', ')}`);
  lines.push(`Sign-ups (bank flow): ${m.signups}`, '');
  lines.push(`Activation (linked a bank and got a first budget within ${m.activation.days} days of signing up)`);
  lines.push(`  ${pct(m.activation.rate)}  (${m.activation.done} of ${m.activation.counted} people whose ${m.activation.days} days are over; ${m.activation.stillOpen} still inside them)`);
  lines.push('Week-2 reply rate (texted Stash in week 1, and again in week 2)');
  lines.push(`  ${pct(m.week2Reply.rate)}  (${m.week2Reply.done} of ${m.week2Reply.counted} people whose second week is over; ${m.week2Reply.stillOpen} still inside it)`);
  return lines.join('\n');
}
