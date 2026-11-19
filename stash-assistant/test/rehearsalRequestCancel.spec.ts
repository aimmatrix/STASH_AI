// Rehearsal fix 7 (19 Nov live run): "cancel my request" when the £20 request was still waiting for pay-back details (never made, no
// link sent) said "Done. Your £20 request is cancelled and its link no longer works." It now says what is true. A request that was made
// keeps its line.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { checkMessage } from '../src/copy/format';
import { signUp } from './support/signUp';
import { claimRequest } from '../src/request/token';
import type { Deps } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

async function world() {
  vi.stubEnv('SPLIT_ENABLED', '1');
  vi.stubEnv('REQUESTS_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.example', log: () => {} };
  const { userId } = await signUp(deps, { name: 'Sam Carter', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-09', '12:00').toISOString());
  const say = async (text: string) => {
    clock.set(new Date(clock.now().getTime() + 60_000).toISOString());
    const out = await handleInbound(deps, { userId, text, channel: 'simulator' });
    for (const m of out) expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    return out.map((m) => m.text).join('\n');
  };
  /** The payer taps "I've paid" on the request page for this amount (request/token.ts claimRequest). */
  const markPaid = (minor: number) => {
    const st = store.require(userId);
    const r = st.requests?.find((x) => x.amountMinor === minor && x.status === 'open');
    if (!r || claimRequest(r, clock.now()) !== 'claimed') throw new Error('no open request to mark');
    store.put(st);
  };
  return { say, s: () => store.require(userId), markPaid };
}

describe('rehearsal 7: cancelling a request that was never made says so', () => {
  it('waiting for pay-back details, then "cancel my request": nothing was made, no link was sent; the details later make nothing', async () => {
    const w = await world();
    expect(await w.say('can you create me a request for £20')).toMatch(/^I'll make your £20 request as soon as I know where the money should go\./);
    await w.say('never mind');
    const done = await w.say('cancel my request');
    process.stderr.write(`REPLY cancel: ${done}\n`);
    expect(done).toBe("Okay, I won't make your £20 request. It was still waiting for your pay-back details, so no link was sent.");
    expect(done).not.toMatch(/no longer works|—/);
    expect(w.s().requests?.[0]).toMatchObject({ status: 'cancelled' });
    expect(w.s().requests?.[0].waitsForDetails).toBeUndefined();
    await w.say('04-00-04 12345678 Sam Carter');
    expect(await w.say('yes')).not.toMatch(/request/i);
  });

  it('a request that was made keeps its line', async () => {
    const w = await world();
    await w.say('04-00-04 12345678 Sam Carter');
    await w.say('yes');
    await w.say('request £20 for tickets');
    expect(await w.say('cancel my request')).toBe('Done. Your £20 request for tickets is cancelled and its link no longer works.');
  });
});

// Small nits (19 Nov 2026): "cancel my request" cancelled the newest request even when the payer had already marked it as paid.
describe('cancel my request: the newest one not marked as paid', () => {
  async function made() {
    const w = await world();
    await w.say('04-00-04 12345678 Sam Carter');
    await w.say('yes');
    await w.say('request £15 for lunch');
    await w.say('request £20 for tickets');
    return w;
  }
  const status = (w: Awaited<ReturnType<typeof world>>) => Object.fromEntries((w.s().requests ?? []).map((r) => [r.amountMinor, r.status]));

  it('the newest is marked as paid: the one before it is cancelled, the paid one is left alone', async () => {
    const w = await made();
    w.markPaid(2000);
    expect(await w.say('cancel my request')).toBe('Done. Your £15 request for lunch is cancelled and its link no longer works.');
    expect(status(w)).toEqual({ 1500: 'cancelled', 2000: 'claimed' });
  });

  it('every open request is marked as paid: says so, nothing changes', async () => {
    const w = await made();
    w.markPaid(2000);
    w.markPaid(1500);
    const before = JSON.stringify(w.s().requests);
    expect(await w.say('cancel my request')).toBe("Your requests are all marked as paid, so I haven't cancelled any.");
    expect(JSON.stringify(w.s().requests)).toBe(before);
  });

  it('only one, marked as paid: names it, nothing changes', async () => {
    const w = await world();
    await w.say('04-00-04 12345678 Sam Carter');
    await w.say('yes');
    await w.say('request £20 for tickets');
    w.markPaid(2000);
    expect(await w.say('cancel my latest request')).toBe("Your £20 request for tickets is marked as paid, so I haven't cancelled it.");
    expect(status(w)).toEqual({ 2000: 'claimed' });
  });

  it('none marked as paid: the newest is cancelled, as before', async () => {
    const w = await made();
    expect(await w.say('cancel my request')).toBe('Done. Your £20 request for tickets is cancelled and its link no longer works.');
    expect(status(w)).toEqual({ 1500: 'open', 2000: 'cancelled' });
  });
});
