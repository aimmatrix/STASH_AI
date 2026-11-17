// Run 8, task 16.1 (BUILD-LOOP-RESUME-5 section 7, owner question 151): searched grocery prices kept in the price book and reused for
// everyone only while SEARCH_ENABLED=1 and SHARE_SEARCH_PRICES=1 (run 9, task 20.2). Every fetch and model is a fake (test/setup.ts makes the real fetch
// throw); the "no request" cases use a fetch that fails the test if it is ever called.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { removeUser } from '../src/brain/identity';
import { basketLine } from '../src/copy/basket';
import { withCurrency } from '../src/money';
import {
  SEARCH_PRICE_FRESH_DAYS, searchedItemKey, searchedUrl, shareSearchPrices, titleCoversItemKey, type SearchedPriceObservation,
} from '../src/prices/book';
import { priceFromStore, searchRung, type LadderCtx } from '../src/prices/lookup';
import { offerEndDay, pageTitleOf } from '../src/search/grocery';
import { globalFor } from '../src/search/quota';
import { lookupGroceryPrice, type SearchDeps } from '../src/search/service';
import { createSqliteStore, loadSqlite, SCHEMA_VERSION, type SqliteStore } from '../src/store/sqlite';
import { createStore, newUserState } from '../src/store/store';
import type { LlmClient, PriceEvidence, Store, UserState } from '../src/types';

const KEY = { STORE_KEY: '8f1c2d3e4a5b60718293a4b5c6d7e8f9a0b1c2d3e4f5061728394a5b6c7d8e9f' };
const DAY = '2026-11-12';
const ON = { SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'pk-test', SHARE_SEARCH_PRICES: '1' };
const OFF = { ...ON, SHARE_SEARCH_PRICES: '0' };
const URL_MILK = 'https://www.tesco.com/groceries/en-GB/products/254656543';
const TITLE = 'Tesco British Semi Skimmed Milk 2.272L, 4 Pints';
const MILK_KEY = 'semi skimmed milk';
const milk = { item: 'semi skimmed milk', shop: 'Tesco', country: 'GB', today: DAY };

const at = (day: string): number => Date.parse(`${day}T10:00:00Z`);
const pounds = (minor: number): string => `£${(minor / 100).toFixed(2)}`;
const addDay = (day: string, n: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

function person(userId: string, name = 'Priya Ramanathan', phone = '+447700900123'): UserState {
  return newUserState({
    userId, name, phone, personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
  }, []);
}

/** A Tesco milk page Parallel serves and a model reads. Change `regular`, `loyalty`, `offer` or `acquired` to change the page. */
function world() {
  const w = {
    regular: 250, loyalty: 200 as number | null, offer: 'Offer valid for delivery from 05/11/2026 until 25/11/2026', acquired: DAY, title: TITLE,
    bodies: [] as { url: string; body: string }[], modelCalls: 0,
  };
  const page = () => `# ${w.title}\n\n${w.loyalty !== null ? `${pounds(w.loyalty)} Clubcard Price ` : ''}${pounds(w.regular)}\n\n£0.88/litre\n\n${w.offer}\n\nQuantity\n\nAdd\n`;
  const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as unknown as Response;
  const fetchImpl = (async (input: string, init: RequestInit) => {
    const url = String(input);
    w.bodies.push({ url, body: String(init.body) });
    if (url.endsWith('/v1/search')) return json({ results: [{ url: URL_MILK, title: 'Milk', excerpts: [pounds(w.regular)] }] });
    if (url.endsWith('/v1/extract')) {
      return json({ results: [{ url: URL_MILK, title: `${w.title} - Tesco Groceries`, excerpts: [page()], full_content: page(), acquired_at: `${w.acquired}T09:00:00Z` }], errors: [] });
    }
    throw new Error(`unexpected ${url}`);
  }) as unknown as typeof fetch;
  const llm = {
    reply: async () => null,
    structured: async () => {
      w.modelCalls += 1;
      return { readings: [{
        sourceIndex: 0, isProductPage: true, isWantedItem: true, isAdultProduct: false, title: w.title, price: w.regular / 100, priceText: pounds(w.regular),
        loyaltyPrice: w.loyalty === null ? null : w.loyalty / 100, loyaltyText: w.loyalty === null ? null : `${pounds(w.loyalty)} Clubcard Price`,
      }] };
    },
  } as unknown as LlmClient;
  return Object.assign(w, { fetchImpl, llm });
}

/** A fetch and a model that must never be used. */
const noFetch = (() => { throw new Error('a book answer made a fetch'); }) as unknown as typeof fetch;
const noModel = { reply: async () => null, structured: async () => { throw new Error('a book answer called the model'); } } as unknown as LlmClient;

function deps(store: SearchDeps['store'], w: ReturnType<typeof world>, day = DAY, over: Partial<SearchDeps> = {}): SearchDeps {
  return { env: ON, store, llm: w.llm, fetchImpl: w.fetchImpl, now: () => at(day), log: () => {}, ...over };
}

/** A checked searched price, as grocery.ts returns one. */
const searched = (o: Partial<PriceEvidence> = {}): PriceEvidence => ({
  amountMinor: 250, currency: 'GBP', source: 'search', seenDay: DAY, shop: 'Tesco', url: URL_MILK, loyaltyMinor: 200, loyaltyScheme: 'clubcard', ...o,
});
const obs = (o: Partial<SearchedPriceObservation> = {}): SearchedPriceObservation => ({
  country: 'GB', shopKey: 'TESCO', itemKey: MILK_KEY, evidence: searched(), today: DAY, title: TITLE, ...o,
});
const findAt = (s: Store, today: string) => s.prices.findSearched({ country: 'GB', shopKey: 'TESCO', itemKey: MILK_KEY, today });

let dir: string;
const open: SqliteStore[] = [];
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'stash-searched-')); });
afterEach(() => { for (const s of open.splice(0)) { try { s.close(); } catch { /* closed */ } } rmSync(dir, { recursive: true, force: true }); });
const sqlite = (file: string | null = join(dir, 'stash.sqlite')): SqliteStore => {
  const s = createSqliteStore({ file, env: KEY });
  open.push(s);
  return s;
};
const raw = (file: string, readOnly = true) => new (loadSqlite().DatabaseSync)(file, { readOnly });

const STORES: [string, () => Store][] = [
  ['JSON store', () => createStore()],
  ['SQLite store', () => sqlite(null)],
];

// =====================================================================================================================
describe('the switch (rule B, run 8)', () => {
  it('on only when SEARCH_ENABLED=1 and SHARE_SEARCH_PRICES is exactly "1" (run 9, task 20.2, question 184)', () => {
    expect(shareSearchPrices({})).toBe(false);
    expect(shareSearchPrices({ SEARCH_ENABLED: '1' })).toBe(false); // the old default (on) is gone
    expect(shareSearchPrices({ SEARCH_ENABLED: '1', SHARE_SEARCH_PRICES: '1' })).toBe(true);
    expect(shareSearchPrices({ SEARCH_ENABLED: '1', SHARE_SEARCH_PRICES: '' })).toBe(false);
    expect(shareSearchPrices({ SEARCH_ENABLED: '1', SHARE_SEARCH_PRICES: '0' })).toBe(false);
    // Fail-safe: only the exact string '1' turns it on; no trimming, no case folding, no yes/on/true.
    const table: [string | undefined, boolean][] = [
      [undefined, false], ['', false], ['   ', false], ['1', true], [' 1', false], ['1 ', false], ['01', false], ['11', false], ['yes', false],
      ['on', false], ['true', false], ['TRUE', false], ['nope', false], ['0', false], ['false', false], ['off', false], ['no', false],
    ];
    for (const [value, on] of table) expect(shareSearchPrices({ SEARCH_ENABLED: '1', SHARE_SEARCH_PRICES: value }), JSON.stringify(value)).toBe(on);
    for (const [value] of table) expect(shareSearchPrices({ SHARE_SEARCH_PRICES: value }), `search off, ${JSON.stringify(value)}`).toBe(false);
    expect(shareSearchPrices({ SEARCH_ENABLED: 'true', SHARE_SEARCH_PRICES: '1' })).toBe(false);
    expect(shareSearchPrices({ SHARE_SEARCH_PRICES: '1' })).toBe(false);
    expect(SEARCH_PRICE_FRESH_DAYS).toBe(7);
  });

  it('SHARE_SEARCH_PRICES=0 is byte-identical to run 7: the book is never even looked at (spy), every lookup searches and counts', async () => {
    /** The same three lookups against a store whose `prices` is watched (switch off), and against one with no `prices` at all (run 7). */
    const run = async (watched: boolean, env: Record<string, string>) => {
      const base = createStore();
      base.put(person('u1'));
      base.put(person('u2'));
      let touched = 0;
      const store = watched
        ? new Proxy(base, { get(t, k, r) { if (k === 'prices') touched += 1; return Reflect.get(t, k, r); } })
        : { get: base.get, put: base.put, getMeta: base.getMeta, setMeta: base.setMeta };
      const w = world();
      const results = [];
      for (const [user, item] of [['u1', 'semi skimmed milk'], ['u1', 'semi skimmed milk'], ['u2', 'Semi Skimmed Milk']]) {
        results.push(await lookupGroceryPrice(user, { ...milk, item }, deps(store, w, DAY, { env })));
      }
      return {
        touched, rows: base.prices.searchedSize(), modelCalls: w.modelCalls,
        bytes: JSON.stringify({ results, bodies: w.bodies, u1: base.get('u1')?.searchUse, u2: base.get('u2')?.searchUse, meta: base.getMeta() }),
      };
    };
    const run7 = await run(false, OFF);
    // Task 20.2: SEARCH_ENABLED=1 with SHARE_SEARCH_PRICES unset, '0', 'true' or 'yes' is off too: no read, no write.
    const searchOnNotShared: Record<string, string>[] = [
      { SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'pk-test' },
      { SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'pk-test', SHARE_SEARCH_PRICES: '0' },
      { SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'pk-test', SHARE_SEARCH_PRICES: 'true' },
      { SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'pk-test', SHARE_SEARCH_PRICES: 'yes' },
    ];
    for (const env of [OFF, { PARALLEL_API_KEY: 'pk-test', SHARE_SEARCH_PRICES: '1' }, ...searchOnNotShared]) {
      const off = await run(true, env);
      expect(off.touched, JSON.stringify(env)).toBe(0); // no read, no write: `prices` is never even read off the store
      expect(off.rows).toBe(0);
      if (env === OFF || searchOnNotShared.includes(env)) {
        expect(off.bytes).toBe(run7.bytes);
        expect(off.modelCalls).toBe(3);
      }
    }
    const parsed = JSON.parse(run7.bytes) as { bodies: unknown[]; u1: { priceLookups: number }; u2: { priceLookups: number } };
    expect(parsed.bodies).toHaveLength(6); // three lookups, each one search and one extract
    expect([parsed.u1.priceLookups, parsed.u2.priceLookups]).toEqual([2, 1]);
  });

  it('SEARCH_ENABLED=1 with SHARE_SEARCH_PRICES unset, 0, true or yes: nothing is written to searched_prices, and a row already there is not read (task 20.2)', async () => {
    for (const [n, value] of [['unset', undefined], ['zero', '0'], ['true', 'true'], ['yes', 'yes']] as const) {
      const env: Record<string, string> = { SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'pk-test' };
      if (value !== undefined) env.SHARE_SEARCH_PRICES = value;
      const file = join(dir, `not-shared-${n}.sqlite`);

      // From an empty file: a lookup searches and keeps nothing.
      const s = sqlite(file);
      s.put(person('u1'));
      const w = world();
      expect((await lookupGroceryPrice('u1', milk, deps(s, w, DAY, { env }))).status, n).toBe('ok');
      expect(w.modelCalls, n).toBe(1);
      s.close();
      const empty = raw(file);
      expect((empty.prepare('SELECT count(*) AS n FROM searched_prices').get() as { n: number }).n, n).toBe(0);
      empty.close();

      // With sharing on, a row is stored; with it not on, the next person still searches (the row is not read) and the rows are untouched.
      const on = sqlite(file);
      on.put(person('u2'));
      await lookupGroceryPrice('u2', milk, deps(on, world(), DAY, { env: ON }));
      on.close();
      const before = raw(file);
      const rows = JSON.stringify(before.prepare('SELECT * FROM searched_prices ORDER BY item_key, loyalty').all());
      expect(JSON.parse(rows), n).toHaveLength(2);
      before.close();
      const again = sqlite(file);
      again.put(person('u3'));
      const w3 = world();
      expect((await lookupGroceryPrice('u3', { ...milk, item: 'Semi Skimmed Milk' }, deps(again, w3, DAY, { env }))).status, n).toBe('ok');
      expect(w3.modelCalls, n).toBe(1); // searched: nothing was read from the stored row
      expect(again.get('u3')?.searchUse?.priceLookups, n).toBe(1); // and it counted
      again.close();
      const after = raw(file);
      expect(JSON.stringify(after.prepare('SELECT * FROM searched_prices ORDER BY item_key, loyalty').all()), n).toBe(rows);
      after.close();
    }
  });

  it('off on the SQLite store: nothing is written to the searched_prices table', async () => {
    const file = join(dir, 'off.sqlite');
    const s = sqlite(file);
    s.put(person('u1'));
    expect((await lookupGroceryPrice('u1', milk, deps(s, world(), DAY, { env: OFF }))).status).toBe('ok');
    s.close();
    const r = raw(file);
    expect((r.prepare('SELECT count(*) AS n FROM searched_prices').get() as { n: number }).n).toBe(0);
    r.close();
  });
});

// =====================================================================================================================
describe.each(STORES)('searched prices on the %s', (_name, make) => {
  let s: Store;
  beforeEach(() => { s = make(); for (const id of ['u1', 'u2', 'u3']) s.put(person(id)); });

  it('two people: the second gets the stored price with no request, and it does not count against their 20 a day', async () => {
    const w = world();
    const first = await lookupGroceryPrice('u1', milk, deps(s, w));
    expect(first).toEqual({ status: 'ok', evidence: searched() });
    expect(s.prices.searchedSize()).toBe(2); // the regular price and the Clubcard price, each its own row
    const requests = globalFor(s.getMeta().search, at(DAY)).requests;
    expect(requests).toBe(2);

    const second = await lookupGroceryPrice('u2', { ...milk, item: 'Semi Skimmed Milk' }, deps(s, w, DAY, { fetchImpl: noFetch, llm: noModel }));
    expect(second).toEqual(first);
    expect(s.get('u2')?.searchUse).toBeUndefined(); // nothing spent
    expect(globalFor(s.getMeta().search, at(DAY)).requests).toBe(requests); // no Parallel request
    expect(w.modelCalls).toBe(1);

    // Even a person whose 20 lookups are spent today is answered from the book.
    const u3 = s.require('u3');
    u3.searchUse = { day: DAY, finds: 0, priceLookups: 20 };
    s.put(u3);
    expect((await lookupGroceryPrice('u3', milk, deps(s, w, DAY, { fetchImpl: noFetch }))).evidence?.amountMinor).toBe(250);
  });

  it(`used for ${SEARCH_PRICE_FRESH_DAYS} days; older, it searches again and replaces the row`, async () => {
    const w = world();
    await lookupGroceryPrice('u1', milk, deps(s, w));
    const day7 = addDay(DAY, 7);
    expect((await lookupGroceryPrice('u2', { ...milk, today: day7 }, deps(s, w, day7, { fetchImpl: noFetch }))).evidence).toEqual(searched());

    const day8 = addDay(DAY, 8);
    Object.assign(w, { regular: 260, loyalty: 210, acquired: day8 });
    const before = w.bodies.length;
    const again = await lookupGroceryPrice('u2', { ...milk, today: day8 }, deps(s, w, day8));
    expect(w.bodies.length).toBe(before + 2); // a new search
    expect(again.evidence).toMatchObject({ amountMinor: 260, loyaltyMinor: 210, seenDay: day8 });
    expect(s.get('u2')?.searchUse).toEqual({ day: day8, finds: 0, priceLookups: 1 });
    expect(findAt(s, day8)).toMatchObject({ amountMinor: 260, loyaltyMinor: 210, seenDay: day8 });
    expect(s.prices.searchedSize()).toBe(2); // replaced, not added beside

    // A later search that shows no Clubcard price takes the old Clubcard row away with it (never a stale offer beside a new price).
    const day16 = addDay(day8, 8);
    Object.assign(w, { regular: 255, loyalty: null, offer: '', acquired: day16 });
    await lookupGroceryPrice('u3', { ...milk, today: day16 }, deps(s, w, day16));
    expect(findAt(s, day16)).toEqual(searched({ amountMinor: 255, seenDay: day16, loyaltyMinor: undefined, loyaltyScheme: undefined }));
    expect(s.prices.searchedSize()).toBe(1);
  });

  it('an expired Clubcard price is never shown: the end date the page printed is kept, and after it only the regular price is', async () => {
    const w = world(); // "Offer valid for delivery from 05/11/2026 until 25/11/2026"
    const day = '2026-11-20';
    Object.assign(w, { acquired: day });
    await lookupGroceryPrice('u1', { ...milk, today: day }, deps(s, w, day));
    expect(findAt(s, '2026-11-25')).toMatchObject({ amountMinor: 250, loyaltyMinor: 200, loyaltyScheme: 'clubcard' });
    const after = await lookupGroceryPrice('u2', { ...milk, today: '2026-11-26' }, deps(s, w, '2026-11-26', { fetchImpl: noFetch }));
    expect(after.evidence).toEqual(searched({ seenDay: day, loyaltyMinor: undefined, loyaltyScheme: undefined }));
    expect(after.evidence).not.toHaveProperty('loyaltyMinor');

    // With no end date read, a loyalty price lasts SEARCH_PRICE_FRESH_DAYS, like the regular one.
    const t = make();
    expect(t.prices.addSearched(obs({ loyaltyEnds: null }))).toEqual({ ok: true });
    expect(findAt(t, addDay(DAY, 7))?.loyaltyMinor).toBe(200);
    expect(findAt(t, addDay(DAY, 8))).toBeNull();
    // Review finding 3: an end date already past when written drops the loyalty row (never 7 more days); the regular price is kept.
    expect(t.prices.searchedSize()).toBe(2);
    expect(t.prices.addSearched(obs({ loyaltyEnds: addDay(DAY, -1) }))).toEqual({ ok: true });
    expect(t.prices.searchedSize()).toBe(1);
    expect(findAt(t, DAY)).toEqual(searched({ loyaltyMinor: undefined, loyaltyScheme: undefined }));
    expect(findAt(t, DAY)).not.toHaveProperty('loyaltyMinor');
    // An end date of today still counts (the offer runs through its last day). A loyalty price not below the regular is dropped.
    expect(t.prices.addSearched(obs({ loyaltyEnds: DAY }))).toEqual({ ok: true });
    expect(findAt(t, DAY)?.loyaltyMinor).toBe(200);
    expect(findAt(t, addDay(DAY, 1))).not.toHaveProperty('loyaltyMinor');
    expect(t.prices.addSearched(obs({ evidence: searched({ loyaltyMinor: 250 }) }))).toEqual({ ok: true });
    expect(findAt(t, DAY)).not.toHaveProperty('loyaltyMinor');
    // A row dated after the asker's today is never used.
    expect(findAt(t, addDay(DAY, -1))).toBeNull();
  });

  it('a receipt price wins over a searched one for the same item and shop: the search rung is never reached', async () => {
    expect(s.prices.addSearched(obs())).toEqual({ ok: true });
    const ladder = (state: UserState): LadderCtx => ({ state, book: s.prices, userId: 'u2', country: 'GB', currency: 'GBP', shopKey: 'TESCO', shop: 'Tesco', day: DAY, today: DAY });
    const wanted = [{ name: 'semi skimmed milk', itemKey: MILK_KEY, quantity: 1, searchText: 'semi skimmed milk' }];
    const searchOne = (item: string) => lookupGroceryPrice('u2', { ...milk, item }, deps(s, world(), DAY, { fetchImpl: noFetch }));

    // No receipt yet: the shared book's searched row answers rung 4 before Parallel (no request, nothing spent).
    let r = await searchRung(priceFromStore(wanted, ladder(s.require('u2'))), searchOne, 'GBP');
    expect(r.items[0]).toMatchObject({ rung: 'search', evidence: { amountMinor: 250, loyaltyMinor: 200, source: 'search' } });

    // A reconciled receipt in the shared book (another person's) wins, with its own loyalty price only, never the searched one mixed in.
    expect(s.prices.add({ country: 'GB', currency: 'GBP', shopKey: 'TESCO', label: 'Semi Skimmed Milk', amountMinor: 240, seenDay: DAY, today: DAY, source: 'receipt', reconciled: true }, 'u_receipt')).toMatchObject({ ok: true, shared: true });
    let calls = 0;
    r = await searchRung(priceFromStore(wanted, ladder(s.require('u2'))), async (item) => { calls += 1; return searchOne(item); }, 'GBP');
    expect(calls).toBe(0);
    expect(r.items[0].rung).toBe('book');
    expect(r.items[0].evidence).toEqual({ amountMinor: 240, currency: 'GBP', source: 'book', seenDay: DAY, shop: 'Tesco' });

    // The person's own receipt wins too.
    const own = s.require('u3');
    own.baskets = [{ id: 'b1', shop: 'Tesco', shopKey: 'TESCO', day: DAY, currency: 'GBP', source: 'receipt', items: [{ name: 'Semi Skimmed Milk', itemKey: MILK_KEY, quantity: 1, lineMinor: 235 }], at: `${DAY}T09:00:00.000Z` }];
    const mine = priceFromStore(wanted, { ...ladder(own), userId: 'u3' });
    expect(mine[0]).toMatchObject({ rung: 'receipt', evidence: { amountMinor: 235, source: 'receipt' } });
  });

  it('deleting an account changes nothing here: the rows hold nothing about a person', async () => {
    const w = world();
    await lookupGroceryPrice('u1', milk, deps(s, w));
    const before = findAt(s, DAY);
    removeUser({ store: s }, 'u1');
    expect(s.get('u1')).toBeUndefined();
    expect(s.prices.searchedSize()).toBe(2);
    expect(findAt(s, DAY)).toEqual(before);
    expect((await lookupGroceryPrice('u2', milk, deps(s, w, DAY, { fetchImpl: noFetch }))).evidence).toEqual(searched());
  });

  it('a searched price is always the MAIN shop\'s: a Tesco Express visit stores and reads it under Tesco; a small-format key is refused', async () => {
    const w = world();
    await lookupGroceryPrice('u1', { ...milk, shop: 'Tesco Express' }, deps(s, w));
    expect(findAt(s, DAY)?.amountMinor).toBe(250);
    expect(s.prices.findSearched({ country: 'GB', shopKey: 'TESCO EXPRESS', itemKey: MILK_KEY, today: DAY })).toBeNull();
    expect(s.prices.addSearched(obs({ shopKey: 'TESCO EXPRESS' }))).toEqual({ ok: false, reason: 'shop' });
    expect((await lookupGroceryPrice('u2', milk, deps(s, w, DAY, { fetchImpl: noFetch }))).evidence?.amountMinor).toBe(250);
  });

  it('refuses anything that is not a checked searched price', () => {
    expect(s.prices.addSearched(obs({ evidence: searched({ source: 'book' }) }))).toEqual({ ok: false, reason: 'source' });
    expect(s.prices.addSearched(obs({ evidence: searched({ currency: 'NGN' }) }))).toEqual({ ok: false, reason: 'currency' });
    expect(s.prices.addSearched(obs({ itemKey: 'Semi Skimmed Milk' }))).toEqual({ ok: false, reason: 'item' });
    expect(s.prices.addSearched(obs({ evidence: searched({ amountMinor: 0 }) }))).toEqual({ ok: false, reason: 'amount' });
    expect(s.prices.addSearched(obs({ evidence: searched({ url: 'http://www.tesco.com/x' }) }))).toEqual({ ok: false, reason: 'url' });
    expect(s.prices.addSearched(obs({ evidence: searched({ seenDay: addDay(DAY, 1) }) }))).toEqual({ ok: false, reason: 'day' });
    expect(s.prices.addSearched(obs({ evidence: searched({ seenDay: addDay(DAY, -8) }) }))).toEqual({ ok: false, reason: 'day' });
    expect(s.prices.searchedSize()).toBe(0);
    // The receipt/typed rows never take a searched price (rule B as before: they have rows of their own).
    expect(s.prices.add({ country: 'GB', currency: 'GBP', shopKey: 'TESCO', label: 'Milk', amountMinor: 250, seenDay: DAY, today: DAY, source: 'search' }, 'u1')).toEqual({ ok: false, reason: 'search_not_shared' });
  });
});

// =====================================================================================================================
describe('nothing personal in a stored row', () => {
  it('marker test: the name, phone, user id and the words around the item never reach the table; the page address loses its query', async () => {
    const file = join(dir, 'markers.sqlite');
    const s = sqlite(file);
    s.put(person('u_zebediah_marker', 'Zebediah Quuxworth', '+447700900777'));
    const w = world();
    const lookups = ["Zebediah's semi skimmed milk for my mum", 'zebediahs milk', 'quuxworth bread', 'semi skimmed milk 07700900777', 'Zebediah Quuxworth'];
    for (const item of lookups) await lookupGroceryPrice('u_zebediah_marker', { ...milk, item }, deps(s, w));
    expect(s.prices.addSearched(obs({ itemKey: 'bread', title: 'Tesco White Bread 800G', evidence: searched({ url: `${URL_MILK}?q=zebediah+quuxworth&ref=7700900777#mum` }) }))).toEqual({ ok: true });
    s.close();

    const r = raw(file);
    const rows = r.prepare('SELECT * FROM searched_prices ORDER BY item_key, loyalty').all() as Record<string, unknown>[];
    const cols = (r.prepare('PRAGMA table_info(searched_prices)').all() as { name: string }[]).map((c) => c.name);
    r.close();
    expect(cols).toEqual(['country', 'shop_key', 'item_key', 'loyalty', 'price_minor', 'currency', 'url', 'seen_day', 'ends_day']);
    expect(rows.map((x) => [x.item_key, x.loyalty])).toEqual([['bread', 'regular'], ['bread', 'clubcard'], [MILK_KEY, 'regular'], [MILK_KEY, 'clubcard']].sort((a, b) => a[0].localeCompare(b[0]) || (a[1] === 'regular' ? 1 : -1)));
    expect(rows.find((x) => x.item_key === 'bread')?.url).toBe(URL_MILK);
    const text = JSON.stringify(rows).toLowerCase();
    for (const marker of ['zebediah', 'quux', '7700900777', '+44', 'u_zebediah_marker', 'mum', 'for my', 'priya', '?q=', 'ref=']) {
      expect(text, marker).not.toContain(marker);
    }
    expect(rows.find((x) => x.item_key === MILK_KEY && x.loyalty === 'clubcard')).toMatchObject({ price_minor: 200, ends_day: '2026-11-25' });
    expect(rows.find((x) => x.item_key === MILK_KEY && x.loyalty === 'regular')).toMatchObject({ price_minor: 250, ends_day: null, seen_day: DAY, shop_key: 'TESCO', country: 'GB', currency: 'GBP' });
  });

  it('an item key with a name, a family word or a person shape is never kept', () => {
    expect(searchedItemKey('semi skimmed milk')).toBe('semi skimmed milk');
    expect(searchedItemKey('zebediahs milk', ['Zebediah'])).toBeNull();
    expect(searchedItemKey('quuxworth bread', ['Zebediah', 'Quuxworth'])).toBeNull();
    for (const k of ['sarah jones', 'jay bread', 'mums cake', 'bread for jay']) expect(searchedItemKey(k), k).toBeNull();
    expect(searchedUrl('https://WWW.Tesco.com/p/1?q=milk#x')).toBe('https://www.tesco.com/p/1');
    for (const u of ['http://www.tesco.com/p', 'https://user:pw@tesco.com/p', 'ftp://tesco.com/p', 'not a url', `https://tesco.com/${'a'.repeat(400)}`]) expect(searchedUrl(u), u).toBeNull();
  });
});

// =====================================================================================================================
describe('review findings 1 and 4: a price is kept only under a key the page itself names, and never under a person\'s words', () => {
  it('the page title must hold every word and the size of the key, units written one way', () => {
    const cases: [string, string, boolean][] = [
      ['semi skimmed milk', TITLE, true],
      ['semi skimmed milk 4pint', TITLE, true],
      ['semi skimmed milk 2.272l', TITLE, true],
      ['semi skimmed milk 2272ml', TITLE, true],
      ['semi skimmed milk 1pint', TITLE, false], // the reviewer's case: a 4-pint price is not a 1-pint price
      ['whole milk', TITLE, false],
      ['chicken breast fillets 1kg', 'Tesco Chicken Thighs 1kg', false], // the reviewer's case
      ['chicken breast fillets 1kg', 'Tesco British Chicken Breast Fillets 1000g', true],
      ['chicken breast fillets 1kg', 'Tesco British Chicken Breast Fillets 650g', false],
      ['milk 1l', 'Cravendale Filtered Milk 1 Litre', true],
      ['milk 1l', 'Milk 1000ml', true],
      ['milk 1l', 'Milk 100cl', true],
      ['milk 1pint', 'Milk 568ml', true],
      ['heinz beans 4x415g', 'Heinz Baked Beans In Tomato Sauce 4 X 415G', true],
      ['heinz beans 415g', 'Heinz Baked Beans In Tomato Sauce 4 X 415G', false], // one tin is not the four-pack
      ['frozen pizzas', 'Chicago Town Frozen Pizza 2 Pack', true],
      ['beans and toast', 'Beans Toast', true],
      ['kwabenas milk', TITLE, false],
      ['semi skimmed milk', '', false],
      ['1l', 'Milk 1 Litre', false], // a size alone names no item
    ];
    for (const [key, title, covered] of cases) expect(titleCoversItemKey(key, title), `${key} | ${title}`).toBe(covered);
    expect(pageTitleOf({ title: 'Milk - Tesco Groceries', text: 'intro\n# Tesco British Semi Skimmed Milk 2.272L\n£2.50' })).toBe('Milk - Tesco Groceries\nTesco British Semi Skimmed Milk 2.272L');
    expect(pageTitleOf({ title: null, text: 'no heading' })).toBe('');
  });

  it.each(STORES)('%s: "semi skimmed milk 1 pint" matched to a 4-pint page is refused and never stored', async (_name, make) => {
    const s = make();
    s.put(person('u1'));
    s.put(person('u2'));
    const w = world();
    const one = await lookupGroceryPrice('u1', { ...milk, item: 'semi skimmed milk 1 pint' }, deps(s, w));
    // 17 Nov 2026: was answered with the 4-pint price for that person. The page says 2.272L, so it is another size (grocery.ts sizeDiffers).
    expect(one.evidence ?? null).toBeNull();
    expect(s.prices.searchedSize()).toBe(0);
    const before = w.bodies.length;
    await lookupGroceryPrice('u2', { ...milk, item: 'semi skimmed milk 1 pint' }, deps(s, w));
    expect(w.bodies.length).toBe(before + 2); // nothing kept, so the next person searches
    // The right size is kept: "4 pints" and "2.272 litre" are this page.
    await lookupGroceryPrice('u1', { ...milk, item: 'semi skimmed milk 4 pints' }, deps(s, w));
    expect(s.prices.findSearched({ country: 'GB', shopKey: 'TESCO', itemKey: 'semi skimmed milk 4pint', today: DAY })?.amountMinor).toBe(250);
  });

  it.each(STORES)('%s: "chicken breast fillets 1kg" matched to a chicken thigh page is never stored', async (_name, make) => {
    const s = make();
    s.put(person('u1'));
    const w = world();
    Object.assign(w, { title: 'Tesco Chicken Thighs 1kg', regular: 375, loyalty: null, offer: '' });
    const r = await lookupGroceryPrice('u1', { ...milk, item: 'chicken breast fillets 1kg' }, deps(s, w));
    expect(r.evidence?.amountMinor).toBe(375); // the half-the-words match still answers the person, as in run 7
    expect(s.prices.searchedSize()).toBe(0);
  });

  it.each(STORES)('%s: a person-shaped word is never a shared key (the 15.4 typed-label rules, reused)', async (_name, make) => {
    const s = make();
    const u = person('u1', 'Ama Mensah');
    u.knowledge = [{ id: 'k1', kind: 'contact', key: 'Kwabena', value: 'friend', source: 'said', at: '2026-11-09T09:00:00.000Z', status: 'active' }];
    s.put(u);
    const w = world();
    for (const item of ['kwabenas milk', 'Kwabena semi skimmed milk', 'mensahs semi skimmed milk']) {
      expect((await lookupGroceryPrice('u1', { ...milk, item }, deps(s, w))).status, item).toBe('ok'); // the person still gets their answer
    }
    expect(s.prices.searchedSize()).toBe(0);
    // "for Kwabena" (a contact) is taken off before anything is kept: only the plain key is stored, never the name.
    await lookupGroceryPrice('u1', { ...milk, item: 'semi skimmed milk for kwabena' }, deps(s, w));
    expect(s.prices.searchedSize()).toBe(2);
    expect(findAt(s, DAY)?.amountMinor).toBe(250);
    for (const key of ['semi skimmed milk for kwabena', 'kwabenas milk', 'kwabena semi skimmed milk']) {
      expect(s.prices.findSearched({ country: 'GB', shopKey: 'TESCO', itemKey: key, today: DAY }), key).toBeNull();
    }
    const t = make();
    t.put(u);
    // Direct: the asker's words and the key both pass shareableTypedLabel, with their names.
    expect(t.prices.addSearched(obs({ said: "Kwabena's semi skimmed milk" }))).toEqual({ ok: false, reason: 'item' }); // unknown possessive
    expect(t.prices.addSearched(obs({ said: 'semi skimmed milk for Jayden' }))).toEqual({ ok: false, reason: 'item' }); // unknown word after "for"
    expect(t.prices.addSearched(obs({ said: 'semi skimmed milk for Sarah', itemKey: 'semi skimmed milk for sarah' }))).toEqual({ ok: false, reason: 'item' });
    expect(t.prices.addSearched(obs({ itemKey: 'kwabenas semi skimmed milk', personNames: ['Kwabena'] }))).toEqual({ ok: false, reason: 'item' });
    expect(t.prices.addSearched(obs({ itemKey: 'kwabenas semi skimmed milk' }))).toEqual({ ok: false, reason: 'title' }); // no shop's title holds a name
    expect(t.prices.searchedSize()).toBe(0);
    // "milk for my mum" / "for Sarah": the tail goes, and only the plain key is kept.
    expect(t.prices.addSearched(obs({ said: 'semi skimmed milk for my mum' }))).toEqual({ ok: true });
    expect(t.prices.addSearched(obs({ said: 'semi skimmed milk for Sarah' }))).toEqual({ ok: true });
    expect(t.prices.searchedSize()).toBe(2);
  });
});

// =====================================================================================================================
describe('reading the offer end date, and what the person is shown', () => {
  it('the earliest end date on an offer line that is today or later; none when the page prints none', () => {
    expect(offerEndDay('Offer valid for delivery from 05/11/2026 until 25/11/2026', DAY)).toBe('2026-11-25');
    expect(offerEndDay('£2.00 Clubcard Price\nEnds 20 Nov\nOffer ends 30/11/2026', DAY)).toBe('2026-11-20');
    expect(offerEndDay('Best before 14/11/2026\n£2.00 Clubcard Price', DAY)).toBeNull(); // not an offer line
    expect(offerEndDay('£2.00 Clubcard Price', DAY)).toBeNull();
    expect(offerEndDay('Offer valid until 10/11/2026', DAY)).toBeNull(); // already past: never an end to keep
  });

  it('a book answer is shown as a searched price with the day it was seen, not today', () => {
    const line = withCurrency('GBP', () => basketLine({ name: 'milk', quantity: 1, from: 'search', about: true, regular: 145, leadLoyalty: false, seen: '2026-11-09' }));
    expect(line).toBe('Milk about £1.45 (seen online 9 Nov)');
  });
});

// =====================================================================================================================
describe('schema v3', () => {
  it('a new database is version 3; a version-2 file gains searched_prices and keeps its price book; a v3 file without it is refused', () => {
    expect(SCHEMA_VERSION).toBe(3);
    const file = join(dir, 'v2.sqlite');
    const s = sqlite(file);
    s.put(person('u1'));
    expect(s.prices.add({ country: 'GB', currency: 'GBP', shopKey: 'TESCO', label: 'Semi Skimmed Milk', amountMinor: 240, seenDay: DAY, today: DAY, source: 'receipt', reconciled: true }, 'u1')).toMatchObject({ ok: true });
    s.close();
    const w = raw(file, false);
    w.exec('DROP TABLE searched_prices');
    w.exec('PRAGMA user_version = 2');
    w.close();

    const again = sqlite(file);
    expect(again.prices.find({ country: 'GB', shopKey: 'TESCO', itemKey: MILK_KEY, onOrAfterDay: '2026-01-01', today: DAY })).toHaveLength(1);
    expect(again.prices.addSearched(obs())).toEqual({ ok: true });
    expect(again.require('u1').profile.name).toBe('Priya Ramanathan');
    again.close();
    const r = raw(file);
    expect((r.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(3);
    expect((r.prepare('SELECT count(*) AS n FROM searched_prices').get() as { n: number }).n).toBe(2);
    r.close();

    const broken = raw(file, false);
    broken.exec('DROP TABLE searched_prices');
    broken.close();
    expect(() => createSqliteStore({ file, env: KEY })).toThrow(/version 3 but has no searched prices/);
  });
});
