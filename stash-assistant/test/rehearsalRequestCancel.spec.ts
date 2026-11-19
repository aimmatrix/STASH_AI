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
  return { say, s: () => store.require(userId) };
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
