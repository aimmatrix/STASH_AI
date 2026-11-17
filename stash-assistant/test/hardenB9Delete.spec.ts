// Hardening B9 (DAT-6): "delete my data". A bank revoke that fails is kept (the sealed credential and its provider only, nothing of the
// person) and tried again once a day until it works; the Stripe customer is deleted after the subscription is cancelled; the reply says how
// long backups keep a copy.
import { describe, expect, it } from 'vitest';
import { handleInbound } from '../src/brain/router';
import { pendingRevokeTick } from '../src/brain/stop';
import { tickAll } from '../src/scheduler/scheduler';
import { markPaid } from '../src/brain/trial';
import type { PaymentProvider } from '../src/billing/provider';
import { DELETE_BACKUPS_LINE } from '../src/copy/privacy';
import { bankWorld, TL_REFRESH } from './support/fakeBank';

const MON = '2026-11-09T10:00:00.000Z';

async function deleting(o: { revoke: 'down' | 'ok' }) {
  const w = await bankWorld({ clock: 'virtual', start: MON, paid: false });
  const revoked: string[] = [];
  let down = o.revoke === 'down';
  const tl = w.deps.bank!.providers.truelayer;
  Object.assign(w.deps.bank!.providers, { truelayer: { ...tl, revoke: async (credential: string) => { if (down) throw new Error('bank down'); revoked.push(credential); } } });
  const erase = async () => {
    await handleInbound(w.deps, { userId: w.userId, text: 'delete my data', channel: 'simulator' });
    return handleInbound(w.deps, { userId: w.userId, text: 'DELETE', channel: 'simulator' });
  };
  return { w, revoked, erase, up: () => { down = false; } };
}

describe('B9: a failed bank revoke is kept and tried again daily', () => {
  it('kept sealed with its provider only; the person is still deleted at once', async () => {
    const { w, erase } = await deleting({ revoke: 'down' });
    const userId = w.userId;
    const out = await erase();
    expect(w.store.get(userId)).toBeUndefined();
    expect(out[0].text).toMatch(/banking app/);
    const kept = w.store.getMeta().pendingRevokes ?? [];
    expect(kept).toHaveLength(1);
    expect(Object.keys(kept[0]).sort()).toEqual(['id', 'provider', 'sealed', 'since', 'triedOn', 'tries']);
    const raw = JSON.stringify(kept);
    for (const leak of [userId, TL_REFRESH, '+447700']) expect(raw).not.toContain(leak);
  });

  it('the next day it is tried again; once it works the entry is gone', async () => {
    const { w, erase, revoked, up } = await deleting({ revoke: 'down' });
    await erase();
    // Same day: not tried again.
    await pendingRevokeTick(w.deps, w.clock.now());
    expect(w.store.getMeta().pendingRevokes?.[0].tries).toBe(1);
    // The next day, still down: one more try, still kept.
    w.clock.set('2026-11-10T10:00:00.000Z');
    await pendingRevokeTick(w.deps, w.clock.now());
    expect(w.store.getMeta().pendingRevokes?.[0].tries).toBe(2);
    // The day after, up: revoked with the clear credential, and the entry goes.
    up();
    w.clock.set('2026-11-11T10:00:00.000Z');
    await tickAll(w.deps, w.clock.now(), { everyday: false } as never);
    expect(revoked).toEqual([TL_REFRESH]);
    expect(w.store.getMeta().pendingRevokes ?? []).toHaveLength(0);
  });

  it('a revoke that works the first time keeps nothing', async () => {
    const { w, erase, revoked } = await deleting({ revoke: 'ok' });
    await erase();
    expect(revoked).toHaveLength(1);
    expect(w.store.getMeta().pendingRevokes ?? []).toHaveLength(0);
  });
});

describe('B9: the Stripe customer and the backups', () => {
  it('after the subscription is cancelled the Stripe customer is deleted too', async () => {
    const { w, erase } = await deleting({ revoke: 'ok' });
    const calls: string[] = [];
    const billing: PaymentProvider = {
      id: 'stripe', createCheckout: async () => ({ id: 'cs' }), checkoutSession: async () => ({ id: 'cs' }), portalUrl: async () => 'https://x',
      cancelSubscription: async (id) => { calls.push(`cancel ${id}`); }, invoiceOfPayment: async () => null,
      deleteCustomer: async (id) => { calls.push(`delete ${id}`); },
    };
    w.deps.billing = billing;
    await markPaid(w.deps, w.store.require(w.userId), { customerId: 'cus_1', subscriptionId: 'sub_1', status: 'active', cancelAtPeriodEnd: false, eventAt: 1, currentPeriodEnd: '2026-12-09T09:00:00Z' });
    await erase();
    expect(calls).toEqual(['cancel sub_1', 'delete cus_1']);
  });

  it('the customer delete fails: one operator line, the person is still deleted', async () => {
    const { w, erase } = await deleting({ revoke: 'ok' });
    w.deps.billing = {
      id: 'stripe', createCheckout: async () => ({ id: 'cs' }), checkoutSession: async () => ({ id: 'cs' }), portalUrl: async () => 'https://x',
      cancelSubscription: async () => {}, invoiceOfPayment: async () => null, deleteCustomer: async () => { throw new Error('down'); },
    } as PaymentProvider;
    await markPaid(w.deps, w.store.require(w.userId), { customerId: 'cus_1', subscriptionId: 'sub_1', status: 'active', cancelAtPeriodEnd: false, eventAt: 1, currentPeriodEnd: '2026-12-09T09:00:00Z' });
    const userId = w.userId;
    await erase();
    expect(w.store.get(userId)).toBeUndefined();
    expect(w.logs.some((l) => l.startsWith('billing needs a manual customer delete: customer cus_1'))).toBe(true);
  });

  it('the delete reply says how long backups keep a copy', async () => {
    const { erase } = await deleting({ revoke: 'ok' });
    const out = await erase();
    expect(out[0].text).toContain(DELETE_BACKUPS_LINE);
    expect(DELETE_BACKUPS_LINE).toBe('Copies in our backups are deleted within 30 days.');
  });
});
