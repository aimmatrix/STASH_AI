// Live test (17 Nov, Terra R7): with two "dinner" splits open,
//   "cancel that split"                     -> listed every open split; "that" now means the one just made (within the hour)
//   "cancel the £30 dinner split with Jay"  -> was read as a NEW £30 split "for the cancel the dinner"; now cancels the £30 one
//   "cancel the dinner split"               -> "You have 2 splits open: dinner and dinner" (no way to pick); now told apart by amount
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { parseSplit } from '../src/brain/rules';
import { signUp } from './support/signUp';
import type { Deps, OutboundMessage } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

async function world() {
  vi.stubEnv('SPLIT_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.example' };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-09', '12:00').toISOString());
  const s = () => store.require(userId);
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m: OutboundMessage) => {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    return m.text;
  });
  const later = (minutes: number) => clock.set(new Date(clock.now().getTime() + minutes * 60_000).toISOString());
  const open = () => (s().splits ?? []).filter((x) => !x.cancelledAt).map((x) => `${x.label} ${x.totalMinor}`);
  return { s, say, later, open };
}

async function twoDinners() {
  const w = await world();
  await w.say('split £60 dinner with Priya');
  await w.say('yes');
  w.later(10);
  await w.say('split £30 dinner with Jay');
  await w.say('yes');
  expect(w.open()).toEqual(['dinner 6000', 'dinner 3000']);
  return w;
}

describe('reading a cancel', () => {
  it('an amount before the label is a cancel, never a new split', () => {
    expect(parseSplit('cancel the £30 dinner split with Jay')).toEqual({ kind: 'cancel', label: 'dinner', name: 'Jay', totalMinor: 3000 });
    expect(parseSplit('cancel the £30 dinner split')).toEqual({ kind: 'cancel', label: 'dinner', totalMinor: 3000 });
    expect(parseSplit('cancel that split')).toEqual({ kind: 'cancel', ref: 'that' });
    expect(parseSplit('cancel the dinner split')).toEqual({ kind: 'cancel', label: 'dinner' });
    expect(parseSplit('cancel split £30 dinner with Jay')).toBeNull();
  });
});

describe('cancelling one of two dinner splits', () => {
  it('"cancel that split" just after making one cancels that one', async () => {
    const w = await twoDinners();
    expect(await w.say('cancel that split')).toEqual(["Cancelled the dinner split. Its page won't work any more, and the payment stays in your spending."]);
    expect(w.open()).toEqual(['dinner 6000']);
  });

  it('"cancel that split" hours later still asks which', async () => {
    const w = await twoDinners();
    w.later(120);
    const out = await w.say('cancel that split');
    expect(out[0]).toMatch(/^You have 2 splits open/);
    expect(w.open()).toHaveLength(2);
  });

  it('"cancel the £30 dinner split with Jay" cancels the £30 one', async () => {
    const w = await twoDinners();
    expect(await w.say('cancel the £30 dinner split with Jay')).toEqual(["Cancelled the dinner split. Its page won't work any more, and the payment stays in your spending."]);
    expect(w.open()).toEqual(['dinner 6000']);
    expect(w.s().splits).toHaveLength(2); // no new split was made
  });

  it('"cancel the dinner split" tells the two apart, and the example works', async () => {
    const w = await twoDinners();
    const out = await w.say('cancel the dinner split');
    expect(out).toEqual(['You have 2 splits open: dinner (£60 with Priya) and dinner (£30 with Jay). Say which, like "cancel the £60 dinner split".']);
    expect(await w.say('cancel the £60 dinner split')).toEqual(["Cancelled the dinner split. Its page won't work any more, and the payment stays in your spending."]);
    expect(w.open()).toEqual(['dinner 3000']);
  });

  it('"cancel the split with Jay" still works by name', async () => {
    const w = await twoDinners();
    await w.say('cancel the split with Jay');
    expect(w.open()).toEqual(['dinner 6000']);
  });
});

// Live test (17 Nov, Terra R7c): "undo the £24 on dinner" after making (and cancelling) a £24 split said "I can't find that to undo".
describe('naming the spend a split logged', () => {
  it('"undo the £24 on dinner" takes back the split and its £24, even after it was cancelled', async () => {
    const w = await world();
    const spentBefore = refresh(w.s(), new Date()).day.spentToday;
    await w.say('split £24 dinner with Jay');
    await w.say('yes');
    await w.say('cancel that split');
    const out = await w.say('undo the £24 on dinner');
    expect(out[0]).toMatch(/^Removed the dinner split and the £24 on dinner\./);
    expect(w.s().splits ?? []).toHaveLength(0);
    expect(w.s().txns.some((t) => t.amount === -2400)).toBe(false);
    expect(refresh(w.s(), new Date()).day.spentToday).toBe(spentBefore);
  });

  it('a wrong amount still says it cannot find it', async () => {
    const w = await world();
    await w.say('split £24 dinner with Jay');
    await w.say('yes');
    expect(await w.say('undo the £25 on dinner')).toEqual(["I can't find that to undo, so I haven't changed anything."]);
    expect(w.s().splits).toHaveLength(1);
  });
});

