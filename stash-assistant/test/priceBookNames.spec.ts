// Security run S1 fix (always on): a receipt line that names a person never reaches the SHARED price book. Phase S1's isolation sweep
// found B's receipt lines "Birthday cake for Ottoline" and "Zebedee card" kept in the book and readable by A. The rule
// (prices/book.ts shareableReceiptLabel) refuses such a line whole; receiptTurn passes the person's own names, contacts and split
// friends so those are caught too. FAIL-SAFE: when unsure, the line stays in the person's own basket only (one shared price fewer).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClock, londonAt } from '../src/clock';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { setContact } from '../src/brain/knowledge';
import { shareableReceiptLabel, type PriceObservation } from '../src/prices/book';
import { createStore } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import type { Deps, VisionImage } from '../src/types';

const TODAY = '2026-11-12';
const obs = (o: Partial<PriceObservation> = {}): PriceObservation => ({
  country: 'GB', currency: 'GBP', shopKey: 'TESCO', label: 'Semi Skimmed Milk 2.272L', amountMinor: 165, seenDay: TODAY,
  source: 'receipt', reconciled: true, today: TODAY, ...o,
});

describe('shareableReceiptLabel', () => {
  it('keeps ordinary product lines, whatever their case', () => {
    for (const l of [
      'Hovis Wholemeal 800g', 'Semi Skimmed Milk 2.272L', 'Hovis wholemeal bread', 'Semi skimmed milk 2 pints', 'Free range eggs 6',
      'SEMI SKIMMED MILK 2.272L', 'Heinz Baked Beans 4x415g', "Ben & Jerry's ice cream", 'Tesco Finest bread', 'UHT milk 1L',
      "Kellogg's cornflakes 500g", 'Bags for life', 'Dog food for Dogs',
    ]) expect(shareableReceiptLabel(l, ['Ottoline', 'Zebedee']), l).toBe(l);
  });

  it('refuses a "for <someone>" line, a name, a contact, a family word or a possessive anywhere, never stripping it', () => {
    const names = ['Ottoline', 'Vasquez-Brindle', 'Zebedee'];
    for (const l of [
      'Birthday cake for Ottoline', 'Zebedee card', 'ZEBEDEE CARD', 'Card from Vasquez-Brindle', "Mum's flowers", 'Card for mum',
      'Cake for Jay', "Jay's birthday cake", 'Flowers Sarah', 'Birthday cake Sam',
    ]) expect(shareableReceiptLabel(l, names), l).toBeNull();
  });

  it('refuses a mixed-case line with an unknown capitalised word after its first, even when no names are known', () => {
    for (const l of ['Birthday cake for Ottoline', 'Birthday card Zebedee', 'Cake with Quartermaine on top', 'Gift wrap Marisol'])
      expect(shareableReceiptLabel(l), l).toBeNull();
    // A first word in capitals says nothing (a receipt starts with one), unless it is a known name or contact.
    expect(shareableReceiptLabel('Zebedee card')).toBe('Zebedee card');
    expect(shareableReceiptLabel('Zebedee card', ['zebedee'])).toBeNull();
  });
});

describe('the shared book refuses a receipt line that names someone', () => {
  it('refuses the line as a label, and as an item key, and keeps nothing; an ordinary line is kept and shared', () => {
    const store = createStore();
    expect(store.prices.add(obs({ label: 'Birthday cake for Ottoline' }), 'u_b')).toEqual({ ok: false, reason: 'label' });
    expect(store.prices.add(obs({ label: 'Zebedee card', personNames: ['Zebedee'] }), 'u_b')).toEqual({ ok: false, reason: 'label' });
    expect(store.prices.add(obs({ label: 'Card', itemKey: 'zebedee card', personNames: ['Zebedee'] }), 'u_b')).toEqual({ ok: false, reason: 'label' });
    expect(store.prices.size()).toBe(0);
    expect(store.prices.add(obs(), 'u_b')).toMatchObject({ ok: true, shared: true });
    expect(store.prices.find({ country: 'GB', shopKey: 'TESCO', itemKey: 'semi skimmed milk 2.272l', onOrAfterDay: '2026-11-01', today: TODAY, userId: 'u_a' })[0])
      .toMatchObject({ label: 'Semi Skimmed Milk 2.272L', people: 1 });
  });
});

describe('a receipt photo through the router', () => {
  afterEach(() => vi.unstubAllEnvs());
  const IMAGES: VisionImage[] = [{ bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xd9]), contentType: 'image/jpeg' }];
  const L = (name: string, line_total: number) => ({ name, qty: 1, unit_price: line_total, line_total, loyalty_discount: 0 });

  it('keeps the person\'s own name, surname and contact lines in their basket only; the product lines are shared', async () => {
    vi.stubEnv('MEDIA_ENABLED', '1');
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const vision = {
      kind: 'receipt', screenshot: null,
      receipt: {
        merchant: 'Tesco', total: 10.55, currency: 'GBP', date: '2026-11-09', tax: 0, service: 0, discount: 0, loyalty_scheme: null,
        line_items: [L('Semi Skimmed Milk 2.272L', 1.65), L('Hovis Wholemeal 800g', 1.4), L('Quartermaine card', 2.5), L('Vasquez cupcakes', 5)],
      },
    };
    const deps: Deps = { store, clock, llm: new FakeLlm({ vision: () => vision }), send: createRecordingSender(store, clock) };
    const { userId } = await signUp(deps, { name: 'Ottoline Vasquez', phone: '+447700900987', personaId: 'sam', consent: true });
    const state = store.require(userId);
    for (const q of state.questions) q.status = 'answered';
    state.txns = state.txns.filter((t) => !/TESCO/.test(t.description));
    setContact(state, 'Quartermaine', 'split_1', clock.now());
    refresh(state, clock.now());
    store.put(state);
    clock.set(londonAt('2026-11-09', '12:00').toISOString());
    await handleInbound(deps, { userId, text: '', channel: 'simulator', images: IMAGES });
    await handleInbound(deps, { userId, text: 'yes', channel: 'simulator' });

    const own = store.require(userId).baskets!.flatMap((b) => b.items.map((i) => i.name));
    expect(own).toEqual(expect.arrayContaining(['Quartermaine card', 'Vasquez cupcakes']));
    const find = (itemKey: string) => store.prices.find({ country: 'GB', shopKey: 'TESCO', itemKey, onOrAfterDay: '2026-11-01', today: '2026-11-09', userId: 'u_other' });
    expect(find('semi skimmed milk 2.272l')).toHaveLength(1);
    expect(find('hovis wholemeal 800g')).toHaveLength(1);
    expect(find('quartermaine card')).toEqual([]);
    expect(find('vasquez cupcakes')).toEqual([]);
    expect(store.prices.size()).toBe(2);
  });
});
