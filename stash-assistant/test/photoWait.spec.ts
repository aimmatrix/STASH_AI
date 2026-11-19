// Run 10 tasks 26.3 and 26.4 (PHOTO_WAIT_ENABLED=1): the wait after a photo with no words, and words sent just before a photo.
// The inbound path is driven through server/inbound.ts receiveInbound (the lane, the wait, the merge) with FAKE timers (Deps.timers):
// no test sleeps. The image read is mocked at the vision boundary (FakeLlm). PHOTO_SPLIT_ENABLED and SPLIT_ENABLED are on where a test
// splits a receipt.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { flushHeldPhotos, mergePhotos, photoWaitMs, PHOTO_TEXT_WAIT_LIMIT_MS, PHOTO_TEXT_WAIT_MS, PHOTO_WAIT_LIMIT_MS, PHOTO_WAIT_MAX_MS, PHOTO_WAIT_MS, receiveInbound, textWaitMs, isCaptionCommand, type InboundPhotos } from '../src/server/inbound';
import { PHOTO_CONTEXT_BACK_MS, textBeforePhoto } from '../src/brain/splitTurn';
import { MAX_IMAGES } from '../src/media/fetch';
import { landAs } from '../src/bank/banks';
import { signUp } from './support/signUp';
import type { BankSync, Deps, Txn, VisionImage, WaitTimers } from '../src/types';

const MON = '2026-11-09';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
const IMG: VisionImage = { bytes: JPEG, contentType: 'image/jpeg' };

type Line = { name: string; qty: number; unit_price: number | null; line_total: number; loyalty_discount: number };
const L = (name: string, line_total: number): Line => ({ name, qty: 1, unit_price: line_total, line_total, loyalty_discount: 0 });
const TESCO = { kind: 'receipt', screenshot: null, receipt: { merchant: 'Tesco', total: 15.2, currency: 'GBP', date: MON, line_items: [L('Milk', 1.65), L('Bread', 1.4), L('Chicken', 12.15)], tax: 0, service: 0, discount: 0, loyalty_scheme: null } };

const ADD_ASK = "Got your Tesco receipt, 3 items. Add this £15.20 to today's spending?";
const CAPTION_SPLIT = 'Got your Tesco receipt, 3 items. Split £15.20 for Tesco: £7.60 each for you and Jay. Shall I save it?';
const LATE_SPLIT = 'Split £15.20 for Tesco: £7.60 each for you and Jay. Shall I save it?';

const flags = (o: { wait?: boolean; photoSplit?: boolean } = {}) => {
  vi.stubEnv('MEDIA_ENABLED', '1');
  vi.stubEnv('SPLIT_ENABLED', '1');
  if (o.wait !== false) vi.stubEnv('PHOTO_WAIT_ENABLED', '1');
  if (o.photoSplit !== false) vi.stubEnv('PHOTO_SPLIT_ENABLED', '1');
};
afterEach(() => vi.unstubAllEnvs());

/** Fake timers: nothing fires until `advance`. */
function fakeTimers(): WaitTimers & { advance(ms: number): void; pending(): number } {
  let now = 0;
  let id = 0;
  const list = new Map<number, { at: number; fn: () => void }>();
  return {
    set: (fn, ms) => { id += 1; list.set(id, { at: now + ms, fn }); return id; },
    clear: (h) => { list.delete(h as number); },
    now: () => now,
    advance(ms) {
      now += ms;
      for (const [h, t] of [...list.entries()].sort((a, b) => a[1].at - b[1].at)) if (t.at <= now) { list.delete(h); t.fn(); }
    },
    pending: () => list.size,
  };
}

/** A picture message as a route hands it over; `loads` counts each time its pictures are fetched. */
function photos(n = 1) {
  const p = { loads: 0, value: undefined as unknown as InboundPhotos };
  p.value = {
    media: Array.from({ length: n }, (_v, k) => ({ url: `simulator:${k + 1}`, contentType: 'image/jpeg' })),
    loadImages: async () => { p.loads += 1; return { images: Array.from({ length: n }, () => IMG), refused: [] }; },
  };
  return p;
}

async function world(vision: unknown = TESCO) {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = new FakeLlm({ vision: () => vision });
  const timers = fakeTimers();
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), timers };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'answered';
  state.txns = state.txns.filter((t) => t.date < addDays(MON, -7));
  refresh(state, clock.now());
  store.put(state);
  clock.set(londonAt(MON, '12:00').toISOString());
  const s = () => store.require(userId);
  const sent = () => s().outbox.length;
  const start = sent();
  const replies = () => s().outbox.slice(start).map((m) => m.text);
  const send = { flushHeld: async () => 0 };
  const photo = (p = photos()) => receiveInbound(deps, send, { userId, text: '', channel: 'simulator', photos: p.value });
  const text = (t: string) => receiveInbound(deps, send, { userId, text: t, channel: 'simulator' });
  const later = (ms: number) => clock.set(new Date(clock.now().getTime() + ms).toISOString());
  return { store, clock, deps, llm, timers, userId, s, replies, photo, text, later, send };
}

/** Lets queued promise work run (the lane, the brain), without any timer. */
const settle = async () => { for (let k = 0; k < 20; k += 1) await Promise.resolve(); await new Promise((r) => setImmediate(r)); };

describe('settings', () => {
  it('PHOTO_WAIT_MS: 8 s by default, overridable, clamped to 0..20 s; 0 unless PHOTO_WAIT_ENABLED is exactly "1"', () => {
    expect(PHOTO_WAIT_MS).toBe(8000);
    expect(PHOTO_WAIT_MAX_MS).toBe(20000);
    expect(photoWaitMs({ PHOTO_WAIT_ENABLED: '1' })).toBe(8000);
    expect(photoWaitMs({ PHOTO_WAIT_ENABLED: '1', PHOTO_WAIT_MS: '5000' })).toBe(5000);
    expect(photoWaitMs({ PHOTO_WAIT_ENABLED: '1', PHOTO_WAIT_MS: '90000' })).toBe(PHOTO_WAIT_LIMIT_MS);
    expect(photoWaitMs({ PHOTO_WAIT_ENABLED: '1', PHOTO_WAIT_MS: '0' })).toBe(0);
    expect(photoWaitMs({ PHOTO_WAIT_ENABLED: '1', PHOTO_WAIT_MS: '-5' })).toBe(8000);
    for (const v of ['0', 'true', ' 1', '', undefined]) expect(photoWaitMs({ PHOTO_WAIT_ENABLED: v, PHOTO_WAIT_MS: '5000' })).toBe(0);
    expect(PHOTO_CONTEXT_BACK_MS).toBe(60_000);
  });
});

describe('26.3 the wait', () => {
  it('a photo then words inside the window: ONE turn, one reply (the caption path: receipt and its split), one fetch, one read', async () => {
    flags();
    const w = await world();
    const p = photos();
    let photoDone = false;
    const first = w.photo(p).then(() => { photoDone = true; });
    await settle();
    expect(w.replies()).toEqual([]);
    expect(p.loads).toBe(0);
    w.timers.advance(5000);
    await w.text('split this with Jay');
    await first;
    expect(photoDone).toBe(true);
    expect(w.replies()).toEqual([CAPTION_SPLIT]);
    expect(p.loads).toBe(1);
    expect(w.llm.visionCalls).toHaveLength(1);
    expect(w.timers.pending()).toBe(0);
    // One inbound message in the thread: the words (the photo is part of it).
    expect(w.s().inbox.filter((m) => m.at >= londonAt(MON, '12:00').toISOString()).map((m) => m.text)).toEqual(['split this with Jay']);
  });

  it('a photo alone is handled once the wait is over, as today', async () => {
    flags();
    const w = await world();
    let done = false;
    const run = w.photo().then(() => { done = true; });
    await settle();
    w.timers.advance(PHOTO_WAIT_MS - 1);
    await settle();
    expect(done).toBe(false);
    expect(w.replies()).toEqual([]);
    w.timers.advance(1);
    await run;
    expect(w.replies()).toEqual([ADD_ASK]);
  });

  it('two photos then words: one message with both pictures; the timer restarts but never past PHOTO_WAIT_MAX_MS', async () => {
    flags();
    const w = await world();
    const a = photos();
    const b = photos();
    const one = w.photo(a);
    w.timers.advance(7000);
    const two = w.photo(b);
    w.timers.advance(7000); // 14 s: still held (the timer restarted at 7 s)
    await settle();
    expect(w.replies()).toEqual([]);
    await w.text('split this with Jay');
    await Promise.all([one, two]);
    expect(w.llm.visionCalls).toHaveLength(1);
    expect(w.llm.visionCalls[0].images).toHaveLength(2);
    expect(w.replies()).toEqual([CAPTION_SPLIT]);

    // Pictures that keep coming: handled 20 s after the first, whatever.
    const v = await world();
    const runs = [v.photo()];
    v.timers.advance(7000); runs.push(v.photo());
    v.timers.advance(7000); runs.push(v.photo());
    v.timers.advance(5999);
    await settle();
    expect(v.replies()).toEqual([]);
    v.timers.advance(1);
    await Promise.all(runs);
    expect(v.replies()).toEqual(['Got your Tesco receipt, 3 items. Add this £15.20 to today\'s spending?']);
    expect(v.llm.visionCalls[0].images).toHaveLength(3);
  });

  it('never more than MAX_IMAGES pictures in a merged message; the rest are refused as too_many', async () => {
    const merged = mergePhotos([photos(2).value, photos(2).value]);
    expect(merged.media).toHaveLength(4);
    const r = await merged.loadImages();
    expect(r.images).toHaveLength(MAX_IMAGES);
    expect(r.refused).toEqual([{ index: 3, why: 'too_many' }]);
    // A message whose pictures all fall past the cap is never fetched.
    const late = photos(1);
    const r2 = await mergePhotos([photos(3).value, late.value]).loadImages();
    expect(late.loads).toBe(0);
    expect(r2.refused).toEqual([{ index: 3, why: 'too_many' }]);
  });

  it('words after the window: two turns, and "split this" then covers the receipt (26.1)', async () => {
    flags();
    const w = await world();
    const run = w.photo();
    w.timers.advance(PHOTO_WAIT_MS);
    await run;
    expect(w.replies()).toEqual([ADD_ASK]);
    w.later(30_000);
    // Hardening round 4 (rig R3-T3 PHOTO-10) changed this: with the receipt's question waiting, the split text is now held for a photo
    // too; with none, it is answered when the hold ends, as before.
    const held = w.text('split this with Jay');
    w.timers.advance(PHOTO_TEXT_WAIT_MS);
    await held;
    expect(w.replies()).toEqual([ADD_ASK, LATE_SPLIT]);
  });

  it('STOP during the wait: handled alone; the held pictures are dropped, never fetched or read', async () => {
    flags();
    const w = await world();
    const p = photos();
    const held = w.photo(p);
    await w.text('STOP');
    await held;
    w.timers.advance(PHOTO_WAIT_MAX_MS);
    await settle();
    expect(p.loads).toBe(0);
    expect(w.llm.visionCalls).toHaveLength(0);
    expect(w.s().profile.stopped).toBe(true);
    expect(w.replies()).toHaveLength(1);
    expect(w.replies()[0]).not.toMatch(/receipt/i);
  });

  it('"delete my data" during the wait: handled alone, pictures never fetched', async () => {
    flags();
    const w = await world();
    const p = photos();
    const held = w.photo(p);
    await w.text('delete my data');
    await held;
    w.timers.advance(PHOTO_WAIT_MAX_MS);
    await settle();
    expect(p.loads).toBe(0);
    expect(w.llm.visionCalls).toHaveLength(0);
  });

  it('a second person is not affected by the first one\'s held photo', async () => {
    flags();
    const w = await world();
    const held = w.photo();
    // Another person in the same store.
    const { userId: other } = await signUp(w.deps, { name: 'Ali', phone: '+447700900456', personaId: 'sam', consent: true });
    const before = w.store.require(other).outbox.length;
    await receiveInbound(w.deps, w.send, { userId: other, text: 'what can I spend today', channel: 'simulator' });
    expect(w.store.require(other).outbox.length).toBe(before + 1);
    expect(w.replies()).toEqual([]);
    w.timers.advance(PHOTO_WAIT_MS);
    await held;
    expect(w.replies()).toEqual([ADD_ASK]);
  });

  it('order is kept: a text sent BEFORE the photo is answered first', async () => {
    flags();
    const w = await world();
    const t = w.text('what can I spend today');
    const p = w.photo();
    await t;
    w.timers.advance(PHOTO_WAIT_MS);
    await p;
    const r = w.replies();
    expect(r).toHaveLength(2);
    expect(r[1]).toBe(ADD_ASK);
  });

  it('shutdown handles every held photo at once (the onClose hook)', async () => {
    flags();
    const w = await world();
    const held = w.photo();
    await flushHeldPhotos(w.store);
    await held;
    expect(w.replies()).toEqual([ADD_ASK]);
    expect(w.timers.pending()).toBe(0);
  });

  it('PHOTO_WAIT_ENABLED unset: nothing is held (the photo is answered at once, as before)', async () => {
    flags({ wait: false });
    const w = await world();
    await w.photo();
    expect(w.replies()).toEqual([ADD_ASK]);
    expect(w.timers.pending()).toBe(0);
  });

  it('PHOTO_WAIT_MS=0: nothing is held', async () => {
    flags();
    vi.stubEnv('PHOTO_WAIT_MS', '0');
    const w = await world();
    await w.photo();
    expect(w.replies()).toEqual([ADD_ASK]);
    expect(w.timers.pending()).toBe(0);
  });

  it('a stopped or paused person\'s photo is not held (handled exactly as today)', async () => {
    flags();
    const w = await world();
    w.s().profile.paused = true;
    w.store.put(w.s());
    const p = photos();
    await w.photo(p);
    expect(w.timers.pending()).toBe(0);
    expect(p.loads).toBe(0);
  });
});

describe('26.3 review fix: words that are not about the photo are never swallowed as its caption', () => {
  // The held photo is handled alone first (as a picture-only message), then the words as their own turn, in order: what the base did.
  for (const words of ['pause', 'mute', 'pause messages']) {
    it(`"${words}" 2 s after a receipt photo: the receipt question, then the pause (paused, as the base)`, async () => {
      flags();
      const w = await world();
      const held = w.photo();
      w.timers.advance(2000);
      await w.text(words);
      await held;
      expect(w.replies()[0]).toBe(ADD_ASK);
      expect(w.replies()).toHaveLength(2);
      expect(w.s().profile.paused).toBe(true);
      expect(w.timers.pending()).toBe(0);
    });
  }

  for (const words of ['daily off', 'stop the daily message']) {
    it(`"${words}" during the wait: the receipt question, then the daily message is turned off`, async () => {
      flags();
      const w = await world();
      w.s().profile.dailyReminders = true;
      w.store.put(w.s());
      const held = w.photo();
      w.timers.advance(2000);
      await w.text(words);
      await held;
      expect(w.replies()[0]).toBe(ADD_ASK);
      expect(w.replies()).toHaveLength(2);
      expect(w.s().profile.dailyReminders).toBe(false);
    });
  }

  /** The same messages with the wait off (the base: the photo answered at once, then the words as their own turn). */
  async function baseRun(before: string[], words: string, topic = false) {
    flags({ wait: false });
    if (topic) vi.stubEnv('CONVO_TOPIC_ENABLED', '1');
    const b = await world();
    for (const t of before) { await b.text(t); b.later(30_000); }
    await b.photo();
    b.later(2000);
    await b.text(words);
    const out = { replies: b.replies(), txns: b.s().txns.length, topic: b.s().topic, flow: b.s().flow?.type };
    vi.unstubAllEnvs();
    return out;
  }
  async function waitRun(before: string[], words: string, topic = false) {
    flags();
    if (topic) vi.stubEnv('CONVO_TOPIC_ENABLED', '1');
    const w = await world();
    for (const t of before) { await w.text(t); w.later(30_000); }
    const held = w.photo();
    w.timers.advance(2000);
    w.later(2000);
    await w.text(words);
    await held;
    const out = { replies: w.replies(), txns: w.s().txns.length, topic: w.s().topic, flow: w.s().flow?.type, inbox: w.s().inbox.slice(-2).map((m) => m.text) };
    vi.unstubAllEnvs();
    return out;
  }

  it('"undo" during the wait: its own turn after the photo, exactly as with no wait (never swallowed as a caption)', async () => {
    const base = await baseRun(['spent £8 on lunch'], 'undo');
    const got = await waitRun(['spent £8 on lunch'], 'undo');
    expect(got.inbox).toEqual(['', 'undo']);
    expect({ ...got, inbox: undefined }).toEqual({ ...base, inbox: undefined });
    expect(got.replies.length).toBe(3);
  });

  it('"in March" with a live subject during the wait: its own turn after the photo, exactly as with no wait', async () => {
    const base = await baseRun(['I want to go to Dubai'], 'in March', true);
    const got = await waitRun(['I want to go to Dubai'], 'in March', true);
    expect(got.inbox).toEqual(['', 'in March']);
    expect(got.replies).toEqual(base.replies);
    // (Times differ by the 2 s the photo waited.)
    const keep = (t: typeof got.topic) => t && { label: t.label, when: t.when, asked: t.asked, costMinor: t.costMinor };
    expect(keep(got.topic)).toEqual(keep(base.topic));
    expect(got.flow).toEqual(base.flow);
    // Opening reply, the receipt question, then "in March" answered beside it with the receipt question asked again (final
    // review fix 3), so 4 messages, the same as with no wait.
    expect(got.replies).toHaveLength(4);
    expect(keep(got.topic)?.when).toBeTruthy();
  });

  it('"about £1000" with a live subject that asked the cost is its own turn too (an amount answering a question is not a caption)', async () => {
    const base = await baseRun(['I want to go to Dubai', 'in March'], 'about £1000', true);
    const got = await waitRun(['I want to go to Dubai', 'in March'], 'about £1000', true);
    expect(got.inbox).toEqual(['', 'about £1000']);
    expect(got.replies).toEqual(base.replies);
    expect(got.txns).toBe(base.txns);
  });

  it('split words and a caption amount still join the photo (one turn)', async () => {
    flags();
    const w = await world();
    const held = w.photo();
    w.timers.advance(2000);
    await w.text('split this with Jay');
    await held;
    expect(w.replies()).toEqual([CAPTION_SPLIT]);
    const v = await world();
    const h2 = v.photo();
    v.timers.advance(2000);
    await v.text('also spent £4 on coffee');
    await h2;
    expect(v.replies()).toHaveLength(1);
    expect(v.replies()[0]).toMatch(/£4/);
    expect(v.llm.visionCalls).toHaveLength(1);
  });
});

describe('run 10 follow-up: words first, the photo a few seconds later (live iMessage: LoopMessage delivers the text first)', () => {
  const OTHER = { kind: 'other', receipt: null, screenshot: null };

  it('"split this with Jay" then the photo 3 s later: ONE reply, the receipt split (not the coffee logged before)', async () => {
    flags();
    const w = await world();
    await w.text('spent £4 on coffee');
    const before = w.replies().length;
    const held = w.text('split this with Jay');
    await settle();
    expect(w.replies()).toHaveLength(before);
    w.timers.advance(3000);
    await w.photo();
    await held;
    expect(w.replies().slice(before)).toEqual([CAPTION_SPLIT]);
    expect(w.timers.pending()).toBe(0);
    expect(w.s().inbox.slice(-1).map((m) => m.text)).toEqual(['split this with Jay']);
  });

  it('hardening round 3 (rig T5 EDGE-10): a set-up question left asked does not stop the hold: ONE reply, the new photo split', async () => {
    flags();
    const w = await world();
    const st = w.s();
    st.questions[0].status = 'asked';
    st.questions[0].askedAt = w.clock.now().toISOString();
    w.store.put(st);
    await w.text('spent £4 on coffee');
    const before = w.replies().length;
    const held = w.text('split this with Jay');
    await settle();
    expect(w.replies()).toHaveLength(before);
    w.timers.advance(3000);
    await w.photo();
    await held;
    expect(w.replies().slice(before)).toEqual([CAPTION_SPLIT]);
  });

  it('the same with a photo that reads as neither a receipt nor a bank screen: ONE reply (the photo line, then the split question; "this" is the photo, not the coffee, live check 16 Nov)', async () => {
    flags();
    const w = await world(OTHER);
    await w.text('spent £4 on coffee');
    const before = w.replies().length;
    const held = w.text('split this with Jay');
    w.timers.advance(3000);
    await w.photo();
    await held;
    const out = w.replies().slice(before);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/^I couldn't read the photo\. Try a clearer one\.\nHow much was it, to split with Jay\?/);
  });

  it('no photo: the text is handled when PHOTO_TEXT_WAIT_MS is over, exactly as without the hold', async () => {
    flags({ wait: false });
    const b = await world();
    await b.text('spent £4 on coffee');
    await b.text('split this with Jay');
    const base = b.replies();
    vi.unstubAllEnvs();
    flags();
    const w = await world();
    await w.text('spent £4 on coffee');
    let done = false;
    const held = w.text('split this with Jay').then(() => { done = true; });
    w.timers.advance(PHOTO_TEXT_WAIT_MS - 1);
    await settle();
    expect(done).toBe(false);
    w.timers.advance(1);
    await held;
    expect(w.replies()).toEqual(base);
  });

  it('a split with an amount is never held; nor a "split this" that answers an open split question', async () => {
    flags();
    const w = await world();
    await w.text('split £30 dinner with Jay');
    expect(w.timers.pending()).toBe(0);
    expect(w.replies().at(-1)).toMatch(/^Split £30 for dinner/);
    const v = await world();
    await v.text('split it');
    expect(v.s().splitAsk).toBeDefined();
    await v.text('split this with Jay');
    expect(v.timers.pending()).toBe(0);
  });

  it('another text during the hold: the held text first, then the new one, in order', async () => {
    flags();
    const w = await world();
    await w.text('spent £4 on coffee');
    const before = w.replies().length;
    const held = w.text('split this with Jay');
    await w.text('what can I spend today');
    await held;
    const out = w.replies().slice(before);
    // (Merge M2, polish fix5 left-over: the split read-back let go by the new text is never let go in silence: its one line follows the
    // new text's reply. Was 2 messages; the order asserted is unchanged.)
    expect(out).toHaveLength(3);
    expect(out[0]).toMatch(/^Split £4 for coffee/);
    expect(out[2]).toMatch(/^I've let the split question go/);
    expect(w.timers.pending()).toBe(0);
  });

  it('a second person is not affected', async () => {
    flags();
    const w = await world();
    const held = w.text('split this with Jay');
    const { userId: other } = await signUp(w.deps, { name: 'Ali', phone: '+447700900456', personaId: 'sam', consent: true });
    const before = w.store.require(other).outbox.length;
    await receiveInbound(w.deps, w.send, { userId: other, text: 'what can I spend today', channel: 'simulator' });
    expect(w.store.require(other).outbox.length).toBe(before + 1);
    w.timers.advance(PHOTO_TEXT_WAIT_MS);
    await held;
  });

  it('STOP during the hold: handled alone; the held split text is dropped (it saved nothing)', async () => {
    flags();
    const w = await world();
    const held = w.text('split this with Jay');
    await w.text('STOP');
    await held;
    w.timers.advance(PHOTO_TEXT_WAIT_MS);
    await settle();
    expect(w.s().profile.stopped).toBe(true);
    expect(w.replies()).toHaveLength(1);
    expect(w.replies()[0]).not.toMatch(/split/i);
  });

  it('shutdown handles a held text at once', async () => {
    flags();
    const w = await world();
    const held = w.text('split this with Jay');
    await flushHeldPhotos(w.store);
    await held;
    expect(w.replies()).toHaveLength(1);
    expect(w.timers.pending()).toBe(0);
  });

  it('PHOTO_WAIT_ENABLED unset, or PHOTO_TEXT_WAIT_MS=0: never held', async () => {
    flags({ wait: false });
    const w = await world();
    await w.text('split this with Jay');
    expect(w.timers.pending()).toBe(0);
    expect(w.replies()).toHaveLength(1);
    vi.unstubAllEnvs();
    flags();
    vi.stubEnv('PHOTO_TEXT_WAIT_MS', '0');
    const v = await world();
    await v.text('split this with Jay');
    expect(v.timers.pending()).toBe(0);
    expect(v.replies()).toHaveLength(1);
  });

  it('PHOTO_TEXT_WAIT_MS: 8 s by default, clamped to 0..20 s, 0 unless PHOTO_WAIT_ENABLED is exactly "1"', () => {
    expect(PHOTO_TEXT_WAIT_MS).toBe(8000);
    expect(textWaitMs({ PHOTO_WAIT_ENABLED: '1' })).toBe(8000);
    expect(textWaitMs({ PHOTO_WAIT_ENABLED: '1', PHOTO_TEXT_WAIT_MS: '4000' })).toBe(4000);
    expect(textWaitMs({ PHOTO_WAIT_ENABLED: '1', PHOTO_TEXT_WAIT_MS: '60000' })).toBe(PHOTO_TEXT_WAIT_LIMIT_MS);
    expect(PHOTO_TEXT_WAIT_LIMIT_MS).toBe(20000);
    expect(textWaitMs({ PHOTO_WAIT_ENABLED: '1', PHOTO_TEXT_WAIT_MS: '0' })).toBe(0);
    expect(textWaitMs({ PHOTO_WAIT_ENABLED: '' })).toBe(0);
  });

  it('the typing bubble covers both waits: the first iMessage bubble (15 s, server/routes.ts presence) outlasts each default', () => {
    // routes.ts shows the bubble before the inbound handler runs and keeps it until the handler (the wait included) is done.
    const FIRST_BUBBLE_MS = 15_000;
    expect(PHOTO_TEXT_WAIT_MS).toBeLessThan(FIRST_BUBBLE_MS);
    expect(PHOTO_WAIT_MS).toBeLessThan(FIRST_BUBBLE_MS);
  });
});

describe('26.4 words first, photo second', () => {
  async function brainWorld() {
    const w = await world();
    const photoNow = () => handleInbound(w.deps, { userId: w.userId, text: '', channel: 'simulator', images: [IMG] });
    const say = (t: string) => handleInbound(w.deps, { userId: w.userId, text: t, channel: 'simulator' });
    return { ...w, photoNow, say };
  }

  it('"split this with Jay", then a receipt photo 10 s later: the photo is read with those words (the waiting question retired)', async () => {
    flags();
    const w = await brainWorld();
    const ask = await w.say('split this with Jay');
    expect(ask.map((m) => m.text)).toEqual(['Which one do you want to split with Jay? Just say the amount, like "£60".']);
    w.later(10_000);
    const out = await w.photoNow();
    expect(out.map((m) => m.text)).toEqual([CAPTION_SPLIT]);
    expect(w.s().splitAsk).toBeUndefined();
    await w.say('yes');
    expect(w.s().splits).toHaveLength(1);
  });

  it('a split read-back made from those words (a card payment today) is retired too; nothing saved', async () => {
    flags();
    const w = await brainWorld();
    w.s().txns.push({ id: 'tl_x', date: MON, amount: -1800, description: 'NANDOS 1234', type: 'card' });
    const first = await w.say('split this with Jay');
    expect(first[0].text).toMatch(/^Split £18/);
    w.later(10_000);
    // Open item A4 (harder case): the reply first lets go of the payment the words alone were read back as.
    // (Round 5, rig R4-T5 EDGE-10: the one line is now "Using the photo you just sent instead.")
    expect((await w.photoNow()).map((m) => m.text)).toEqual([`Using the photo you just sent instead. ${CAPTION_SPLIT}`]);
    expect(w.s().splits ?? []).toHaveLength(0);
  });

  it('the same 2 minutes later is not joined', async () => {
    flags();
    const w = await brainWorld();
    await w.say('split this with Jay');
    w.later(120_000);
    expect((await w.photoNow()).map((m) => m.text)).toEqual([ADD_ASK]);
  });

  it('a text that is not a split, then a photo: not joined', async () => {
    flags();
    const w = await brainWorld();
    await w.say('what can I spend today');
    w.later(10_000);
    expect((await w.photoNow()).map((m) => m.text)).toEqual([ADD_ASK]);
  });

  it('a split with an amount, or one already saved, is never pulled forward', async () => {
    flags();
    const w = await brainWorld();
    await w.say('split £60 dinner with Jay');
    w.later(10_000);
    expect(textBeforePhoto(w.s(), w.clock.now())).toBeNull();
    const v = await brainWorld();
    v.s().txns.push({ id: 'tl_x', date: MON, amount: -1800, description: 'NANDOS 1234', type: 'card' });
    await v.say('split this with Jay');
    await v.say('yes');
    v.later(5_000);
    expect((await v.photoNow()).map((m) => m.text)).toEqual([ADD_ASK]);
    expect(v.s().splits).toHaveLength(1);
  });

  it('PHOTO_WAIT_ENABLED unset: not joined (as before)', async () => {
    flags({ wait: false });
    const w = await brainWorld();
    await w.say('split this with Jay');
    w.later(10_000);
    expect((await w.photoNow()).map((m) => m.text)).toEqual([ADD_ASK]);
  });
});

describe('live check 16 Nov: a command word as a photo\'s caption is its own turn', () => {
  const both = (w: Awaited<ReturnType<typeof world>>, text: string) =>
    receiveInbound(w.deps, { flushHeld: async () => 0 }, { userId: w.userId, text, channel: 'simulator', photos: photos().value });

  it('photo + "pause" in one message: the receipt question, then Paused; the person is paused', async () => {
    flags();
    const w = await world();
    await both(w, 'pause');
    expect(w.replies()).toEqual([ADD_ASK, expect.stringMatching(/^Paused/)]);
    expect(w.s().profile.paused).toBe(true);
  });
  it('photo + "Resume" while paused: RESUME is acted on (the photo, past the grace, is not read)', async () => {
    flags();
    const w = await world();
    await w.text('pause');
    w.deps.clock.set(new Date(w.deps.clock.now().getTime() + 60_000).toISOString());
    await both(w, 'Resume');
    expect(w.s().profile.paused).toBe(false);
    expect(w.replies().join(' ')).toMatch(/Welcome back/);
  });
  it('isCaptionCommand: only a bare command, never a split or a spend', () => {
    for (const t of ['pause', 'Pause.', 'RESUME', 'undo', 'daily off', 'Daily on']) expect(isCaptionCommand(t)).toBe(true);
    for (const t of ['', 'help', 'split this with Jay', 'pause my goal', 'spent £4', 'undo the coffee']) expect(isCaptionCommand(t)).toBe(false);
  });
});

// ---- Bugbot review of #284 (16 Nov 2026), each with its failing test first ----------------------------------------------------------
describe('Bugbot #284', () => {
  it('a question with a figure while a photo is held is its own turn (not swallowed as the caption)', async () => {
    flags();
    const w = await world();
    const first = w.photo();
    await settle();
    w.timers.advance(3000);
    await w.text('can I afford a £60 jacket?');
    await first;
    await settle();
    const r = w.replies();
    expect(r).toHaveLength(2);
    expect(r[0]).toBe(ADD_ASK);
    expect(r[1]).toMatch(/£60/);
  });
  it('a spend sentence while a photo is held still joins it (one reply)', async () => {
    flags();
    const w = await world();
    const first = w.photo();
    await settle();
    w.timers.advance(3000);
    await w.text('spent £4 on coffee');
    await first;
    await settle();
    expect(w.replies()).toHaveLength(1);
  });
  it('a held photo, then a photo captioned "pause": both photos are read before the pause, none left on a timer', async () => {
    flags();
    const w = await world();
    const a = photos();
    const first = w.photo(a);
    await settle();
    w.timers.advance(2000);
    const b = photos();
    await receiveInbound(w.deps, w.send, { userId: w.userId, text: 'pause', channel: 'simulator', photos: b.value });
    await first;
    await settle();
    expect(a.loads).toBe(1);
    expect(b.loads).toBe(1);
    const r = w.replies();
    expect(r[0]).toMatch(/receipt/i);
    expect(r[r.length - 1]).toMatch(/^Paused/);
    w.timers.advance(30_000);
    await settle();
    expect(w.replies()).toHaveLength(r.length);
  });
  it('mergePhotos: a refused file at the start of a later message never takes a picture\'s slot', async () => {
    const part = (n: number, refusedFirst: boolean): InboundPhotos => ({
      media: Array.from({ length: n }, (_v, k) => ({ url: `x:${k}`, contentType: 'image/jpeg' })),
      loadImages: async () => ({ images: Array.from({ length: refusedFirst ? n - 1 : n }, () => IMG), refused: refusedFirst ? [{ index: 0, why: 'type' as const }] : [] }),
    });
    const out = await mergePhotos([part(2, false), part(2, true)]).loadImages();
    expect(MAX_IMAGES).toBe(3);
    expect(out.images).toHaveLength(3);
    expect(out.refused).toEqual([{ index: 2, why: 'type' }]);
  });
});

describe('Bugbot #284: another bank\'s names never hide a payment to someone else', () => {
  const pay = (description: string, counterparty?: string): Txn => ({ id: `t_${description}`, date: '2026-11-16', amount: -2500, description, type: 'faster_payment', ...(counterparty ? { counterparty } : {}) });
  const land = (t: Txn, names: string[]) => landAs([t], { id: 'b2' } as BankSync, { otherNames: names, heldIds: new Set() })[0].type;
  it('a bank\'s name alone ("Monzo") is no own account', () => {
    expect(land(pay('FASTER PAYMENT TO J SMITH MONZO'), ['Monzo'])).toBe('faster_payment');
  });
  it('a person named beside an own account name is not own', () => {
    expect(land(pay('JAMIE SMITH EASY SAVER'), ['Easy Saver'])).toBe('faster_payment');
    expect(land(pay('TO EASY SAVER', 'Jamie Smith'), ['Easy Saver'])).toBe('faster_payment');
    expect(land(pay('TO EASY SAVER', 'JAMIE SMITH EASY SAVER'), ['Easy Saver'])).toBe('faster_payment');
  });
  it('a name only inside another word is no match', () => {
    expect(land(pay('TO MYEASY SAVERS CLUB'), ['Easy Saver'])).toBe('faster_payment');
  });
  it('a payment to the other bank\'s own account is still own', () => {
    expect(land(pay('TO EASY SAVER'), ['Easy Saver'])).toBe('transfer_own');
    expect(land(pay('MONZO SAVINGS POT TRANSFER'), ['Monzo Savings Pot'])).toBe('transfer_own');
  });
});
