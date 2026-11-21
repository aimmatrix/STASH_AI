// Task 13.1 through the WIRED router: the photo, then "yes" / "no" / "undo" as texts (brain/router.ts handleFlow case 'screenshot',
// describeChange and performUndo case 'screenshot_batch').
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import * as sc from '../src/copy/screenshot';
import { signUp } from './support/signUp';
import type { Deps, OutboundMessage, VisionImage } from '../src/types';

const MON = '2026-11-09';
const TUE = '2026-11-10';
const WED = '2026-11-11';
const IMAGES: VisionImage[] = [{ bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]), contentType: 'image/png' }];
const on = () => { vi.stubEnv('MEDIA_ENABLED', '1'); vi.stubEnv('SCREENSHOT_ENABLED', '1'); };
afterEach(() => vi.unstubAllEnvs());

const row = (merchant: string, amount: number, o: Record<string, unknown> = {}) =>
  ({ merchant, amount, currency: null, date: WED, direction: 'expense', category: 'Food', confidence: 0.95, isSubscription: false, cycle: null, ...o });
const MONZO = {
  kind: 'bank_screenshot', receipt: null,
  screenshot: { transactions: [row('Pret A Manger', 5.4), row('Tesco', 12.8), row('Costa Coffee', 3.2, { date: TUE }), row('Salary', 1850, { direction: 'income' })], balance: null },
};

async function world() {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = new FakeLlm({ vision: () => MONZO });
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'answered';
  state.txns = state.txns.filter((t) => t.date < addDays(MON, -7));
  refresh(state, clock.now());
  store.put(state);
  clock.set(londonAt(WED, '12:00').toISOString());
  const s = () => store.require(userId);
  const photo = () => handleInbound(deps, { userId, text: '', channel: 'simulator', images: IMAGES });
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  const week = () => { const d = refresh(s(), clock.now()).day; return d.spentBeforeToday + d.spentToday; };
  return { store, clock, s, photo, say, week };
}
const texts = (ms: OutboundMessage[]) => ms.map((m) => m.text);
function clean(messages: OutboundMessage[]) {
  for (const m of messages) expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
}

describe('the answer to "Add them?" through the router', () => {
  it('yes adds the batch; one "undo" takes every row of it back out; a second "undo" changes nothing', async () => {
    on();
    const w = await world();
    const before = w.week();
    const kept = structuredClone(w.s().txns);
    expect(texts(await w.photo())).toEqual(['I read 3 payments, £21.40, yesterday and today. I left out money coming in. Add them?']);
    const yes = await w.say('yes');
    expect(yes).toHaveLength(1);
    expect(yes[0].text).toMatch(/^Added 3 payments, £21\.40\. /);
    clean(yes);
    expect(w.week()).toBe(before + 2140);
    const undo = await w.say('undo');
    expect(undo[0].text).toMatch(/^Removed the 3 payments from your screenshot, £21\.40\. /);
    clean(undo);
    expect(w.s().txns).toEqual(kept);
    expect(w.week()).toBe(before);
    await w.say('undo');
    expect(w.s().txns).toEqual(kept);
  });

  it('after something else has happened, "undo" names the batch and "undo the £21.40" takes it back', async () => {
    on();
    const w = await world();
    const before = w.week();
    await w.photo();
    await w.say('yes');
    await w.say('spent £4 on a sandwich');
    expect(w.week()).toBe(before + 2140 + 400);
    // "undo" now means the sandwich (the newest change); "undo the one before" or the batch by its amount reaches the batch.
    const out = await w.say('undo the £21.40');
    expect(out[0].text).toMatch(/^Removed the 3 payments from your screenshot, £21\.40\. /);
    expect(w.week()).toBe(before + 400);
  });

  it('no adds nothing; another message drops the question and a later "yes" adds nothing', async () => {
    on();
    const w = await world();
    const before = w.week();
    await w.photo();
    expect(texts(await w.say('no'))).toEqual([sc.SCREENSHOT_NOT_ADDED_LINE]);
    expect(w.s().flow).toBeUndefined();
    await w.photo();
    await w.say('how am i doing');
    expect(w.s().flow).toBeUndefined();
    await w.say('yes');
    expect(w.week()).toBe(before);
  });

  it('"add them all" and "go on then" are a yes through the router', async () => {
    on();
    for (const words of ['add them all', 'go on then']) {
      const w = await world();
      const before = w.week();
      await w.photo();
      const out = await w.say(words);
      expect(out[0].text, words).toMatch(/^Added 3 payments, £21\.40\. /);
      expect(w.week()).toBe(before + 2140);
    }
  });

  it('photo Wed 23:50, yes Thu 00:05: Tuesday\'s row is named as another day, not as counted', async () => {
    on();
    const w = await world();
    w.clock.set(londonAt(WED, '23:50').toISOString());
    const before = w.week();
    await w.photo();
    w.clock.set(londonAt('2026-11-12', '00:05').toISOString());
    const yes = await w.say('yes');
    expect(yes[0].text).toMatch(/^Added 2 payments, £18\.20\. 1 is from another day now, so I left it out\. /);
    expect(w.week()).toBe(before + 1820);
  });

// (Owner test, 21 Nov 2026, brain/shelf.ts: a late answer to the question that is still the last thing said answers it, up to SHELF_KEEP_MS.)
  it('a yes after 30 minutes, nothing said since, still adds them', async () => {
    on();
    const w = await world();
    const before = w.week();
    await w.photo();
    w.clock.set(londonAt(WED, '12:31').toISOString());
    await w.say('yes');
    expect(w.week()).not.toBe(before);
  });

  it('SCREENSHOT_ENABLED switched off between the question and the yes: nothing added', async () => {
    on();
    const w = await world();
    const before = w.week();
    await w.photo();
    vi.stubEnv('SCREENSHOT_ENABLED', '');
    await w.say('yes');
    expect(w.s().flow).toBeUndefined();
    expect(w.week()).toBe(before);
  });
});
