// Hardening B8 (DAT-5): a second paid subscription for a person whose first is live (two tabs, two devices, the pay link opened twice) is
// cancelled at once and logged for the owner (who refunds its first payment by hand), never left charging monthly beside the first. A
// first subscription that is already ending (cancel at period end) is not "live" in that sense: the new one is the person starting again,
// so it is never cancelled; the owner is told to check.
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createRealClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { markPaid } from '../src/brain/trial';
import { payUrl } from '../src/brain/linking';
import { handleStripeEvent } from '../src/billing/stripeEvents';
import type { PaymentProvider } from '../src/billing/provider';
import type { Deps } from '../src/types';
import { signUp } from './support/signUp';

const START = '2026-11-09T09:00:00Z';
const T0 = Date.parse(START) / 1000;
const unix = (iso: string) => Math.floor(Date.parse(iso) / 1000);

async function world(o: { cancel?: 'ok' | 'down'; ending?: boolean } = {}) {
  const store = createStore();
  const clock = createRealClock(() => new Date(START));
  const logs: string[] = [];
  const cancelled: string[] = [];
  const billing: PaymentProvider = {
    id: 'stripe',
    createCheckout: async () => ({ id: 'cs' }),
    checkoutSession: async () => ({ id: 'cs' }),
    portalUrl: async () => 'https://billing.stripe.com/p/x',
    cancelSubscription: async (id) => { if (o.cancel === 'down') throw new Error('stripe down'); cancelled.push(id); },
    invoiceOfPayment: async () => null,
  };
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test', log: (l) => { logs.push(l); }, billing };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  payUrl(deps, store.require(userId));
  await markPaid(deps, store.require(userId), { customerId: 'cus_1', subscriptionId: 'sub_1', status: 'active', cancelAtPeriodEnd: o.ending === true, eventAt: T0, currentPeriodEnd: '2026-12-09T09:00:00Z' });
  const token = store.require(userId).profile.payToken!;
  const session = { id: 'cs_test_2', object: 'checkout.session', mode: 'subscription', status: 'complete', payment_status: 'paid', amount_total: 499, currency: 'gbp', client_reference_id: userId, customer: 'cus_2', subscription: 'sub_2', invoice: 'in_2', metadata: { stash_pay_token: token } };
  const sub = { id: 'sub_2', object: 'subscription', customer: 'cus_1', status: 'active', cancel_at_period_end: false, current_period_end: unix('2026-12-09T09:00:00Z'), items: { data: [{ price: { unit_amount: 499, currency: 'gbp' } }] }, metadata: { stash_user: userId, stash_pay_token: token } };
  return { store, userId, logs, cancelled, deps, session, sub };
}

const ev = (type: string, object: Record<string, unknown>, created = T0 + 100) => ({ id: `evt_${type}_${created}`, type, created, data: { object } });

describe('B8: a second paid subscription', () => {
  it('from a second checkout: cancelled at once, logged for the owner, the first kept', async () => {
    const w = await world();
    expect(await handleStripeEvent(w.deps, {}, ev('checkout.session.completed', w.session))).toBe('another subscription is live');
    expect(w.cancelled).toEqual(['sub_2']);
    expect(w.store.require(w.userId).profile.subscription?.subscriptionId).toBe('sub_1');
    expect(w.logs.some((l) => /OPERATOR: a second subscription sub_2 .*cancelled; refund its first payment/.test(l))).toBe(true);
  });

  it('from its own "created" event: the same', async () => {
    const w = await world();
    expect(await handleStripeEvent(w.deps, {}, ev('customer.subscription.created', w.sub))).toBe('another subscription is live');
    expect(w.cancelled).toEqual(['sub_2']);
  });

  it('the cancel fails: one operator line asks for a manual cancel', async () => {
    const w = await world({ cancel: 'down' });
    await handleStripeEvent(w.deps, {}, ev('checkout.session.completed', w.session));
    expect(w.logs.some((l) => l.startsWith('billing needs a manual cancel: second subscription, subscription sub_2'))).toBe(true);
  });

  it('the first is already ending: the new one is never cancelled; the owner is told to check', async () => {
    const w = await world({ ending: true });
    await handleStripeEvent(w.deps, {}, ev('checkout.session.completed', w.session));
    expect(w.cancelled).toEqual([]);
    expect(w.logs.some((l) => /OPERATOR: a second subscription sub_2 .*first is ending/.test(l))).toBe(true);
  });

  it('the log never carries the customer, an email or a phone', async () => {
    const w = await world();
    await handleStripeEvent(w.deps, {}, ev('checkout.session.completed', w.session));
    const all = w.logs.join('\n');
    // (The user id is the masked form log.ts gives every line: a random id stays, a phone-shaped one is masked.)
    for (const leak of ['cus_2', '+447700900123', 'Sam']) expect(all).not.toContain(leak);
  });
});
