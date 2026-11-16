// Terra's second live iMessage test of run 10 (16 Nov 2026, live e9f4e299): two defects, each with its failing test first.
//  A8. A receipt photo, then "pause" within 5 s: LoopMessage delivered "pause" first, so the photo arrived paused and was never answered.
//  C10. "I want to buy a new phone" (a find), then "save £500 for it by March": Stash asked "What's it for?" (the phone was lost).
// (A4, a photo more than 6 s behind "split this with Alex", is covered by the longer PHOTO_TEXT_WAIT_MS in photoWait.spec.ts.)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound, PAUSE_PHOTO_GRACE_MS, photoBeforePause } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { photosRead } from '../src/server/inbound';
import { goalNameFromBefore } from '../src/brain/topicTurn';
import { signUp } from './support/signUp';
import type { Deps, VisionImage } from '../src/types';

const MON = '2026-11-09';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
const IMAGES: VisionImage[] = [{ bytes: JPEG, contentType: 'image/jpeg' }];
const L = (name: string, price: number) => ({ name, quantity: 1, unit_price: price, line_total: price });
const LIDL = { kind: 'receipt', screenshot: null, receipt: { merchant: 'Lidl', total: 9.3, currency: 'GBP', date: MON, line_items: [L('Eggs', 2.1), L('Rice', 3.2), L('Cheese', 4.0)], tax: 0, service: 0, discount: 0, loyalty_scheme: null } };

beforeEach(() => { vi.stubEnv('MEDIA_ENABLED', '1'); });
afterEach(() => vi.unstubAllEnvs());

async function world() {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = new FakeLlm({ classify: null, vision: () => LIDL });
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'answered';
  state.txns = state.txns.filter((t) => t.date < addDays(MON, -7));
  refresh(state, clock.now());
  store.put(state);
  clock.set(londonAt(MON, '12:00').toISOString());
  const s = () => store.require(userId);
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  const photo = async () => (await handleInbound(deps, { userId, text: '', channel: 'simulator', images: IMAGES })).map((m) => m.text);
  const wait = (ms: number) => clock.set(new Date(clock.now().getTime() + ms).toISOString());
  return { s, say, photo, wait, clock };
}

describe('A8. a photo sent just before "pause" is still answered', () => {
  it('"pause", then the photo 3 s later (+ the 8 s photo wait): the receipt is read; the person stays paused', async () => {
    const w = await world();
    expect((await w.say('pause'))[0]).toMatch(/^Paused/);
    expect(w.s().profile.pausedAt).toBeDefined();
    w.wait(11_000);
    const out = await w.photo();
    expect(out.join(' ')).toMatch(/Lidl/);
    expect(out.join(' ')).toMatch(/£9\.30/);
    expect(w.s().profile.paused).toBe(true);
    expect((await w.say('what can I spend today'))[0]).toMatch(/paused/i);
    const back = await w.say('RESUME');
    expect(back[0]).toMatch(/Welcome back/);
    expect(w.s().profile.pausedAt).toBeUndefined();
  });
  it('a photo past the grace is not read (paused exactly as before)', async () => {
    const w = await world();
    await w.say('pause');
    w.wait(PAUSE_PHOTO_GRACE_MS + 1);
    const out = await w.photo();
    expect(out.join(' ')).not.toMatch(/Lidl/);
  });
  it('photosRead lets the photo be fetched only inside the grace, never for STOP', async () => {
    const w = await world();
    await w.say('pause');
    const now = w.clock.now();
    expect(photosRead(w.s(), '', now)).toBe(true);
    expect(photosRead(w.s(), '', new Date(now.getTime() + PAUSE_PHOTO_GRACE_MS + 1))).toBe(false);
    expect(photoBeforePause({ profile: { pausedAt: now.toISOString(), stopped: true } }, now, true)).toBe(false);
    expect(photoBeforePause({ profile: { pausedAt: now.toISOString() } }, now, false)).toBe(false);
    expect(photoBeforePause({ profile: {} }, now, true)).toBe(false);
  });
});

describe('C10. "save £500 for it" names the thing just said', () => {
  beforeEach(() => { vi.stubEnv('CONVO_TOPIC_ENABLED', '1'); });

  it('after "I want to buy a new phone", the goal is the new phone (no "What\'s it for?")', async () => {
    const w = await world();
    await w.say('I want to buy a new phone');
    w.wait(20_000);
    const out = await w.say('save £500 for it by March');
    expect(out.join(' ')).not.toMatch(/What's it for/);
    const flow = w.s().flow as { type: string; draft: { name?: string; target?: number } } | undefined;
    expect(flow?.type).toBe('goal');
    expect(flow?.draft.name).toMatch(/^New phone$/i);
    expect(flow?.draft.target).toBe(50000);
  });
  it('switch off, or nothing said before, or past TOPIC_LIVE_MS: asked as before', async () => {
    const w = await world();
    await w.say('I want to buy a new phone');
    w.wait(31 * 60 * 1000);
    expect((await w.say('save £500 for it by March')).join(' ')).toMatch(/What's it for/);
  });
  it('the NEWEST thing named wins over an older live subject (live check: a Paris trip named the phone goal)', async () => {
    const w = await world();
    await w.say('im thinking of going to paris');
    w.wait(25 * 60 * 1000);
    await w.say('I want to buy a new phone');
    w.wait(20_000);
    await w.say('save £500 for it by March');
    expect((w.s().flow as { draft: { name?: string } } | undefined)?.draft.name).toMatch(/^New phone$/i);
  });
  it('goalNameFromBefore: only "for it / that / this"; a named goal keeps its own name', () => {
    const now = new Date('2026-11-09T12:00:00Z');
    const state = { inbox: [{ text: 'I want to buy a new phone', at: '2026-11-09T11:59:00Z' }] } as never;
    expect(goalNameFromBefore(state, 'save £500 for it by March', now, MON)).toMatch(/new phone/i);
    expect(goalNameFromBefore(state, 'save £500 by March', now, MON)).toBeUndefined();
    expect(goalNameFromBefore({ inbox: [{ text: 'spent £8 on lunch', at: '2026-11-09T11:59:00Z' }] } as never, 'save £500 for it', now, MON)).toBeUndefined();
  });
});
