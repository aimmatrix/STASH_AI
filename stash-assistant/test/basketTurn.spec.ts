// Task 10.4: pricing a basket and the reply. End to end through the real router (the basket question asked on the 20:30 message, as
// in test/basketAsk.spec.ts), with Parallel faked at fetch (test/setup.ts makes the real one throw; each test that needs it puts a fake
// in its place and puts the thrower back) and the grocery model faked as a FakeLlm `structured` script. BASKETS_ENABLED=1 unless a
// test says otherwise; SEARCH_ENABLED=1 only where a test says so.
import { afterEach, describe, expect, it, vi } from 'vitest';
import fixture from './fixtures/search/grocery-pages.json';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { afterNewTxns } from '../src/brain/events';
import { buildChatContext, refresh } from '../src/brain/context';
import { guardReply } from '../src/brain/guard';
import { fireDue } from '../src/scheduler/scheduler';
import { loyaltyOf, setLoyalty } from '../src/brain/knowledge';
import {
  basketsSettled, composeBasketReply, isBareBasketReply, loyaltyLedgerKey, parseBasketText, startBasketPricing,
} from '../src/brain/basketTurn';
import { priceFromStore, ownReceiptPrice, searchRung, type LadderCtx, type PricedItem } from '../src/prices/lookup';
import { tidyLabel, tidyOwnLabel } from '../src/prices/book';
import { productLines } from '../src/receipts/receipt';
import { moneyMentions, withCurrency } from '../src/money';
import * as copy from '../src/copy/basket';
import { signUp } from './support/signUp';
import type { Basket, Deps, OutboundMessage, Question, Txn, UserState } from '../src/types';
import type { ReceiptRead } from '../src/media/read';

const at = (day: string, hhmm: string) => londonAt(day, hhmm);
const on = () => vi.stubEnv('BASKETS_ENABLED', '1');
const searchOn = () => { vi.stubEnv('SEARCH_ENABLED', '1'); vi.stubEnv('PARALLEL_API_KEY', 'test-key'); };
const thrower = globalThis.fetch;
afterEach(() => { vi.unstubAllEnvs(); globalThis.fetch = thrower; });

let n = 0;
function card(pence: number, date: string, description: string, category: Txn['category'] = 'Food'): Txn {
  n += 1;
  return { id: `bt${n}`, date, amount: -pence, description, type: 'card', category };
}
const TESCO_HISTORY: [string, number][] = [['2026-09-14', 1420], ['2026-09-28', 1610], ['2026-10-12', 1535], ['2026-10-26', 1390]];

// ---- Parallel and the grocery model, faked ---------------------------------------------------------------------------------------

const MILK_PAGE = fixture.pages['tesco-clubcard'];
const MILK_READING = {
  sourceIndex: 0, isProductPage: true, isWantedItem: true, isAdultProduct: false,
  title: 'Tesco British Semi Skimmed Milk 2.272L, 4 Pints', price: 2.5, priceText: '£2.50', loyaltyPrice: 2.0, loyaltyText: '£2.00 Clubcard Price',
};
function json(body: unknown, status = 200): Response {
  return { ok: status < 400, status, statusText: String(status), json: async () => body } as unknown as Response;
}
/** Parallel: only "semi skimmed milk" finds a page (the fixture's Tesco milk, read today); anything else finds nothing. */
function fakeParallel(o: { onCall?: () => void } = {}) {
  const calls: { url: string; body: string }[] = [];
  const impl = (async (input: string, init?: RequestInit) => {
    o.onCall?.();
    const url = String(input);
    const body = String(init?.body ?? '{}');
    calls.push({ url, body });
    const b = JSON.parse(body);
    if (url.endsWith('/v1/search')) {
      const q = (b.search_queries ?? []).join(' ');
      return json({ search_id: 's', results: /semi skimmed milk/i.test(q) ? [{ url: MILK_PAGE.url, title: MILK_PAGE.title, publish_date: null, excerpts: MILK_PAGE.excerpts }] : [], warnings: [], usage: [] });
    }
    if (url.endsWith('/v1/extract')) {
      return json({ extract_id: 'e', errors: [], warnings: [], results: (b.urls as string[]).filter((u) => u === MILK_PAGE.url).map((u) => ({
        url: u, title: MILK_PAGE.title, publish_date: null, excerpts: MILK_PAGE.excerpts, full_content: MILK_PAGE.full_content, acquired_at: '2026-11-09T08:00:00Z',
      })) });
    }
    throw new Error(`unexpected fetch ${url}`);
  }) as unknown as typeof fetch;
  globalThis.fetch = impl;
  return calls;
}
const groceryModel = () => new FakeLlm({ structured: (_s: string, user: string) => (/Wanted item: semi skimmed milk/.test(user) ? { readings: [MILK_READING] } : { readings: [] }) });

// ---- Sam with a fortnightly Tesco shop, and the basket question asked at 20:30 ---------------------------------------------------

async function asked(o: { llm?: FakeLlm | null } = {}) {
  on();
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = o.llm === undefined ? null : o.llm;
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'answered';
  state.txns = state.txns.filter((t) => !/TESCO|LIDL|ALDI/.test(t.description));
  for (const [d, p] of TESCO_HISTORY) state.txns.push(card(p, d, 'TESCO STORES 3492'));
  refresh(state, clock.now());
  store.put(state);
  clock.set(at('2026-11-09', '12:00').toISOString());
  await afterNewTxns(deps, userId, [card(2000, '2026-11-09', 'ZARA UK', 'Shopping')]);
  clock.set(at('2026-11-09', '12:30').toISOString());
  await afterNewTxns(deps, userId, [card(1520, '2026-11-09', 'TESCO STORES 3492')]);
  await fireDue(deps, userId, at('2026-11-09', '20:30'));
  const q = () => store.require(userId).questions.find((x) => x.kind === 'basket') as Question;
  expect(q().status).toBe('asked');
  clock.set(at('2026-11-09', '20:40').toISOString());
  const say = async (text: string) => {
    const before = state.outbox.length;
    await handleInbound(deps, { userId, text, channel: 'simulator' });
    await basketsSettled();
    return state.outbox.slice(before);
  };
  return { store, clock, deps, userId, state, q, say };
}

function clean(messages: OutboundMessage[]) {
  for (const m of messages) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
  }
}

/** A receipt the person sent earlier at a shop (task 10.3 keeps these in state.baskets). */
function receiptBasket(o: { shop?: string; shopKey?: string; day: string; items: { name: string; key: string; line: number; qty?: number; saving?: number }[] }): Basket {
  return {
    id: `bk_r_${o.day}_${o.shopKey ?? 'TESCO'}`, shop: o.shop ?? 'Tesco', shopKey: o.shopKey ?? 'TESCO', day: o.day, currency: 'GBP', source: 'receipt',
    totalMinor: o.items.reduce((s, i) => s + i.line, 0), at: `${o.day}T12:00:00.000Z`,
    items: o.items.map((i) => ({ name: i.name, itemKey: i.key, quantity: i.qty ?? 1, lineMinor: i.line, ...(i.saving ? { loyaltySavingMinor: i.saving } : {}) })),
  };
}

/** Someone else's reconciled Tesco receipt line for bread (shared at once): £1.40, £1.10 with Clubcard, seen 5 Nov. */
function sharedBread(store: ReturnType<typeof createStore>, o: { shopKey?: string; amount?: number; loyalty?: number } = {}) {
  const r = store.prices.add({
    country: 'GB', currency: 'GBP', shopKey: o.shopKey ?? 'TESCO', label: 'Bread', amountMinor: o.amount ?? 140,
    ...(o.loyalty === 0 ? {} : { loyaltyMinor: o.loyalty ?? 110, loyaltyScheme: 'clubcard' as const }),
    seenDay: '2026-11-05', today: '2026-11-05', source: 'receipt', reconciled: true,
  }, 'someone-else');
  expect(r.ok).toBe(true);
}

// =====================================================================================================================================

describe('parseBasketText: the rules read every amount', () => {
  const read = (t: string, visit = 1520) => parseBasketText(t, { currency: 'GBP', visitMinor: visit });

  it('"milk, bread, 2 pizzas and chicken 5.50": quantities, and the typed price used as typed', () => {
    expect(read('milk, bread, 2 pizzas and chicken 5.50')).toEqual([
      { name: 'milk', itemKey: 'milk', quantity: 1 },
      { name: 'bread', itemKey: 'bread', quantity: 1 },
      { name: 'pizzas', itemKey: 'pizzas', quantity: 2 },
      { name: 'chicken', itemKey: 'chicken', quantity: 1, typedLineMinor: 550, typedUnitMinor: 550 },
    ]);
  });

  it('"2 pizzas £6" is the line (£3 each); "pizza £3 each x2" is the unit; a line that does not divide has no unit', () => {
    expect(read('2 pizzas £6')).toEqual([{ name: 'pizzas', itemKey: 'pizzas', quantity: 2, typedLineMinor: 600, typedUnitMinor: 300 }]);
    expect(read('pizza £3 each x2')).toEqual([{ name: 'pizza', itemKey: 'pizza', quantity: 2, typedLineMinor: 600, typedUnitMinor: 300 }]);
    expect(read('3 yoghurts £1')).toEqual([{ name: 'yoghurts', itemKey: 'yoghurts', quantity: 3, typedLineMinor: 100 }]);
    expect(read('bread 80p')).toEqual([{ name: 'bread', itemKey: 'bread', quantity: 1, typedLineMinor: 80, typedUnitMinor: 80 }]);
  });

  it('FAIL-SAFE: an amount that may cover more than the item, two amounts, another currency, or more than the visit prices nothing', () => {
    for (const t of ['milk and bread for £5', 'chicken about £5', 'chicken £5 total', 'chicken £5 £6', 'chicken ₦5000', 'telly £40']) {
      expect(read(t).every((i) => i.typedLineMinor === undefined), t).toBe(true);
    }
    expect(read('milk and bread for £5').map((i) => i.name)).toEqual(['milk', 'bread']);
  });

  it('a size is not a quantity, words that name no product are skipped, a phone or a given name is never an item', () => {
    expect(read('4 pints milk, 2 litre coke')).toEqual([
      { name: '4 pints milk', itemKey: '4pint milk', quantity: 1 }, { name: '2 litre coke', itemKey: '2l coke', quantity: 1 },
    ]);
    expect(read('just some bits and stuff, the usual')).toEqual([]);
    expect(read('call 07700 900123, sarah jones, warburtons toastie, pepsi max').map((i) => i.name)).toEqual(['warburtons toastie', 'pepsi max']);
  });
});

describe('the ladder, end to end: a typed list priced from every rung', () => {
  it('typed, own receipt, shared book, Parallel and unknown, in one reply; the loyalty question; nothing changes a figure', async () => {
    on();
    searchOn();
    const calls = fakeParallel();
    const llm = groceryModel();
    const w = await asked({ llm });
    w.state.baskets = [receiptBasket({ day: '2026-11-02', items: [{ name: 'Milk', key: 'milk', line: 165 }] })];
    sharedBread(w.store);
    w.store.put(w.state);
    const bookBefore = w.store.prices.size();

    const snapBefore = refresh(w.state, w.clock.now());
    const replyCallsBefore = llm.replyCalls.length;
    const out = await w.say('chicken 5.50, milk, bread, semi skimmed milk and eggs');
    expect(out.map((m) => m.kind)).toEqual(['answer_ack', 'question']);
    expect(out[0].text).toMatch(/^Got it, I've noted what you got at Tesco\. Your week stays \*£\d+\*\.$/);
    expect(out[1].text).toBe([
      "Here's what I could price from your Tesco shop:",
      'Chicken £5.50 (you said)',
      'Milk £1.65 (your receipt, 2 Nov)',
      'Bread about £1.40, or £1.10 with Clubcard (seen 5 Nov)',
      'Semi skimmed milk about £2.50, or £2 with Clubcard (seen online 9 Nov)',
      'No price yet for eggs.',
      'That comes to about £11.05 of your £15.20 at Tesco.',
      'Chicken was the biggest part of it.',
      'Do you have a Clubcard?',
    ].join('\n'));
    clean(out);
    expect(out[1].text.length).toBeLessThanOrEqual(600);

    // Every amount in the reply is evidence, the person's own typed price, the bank's total, or the lines' sum.
    const allowed = new Set([550, 165, 140, 110, 250, 200, 1105, 1520]);
    for (const m of moneyMentions(out[1].text)) expect(allowed.has(m.pence), String(m.pence)).toBe(true);
    // No model wrote any of it: the only model call was the grocery page read. And the number guard is left as it was: a model
    // reply that repeats or alters a basket price is rejected, because no basket price is in its allowed figures.
    expect(llm.replyCalls.length).toBe(replyCallsBefore);
    expect(llm.structuredCalls).toHaveLength(1);
    const ctx = buildChatContext(w.state, refresh(w.state, w.clock.now()), [], 'open');
    expect(guardReply('Your semi skimmed milk was about £2.50.', ctx).ok).toBe(false);
    expect(guardReply('Your semi skimmed milk was about £2.20.', ctx).ok).toBe(false);
    // Two items searched (semi skimmed milk found; eggs found nothing), within the person's count.
    expect(calls.filter((c) => c.url.endsWith('/v1/search'))).toHaveLength(2);
    expect(w.state.searchUse?.priceLookups).toBe(2);
    // Only the item words, the shop and the country left: no name, no figure from the plan or the visit.
    for (const c of calls) expect(c.body).not.toMatch(/Sam|15\.20|1520|chicken/i);

    // The week and the day are exactly as before (rule A).
    const after = refresh(w.state, w.clock.now());
    expect(after.plan).toEqual(snapBefore.plan);
    expect(after.day).toEqual(snapBefore.day);

    // The person's own record: a typed basket for the question, with the searched price on it (rule B), and no payment held.
    const kept = (w.state.baskets ?? []).find((b) => b.source === 'typed')!;
    expect(kept).toMatchObject({ shop: 'Tesco', shopKey: 'TESCO', day: '2026-11-09', questionId: w.q().id });
    expect(kept.txnId).toBeUndefined();
    expect(kept.items.map((i) => [i.name, i.evidence?.source ?? (i.lineMinor ? 'typed-line' : 'unknown')])).toEqual([
      ['chicken', 'typed'], ['milk', 'receipt'], ['bread', 'book'], ['semi skimmed milk', 'search'], ['eggs', 'unknown'],
    ]);
    expect(kept.items[4].evidence).toBeUndefined();

    // The typed chicken went to the book as 'typed' (one person: not shared yet). No searched price ever did (rule B).
    expect(w.store.prices.size()).toBe(bookBefore + 1);
    const find = (itemKey: string) => w.store.prices.find({ country: 'GB', shopKey: 'TESCO', itemKey, onOrAfterDay: '2026-10-01', today: '2026-11-09' });
    expect(find('chicken')).toEqual([]);
    expect(find('semi skimmed milk')).toEqual([]);

    // The searched price is never reused to skip a later search, for anyone: the ladder reads receipts only.
    const ladder: LadderCtx = { state: w.state, book: w.store.prices, userId: w.userId, country: 'GB', currency: 'GBP', shopKey: 'TESCO', shop: 'Tesco', day: '2026-11-09', today: '2026-11-09' };
    expect(priceFromStore([{ name: 'semi skimmed milk', itemKey: 'semi skimmed milk', quantity: 1 }], ladder)[0].rung).toBe('unknown');
    let searched = 0;
    await searchRung(priceFromStore([{ name: 'semi skimmed milk', itemKey: 'semi skimmed milk', quantity: 1, searchText: 'semi skimmed milk' }], ladder),
      async () => { searched += 1; return { status: 'empty', evidence: null }; }, 'GBP');
    expect(searched).toBe(1);

    // The loyalty question was asked once through the ledger; a yes is saved and answered.
    expect(w.state.flow).toMatchObject({ type: 'basket', awaiting: 'loyalty', shopKey: 'TESCO' });
    expect((w.state.asked ?? []).filter((e) => e.key === loyaltyLedgerKey('clubcard'))).toHaveLength(1);
    const yes = await w.say('yes');
    expect(yes.map((m) => m.text)).toEqual(["Noted, I'll lead with Clubcard prices."]);
    expect(loyaltyOf(w.state, 'clubcard')).toBe('has');
    expect(w.state.asked!.find((e) => e.key === loyaltyLedgerKey('clubcard'))!.outcome).toBe('answered');
    expect(w.state.flow).toBeUndefined();
  });

  it('an item no evidence prices is listed as unknown, never estimated; with nothing priced no second message goes', async () => {
    const w = await asked();
    w.state.baskets = [receiptBasket({ day: '2026-11-02', items: [{ name: 'Milk', key: 'milk', line: 165 }] })];
    w.store.put(w.state);
    const out = await w.say('milk, eggs and ham');
    expect(out.map((m) => m.kind)).toEqual(['answer_ack', 'reply']);
    expect(out[1].text).toBe([
      "Here's what I could price from your Tesco shop:", 'Milk £1.65 (your receipt, 2 Nov)', 'No price yet for eggs and ham.',
      'That comes to £1.65 of your £15.20 at Tesco.',
    ].join('\n'));
    for (const m of moneyMentions(out[1].text)) expect([165, 1520]).toContain(m.pence);

    const w2 = await asked();
    const out2 = await w2.say('eggs and ham');
    expect(out2.map((m) => m.kind)).toEqual(['answer_ack']);
    const kept = w2.state.baskets!.find((b) => b.source === 'typed')!;
    expect(kept.items.every((i) => i.evidence === undefined && i.lineMinor === undefined)).toBe(true);
  });

  it('search off: no fetch at all, even with items left unknown', async () => {
    const w = await asked();
    let fetched = 0;
    globalThis.fetch = (async () => { fetched += 1; throw new Error('no'); }) as typeof fetch;
    vi.stubEnv('PARALLEL_API_KEY', 'test-key'); // a key alone does not switch the rung on
    await w.say('semi skimmed milk and eggs');
    expect(fetched).toBe(0);
    expect(w.state.searchUse).toBeUndefined();
  });

  it('own receipts: the whole key, else one product holding every typed word ("about"); two candidates price nothing', () => {
    const state = { baskets: [
      receiptBasket({ day: '2026-11-02', items: [{ name: 'Semi Skimmed Milk 2.272L', key: 'semi skimmed milk 2.272l', line: 165, saving: 40 }, { name: 'Pizzas', key: 'pizzas', line: 700, qty: 2 }] }),
      receiptBasket({ day: '2026-09-01', items: [{ name: 'Eggs', key: 'eggs', line: 200 }] }), // older than PRICE_FRESH_DAYS
      { ...receiptBasket({ day: '2026-11-03', items: [{ name: 'Ham', key: 'ham', line: 300 }] }), source: 'typed' as const }, // a typed basket: never read
    ] } as unknown as UserState;
    const look = (itemKey: string) => ownReceiptPrice(state, { shopKey: 'TESCO', itemKey, today: '2026-11-09', currency: 'GBP' });
    expect(look('pizza')).toEqual({ approx: false, evidence: { amountMinor: 350, currency: 'GBP', source: 'receipt', seenDay: '2026-11-02', shop: 'Tesco' } });
    expect(look('milk')).toEqual({ approx: true, evidence: { amountMinor: 165, loyaltyMinor: 125, loyaltyScheme: 'clubcard', currency: 'GBP', source: 'receipt', seenDay: '2026-11-02', shop: 'Tesco' } });
    expect(look('eggs')).toBeNull();
    expect(look('ham')).toBeNull();
    state.baskets![0].items.push({ name: 'Milk Chocolate', itemKey: 'milk chocolate', quantity: 1, lineMinor: 120 });
    expect(look('milk')).toBeNull();
  });
});

describe('the reply: loyalty, the insight, the share, the length', () => {
  function ladderFor(state: UserState, store: ReturnType<typeof createStore>): LadderCtx {
    return { state, book: store.prices, userId: 'me', country: 'GB', currency: 'GBP', shopKey: 'TESCO', shop: 'Tesco', day: '2026-11-09', today: '2026-11-09' };
  }
  const bread: PricedItem = { name: 'bread', itemKey: 'bread', quantity: 1, rung: 'book', approx: false, evidence: { amountMinor: 140, loyaltyMinor: 110, loyaltyScheme: 'clubcard', currency: 'GBP', source: 'book', seenDay: '2026-11-05', shop: 'Tesco' } };
  const chicken: PricedItem = { name: 'chicken', itemKey: 'chicken', quantity: 1, rung: 'typed', approx: false, typedLineMinor: 550, typedUnitMinor: 550 };

  it('with the card the Clubcard price leads and counts; without it the regular one does; no question once known', () => {
    const store = createStore();
    const state = { baskets: [] } as unknown as UserState;
    const compose = (has: boolean) => withCurrency('GBP', () => composeBasketReply({
      items: [bread, chicken], shop: 'Tesco', bankTotal: 1520, hasCard: () => has, ladder: ladderFor(state, store), askScheme: () => null,
    }))!;
    expect(compose(true).text).toContain('Bread about £1.10 with Clubcard, £1.40 without (seen 5 Nov)');
    expect(compose(true).text).toContain('That comes to about £6.60 of your £15.20 at Tesco.');
    expect(compose(false).text).toContain('Bread about £1.40, or £1.10 with Clubcard (seen 5 Nov)');
    expect(compose(false).text).toContain('That comes to about £6.90 of your £15.20 at Tesco.');
    expect(compose(true).text).not.toContain('?');
  });

  it('the same item 15% and £1 cheaper at another shop (own receipts or the book) is the one insight; a smaller gap is not', () => {
    const store = createStore();
    const state = { baskets: [receiptBasket({ shop: 'Aldi', shopKey: 'ALDI', day: '2026-11-05', items: [{ name: 'Chicken', key: 'chicken', line: 400 }] })] } as unknown as UserState;
    const r = withCurrency('GBP', () => composeBasketReply({ items: [bread, chicken], shop: 'Tesco', bankTotal: 1520, hasCard: () => false, ladder: ladderFor(state, store), askScheme: () => null }))!;
    expect(r.text.split('\n').slice(-1)).toEqual(['Chicken was £4 at Aldi on 5 Nov.']);
    expect(r.text).not.toContain('biggest');
    // 50p cheaper bread elsewhere: under £1, so no "cheaper" insight (the biggest line instead).
    sharedBread(store, { shopKey: 'ALDI', amount: 90, loyalty: 0 });
    const s2 = { baskets: [] } as unknown as UserState;
    const r2 = withCurrency('GBP', () => composeBasketReply({ items: [bread, chicken], shop: 'Tesco', bankTotal: 1520, hasCard: () => false, ladder: ladderFor(s2, store), askScheme: () => null }))!;
    expect(r2.text.split('\n').slice(-1)).toEqual(['Chicken was the biggest part of it.']);
  });

  it('lines that come to more than the bank total never claim to be it; a long list stays inside 600 with one "?"', () => {
    const store = createStore();
    const state = { baskets: [] } as unknown as UserState;
    const r = withCurrency('GBP', () => composeBasketReply({ items: [bread, chicken], shop: 'Tesco', bankTotal: 500, hasCard: () => false, ladder: ladderFor(state, store), askScheme: () => 'clubcard' }))!;
    expect(r.text).toContain('Those come to about £6.90, and your bank shows £5.');
    expect(r.ask).toBe('clubcard');
    const many: PricedItem[] = Array.from({ length: 10 }, (_, k) => ({ ...bread, name: `wholemeal sourdough loaf number ${'abcdefghij'[k]}`, itemKey: `x${k}` }));
    const unknown: PricedItem[] = Array.from({ length: 6 }, (_, k) => ({ name: `long unknown thing ${k}`, itemKey: `u${k}`, quantity: 1, rung: 'unknown', approx: false }));
    const big = withCurrency('GBP', () => composeBasketReply({ items: [...many, ...unknown], shop: 'Tesco', bankTotal: 5000, hasCard: () => false, ladder: ladderFor(state, store), askScheme: () => 'clubcard' }))!;
    expect(big.text.length).toBeLessThanOrEqual(600);
    expect(checkMessage(big.text, 'question')).toEqual([]);
    expect(big.text.endsWith('Do you have a Clubcard?')).toBe(true);
  });

  it('a line whose own words break a copy rule is left out, never rewritten', () => {
    const store = createStore();
    const state = { baskets: [] } as unknown as UserState;
    const bags: PricedItem = { ...chicken, name: 'waste bags', itemKey: 'waste bags' };
    const r = withCurrency('GBP', () => composeBasketReply({ items: [bags, bread], shop: 'Tesco', bankTotal: 1520, hasCard: () => false, ladder: ladderFor(state, store), askScheme: () => null }))!;
    expect(r.text).not.toMatch(/waste/i);
    expect(checkMessage(r.text, 'reply')).toEqual([]);
  });
});

describe('the late reply is the normal sender, and only when still wanted', () => {
  it('paused while the search ran: nothing priced, nothing sent', async () => {
    on();
    searchOn();
    const w = await asked({ llm: groceryModel() });
    fakeParallel({ onCall: () => { w.state.profile.paused = true; } });
    const out = await w.say('semi skimmed milk');
    expect(out.map((m) => m.kind)).toEqual(['answer_ack']);
    expect(w.state.baskets).toBeUndefined();
  });

  it('flag off: startBasketPricing does nothing and the answer is exactly the acknowledgement', async () => {
    const w = await asked();
    vi.unstubAllEnvs();
    const q = { ...w.q(), status: 'answered' as const, answerText: 'milk' };
    expect(startBasketPricing(w.state, q, { deps: w.deps, userId: w.userId })).toBe(false);
    await basketsSettled();
    expect(w.state.baskets).toBeUndefined();
  });

  it('no Clubcard question when Stash already knows, or once it was asked', async () => {
    on();
    searchOn();
    fakeParallel();
    const w = await asked({ llm: groceryModel() });
    setLoyalty(w.state, 'clubcard', 'has_not', 'said', w.clock.now());
    const out = await w.say('semi skimmed milk');
    expect(out.map((m) => m.kind)).toEqual(['answer_ack', 'reply']);
    expect(out[1].text).toContain('Semi skimmed milk about £2.50, or £2 with Clubcard (seen online 9 Nov)');
    expect(out[1].text).not.toContain('?');
  });
});

describe('10.2 reviewer notes', () => {
  it('a: a bare "1" or "yes" to "What did you get?" is asked once more plainly, with one "?"; then the list answers it', async () => {
    const w = await asked();
    expect(isBareBasketReply(w.q(), { optionKey: '1' })).toBe(true);
    const out = await w.say('1');
    expect(out.map((m) => m.text)).toEqual(['What did you get? A quick list works.']);
    clean(out);
    expect(w.q().status).toBe('asked');
    const list = await w.say('milk and bread');
    expect(list[0].text).toMatch(/^Got it, I've noted what you got at Tesco\./);
    expect(w.q()).toMatchObject({ status: 'answered', answerText: 'milk and bread' });

    const w2 = await asked();
    expect((await w2.say('yes')).map((m) => m.text)).toEqual(['What did you get? A quick list works.']);
    expect((await w2.say('ok')).map((m) => m.text)).toEqual(["No problem, I'll leave that out for now."]);
    expect(w2.q().status).toBe('skipped');
  });

  it('b: in the question\'s own free-text flow, "spent £40 on a taxi" is logged as a spend, never kept as the Tesco list', async () => {
    const w = await asked();
    await w.say('1');
    expect(w.state.flow).toMatchObject({ type: 'free_text_answer', questionId: w.q().id });
    const spent = () => refresh(w.state, w.clock.now()).day.spentToday;
    const before = spent();
    const n0 = w.state.txns.length;
    await w.say('spent £40 on a taxi');
    expect(w.state.txns.length).toBe(n0 + 1);
    expect(spent()).toBe(before + 4000);
    expect(w.q().status).toBe('asked');
    expect(w.q().answerText).toBeUndefined();
    // A spend that may be the same shopping is asked about first, and nothing is logged.
    await w.say('1');
    const out = await w.say('spent £15 at tesco');
    expect(out.map((m) => m.text)).toEqual(['Is that part of the £15.20 at Tesco?']);
    expect(w.state.txns.length).toBe(n0 + 1);
  });
});

describe('the receipt label split (10.3 reviewer limit)', () => {
  const read = (names: string[]): ReceiptRead => ({
    merchant: 'Tesco', totalMinor: names.length * 100, currency: 'GBP', date: '2026-11-09', taxMinor: 0, serviceMinor: 0, discountMinor: 0, loyaltyScheme: null,
    lines: names.map((name) => ({ name, qty: 1, unitMinor: 100, lineTotalMinor: 100, loyaltyDiscountMinor: 0 })),
  } as unknown as ReceiptRead);

  it('two-word brands stay in the person\'s own basket; the shared book still refuses them; a given name and personal lines stay out', () => {
    expect(productLines(read(['Warburtons Toastie', 'Pepsi Max', 'Sarah Jones', 'Customer Ammad Khan', 'Call 07700 900123'])).map((l) => l.label))
      .toEqual(['Warburtons Toastie', 'Pepsi Max']);
    expect(tidyOwnLabel('Warburtons Toastie')).toBe('Warburtons Toastie');
    expect(tidyLabel('Warburtons Toastie')).toBeNull();
    const store = createStore();
    const r = store.prices.add({ country: 'GB', currency: 'GBP', shopKey: 'TESCO', label: 'Pepsi Max', amountMinor: 125, seenDay: '2026-11-09', today: '2026-11-09', source: 'receipt', reconciled: true }, 'u1');
    expect(r).toEqual({ ok: false, reason: 'label' });
    for (const s of ['jo@x.com milk', 'SW1A 1AA', 'Card ****4821', 'Served by Sarah']) expect(tidyOwnLabel(s), s).toBeNull();
  });
});

describe('copy', () => {
  it('every line is plain, kind and holds one "?" at most', () => {
    const lines = withCurrency('GBP', () => [
      copy.basketWhatAgain({ photos: true }), copy.basketWhatAgain({ photos: false }), copy.loyaltyNoted({ scheme: 'clubcard', has: true }),
      copy.loyaltyNoted({ scheme: 'nectar', has: false }), ...(['clubcard', 'nectar', 'more', 'lidl_plus', 'asda_rewards'] as const).map(copy.loyaltyAsk),
      copy.basketUnknown({ names: ['eggs'], more: 2 }), copy.basketCovered({ covered: 1240, bankTotal: 1520, shop: 'Tesco', about: true }),
    ]);
    for (const l of lines) {
      expect(checkMessage(l, 'reply'), l).toEqual([]);
      expect((l.match(/\?/g) ?? []).length, l).toBeLessThanOrEqual(1);
    }
    expect(copy.basketCovered({ covered: 1240, bankTotal: 1520, shop: 'Tesco', about: true })).toBe('That comes to about £12.40 of your £15.20 at Tesco.');
  });
});
