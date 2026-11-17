// Run 8, task 16.2 (BUILD-LOOP-RESUME-5 section 7, owner question 151): finds answered from memory. A find's checked options are kept
// under a key made from the cleaned product words, the cap and the scope, and the same key within FIND_REUSE_HOURS is answered for
// anyone with no Parallel request and nothing spent, while SEARCH_ENABLED=1 and SHARE_SEARCH_PRICES=1 (run 9, task 20.2: off unless both are exactly '1'). Every fetch and model is a
// fake (test/setup.ts makes the real fetch throw); a "no request" case uses a fetch and a model that fail the test if ever called.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { refresh } from '../src/brain/context';
import { setContact } from '../src/brain/knowledge';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { findsSettled, keptNote, resultText } from '../src/brain/findTurn';
import { createClock } from '../src/clock';
import { FIND_CHECKED_EARLIER_TODAY, FIND_CHECKED_YESTERDAY, findLeaves, lookingNow } from '../src/copy/find';
import { money } from '../src/copy/format';
import { withCurrency } from '../src/money';
import type { ShoppingRequestV1 } from '../src/search/contract';
import { moneyTokens } from '../src/search/offers';
import { PASS1_INSTRUCTION } from '../src/search/pipeline';
import { globalFor } from '../src/search/quota';
import { FIND_CHECKED_NOTE_HOURS, FIND_REUSE_HOURS, findOptions, findReuseKey, type FindResult, type SearchDeps } from '../src/search/service';
import type { FindMemory } from '../src/store/finds';
import { createSqliteStore, loadSqlite, SCHEMA_VERSION, type SqliteStore } from '../src/store/sqlite';
import { createStore, newUserState } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import type { Deps, LlmClient, Store, UserState } from '../src/types';

const KEY = { STORE_KEY: '8f1c2d3e4a5b60718293a4b5c6d7e8f9a0b1c2d3e4f5061728394a5b6c7d8e9f' };
const DAY = '2026-11-12';
const NOW = Date.parse('2026-11-12T10:00:00Z');
const HOUR = 3_600_000;
const ON = { SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'pk-test', SHARE_SEARCH_PRICES: '1' };
const OFF = { ...ON, SHARE_SEARCH_PRICES: '0' };

const KETTLE_URL = 'https://www.kettleshop.co.uk/products/quest-kettle';
const SWAN_URL = 'https://www.homeware.co.uk/p/swan-kettle';
const KETTLE_PAGE = '# Quest 1.7 Litre Electric Kettle\nIn stock\n£14.99\nStandard delivery £3.99 to UK mainland\nAdd to basket';
const SWAN_PAGE = '# Swan 1.7L Kettle\nIn stock\nNow £19.49\nFree delivery\nAdd to basket';
const PAGES: Record<string, string> = { [KETTLE_URL]: KETTLE_PAGE, [SWAN_URL]: SWAN_PAGE };
const OFFERS = [
  { url: KETTLE_URL, title: 'Quest 1.7 Litre Electric Kettle', merchant: 'Kettle Shop', itemPrice: 14.99, priceText: '£14.99', deliveryPrice: 3.99, deliveryText: 'Standard delivery £3.99' },
  { url: SWAN_URL, title: 'Swan 1.7L Kettle', merchant: 'Homeware', itemPrice: 19.49, priceText: 'Now £19.49', deliveryPrice: 0, deliveryText: 'Free delivery' },
];

/** Parallel: every search returns both kettle pages (the first with a tracking word), extract returns the page read on `day`. */
function fakeParallel(day = DAY) {
  const p = { calls: [] as string[], bodies: [] as string[], impl: undefined as unknown as typeof fetch };
  const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as unknown as Response;
  p.impl = (async (input: string, init: RequestInit) => {
    const url = String(input);
    p.calls.push(url);
    p.bodies.push(String(init?.body ?? ''));
    if (url.endsWith('/v1/search')) {
      return json({ results: [
        { url: `${KETTLE_URL}?utm_source=x`, title: 'T', publish_date: null, excerpts: ['Quest 1.7 Litre Electric Kettle now £14.99 in stock'] },
        { url: SWAN_URL, title: 'T', publish_date: null, excerpts: ['Swan 1.7L kettle, Now £19.49, free delivery'] },
      ] });
    }
    if (url.endsWith('/v1/extract')) {
      const target = JSON.parse(String(init.body)).urls[0] as string;
      const page = PAGES[target.replace(/\?.*$/, '')];
      return json({ results: [{ url: target, title: 'Page', excerpts: [page], acquired_at: `${day}T09:00:00Z` }], errors: [] });
    }
    throw new Error(`unexpected fetch ${url}`);
  }) as unknown as typeof fetch;
  return p;
}

/** The model: pass 1 picks both pages, pass 2 reads each. `seen.n` counts its reads. */
function fakeModel(seen: { n: number } = { n: 0 }, titles: string[] = OFFERS.map((o) => o.title)): FakeLlm {
  return new FakeLlm({
    structured: (system: string, user: string) => {
      seen.n += 1;
      if (system.startsWith(PASS1_INSTRUCTION)) {
        return { candidates: OFFERS.map((o, i) => ({ sourceIndex: i, looksLikeProductPage: true, price: o.itemPrice, currency: 'GBP', priceText: o.priceText })) };
      }
      const idx = Number(/\[SOURCE (\d+)\]/.exec(user)?.[1] ?? 0);
      const o = OFFERS[idx];
      return { offer: {
        sourceIndex: idx, isProductPage: true, title: titles[idx], merchant: o.merchant, productKey: null, condition: 'new', currency: 'GBP',
        itemPrice: o.itemPrice, priceText: o.priceText, deliveryPrice: o.deliveryPrice, deliveryText: o.deliveryText, feesPrice: null,
        feesIncomplete: false, availability: 'in_stock', variantMatch: 'match', meetsMustHaves: null, isAccessory: false, isWantedItem: true,
        isAdultProduct: false, isInstallmentOnly: false, isAuction: false, conditionalPrice: false,
      } };
    },
  });
}

/** A fetch and a model that must never be used. */
const noFetch = (() => { throw new Error('a find answered from memory made a fetch'); }) as unknown as typeof fetch;
const noModel = { reply: async () => null, structured: async () => { throw new Error('a find answered from memory called the model'); } } as unknown as LlmClient;

function person(userId: string, name = 'Priya Ramanathan', phone = '+447700900123'): UserState {
  return newUserState({
    userId, name, phone, personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
  }, []);
}

const kettle = (over: Partial<ShoppingRequestV1> = {}): ShoppingRequestV1 => ({
  v: 1, intent: 'find', query: 'electric kettle', mustHaves: [], quantity: 1, priceMin: null,
  priceMax: { minor: 2500, inclusive: false }, currency: 'GBP', country: 'GB', condition: 'new', budgetSource: 'stated', ...over,
});

type FindStore = Store & { finds: FindMemory };

function deps(store: FindStore, over: Partial<SearchDeps> = {}): SearchDeps {
  const p = fakeParallel();
  return { env: ON, store, llm: fakeModel(), fetchImpl: p.impl, now: () => NOW, log: () => {}, ...over };
}

let dir: string;
const open: SqliteStore[] = [];
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'stash-finds-')); });
afterEach(async () => {
  await findsSettled();
  vi.unstubAllEnvs();
  vi.useRealTimers();
  for (const s of open.splice(0)) { try { s.close(); } catch { /* closed */ } }
  rmSync(dir, { recursive: true, force: true });
});
const sqlite = (file: string | null = join(dir, 'stash.sqlite')): SqliteStore => {
  const s = createSqliteStore({ file, env: KEY });
  open.push(s);
  return s;
};
const raw = (file: string, readOnly = true) => new (loadSqlite().DatabaseSync)(file, { readOnly });

const STORES: [string, () => FindStore][] = [
  ['JSON store', () => createStore()],
  ['SQLite store', () => sqlite(null)],
];

// =====================================================================================================================
describe('the key: product words, cap and scope, never the sentence', () => {
  it('the same find in other words gets the same key; another cap, condition or must-have gets another', () => {
    const k = findReuseKey(kettle());
    expect(k).toBe(JSON.stringify(['find', 'GB', 'GBP', 'new', 1, 'electric kettle', [], ['open', 'retail_general', 'retail_tech_home'], '-', '2500<']));
    expect(findReuseKey(kettle({ query: 'Electric  Kettle' }))).toBe(k);
    // The search's own cleaning first (withoutPeople, maskForSearch): who it is for and a phone are gone before the key is made.
    expect(findReuseKey(kettle({ query: 'my electric kettle' }))).toBe(k);
    expect(findReuseKey(kettle({ query: "jay's electric kettle" }))).toBe(k);
    expect(findReuseKey(kettle({ query: 'electric kettle 07700900123' }))).toBe(k);
    expect(findReuseKey(kettle({ budgetSource: 'suggested' }))).toBe(k); // the cap is the cap, however it came
    for (const other of [
      kettle({ priceMax: { minor: 2500, inclusive: true } }), kettle({ priceMax: { minor: 3000, inclusive: false } }), kettle({ priceMax: null }),
      kettle({ priceMin: { minor: 1000, inclusive: true } }), kettle({ condition: 'used_ok' }), kettle({ mustHaves: ['cordless'] }),
      kettle({ quantity: 2 }), kettle({ query: 'kettle' }),
    ]) expect(findReuseKey(other), JSON.stringify(other)).not.toBe(k);
    expect(findReuseKey(kettle({ query: 'wireless headphones', priceMax: { minor: 4000, inclusive: false } })))
      .toBe(JSON.stringify(['find', 'GB', 'GBP', 'new', 1, 'wireless headphones', [], ['open', 'retail_tech_home'], '-', '4000<']));
  });

  it('a blocked item, or a word that is a name, a family word or a person word, means no key at all', () => {
    for (const query of [
      'vape kit', 'disposable vape', 'kitchen knife set', // a blocked item is never kept (a knife set is searched, see below)
      'jay electric kettle', 'electric kettle for jay', 'mums electric kettle', 'electric kettle for mum', 'headphones for my girlfriend',
      'priya kettle', 'electric kettle ramanathan',
    ]) {
      const key = findReuseKey(kettle({ query }), ['Priya', 'Ramanathan', 'kwabena']);
      if (query === 'kitchen knife set') expect(key).not.toBeNull();
      else expect(key, query).toBeNull();
    }
    expect(findReuseKey(kettle({ query: 'kwabena kettle' }), ['kwabena'])).toBeNull(); // a contact's name
    expect(findReuseKey(kettle({ mustHaves: ['for jay'] }))).toBeNull();
    // A product that names who it is for, not a person: kept.
    expect(findReuseKey(kettle({ query: 'baby monitor' }))).not.toBeNull();
  });
});

// =====================================================================================================================
describe.each(STORES)('answered from memory (%s)', (_name, make) => {
  it('two people: the second gets the kept options with no request, no model call and nothing spent', async () => {
    const store = make();
    store.put(person('u1'));
    store.put(person('u2', 'Tunde Bakare', '+447700900456'));
    const p = fakeParallel();
    const first = await findOptions('u1', kettle(), DAY, deps(store, { fetchImpl: p.impl }));
    expect(first.status).toBe('ok');
    expect(first.kept).toBeUndefined();
    expect(store.finds.size()).toBe(1);
    const requests = globalFor(store.getMeta().search, NOW).requests;
    expect(requests).toBeGreaterThan(0);

    const second = await findOptions('u2', kettle({ query: 'Electric kettle' }), DAY, deps(store, { fetchImpl: noFetch, llm: noModel, now: () => NOW + 5 * HOUR }));
    expect(second.status).toBe('ok');
    expect(second.offers).toEqual([]);
    expect(second.kept?.checkedAt).toBe(new Date(NOW).toISOString());
    expect(second.kept?.options.map((o) => [o.title, o.shop, o.priceMinor, o.url, o.seenDay, o.deliveryMinor, o.totalMinor])).toEqual([
      ['Quest 1.7 Litre Electric Kettle', 'Kettle Shop', 1499, KETTLE_URL, DAY, 399, 1898], // the tracking word is gone from the address
      ['Swan 1.7L Kettle', 'Homeware', 1949, SWAN_URL, DAY, 0, 1949],
    ]);
    expect(store.get('u2')?.searchUse).toBeUndefined(); // not one of their finds
    expect(store.get('u1')?.searchUse?.finds).toBe(1);
    expect(globalFor(store.getMeta().search, NOW).requests).toBe(requests); // no Parallel request
    // Rule A held for each kept option: its price stands in its own page's text.
    for (const o of second.kept!.options) expect(moneyTokens(PAGES[o.url], 'GBP').map((t) => t.minor)).toContain(o.priceMinor);
  });

  it('no reuse after FIND_REUSE_HOURS: the next find searches, spends and replaces the row', async () => {
    expect(FIND_REUSE_HOURS).toBe(24);
    const store = make();
    store.put(person('u1'));
    store.put(person('u2', 'Tunde Bakare', '+447700900456'));
    await findOptions('u1', kettle(), DAY, deps(store));
    const atLimit = await findOptions('u2', kettle(), DAY, deps(store, { fetchImpl: noFetch, llm: noModel, now: () => NOW + 24 * HOUR }));
    expect(atLimit.kept).toBeDefined();
    const p = fakeParallel('2026-11-13');
    const later = NOW + 24 * HOUR + 1;
    const after = await findOptions('u2', kettle(), '2026-11-13', deps(store, { fetchImpl: p.impl, now: () => later }));
    expect(after.status).toBe('ok');
    expect(after.kept).toBeUndefined();
    expect(p.calls.length).toBeGreaterThan(0);
    expect(store.get('u2')?.searchUse?.finds).toBe(1);
    expect(store.finds.all().map((r) => r.checkedAt)).toEqual([new Date(later).toISOString()]);
  });

  it('a blocked or personal find is never kept (and never read): every one searches', async () => {
    const store = make();
    const u = person('u1');
    setContact(u, 'Kwabena', 'split-1', new Date(NOW));
    store.put(u);
    // A blocked item is refused before any fetch; a personal one is searched (its words are the person's) but never kept.
    expect((await findOptions('u1', kettle({ query: 'vape kit' }), DAY, deps(store, { fetchImpl: noFetch }))).status).toBe('empty');
    for (const query of ['electric kettle for jay', 'priya electric kettle', 'kwabena electric kettle', 'electric kettle for my mum']) {
      const p = fakeParallel();
      const r = await findOptions('u1', kettle({ query }), DAY, deps(store, { fetchImpl: p.impl }));
      expect(p.calls.length, query).toBeGreaterThan(0);
      expect(r.kept).toBeUndefined();
    }
    expect(store.finds.size()).toBe(0);
  });

  it('a key word no kept title prints (an unrecognised name) is never kept; ordinary product keys are', async () => {
    const store = make();
    store.put(person('u1'));
    // "find me kwabena boateng trainers": the person did not save Kwabena, so the name is still in the words searched.
    const named = kettle({ query: 'kwabena boateng trainers', priceMax: null });
    expect(findReuseKey(named)).not.toBeNull(); // the key alone would hold the name...
    const r = await findOptions('u1', named, DAY, deps(store, { llm: fakeModel(undefined, ['Nike Revolution 7 Trainers', 'Adidas Runfalcon 3.0 Trainers']) }));
    expect(r.status).toBe('ok'); // ...the person still gets their own answer...
    expect(r.offers.length).toBeGreaterThan(0);
    expect(store.finds.size()).toBe(0); // ...and nothing is kept for anyone
    for (const [query, titles] of [
      ['electric kettle', OFFERS.map((o) => o.title)],
      ['wireless headphones', ['Sony WH-CH520 Wireless Headphones, Blue', 'JBL Tune 520BT Wireless On-Ear Headphones']],
      ['running shoes', ['Nike Revolution 7 Men\'s Running Shoes', 'Adidas Runfalcon 3.0 Trainers']],
    ] as [string, string[]][]) {
      const before = store.finds.size();
      const q = kettle({ query, priceMax: null });
      const found = await findOptions('u1', q, DAY, deps(store, { llm: fakeModel(undefined, titles) }));
      expect(found.status, query).toBe('ok');
      expect(store.finds.size(), query).toBe(before + 1);
      expect(store.finds.get(findReuseKey(q)!)?.options[0].title).toBe(titles[0]);
    }
  });

  it('a kept option outside the asker\'s range, or read too long ago, is not shown; none left means a search', async () => {
    const store = make();
    store.put(person('u1'));
    store.put(person('u2', 'Tunde Bakare', '+447700900456'));
    await findOptions('u1', kettle(), DAY, deps(store));
    const key = findReuseKey(kettle())!;
    const row = store.finds.get(key)!;
    store.finds.put({ ...row, options: [{ ...row.options[0], seenDay: '2026-11-10' }, row.options[1]] }, '2000-01-01T00:00:00.000Z');
    const r = await findOptions('u2', kettle(), DAY, deps(store, { fetchImpl: noFetch, llm: noModel }));
    expect(r.kept?.options.map((o) => o.url)).toEqual([SWAN_URL]);
    store.finds.put({ ...row, options: [{ ...row.options[0], seenDay: '2026-11-10' }] }, '2000-01-01T00:00:00.000Z');
    const p = fakeParallel();
    expect((await findOptions('u2', kettle(), DAY, deps(store, { fetchImpl: p.impl }))).kept).toBeUndefined();
    expect(p.calls.length).toBeGreaterThan(0);
  });
});

// =====================================================================================================================
describe('the switch off (SHARE_SEARCH_PRICES not exactly 1, or SEARCH_ENABLED unset): today exactly', () => {
  it('`finds` is never read off the store (spy), every find searches and counts, byte for byte as a store without it', async () => {
    const run = async (watched: boolean, env: Record<string, string>) => {
      const base = createStore();
      base.put(person('u1'));
      base.put(person('u2', 'Tunde Bakare', '+447700900456'));
      let touched = 0;
      const store = watched
        ? new Proxy(base, { get(t, k, r) { if (k === 'finds') touched += 1; return Reflect.get(t, k, r); } })
        : { get: base.get, put: base.put, getMeta: base.getMeta, setMeta: base.setMeta };
      const p = fakeParallel();
      const results = [];
      for (const user of ['u1', 'u1', 'u2']) {
        results.push(await findOptions(user, kettle(), DAY, { env, store: store as FindStore, llm: fakeModel(), fetchImpl: p.impl, now: () => NOW, log: () => {} }));
      }
      return {
        touched, rows: base.finds.size(),
        bytes: JSON.stringify({ results: results.map((r) => ({ ...r, offers: r.offers.map((o) => ({ ...o, id: '' })), unconfirmedDelivery: r.unconfirmedDelivery.map((o) => ({ ...o, id: '' })) })), bodies: p.bodies, u1: base.get('u1')?.searchUse, u2: base.get('u2')?.searchUse, meta: base.getMeta() }),
      };
    };
    const run7 = await run(false, OFF);
    // Task 20.2: SEARCH_ENABLED=1 with SHARE_SEARCH_PRICES unset, '0', 'true' or 'yes' is off as well: `finds` is never read, nothing kept.
    const notShared: Record<string, string>[] = [
      { SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'pk-test' },
      { SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'pk-test', SHARE_SEARCH_PRICES: 'true' },
      { SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'pk-test', SHARE_SEARCH_PRICES: 'yes' },
    ];
    const envs: Record<string, string>[] = [OFF, { PARALLEL_API_KEY: 'pk-test' }, { PARALLEL_API_KEY: 'pk-test', SHARE_SEARCH_PRICES: '1' }, ...notShared];
    for (const env of envs) {
      const off = await run(true, env);
      expect(off.touched, JSON.stringify(env)).toBe(0);
      expect(off.rows).toBe(0);
      if (env === OFF || notShared.includes(env)) expect(off.bytes).toBe(run7.bytes);
    }
    const parsed = JSON.parse(run7.bytes) as { u1: { finds: number }; u2: { finds: number } };
    expect([parsed.u1.finds, parsed.u2.finds]).toEqual([2, 1]);
  });
});

// =====================================================================================================================
describe('the reply: when the prices were checked, by the person\'s calendar day, and each person\'s own leave line', () => {
  const kept = (hoursAgo: number, nowMs: number): FindResult => ({
    status: 'ok', offers: [], unconfirmedDelivery: [], request: kettle(),
    kept: { checkedAt: new Date(nowMs - hoursAgo * HOUR).toISOString(), options: [
      { title: 'Quest 1.7 Litre Electric Kettle', shop: 'Kettle Shop', priceMinor: 1499, url: KETTLE_URL, seenDay: DAY, deliveryMinor: 399, totalMinor: 1898 },
    ] },
  });

  it('no note up to FIND_CHECKED_NOTE_HOURS on the same day; "earlier today" after it; "yesterday" for an earlier day', () => {
    expect(FIND_CHECKED_NOTE_HOURS).toBe(12);
    withCurrency('GBP', () => {
      // NOW is 10:00 London on 12 Nov: 11 hours back is 23:00 on 11 Nov (an earlier day), so it says yesterday.
      const head = (hoursAgo: number, nowMs: number, tz = 'Europe/London') => resultText(kept(hoursAgo, nowMs), kettle(), 10_000, nowMs, tz).split('\n')[0];
      const evening = Date.parse('2026-11-12T22:00:00Z');
      expect(head(11, evening)).toBe('Here is one I found:'); // 11:00 the same day, 11 hours ago: no note
      expect(head(13, evening)).toBe(`Here is one I found${FIND_CHECKED_EARLIER_TODAY}:`); // 09:00 the same day, 13 hours ago
      expect(head(13, evening)).toBe('Here is one I found, prices checked earlier today:');
      expect(head(11, NOW)).toBe(`Here is one I found${FIND_CHECKED_YESTERDAY}:`);
      expect(head(13, NOW)).toBe('Here is one I found, prices checked yesterday:');
      const old = resultText(kept(13, NOW), kettle(), 10_000, NOW, 'Europe/London');
      expect(old).toContain('Quest 1.7 Litre Electric Kettle: £14.99 at Kettle Shop (check this shop before paying), plus delivery (seen 12 Nov)');
      expect(old.split('\n').at(-1)).toBe(findLeaves({ left: 10_000 - 1898, single: true }));
      expect(resultText(kept(13, NOW), kettle(), 1_000, NOW, 'Europe/London')).not.toContain('would leave you');
    });
  });

  it('across midnight, by the person\'s own time zone: one hour back over midnight is yesterday; the same hour elsewhere is not', () => {
    // 23:30 to 00:30 UTC: in London (GMT in November) that crosses midnight; in Lagos (UTC+1) both are on the 12th.
    const checked = '2026-11-11T23:30:00.000Z';
    const now = Date.parse('2026-11-12T00:30:00Z');
    expect(keptNote(checked, now, 'Europe/London')).toBe('yesterday');
    expect(keptNote(checked, now, 'Africa/Lagos')).toBeUndefined();
    // 22:30 to 23:30 UTC: on the 11th in London (no note), across midnight in Lagos (yesterday).
    expect(keptNote('2026-11-11T22:30:00.000Z', Date.parse('2026-11-11T23:30:00Z'), 'Europe/London')).toBeUndefined();
    expect(keptNote('2026-11-11T22:30:00.000Z', Date.parse('2026-11-11T23:30:00Z'), 'Africa/Lagos')).toBe('yesterday');
    // Two calendar days back (rare inside 24 hours, but possible to ask): the day itself.
    expect(keptNote('2026-11-10T09:00:00.000Z', NOW, 'Europe/London')).toEqual({ day: '2026-11-10' });
    withCurrency('GBP', () => {
      const text = resultText({ ...kept(0, NOW), kept: { ...kept(0, NOW).kept!, checkedAt: '2026-11-10T09:00:00.000Z' } }, kettle(), 10_000, NOW, 'Europe/London');
      expect(text.split('\n')[0]).toBe('Here is one I found, prices checked on Tue 10 Nov:');
    });
    // A time ahead of the clock or unreadable: no note.
    expect(keptNote('2026-11-12T11:00:00.000Z', NOW, 'Europe/London')).toBeUndefined();
    expect(keptNote('not a time', NOW, 'Europe/London')).toBeUndefined();
  });
});

// =====================================================================================================================
// Through the real router: two people, the same find.
const START = '2026-11-10T10:00:00.000Z';

interface Chat { deps: Deps; store: FindStore; userId: string; text: (t: string) => Promise<string[]>; remaining: () => number }

async function chat(store: FindStore, phone: string, personaId: string, llm: FakeLlm): Promise<Chat> {
  const clock = createClock(START);
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), log: () => {} };
  const { userId } = await signUp(deps, { name: 'Sam Okafor', phone, personaId, consent: true, channel: 'whatsapp' });
  const s = store.require(userId);
  for (const q of s.questions) if (q.status === 'asked') q.status = 'skipped';
  s.flow = undefined;
  store.put(s);
  return {
    deps, store, userId,
    text: async (t) => {
      const before = store.require(userId).outbox.length;
      await handleInbound(deps, { userId, text: t, channel: 'simulator' });
      await findsSettled();
      return store.require(userId).outbox.slice(before).map((m) => m.text);
    },
    remaining: () => withCurrency('GBP', () => refresh(store.require(userId), clock.now()).day.remainingWeek),
  };
}

const TODAY_REAL = new Date().toISOString().slice(0, 10);

describe.each(STORES)('in the chat (%s)', (_name, make) => {
  it('the second person gets the same options with no request, and the leave line from their OWN week', async () => {
    for (const [k, v] of Object.entries(ON)) vi.stubEnv(k, v);
    const store = make();
    const p = fakeParallel(TODAY_REAL);
    const thrower = globalThis.fetch;
    globalThis.fetch = p.impl;
    try {
      const seen = { n: 0 };
      const llm = fakeModel(seen);
      const a = await chat(store, '+447700900123', 'sam', llm);
      const b = await chat(store, '+447700900456', 'alex', llm);
      const sentA = await a.text('find me an electric kettle under £25');
      expect(sentA[0]).toBe(lookingNow());
      const calls = p.calls.length;
      expect(calls).toBeGreaterThan(0);
      const modelCalls = seen.n;
      expect(modelCalls).toBeGreaterThan(0);
      // The second person's searches are all spent: a kept answer still reaches them, and spends nothing.
      const sb = store.require(b.userId);
      sb.searchUse = { day: withCurrency('GBP', () => refresh(sb, b.deps.clock.now()).today), finds: 5, priceLookups: 0 };
      store.put(sb);
      const sentB = await b.text('Find me an Electric Kettle under £25');
      expect(sentB[0]).toBe(lookingNow());
      expect(p.calls.length).toBe(calls); // no Parallel request
      expect(seen.n).toBe(modelCalls); // no model read
      expect(store.require(b.userId).searchUse?.finds).toBe(5);
      const options = (t: string) => t.split('\n').filter((l) => l.includes('https://'));
      expect(options(sentB[1])).toEqual(options(sentA[1]));
      expect(sentB[1].split('\n')[0]).toBe('Here are 2 I found:'); // checked minutes ago: no note
      const leave = (c: Chat) => withCurrency('GBP', () => findLeaves({ left: c.remaining() - 1898, single: false }));
      expect(a.remaining()).not.toBe(b.remaining());
      expect(sentA[1].split('\n').at(-1)).toBe(leave(a));
      expect(sentB[1].split('\n').at(-1)).toBe(leave(b));
      expect(sentA[1].split('\n').at(-1)).not.toBe(sentB[1].split('\n').at(-1));
      expect(withCurrency('GBP', () => money(b.remaining() - 1898))).not.toBe(withCurrency('GBP', () => money(a.remaining() - 1898)));
    } finally {
      globalThis.fetch = thrower;
    }
  });

  it('switch off in the chat: both people search, `finds` is never read off the store', async () => {
    for (const [k, v] of Object.entries(OFF)) vi.stubEnv(k, v);
    const base = make();
    let touched = 0;
    const store = new Proxy(base, { get(t, k, r) { if (k === 'finds') touched += 1; return Reflect.get(t, k, r); } }) as FindStore;
    const p = fakeParallel(TODAY_REAL);
    const thrower = globalThis.fetch;
    globalThis.fetch = p.impl;
    try {
      const llm = fakeModel();
      const a = await chat(store, '+447700900123', 'sam', llm);
      const b = await chat(store, '+447700900456', 'alex', llm);
      await a.text('find me an electric kettle under £25');
      const calls = p.calls.length;
      await b.text('find me an electric kettle under £25');
      expect(p.calls.length).toBe(calls * 2);
      expect(touched).toBe(0);
      expect(base.finds.size()).toBe(0);
    } finally {
      globalThis.fetch = thrower;
    }
  });
});

// =====================================================================================================================
describe('what is kept holds nothing about a person (markers)', () => {
  it('no name, contact, phone, user id or sentence in the SQLite table or the JSON store\'s rows', async () => {
    for (const [k, v] of Object.entries(ON)) vi.stubEnv(k, v);
    const file = join(dir, 'markers.sqlite');
    const sql = sqlite(file);
    const json = createStore();
    const p = fakeParallel(TODAY_REAL);
    const thrower = globalThis.fetch;
    globalThis.fetch = p.impl;
    const sentence = 'find Kwabena an electric kettle under £25';
    try {
      const ids: string[] = [];
      for (const store of [sql, json] as FindStore[]) {
        const c = await chat(store, '+447700900123', 'sam', fakeModel());
        const s = store.require(c.userId);
        setContact(s, 'Kwabena', 'split-1', new Date(START));
        store.put(s);
        ids.push(c.userId);
        const sent = await c.text(sentence);
        expect(sent[1]).toContain('Quest 1.7 Litre Electric Kettle');
        expect(store.finds.size()).toBe(1);
      }
      const jsonRows = JSON.stringify(json.finds.all());
      sql.close();
      const r = raw(file);
      const sqlRows = JSON.stringify(r.prepare('SELECT * FROM searched_finds').all());
      const cols = (r.prepare('PRAGMA table_info(searched_finds)').all() as { name: string }[]).map((c) => c.name);
      r.close();
      expect(cols).toEqual(['key', 'checked_at', 'options']);
      for (const rows of [jsonRows, sqlRows]) {
        expect(rows).toContain('electric kettle');
        for (const marker of [/kwabena/i, /sam/i, /okafor/i, /7700/, /900123/, /find me|find kwabena|under £25/i, ...ids.map((id) => new RegExp(id))]) {
          expect(rows, String(marker)).not.toMatch(marker);
        }
        expect(rows).not.toContain(sentence);
        expect(rows).not.toContain('?'); // no query string on any address
      }
    } finally {
      globalThis.fetch = thrower;
    }
  });
});

// =====================================================================================================================
describe('schema: still version 3', () => {
  it('a new database has searched_finds at version 3; a version-3 file from the 16.1 build gains it, empty, on open', async () => {
    expect(SCHEMA_VERSION).toBe(3);
    const file = join(dir, 'v3.sqlite');
    const s = sqlite(file);
    s.put(person('u1'));
    s.close();
    const w = raw(file, false);
    expect((w.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(3);
    w.exec('DROP TABLE searched_finds');
    w.close();
    const again = sqlite(file);
    expect(again.require('u1').profile.name).toBe('Priya Ramanathan');
    expect(again.finds.size()).toBe(0);
    await findOptions('u1', kettle(), DAY, deps(again));
    expect(again.finds.size()).toBe(1);
    again.close();
    const r = raw(file);
    expect((r.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(3);
    expect((r.prepare('SELECT count(*) AS n FROM searched_finds').get() as { n: number }).n).toBe(1);
    r.close();
  });

  it('a row that cannot be read back exactly is never used (the find searches)', async () => {
    const file = join(dir, 'bad.sqlite');
    const s = sqlite(file);
    s.put(person('u1'));
    await findOptions('u1', kettle(), DAY, deps(s));
    s.close();
    const w = raw(file, false);
    w.exec("UPDATE searched_finds SET options = '[{\"title\":\"x\"}]'");
    w.close();
    const again = sqlite(file);
    const p = fakeParallel();
    expect((await findOptions('u1', kettle(), DAY, deps(again, { fetchImpl: p.impl }))).kept).toBeUndefined();
    expect(p.calls.length).toBeGreaterThan(0);
  });
});
