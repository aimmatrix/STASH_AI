// Hardening R6 (DAT-6): "delete my data" removes the Plaid user send money made (Plaid's /user/remove), after the bank link is ended. A
// failure is kept (the client_user_id only, sealed) and tried again daily. Someone who never used send money is never looked up at Plaid.
// Fake fetch only: nothing reaches Plaid.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleInbound } from '../src/brain/router';
import { pendingRevokeTick } from '../src/brain/stop';
import { plaidUserRef } from '../src/bank/plaid';
import { deleteRequestProblem, PaymentError, PLAID_DELETE_PATHS, PLAID_PAYMENT_PATHS, removePlaidUser } from '../src/bank/plaidPayments';
import { bankWorld } from './support/fakeBank';

const MON = '2026-11-09T10:00:00.000Z';
afterEach(() => { vi.unstubAllEnvs(); });

function fakePlaid() {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  let down = false;
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    calls.push({ path: url.pathname, body });
    if (down) return new Response(JSON.stringify({ error_code: 'INTERNAL_SERVER_ERROR' }), { status: 500 });
    if (url.pathname === '/user/create') return new Response(JSON.stringify({ user_id: 'usr_abc123' }), { status: 200 });
    if (url.pathname === '/user/remove') return new Response(JSON.stringify({ request_id: 'r' }), { status: 200 });
    return new Response('{}', { status: 404 });
  }) as unknown as typeof fetch;
  return { f, calls, setDown: (d: boolean) => { down = d; } };
}

async function world(o: { usedSendMoney: boolean; down?: boolean }) {
  vi.stubEnv('PLAID_CLIENT_ID', 'plaid-client-0001');
  vi.stubEnv('PLAID_SECRET', 'plaid-secret-zzzz-0002');
  const w = await bankWorld({ clock: 'virtual', start: MON, paid: false });
  const order: string[] = [];
  const tl = w.deps.bank!.providers.truelayer;
  Object.assign(w.deps.bank!.providers, { truelayer: { ...tl, revoke: async () => { order.push('bank revoke'); } } });
  const plaid = fakePlaid();
  plaid.setDown(!!o.down);
  w.deps.payments = { fetch: (async (i: RequestInfo | URL, init?: RequestInit) => { order.push(new URL(String(i)).pathname); return plaid.f(i, init); }) as typeof fetch };
  if (o.usedSendMoney) {
    const s = w.store.require(w.userId);
    s.sends = [{ id: 's1', paymentId: 'pay_1', amountMinor: 2000, day: '2026-11-08', at: '2026-11-08T10:00:00.000Z', status: 'sent' }];
    w.store.put(s);
  }
  const erase = async () => {
    await handleInbound(w.deps, { userId: w.userId, text: 'delete my data', channel: 'simulator' });
    return handleInbound(w.deps, { userId: w.userId, text: 'DELETE', channel: 'simulator' });
  };
  return { w, plaid, order, erase };
}

describe('R6 DAT-6: delete removes the Plaid user', () => {
  it('after the bank link is ended, looks the user up by client_user_id only and calls /user/remove', async () => {
    const { w, plaid, order, erase } = await world({ usedSendMoney: true });
    const ref = plaidUserRef(w.userId);
    await erase();
    expect(w.store.get(w.userId)).toBeUndefined();
    expect(plaid.calls).toEqual([
      { path: '/user/create', body: { client_user_id: ref } },
      { path: '/user/remove', body: { user_id: 'usr_abc123' } },
    ]);
    expect(order.indexOf('bank revoke')).toBeLessThan(order.indexOf('/user/remove'));
    expect(w.store.getMeta().pendingRevokes ?? []).toHaveLength(0);
  });

  it('someone who never used send money is never looked up at Plaid', async () => {
    const { w, plaid, erase } = await world({ usedSendMoney: false });
    await erase();
    expect(w.store.get(w.userId)).toBeUndefined();
    expect(plaid.calls).toEqual([]);
  });

  it('a failure is kept (sealed client ref only) and removed on a later day', async () => {
    const { w, plaid, erase } = await world({ usedSendMoney: true, down: true });
    const ref = plaidUserRef(w.userId);
    await erase();
    expect(w.store.get(w.userId)).toBeUndefined();
    const kept = w.store.getMeta().pendingRevokes ?? [];
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({ provider: 'plaid', kind: 'plaid_user', tries: 1 });
    const raw = JSON.stringify(kept);
    for (const leak of [w.userId, ref, '+447700']) expect(raw).not.toContain(leak);

    plaid.calls.length = 0;
    await pendingRevokeTick(w.deps, w.clock.now()); // same day: not tried
    expect(plaid.calls).toEqual([]);
    plaid.setDown(false);
    w.clock.set('2026-11-10T10:00:00.000Z');
    await pendingRevokeTick(w.deps, w.clock.now());
    expect(plaid.calls.map((c) => c.path)).toEqual(['/user/create', '/user/remove']);
    expect(plaid.calls[0].body).toEqual({ client_user_id: ref });
    expect(w.store.getMeta().pendingRevokes ?? []).toHaveLength(0);
  });
});

describe('R6 DAT-6: the delete path\'s own Plaid guard', () => {
  const CFG = { clientId: 'c', secret: 's', production: false };
  it('/user/remove is on the delete list only, never on the send-money list', () => {
    expect([...PLAID_DELETE_PATHS].sort()).toEqual(['/user/create', '/user/remove']);
    expect(PLAID_PAYMENT_PATHS.has('/user/remove')).toBe(false);
  });
  it('a lookup carries the client_user_id only, a removal the user_id only; any other path is refused', () => {
    expect(deleteRequestProblem('/user/create', { client_user_id: 'x' })).toBeNull();
    expect(deleteRequestProblem('/user/create', { client_user_id: 'x', identity: {} })).not.toBeNull();
    expect(deleteRequestProblem('/user/remove', { user_id: 'u' })).toBeNull();
    expect(deleteRequestProblem('/user/remove', { user_id: 'u', extra: 1 })).not.toBeNull();
    for (const p of ['/user/update', '/payment_initiation/payment/create', '/payment_initiation/recipient/create', '/item/remove', '/user/remove/']) {
      expect(deleteRequestProblem(p, {}), p).toBe('Plaid path not allowed');
    }
  });
  it('refuses a ref that is not a Plaid user ref before any call; a Plaid error is a PaymentError with its code', async () => {
    const spy = vi.fn(async () => new Response(JSON.stringify({ error_code: 'INVALID_USER_ID' }), { status: 400 }));
    await expect(removePlaidUser(CFG, 'not-a-ref', spy as unknown as typeof fetch)).rejects.toMatchObject({ code: 'BAD_REF' });
    expect(spy).not.toHaveBeenCalled();
    await expect(removePlaidUser(CFG, 'a'.repeat(32), spy as unknown as typeof fetch)).rejects.toBeInstanceOf(PaymentError);
  });
});
