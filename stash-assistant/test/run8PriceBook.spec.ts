// Run 8, task 15.4: the price book and receipts (the owner's answers to questions 118, 120 and 132).
//  - 118: Tesco Express, Sainsbury's Local, Morrisons Daily and Asda Express are shops of their own in the price book; the Co-op stays one.
//    A small-format lookup reads its own rows first and says so when it falls back to the main shop's ("Tesco price; Express can be higher").
//  - 120: a typed label loses a "for <name>" tail and possessive names before it can be shared, and is refused if a name is left; the
//    person's own basket keeps their words.
//  - 132: a receipt short of its total by a tax-shaped gap asks "Add the £2.00 as tax?"; yes keeps it with one tax line (never shared),
//    no refuses it as before.
// MEDIA_ENABLED=1 (receipts) and BASKETS_ENABLED=1 (typed baskets) where a test says so; unset, nothing here runs.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createSqliteStore } from '../src/store/sqlite';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { afterNewTxns } from '../src/brain/events';
import { refresh } from '../src/brain/context';
import { fireDue } from '../src/scheduler/scheduler';
import { basketsSettled, composeBasketReply } from '../src/brain/basketTurn';
import {
  formatShopKeyOf, mainShopKeyOf, shareableTypedLabel, shopKeyOf, shopLabel, smallFormatOf, SMALL_FORMATS, tidyOwnLabel,
  type PriceObservation,
} from '../src/prices/book';
import {
  cheaperElsewhere, priceFromStore, schemeOfShop, searchRung, smallFormatFallback, visitShop, type LadderCtx,
} from '../src/prices/lookup';
import { checkReceipt, loyaltySchemeOf, missingTaxGap, sameReceipt } from '../src/receipts/receipt';
import { withCurrency } from '../src/money';
import * as basketCopy from '../src/copy/basket';
import * as rc from '../src/copy/receipt';
import { signUp } from './support/signUp';
import type { Deps, OutboundMessage, Question, Txn, UserState, VisionImage } from '../src/types';
import type { ReceiptRead } from '../src/media/read';

afterEach(() => vi.unstubAllEnvs());
const mediaOn = () => vi.stubEnv('MEDIA_ENABLED', '1');
const basketsOn = () => vi.stubEnv('BASKETS_ENABLED', '1');

const MON = '2026-11-09';
const texts = (ms: OutboundMessage[]) => ms.map((m) => m.text);
function clean(messages: OutboundMessage[]) {
  for (const m of messages) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
  }
}

/** One price someone gave (a reconciled receipt line unless said otherwise). */
const obs = (o: Partial<PriceObservation> = {}): PriceObservation => ({
  country: 'GB', currency: 'GBP', shopKey: 'TESCO', label: 'Bread', amountMinor: 140, seenDay: '2026-11-05', today: '2026-11-05',
  source: 'receipt', reconciled: true, ...o,
});
const typed = (o: Partial<PriceObservation> = {}) => obs({ source: 'typed', reconciled: undefined, ...o });

// =====================================================================================================================================
// 118: small-format shops
// =====================================================================================================================================

describe('118: small-format shops get their own key', () => {
  it('a receipt or bank line that names the format gets its key; one that does not is the main shop; the Co-op stays one', () => {
    const table: [string | { description: string }, string | null][] = [
      ['Tesco Express', 'TESCO EXPRESS'], ['TESCO EXPRESS 1234', 'TESCO EXPRESS'], [{ description: 'CARD PAYMENT TO TESCO EXPRESS 3317 14/03' }, 'TESCO EXPRESS'],
      ["Sainsbury's Local", 'SAINSBURYS LOCAL'], ['SAINSBURYS LOCAL 0042', 'SAINSBURYS LOCAL'],
      ['Morrisons Daily', 'MORRISONS DAILY'], ['MORRISONS DAILY 123', 'MORRISONS DAILY'],
      ['Asda Express', 'ASDA EXPRESS'], ['ASDA EXPRESS', 'ASDA EXPRESS'],
      ['TESCO STORES 3317', 'TESCO'], ['Tesco', 'TESCO'], ['Tesco Extra', 'TESCO'], ['SAINSBURYS S/MKT', 'SAINSBURYS'], ['ASDA STORES', 'ASDA'],
      ['Co-op', 'CO-OP'], ['CO-OP GROUP 1234', 'CO-OP'], ['SHELL 4412', 'SHELL'], ['Tesco Mobile', 'TESCO MOBILE'],
      ['J SMITH', null], ['MUM', null], ['', null],
    ];
    for (const [shop, key] of table) expect(formatShopKeyOf(shop), JSON.stringify(shop)).toBe(key);
    // A format key gives itself back (the book's own check), and shopKeyOf is unchanged (habits and loyalty still group every Tesco).
    for (const f of SMALL_FORMATS) {
      expect(formatShopKeyOf(f.key)).toBe(f.key);
      expect(mainShopKeyOf(f.key)).toBe(f.main);
      expect(shopKeyOf(f.label)).toBe(f.main);
    }
    expect(shopKeyOf('Tesco Express')).toBe('TESCO');
    expect(mainShopKeyOf('TESCO')).toBe('TESCO');
    expect(mainShopKeyOf('CO-OP')).toBe('CO-OP');
    expect(smallFormatOf('TESCO')).toBeNull();
    expect(SMALL_FORMATS.map((f) => shopLabel(f.key))).toEqual(['Tesco Express', "Sainsbury's Local", 'Morrisons Daily', 'Asda Express']);
    expect(shopLabel('TESCO')).toBe('Tesco');
  });

  it('a small format takes its main shop\'s loyalty scheme (a Clubcard at Express is Tesco\'s)', () => {
    expect(schemeOfShop('TESCO EXPRESS')).toBe('clubcard');
    expect(schemeOfShop('SAINSBURYS LOCAL')).toBe('nectar');
    expect(schemeOfShop('MORRISONS DAILY')).toBe('more');
    expect(schemeOfShop('ASDA EXPRESS')).toBe('asda_rewards');
    expect(loyaltySchemeOf('Clubcard', 'TESCO EXPRESS')).toBe('clubcard');
    expect(loyaltySchemeOf('Nectar', 'TESCO EXPRESS')).toBeNull();
  });

  it('the book keeps a format\'s rows apart from the main shop\'s, in the same column (no schema change)', () => {
    const s = createStore();
    expect(s.prices.add(obs({ shopKey: 'TESCO EXPRESS', amountMinor: 160 }), 'u_a')).toEqual({ ok: true, status: 'added', shared: true });
    expect(s.prices.add(obs({ shopKey: 'TESCO', amountMinor: 140 }), 'u_b')).toEqual({ ok: true, status: 'added', shared: true });
    const find = (shopKey?: string) => s.prices.find({ country: 'GB', ...(shopKey ? { shopKey } : {}), itemKey: 'bread', onOrAfterDay: '2026-10-01', today: '2026-11-05' });
    expect(find('TESCO EXPRESS').map((h) => [h.shop, h.priceMinor])).toEqual([['Tesco Express', 160]]);
    expect(find('TESCO').map((h) => [h.shop, h.priceMinor])).toEqual([['Tesco', 140]]);
    expect(find().map((h) => h.shopKey).sort()).toEqual(['TESCO', 'TESCO EXPRESS']);
    // A key that is neither shopKeyOf's nor a format's is still refused.
    expect(s.prices.add(obs({ shopKey: 'TESCO EXTRA' }), 'u_a')).toEqual({ ok: false, reason: 'shop' });
    expect(s.prices.add(obs({ shopKey: 'CO-OP LOCAL' }), 'u_a')).toEqual({ ok: false, reason: 'shop' });
  });

  it('the SQLite store (schema v2, unchanged) keeps a format key like any other', () => {
    const s = createSqliteStore({ file: null, env: { STORE_KEY: '8f1c2d3e4a5b60718293a4b5c6d7e8f9a0b1c2d3e4f5061728394a5b6c7d8e9f' } });
    try {
      expect(s.prices.add(obs({ shopKey: 'SAINSBURYS LOCAL', amountMinor: 175 }), 'u_a').ok).toBe(true);
      expect(s.prices.find({ country: 'GB', shopKey: 'SAINSBURYS LOCAL', itemKey: 'bread', onOrAfterDay: '2026-10-01', today: '2026-11-05' })
        .map((h) => [h.shop, h.priceMinor])).toEqual([["Sainsbury's Local", 175]]);
      expect(s.prices.find({ country: 'GB', shopKey: 'SAINSBURYS', itemKey: 'bread', onOrAfterDay: '2026-10-01', today: '2026-11-05' })).toEqual([]);
    } finally {
      s.close();
    }
  });
});

describe('118: a lookup at a small format reads its own rows first, then says it fell back', () => {
  const ladderAt = (store: ReturnType<typeof createStore>, shopKey: string, state: Partial<UserState> = {}): LadderCtx => ({
    state: { baskets: [], txns: [], ...state } as unknown as UserState, book: store.prices, userId: 'me', country: 'GB', currency: 'GBP',
    shopKey, shop: shopLabel(shopKey), day: MON, today: MON,
  });
  const want = (name: string) => ({ name, itemKey: name, quantity: 1 });

  it('own rows first; the main shop\'s only when the format has none, and marked; a main-shop visit never reads a format\'s rows', () => {
    const s = createStore();
    s.prices.add(obs({ shopKey: 'TESCO EXPRESS', label: 'Milk', amountMinor: 155 }), 'u_a');
    s.prices.add(obs({ shopKey: 'TESCO', label: 'Milk', amountMinor: 145 }), 'u_b');
    s.prices.add(obs({ shopKey: 'TESCO', label: 'Bread', amountMinor: 140, loyaltyMinor: 110, loyaltyScheme: 'clubcard' }), 'u_b');
    s.prices.add(obs({ shopKey: 'TESCO EXPRESS', label: 'Eggs', amountMinor: 250 }), 'u_a');

    const express = priceFromStore([want('milk'), want('bread'), want('ham')], ladderAt(s, 'TESCO EXPRESS'));
    expect(express.map((i) => [i.name, i.rung, i.evidence?.amountMinor ?? null, i.evidence?.shop ?? null, i.fallback ?? null])).toEqual([
      ['milk', 'book', 155, 'Tesco Express', null],
      ['bread', 'book', 140, 'Tesco', { main: 'Tesco', format: 'Express' }],
      ['ham', 'unknown', null, null, null],
    ]);
    const main = priceFromStore([want('milk'), want('eggs')], ladderAt(s, 'TESCO'));
    expect(main.map((i) => [i.name, i.rung, i.evidence?.amountMinor ?? null, i.fallback ?? null])).toEqual([
      ['milk', 'book', 145, null], ['eggs', 'unknown', null, null],
    ]);
  });

  it('the person\'s own receipts: the format\'s first, then the main shop\'s (marked), before the shared book at the main shop', () => {
    const s = createStore();
    s.prices.add(obs({ shopKey: 'TESCO EXPRESS', label: 'Milk', amountMinor: 160 }), 'u_a');
    const receipt = (shopKey: string, line: number) => ({
      id: `bk_${shopKey}`, shop: shopLabel(shopKey), shopKey, day: '2026-11-02', currency: 'GBP' as const, source: 'receipt' as const,
      totalMinor: line, at: '2026-11-02T12:00:00.000Z', items: [{ name: 'Milk', itemKey: 'milk', quantity: 1, lineMinor: line }],
    });
    // Their own Tesco receipt: the format's shared row (160) still comes first, because it is the format's own.
    let items = priceFromStore([want('milk')], ladderAt(s, 'TESCO EXPRESS', { baskets: [receipt('TESCO', 145)] }));
    expect([items[0].rung, items[0].evidence?.amountMinor, items[0].fallback]).toEqual(['book', 160, undefined]);
    // Their own Express receipt beats everything.
    items = priceFromStore([want('milk')], ladderAt(s, 'TESCO EXPRESS', { baskets: [receipt('TESCO', 145), receipt('TESCO EXPRESS', 150)] }));
    expect([items[0].rung, items[0].evidence?.amountMinor, items[0].fallback]).toEqual(['receipt', 150, undefined]);
    // No Express price anywhere: their own Tesco receipt, marked.
    items = priceFromStore([want('bread'), { name: 'milk', itemKey: 'milk', quantity: 1 }], ladderAt(createStore(), 'TESCO EXPRESS', { baskets: [receipt('TESCO', 145)] }));
    expect([items[1].rung, items[1].evidence?.amountMinor, items[1].fallback]).toEqual(['receipt', 145, { main: 'Tesco', format: 'Express' }]);
  });

  it('a searched online price is the main shop\'s: marked at a small format, not at the main shop', async () => {
    const search = async () => ({ status: 'ok', evidence: { amountMinor: 250, currency: 'GBP' as const, source: 'search' as const, seenDay: MON, shop: 'Tesco' } });
    const start = [{ name: 'milk', itemKey: 'milk', quantity: 1, searchText: 'milk', rung: 'unknown' as const, approx: false }];
    const atExpress = await searchRung(start, search, 'GBP', undefined, smallFormatFallback('TESCO EXPRESS'));
    expect(atExpress.items[0]).toMatchObject({ rung: 'search', fallback: { main: 'Tesco', format: 'Express' } });
    const atTesco = await searchRung(start, search, 'GBP', undefined, smallFormatFallback('TESCO'));
    expect(atTesco.items[0].fallback).toBeUndefined();
    expect(smallFormatFallback('SAINSBURYS LOCAL')).toEqual({ main: "Sainsbury's", format: 'Local' });
  });

  it('the reply says so: "Tesco price; Express can be higher", on the line that fell back only', () => {
    const s = createStore();
    s.prices.add(obs({ shopKey: 'TESCO EXPRESS', label: 'Milk', amountMinor: 155 }), 'u_a');
    s.prices.add(obs({ shopKey: 'TESCO', label: 'Bread', amountMinor: 140, loyaltyMinor: 110, loyaltyScheme: 'clubcard' }), 'u_b');
    const ladder = ladderAt(s, 'TESCO EXPRESS');
    const items = priceFromStore([want('milk'), want('bread')], ladder);
    const reply = withCurrency('GBP', () => composeBasketReply({ items, shop: 'Tesco Express', bankTotal: 1520, hasCard: () => false, ladder, askScheme: () => null }));
    expect(reply?.text).toBe([
      "Here's what I could price from your Tesco Express shop:",
      'Milk about £1.55 (seen 5 Nov)',
      'Bread about £1.40, or £1.10 with Clubcard (Tesco price; Express can be higher, seen 5 Nov)',
      'That comes to about £2.95 of your £15.20 at Tesco Express.',
      'Milk was the biggest part of it.',
    ].join('\n'));
    expect(checkMessage(reply!.text, 'reply')).toEqual([]);
    // Each source, as a line view.
    const line = (from: 'receipt' | 'book' | 'search') => withCurrency('GBP', () => basketCopy.basketLine({
      name: 'milk', quantity: 1, from, about: from !== 'receipt', regular: 145, leadLoyalty: false, seen: '2026-11-02', fallback: { main: 'Tesco', format: 'Express' },
    }));
    expect([line('receipt'), line('book'), line('search')]).toEqual([
      'Milk £1.45 (Tesco price; Express can be higher, your receipt, 2 Nov)',
      'Milk about £1.45 (Tesco price; Express can be higher, seen 2 Nov)',
      'Milk about £1.45 (Tesco price; Express can be higher, seen online 2 Nov)',
    ]);
  });

  it('a price that already fell back to Tesco is never "cheaper at Tesco"; an Express price can be', () => {
    const s = createStore();
    s.prices.add(obs({ shopKey: 'TESCO', label: 'Chicken', amountMinor: 400, seenDay: '2026-11-04', today: '2026-11-04' }), 'u_c');
    s.prices.add(obs({ shopKey: 'TESCO', label: 'Chicken', amountMinor: 300 }), 'u_b');
    const ladder = ladderAt(s, 'TESCO EXPRESS');
    const fell = priceFromStore([want('chicken')], ladder);
    expect(fell[0].fallback).toBeDefined();
    expect(cheaperElsewhere(fell, ladder, () => false)).toBeNull();
    s.prices.add(obs({ shopKey: 'TESCO EXPRESS', label: 'Chicken', amountMinor: 450 }), 'u_a');
    const own = priceFromStore([want('chicken')], ladder);
    expect(own[0].fallback).toBeUndefined();
    expect(cheaperElsewhere(own, ladder, () => false)).toMatchObject({ shop: 'Tesco', amountMinor: 300 });
  });

  it('visitShop: a bank line that names the format prices the visit there; anything else leaves the visit as it is', () => {
    const state = { txns: [
      { id: 't1', date: MON, amount: -1520, description: 'TESCO EXPRESS 3492', type: 'card', category: 'Food' },
      { id: 't2', date: MON, amount: -1520, description: 'TESCO STORES 3492', type: 'card', category: 'Food' },
      { id: 't3', date: MON, amount: -1520, description: 'SAINSBURYS LOCAL', type: 'card', category: 'Food' },
    ] } as unknown as UserState;
    const v = (txnId: string) => visitShop(state, { shopKey: 'TESCO', shop: 'Tesco', txnId });
    expect(v('t1')).toEqual({ shopKey: 'TESCO EXPRESS', shop: 'Tesco Express' });
    expect(v('t2')).toEqual({ shopKey: 'TESCO', shop: 'Tesco' });
    expect(v('t3')).toEqual({ shopKey: 'TESCO', shop: 'Tesco' }); // another shop's format: never moved to it
    expect(v('gone')).toEqual({ shopKey: 'TESCO', shop: 'Tesco' });
  });
});

// =====================================================================================================================================
// 120: a typed label before it is shared
// =====================================================================================================================================

describe('120: a typed label loses "for <name>" and names before it is shared, or is refused', () => {
  it('shareableTypedLabel', () => {
    const table: [string, string[], string | null][] = [
      ['nappies for Jay', [], 'nappies'],
      ['Nappies for jay', [], 'Nappies'],
      ['cake for my mum', [], 'cake'],
      ['milk for me', [], 'milk'],
      ['flowers for my wife', [], 'flowers'],
      ['nappies (for Jay)', [], 'nappies'],
      ["Jay's nappies", [], 'nappies'],
      ["mum's birthday cake", [], 'birthday cake'],
      ['cake for Ayo', ['Ayo'], 'cake'],
      ["Ayo's cake", ['ayo'], 'cake'],
      ['bags for life', [], 'bags for life'],
      ['food for dogs', [], 'food for dogs'],
      ['shampoo for kids', [], 'shampoo for kids'],
      ['bread for 2', [], 'bread for 2'],
      ['semi skimmed milk 2 pints', [], 'semi skimmed milk 2 pints'],
      // Refused: an unknown word after "for" might be a name; a name left anywhere.
      ['nappies for Jayden', [], null],
      ['cake for Ayo', [], null],
      ['Jack Daniels', [], null],
      ["Uncle Ben's rice", [], "Uncle Ben's rice"], // a brand (rework, finding 4): kept whole
      ['sarah cake', [], null],
      ['rose wine', ['Rose'], null],
      ['for Jay', [], null],
      ['Jay', [], null],
    ];
    for (const [label, names, out] of table) expect(shareableTypedLabel(label, names), `${label} / ${names.join(',')}`).toBe(out);
  });

  it('the book keeps only what is left, under its own item key; two people\'s "for <name>" prices meet on one row', () => {
    const s = createStore();
    const day = { seenDay: MON, today: MON, shopKey: 'TESCO' };
    expect(s.prices.add(typed({ ...day, label: 'nappies for Jay', amountMinor: 500 }), 'u_a')).toEqual({ ok: true, status: 'added', shared: false });
    expect(s.prices.add(typed({ ...day, label: 'Nappies for my sister', amountMinor: 500 }), 'u_b')).toEqual({ ok: true, status: 'added', shared: true });
    const hits = s.prices.find({ country: 'GB', shopKey: 'TESCO', itemKey: 'nappies', onOrAfterDay: '2026-10-01', today: MON });
    expect(hits.map((h) => [h.label, h.itemKey, h.people, h.source])).toEqual([['nappies', 'nappies', 2, 'typed']]);
    expect(s.prices.find({ country: 'GB', shopKey: 'TESCO', itemKey: 'nappies for jay', onOrAfterDay: '2026-10-01', today: MON })).toEqual([]);
    // Refused outright: a name left, an unknown word after "for", a key that carries a name.
    expect(s.prices.add(typed({ ...day, label: 'nappies for Jayden', amountMinor: 500 }), 'u_a')).toEqual({ ok: false, reason: 'label' });
    expect(s.prices.add(typed({ ...day, label: 'Jack Daniels', amountMinor: 2000 }), 'u_a')).toEqual({ ok: false, reason: 'label' });
    expect(s.prices.add(typed({ ...day, label: 'cake', itemKey: 'cake for jay', amountMinor: 300 }), 'u_a')).toEqual({ ok: false, reason: 'label' });
    // The giver's own names are taken off too, and are never stored.
    expect(s.prices.add(typed({ ...day, label: 'cake for Ayo', personNames: ['Ayo'], amountMinor: 300 }), 'u_a')).toMatchObject({ ok: true });
    expect(s.prices.add(typed({ ...day, label: 'cake for Ayo', amountMinor: 300 }), 'u_b')).toEqual({ ok: false, reason: 'label' });
    expect(JSON.stringify(s.prices.find({ country: 'GB', itemKey: 'cake', onOrAfterDay: '2026-10-01', today: MON }))).not.toMatch(/ayo|jay/i);
    expect(s.prices.size()).toBe(2);
  });

  it('a receipt line is not changed by the typed-label rule (it is what the shop printed)', () => {
    const s = createStore();
    expect(s.prices.add(obs({ label: 'Bags for Life' }), 'u_a')).toMatchObject({ ok: true });
    expect(s.prices.find({ country: 'GB', shopKey: 'TESCO', itemKey: 'bags for life', onOrAfterDay: '2026-10-01', today: '2026-11-05' })).toHaveLength(1);
  });

  it('the person\'s own basket keeps their words', () => {
    expect(tidyOwnLabel('nappies for Jay')).toBe('nappies for Jay');
    expect(tidyOwnLabel("Jay's nappies")).toBe("Jay's nappies");
  });
});

// =====================================================================================================================================
// 118 + 120 end to end: a basket question after a TESCO EXPRESS payment (BASKETS_ENABLED=1)
// =====================================================================================================================================

let n = 0;
function card(pence: number, date: string, description: string, category: Txn['category'] = 'Food'): Txn {
  n += 1;
  return { id: `r8_${n}`, date, amount: -pence, description, type: 'card', category };
}
const at = (day: string, hhmm: string) => londonAt(day, hhmm);

/** Sam's fortnightly Tesco shop; the newest visit's bank line names the format. The basket question is asked at 20:30. */
async function askedAfter(visitLine: string) {
  basketsOn();
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'answered';
  state.txns = state.txns.filter((t) => !/TESCO|LIDL|ALDI/.test(t.description));
  for (const [d, p] of [['2026-09-14', 1420], ['2026-09-28', 1610], ['2026-10-12', 1535], ['2026-10-26', 1390]] as [string, number][]) state.txns.push(card(p, d, 'TESCO STORES 3492'));
  refresh(state, clock.now());
  store.put(state);
  clock.set(at(MON, '12:00').toISOString());
  await afterNewTxns(deps, userId, [card(2000, MON, 'ZARA UK', 'Shopping')]);
  clock.set(at(MON, '12:30').toISOString());
  await afterNewTxns(deps, userId, [card(1520, MON, visitLine)]);
  await fireDue(deps, userId, at(MON, '20:30'));
  const q = () => store.require(userId).questions.find((x) => x.kind === 'basket') as Question;
  expect(q().status).toBe('asked');
  clock.set(at(MON, '20:40').toISOString());
  const say = async (text: string) => {
    const before = state.outbox.length;
    await handleInbound(deps, { userId, text, channel: 'simulator' });
    await basketsSettled();
    return state.outbox.slice(before);
  };
  return { store, state, userId, q, say };
}

describe('118 + 120 end to end: a typed basket after a TESCO EXPRESS payment', () => {
  it('priced at Tesco Express first, the fallback said; the typed "Jay\'s nappies" price shared as "nappies"; the basket keeps the words', async () => {
    const w = await askedAfter('TESCO EXPRESS 3492');
    expect(w.q().basket).toMatchObject({ shopKey: 'TESCO', shop: 'Tesco' }); // the habit and the question are Tesco's, as before
    w.store.prices.add(obs({ shopKey: 'TESCO EXPRESS', label: 'Milk', amountMinor: 155 }), 'someone-else');
    w.store.prices.add(obs({ shopKey: 'TESCO', label: 'Bread', amountMinor: 140 }), 'someone-else');
    const out = await w.say("milk, bread and Jay's nappies 4.50");
    expect(out.map((m) => m.kind)).toEqual(['answer_ack', 'reply']);
    const lines = out[1].text.split('\n');
    expect(lines[0]).toBe("Here's what I could price from your Tesco Express shop:");
    expect(lines).toContain('Milk about £1.55 (seen 5 Nov)');
    expect(lines).toContain('Bread about £1.40 (Tesco price; Express can be higher, seen 5 Nov)');
    expect(lines).toContain("Jay's nappies £4.50 (you said)");
    clean(out);

    // The person's own record keeps their words, at Tesco Express.
    const kept = w.state.baskets!.find((b) => b.source === 'typed')!;
    expect(kept).toMatchObject({ shop: 'Tesco Express', shopKey: 'TESCO EXPRESS' });
    expect(kept.items.map((i) => i.name)).toContain("jay's nappies");
    // The book's copy is "nappies" at Tesco Express: a second person typing the same price makes it shared, under "nappies".
    expect(w.store.prices.add(typed({ shopKey: 'TESCO EXPRESS', label: 'nappies', amountMinor: 450, seenDay: MON, today: MON }), 'another')).toEqual({ ok: true, status: 'added', shared: true });
    const hits = w.store.prices.find({ country: 'GB', shopKey: 'TESCO EXPRESS', itemKey: 'nappies', onOrAfterDay: '2026-10-01', today: MON });
    expect(hits.map((h) => [h.label, h.people])).toEqual([['nappies', 2]]);
    expect(JSON.stringify(w.store.prices.find({ country: 'GB', itemKey: 'nappies', onOrAfterDay: '2026-10-01', today: MON }))).not.toMatch(/jay|sam/i);
  });

  it('a TESCO STORES payment is priced at Tesco exactly as before (no fallback words)', async () => {
    const w = await askedAfter('TESCO STORES 3492');
    w.store.prices.add(obs({ shopKey: 'TESCO EXPRESS', label: 'Milk', amountMinor: 155 }), 'someone-else');
    w.store.prices.add(obs({ shopKey: 'TESCO', label: 'Bread', amountMinor: 140 }), 'someone-else');
    const out = await w.say('milk and bread');
    expect(out[1].text).toBe([
      "Here's what I could price from your Tesco shop:", 'Bread about £1.40 (seen 5 Nov)', 'No price yet for milk.',
      'That comes to about £1.40 of your £15.20 at Tesco.',
    ].join('\n'));
  });
});

// =====================================================================================================================================
// Receipts end to end (MEDIA_ENABLED=1): 118 and 132
// =====================================================================================================================================

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
const IMAGES: VisionImage[] = [{ bytes: JPEG, contentType: 'image/jpeg' }];
type Line = { name: string; qty: number; unit_price: number | null; line_total: number; loyalty_discount: number };
const L = (name: string, line_total: number, o: Partial<Line> = {}): Line => ({ name, qty: 1, unit_price: line_total, line_total, loyalty_discount: 0, ...o });
function receipt(o: { merchant: string; total: number; lines: Line[]; discount?: number; loyalty?: string | null; tax?: number }) {
  return {
    kind: 'receipt', screenshot: null,
    receipt: { merchant: o.merchant, total: o.total, currency: 'GBP', date: MON, line_items: o.lines, tax: o.tax ?? 0, service: 0, discount: o.discount ?? 0, loyalty_scheme: o.loyalty ?? null },
  };
}
const EXPRESS = receipt({
  merchant: 'TESCO EXPRESS', total: 5.6, discount: 0.4, loyalty: 'Clubcard',
  lines: [L('Semi Skimmed Milk 2.272L', 1.65, { loyalty_discount: 0.4 }), L('Hovis Wholemeal Bread 800g', 1.4), L('Cheddar Cheese 400g', 2.95)],
});
/** A diner bill: the lines come to £13.20, the printed total is £15.20, no tax line read (a £2.00 tax-shaped gap). */
const TAXED = receipt({ merchant: 'Pret A Manger', total: 15.2, lines: [L('Steak Sandwich', 8.0), L('Red Wine', 5.2)] });

async function photoWorld(vision: unknown) {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  let answer = vision;
  const llm = new FakeLlm({ vision: () => answer });
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'answered';
  state.txns = state.txns.filter((t) => !/TESCO|PRET/.test(t.description));
  refresh(state, clock.now());
  store.put(state);
  clock.set(londonAt(MON, '12:00').toISOString());
  const s = () => store.require(userId);
  const photo = (v: unknown = answer) => { answer = v; return handleInbound(deps, { userId, text: '', channel: 'simulator', images: IMAGES }); };
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  const spent = () => refresh(s(), clock.now()).day.spentToday;
  return { store, s, photo, say, spent };
}

describe('118: a receipt that names the format', () => {
  it('kept and priced at Tesco Express (Clubcard price kept), and still linked to a TESCO STORES bank payment', async () => {
    mediaOn();
    const w = await photoWorld(EXPRESS);
    w.s().txns.push({ id: 'b_tesco', date: MON, amount: -560, description: 'TESCO STORES 3492', type: 'card', category: 'Food' });
    w.store.put(w.s());
    const out = await w.photo();
    expect(texts(out)).toEqual(["Got your Tesco Express receipt, 3 items. It matches the £5.60 in the payment from your bank, so it's already counted."]);
    clean(out);
    expect(w.s().baskets![0]).toMatchObject({ shop: 'Tesco Express', shopKey: 'TESCO EXPRESS', txnId: 'b_tesco' });
    const find = (shopKey: string, itemKey: string) => w.store.prices.find({ country: 'GB', shopKey, itemKey, onOrAfterDay: '2026-10-01', today: MON });
    expect(find('TESCO EXPRESS', 'semi skimmed milk 2.272l').map((h) => [h.priceMinor, h.loyaltyMinor, h.loyaltyScheme])).toEqual([[165, 125, 'clubcard']]);
    expect(find('TESCO', 'semi skimmed milk 2.272l')).toEqual([]);
  });
});

describe('132: a receipt short of its total by a tax-shaped gap', () => {
  it('missingTaxGap: the gap and what the lines come to; null for a receipt that adds up or a gap that is not tax-shaped', () => {
    const read = (o: Partial<ReceiptRead>): ReceiptRead => ({
      merchant: 'Pret', currency: 'GBP', date: MON, totalMinor: 1520, taxMinor: 0, serviceMinor: 0, discountMinor: 0, loyaltyScheme: null, lines: [], ...o,
    });
    const line = (name: string, total: number) => ({ name, qty: 1, unitMinor: total, lineTotalMinor: total, loyaltyDiscountMinor: 0 });
    const cap = { amountCapMinor: 100_000_000 };
    const taxed = read({ lines: [line('Steak Sandwich', 800), line('Red Wine', 520)] });
    expect(checkReceipt(taxed, cap)).toEqual({ ok: false, why: 'missing_tax' }); // the check itself is unchanged
    expect(missingTaxGap(taxed, cap)).toEqual({ gapMinor: 200, itemsMinor: 1320 });
    expect(missingTaxGap(read({ lines: [line('Milk', 1520)] }), cap)).toBeNull();                 // adds up
    expect(missingTaxGap(read({ lines: [line('Milk', 165), line('Bread', 140)] }), cap)).toBeNull(); // far short: a blurry photo
    expect(missingTaxGap(read({ lines: [line('Milk', 1519)] }), cap)).toBeNull();                 // within the row noise
    expect(missingTaxGap(read({ lines: [line('Steak', 800), line('Wine', 520)], taxMinor: 50 }), cap)).toBeNull(); // a tax line was read
    // With a discount, "the items come to" is the lines less the discount: the total less the gap.
    expect(missingTaxGap(read({ lines: [line('Steak', 900), line('Wine', 520)], discountMinor: 100 }), cap)).toEqual({ gapMinor: 200, itemsMinor: 1320 });
  });

  it('the exact words', () => {
    expect(withCurrency('GBP', () => rc.receiptTaxAsk({ items: 1320, total: 1520, tax: 200 }))).toBe('The items come to £13.20 and the total is £15.20. Add the £2.00 as tax?');
    expect(withCurrency('GBP', () => rc.receiptTaxAsk({ items: 1300, total: 1500, tax: 200 }))).toBe('The items come to £13.00 and the total is £15.00. Add the £2.00 as tax?');
    expect(withCurrency('NGN', () => rc.receiptTaxAsk({ items: 1_320_000, total: 1_520_000, tax: 200_000 }))).toBe('The items come to ₦13,200 and the total is ₦15,200. Add the ₦2,000 as tax?');
  });

  it('asks first and keeps nothing; yes keeps it with one tax line (never shared) and goes on to "Add this £15.20…?"', async () => {
    mediaOn();
    const w = await photoWorld(TAXED);
    const before = w.spent();
    const out = await w.photo();
    expect(texts(out)).toEqual(['The items come to £13.20 and the total is £15.20. Add the £2.00 as tax?']);
    expect(out[0].kind).toBe('question');
    clean(out);
    expect(w.s().baskets).toBeUndefined();
    expect(w.store.prices.size()).toBe(0);
    expect(w.s().flow).toMatchObject({ type: 'receipt_log', amountMinor: 1520, tax: { gapMinor: 200, itemsMinor: 1320 } });

    const yes = await w.say('yes');
    expect(texts(yes)).toEqual(["Got your Pret receipt, 2 items. Add this £15.20 to today's spending?"]);
    expect(yes[0].kind).toBe('question');
    clean(yes);
    const [basket] = w.s().baskets!;
    expect(basket).toMatchObject({ shop: 'Pret', shopKey: 'PRET A MANGER', totalMinor: 1520, taxMinor: 200, source: 'receipt' });
    expect(basket.items.map((i) => [i.name, i.lineMinor])).toEqual([['Steak Sandwich', 800], ['Red Wine', 520]]);
    // Rework finding 2 (rule A): the lines never added up on their own, so none of them reach the book; the tax line never does.
    expect(w.store.prices.size()).toBe(0);
    expect(w.store.prices.find({ country: 'GB', shopKey: 'PRET A MANGER', itemKey: 'tax', onOrAfterDay: '2026-10-01', today: MON })).toEqual([]);
    expect(w.spent()).toBe(before);
    expect(w.s().flow).toMatchObject({ type: 'receipt_log', amountMinor: 1520 });
    expect((w.s().flow as { tax?: unknown }).tax).toBeUndefined();

    // The second yes logs it as any receipt; the same photo again is "already have".
    const logged = await w.say('yes');
    expect(logged[0].text).toMatch(/^Got it, £15\.20 on Pret/);
    expect(w.spent()).toBe(before + 1520);
    expect(texts(await w.photo())).toEqual(['I already have your Pret receipt (£15.20).']);
    expect(w.s().baskets).toHaveLength(1);
  });

  it('no refuses it as today: nothing kept, nothing shared, nothing logged', async () => {
    mediaOn();
    const w = await photoWorld(TAXED);
    const before = w.spent();
    await w.photo();
    const no = await w.say('no');
    expect(texts(no)).toEqual([rc.RECEIPT_NOT_RECONCILED_LINE]);
    expect(w.s().baskets).toBeUndefined();
    expect(w.store.prices.size()).toBe(0);
    expect(w.s().flow).toBeUndefined();
    expect(w.spent()).toBe(before);
  });

  it('MEDIA_ENABLED switched off before the yes: nothing is kept', async () => {
    mediaOn();
    const w = await photoWorld(TAXED);
    await w.photo();
    vi.unstubAllEnvs();
    expect(texts(await w.say('yes'))).toEqual([rc.RECEIPT_NOT_RECONCILED_LINE]);
    expect(w.s().baskets).toBeUndefined();
    expect(w.store.prices.size()).toBe(0);
  });

  it('a gap that is not tax-shaped is still refused at once (as before)', async () => {
    mediaOn();
    const w = await photoWorld(receipt({ merchant: 'Tesco', total: 15.2, lines: [L('Milk', 1.65), L('Bread', 1.4)] }));
    expect(texts(await w.photo())).toEqual([rc.RECEIPT_NOT_RECONCILED_LINE]);
    expect(w.s().flow).toBeUndefined();
  });
});

// =====================================================================================================================================
// Rework of 3399b05d (review findings 1 to 5)
// =====================================================================================================================================

describe('rework finding 3 and 4: possessives in a typed label', () => {
  it('brands are kept whole; common nouns kept; names taken off unless that leaves another product; unknown possessives refused', () => {
    const table: [string, string[], string | null][] = [
      // Finding 3: an unknown possessive might be a person, whatever its case.
      ["Siobhan's cake", [], null],
      ["siobhan's cake", [], null],
      ["birthday cake Siobhan's", [], null],
      // A known name, lower or upper case alike.
      ["jay's cake", [], 'cake'],
      ["Jay's cake", [], 'cake'],
      ["Jay's birthday cake", [], 'birthday cake'],
      ["mum's birthday cake", [], 'birthday cake'],
      ["Ayo's cake", ['Ayo'], 'cake'],
      // Finding 4: brands kept whole, never stripped to a misleading label.
      ["Ella's Kitchen pouches", [], "Ella's Kitchen pouches"],
      ["ella's kitchen pouches", [], "ella's kitchen pouches"],
      ["Ben's Original rice", [], "Ben's Original rice"],
      ["Lily's kitchen dog food", [], "Lily's kitchen dog food"],
      ["Jacob's cream crackers", [], "Jacob's cream crackers"],
      ['Jacobs cream crackers', [], 'Jacobs cream crackers'],
      ["Kellogg's cornflakes", [], "Kellogg's cornflakes"],
      ['Kelloggs cornflakes', [], 'Kelloggs cornflakes'],
      ["McVitie's digestives", [], "McVitie's digestives"],
      ["Hellmann's mayo", [], "Hellmann's mayo"],
      ["Sainsbury's own bread", [], "Sainsbury's own bread"],
      ["Ben & Jerry's ice cream", [], "Ben & Jerry's ice cream"],
      ["Aunt Bessie's yorkshire puddings", [], "Aunt Bessie's yorkshire puddings"],
      ["Tony's Chocolonely bar", [], "Tony's Chocolonely bar"],
      ["Hartley's jam", [], "Hartley's jam"],
      ["Lyle's golden syrup", [], "Lyle's golden syrup"],
      ["Nando's sauce", [], "Nando's sauce"],
      ["Jay's Kellogg's cornflakes", [], "Kellogg's cornflakes"],
      // A one-word brand that is also a given name counts only before its products; one of the giver's names is not a brand.
      ["Jacob's cake", [], 'cake'],
      ["Hartley's jam", ['Hartley'], 'jam'],
      // A name taken off would leave another product's name: refused instead.
      ["Bob's Kitchen pouches", ['Bob'], null],
      ["Jay's Original rice", [], null],
      ["Jay's kitchen roll", [], null],
      // Common-noun possessives are not names.
      ["Goat's cheese", [], "Goat's cheese"],
      ["shepherd's pie", [], "shepherd's pie"],
      ["Lamb's lettuce", [], "Lamb's lettuce"],
      ['nappies for Jay', [], 'nappies'],
    ];
    for (const [label, names, out] of table) expect(shareableTypedLabel(label, names), `${label} / ${names.join(',')}`).toBe(out);
  });

  it('the book refuses an unknown possessive and keeps a brand label whole', () => {
    const s = createStore();
    const day = { seenDay: MON, today: MON, shopKey: 'TESCO' };
    expect(s.prices.add(typed({ ...day, label: "Siobhan's cake", amountMinor: 300 }), 'u_a')).toEqual({ ok: false, reason: 'label' });
    expect(s.prices.add(typed({ ...day, label: "Ella's Kitchen pouches", amountMinor: 120 }), 'u_a')).toMatchObject({ ok: true });
    expect(s.prices.add(typed({ ...day, label: "Ella's Kitchen pouches", amountMinor: 120 }), 'u_b')).toMatchObject({ ok: true, shared: true });
    const hits = s.prices.find({ country: 'GB', shopKey: 'TESCO', itemKey: 'ellas kitchen pouches', onOrAfterDay: '2026-10-01', today: MON });
    expect(hits.map((h) => h.label)).toEqual(["Ella's Kitchen pouches"]);
    expect(s.prices.find({ country: 'GB', shopKey: 'TESCO', itemKey: 'kitchen pouches', onOrAfterDay: '2026-10-01', today: MON })).toEqual([]);
  });
});

/** The Express receipt's lines under a receipt that names only "Tesco". */
const PLAIN_TESCO = receipt({
  merchant: 'Tesco', total: 5.6, discount: 0.4, loyalty: 'Clubcard',
  lines: [L('Semi Skimmed Milk 2.272L', 1.65, { loyalty_discount: 0.4 }), L('Hovis Wholemeal Bread 800g', 1.4), L('Cheddar Cheese 400g', 2.95)],
});

describe('rework finding 1 (118): a "Tesco" receipt paid by a TESCO EXPRESS bank line is priced at Tesco Express', () => {
  const findAt = (w: Awaited<ReturnType<typeof photoWorld>>, shopKey: string, itemKey: string) =>
    w.store.prices.find({ country: 'GB', shopKey, itemKey, onOrAfterDay: '2026-10-01', today: MON });

  it('payment already in: the lines go straight to the format key', async () => {
    mediaOn();
    const w = await photoWorld(PLAIN_TESCO);
    w.s().txns.push({ id: 'b_exp', date: MON, amount: -560, description: 'TESCO EXPRESS 3021', type: 'card', category: 'Food' });
    w.store.put(w.s());
    const out = await w.photo();
    expect(texts(out)).toEqual(["Got your Tesco receipt, 3 items. It matches the £5.60 in the payment from your bank, so it's already counted."]);
    clean(out);
    expect(w.s().baskets![0]).toMatchObject({ shopKey: 'TESCO EXPRESS', shop: 'Tesco Express', txnId: 'b_exp' });
    expect(findAt(w, 'TESCO EXPRESS', 'semi skimmed milk 2.272l').map((h) => [h.priceMinor, h.loyaltyMinor, h.loyaltyScheme])).toEqual([[165, 125, 'clubcard']]);
    expect(findAt(w, 'TESCO EXPRESS', 'hovis wholemeal bread 800g').map((h) => h.priceMinor)).toEqual([140]);
    for (const k of ['semi skimmed milk 2.272l', 'hovis wholemeal bread 800g', 'cheddar cheese 400g']) expect(findAt(w, 'TESCO', k)).toEqual([]);
  });

  it('a TESCO STORES payment leaves it at Tesco, as before', async () => {
    mediaOn();
    const w = await photoWorld(PLAIN_TESCO);
    w.s().txns.push({ id: 'b_st', date: MON, amount: -560, description: 'TESCO STORES 3021', type: 'card', category: 'Food' });
    w.store.put(w.s());
    await w.photo();
    expect(w.s().baskets![0]).toMatchObject({ shopKey: 'TESCO', shop: 'Tesco', txnId: 'b_st' });
    expect(findAt(w, 'TESCO', 'hovis wholemeal bread 800g').map((h) => h.priceMinor)).toEqual([140]);
    expect(findAt(w, 'TESCO EXPRESS', 'hovis wholemeal bread 800g')).toEqual([]);
  });

  it('payment comes in after the lines were shared: the person\'s rows move to the format; someone else\'s Tesco row stays', async () => {
    mediaOn();
    const w = await photoWorld(PLAIN_TESCO);
    w.store.prices.add(obs({ shopKey: 'TESCO', label: 'Hovis Wholemeal Bread 800g', amountMinor: 140, seenDay: MON, today: MON }), 'someone-else');
    const first = await w.photo();
    expect(texts(first)).toEqual(["Got your Tesco receipt, 3 items. Add this £5.60 to today's spending?"]);
    expect(findAt(w, 'TESCO', 'semi skimmed milk 2.272l').map((h) => h.priceMinor)).toEqual([165]);
    expect(findAt(w, 'TESCO', 'hovis wholemeal bread 800g').map((h) => h.people)).toEqual([2]);

    w.s().txns.push({ id: 'b_late', date: MON, amount: -560, description: 'TESCO EXPRESS 3021', type: 'card', category: 'Food' });
    w.store.put(w.s());
    const yes = await w.say('yes');
    clean(yes);
    expect(w.s().baskets![0]).toMatchObject({ shopKey: 'TESCO EXPRESS', shop: 'Tesco Express', txnId: 'b_late' });
    expect(findAt(w, 'TESCO EXPRESS', 'semi skimmed milk 2.272l').map((h) => [h.priceMinor, h.loyaltyMinor, h.loyaltyScheme, h.people])).toEqual([[165, 125, 'clubcard', 1]]);
    expect(findAt(w, 'TESCO', 'semi skimmed milk 2.272l')).toEqual([]);
    expect(findAt(w, 'TESCO', 'cheddar cheese 400g')).toEqual([]);
    // The other person's Tesco bread row stays at Tesco (with them alone); this person's entry is at Tesco Express.
    expect(findAt(w, 'TESCO', 'hovis wholemeal bread 800g').map((h) => [h.priceMinor, h.people, h.mine])).toEqual([[140, 1, false]]);
    expect(findAt(w, 'TESCO EXPRESS', 'hovis wholemeal bread 800g').map((h) => [h.priceMinor, h.people])).toEqual([[140, 1]]);
  });

  it('moveReceiptShop: only a main shop to its own format, only this person\'s receipt entry, in both stores', () => {
    for (const make of [() => createStore(), () => createSqliteStore({ file: null, env: { STORE_KEY: '8f1c2d3e4a5b60718293a4b5c6d7e8f9a0b1c2d3e4f5061728394a5b6c7d8e9f' } })]) {
      const s = make();
      try {
        s.prices.add(obs({ label: 'Milk', amountMinor: 165, loyaltyMinor: 125, loyaltyScheme: 'clubcard' }), 'u_a');
        s.prices.add(obs({ label: 'Milk', amountMinor: 165 }), 'u_b');
        s.prices.add(typed({ label: 'Milk', amountMinor: 165 }), 'u_a');
        const m = { country: 'GB' as const, from: 'TESCO', itemKey: 'milk', seenDay: '2026-11-05', today: '2026-11-05' };
        expect(s.prices.moveReceiptShop('u_a', { ...m, to: 'SAINSBURYS LOCAL' })).toBe(0);
        expect(s.prices.moveReceiptShop('u_a', { ...m, from: 'TESCO EXPRESS', to: 'TESCO' })).toBe(0);
        expect(s.prices.moveReceiptShop('u_a', { ...m, to: 'TESCO EXPRESS' })).toBe(1);
        const at = (shopKey: string) => s.prices.find({ country: 'GB', shopKey, itemKey: 'milk', onOrAfterDay: '2026-10-01', today: '2026-11-05', userId: 'u_a' });
        expect(at('TESCO EXPRESS').map((h) => [h.priceMinor, h.loyaltyMinor ?? null, h.people, h.mine])).toEqual([[165, 125, 1, true]]);
        // u_b's receipt and u_a's own typed entry stay at Tesco; the loyalty price left with u_a's receipt.
        expect(at('TESCO').map((h) => [h.priceMinor, h.loyaltyMinor ?? null, h.people, h.mine, h.source])).toEqual([[165, null, 2, true, 'receipt']]);
        expect(s.prices.moveReceiptShop('u_a', { ...m, to: 'TESCO EXPRESS' })).toBe(0); // nothing of theirs left to move
      } finally {
        (s as { close?: () => void }).close?.();
      }
    }
  });
});

describe('rework finding 2 (rule A): a receipt kept on a tax yes shares none of its lines', () => {
  it('milk £3.50 misread as £1.50 (lines £8.00, total £10.00): kept for the person, nothing in the book', async () => {
    mediaOn();
    const w = await photoWorld(receipt({ merchant: 'Tesco', total: 10, lines: [L('Semi Skimmed Milk 2.272L', 1.5), L('Cheddar Cheese 400g', 3.25), L('Hovis Wholemeal Bread 800g', 3.25)] }));
    const out = await w.photo();
    expect(texts(out)).toEqual(['The items come to £8.00 and the total is £10.00. Add the £2.00 as tax?']);
    const yes = await w.say('yes');
    clean(yes);
    expect(w.s().baskets![0]).toMatchObject({ shopKey: 'TESCO', totalMinor: 1000, taxMinor: 200 });
    expect(w.s().baskets![0].items.map((i) => [i.name, i.lineMinor])).toContainEqual(['Semi Skimmed Milk 2.272L', 150]);
    expect(w.store.prices.size()).toBe(0);
    // A later bank line naming the format moves nothing (there is nothing shared), and still adds nothing to the book.
    w.s().txns.push({ id: 'b_x', date: MON, amount: -1000, description: 'TESCO EXPRESS 3021', type: 'card', category: 'Food' });
    w.store.put(w.s());
    await w.say('yes');
    expect(w.s().baskets![0]).toMatchObject({ shopKey: 'TESCO EXPRESS', txnId: 'b_x' });
    expect(w.store.prices.size()).toBe(0);
  });
});

describe('rework finding 5: a small GB gap is asked as a charge', () => {
  it('the words', () => {
    expect(withCurrency('GBP', () => rc.receiptChargeAsk({ items: 490, total: 500, tax: 10 }))).toBe('The items come to £4.90 and the total is £5.00. Add the £0.10 as a charge (like a bag)?');
  });

  it('10p short: "as a charge (like a bag)?"; yes keeps it like the tax line, never shared', async () => {
    mediaOn();
    const w = await photoWorld(receipt({ merchant: 'Tesco', total: 5, lines: [L('Hovis Wholemeal Bread 800g', 1.4), L('Cheddar Cheese 400g', 3.5)] }));
    const out = await w.photo();
    expect(texts(out)).toEqual(['The items come to £4.90 and the total is £5.00. Add the £0.10 as a charge (like a bag)?']);
    expect(out[0].kind).toBe('question');
    clean(out);
    const yes = await w.say('yes');
    clean(yes);
    expect(w.s().baskets![0]).toMatchObject({ totalMinor: 500, taxMinor: 10 });
    expect(w.store.prices.size()).toBe(0);
  });

  it('50p is still a charge; 60p is asked as tax (the owner\'s words)', async () => {
    mediaOn();
    const w = await photoWorld(receipt({ merchant: 'Tesco', total: 5.4, lines: [L('Hovis Wholemeal Bread 800g', 1.4), L('Cheddar Cheese 400g', 3.5)] }));
    expect(texts(await w.photo())).toEqual(['The items come to £4.90 and the total is £5.40. Add the £0.50 as a charge (like a bag)?']);
    await w.say('no');
    expect(texts(await w.photo(receipt({ merchant: 'Tesco', total: 5.5, lines: [L('Hovis Wholemeal Bread 800g', 1.4), L('Cheddar Cheese 400g', 3.5)] }))))
      .toEqual(['The items come to £4.90 and the total is £5.50. Add the £0.60 as tax?']);
  });
});

// =====================================================================================================================================
// Rework 2 (re-review of 14246b01)
// =====================================================================================================================================

describe('rework 2, finding 1: a re-sent receipt is recognised after its key moved to the format', () => {
  const findAt = (w: Awaited<ReturnType<typeof photoWorld>>, shopKey: string, itemKey: string) =>
    w.store.prices.find({ country: 'GB', shopKey, itemKey, onOrAfterDay: '2026-10-01', today: MON });

  it('sameReceipt compares the main shop: Tesco and Tesco Express are the same receipt; Tesco and Sainsbury\'s are not', () => {
    const b = (shopKey: string) => ({
      id: `bk_${shopKey}`, shop: shopLabel(shopKey), shopKey, day: MON, currency: 'GBP' as const, source: 'receipt' as const, totalMinor: 140,
      at: '2026-11-09T12:00:00.000Z', items: [{ name: 'Bread', itemKey: 'bread', quantity: 1, lineMinor: 140 }],
    });
    expect(sameReceipt(b('TESCO EXPRESS'), b('TESCO'))).toBe(true);
    expect(sameReceipt(b('TESCO'), b('TESCO EXPRESS'))).toBe(true);
    expect(sameReceipt(b('TESCO'), b('SAINSBURYS'))).toBe(false);
    expect(sameReceipt(b('TESCO EXPRESS'), b('SAINSBURYS LOCAL'))).toBe(false);
  });

  it('match first, then the same photo again: "I already have", one basket, nothing back under Tesco, nothing logged', async () => {
    mediaOn();
    const w = await photoWorld(PLAIN_TESCO);
    w.s().txns.push({ id: 'b_exp', date: MON, amount: -560, description: 'TESCO EXPRESS 3021', type: 'card', category: 'Food' });
    w.store.put(w.s());
    await w.photo();
    const before = w.spent();
    const again = await w.photo();
    expect(texts(again)).toEqual(['I already have your Tesco receipt (£5.60).']);
    expect(w.s().baskets).toHaveLength(1);
    expect(w.s().flow).toBeUndefined();
    expect(findAt(w, 'TESCO', 'semi skimmed milk 2.272l')).toEqual([]);
    expect(w.spent()).toBe(before);
  });

  it('match later (on the yes), then the same photo again: "I already have", and a yes logs nothing more', async () => {
    mediaOn();
    const w = await photoWorld(PLAIN_TESCO);
    await w.photo();
    w.s().txns.push({ id: 'b_late', date: MON, amount: -560, description: 'TESCO EXPRESS 3021', type: 'card', category: 'Food' });
    w.store.put(w.s());
    await w.say('yes');
    expect(w.s().baskets![0]).toMatchObject({ shopKey: 'TESCO EXPRESS', txnId: 'b_late' });
    const before = w.spent();
    const again = await w.photo();
    expect(texts(again)).toEqual(['I already have your Tesco receipt (£5.60).']);
    expect(w.s().baskets).toHaveLength(1);
    expect(findAt(w, 'TESCO', 'semi skimmed milk 2.272l')).toEqual([]);
    await w.say('yes');
    expect(w.spent()).toBe(before);
    expect(w.s().baskets).toHaveLength(1);
  });

  it('kept with no payment yet, re-sent with a format receipt header: the same basket, not a second one', async () => {
    mediaOn();
    const w = await photoWorld(PLAIN_TESCO);
    await w.photo();
    await w.say('no');
    const again = await w.photo(EXPRESS);
    expect(w.s().baskets).toHaveLength(1);
    expect(texts(again)).toEqual(["Got your Tesco receipt, 3 items. Add this £5.60 to today's spending?"]); // the kept basket's own name
    expect(findAt(w, 'TESCO EXPRESS', 'semi skimmed milk 2.272l')).toEqual([]);
  });
});

describe('rework 2, findings 2 and 3: possessives with no apostrophe, and a name inside a longer name', () => {
  it('shareableTypedLabel', () => {
    const table: [string, string[], string | null][] = [
      // Finding 2: a name's possessive typed without the apostrophe.
      // Follow-up: refused, never stripped (name + 's' is as often a brand: "Jordans cereal", "Harrys razors").
      ['Jays birthday cake', [], null],
      ['jays birthday cake', [], null],
      ['Sarahs cake', [], null],
      ['mums birthday cake', [], null],
      ['Ayos cake', ['Ayo'], null],
      ['Harrys razors', [], null],
      ['Georges jeans', [], null],
      ['Marks biscuits', [], null],
      ['Jordans cake', [], null],
      // Jordans the cereal brand, with or without the apostrophe, is kept whole before its products.
      ['Jordans cereal', [], 'Jordans cereal'],
      ["Jordan's granola", [], "Jordan's granola"],
      ['Jordans Country Crisp', [], 'Jordans Country Crisp'],
      ["Jordan's cake", [], 'cake'],
      ['Jays Kitchen pouches', [], null],
      // A name ending in 's' is a name, never a possessive of another: still refused.
      ['James cake', [], null],
      ['Chris cake', [], null],
      // Ordinary plurals and brands ending in 's' must pass.
      ['eggs', [], 'eggs'],
      ['Walkers crisps', [], 'Walkers crisps'],
      ['Doritos', [], 'Doritos'],
      ['Pringles', [], 'Pringles'],
      ['Quavers', [], 'Quavers'],
      ['Maltesers', [], 'Maltesers'],
      ['Rolos', [], 'Rolos'],
      ['Hobnobs', [], 'Hobnobs'],
      ['Jaffa cakes', [], 'Jaffa cakes'],
      ['Twiglets', [], 'Twiglets'],
      ['Jacobs cream crackers', [], 'Jacobs cream crackers'],
      ['Bens Original rice', [], 'Bens Original rice'],
      ['Marks and Spencer sandwich', [], 'Marks and Spencer sandwich'],
      ['Marks & Spencer sandwich', [], 'Marks & Spencer sandwich'],
      ['goats cheese', [], 'goats cheese'],
      // Accepted gap: an unknown stem with no apostrophe cannot be told from a plural brand ("Pringles"), so it is kept.
      ['Siobhans cake', [], 'Siobhans cake'],
      // Finding 3: a name inside a longer name is refused, never stripped to a misleading label.
      ["St John's wort", [], null],
      ['St Johns wort', [], null],
      ["birthday cake Jay's", [], null],
      ["Jay's 2", [], null],
      // Still stripped where it leads the label.
      ["Jay's birthday cake", [], 'birthday cake'],
      ["mum's birthday cake", [], 'birthday cake'],
      ['nappies for Jay', [], 'nappies'],
    ];
    for (const [label, names, out] of table) expect(shareableTypedLabel(label, names), `${label} / ${names.join(',')}`).toBe(out);
  });

  it('the book never stores the name: "Sarahs cake" is refused; "Jordans cereal" is never a bare "cereal" price', () => {
    const s = createStore();
    const day = { seenDay: MON, today: MON, shopKey: 'TESCO' };
    expect(s.prices.add(typed({ ...day, label: 'Sarahs cake', amountMinor: 300 }), 'u_a')).toEqual({ ok: false, reason: 'label' });
    expect(s.prices.add(typed({ ...day, label: 'Harrys razors', amountMinor: 900 }), 'u_a')).toEqual({ ok: false, reason: 'label' });
    expect(s.prices.add(typed({ ...day, label: 'Jordans cereal', amountMinor: 350 }), 'u_a')).toMatchObject({ ok: true });
    expect(s.prices.add(typed({ ...day, label: 'Jordans cereal', amountMinor: 350 }), 'u_b')).toMatchObject({ ok: true, shared: true });
    expect(s.prices.find({ country: 'GB', itemKey: 'cereal', onOrAfterDay: '2026-10-01', today: MON })).toEqual([]);
    expect(s.prices.find({ country: 'GB', itemKey: 'jordans cereal', onOrAfterDay: '2026-10-01', today: MON }).map((h) => h.label)).toEqual(['Jordans cereal']);
    expect(s.prices.add(typed({ ...day, label: "St John's wort", amountMinor: 500 }), 'u_a')).toEqual({ ok: false, reason: 'label' });
    expect(JSON.stringify(s.prices.find({ country: 'GB', itemKey: 'cake', onOrAfterDay: '2026-10-01', today: MON }))).not.toMatch(/sarah/i);
    expect(s.prices.find({ country: 'GB', itemKey: 'sarahs cake', onOrAfterDay: '2026-10-01', today: MON })).toEqual([]);
  });
});
