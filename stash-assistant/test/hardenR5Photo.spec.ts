// Hardening round 5, item 8 (rig R4-T5 EDGE-10): "split this with Jay" was answered about the receipt before it (the tester sends the
// photo only after that reply), then the photo got a second split question. A split read-back still waiting is replaced by a photo sent
// within a few minutes, said in one line, so two split questions are never open. Harness as test/hardenR4G4.spec.ts.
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
  const later = (ms: number) => clock.set(new Date(clock.now().getTime() + ms).toISOString());
  return { s, timers, replies, photo, text, later };
}

describe('R5 item 8 (EDGE-10): a photo after the "split this" reply replaces it', () => {
  async function proposed() {
    const w = await world();
    const first = w.photo(MORRISONS);
    w.timers.advance(10_000);
    await first;
    const before = w.replies().length;
    const held = w.text('split this with Jay');
    await settle();
    w.timers.advance(10_000);
    await held;
    expect(w.replies().slice(before)).toEqual(['Split £14.85 for Morrisons: £7.42 for Jay, and £7.43 for you. Shall I save it?']);
    return w;
  }

  it('the photo two minutes later: one reply, about the new photo, saying so; one split question open, nothing saved', async () => {
    const w = await proposed();
    const before = w.replies().length;
    w.later(120_000);
    const second = w.photo(ASDA);
    w.timers.advance(10_000);
    await second;
    expect(w.replies().slice(before)).toEqual(['Using the photo you just sent instead. Got your Asda receipt, 3 items. Split £15.20 for Asda: £7.60 each for you and Jay. Shall I save it?']);
    expect(w.s().flow).toMatchObject({ type: 'split', draft: { totalMinor: 1520 } });
    expect(w.s().splits ?? []).toHaveLength(0);
  });

  it('a photo much later (over 5 minutes) is its own receipt; the old read-back is not touched by it', async () => {
    const w = await proposed();
    const before = w.replies().length;
    w.later(6 * 60_000);
    const second = w.photo(ASDA);
    w.timers.advance(10_000);
    await second;
    expect(w.replies().slice(before).join('\n')).not.toMatch(/Using the photo you just sent instead/);
  });
});
