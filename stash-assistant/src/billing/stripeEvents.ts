// What Stripe's signed events do to a person's subscription (task 5.2). The route (server/routes.ts) has already checked the signature
// and the replay guard; this file decides what an event MEANS and changes the stored state (UserState.profile.subscription).
//
// One handler per event:
//   checkout.session.completed        the first payment: access begins (after the checks below), the thanks goes once
//   checkout.session.async_payment_succeeded   the same, for a payment method that settles later (the session was "unpaid" until then)
//   customer.subscription.created     a subscription we have not stored yet is adopted (paying, our price); one we have is updated
//   customer.subscription.updated     status / period end / cancel-at-period-end
//   customer.subscription.deleted     status 'canceled'; access runs to the paid period's end
//   invoice.payment_failed            past_due, with the ONE "update your card" note owed for that invoice
//   invoice.paid / payment_succeeded  past_due or unpaid goes back to active; the period end moves on
//   charge.refunded                   a full refund of the current payment ends access now AND cancels the subscription at Stripe at
//                                     once (task 8.3; a failed cancel logs one operator line); a partial one changes nothing
//
// SAFE DIRECTIONS (give these weight):
//  - Access is never granted on an unverified or mismatched payment: the session must be complete, paid (or no payment required), in OUR
//    price and currency for that person (billing/price.ts priceFor, the one price), and name a person we know. Otherwise nothing changes and
//    a safe line is logged.
//  - A payer is never cut off by an event that cannot be placed: an unknown customer or subscription, an unreadable status, a stale event (older
//    `created` than what is stored for that subscription), a refund of an older invoice. The stored state is kept and a line is logged.
//  - Everything is saved only while the record is still the one the store holds (stop.ts stillThere): a person deleted meanwhile is not brought back.
//  - Nothing here sends a billing note: they are DERIVED from the stored state (billing/notes.ts) and go through the scheduler's daily rule.
//  - A log line carries the event type (a plain word), a masked user id and a fixed outcome phrase. Never an id from Stripe, a token, an
//    amount, an email, or Stripe's own text.
import type { Deps, IsoTime, SubscriptionRecord, SubscriptionStatus, UserState } from '../types';
import { errorName, maskUserId } from '../log';
import { stripeWhy } from '../server/stripe';
import { findByPayToken } from '../brain/linking';
import { markPaid } from '../brain/trial';
import { stillThere } from '../brain/stop';
import { priceForUser, type Price, type PriceEnv } from './price';
import { subscriptionAccess } from './subscription';
import { cancelNow, paymentProvider } from './provider';
import { track } from '../analytics';

export interface StripeEvent { id?: string; type?: string; created?: number; data?: { object?: Record<string, unknown> } }

type Obj = Record<string, unknown>;

const STATUSES: readonly SubscriptionStatus[] = ['active', 'trialing', 'past_due', 'unpaid', 'canceled', 'incomplete', 'incomplete_expired'];
const isStatus = (v: unknown): v is SubscriptionStatus => typeof v === 'string' && (STATUSES as readonly string[]).includes(v);
/** The types this file handles (the route calls it for these; anything else is not ours). */
export const BILLING_EVENT_TYPES = new Set([
  'checkout.session.completed', 'checkout.session.async_payment_succeeded', 'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted',
  'invoice.payment_failed', 'invoice.paid', 'invoice.payment_succeeded', 'charge.refunded',
]);

const ID = /^[A-Za-z0-9_]{3,100}$/;
const str = (v: unknown): string | undefined => (typeof v === 'string' && ID.test(v) ? v : undefined);
/** A Stripe id that is either a string or an expanded object with an `id`. */
const idOf = (v: unknown): string | undefined => str(v) ?? (v && typeof v === 'object' ? str((v as Obj).id) : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const rec = (v: unknown): Obj | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : undefined);
const iso = (unixS: number | undefined): IsoTime | undefined => {
  if (unixS === undefined || unixS <= 0 || unixS > 32_503_680_000) return undefined;
  return new Date(unixS * 1000).toISOString();
};

/** The first item of a subscription (newer Stripe versions keep the period and the price there). */
const firstItem = (sub: Obj): Obj | undefined => rec((Array.isArray(rec(sub.items)?.data) ? (rec(sub.items)!.data as unknown[])[0] : undefined));
const periodEndOf = (sub: Obj): IsoTime | undefined => iso(num(sub.current_period_end) ?? num(firstItem(sub)?.current_period_end));

/** The invoice's subscription, from either place Stripe puts it. */
const invoiceSubscription = (inv: Obj): string | undefined =>
  idOf(inv.subscription) ?? idOf(rec(rec(inv.parent)?.subscription_details)?.subscription);

/**
 * The charge and payment-intent ids an invoice or checkout session names: the old fields (`charge`, `payment_intent`) and the newer
 * `payments.data[].payment` list (Stripe API 2025-03-31 "basil"), whichever are present.
 */
function paymentIdsOf(o: Obj): string[] {
  const ids = [idOf(o.charge), idOf(o.payment_intent)];
  const list = rec(o.payments)?.data;
  if (Array.isArray(list)) for (const p of list) { const pay = rec(rec(p)?.payment); ids.push(idOf(pay?.charge), idOf(pay?.payment_intent)); }
  return [...new Set(ids.filter((x): x is string => x !== undefined))].slice(0, 6);
}

const bySubscription = (deps: Deps, id: string): UserState | undefined => deps.store.list().find((u) => u.profile.subscription?.subscriptionId === id);
const byCustomer = (deps: Deps, id: string): UserState | undefined => deps.store.list().find((u) => u.profile.subscription?.customerId === id);

/** Saves only while this is still the stored record (a person deleted meanwhile stays deleted). */
function save(deps: Deps, state: UserState): void {
  if (stillThere(deps, state)) deps.store.put(state);
}

/** Does Stripe's item price match what this person is charged? (null = cannot be told: not enough to grant on.) */
function itemPriceMatches(sub: Obj, price: Price): boolean {
  const p = rec(firstItem(sub)?.price) ?? rec(firstItem(sub)?.plan);
  if (!p) return false;
  const amount = num(p.unit_amount) ?? num(p.amount);
  const currency = typeof p.currency === 'string' ? p.currency.toLowerCase() : '';
  return amount === price.amountMinor && currency === price.currency.toLowerCase();
}

/** The note for this invoice is owed (the first one of an episode wins; one already told is never owed again). */
function owePastDue(sub: SubscriptionRecord, key: string): void {
  if ((sub.pastDueNotified ?? []).includes(key)) return;
  if (!sub.pastDueKey) sub.pastDueKey = key;
}

export type Outcome =
  | 'applied' | 'not a subscription checkout' | 'not paid' | 'amount or currency differs' | 'no price here' | 'no such person'
  | 'two people named' | 'unreadable' | 'unknown customer or subscription' | 'stale' | 'another subscription is live' | 'not placed'
  | 'partial refund' | 'refund of an older invoice' | 'refund not placed' | 'ended before seen' | 'not ours';

/**
 * The checks and the grant for a Checkout session (the webhook AND the return page use this one function, so the two paths cannot
 * disagree). `created` is the event's time in Unix seconds (0 when there is none).
 */
export async function applyCheckoutSession(deps: Deps, env: PriceEnv, session: Obj, created: number): Promise<{ outcome: Outcome; state?: UserState }> {
  if (session.mode !== 'subscription') return { outcome: 'not a subscription checkout' };
  // Who: the user id Stash put in client_reference_id and/or the pay token in the metadata. If both are there they must name the same person.
  const ref = typeof session.client_reference_id === 'string' ? session.client_reference_id : '';
  const token = typeof rec(session.metadata)?.stash_pay_token === 'string' ? (rec(session.metadata)!.stash_pay_token as string) : '';
  const byRef = ref ? deps.store.get(ref) : undefined;
  const byToken = token ? findByPayToken(deps, token, { anyAge: true }) : undefined;
  if (byRef && byToken && byRef !== byToken) return { outcome: 'two people named' };
  const state = byRef ?? byToken;
  if (!state) return { outcome: 'no such person' };
  const price = priceForUser(state.profile, env);
  if (!price) return { outcome: 'no price here', state }; // never grant against a price that is not set
  // Paid, or nothing to pay (a free first period); never "unpaid".
  if (session.status !== 'complete' || (session.payment_status !== 'paid' && session.payment_status !== 'no_payment_required')) return { outcome: 'not paid', state };
  const currency = typeof session.currency === 'string' ? session.currency.toLowerCase() : '';
  const amount = num(session.amount_total);
  const amountOk = session.payment_status === 'paid' ? amount === price.amountMinor : amount === 0 || amount === price.amountMinor;
  if (currency !== price.currency.toLowerCase() || !amountOk) return { outcome: 'amount or currency differs', state };
  const customerId = idOf(session.customer);
  const subscriptionId = idOf(session.subscription);
  if (!customerId || !subscriptionId) return { outcome: 'unreadable', state };

  if (state.profile.endedSubscriptionIds?.includes(subscriptionId)) return { outcome: 'ended before seen', state };
  const have = state.profile.subscription;
  if (have && have.subscriptionId === subscriptionId) {
    // The same payment again (the return page after the webhook, or the other way round): nothing to grant, only a missing customer id to fill.
    if (!have.customerId) { have.customerId = customerId; save(deps, state); }
    return { outcome: 'applied', state };
  }
  // Another LIVE subscription (a founder's free months are not one: a founder who pays is granted like anyone else).
  if (have && subscriptionAccess(state.profile, deps.clock.now()).access) {
    await secondSubscription(deps, state, subscriptionId); // hardening B8 (DAT-5): never left charging beside the first
    return { outcome: 'another subscription is live', state };
  }
  const next: SubscriptionRecord = {
    customerId, subscriptionId, status: session.payment_status === 'paid' ? 'active' : 'trialing', cancelAtPeriodEnd: false, eventAt: created,
    ...(idOf(session.invoice) ? { lastInvoiceId: idOf(session.invoice) } : {}),
    ...(paymentIdsOf(session).length > 0 ? { paymentIds: paymentIdsOf(session) } : {}),
  };
  await markPaid(deps, state, next);
  return { outcome: 'applied', state };
}

async function onSubscription(deps: Deps, env: PriceEnv, type: string, sub: Obj, created: number): Promise<{ outcome: Outcome; state?: UserState }> {
  const id = idOf(sub.id);
  const customerId = idOf(sub.customer);
  if (!id || !isStatus(sub.status)) return { outcome: 'unreadable' };
  const deleted = type === 'customer.subscription.deleted';
  const status: SubscriptionStatus = deleted ? 'canceled' : sub.status;

  const tracked = bySubscription(deps, id);
  if (tracked) {
    const r = tracked.profile.subscription!;
    if (customerId && r.customerId && r.customerId !== customerId) return { outcome: 'two people named', state: tracked };
    // A `created` for a subscription we already hold (the checkout adopted it, or an `updated` of the same second came first) never changes
    // its state: it only fills what is still unknown (the period end, the customer).
    if (type === 'customer.subscription.created') {
      r.currentPeriodEnd = r.currentPeriodEnd ?? periodEndOf(sub);
      if (!r.customerId && customerId) r.customerId = customerId;
      save(deps, tracked);
      return { outcome: 'applied', state: tracked };
    }
    // Stale: older than what is stored for this subscription.
    if (created < r.eventAt) return { outcome: 'stale', state: tracked };
    const endingBefore = r.cancelAtPeriodEnd || r.status === 'canceled';
    r.status = status;
    r.currentPeriodEnd = periodEndOf(sub) ?? r.currentPeriodEnd;
    r.cancelAtPeriodEnd = sub.cancel_at_period_end === true;
    if (!r.customerId && customerId) r.customerId = customerId;
    r.eventAt = Math.max(r.eventAt, created);
    const latest = idOf(sub.latest_invoice);
    if (status === 'past_due') owePastDue(r, latest ?? `period:${r.currentPeriodEnd ?? 'unknown'}`);
    if (status === 'active' || status === 'trialing') { r.pastDueKey = undefined; if (latest) r.lastInvoiceId = latest; }
    save(deps, tracked);
    // `cancelled`: the first time THIS subscription is asked to end (cancel at period end) or has ended, once per subscription (the id is the key,
    // hashed by the store). Counted only when it was not already ending before this event, so the end that follows a cancel is not a second one.
    if (!endingBefore && (r.cancelAtPeriodEnd || r.status === 'canceled') && stillThere(deps, tracked)) {
      track(deps, tracked, 'cancelled', { at_period_end: r.cancelAtPeriodEnd }, `cancelled:${id}`);
    }
    return { outcome: 'applied', state: tracked };
  }

  // A subscription we do not hold. Only a PAYING one, at our price, for a person Stripe's own customer or our own metadata names, is adopted.
  const meta = rec(sub.metadata);
  const metaUser = typeof meta?.stash_user === 'string' ? deps.store.get(meta.stash_user) : undefined;
  const metaToken = typeof meta?.stash_pay_token === 'string' ? findByPayToken(deps, meta.stash_pay_token, { anyAge: true }) : undefined;
  const byCust = customerId ? byCustomer(deps, customerId) : undefined;
  const named = [byCust, metaUser, metaToken].filter((u): u is UserState => u !== undefined);
  if (named.length === 0) return { outcome: 'unknown customer or subscription' };
  if (named.some((u) => u !== named[0])) return { outcome: 'two people named' };
  const state = named[0];
  if (deleted) {
    // Its end arrived before we had it (a retry after an outage): remember the id so a later `created` / checkout for it grants nothing.
    state.profile.endedSubscriptionIds = [...(state.profile.endedSubscriptionIds ?? []).filter((x) => x !== id), id].slice(-10);
    save(deps, state);
    return { outcome: 'ended before seen', state };
  }
  if (state.profile.endedSubscriptionIds?.includes(id)) return { outcome: 'ended before seen', state };
  const have = state.profile.subscription;
  if (have?.customerId && customerId && have.customerId !== customerId) return { outcome: 'two people named', state };
  // Another LIVE subscription (a founder's free months are not one: a founder who pays is granted like anyone else).
  if (have && subscriptionAccess(state.profile, deps.clock.now()).access) {
    if (status === 'active' || status === 'trialing') await secondSubscription(deps, state, id); // hardening B8 (DAT-5)
    return { outcome: 'another subscription is live', state };
  }
  if (status !== 'active' && status !== 'trialing') return { outcome: 'not paid', state };
  const price = priceForUser(state.profile, env);
  if (!price) return { outcome: 'no price here', state };
  if (!customerId || !itemPriceMatches(sub, price)) return { outcome: 'amount or currency differs', state };
  const next: SubscriptionRecord = {
    customerId, subscriptionId: id, status, cancelAtPeriodEnd: sub.cancel_at_period_end === true, eventAt: created,
    ...(periodEndOf(sub) ? { currentPeriodEnd: periodEndOf(sub) } : {}),
    ...(idOf(sub.latest_invoice) ? { lastInvoiceId: idOf(sub.latest_invoice) } : {}),
  };
  await markPaid(deps, state, next);
  return { outcome: 'applied', state };
}

/** The end of the period an invoice paid for (its first line). */
function periodEndOfInvoice(inv: Obj): IsoTime | undefined {
  const lines = rec(inv.lines)?.data;
  return Array.isArray(lines) ? iso(num(rec(rec(lines[0])?.period)?.end)) : undefined;
}

function onInvoice(deps: Deps, type: string, inv: Obj, created: number): { outcome: Outcome; state?: UserState } {
  const subId = invoiceSubscription(inv);
  const invoiceId = idOf(inv.id);
  if (!subId || !invoiceId) return { outcome: 'unreadable' };
  const state = bySubscription(deps, subId);
  if (!state) return { outcome: 'unknown customer or subscription' };
  const r = state.profile.subscription!;
  const customerId = idOf(inv.customer);
  if (customerId && r.customerId && r.customerId !== customerId) return { outcome: 'two people named', state };
  if (created < r.eventAt) {
    // Too old to change anything, but the same invoice the checkout already named may still tell the period's end.
    const end = periodEndOfInvoice(inv);
    if (type !== 'invoice.payment_failed' && invoiceId === r.lastInvoiceId && end && !r.currentPeriodEnd) { r.currentPeriodEnd = end; save(deps, state); }
    return { outcome: 'stale', state };
  }

  if (type === 'invoice.payment_failed') {
    // Only someone who HAD access is told their card needs updating; a first payment that never went through has nothing to keep.
    if (r.status !== 'active' && r.status !== 'trialing' && r.status !== 'past_due') return { outcome: 'not placed', state };
    r.status = 'past_due';
    owePastDue(r, invoiceId);
  } else {
    // invoice.paid / invoice.payment_succeeded: a card put right. A subscription that has ended (canceled) is not revived by a late paid invoice.
    if (r.status === 'incomplete') {
      // The first payment of a subscription we only saw start: access begins only for the amount we charge.
      const price = priceForUser(state.profile);
      if (!price || num(inv.amount_paid) !== price.amountMinor || String(inv.currency ?? '').toLowerCase() !== price.currency.toLowerCase()) return { outcome: 'amount or currency differs', state };
      r.status = 'active';
    } else if (r.status === 'past_due' || r.status === 'unpaid') {
      r.status = 'active';
    } else if (r.status !== 'active' && r.status !== 'trialing') {
      return { outcome: 'not placed', state };
    }
    r.pastDueKey = undefined;
    if (r.lastInvoiceId !== invoiceId || r.paymentIds === undefined) r.paymentIds = paymentIdsOf(inv); // a new payment: the old charge is no longer "current"
    else r.paymentIds = [...new Set([...r.paymentIds, ...paymentIdsOf(inv)])].slice(0, 6);
    r.lastInvoiceId = invoiceId;
    // A payment AFTER a refund (a different invoice) is a person paying again: access comes back.
    if (r.refundedAt && invoiceId !== r.refundedInvoice) { r.refundedAt = undefined; r.refundedInvoice = undefined; }
    const end = periodEndOfInvoice(inv);
    if (end && (!r.currentPeriodEnd || end > r.currentPeriodEnd)) r.currentPeriodEnd = end;
  }
  r.eventAt = Math.max(r.eventAt, created);
  save(deps, state);
  return { outcome: 'applied', state };
}

async function onRefund(deps: Deps, charge: Obj): Promise<{ outcome: Outcome; state?: UserState }> {
  const customerId = idOf(charge.customer);
  const state = customerId ? byCustomer(deps, customerId) : undefined;
  if (!state) return { outcome: 'unknown customer or subscription' };
  const r = state.profile.subscription!;
  const amount = num(charge.amount);
  const refunded = num(charge.amount_refunded);
  // A FULL refund only: Stripe's own `refunded` flag, or the whole amount handed back.
  const full = charge.refunded === true || (amount !== undefined && amount > 0 && refunded !== undefined && refunded >= amount);
  if (!full) return { outcome: 'partial refund', state };
  // FAIL-SAFE (a payer): access ends only for a refund that is POSITIVELY the current payment. In order:
  //  1. the charge names its invoice (older API versions): it must be the current one;
  //  2. its charge or payment-intent id is one stored from the checkout / latest paid invoice;
  //  3. otherwise (Stripe's newer API versions put no invoice on a charge) Stripe is asked which invoice that payment intent paid
  //     (deps.billing.invoiceOfPayment, UNVERIFIED endpoint): the current invoice ends access, another one is an older month's charge.
  // Anything that cannot be placed (no answer, a Stripe error, no payment intent, no current invoice known) leaves access as it is.
  let invoice = idOf(charge.invoice);
  if (invoice && r.lastInvoiceId && invoice !== r.lastInvoiceId) return { outcome: 'refund of an older invoice', state };
  const mine = new Set(r.paymentIds ?? []);
  const byId = [idOf(charge.id), idOf(charge.payment_intent)].some((x) => x !== undefined && mine.has(x));
  if (!invoice && !byId) {
    const intent = idOf(charge.payment_intent);
    if (!intent || !r.lastInvoiceId || !deps.billing) return { outcome: 'refund not placed', state };
    let found: string | null = null;
    try {
      found = await deps.billing.invoiceOfPayment(intent);
    } catch (err) {
      deps.log?.(`stripe invoice lookup failed: ${errorName(err)}${stripeWhy(err)}`); // never Stripe's own words
    }
    // The lookup was slow: deleted (or replaced) meanwhile means nothing is saved, and the record may have moved on.
    if (!stillThere(deps, state) || state.profile.subscription !== r) return { outcome: 'refund not placed' };
    if (!found) return { outcome: 'refund not placed', state };
    if (found !== r.lastInvoiceId) return { outcome: 'refund of an older invoice', state };
    invoice = found;
  }
  if (!byId && invoice !== r.lastInvoiceId) return { outcome: 'refund not placed', state };
  if (r.refundedAt) return { outcome: 'applied', state };
  r.refundedAt = deps.clock.now().toISOString();
  r.refundedInvoice = invoice ?? r.lastInvoiceId;
  save(deps, state);
  // OWNER ASSUMPTION D: a full refund cancels the subscription at once, so it cannot charge again. Only once that is done does the refund
  // line carry a restart link (billing/subscription.ts restartAllowed); a failure logs one operator line (billing/provider.ts cancelNow).
  if (await cancelNow(deps, state, 'refund') === 'done' && stillThere(deps, state) && state.profile.subscription === r) {
    r.status = 'canceled';
    r.eventAt = Math.max(r.eventAt, Math.floor(deps.clock.now().getTime() / 1000)); // an older "still active" event cannot revive it
    save(deps, state);
  }
  return { outcome: 'applied', state };
}

/**
 * Hardening B8 (DAT-5): a second paid subscription for a person whose first is live (the pay link opened twice and paid twice). Stash
 * never tracks it, so left alone it would charge every month beside the first. It is cancelled at once and ONE operator line asks the owner
 * to refund its first payment (a refund is the owner's call; nothing here refunds). When the first is already ending (cancel at period end)
 * the new one is the person starting again, so it is never cancelled: the operator line asks the owner to check. The log names the
 * subscription id (the only handle left to find it by) and a masked user, never the customer, an email or a phone.
 */
async function secondSubscription(deps: Deps, state: UserState, subscriptionId: string): Promise<void> {
  const have = state.profile.subscription;
  const who = maskUserId(state.profile.userId);
  const safeId = /^[A-Za-z0-9_]{1,80}$/.test(subscriptionId) ? subscriptionId : 'unreadable';
  if (have?.cancelAtPeriodEnd || have?.subscriptionId === subscriptionId) {
    deps.log?.(`OPERATOR: a second subscription ${safeId} for ${who} started while the first is ending: check it by hand`);
    return;
  }
  const provider = paymentProvider(deps);
  if (!provider) { deps.log?.(`billing needs a manual cancel: second subscription, subscription ${safeId}, payments not set up`); return; }
  try {
    await provider.cancelSubscription(subscriptionId);
    deps.log?.(`OPERATOR: a second subscription ${safeId} for ${who} was cancelled; refund its first payment by hand`);
  } catch (err) {
    deps.log?.(`billing needs a manual cancel: second subscription, subscription ${safeId}, ${errorName(err)}${stripeWhy(err)}`);
  }
}

/** A safe word for the log: only a plain event type is ever printed. */
const safeType = (t: string): string => (/^[a-z_.]{1,60}$/.test(t) ? t : 'event');

/**
 * One signed event. Returns what happened (for tests); never throws for an event it cannot place (that is an outcome, logged).
 * The log carries the event type, a masked user id when one was found, and the outcome, nothing from Stripe.
 */
export async function handleStripeEvent(deps: Deps, env: PriceEnv, event: StripeEvent): Promise<Outcome> {
  const type = typeof event.type === 'string' ? event.type : '';
  if (!BILLING_EVENT_TYPES.has(type)) return 'not ours';
  const obj = rec(event.data?.object) ?? {};
  const created = num(event.created) !== undefined ? Math.floor(num(event.created)!) : 0;
  let r: { outcome: Outcome; state?: UserState };
  if (type.startsWith('checkout.session.')) r = await applyCheckoutSession(deps, env, obj, created);
  else if (type.startsWith('customer.subscription.')) r = await onSubscription(deps, env, type, obj, created);
  else if (type.startsWith('invoice.')) r = onInvoice(deps, type, obj, created);
  else r = await onRefund(deps, obj);
  const who = r.state ? ` for ${maskUserId(r.state.profile.userId)}` : '';
  deps.log?.(`stripe ${safeType(type)}${who}: ${r.outcome}`);
  return r.outcome;
}
