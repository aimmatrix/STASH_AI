// HOME_COUNTRY_ENABLED: search follows where the person lives. With the flag off every find is exactly as before (UK shops in pounds,
// everyone else the old refusal). With it on, the market is the country they live in (bank/markets.ts homeCountryOf), in the currency
// its shops price in; rule A holds in every market (every price shown is a page-checked offer in that currency); the UK retailer lists
// stay UK-only; a search in another currency than the person's own shows its prices in that currency and no leave line; and the
// one-time "where do you live" question rides on the first result. Parallel is faked at fetch and the model as a FakeLlm script; the
// home question (brain/homeTurn.ts, built by another task) is mocked so these tests stand whatever it returns.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { findLimitSign, findMarket, findsSettled, readFindSentence, resultText } from '../src/brain/findTurn';
import { refresh } from '../src/brain/context';
import { createClock } from '../src/clock';
import {
  FIND_OFFER_LINE, findBlocked, findLimitIn, findNotThere, findOnlyUk, findPricesIn, findResult, findUnclearAmount, findWhat, lookingNow, priceIn,
} from '../src/copy/find';
import { FIND_LIMIT, checkMessage, money } from '../src/copy/format';
import { withCurrency } from '../src/money';
import type { ShoppingOfferV1, ShoppingRequestV1 } from '../src/search/contract';
import { findRequestFromText } from '../src/search/intent';
import { WIDE_SEARCH_MARKETS, bareDollarElsewhere, isSupportedMarket, moneyTokens, priceTextSupports } from '../src/search/offers';
import { RETAILER_DOMAINS, buildSearchPayload } from '../src/search/parallel';
import { PASS1_INSTRUCTION, scopesFor } from '../src/search/pipeline';
import { findReuseKey, keptFind } from '../src/search/service';
import { createStore } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import type { Deps, UserState } from '../src/types';

/** The home question as the other task will ask it: once per person, recorded in the ask-once ledger. */
const home = vi.hoisted(() => ({ question: null as string | null, calls: 0 }));
vi.mock('../src/brain/homeTurn', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/brain/homeTurn')>();
  const knowledge = await import('../src/brain/knowledge');
  return {
    ...real,
    homeQuestionFor: (state: UserState, now: Date) => {
      home.calls++;
      if (!home.question || !knowledge.shouldAsk(state, 'home:country', now)) return null;
      knowledge.recordAsk(state, 'home:country', 'asked', now);
      return home.question;
    },
  };
});

const PHONE = '+447700900123';
const START = '2026-11-10T10:00:00.000Z';
const TODAY_REAL = new Date().toISOString().slice(0, 10);
const HOME_QUESTION = "I'm searching shops in Canada because you said you live there. Is that still right?";

interface Shop { url: string; page: string; offer: { title: string; merchant: string; currency: string; itemPrice: number; priceText: string; deliveryPrice: number | null; deliveryText: string | null } }

const UK: Shop[] = [
  { url: 'https://www.kettleshop.co.uk/products/quest-kettle', page: '# Quest 1.7 Litre Electric Kettle\nIn stock\n£14.99\nStandard delivery £3.99 to UK mainland\nAdd to basket',
    offer: { title: 'Quest 1.7 Litre Electric Kettle', merchant: 'Kettle Shop', currency: 'GBP', itemPrice: 14.99, priceText: '£14.99', deliveryPrice: 3.99, deliveryText: 'Standard delivery £3.99' } },
  { url: 'https://www.homeware.co.uk/p/swan-kettle', page: '# Swan 1.7L Kettle\nIn stock\nNow £19.49\nFree delivery\nAdd to basket',
    offer: { title: 'Swan 1.7L Kettle', merchant: 'Homeware', currency: 'GBP', itemPrice: 19.49, priceText: 'Now £19.49', deliveryPrice: 0, deliveryText: 'Free delivery' } },
];

/** Canadian shops: a bare "$", a "CA$", and one US-dollar page whose model reading claims Canadian dollars (rule A must drop it). */
const CANADA: Shop[] = [
  { url: 'https://www.kettles.ca/products/quest-kettle', page: '# Quest 1.7 Litre Electric Kettle\nIn stock\n$49.99\nStandard delivery $5.99\nAdd to basket',
    offer: { title: 'Quest 1.7 Litre Electric Kettle', merchant: 'Kettles', currency: 'CAD', itemPrice: 49.99, priceText: '$49.99', deliveryPrice: 5.99, deliveryText: 'Standard delivery $5.99' } },
  { url: 'https://www.homeware.ca/p/swan-kettle', page: '# Swan 1.7L Kettle\nIn stock\nNow CA$39.49\nFree delivery\nAdd to basket',
    offer: { title: 'Swan 1.7L Kettle', merchant: 'Homeware', currency: 'CAD', itemPrice: 39.49, priceText: 'Now CA$39.49', deliveryPrice: 0, deliveryText: 'Free delivery' } },
  { url: 'https://www.kettlehub.com/products/breville-kettle', page: '# Breville Kettle\nIn stock\nUS$29.99\nFree delivery\nAdd to basket',
    offer: { title: 'Breville Kettle', merchant: 'Kettlehub', currency: 'CAD', itemPrice: 29.99, priceText: 'US$29.99', deliveryPrice: 0, deliveryText: 'Free delivery' } },
];

/** Nigerian shops, in naira. Small figures so the naira leave line fits Sam's week. */
const NIGERIA: Shop[] = [
  { url: 'https://www.kettles.ng/products/quest-kettle', page: '# Quest 1.7 Litre Electric Kettle\nIn stock\n₦99\nFree delivery\nAdd to basket',
    offer: { title: 'Quest 1.7 Litre Electric Kettle', merchant: 'Kettles', currency: 'NGN', itemPrice: 99, priceText: '₦99', deliveryPrice: 0, deliveryText: 'Free delivery' } },
  { url: 'https://www.homeware.ng/p/swan-kettle', page: '# Swan 1.7L Kettle\nIn stock\nNow ₦120\nFree delivery\nAdd to basket',
    offer: { title: 'Swan 1.7L Kettle', merchant: 'Homeware', currency: 'NGN', itemPrice: 120, priceText: 'Now ₦120', deliveryPrice: 0, deliveryText: 'Free delivery' } },
];

interface Parallel { impl: typeof fetch; calls: string[]; bodies: string[] }

function json(body: unknown): Response {
  return { ok: true, status: 200, statusText: '200', json: async () => body } as unknown as Response;
}

function fakeParallel(shops: Shop[]): Parallel {
  const p: Parallel = { impl: undefined as unknown as typeof fetch, calls: [], bodies: [] };
  p.impl = (async (input: string, init: RequestInit) => {
    const url = String(input);
    p.calls.push(url);
    p.bodies.push(String(init?.body ?? ''));
    const body = JSON.parse(String(init.body ?? '{}'));
    if (url.endsWith('/v1/search')) {
      return json({ results: shops.map((s) => ({ url: s.url, title: 'T', publish_date: null, excerpts: [`${s.offer.title} ${s.offer.priceText} in stock`] })) });
    }
    if (url.endsWith('/v1/extract')) {
      const target = body.urls[0] as string;
      const shop = shops.find((s) => s.url === target);
      if (!shop) return json({ results: [], errors: [{ url: target, error_type: 'timeout', http_status_code: null }] });
      return json({ results: [{ url: target, title: 'Page', excerpts: [shop.page], acquired_at: `${TODAY_REAL}T00:00:00Z` }], errors: [] });
    }
    throw new Error(`unexpected fetch ${url}`);
  }) as unknown as typeof fetch;
  return p;
}

function fakeModel(shops: Shop[]): FakeLlm {
  return new FakeLlm({
    structured: (system: string, user: string) => {
      if (system.startsWith(PASS1_INSTRUCTION)) {
        return { candidates: shops.map((s, i) => ({ sourceIndex: i, looksLikeProductPage: true, price: s.offer.itemPrice, currency: s.offer.currency, priceText: s.offer.priceText })) };
      }
      const idx = Number(/\[SOURCE (\d+)\]/.exec(user)?.[1] ?? 0);
      const o = shops[idx].offer;
      return { offer: {
        sourceIndex: idx, isProductPage: true, title: o.title, merchant: o.merchant, productKey: null, condition: 'new', currency: o.currency,
        itemPrice: o.itemPrice, priceText: o.priceText, deliveryPrice: o.deliveryPrice, deliveryText: o.deliveryText, feesPrice: null,
        feesIncomplete: false, availability: 'in_stock', variantMatch: 'match', meetsMustHaves: null, isAccessory: false, isWantedItem: true,
        isAdultProduct: false, isInstallmentOnly: false, isAuction: false, conditionalPrice: false,
      } };
    },
  });
}

const SEARCH = { SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'test-parallel-key' };
const HOME_ON = { ...SEARCH, HOME_COUNTRY_ENABLED: '1' };
const thrower = globalThis.fetch;

function useEnv(env: Record<string, string>): void {
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
}

beforeEach(() => {
  vi.stubEnv('SEARCH_ENABLED', '');
  vi.stubEnv('PARALLEL_API_KEY', '');
  vi.stubEnv('HOME_COUNTRY_ENABLED', '');
  home.question = null;
  home.calls = 0;
});
afterEach(async () => {
  await findsSettled();
  vi.unstubAllEnvs();
  globalThis.fetch = thrower;
});

interface World {
  deps: Deps;
  userId: string;
  parallel: Parallel;
  state: () => UserState;
  text: (t: string) => Promise<{ kind: string; text: string }[]>;
}

/** Sam (a GB demo persona), with `profile` changes: where they bank (country, currency) and where they said they live. */
async function world(shops: Shop[], profile: Partial<UserState['profile']> = {}): Promise<World> {
  const store = createStore();
  const clock = createClock(START);
  const deps: Deps = { store, clock, llm: fakeModel(shops), send: createRecordingSender(store, clock), log: () => {} };
  const { userId } = await signUp(deps, { name: 'Sam', phone: PHONE, personaId: 'sam', consent: true, channel: 'whatsapp' });
  const s = store.require(userId);
  for (const q of s.questions) if (q.status === 'asked') q.status = 'skipped';
  s.flow = undefined;
  Object.assign(s.profile, profile);
  store.put(s);
  const parallel = fakeParallel(shops);
  globalThis.fetch = parallel.impl;
  return {
    deps, userId, parallel,
    state: () => store.require(userId),
    text: async (t) => {
      const before = store.require(userId).outbox.length;
      await handleInbound(deps, { userId, text: t, channel: 'simulator' });
      await findsSettled();
      return store.require(userId).outbox.slice(before).map((m) => ({ kind: m.kind, text: m.text }));
    },
  };
}

const searchBodies = (p: Parallel) => p.bodies.filter((_, i) => p.calls[i].endsWith('/v1/search')).map((b) => JSON.parse(b));

/** Every figure in the option lines is one the page behind that line shows, in `currency`. */
function pricesOnPages(reply: string, shops: Shop[], currency: string): void {
  const lines = reply.split('\n').filter((l) => l.includes('https://'));
  expect(lines.length).toBeGreaterThan(0);
  for (const line of lines) {
    const url = /https:\/\/\S+/.exec(line)![0];
    const shop = shops.find((s) => s.url === url)!;
    expect(shop).toBeDefined();
    const shown = moneyTokens(line.replace(url, ''), currency);
    expect(shown.length).toBeGreaterThan(0);
    for (const t of shown) expect(priceTextSupports(shop.page, t.minor, currency)).toBe('ok');
  }
}

// ---------------------------------------------------------------------------
// Flag off: exactly as before
// ---------------------------------------------------------------------------

describe('HOME_COUNTRY_ENABLED off: today\'s behaviour', () => {
  it('a UK person searches UK shops in pounds; even a saved home country changes nothing', async () => {
    useEnv(SEARCH);
    const w = await world(UK, { homeCountry: 'CA' });
    expect(findMarket(w.state())).toEqual({ country: 'GB', currency: 'GBP' });
    const sent = await w.text('find me an electric kettle under £25');
    expect(sent[0].text).toBe(lookingNow());
    expect(sent[1].text).toContain('Quest 1.7 Litre Electric Kettle: £14.99 at Kettle Shop');
    expect(sent[1].text).toContain('would leave you');
    for (const b of searchBodies(w.parallel)) expect(b.advanced_settings.location).toBe('gb');
    expect(home.calls).toBe(0);
  });

  it('a Nigerian person still gets the old refusal, and nothing is fetched', async () => {
    useEnv(SEARCH);
    const w = await world(NIGERIA, { country: 'NG', currency: 'NGN' });
    const sent = await w.text('find me an electric kettle');
    expect(sent.map((m) => m.text)).toEqual([findOnlyUk()]);
    expect(w.parallel.calls).toEqual([]);
  });

  it('the search code itself keeps GB / GBP only', () => {
    expect(isSupportedMarket('GB', 'GBP')).toBe(true);
    for (const [c, cur] of Object.entries(WIDE_SEARCH_MARKETS)) if (c !== 'GB') expect(isSupportedMarket(c, cur)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Flag on
// ---------------------------------------------------------------------------

describe('HOME_COUNTRY_ENABLED on: a UK person is unchanged', () => {
  it('the same Parallel requests and the same replies as with the flag off', async () => {
    const run = async (env: Record<string, string>) => {
      vi.unstubAllEnvs();
      useEnv(env);
      const w = await world(UK);
      const sent = await w.text('find me an electric kettle under £25');
      const word = await w.text('find me headphones under $50');
      return { sent, word, bodies: [...w.parallel.bodies].sort(), calls: [...w.parallel.calls].sort() };
    };
    const off = await run(SEARCH);
    const on = await run(HOME_ON);
    expect(on).toEqual(off);
    expect(off.sent).toHaveLength(2);
    expect(off.word.map((m) => m.text)).toEqual([findUnclearAmount()]);
    const bodies = off.bodies.map((b) => JSON.parse(b)).filter((b) => b.search_queries);
    expect(bodies.some((b) => b.advanced_settings.source_policy?.include_domains?.length)).toBe(true);
    expect(bodies.every((b) => b.objective.includes(' in GB') && b.search_queries.at(-1).endsWith(' buy UK'))).toBe(true);
  });
});

describe('HOME_COUNTRY_ENABLED on: living in Canada with a UK bank', () => {
  it('searches Canada in Canadian dollars: location ca, the open web only, CA$ prices, the note instead of the leave line', async () => {
    useEnv(HOME_ON);
    const w = await world(CANADA, { homeCountry: 'CA' });
    expect(findMarket(w.state())).toEqual({ country: 'CA', currency: 'CAD' });
    const sent = await w.text('find me an electric kettle under $60');
    expect(sent[0].text).toBe(lookingNow());
    expect(sent).toHaveLength(2);
    const reply = sent[1].text;
    expect(reply).toContain('Swan 1.7L Kettle: CA$39.49 at Homeware (check this shop before paying), free delivery');
    expect(reply).toContain('Quest 1.7 Litre Electric Kettle: CA$49.99 at Kettles (check this shop before paying), plus delivery');
    // Rule A: the US-dollar page never shows, whatever the model claimed.
    expect(reply).not.toContain('Breville');
    expect(reply).not.toContain('29.99');
    expect(reply).not.toMatch(/£/);
    expect(reply).not.toContain('would leave you');
    expect(reply.split('\n').at(-1)).toBe(findPricesIn('CAD'));
    expect(findPricesIn('CAD')).toBe("Prices are in Canadian dollars, so I can't say what it leaves in your week.");
    pricesOnPages(reply, CANADA, 'CAD');
    expect(reply.length).toBeLessThanOrEqual(FIND_LIMIT);
    expect(checkMessage(reply, 'reply').filter((p) => !p.startsWith('too long'))).toEqual([]);
    // What went to Parallel: Canada, CAD, the typed cap as CA$60, and no UK shop list.
    const bodies = searchBodies(w.parallel);
    expect(bodies).toHaveLength(1);
    for (const b of bodies) {
      expect(b.advanced_settings.location).toBe('ca');
      expect(b.advanced_settings.source_policy).toBeUndefined();
      expect(b.objective).toContain(' in Canada, priced in CAD, total under CA$60 including delivery');
      expect(b.search_queries).toContain('electric kettle buy Canada');
      expect(JSON.stringify(b)).not.toMatch(/UK|GBP|£|co\.uk/);
    }
  });

  it('"under £50" there asks for the limit in Canadian dollars and fetches nothing', async () => {
    useEnv(HOME_ON);
    const w = await world(CANADA, { homeCountry: 'CA' });
    const sent = await w.text('find me an electric kettle under £50');
    expect(sent.map((m) => m.text)).toEqual([findLimitIn('Canada', 'CAD')]);
    expect(findLimitIn('Canada', 'CAD')).toBe('Shops in Canada price in Canadian dollars, so send your limit in those, like "under $60".');
    expect(w.parallel.calls).toEqual([]);
    expect((await w.text('find me a kettle under US$50')).map((m) => m.text)).toEqual([findLimitIn('Canada', 'CAD')]);
    expect(w.parallel.calls).toEqual([]);
  });

  it('the afford answer never offers a search (its price is in pounds)', async () => {
    useEnv(HOME_ON);
    const w = await world(CANADA, { homeCountry: 'CA' });
    const sent = await w.text('can I afford a £20 kettle?');
    expect(sent.map((m) => m.text).join(' ')).not.toContain(FIND_OFFER_LINE);
    expect(w.parallel.calls).toEqual([]);
  });

  it('the open-chat sentence would carry the market\'s own sign', () => {
    vi.stubEnv('HOME_COUNTRY_ENABLED', '1');
    const s = { profile: { homeCountry: 'CA', country: 'GB' } } as unknown as UserState;
    expect(withCurrency('GBP', () => findLimitSign(s))).toBe('$');
    vi.stubEnv('HOME_COUNTRY_ENABLED', '');
    expect(withCurrency('GBP', () => findLimitSign(s))).toBe('£');
    expect(withCurrency('NGN', () => findLimitSign(s))).toBe('₦');
  });
});

describe('HOME_COUNTRY_ENABLED on: a Nigerian bank', () => {
  it('now searches Nigerian shops: naira results and the leave line (their week is in naira too)', async () => {
    useEnv(HOME_ON);
    const w = await world(NIGERIA, { country: 'NG', currency: 'NGN' });
    expect(findMarket(w.state())).toEqual({ country: 'NG', currency: 'NGN' });
    const remaining = withCurrency('NGN', () => refresh(w.state(), w.deps.clock.now()).day.remainingWeek);
    expect(remaining).toBeGreaterThan(9900);
    const sent = await w.text('find me an electric kettle');
    expect(sent[0].text).toBe(lookingNow());
    const reply = sent[1].text;
    expect(reply).toContain('Quest 1.7 Litre Electric Kettle: ₦99 at Kettles (check this shop before paying), free delivery');
    expect(reply).toContain('Swan 1.7L Kettle: ₦120 at Homeware (check this shop before paying), free delivery');
    expect(reply.split('\n').at(-1)).toBe(`The cheapest, with delivery, would leave you *${withCurrency('NGN', () => money(remaining - 9900))}* for the rest of the week.`);
    expect(reply).not.toContain(findPricesIn('NGN'));
    pricesOnPages(reply, NIGERIA, 'NGN');
    for (const b of searchBodies(w.parallel)) {
      expect(b.advanced_settings.location).toBe('ng');
      expect(b.objective).toContain(' in Nigeria, priced in NGN');
    }
  });
});

describe('HOME_COUNTRY_ENABLED on: a country search cannot serve', () => {
  it('one honest line naming it, and no fetch, whatever the sentence', async () => {
    useEnv(HOME_ON);
    const w = await world(UK, { homeCountry: 'IN' });
    for (const t of ['find me an electric kettle', 'find me a kettle under £50', 'find me something nice']) {
      expect((await w.text(t)).map((m) => m.text)).toEqual([findNotThere('India')]);
    }
    expect(findNotThere('India')).toBe("I can't search shops in India yet.");
    expect((await w.text('find me a vibrator')).map((m) => m.text)).toEqual([findBlocked()]);
    expect(w.parallel.calls).toEqual([]);
  });
});

describe('the one-time home question rides on the first result', () => {
  it('as the last paragraph of the first result, never on "Looking now." or a refusal, and not on the second result', async () => {
    useEnv(HOME_ON);
    home.question = HOME_QUESTION;
    const w = await world(CANADA, { homeCountry: 'CA' });
    expect((await w.text('find me a vibrator')).map((m) => m.text)).toEqual([findBlocked()]);
    const first = await w.text('find me an electric kettle under $60');
    expect(first[0].text).toBe(lookingNow());
    expect(first[1].text.endsWith(`\n\n${HOME_QUESTION}`)).toBe(true);
    expect(first[1].text).toContain('CA$39.49');
    expect(first[1].text.length).toBeLessThanOrEqual(FIND_LIMIT);
    expect((first[1].text.match(/\?/g) ?? []).length).toBe(1);
    // Recorded as asked on the person, and saved.
    expect(w.state().asked?.some((e) => e.key === 'home:country')).toBe(true);
    const second = await w.text('find me a toaster under $60');
    expect(second.map((m) => m.text).join('\n')).not.toContain(HOME_QUESTION);
    expect(second).toHaveLength(2);
  });

  it('with affiliate links on: the links are wrapped, and the question is still the last paragraph, after the disclosure', async () => {
    useEnv({ ...HOME_ON, AFFILIATE_ENABLED: '1', SKIMLINKS_ID: '12345X678' });
    home.question = HOME_QUESTION;
    const w = await world(CANADA, { homeCountry: 'CA' });
    const wire: string[] = [];
    const send = w.deps.send;
    w.deps.send = async (userId, kind, text, opts) => { wire.push(text); return send(userId, kind, text, opts); };
    const sent = await w.text('find me an electric kettle under $60');
    for (const reply of [wire.at(-1)!, sent[1].text]) {
      expect(reply.endsWith(`\n\n${HOME_QUESTION}`)).toBe(true);
      expect(reply).toContain('Stash may earn a small commission');
      expect(reply.indexOf('Stash may earn')).toBeLessThan(reply.indexOf(HOME_QUESTION));
      expect(reply).toContain('CA$39.49');
    }
    // What the person got carries the wrapped links; the thread keeps the raw ones.
    expect(wire.at(-1)).toContain('https://go.skimresources.com/');
    expect(sent[1].text).not.toContain('https://go.skimresources.com/');
  });

  it('not on a result where nothing passed the checks (nothing is asked)', async () => {
    useEnv(HOME_ON);
    home.question = HOME_QUESTION;
    const w = await world(CANADA, { homeCountry: 'CA' });
    const sent = await w.text('find me an electric kettle under $10');
    expect(sent[1].text).toContain('Nothing under CA$10 passed my checks');
    expect(sent[1].text).not.toContain(HOME_QUESTION);
    expect(home.calls).toBe(0);
  });

  it('options are dropped to keep the question inside FIND_LIMIT', () => {
    withCurrency('GBP', () => {
      const v = { title: 'Kettle number with a fairly long name for the shop page', price: 1499, shop: 'Kettle Shop', seen: TODAY_REAL, delivery: 'extra' as const, total: 1898 };
      const long = 'https://www.example.co.uk/' + 'p'.repeat(80);
      const options = [0, 1, 2].map((i) => ({ ...v, url: `${long}${i}` }));
      const without = findResult({ options, remainingWeek: 10_000 })!;
      expect(without.split('\n').filter((l) => l.includes('https://'))).toHaveLength(3);
      const tail = 'q'.repeat(FIND_LIMIT - without.length + 10);
      const withTail = findResult({ options, remainingWeek: 10_000, tail })!;
      expect(withTail.endsWith(`\n\n${tail}`)).toBe(true);
      expect(withTail.length).toBeLessThanOrEqual(FIND_LIMIT);
      expect(withTail.split('\n').filter((l) => l.includes('https://')).length).toBeLessThan(3);
      // No room even for one option: the result goes without it.
      expect(findResult({ options, remainingWeek: 10_000, tail: 'q'.repeat(FIND_LIMIT) })).toBe(without);
    });
  });
});

// ---------------------------------------------------------------------------
// Reading prices and limits in each market (pure)
// ---------------------------------------------------------------------------

describe('rule A: which page markers fit which currency', () => {
  it.each([
    ['$49.99', 'CAD', 'ok'], ['CA$49.99', 'CAD', 'ok'], ['C$49.99', 'CAD', 'ok'], ['49.99 CAD', 'CAD', 'ok'], ['CAD 49.99', 'CAD', 'ok'],
    ['US$49.99', 'CAD', 'currency'], ['49.99 USD', 'CAD', 'currency'], ['USD 49.99', 'CAD', 'currency'], ['$49.99 USD', 'CAD', 'currency'],
    ['US$49.99', 'USD', 'ok'], ['CA$49.99', 'USD', 'currency'], ['$49.99', 'USD', 'ok'],
    ['A$49.99', 'AUD', 'ok'], ['AU$49.99', 'AUD', 'ok'], ['A$49.99', 'CAD', 'currency'], ['NZ$49.99', 'AUD', 'currency'], ['NZ$49.99', 'NZD', 'ok'],
    ['HK$49.99', 'CAD', 'currency'], ['ABCD$49.99', 'CAD', 'absent'], ['£49.99', 'CAD', 'currency'],
    ['€49.99', 'EUR', 'ok'], ['49,99 €', 'EUR', 'ok'], ['49,99€', 'EUR', 'ok'], ['€ 49,99', 'EUR', 'ok'], ['49.99 €', 'EUR', 'ok'],
    ['49,99 $', 'CAD', 'ok'], ['49,99 $', 'EUR', 'currency'],
  ])('%s on a %s search: %s', (text, currency, want) => {
    expect(priceTextSupports(text, 4999, currency)).toBe(want);
  });

  it.each([
    ['₦28,000', 'NGN', 'ok'], ['NGN 28,000', 'NGN', 'ok'], ['28,000 NGN', 'NGN', 'ok'], ['£28,000', 'NGN', 'currency'], ['$28,000', 'NGN', 'currency'],
  ])('%s on a %s search: %s', (text, currency, want) => {
    expect(priceTextSupports(text, 2_800_000, currency)).toBe(want);
  });

  it.each([['CHF 49.90', 'ok'], ['49.90 CHF', 'ok'], ['€49.90', 'currency'], ['$49.90', 'currency']])('%s on a CHF search: %s', (text, want) => {
    expect(priceTextSupports(text, 4990, 'CHF')).toBe(want);
  });

  it('a UK search reads exactly as before: "US$" and "$" are another currency, "£" is pounds', () => {
    expect(priceTextSupports('£49.99', 4999, 'GBP')).toBe('ok');
    expect(priceTextSupports('US$49.99', 4999, 'GBP')).toBe('currency');
    expect(priceTextSupports('$49.99', 4999, 'GBP')).toBe('currency');
    expect(moneyTokens('£1,299.99 or £5', 'GBP').map((t) => t.minor)).toEqual([129_999, 500]);
  });

  it('an amount that runs on into more digits is never read short (non-UK markets)', () => {
    expect(priceTextSupports('€ 12,50', 1200, 'EUR')).toBe('absent');
    expect(priceTextSupports('€ 12,50', 1250, 'EUR')).toBe('ok');
    expect(priceTextSupports('49,99 EUR', 9900, 'EUR')).toBe('absent');
    expect(priceTextSupports('49,99 EUR', 4999, 'EUR')).toBe('ok');
    expect(priceTextSupports('$49,99', 4900, 'CAD')).toBe('absent');
    expect(priceTextSupports('1.299,00 €', 129_900, 'EUR')).toBe('ok');
    expect(priceTextSupports('€1.299,00', 129_900, 'EUR')).toBe('ok');
    expect(priceTextSupports("CHF 1'299.90", 129_990, 'CHF')).toBe('ok');
    expect(priceTextSupports("CHF 1'299.90", 29_990, 'CHF')).toBe('absent');
    // "1.299 €" is 1,299 in one country and 1.299 in another: not read at all.
    expect(priceTextSupports('1.299 €', 129_900, 'EUR')).toBe('absent');
    expect(priceTextSupports('1,299 €', 129_900, 'EUR')).toBe('absent');
    expect(priceTextSupports('€12.5055', 1200, 'EUR')).toBe('absent');
  });

  it('the markets search serves with the flag on, and none whose markers are ambiguous', () => {
    expect(Object.keys(WIDE_SEARCH_MARKETS).sort()).toEqual(['AT', 'AU', 'BE', 'CA', 'CH', 'DE', 'ES', 'FI', 'FR', 'GB', 'GR', 'IE', 'IT', 'NG', 'NL', 'NZ', 'PT', 'US'].sort());
    expect(isSupportedMarket('CA', 'CAD', true)).toBe(true);
    expect(isSupportedMarket('CA', 'USD', true)).toBe(false);
    for (const c of ['IN', 'SE', 'JP', 'ZA', 'MX', 'AE']) expect(Object.keys(WIDE_SEARCH_MARKETS)).not.toContain(c);
  });
});

describe('a typed limit is read in the market\'s currency', () => {
  const read = (text: string, currency: string, country: string) => findRequestFromText({ text, currency, country });
  it.each([
    ['find me a kettle under $50', 5000],
    ['find me a kettle under 50 dollars', 5000],
    ['find me a kettle under CA$50', 5000],
    ['find me a kettle under C$50', 5000],
    ['find me a kettle under 50 CAD', 5000],
    ['find me a kettle up to $49.99', 4999],
    ['find me a kettle $30 to $50', 5000],
  ])('Canada: %s -> CA$ cap %d', (text, cap) => {
    const r = read(text, 'CAD', 'CA');
    expect(r.kind).toBe('search');
    if (r.kind === 'search') {
      expect(r.request.priceMax?.minor).toBe(cap);
      expect(r.request.currency).toBe('CAD');
      expect(r.request.query).toBe('kettle');
    }
  });
  it.each(['find me a kettle under £50', 'find me a kettle under US$50', 'find me a kettle under €50', 'find me a kettle under 50 pounds'])(
    'Canada: %s is another currency', (text) => {
      expect(read(text, 'CAD', 'CA')).toEqual({ kind: 'skip', reason: 'foreign_currency' });
    });
  it('an amount that cannot be read whole is never a guessed cap', () => {
    expect(read('find me a kettle under $49,99', 'CAD', 'CA')).toEqual({ kind: 'skip', reason: 'unclear_amount' });
    expect(read('find me a kettle under €49,99', 'EUR', 'FR')).toEqual({ kind: 'skip', reason: 'unclear_amount' });
  });
  it('euros, francs and the US dollar read in their own markets', () => {
    const eu = read('find me a kettle under €40', 'EUR', 'FR');
    expect(eu.kind === 'search' && eu.request.priceMax?.minor).toBe(4000);
    const ch = read('find me a kettle under CHF 40', 'CHF', 'CH');
    expect(ch.kind === 'search' && ch.request.priceMax?.minor).toBe(4000);
    const us = read('find me a kettle under $40', 'USD', 'US');
    expect(us.kind === 'search' && us.request.priceMax?.minor).toBe(4000);
    expect(read('find me a kettle under $40', 'AUD', 'AU').kind).toBe('search');
    expect(read('find me a kettle under US$40', 'AUD', 'AU')).toEqual({ kind: 'skip', reason: 'foreign_currency' });
  });
  it('pounds and naira read exactly as before ("$" is another currency there)', () => {
    expect(read('find me a kettle under $50', 'GBP', 'GB')).toEqual({ kind: 'skip', reason: 'foreign_currency' });
    expect(read('find me a kettle under $50', 'NGN', 'NG')).toEqual({ kind: 'skip', reason: 'foreign_currency' });
    const gb = read('find me a kettle under £50', 'GBP', 'GB');
    expect(gb.kind === 'search' && gb.request.priceMax?.minor).toBe(5000);
  });
  it('the chat reads the same market: readFindSentence with the person\'s state', () => {
    vi.stubEnv('HOME_COUNTRY_ENABLED', '1');
    const s = { profile: { homeCountry: 'CA', country: 'GB', name: 'Sam' }, knowledge: [] } as unknown as UserState;
    const r = withCurrency('GBP', () => readFindSentence('find me a kettle under $50', { names: [], state: s }));
    expect(r?.kind === 'search' && [r.request.country, r.request.currency, r.request.priceMax?.minor]).toEqual(['CA', 'CAD', 5000]);
    vi.stubEnv('HOME_COUNTRY_ENABLED', '');
    expect(withCurrency('GBP', () => readFindSentence('find me a kettle under $50', { names: [], state: s }))).toEqual({ kind: 'skip', reason: 'foreign_currency' });
  });
});

describe('the UK retailer lists stay UK-only', () => {
  const input = { query: 'kettle', mustHaves: [], condition: 'new' as const, priceMin: null, priceMax: null, currency: 'GBP', country: 'GB' };
  it('GB: the shop lists, "buy UK" and "in GB" exactly as before', () => {
    const p = buildSearchPayload(input, 'retail_tech_home');
    expect(p.advanced_settings.source_policy?.include_domains).toEqual([...RETAILER_DOMAINS.retail_tech_home]);
    expect(p.search_queries).toEqual(['kettle', 'kettle buy UK']);
    expect(p.objective.startsWith('Find individual retailer product pages where I can buy new "kettle" in GB, priced in GBP.')).toBe(true);
    expect(scopesFor('kettle', 'GB').length).toBeGreaterThan(1);
  });
  it('any other market: the open web, its own name and currency', () => {
    const p = buildSearchPayload({ ...input, currency: 'USD', country: 'US' }, 'retail_tech_home');
    expect(p.advanced_settings.source_policy).toBeUndefined();
    expect(p.advanced_settings.location).toBe('us');
    expect(p.search_queries).toEqual(['kettle', 'kettle buy US']);
    expect(p.objective).toContain('"kettle" in the US, priced in USD');
    expect(scopesFor('kettle', 'US')).toEqual(['open']);
    expect(scopesFor('laptop', 'CA')).toEqual(['open']);
  });
});

describe('kept results never answer another market', () => {
  const base: ShoppingRequestV1 = {
    v: 1, intent: 'find', query: 'electric kettle', mustHaves: [], quantity: 1, priceMin: null, priceMax: null,
    currency: 'GBP', country: 'GB', condition: 'new', budgetSource: 'unknown',
  };
  const ca: ShoppingRequestV1 = { ...base, currency: 'CAD', country: 'CA' };
  it('the key holds the country and the currency', () => {
    const gb = findReuseKey(base)!;
    const can = findReuseKey(ca)!;
    expect(gb).toBeTruthy();
    expect(can).toBeTruthy();
    expect(gb).not.toBe(can);
    expect(JSON.parse(can)).toEqual(expect.arrayContaining(['CA', 'CAD']));
    expect(findReuseKey({ ...ca, currency: 'USD' })).not.toBe(can);
  });
  it('a UK find kept for everyone is not the answer to a Canadian find', () => {
    const env = { ...HOME_ON, SHARE_SEARCH_PRICES: '1' };
    const store = createStore();
    const now = Date.now();
    store.finds.put({
      key: findReuseKey(base)!, checkedAt: new Date(now - 60_000).toISOString(),
      options: [{ title: 'Electric Kettle', shop: 'Kettle Shop', priceMinor: 1499, url: 'https://www.kettleshop.co.uk/products/electric-kettle', seenDay: new Date(now).toISOString().slice(0, 10), deliveryMinor: 0, totalMinor: 1499 }],
    }, new Date(now - 86_400_000).toISOString());
    expect(keptFind('u1', base, { env, store, now: () => now })?.kept?.options).toHaveLength(1);
    expect(keptFind('u1', ca, { env, store, now: () => now })).toBeNull();
  });
});

describe('prices in the market\'s own currency', () => {
  it('another currency than the person\'s own shows its own sign; their own is the house format, as before', () => {
    withCurrency('GBP', () => {
      expect(priceIn(4999, 'CAD')).toBe('CA$49.99');
      expect(priceIn(4999, 'USD')).toBe('$49.99');
      expect(priceIn(4990, 'CHF')).toBe('CHF 49.90');
      expect(priceIn(2_800_000, 'NGN')).toBe('₦28,000');
      expect(priceIn(4999, 'NZD')).toBe('NZ$49.99');
      expect(priceIn(1499, 'GBP')).toBe('£14.99');
      expect(priceIn(1499)).toBe('£14.99');
    });
    withCurrency('NGN', () => expect(priceIn(2_800_000, 'NGN')).toBe('₦28,000'));
  });

  it('resultText: a foreign market with the flag on; the same request with the flag off reads as before', () => {
    const request: ShoppingRequestV1 = {
      v: 1, intent: 'find', query: 'kettle', mustHaves: [], quantity: 1, priceMin: null, priceMax: { minor: 6000, inclusive: false },
      currency: 'CAD', country: 'CA', condition: 'new', budgetSource: 'stated',
    };
    const offer: ShoppingOfferV1 = {
      id: 'o1', provider: 'parallel', url: CANADA[1].url, merchant: 'Homeware', title: 'Swan 1.7L Kettle', condition: 'new', quantity: 1,
      currency: 'CAD', itemPriceMinor: 3949, deliveryMinor: 0, feesMinor: 0, totalMinor: 3949, totalComplete: true, availability: 'in_stock',
      whyItFits: '', evidence: { priceText: 'Now CA$39.49', sourceObservedAt: null, retrievedAt: `${TODAY_REAL}T10:00:00Z`, copyDay: TODAY_REAL },
      verification: 'price_found', affiliateUrl: null,
    };
    withCurrency('GBP', () => {
      const result = { status: 'ok' as const, offers: [offer], unconfirmedDelivery: [], request };
      const on = resultText(result, request, 10_000, Date.now(), 'Europe/London', { wide: true });
      expect(on).toContain('Swan 1.7L Kettle: CA$39.49 at Homeware');
      expect(on.split('\n').at(-1)).toBe(findPricesIn('CAD'));
      expect(resultText({ ...result, status: 'unsupported_market' }, { ...request, country: 'IN', currency: 'INR' }, null, Date.now(), 'Europe/London', { wide: true }))
        .toBe(findNotThere('India'));
      expect(resultText({ ...result, status: 'unsupported_market' }, request, null)).toBe(findOnlyUk());
      expect(resultText({ ...result, offers: [] }, request, null, Date.now(), 'Europe/London', { wide: true })).toBe('Nothing under CA$60 passed my checks, so I won\'t guess. A higher limit might find some.');
    });
  });

  it('the run 7 lines are unchanged for pounds; other markets get their own examples', () => {
    expect(findWhat()).toBe('What should I look for? Try "find me running shoes under £60".');
    expect(findWhat('GBP')).toBe(findWhat());
    expect(findUnclearAmount()).toBe('I couldn\'t read that limit. Try "under £60" or "£30 to £50".');
    expect(findUnclearAmount('GBP')).toBe(findUnclearAmount());
    expect(findUnclearAmount('CAD')).toBe('I couldn\'t read that limit. Try "under $60" or "$30 to $50".');
    expect(findWhat('NGN')).toBe('What should I look for? Try "find me running shoes under ₦60,000".');
    for (const line of [findLimitIn('Canada', 'CAD'), findNotThere('India'), findPricesIn('EUR'), findUnclearAmount('CHF')]) {
      expect(checkMessage(line, 'reply')).toEqual([]);
    }
  });
});

describe('rule A: a bare "$" names the market\'s dollar only on a shop of that country', () => {
  it('a US shop\'s "$49.99" is never shown as a Canadian price', () => {
    expect(priceTextSupports('$49.99', 4999, 'CAD')).toBe('ok'); // the sign alone fits a dollar market
    expect(bareDollarElsewhere('$49.99', 4999, 'CAD', 'https://www.bigshop.com/p/kettle')).toBe(true);
    expect(bareDollarElsewhere('Now $49.99', 4999, 'AUD', 'https://www.bigshop.com/p/kettle')).toBe(true);
    expect(bareDollarElsewhere('$49.99', 4999, 'NZD', 'https://shop.example.com.au/p/kettle')).toBe(true);
  });
  it('the country\'s own shops may print a bare "$"', () => {
    expect(bareDollarElsewhere('$49.99', 4999, 'CAD', 'https://www.kettleshop.ca/p/kettle')).toBe(false);
    expect(bareDollarElsewhere('$49.99', 4999, 'AUD', 'https://www.kettleshop.com.au/p/kettle')).toBe(false);
    expect(bareDollarElsewhere('$49.99', 4999, 'NZD', 'https://www.kettleshop.co.nz/p/kettle')).toBe(false);
  });
  it('an amount that names its dollar is fine on any shop', () => {
    expect(bareDollarElsewhere('CA$49.99', 4999, 'CAD', 'https://www.bigshop.com/ca/p/kettle')).toBe(false);
    expect(bareDollarElsewhere('$49.99 CAD', 4999, 'CAD', 'https://www.bigshop.com/ca/p/kettle')).toBe(false);
    expect(bareDollarElsewhere('A$49.99', 4999, 'AUD', 'https://www.bigshop.com/au/p/kettle')).toBe(false);
  });
  it('a US search, and every market without a dollar, is not touched', () => {
    expect(bareDollarElsewhere('$49.99', 4999, 'USD', 'https://www.bigshop.com/p/kettle')).toBe(false);
    expect(bareDollarElsewhere('£49.99', 4999, 'GBP', 'https://www.bigshop.com/p/kettle')).toBe(false);
    expect(bareDollarElsewhere('€49.99', 4999, 'EUR', 'https://www.bigshop.com/p/kettle')).toBe(false);
  });
  it('an address that cannot be read is not trusted', () => {
    expect(bareDollarElsewhere('$49.99', 4999, 'CAD', 'not a url')).toBe(true);
  });
});
