// Hardening B7 (DAT-9, DAT-14, OPS-11). INITIATED is "your bank has accepted it and is sending it", never "Sent". A payment still
// pending after a restart (no status check running in this process) is read again from the scheduler's own tick, never a timer of its own.
// Each payment request carries a stable reference, recorded BEFORE Plaid is asked, so the same request can never create a second payment
// (Plaid's /payment_initiation/payment/create takes no idempotency key: the guard is ours).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DETAILS, sendJay, world, type World } from './support/sendWorld';
import { sendMoneyTick } from '../src/brain/sendMoneyTurn';
import { tickAll } from '../src/scheduler/scheduler';
import * as copy from '../src/copy/sendMoney';
import type { SendRecord } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const never = () => new Promise<void>(() => {});

describe('B7 / DAT-9: INITIATED is not "Sent"', () => {
  it('the bank keeps saying INITIATED: "accepted and sending", recorded as initiated', async () => {
    const w = await world({ statuses: ['PAYMENT_STATUS_AUTHORISING', 'PAYMENT_STATUS_INITIATED'] });
    await sendJay(w);
    expect(w.sent().at(-1)).toBe(copy.accepted('£20', 'Jay'));
    expect(w.sent().some((t) => t.startsWith('Sent:'))).toBe(false);
    expect(w.s().sends?.[0].status).toBe('initiated');
  });

  it('EXECUTED is still "Sent"', async () => {
    const w = await world();
    await sendJay(w);
    expect(w.sent().at(-1)).toBe('Sent: £20 to Jay.');
  });
});

/** A payment set up whose in-process check never runs (as after a restart): the record is pending and nothing watches it. */
async function orphan(w: World, minutesAgo = 2): Promise<SendRecord> {
  await sendJay(w, 'send £20 to Jay');
  const s = w.s();
  const rec: SendRecord = { id: 'orphan-1', paymentId: 'payment-id-orphan', amountMinor: 2000, day: '2026-11-16', at: new Date(w.deps.clock.now().getTime() - minutesAgo * 60_000).toISOString() as never, status: 'pending', payeeId: s.sendPayees![0].id };
  s.sends = [...(s.sends ?? []), rec];
  w.deps.store.put(s);
  return rec;
}
const gets = (w: World) => w.calls.filter((c) => c.path === '/payment_initiation/payment/get' && c.body.payment_id === 'payment-id-orphan').length;
const status = (w: World) => w.s().sends!.find((r) => r.id === 'orphan-1')!.status;

describe('B7 / DAT-14: pending payments are picked up again after a restart', () => {
  it('the tick reads it once; EXECUTED: one "Sent" and the record is final', async () => {
    const w = await world();
    await orphan(w);
    w.statuses.splice(0, w.statuses.length, 'PAYMENT_STATUS_EXECUTED');
    await sendMoneyTick(w.deps, w.deps.clock.now());
    expect(gets(w)).toBe(1);
    expect(status(w)).toBe('sent');
    expect(w.sent().at(-1)).toBe('Sent: £20 to Jay.');
    await sendMoneyTick(w.deps, w.deps.clock.now());
    expect(gets(w)).toBe(1); // final: never read again
  });

  it('through the scheduler: tickAll picks it up', async () => {
    const w = await world();
    await orphan(w);
    w.statuses.splice(0, w.statuses.length, 'PAYMENT_STATUS_REJECTED');
    await tickAll(w.deps, w.deps.clock.now(), { graceMinutes: 0 } as never);
    expect(status(w)).toBe('not_sent');
    expect(w.sent()).toContain(copy.notSent('Jay'));
  });

  it('still waiting inside the window: no message, still pending; past it: the honest "haven\'t seen it" line', async () => {
    const w = await world();
    await orphan(w, 2);
    w.statuses.splice(0, w.statuses.length, 'PAYMENT_STATUS_INPUT_NEEDED');
    const before = w.sent().length;
    await sendMoneyTick(w.deps, w.deps.clock.now());
    expect(status(w)).toBe('pending');
    expect(w.sent()).toHaveLength(before);
    w.deps.clock.set(new Date(w.deps.clock.now().getTime() + 15 * 60_000).toISOString());
    await sendMoneyTick(w.deps, w.deps.clock.now());
    expect(status(w)).toBe('unknown');
    expect(w.sent().at(-1)).toBe(copy.notSeen('£20', 'Jay'));
  });

  it('a payment this process is already watching is left to that check (no second read, no second message)', async () => {
    const w = await world({ sleep: never, statuses: ['PAYMENT_STATUS_INPUT_NEEDED'] });
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    await w.say('YES');
    const reads = w.calls.filter((c) => c.path === '/payment_initiation/payment/get').length;
    await sendMoneyTick(w.deps, w.deps.clock.now());
    expect(w.calls.filter((c) => c.path === '/payment_initiation/payment/get').length).toBe(reads);
  });

  it('send money off: the tick reads nothing', async () => {
    const w = await world();
    await orphan(w);
    vi.stubEnv('SEND_MONEY_ENABLED', '');
    await sendMoneyTick(w.deps, w.deps.clock.now());
    expect(gets(w)).toBe(0);
  });
});

describe('B7 / OPS-11: one payment per request', () => {
  it('the request is recorded before Plaid is asked, under the reference Plaid is given', async () => {
    const w = await world();
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    let seen: SendRecord[] | undefined;
    const f = w.deps.payments!.fetch!;
    w.deps.payments!.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (new URL(String(input)).pathname === '/payment_initiation/payment/create') seen = structuredClone(w.deps.store.get(w.userId)!.sends);
      return f(input, init);
    }) as typeof fetch;
    await w.say('YES');
    const body = w.calls.filter((c) => c.path === '/payment_initiation/payment/create').at(-1)!.body;
    expect(seen?.at(-1)).toMatchObject({ status: 'creating', requestRef: body.reference });
    expect(w.s().sends?.at(-1)).toMatchObject({ requestRef: body.reference, paymentId: 'payment-id-sandbox-1' });
  });

  it('a turn that failed after the payment was made and put the read-back back: the next YES makes no second payment', async () => {
    const w = await world();
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    const send = w.deps.send;
    w.deps.send = async (id, kind, text) => {
      if (text.startsWith('Tap to approve') || text.startsWith("I couldn't set up")) throw new Error('send failed');
      return send(id, kind, text);
    };
    // Production readiness (R2-9): the approval message failing no longer fails the turn or says "Nothing was sent" (the link may have
    // reached them): the payment stays pending under its status check and the read-back is closed. The next YES still makes no second one.
    await w.say('YES');
    expect(w.s().flow).toBeUndefined();
    expect(w.s().sends?.at(-1)?.status).toBe('pending');
    w.deps.send = send;
    await w.say('YES');
    expect(w.calls.filter((c) => c.path === '/payment_initiation/payment/create')).toHaveLength(1);
  });

  it('Plaid made the payment but the answer was lost: "couldn\'t set up", the record still counts, no link ever sent', async () => {
    const w = await world({ env: { SEND_MONEY_PER_DAY: '1' } });
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    const f = w.deps.payments!.fetch!;
    w.deps.payments!.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const res = await f(input, init);
      if (new URL(String(input)).pathname === '/payment_initiation/payment/create') throw new Error('aborted');
      return res;
    }) as typeof fetch;
    expect(await w.say('YES')).toContain("I couldn't set up that payment just now. Nothing was sent.");
    expect(w.calls.filter((c) => c.path === '/link/token/create')).toHaveLength(0);
    expect(w.s().sends?.at(-1)?.status).toBe('unknown');
    expect(await w.say('send £20 to Jay')).toBe(copy.dailyCap(1));
  });
});
