// SEND_LATER_ENABLED=1 (owner request, 17 Nov 2026): "send £20 to Jay tomorrow by 11am" books the payment; the approval link is texted at
// that time (a timer of its own, to the millisecond; the tick catches up), at most once; "scheduled payments" lists, "cancel 1" cancels.
// Plus the 17 Nov duplicate fix: payments settled together are told in ONE message.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DETAILS, LINK_URL, TODAY, world, type World } from './support/sendWorld';
import { readWhen, whenWords } from '../src/brain/sendWhen';
import { readSendSentence, sendMoneyTick } from '../src/brain/sendMoneyTurn';
import { fireDueBookings, sendLaterTick, startSendLaterTimer, stopSendLaterTimer } from '../src/brain/sendLater';
import { tickAll } from '../src/scheduler/scheduler';
import { localAt } from '../src/clock';
import * as copy from '../src/copy/sendMoney';
import type { SendRecord, WaitTimers } from '../src/types';

afterEach(() => { stopSendLaterTimer(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const ON = { SEND_LATER_ENABLED: '1' };
const creates = (w: World) => w.calls.filter((c) => c.path === '/payment_initiation/payment/create').length;
const isSend = (r: string) => !!readSendSentence(r.replace(/^schedule\s+/i, 'send '));

describe('reading the time (brain/sendWhen.ts)', () => {
  const now = localAt('2026-11-17', '18:40'); // a Tuesday
  const tz = 'Europe/London';
  const at = (t: string) => { const w = readWhen(t, now, tz, isSend); return w && typeof w === 'object' ? { rest: w.rest, due: w.dueAt.toISOString(), target: w.targetAt?.toISOString() } : w; };

  it.each([
    ['send Jay test £20 tomorrow by 11am', 'send Jay test £20', localAt('2026-11-18', '10:45'), localAt('2026-11-18', '11:00')],
    ['send £20 to Jay in 1 minute', 'send £20 to Jay', new Date(now.getTime() + 60_000), undefined],
    ['pay Jay £5 in 30 seconds', 'pay Jay £5', new Date(now.getTime() + 30_000), undefined],
    ['send £20 to Jay at 3pm tomorrow', 'send £20 to Jay', localAt('2026-11-18', '15:00'), undefined],
    ['tomorrow at 11 send £20 to Jay', 'send £20 to Jay', localAt('2026-11-18', '11:00'), undefined],
    ['send £20 to Jay on friday', 'send £20 to Jay', localAt('2026-11-20', '09:00'), undefined],
    ['send £20 to Jay at 7', 'send £20 to Jay', localAt('2026-11-17', '19:00'), undefined], // 7am gone: 7pm
    ['send £20 to Jay tonight', 'send £20 to Jay', localAt('2026-11-17', '20:00'), undefined],
    ['send £20 to Jay for dinner tomorrow at 8pm', 'send £20 to Jay for dinner', localAt('2026-11-18', '20:00'), undefined],
    ['send £20 to Jay at 11.30am', 'send £20 to Jay', localAt('2026-11-18', '11:30'), undefined], // gone today: tomorrow
    ['schedule £20 to Jay in half an hour', 'schedule £20 to Jay', new Date(now.getTime() + 30 * 60_000), undefined],
  ])('%s', (text, rest, due, target) => {
    expect(at(text)).toEqual({ rest, due: due.toISOString(), target: target?.toISOString() });
  });

  it('a time already gone on a named day is past; too far ahead is refused; no time is null', () => {
    expect(at('send £20 to Jay today at 9am')).toBe('past');
    expect(at('send £20 to Jay in 40 days')).toBe('too_far');
    expect(at('send £20 to Jay')).toBeNull();
    expect(at('what can I spend today')).toBeNull(); // not a send: never ours
  });

  it('says when plainly', () => {
    expect(whenWords(new Date(now.getTime() + 60_000), now, tz)).toBe('in 1 minute (6:41pm)');
    expect(whenWords(localAt('2026-11-18', '10:45'), now, tz)).toBe('tomorrow at 10:45am');
    expect(whenWords(localAt('2026-11-20', '09:00'), now, tz)).toBe('on Friday at 9am');
  });

  it('"Jay Tomorrow" is never a payee, switch on or off', () => {
    expect(readSendSentence('send £20 to Jay tomorrow')).toBeNull();
  });
});

describe('booking a payment for later', () => {
  it('the whole path: read-back with the time, YES books it (nothing at Plaid), the link goes at the time, once', async () => {
    const w = await world({ env: ON });
    const ask = await w.say('send £20 to Jay tomorrow by 11am');
    expect(ask).toBe("What's Jay's sort code, account number and the name on their account?");
    const back = await w.say(DETAILS);
    expect(back).toContain('by 11am tomorrow?');
    expect(back).toContain("Reply YES and I'll text you the link tomorrow at 10:45am, so you can approve it in your bank before 11am.");
    const yes = await w.say('YES');
    expect(yes).toMatch(/^Booked\. I'll text you the link for £20 to Jay tomorrow at 10:45am\./);
    expect(creates(w)).toBe(0);
    expect(w.s().scheduledSends).toHaveLength(1);
    expect(w.s().scheduledSends![0]).toMatchObject({ status: 'waiting', amountMinor: 2000, dueAt: localAt('2026-11-17', '10:45').toISOString() });

    // A minute early: nothing.
    w.at('2026-11-17', '10:44');
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(creates(w)).toBe(0);

    w.at('2026-11-17', '10:45');
    const before = w.sent().length;
    await sendLaterTick(w.deps, w.deps.clock.now());
    await w.flush();
    expect(creates(w)).toBe(1);
    const fired = w.sent().slice(before);
    expect(fired[0]).toMatch(/^It's time for the £20 to Jay you booked\.\nTap to approve the £20 to Jay in your bank: /);
    expect(w.everySent.some((t) => t.includes(LINK_URL))).toBe(true);
    expect(w.s().scheduledSends![0].status).toBe('done');

    // Never twice.
    await sendLaterTick(w.deps, w.deps.clock.now());
    await fireDueBookings(w.deps, w.deps.clock.now());
    expect(creates(w)).toBe(1);
  });

  it('a saved payee: "in 1 minute" reads back, books, and the timer fires it at the minute (not the next tick)', async () => {
    const w = await world({ env: ON });
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    await w.say('YES');
    await w.flush();
    const made = creates(w);
    // A fake timer: records what is armed and lets the test run it.
    const armed: { fn: () => void; ms: number }[] = [];
    const t: WaitTimers = { set: (fn, ms) => { armed.push({ fn, ms }); return armed.length; }, clear: () => {}, now: () => w.deps.clock.now().getTime() };
    startSendLaterTimer(w.deps, t);
    const back = await w.say('send £5 to Jay in 1 minute');
    expect(back).toContain('in 1 minute (12:01pm)?');
    expect(await w.say('YES')).toMatch(/^Booked\. I'll text you the link for £5 to Jay in 1 minute \(12:01pm\)\./);
    expect(armed.at(-1)!.ms).toBe(60_000);
    w.deps.clock.set(new Date(w.deps.clock.now().getTime() + 60_000).toISOString());
    armed.at(-1)!.fn();
    await vi.waitFor(() => expect(creates(w)).toBe(made + 1));
    await w.flush();
    expect(w.sent().some((m) => m.startsWith("It's time for the £5 to Jay you booked."))).toBe(true);
  });

  it('a YES after the time has gone sends the link at once, as an ordinary send', async () => {
    const w = await world({ env: ON });
    await w.say('send £20 to Jay in 1 minute');
    await w.say(DETAILS);
    w.deps.clock.set(new Date(w.deps.clock.now().getTime() + 5 * 60_000).toISOString());
    const yes = await w.say('YES');
    expect(yes).toContain('Tap to approve the £20 to Jay in your bank');
    expect(w.s().scheduledSends ?? []).toHaveLength(0);
  });

  it('"scheduled payments" lists, "cancel 1" cancels, and a cancelled one never fires', async () => {
    const w = await world({ env: ON });
    await w.say('send £20 to Jay tomorrow at 9am');
    await w.say(DETAILS);
    await w.say('YES');
    expect(await w.say('scheduled payments')).toBe('Booked: £20 to Jay, tomorrow at 9am. To stop it, say "cancel 1".');
    expect(await w.say('cancel 1')).toBe('Done. The £20 to Jay is cancelled. Nothing was sent.');
    expect(await w.say('scheduled payments')).toBe('You have no payments booked.');
    w.at('2026-11-17', '09:01');
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(creates(w)).toBe(0);
  });

  it('"cancel the payment" with one booked cancels it, never the billing page', async () => {
    const w = await world({ env: ON });
    await w.say('send £20 to Jay tomorrow at 9am');
    await w.say(DETAILS);
    await w.say('YES');
    expect(await w.say('cancel the payment')).toBe('Done. The £20 to Jay is cancelled. Nothing was sent.');
  });

  it('"cancel the £20 to Jay" picks it by name and amount', async () => {
    const w = await world({ env: ON });
    await w.say('send £20 to Jay tomorrow at 9am');
    await w.say(DETAILS);
    await w.say('YES');
    expect(await w.say('cancel the £20 to Jay')).toBe('Done. The £20 to Jay is cancelled. Nothing was sent.');
  });

  it('every limit is checked again at the time: over the day limit, the message says so and nothing is set up', async () => {
    const w = await world({ env: { ...ON, SEND_MONEY_PER_DAY: '1' } });
    await w.say('send £20 to Jay in 2 hours');
    await w.say(DETAILS);
    await w.say('YES');
    // Use up the day's one payment directly.
    const s = w.s();
    s.sends = [{ id: 'x', paymentId: 'p', amountMinor: 100, day: TODAY as never, at: w.deps.clock.now().toISOString() as never, status: 'sent' } as SendRecord];
    w.deps.store.put(s);
    w.deps.clock.set(new Date(w.deps.clock.now().getTime() + 2 * 3_600_000).toISOString());
    const before = w.sent().length;
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(creates(w)).toBe(0);
    expect(w.sent().slice(before)).toEqual([`It's time for the £20 to Jay you booked.\n${copy.dailyCap(1)}`]);
  });

  it('a person who said STOP meanwhile: nothing set up, nothing sent', async () => {
    const w = await world({ env: ON });
    await w.say('send £20 to Jay in 10 minutes');
    await w.say(DETAILS);
    await w.say('YES');
    const s = w.s();
    s.profile.stopped = true;
    w.deps.store.put(s);
    w.deps.clock.set(new Date(w.deps.clock.now().getTime() + 10 * 60_000).toISOString());
    const before = w.everySent.length;
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(creates(w)).toBe(0);
    expect(w.everySent.length).toBe(before);
    expect(w.s().scheduledSends![0].status).toBe('missed');
  });

  it('found more than two hours late (the service was down): no link, one line', async () => {
    const w = await world({ env: ON });
    await w.say('send £20 to Jay in 10 minutes');
    await w.say(DETAILS);
    await w.say('YES');
    w.deps.clock.set(new Date(w.deps.clock.now().getTime() + 3 * 3_600_000).toISOString());
    await sendLaterTick(w.deps, w.deps.clock.now());
    expect(creates(w)).toBe(0);
    expect(w.sent().at(-1)).toBe('I couldn\'t text you the link for the £20 to Jay at 12:10pm. Nothing was sent. Say "send £20 to Jay" to do it now.');
  });

  it('a flow the person has open at the time is left as it was', async () => {
    const w = await world({ env: ON });
    await w.say('send £20 to Jay in 10 minutes');
    await w.say(DETAILS);
    await w.say('YES');
    await w.say('send £7 to Sam'); // asks for Sam's details: a flow is open
    expect(w.s().flow).toMatchObject({ type: 'send_money', awaiting: 'details' });
    w.deps.clock.set(new Date(w.deps.clock.now().getTime() + 10 * 60_000).toISOString());
    await sendLaterTick(w.deps, w.deps.clock.now());
    await w.flush();
    expect(creates(w)).toBe(1);
    expect(w.s().flow).toMatchObject({ type: 'send_money', awaiting: 'details' });
  });

  it('switch off: "send £20 to Jay tomorrow" is not a send and books nothing', async () => {
    const w = await world();
    const r = await w.say('send £20 to Jay tomorrow');
    expect(r).not.toContain("What's Jay Tomorrow's");
    expect(w.s().scheduledSends ?? []).toHaveLength(0);
  });

  it('the scheduler tick fires it too (tickAll)', async () => {
    const w = await world({ env: ON });
    await w.say('send £20 to Jay in 10 minutes');
    await w.say(DETAILS);
    await w.say('YES');
    w.deps.clock.set(new Date(w.deps.clock.now().getTime() + 10 * 60_000).toISOString());
    await tickAll(w.deps, w.deps.clock.now(), { graceMinutes: 0 } as never);
    await w.flush();
    expect(creates(w)).toBe(1);
  });
});

describe('17 Nov fix: pending payments settled together are told once', () => {
  async function orphans(w: World, n: number, minutesAgo: number): Promise<void> {
    const s = w.s();
    const at = new Date(w.deps.clock.now().getTime() - minutesAgo * 60_000).toISOString();
    s.sends = [...(s.sends ?? []), ...Array.from({ length: n }, (_, i) => ({ id: `o${i}`, paymentId: `pay-o${i}`, amountMinor: 100, day: TODAY, at, status: 'pending' }) as unknown as SendRecord)];
    w.deps.store.put(s);
  }

  it('three £1 payments unseen after a restart: ONE message, not three identical ones', async () => {
    const w = await world({ statuses: ['PAYMENT_STATUS_INPUT_NEEDED'] });
    await orphans(w, 3, 15);
    const before = w.sent().length;
    await sendMoneyTick(w.deps, w.deps.clock.now());
    const out = w.sent().slice(before);
    expect(out).toEqual([`I haven't seen 3 payments go through yet: 3 of £1 to ${copy.SOMEONE}. Your bank app will show them if they do.`]);
    expect(w.s().sends!.every((r) => r.status === 'unknown')).toBe(true);
  });

  it('the same line already sent this hour is not sent again on a later tick', async () => {
    const w = await world({ statuses: ['PAYMENT_STATUS_INPUT_NEEDED'] });
    await orphans(w, 1, 15);
    await sendMoneyTick(w.deps, w.deps.clock.now());
    const s = w.s();
    s.sends!.push({ id: 'late', paymentId: 'pay-late', amountMinor: 100, day: TODAY, at: new Date(w.deps.clock.now().getTime() - 11 * 60_000).toISOString(), status: 'pending' } as unknown as SendRecord);
    w.deps.store.put(s);
    const before = w.sent().length;
    w.deps.clock.set(new Date(w.deps.clock.now().getTime() + 60_000).toISOString());
    await sendMoneyTick(w.deps, w.deps.clock.now());
    expect(w.sent().length).toBe(before);
    expect(w.s().sends!.find((r) => r.id === 'late')!.status).toBe('unknown');
  });

  it('a payment hours old found waiting after a restart is settled quietly', async () => {
    const w = await world({ statuses: ['PAYMENT_STATUS_INPUT_NEEDED'] });
    await orphans(w, 1, 5 * 60);
    const before = w.sent().length;
    await sendMoneyTick(w.deps, w.deps.clock.now());
    expect(w.sent().length).toBe(before);
    expect(w.s().sends![0].status).toBe('unknown');
  });
});
