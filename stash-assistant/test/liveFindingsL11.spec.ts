// Live findings L11 (19 Nov 2026, real iMessage, PHOTO_WAIT_ENABLED=1): a receipt photo then "how much was this" 1.5 s later was answered
// about the PREVIOUS receipt ("The receipt you just sent was £33.60"; the new one was £11.40). LoopMessage delivers the words before the
// photo, and only a split sentence was held for it. Words about a picture with no amount are now held the same way (PHOTO_TEXT_WAIT_MS,
// the existing bound): the photo that follows within it is read with them as its caption; no photo, the words are read alone, as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { flushHeldPhotos, mergePhotos, photoWaitMs, PHOTO_LIKELY_MS, PHOTO_QUESTION_WAIT_MS, PHOTO_TEXT_WAIT_LIMIT_MS, PHOTO_TEXT_WAIT_MS, PHOTO_WAIT_LIMIT_MS, PHOTO_WAIT_MAX_MS, PHOTO_WAIT_MS, receiveInbound, textWaitMs, isCaptionCommand, type InboundPhotos } from '../src/server/inbound';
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
  const llm = new FakeLlm({ vision: () => (typeof vision === 'function' ? (vision as () => unknown)() : vision) });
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

/** Lets queued promise work run (the lane, the brain), without any timer. */
const settle = async () => { for (let k = 0; k < 20; k += 1) await Promise.resolve(); await new Promise((r) => setImmediate(r)); };

const PIZZA = { kind: 'receipt', screenshot: null, receipt: { merchant: 'Pizza Place', total: 33.6, currency: 'GBP', date: MON, line_items: [L('Pizza', 22), L('Lemonade', 5.8), L('Lemonade', 5.8)], tax: 0, service: 0, discount: 0, loyalty_scheme: null } };

/** A receipt photo read and declined just now: a photo from this person is likely again (server/inbound.ts PHOTO_LIKELY_MS). */
async function recentPhoto(w: Awaited<ReturnType<typeof world>>): Promise<void> {
  const p = w.photo();
  await settle();
  w.timers.advance(PHOTO_WAIT_MS);
  await p;
  await w.text('no');
}

// Live retest (19 Nov 2026): "what's this" with NO photo waited the full 8 s. Neither adapter says a photo is coming (server/inbound.ts
// PHOTO_QUESTION_WAIT_MS), so words about a picture now wait 4 s (twice the slowest caption-to-photo gap seen live); a split sentence keeps 8 s.
describe('how long words about a picture wait', () => {
  it('a photo from them just now, then words with no photo: answered after 4 s, not 8', async () => {
    flags();
    const w = await world();
    await recentPhoto(w);
    for (const t of ["what's this", 'how much was this', 'log this']) {
      const before = w.replies().length;
      const held = w.text(t);
      await settle();
      w.timers.advance(PHOTO_QUESTION_WAIT_MS - 1);
      await settle();
      expect(w.replies(), t).toHaveLength(before);
      w.timers.advance(1);
      await held;
      expect(w.replies().length, t).toBeGreaterThan(before);
      expect(w.timers.pending()).toBe(0);
    }
  });

  it('the photo 3.5 s after the words is still caught: ONE reply about it', async () => {
    flags();
    const w = await world();
    await recentPhoto(w);
    const before = w.replies().length;
    const held = w.text('how much was this');
    await settle();
    w.timers.advance(3500);
    await w.photo();
    await held;
    const out = w.replies().slice(before);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/£15\.20/);
  });

  it('a split sentence still waits the full PHOTO_TEXT_WAIT_MS (with no photo just before, too)', async () => {
    flags();
    const w = await world();
    const before = w.replies().length;
    const held = w.text('split this with Jay');
    await settle();
    w.timers.advance(PHOTO_QUESTION_WAIT_MS + 1);
    await settle();
    expect(w.replies()).toHaveLength(before);
    w.timers.advance(PHOTO_TEXT_WAIT_MS);
    await held;
    expect(w.replies().length).toBeGreaterThan(before);
  });

  it('PHOTO_TEXT_WAIT_MS set lower than 4 s: the lower one', async () => {
    flags();
    vi.stubEnv('PHOTO_TEXT_WAIT_MS', '1500');
    const w = await world();
    await recentPhoto(w);
    const before = w.replies().length;
    const held = w.text("what's this");
    await settle();
    w.timers.advance(1500);
    await held;
    expect(w.replies().length).toBeGreaterThan(before);
  });
});

// Small nits (19 Nov 2026, live): "what's this" from someone who sent no photo still sat in silence for the hold. The hold is now only
// for someone who sent a picture within PHOTO_LIKELY_MS; anyone else is answered at once, with the reply the hold gave when it ran out.
describe('words about a picture are held only when a photo is likely', () => {
  it('no photo from them yet: "what\'s this" is answered at once, nothing waits', async () => {
    flags();
    const w = await world();
    for (const t of ["what's this", 'how much was this', 'log this', 'is this right']) {
      const before = w.replies().length;
      await w.text(t);
      expect(w.replies().length, t).toBeGreaterThan(before);
      expect(w.timers.pending(), t).toBe(0);
    }
  });

  it('the same reply as the hold gave when no photo came (only sooner)', async () => {
    flags();
    const now = await world();
    const b1 = now.replies().length;
    await now.text("what's this");
    const held = await world();
    await recentPhoto(held);
    const b2 = held.replies().length;
    const p = held.text("what's this");
    await settle();
    held.timers.advance(PHOTO_QUESTION_WAIT_MS);
    await p;
    expect(now.replies().slice(b1)).toEqual(held.replies().slice(b2));
  });

  it('a photo more than PHOTO_LIKELY_MS ago: answered at once', async () => {
    flags();
    const w = await world();
    await recentPhoto(w);
    w.later(PHOTO_LIKELY_MS + 1000);
    const before = w.replies().length;
    await w.text('how much was this');
    expect(w.replies().length).toBeGreaterThan(before);
    expect(w.timers.pending()).toBe(0);
  });

  it('a photo a few minutes ago: held, and the next photo is read with the words (ONE reply about it)', async () => {
    flags();
    let next: unknown = PIZZA;
    const w = await world(() => next);
    await recentPhoto(w);
    w.later(5 * 60_000);
    next = TESCO;
    const before = w.replies().length;
    const held = w.text('how much was this');
    await settle();
    expect(w.replies()).toHaveLength(before);
    w.timers.advance(2000);
    await w.photo();
    await held;
    const out = w.replies().slice(before);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/£15\.20/);
  });

  it('a first photo whose words arrive ahead of it: the words are answered, then the photo is read on its own', async () => {
    flags();
    const w = await world();
    const before = w.replies().length;
    await w.text('how much was this');
    const p = w.photo();
    await settle();
    w.timers.advance(PHOTO_WAIT_MS);
    await p;
    const out = w.replies().slice(before);
    expect(out).toHaveLength(2);
    expect(out[1]).toMatch(/£15\.20/);
  });
});

describe('words about a picture, the picture a moment later', () => {
  it('"how much was this" then the photo 2 s later: ONE reply, about THIS receipt (not the one before)', async () => {
    flags();
    let next: unknown = PIZZA;
    const w = await world(() => next);
    // (The receipt before: read and declined, so it is the "last receipt" a words-first answer would have used.)
    const first = w.photo();
    await settle();
    w.timers.advance(8000);
    await first;
    expect(w.replies().at(-1)).toMatch(/£33\.60/);
    await w.text('no');
    next = TESCO;
    const before = w.replies().length;
    const held = w.text('how much was this');
    await settle();
    expect(w.replies()).toHaveLength(before); // held, nothing said yet
    w.timers.advance(2000);
    await w.photo();
    await held;
    const out = w.replies().slice(before);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/£15\.20/);
    expect(out[0]).not.toMatch(/£33\.60/);
    expect(w.timers.pending()).toBe(0);
  });

  it('no photo comes: the words are read alone when the wait ends, as before', async () => {
    flags();
    const w = await world();
    await recentPhoto(w);
    const before = w.replies().length;
    const held = w.text("what's this");
    await settle();
    expect(w.replies()).toHaveLength(before);
    w.timers.advance(PHOTO_TEXT_WAIT_MS);
    await held;
    expect(w.replies().length).toBeGreaterThan(before);
  });

  it('only words about a picture are held: a question of its own, an amount, or anything with nothing pointing back is read at once', async () => {
    flags();
    const w = await world();
    for (const t of ['how much did i spend today', 'spent £4 on coffee', 'how much is left this week', 'what can i spend today']) {
      const before = w.replies().length;
      await w.text(t);
      expect(w.replies().length, t).toBeGreaterThan(before);
    }
    expect(w.timers.pending()).toBe(0);
  });

  it('PHOTO_WAIT_ENABLED unset: nothing is held, exactly as before', async () => {
    flags({ wait: false });
    const w = await world();
    const before = w.replies().length;
    await w.text('how much was this');
    expect(w.replies().length).toBeGreaterThan(before);
    expect(w.timers.pending()).toBe(0);
  });
});

// Live retest (19 Nov 2026): a receipt sent again with "how much was this" got "I already have your Co-op receipt." and no amount.
import { receiptAlreadyHave } from '../src/copy/receipt';
describe('the same receipt again says its total', () => {
  it('with a total, and without one', () => {
    expect(receiptAlreadyHave({ shop: 'Co-op', total: 1140 })).toBe('I already have your Co-op receipt (£11.40).');
    expect(receiptAlreadyHave({ shop: 'Co-op' })).toBe('I already have your Co-op receipt.');
    expect(receiptAlreadyHave({ shop: null, total: 0 })).toBe('I already have your receipt.');
  });
});
