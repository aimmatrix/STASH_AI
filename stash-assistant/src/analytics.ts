// Analytics events (Phase 6, task 6.2): what happened, never who or what was said.
//
// ONE emit function (`track`) and ONE place they are kept (the store: the `events` table of the SQLite database, which the metrics
// script reads, store/sqlite.ts; the JSON store keeps them in memory for the tests and the demo). Every call site in src/ uses `track`.
//
// An event carries: its name, the time (the clock's, so a simulated week reads as a week), a pseudonymous user key, the country, the
// app, and a few properties that cannot identify anyone. It never carries a message body, an amount, a name, a phone number, an email,
// a token, a bank or merchant name, or a provider id (a Stripe subscription id is only ever used inside a keyed hash, to make an event
// once-only). The user key is an HMAC-SHA256 of the user id: with ANALYTICS_KEY from the environment when it is set, otherwise with a
// key derived from STORE_KEY (so no new secret is needed). An id made from a phone number (older records) is hashed the same way, so
// it is never written raw.
//
// FAIL-SAFE:
//  - when it is unclear whether a property identifies someone, it is left out: each event has a short list of property names it may
//    carry, and a value must be a plain word or number (`cleanProps`); everything else is dropped;
//  - an analytics failure never blocks or changes a user-facing action: `track` catches everything and returns false;
//  - events are idempotent where the action has a natural key (once-only keys): a retry, a replay or a restart cannot count an action
//    twice. They are emitted where the action is recorded, so what is counted is what was recorded.
import { createHmac } from 'node:crypto';
import { countryFor } from './bank/countries';
import { errorName } from './log';
import type { AnalyticsEventName, Clock, Store, UserState } from './types';

/** The environment variable that holds the key for the user pseudonyms (optional: without it the store derives one from STORE_KEY). */
export const ANALYTICS_KEY_ENV = 'ANALYTICS_KEY';
/** The shortest ANALYTICS_KEY accepted (characters). A shorter one is ignored with a warning. */
export const ANALYTICS_KEY_MIN = 16;

/** Every event, and the only properties each may carry. A property not listed here is dropped. */
export const EVENT_PROPS: Record<AnalyticsEventName, readonly string[]> = {
  signed_up: ['flow'],            // 'bank' (the real flow) or 'demo' (a demo persona)
  bank_linked: ['provider'],      // 'truelayer' | 'mono' | ...
  first_budget_sent: [],
  question_answered: ['kind'],    // the question's kind ('unknown_merchant', 'p2p_in'): never the merchant or person it is about
  inbound_message: [],
  review_sent: [],
  trial_ended: [],                // the trial's last day passed with no payment (someone who paid has a `paid` event instead)
  paid: ['trial_day'],            // whole days from sign-up to the payment
  cancelled: ['at_period_end'],   // true: they asked to stop at the end of the paid period; false: it ended another way
  stopped: [],
  started: [],
  deleted: [],
  // src/activity.ts: one per text. feature = what it was about (FEATURES), outcome = how it ended, model = a model was used, made = what
  // it made ('payment', 'request', 'none'...). Plain words and a yes/no only: never the text, an amount or a name.
  turn: ['feature', 'outcome', 'model', 'made'],
};
export const EVENT_NAMES = Object.keys(EVENT_PROPS) as AnalyticsEventName[];

type Props = Record<string, string | number | boolean>;
const PLAIN_WORD = /^[a-z][a-z0-9_.-]{0,29}$/;

/** Only the properties this event may carry, and only plain values: a short lower-case word, a finite whole number, a boolean. */
export function cleanProps(name: AnalyticsEventName, props: Record<string, unknown> | undefined): Props {
  const out: Props = {};
  const allowed = EVENT_PROPS[name] ?? [];
  for (const key of allowed) {
    const v = props?.[key];
    if (typeof v === 'boolean') out[key] = v;
    else if (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v < 100_000) out[key] = v;
    else if (typeof v === 'string' && PLAIN_WORD.test(v)) out[key] = v;
  }
  return out;
}

/** The key the pseudonyms are made with: ANALYTICS_KEY when it is long enough, else null (the store then derives one). */
export function analyticsKeyFrom(raw: string | undefined): Buffer | null {
  const s = raw?.trim();
  return s && s.length >= ANALYTICS_KEY_MIN ? Buffer.from(s, 'utf8') : null;
}

/** A user's pseudonymous key: 32 hex characters of an HMAC of their id. Same id and key, same result; useless without the key. */
export function pseudonym(key: Buffer, userId: string): string {
  return createHmac('sha256', key).update(`analytics/user/${userId}`).digest('hex').slice(0, 32);
}

/** The once-only key as it is kept: a hash of the event, the user and the caller's key (which may hold a provider id or a merchant slug). */
export function onceKey(key: Buffer, name: AnalyticsEventName, userId: string, once: string): string {
  return createHmac('sha256', key).update(`analytics/once/${name}/${userId}/${once}`).digest('hex');
}

/** The pieces of a context `track` needs: Deps has all of them, and so does a bare store and clock. */
export interface TrackContext { store: Store; clock: Clock; log?: (line: string) => void }

/**
 * Records one event for this person, at the clock's time. `once` makes it once-only for this person and event (a retry, a replay, a
 * duplicate webhook or a restart then adds nothing). Returns true when a new event was saved. Never throws.
 */
export function track(ctx: TrackContext, state: UserState, name: AnalyticsEventName, props: Record<string, unknown> = {}, once?: string): boolean {
  try {
    return ctx.store.recordEvent({
      name,
      at: ctx.clock.now().toISOString(),
      userId: state.profile.userId,
      country: countryFor(state.profile),
      channel: state.flags.channel ?? 'whatsapp',
      props: cleanProps(name, props),
      ...(once !== undefined ? { once } : {}),
    });
  } catch (err) {
    try { ctx.log?.(`analytics: an event was not saved (${errorName(err)})`); } catch { /* a log that cannot write changes nothing either */ }
    return false;
  }
}

/** Whole days from the sign-up to now, never negative (the `trial_day` of a payment). */
export function daysSince(iso: string | undefined, now: Date): number {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? Math.max(0, Math.floor((now.getTime() - t) / 86_400_000)) : 0;
}
