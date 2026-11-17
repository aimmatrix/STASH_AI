// Hardening round 4, item 4 (rig R3-T3 PHOTO-10, R3-T5 EDGE-10, exact texts): "split this with Jay" and then a photo used the PREVIOUS
// receipt (its "Add this…?" still waiting) and asked twice ("Not the £14.85 Morrisons, then. … Split £15.20 for Asda…"). A receipt older
// than the message is not used for it: the split text is held for the photo that follows within the wait, and the split is asked once,
// about that photo. Driven through server/inbound.ts receiveInbound with fake timers (no test sleeps); the image read is faked.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { refresh } from '../src/brain/context';
import { receiveInbound, type InboundPhotos } from '../src/server/inbound';
import { signUp } from './support/signUp';
import type { Deps, WaitTimers } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

const MON = '2026-11-09';
const L = (name: string, line_total: number) => ({ name, qty: 1, unit_price: line_total, line_total, loyalty_discount: 0 });
const receipt = (merchant: string, total: number, lines: ReturnType<typeof L>[]) => ({
  kind: 'receipt', screenshot: null, receipt: { merchant, total, currency: 'GBP', date: MON, line_items: lines, tax: 0, service: 0, discount: 0, loyalty_scheme: null },
});
const MORRISONS = receipt('Morrisons', 14.85, [L('Milk', 1.65), L('Bread', 1.4), L('Eggs', 2.3), L('Apples', 2.1), L('Cheese', 3.2), L('Pasta', 1.1), L('Tomatoes', 3.1)]);
const ASDA = receipt('Asda', 15.2, [L('Milk', 1.65), L('Bread', 1.4), L('Chicken', 12.15)]);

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

const IMG = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]), contentType: 'image/jpeg' };
const photos = (): InboundPhotos => ({
  media: [{ url: 'simulator:1', contentType: 'image/jpeg' }],
  loadImages: async () => ({ images: [IMG], refused: [] }),
}) as unknown as InboundPhotos;

const settle = async () => { for (let k = 0; k < 20; k += 1) await Promise.resolve(); await new Promise((r) => setImmediate(r)); };

async function world() {
  for (const f of ['MEDIA_ENABLED', 'SPLIT_ENABLED', 'PHOTO_WAIT_ENABLED', 'PHOTO_SPLIT_ENABLED']) vi.stubEnv(f, '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  let vision: unknown = MORRISONS;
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
  const send = { flushHeld: async () => 0 };
  const replies = () => s().outbox.map((m) => m.text);
  const photo = (v: unknown) => { vision = v; return receiveInbound(deps, send, { userId, text: '', channel: 'simulator', photos: photos() }); };
  const text = (t: string) => receiveInbound(deps, send, { userId, text: t, channel: 'simulator' });
  return { s, timers, replies, photo, text };
}

describe('R4 item 4: "split this" never uses the receipt before it', () => {
  it('PHOTO-10: a Morrisons receipt still asking "Add this…?", then "split this with Jay" and the Asda photo: ONE reply, about the Asda one', async () => {
    const w = await world();
    const first = w.photo(MORRISONS);
    w.timers.advance(10_000);
    await first;
    expect(w.replies().at(-1)).toBe("Got your Morrisons receipt, 7 items. Add this £14.85 to today's spending?");
    const before = w.replies().length;
    const held = w.text('split this with Jay');
    await settle();
    expect(w.replies()).toHaveLength(before); // nothing said about the Morrisons receipt
    w.timers.advance(3000);
    const second = w.photo(ASDA);
    w.timers.advance(10_000);
    await second;
    await held;
    const out = w.replies().slice(before);
    expect(out).toEqual(['Got your Asda receipt, 3 items. Split £15.20 for Asda: £7.60 each for you and Jay. Shall I save it?']);
    expect(out.join('\n')).not.toMatch(/Morrisons|Not the/);
    expect(w.s().flow).toMatchObject({ type: 'split', draft: { totalMinor: 1520 } });
  });

  it('no photo follows: the text is answered when the wait ends, about the receipt still asking (as before)', async () => {
    const w = await world();
    const first = w.photo(MORRISONS);
    w.timers.advance(10_000);
    await first;
    const before = w.replies().length;
    const held = w.text('split this with Jay');
    await settle();
    expect(w.replies()).toHaveLength(before);
    w.timers.advance(10_000);
    await held;
    expect(w.replies().slice(before)).toEqual(['Split £14.85 for Morrisons: £7.42 for Jay, and £7.43 for you. Shall I save it?']);
  });
});
