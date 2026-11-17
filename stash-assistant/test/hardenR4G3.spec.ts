// Hardening round 4, item 3 (rig R3-T3 PHOTO-6): a blurred Tesco £15.20 receipt was offered as "Morrisons £14.85". Before any read is
// offered, rules check it: the item lines add up to the total (checkReceipt), the shop is reported legible, and the total is the largest
// money figure or labelled as the total. Otherwise: "I couldn't read that clearly. Try a sharper photo, or type what it says." The
// image read is faked at the vision boundary (FakeLlm `vision`).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { parseImageRead } from '../src/media/read';
import { receiptLegible } from '../src/receipts/receipt';
import * as rc from '../src/copy/receipt';
import { signUp } from './support/signUp';
import type { Deps, VisionImage } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

const MON = '2026-11-09';
const IMAGES: VisionImage[] = [{ bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), contentType: 'image/jpeg' }];
const L = (name: string, line_total: number) => ({ name, qty: 1, unit_price: line_total, line_total, loyalty_discount: 0 });

/** The rig's misread: seven lines that add up to £14.85 exactly, the model saying it is clear. */
const MORRISONS = (extra: Record<string, unknown> = {}) => ({
  kind: 'receipt', screenshot: null,
  receipt: {
    merchant: 'Morrisons', total: 14.85, currency: 'GBP', date: MON, tax: 0, service: 0, discount: 0, loyalty_scheme: null, clear: true,
    line_items: [L('Milk', 1.65), L('Bread', 1.4), L('Eggs', 2.3), L('Apples', 2.1), L('Cheese', 3.2), L('Pasta', 1.1), L('Tomatoes', 3.1)],
    ...extra,
  },
});

async function world(vision: unknown) {
  vi.stubEnv('MEDIA_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: new FakeLlm({ vision: () => vision }), send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'answered';
  refresh(state, clock.now());
  store.put(state);
  clock.set(londonAt(MON, '12:00').toISOString());
  const photo = async () => (await handleInbound(deps, { userId, text: '', channel: 'simulator', images: IMAGES })).map((m) => m.text);
  return { photo, s: () => store.require(userId) };
}

describe('R4 item 3: a receipt read is checked before it is offered', () => {
  it('PHOTO-6: the shop reported illegible: nothing offered, nothing kept', async () => {
    const w = await world(MORRISONS({ shop_legible: false, total_labelled: true }));
    expect(await w.photo()).toEqual([rc.RECEIPT_UNCLEAR]);
    expect(w.s().baskets).toBeUndefined();
    expect(w.s().flow).toBeUndefined();
  });

  it('PHOTO-6: the total is not the largest figure and not labelled as the total: nothing offered', async () => {
    const w = await world(MORRISONS({ shop_legible: true, total_labelled: false, largest_amount: 15.2 }));
    expect(await w.photo()).toEqual(['I couldn\'t read that clearly. Try a sharper photo, or type what it says.']);
    expect(w.s().baskets).toBeUndefined();
  });

  it('a line bigger than the "total" (a misread total), not labelled: nothing offered', async () => {
    const w = await world({ kind: 'receipt', screenshot: null, receipt: { merchant: 'Tesco', total: 1.4, currency: 'GBP', date: MON, line_items: [L('Milk', 1.65), L('Bread', 1.4)], tax: 0, service: 0, discount: 0, loyalty_scheme: null } });
    expect(await w.photo()).toEqual([rc.RECEIPT_UNCLEAR]);
  });

  it('a clear, labelled receipt whose lines add up is still offered', async () => {
    const w = await world(MORRISONS({ merchant: 'Tesco', shop_legible: true, total_labelled: true, largest_amount: 20 }));
    expect(await w.photo()).toEqual(['Got your Tesco receipt, 7 items. Add this £14.85 to today\'s spending?']);
  });

  it('lines that do not add up to the total within the tolerance: never offered', async () => {
    const w = await world(MORRISONS({ total: 14.9, shop_legible: true, total_labelled: true }));
    expect((await w.photo()).join('\n')).not.toMatch(/Add this/);
    expect(w.s().baskets).toBeUndefined();
  });

  it('the rule on its own, from the model JSON', () => {
    const read = (extra: Record<string, unknown>) => {
      const r = parseImageRead(MORRISONS(extra));
      if (r?.kind !== 'receipt') throw new Error('not a receipt');
      return r.receipt;
    };
    expect(receiptLegible(read({}))).toBe(true); // an older reply shape: no new fields, lines add up, total the largest
    expect(receiptLegible(read({ shop_legible: false }))).toBe(false);
    expect(receiptLegible(read({ clear: false }))).toBe(false);
    expect(receiptLegible(read({ largest_amount: 20 }))).toBe(false); // £20 tendered, total not labelled
    expect(receiptLegible(read({ largest_amount: 20, total_labelled: true }))).toBe(true);
    expect(receiptLegible(read({ line_items: [], total: 14.85 }))).toBe(false); // no lines and no labelled total
    expect(receiptLegible(read({ line_items: [], total: 14.85, total_labelled: true }))).toBe(true);
  });
});
