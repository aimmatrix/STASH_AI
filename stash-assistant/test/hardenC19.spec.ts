// Hardening C19 (rig T3 PHOTO-3, 6, 10, 13; T5 EDGE-10, 11): photos. A read is offered only when the shop and total were legible; the
// same receipt twice is said once; undo after a photo log removes it and says so.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { signUp } from './support/signUp';
import type { Deps, VisionImage } from '../src/types';

const MON = '2026-11-09';
const IMAGES: VisionImage[] = [{ bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]), contentType: 'image/jpeg' }];
afterEach(() => vi.unstubAllEnvs());

type Line = { name: string; qty: number; unit_price: number | null; line_total: number; loyalty_discount: number };
const L = (name: string, line_total: number): Line => ({ name, qty: 1, unit_price: line_total, line_total, loyalty_discount: 0 });
function receipt(o: { merchant?: string; total: number; currency?: string; lines: Line[]; clear?: boolean }) {
  return {
    kind: 'receipt', screenshot: null,
    receipt: { merchant: o.merchant ?? 'Tesco', total: o.total, currency: o.currency ?? 'GBP', date: MON, line_items: o.lines, tax: 0, service: 0, discount: 0, loyalty_scheme: null, ...(o.clear === undefined ? {} : { clear: o.clear }) },
  };
}
const TESCO = () => receipt({ total: 15.2, lines: [L('Milk', 1.65), L('Bread', 1.4), L('Chicken', 5.5), L('Beans', 4.4), L('Cheese', 2.25)] });

async function world(switches: string[] = []) {
  vi.stubEnv('MEDIA_ENABLED', '1');
  for (const s of switches) vi.stubEnv(s, '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  let answer: unknown = TESCO();
  const llm = new FakeLlm({ vision: () => answer, classify: null, reply: null, structured: null });
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'answered';
  state.txns = state.txns.filter((t) => !/TESCO|COSTA/.test(t.description));
  refresh(state, clock.now());
  store.put(state);
  clock.set(londonAt(MON, '12:00').toISOString());
  const s = () => store.require(userId);
  const photo = async (vision: unknown, text = '') => { answer = vision; return (await handleInbound(deps, { userId, text, channel: 'simulator', images: IMAGES })).map((m) => m.text); };
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  return { s, photo, say };
}

describe('C19: photos', () => {
  it('rig T3 PHOTO-3: a read the model marks unclear is never offered or kept', async () => {
    const w = await world();
    const n = w.s().txns.length;
    expect(await w.photo(receipt({ merchant: 'Costa', total: 4.35, lines: [L('Latte', 4.35)], clear: false }))).toEqual(["I couldn't read that clearly. Try a sharper photo, or type what it says."]);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().baskets ?? []).toEqual([]);
    expect(w.s().txns.length).toBe(n);
  });
  it('rig T5 EDGE-11: the same receipt twice is offered once; the question stays open', async () => {
    const w = await world();
    expect(await w.photo(TESCO())).toEqual(["Got your Tesco receipt, 5 items. Add this £15.20 to today's spending?"]);
    expect(await w.photo(TESCO())).toEqual(['I already have your Tesco receipt (£15.20).']);
    // (Fix round 2, N3: "I already have…" came after the question, so a bare yes gets the question again; the next yes logs it.)
    expect(await w.say('yes')).toEqual(["Got your Tesco receipt, 5 items. Add this £15.20 to today's spending?"]);
    expect((await w.say('yes'))[0]).toMatch(/^Got it, £15\.20 on Tesco/);
    expect(await w.photo(TESCO())).toEqual(['I already have your Tesco receipt (£15.20).']);
  });
  it('rig T3 PHOTO-10: undo after a photo log removes it and says so', async () => {
    const w = await world();
    await w.photo(TESCO());
    await w.say('yes');
    const n = w.s().txns.length;
    expect((await w.say('undo'))[0]).toMatch(/^Removed: £15\.20 on Tesco/);
    expect(w.s().txns.length).toBe(n - 1);
  });
  it('rig T3 PHOTO-13: a dollar receipt is never "the Tesco receipt I already have"', async () => {
    const w = await world();
    await w.photo(TESCO());
    await w.say('yes');
    expect((await w.photo(receipt({ total: 15.2, currency: 'USD', lines: [L('Milk', 15.2)] }))).join(' ')).not.toMatch(/already have/);
  });
});
