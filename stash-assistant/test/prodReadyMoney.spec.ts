// Production readiness build (23 Nov 2026), Builder B: booked payments, STOP, NOT ME and the send path (reviews/02-money.md R2-1 to R2-9,
// reviews/07 R7-4, R7-15). The real router and a fake Plaid (test/support/sendWorld.ts): nothing on the network.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNT, DETAILS, LINK_URL, TODAY, world, type World } from './support/sendWorld';
import { sendLaterTick, FIRING_STALE_MS } from '../src/brain/sendLater';
import { stopSendLaterTimer } from '../src/brain/sendLater';
import * as copy from '../src/copy/sendMoney';
import { stopBillingLine } from '../src/copy/stopBilling';
import { optedOut, stoppedHelp } from '../src/copy/replies';
import type { Deps, SendRecord } from '../src/types';

afterEach(() => { stopSendLaterTimer(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const ON = { SEND_LATER_ENABLED: '1' };
const creates = (w: World) => w.calls.filter((c) => c.path === '/payment_initiation/payment/create').length;
const later = (w: World, minutes: number) => w.deps.clock.set(new Date(w.deps.clock.now().getTime() + minutes * 60_000).toISOString());

async function book(w: World, text = 'send £20 to Jay in 10 minutes'): Promise<void> {
  const first = await w.say(text);
  if (first.startsWith("What's Jay's")) await w.say(DETAILS);
  expect(await w.say('YES')).toMatch(/^Booked\./);
}

/** Saves Jay as a payee (an ordinary send), so later sends to Jay read back his saved account. */
async function saveJay(w: World): Promise<void> {
  await w.say('send £5 to Jay');
  await w.say(DETAILS);
  await w.say('YES');
  await w.flush();
}

describe('R2-1: a bare STOP with a payment booked opts the person out', () => {
  it('STOP opts out (never just cancels the booking) and the booking is cancelled with it, said in the one confirmation', async () => {
    const w = await world({ env: ON });
    await book(w);
    const reply = await w.say('STOP');
    expect(w.s().profile.stopped).toBe(true);
    expect(reply.startsWith(optedOut())).toBe(true);
    expect(reply).toContain(copy.bookingsCancelled(1));
    expect(w.s().scheduledSends![0].status).toBe('cancelled');
    // START before the due time never brings it back.
    await w.say('START');
    later(w, 15);
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(creates(w)).toBe(0);
  });

  it('with two booked, STOP still opts out (no "which one?")', async () => {
    const w = await world({ env: ON });
    await book(w, 'send £20 to Jay in 10 minutes');
    await book(w, 'send £7 to Jay in 20 minutes');
    const reply = await w.say('stop');
    expect(w.s().profile.stopped).toBe(true);
    expect(reply).toContain(copy.bookingsCancelled(2));
    expect(w.s().scheduledSends!.every((b) => b.status === 'cancelled')).toBe(true);
  });

  it('a bare "undo" does not cancel the booking; "stop it" and "cancel" still do', async () => {
    const w = await world({ env: ON });
    await book(w);
    await w.say('undo');
    expect(w.s().scheduledSends![0].status).toBe('waiting');
    expect(w.s().profile.stopped).toBeFalsy();
    expect(await w.say('stop it')).toBe('Done. The £20 to Jay is cancelled. Nothing was sent.');
    expect(w.s().profile.stopped).toBeFalsy();
  });
});

describe('R2-12: a bare "undo" while a payment link is out is the spend undo', () => {
  it('"undo" is not the "can\'t pull the link back" line; "undo the payment" still is', async () => {
    const w = await world({ sleep: () => new Promise<void>(() => {}) }); // the status check never ends: the payment stays pending
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    await w.say('YES');
    expect(await w.say('undo')).not.toBe(copy.PENDING_NOTHING_MOVES);
    expect(await w.say('undo the payment')).toBe(copy.PENDING_NOTHING_MOVES);
  });
});

describe('R2-4: NOT ME and removing a payee cancel booked payments', () => {
  it('NOT ME cancels every waiting booking and says how many', async () => {
    const w = await world({ env: ON });
    await saveJay(w);
    // Jay is now saved: make him old enough that NOT ME has no young payee to remove.
    const s = w.s();
    for (const p of s.sendPayees ?? []) (p as { at: string }).at = new Date(w.deps.clock.now().getTime() - 3 * 86_400_000).toISOString();
    w.deps.store.put(s);
    await book(w, 'send £20 to Jay in 10 minutes');
    const reply = await w.say('NOT ME');
    expect(reply).toBe(copy.notMeBookingsOnly(1));
    expect(w.s().scheduledSends!.at(-1)!.status).toBe('cancelled');
    later(w, 15);
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(creates(w)).toBe(1); // only the first, ordinary send
  });

  it('removing a payee cancels the payments booked to them', async () => {
    const w = await world({ env: ON });
    await saveJay(w);
    await book(w, 'send £20 to Jay in 10 minutes');
    await w.say('remove Jay');
    const done = await w.say('YES');
    expect(done).toContain('is no longer someone you can pay.');
    expect(done).toContain(copy.bookingsCancelled(1));
    expect(w.s().scheduledSends!.at(-1)!.status).toBe('cancelled');
  });
});

describe('R2-3: a booked payment is never lost without a word', () => {
  it('a booking left "firing" by a restart is marked missed and the person told', async () => {
    const w = await world({ env: ON });
    await book(w);
    const s = w.s();
    later(w, 10);
    s.scheduledSends![0].status = 'firing';
    s.scheduledSends![0].firedAt = w.deps.clock.now().toISOString();
    w.deps.store.put(s);
    later(w, FIRING_STALE_MS / 60_000 + 1);
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(w.s().scheduledSends![0].status).toBe('missed');
    expect(w.sent().at(-1)).toMatch(/^I couldn't text you the link for the £20 to Jay at /);
    expect(creates(w)).toBe(0);
  });

  it('paused at the time: missed, and told once they resume (never while paused)', async () => {
    const w = await world({ env: ON });
    await book(w);
    const s = w.s();
    s.profile.paused = true;
    w.deps.store.put(s);
    later(w, 10);
    const before = w.everySent.length;
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(w.s().scheduledSends![0]).toMatchObject({ status: 'missed', missedOwed: true });
    expect(w.everySent.length).toBe(before);
    const t = w.s();
    t.profile.paused = false;
    w.deps.store.put(t);
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(w.sent().at(-1)).toMatch(/^I couldn't text you the link for the £20 to Jay at /);
    const after = w.everySent.length;
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(w.everySent.length).toBe(after); // once
    expect(creates(w)).toBe(0);
  });

  it('WhatsApp window closed at the time: missed, told when the window opens', async () => {
    const w = await world({ env: ON });
    await book(w);
    let via: 'template' | 'free' = 'template';
    (w.deps.send as Deps['send']).route = () => ({ via }) as never;
    later(w, 10);
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(w.s().scheduledSends![0]).toMatchObject({ status: 'missed', missedOwed: true });
    via = 'free';
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(w.sent().at(-1)).toMatch(/^I couldn't text you the link for the £20 to Jay at /);
  });

  it('a stopped person is told nothing, then or after START (STOP wins)', async () => {
    const w = await world({ env: ON });
    await book(w);
    const s = w.s();
    s.profile.paused = true;
    w.deps.store.put(s);
    later(w, 10);
    await sendLaterTick(w.deps, w.deps.clock.now());
    await w.say('STOP');
    await w.say('START');
    const before = w.everySent.length;
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(w.everySent.slice(before).some((t) => t.includes("couldn't text you the link"))).toBe(false);
  });

  it('window closed at the time, then STOP and START: the owed line is never sent', async () => {
    const w = await world({ env: ON });
    await book(w);
    let via: 'template' | 'free' = 'template';
    (w.deps.send as Deps['send']).route = () => ({ via }) as never;
    later(w, 10);
    await sendLaterTick(w.deps, w.deps.clock.now());
    via = 'free';
    await w.say('STOP');
    await w.say('START');
    const before = w.everySent.length;
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(w.everySent.slice(before).some((t) => t.includes("couldn't text you the link"))).toBe(false);
  });

  it('a firing that throws is never "done"', async () => {
    const w = await world({ env: { ...ON, SEND_MONEY_PER_DAY: '1' } });
    await book(w);
    const s = w.s();
    s.sends = [{ id: 'x', paymentId: 'p', amountMinor: 100, day: TODAY as never, at: w.deps.clock.now().toISOString() as never, status: 'sent' } as SendRecord];
    w.deps.store.put(s);
    const real = w.deps.send;
    let fail = true;
    const wrapped = (async (...a: Parameters<Deps['send']>) => { if (fail) { fail = false; throw new Error('provider down'); } return real(...a); }) as Deps['send'];
    w.deps.send = Object.assign(wrapped, { route: real.route });
    later(w, 10);
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(w.s().scheduledSends![0].status).toBe('missed');
    expect(creates(w)).toBe(0);
  });
});

describe('R2-2: bank details typed with a send while no bank can pay are never kept or texted back', () => {
  it('the waiting send holds the plain sentence only', async () => {
    const w = await world({ link: 'none', env: { MULTI_BANK_ENABLED: '1' } });
    const reply = await w.say(`send £30 to Muhammad Usman 20-10-30 ${ACCOUNT}`);
    expect(reply).toBe(copy.NEEDS_BANK_LINK);
    expect(w.s().sendWaiting?.text).toBe('send £30 to Muhammad Usman');
    expect(JSON.stringify(w.s())).not.toContain(ACCOUNT);
    expect(w.everySent.some((t) => t.includes(ACCOUNT) || t.includes('20-10-30'))).toBe(false);
  });
});

describe('R2-6: a restated send in another currency is not the YES', () => {
  it('"send $20 to Jay" at a £20 read-back sets nothing up', async () => {
    const w = await world();
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    const reply = await w.say('send $20 to Jay');
    await w.flush();
    expect(creates(w)).toBe(0);
    expect(reply).not.toContain('Tap to approve');
  });

  it('"send £20 to Jay" restated in pounds still is (owner rule)', async () => {
    const w = await world();
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    expect(await w.say('send £20 to Jay')).toContain('Tap to approve the £20 to Jay');
  });
});

describe('R2-8: a booked payment\'s approval link is masked in the thread', () => {
  it('the person gets the link; the thread keeps the stand-in', async () => {
    const w = await world({ env: ON });
    await book(w);
    later(w, 10);
    await sendLaterTick(w.deps, w.deps.clock.now());
    await w.flush();
    expect(w.everySent.some((t) => t.includes(LINK_URL))).toBe(true);
    expect(w.sent().some((t) => t.includes(LINK_URL))).toBe(false);
    expect(w.sent().some((t) => t.startsWith("It's time for the £20 to Jay you booked.\n") && t.includes(copy.LINK_STAND_IN))).toBe(true);
  });
});

describe('R2-9: a failed send of the approval link keeps the payment pending', () => {
  it('never "Nothing was sent", the record stays pending and is watched', async () => {
    const w = await world({ statuses: ['PAYMENT_STATUS_EXECUTED'] });
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    const real = w.deps.send;
    w.deps.send = Object.assign((async (...a: Parameters<Deps['send']>) => {
      if (String(a[2]).includes(LINK_URL)) throw new Error('timeout after the provider took it');
      return real(...a);
    }) as Deps['send'], { route: real.route });
    const reply = await w.say('YES');
    expect(reply).not.toContain('Nothing was sent');
    expect(w.s().sends!.at(-1)!.status).toBe('pending');
    await w.flush();
    expect(w.s().sends!.at(-1)!.status).toBe('sent'); // the status check ran
  });
});

describe('R7-4: STOP from a paying person', () => {
  const paying = (w: World) => {
    const s = w.s();
    s.profile.subscription = { subscriptionId: 'sub_1', customerId: 'cus_1', status: 'active', cancelAtPeriodEnd: false, eventAt: 1, currentPeriodEnd: new Date(w.deps.clock.now().getTime() + 20 * 86_400_000).toISOString() };
    w.deps.store.put(s);
  };

  it('the STOP confirmation and the stopped HELP say the subscription is still on and how to cancel it', async () => {
    const w = await world();
    paying(w);
    const stop = await w.say('STOP');
    expect(stop).toBe(`${optedOut()}\n${stopBillingLine()}`);
    expect(await w.say('HELP')).toBe(`${stoppedHelp()}\n${stopBillingLine()}`);
  });

  it('BILLING is answered while stopped, as an opt-out kind the sender allows', async () => {
    const w = await world();
    paying(w);
    await w.say('STOP');
    const reply = await w.say('BILLING');
    expect(reply).not.toBe('');
    expect(w.s().outbox.at(-1)!.kind).toBe('optout');
  });

  it('a person who never paid gets the plain STOP line', async () => {
    const w = await world();
    const s = w.s();
    delete s.profile.paidAt;
    w.deps.store.put(s);
    expect(await w.say('STOP')).toBe(optedOut());
  });
});

describe('R7-15: STOP then START keeps a pause the person set', () => {
  it('paused, STOP, START: still paused', async () => {
    const w = await world();
    await w.say('pause');
    expect(w.s().profile.paused).toBe(true);
    await w.say('STOP');
    await w.say('START');
    expect(w.s().profile.stopped).toBe(false);
    expect(w.s().profile.paused).toBe(true);
  });

  it('not paused, STOP, START: not paused', async () => {
    const w = await world();
    await w.say('STOP');
    await w.say('START');
    expect(w.s().profile.paused).toBe(false);
  });
});
