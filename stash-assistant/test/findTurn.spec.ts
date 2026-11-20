// Task 10.1: Atlas search in the chat. End to end through the real router (and once through the simulator's own inbound route), with
// Parallel faked at fetch and the model faked as a FakeLlm `structured` script (the pipeline's pass 1 / pass 2 replies). No network:
// test/setup.ts makes the global fetch throw; each test that needs Parallel puts its fake in its place and puts the thrower back.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { findsSettled, readFindSentence, resultText, checkedOffer, findKey, withoutNames, withLimitSign } from '../src/brain/findTurn';
import { refresh } from '../src/brain/context';
import { setContact } from '../src/brain/knowledge';
import { createClock, formatDayMonth } from '../src/clock';
import * as afford from '../src/copy/afford';
import { FIND_OFFER_LINE, findOff, findQuotaUsed, findResult, lookingNow, stillSearching, showableLink, findBlocked, shownName } from '../src/copy/find';
import { FIND_LIMIT, checkMessage, money } from '../src/copy/format';
import { cantAdvise } from '../src/copy/replies';
import { moneyTokens } from '../src/search/offers';
import { PASS1_INSTRUCTION } from '../src/search/pipeline';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { receiveInbound } from '../src/server/inbound';
import { createStore } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { withCurrency } from '../src/money';
import { ADMIN_ENV, asAdmin } from './support/admin';
import { signUp } from './support/signUp';
import type { ShoppingOfferV1, ShoppingRequestV1 } from '../src/search/contract';
import type { Deps, UserState, UserView } from '../src/types';

const PHONE = '+447700900123';
/** Tuesday 10 Nov 2026, 10:00 UTC: mid-week, inside Sam's week. */
const START = '2026-11-10T10:00:00.000Z';
const TODAY_REAL = new Date().toISOString().slice(0, 10);

const KETTLE_URL = 'https://www.kettleshop.co.uk/products/quest-kettle';
const SWAN_URL = 'https://www.homeware.co.uk/p/swan-kettle';
const KETTLE_PAGE = '# Quest 1.7 Litre Electric Kettle\nIn stock\n£14.99\nStandard delivery £3.99 to UK mainland\nAdd to basket';
const SWAN_PAGE = '# Swan 1.7L Kettle\nIn stock\nNow £19.49\nFree delivery\nAdd to basket';
const PAGES: Record<string, string> = { [KETTLE_URL]: KETTLE_PAGE, [SWAN_URL]: SWAN_PAGE };

interface Parallel {
  impl: typeof fetch;
  calls: string[];
  bodies: string[];
  /** Runs before every Parallel request (to stop or pause the person mid-search). */
  onCall?: () => void;
  /** While set, every Parallel request waits for it (a search held open). */
  hold?: Promise<void>;
}

function json(body: unknown, status = 200): Response {
  return { ok: status < 400, status, statusText: String(status), json: async () => body } as unknown as Response;
}

/** Parallel: every search returns the two kettle pages; extract returns the page text, read today. */
function fakeParallel(o: { status?: number } = {}): Parallel {
  const p: Parallel = { impl: undefined as unknown as typeof fetch, calls: [], bodies: [] };
  p.impl = (async (input: string, init: RequestInit) => {
    p.onCall?.();
    if (p.hold) await p.hold;
    const url = String(input);
    p.calls.push(url);
    p.bodies.push(String(init?.body ?? ''));
    if (o.status) return json({}, o.status);
    const body = JSON.parse(String(init.body ?? '{}'));
    if (url.endsWith('/v1/search')) {
      return json({ results: [
        { url: KETTLE_URL, title: 'T', publish_date: null, excerpts: ['Quest 1.7 Litre Electric Kettle now £14.99 in stock'] },
        { url: SWAN_URL, title: 'T', publish_date: null, excerpts: ['Swan 1.7L kettle, Now £19.49, free delivery'] },
      ] });
    }
    if (url.endsWith('/v1/extract')) {
      const target = body.urls[0] as string;
      const page = PAGES[target];
      if (!page) return json({ results: [], errors: [{ url: target, error_type: 'timeout', http_status_code: null }] });
      return json({ results: [{ url: target, title: 'Page', excerpts: [page], acquired_at: `${TODAY_REAL}T00:00:00Z` }], errors: [] });
    }
    throw new Error(`unexpected fetch ${url}`);
  }) as unknown as typeof fetch;
  return p;
}

const OFFERS = [
  { url: KETTLE_URL, title: 'Quest 1.7 Litre Electric Kettle', merchant: 'Kettle Shop', itemPrice: 14.99, priceText: '£14.99', deliveryPrice: 3.99, deliveryText: 'Standard delivery £3.99' },
  { url: SWAN_URL, title: 'Swan 1.7L Kettle', merchant: 'Homeware', itemPrice: 19.49, priceText: 'Now £19.49', deliveryPrice: 0, deliveryText: 'Free delivery' },
];

/** The model, as a FakeLlm structured script: pass 1 picks both pages, pass 2 reads each one (claims overridable per source). */
function fakeModel(over: { pass2?: (index: number, base: Record<string, unknown>) => Record<string, unknown> } = {}): FakeLlm {
  return new FakeLlm({
    structured: (system: string, user: string) => {
      if (system.startsWith(PASS1_INSTRUCTION)) {
        return { candidates: OFFERS.map((o, i) => ({ sourceIndex: i, looksLikeProductPage: true, price: o.itemPrice, currency: 'GBP', priceText: o.priceText })) };
      }
      const idx = Number(/\[SOURCE (\d+)\]/.exec(user)?.[1] ?? 0);
      const o = OFFERS[idx];
      const base: Record<string, unknown> = {
        sourceIndex: idx, isProductPage: true, title: o.title, merchant: o.merchant, productKey: null, condition: 'new', currency: 'GBP',
        itemPrice: o.itemPrice, priceText: o.priceText, deliveryPrice: o.deliveryPrice, deliveryText: o.deliveryText, feesPrice: null,
        feesIncomplete: false, availability: 'in_stock', variantMatch: 'match', meetsMustHaves: null, isAccessory: false, isWantedItem: true,
        isAdultProduct: false, isInstallmentOnly: false, isAuction: false, conditionalPrice: false,
      };
      return { offer: over.pass2 ? over.pass2(idx, base) : base };
    },
  });
}

const SEARCH_ENV = { SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'test-parallel-key' };
const thrower = globalThis.fetch;

function useEnv(env: Record<string, string>): void {
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
}

beforeEach(() => {
  vi.stubEnv('SEARCH_ENABLED', '');
  vi.stubEnv('PARALLEL_API_KEY', '');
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
  llm: FakeLlm;
  state: () => UserState;
  text: (t: string) => Promise<{ kind: string; text: string }[]>;
  outbox: () => { kind: string; text: string }[];
}

/** Sam (a demo persona, GB, pounds), signed up for real, the sign-up question cleared so nothing is waiting. */
async function world(o: { llm?: FakeLlm; parallel?: Parallel } = {}): Promise<World> {
  const store = createStore();
  const clock = createClock(START);
  const llm = o.llm ?? fakeModel();
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), log: () => {} };
  const { userId } = await signUp(deps, { name: 'Sam', phone: PHONE, personaId: 'sam', consent: true, channel: 'whatsapp' });
  const s = store.require(userId);
  for (const q of s.questions) if (q.status === 'asked') q.status = 'skipped';
  s.flow = undefined;
  store.put(s);
  const parallel = o.parallel ?? fakeParallel();
  globalThis.fetch = parallel.impl;
  const outbox = () => store.require(userId).outbox.map((m) => ({ kind: m.kind, text: m.text }));
  return {
    deps, userId, parallel, llm, outbox,
    state: () => store.require(userId),
    text: async (t) => {
      const before = store.require(userId).outbox.length;
      await handleInbound(deps, { userId, text: t, channel: 'simulator' });
      await findsSettled();
      return store.get(userId) ? store.require(userId).outbox.slice(before).map((m) => ({ kind: m.kind, text: m.text })) : [];
    },
  };
}

/** Every money figure in the option lines (not the engine's leave line) is one the fixture page text shows. */
function optionPricesInPages(reply: string): void {
  const lines = reply.split('\n').filter((l) => l.includes('https://'));
  expect(lines.length).toBeGreaterThan(0);
  for (const line of lines) {
    const url = /https:\/\/\S+/.exec(line)![0];
    const page = PAGES[url];
    expect(page).toBeDefined();
    const shown = moneyTokens(line.replace(url, ''), 'GBP').map((t) => t.minor);
    expect(shown.length).toBeGreaterThan(0);
    const onPage = moneyTokens(page, 'GBP').map((t) => t.minor);
    for (const m of shown) expect(onPage).toContain(m);
  }
}

// ---------------------------------------------------------------------------
// The sentence table
// ---------------------------------------------------------------------------

describe('which sentences are a find (readFindSentence)', () => {
  const read = (t: string) => readFindSentence(t, { names: ['Sam', 'alex'], currency: 'GBP', country: 'GB' });
  const FINDS: [string, string, number | null][] = [
    ['find me running shoes under £60', 'running shoes', 6000],
    ["where's cheapest for an air fryer", 'air fryer', null],
    ['any good headphones up to £40', 'headphones', 4000],
    ['can you find me a kettle', 'kettle', null],
    ['search for a winter coat under £80', 'winter coat', 8000],
    ['look for wireless earbuds', 'wireless earbuds', null],
    ["I'm looking for a desk lamp", 'desk lamp', null],
    ['where can I get trainers cheap', 'trainers', null],
    ["what's the cheapest air fryer?", 'air fryer', null],
    ['could you help me find a rucksack under £30', 'rucksack', 3000],
    ['find my mum a scarf', 'scarf', null],
    ['recommend some headphones under £50', 'headphones', 5000],
    ['best running shoes under £60', 'running shoes', 6000],
    ['shop for a phone case', 'phone case', null],
    ['find me mens trainers', 'mens trainers', null],
  ];
  it.each(FINDS)('%s -> searches "%s"', (text, query, cap) => {
    const r = read(text);
    expect(r?.kind).toBe('search');
    if (r?.kind !== 'search') return;
    expect(r.request.query).toBe(query);
    expect(r.request.priceMax?.minor ?? null).toBe(cap);
    expect(r.request.budgetSource).toBe(cap === null ? 'unknown' : 'stated');
  });

  const NOT_FINDS = [
    'find my receipt', "I can't find my card", 'found £10', "where's my money gone", 'find out what I spent this week',
    'where did my money go', 'I found a tenner', 'can you find the payment from Tesco', 'find my last payment', 'look at my week',
    'show me my bills', 'any good news?', 'find a way to save more', 'spent £20 on headphones', 'can I afford headphones for £40',
    'I need new shoes', 'looking for my keys', "what's the cheapest day to shop", 'find time for the gym', 'search my spending',
    'find me the best shares to buy', 'any good ideas for dinner', 'find me a cheaper energy deal',
  ];
  it.each(NOT_FINDS)('%s -> not a find', (text) => {
    expect(read(text)).toBeNull();
  });

  it('the person\'s own first name and their contacts\' names never reach the query, whatever the case', () => {
    for (const t of ['find Sam a bag', "find sam's girlfriend a bag", 'find ALEX a bag', 'find alex nice socks']) {
      const r = read(t);
      expect(r?.kind).toBe('search');
      if (r?.kind === 'search') expect(r.request.query.toLowerCase()).not.toMatch(/sam|alex/);
    }
    expect(withoutNames('a bag for Alex and alex’s mum', ['alex'])).toBe('a bag for and mum');
  });

  it('a blocked item, a limit that cannot be read whole, and a find naming nothing each have their own reading', () => {
    expect(read('find me a vibrator')).toEqual({ kind: 'blocked' });
    expect(read('find me headphones under £ 1 500')).toEqual({ kind: 'skip', reason: 'unclear_amount' });
    expect(read('find me something nice')).toEqual({ kind: 'skip', reason: 'no_query' });
  });
});

// ---------------------------------------------------------------------------
// End to end
// ---------------------------------------------------------------------------

describe('a find, end to end (SEARCH_ENABLED=1)', () => {
  it('"Looking now." at once, then up to 3 checked options and the engine\'s leave line, as two replies', async () => {
    useEnv(SEARCH_ENV);
    const w = await world();
    const remaining = withCurrency('GBP', () => refresh(w.state(), w.deps.clock.now()).day.remainingWeek);
    const sent = await w.text('find me an electric kettle under £25');
    expect(sent.map((m) => m.kind)).toEqual(['reply', 'reply']);
    expect(sent[0].text).toBe(lookingNow());
    const result = sent[1].text;
    expect(result).toContain('Quest 1.7 Litre Electric Kettle: £14.99 at Kettle Shop (check this shop before paying), plus delivery');
    expect(result).toContain('Swan 1.7L Kettle: £19.49 at Homeware (check this shop before paying), free delivery');
    expect(result).toContain(`(seen ${formatDayMonth(TODAY_REAL)})`);
    expect(result).toContain(KETTLE_URL);
    optionPricesInPages(result);
    // The engine's line: what the cheapest total (£14.99 + £3.99 vs £19.49) leaves of this week.
    const left = remaining - 1898;
    expect(left).toBeGreaterThan(0);
    expect(result.split('\n').at(-1)).toBe(`The cheapest, with delivery, would leave you *${withCurrency('GBP', () => money(left))}* for the rest of the week.`);
    expect(result.length).toBeLessThanOrEqual(FIND_LIMIT);
    expect(checkMessage(result, 'reply').filter((p) => !p.startsWith('too long'))).toEqual([]);
    // What went to Parallel: the item words and the typed cap only, never the name or a plan figure.
    expect(w.parallel.calls.length).toBeGreaterThan(0);
    for (const b of w.parallel.bodies) {
      expect(b).not.toMatch(/sam/i);
      expect(b).not.toContain(String(remaining / 100));
    }
    // The person's count was spent once and saved (rule: re-read after the search, never wiped).
    expect(w.state().searchUse?.finds).toBe(1);
  });

  it('through the simulator\'s own inbound route', async () => {
    useEnv(SEARCH_ENV);
    const dir = mkdtempSync(join(tmpdir(), 'stash-find-'));
    try {
      const w = await world();
      const stub = async () => {};
      const handlers: AppHandlers = {
        onboard: async () => ({ userId: 'u9' }),
        inbound: (i) => receiveInbound(w.deps, { flushHeld: async () => 0 }, i),
        view: () => ({}) as UserView, scenario: stub, setClock: stub, advanceClock: stub, reset: stub, setWhatsApp: () => {}, setIMessage: () => {},
      };
      const app = asAdmin(await buildServer({ store: w.deps.store, clock: w.deps.clock, handlers, env: { ...ADMIN_ENV }, webDir: dir, log: () => {} }));
      const before = w.outbox().length;
      const res = await app.inject({ method: 'POST', url: '/api/sim/inbound', payload: { userId: w.userId, text: 'any good kettles up to £20' } });
      expect(res.statusCode).toBe(200);
      await findsSettled();
      const sent = w.outbox().slice(before);
      expect(sent[0]).toEqual({ kind: 'reply', text: lookingNow() });
      expect(sent).toHaveLength(2);
      optionPricesInPages(sent[1].text);
      expect(sent[1].text).toContain('£19.49'); // £19.49 + free delivery fits £20; £14.99 + £3.99 = £18.98 fits too
      await app.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('an invented model price is rejected, while an explicit NOW price supplies its own checked amount', async () => {
    useEnv(SEARCH_ENV);
    const w = await world({ llm: fakeModel({ pass2: (_i, base) => ({ ...base, itemPrice: 9.99, priceText: '£9.99' }) }) });
    const sent = await w.text('find me a kettle under £25');
    expect(sent[0].text).toBe(lookingNow());
    expect(sent[1].text).toContain('Swan 1.7L Kettle: £19.49');
    expect(sent[1].text).not.toContain('Quest');
    expect(sent[1].text).not.toContain('£9.99');
  });

  it('a provider failure gives one line and gives the person\'s count back', async () => {
    useEnv(SEARCH_ENV);
    const w = await world({ parallel: fakeParallel({ status: 500 }) });
    const sent = await w.text('find me a kettle under £25');
    expect(sent[0].text).toBe(lookingNow());
    expect(sent).toHaveLength(2);
    expect(sent[1].text).not.toMatch(/£\d/);
    expect(w.state().searchUse?.finds ?? 0).toBe(0);
  });
});

describe('rework round 1: the figure and the words in the second reply', () => {
  it('acknowledges status and duplicate requests without another search, then clears pending state', async () => {
    useEnv(SEARCH_ENV);
    const w = await world();
    let release!: () => void;
    w.parallel.hold = new Promise<void>((r) => { release = r; });
    const ask = (text: string) => handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' });
    expect((await ask('find me a bag under £30')).map((m) => m.text)).toEqual([lookingNow()]);
    const calls = w.parallel.calls.length;
    for (const text of ['find me a bag under £30', 'any update?', 'are you still searching?', 'did you find anything?']) {
      expect((await ask(text)).map((m) => m.text)).toEqual([stillSearching()]);
    }
    expect(w.parallel.calls).toHaveLength(calls);
    release();
    await findsSettled();
    expect((await ask('any update?')).map((m) => m.text)).not.toContain(stillSearching());
  });
  it('the leave line uses the week as it is when the reply is sent (a spend logged while the search ran counts)', async () => {
    useEnv(SEARCH_ENV);
    const w = await world();
    let release!: () => void;
    w.parallel.hold = new Promise<void>((r) => { release = r; });
    const atStart = withCurrency('GBP', () => refresh(w.state(), w.deps.clock.now()).day.remainingWeek);
    const before = w.outbox().length;
    await handleInbound(w.deps, { userId: w.userId, text: 'find me an electric kettle under £25', channel: 'simulator' });
    await handleInbound(w.deps, { userId: w.userId, text: 'spent £40 on dinner', channel: 'simulator' });
    const fresh = withCurrency('GBP', () => refresh(w.state(), w.deps.clock.now()).day.remainingWeek);
    expect(fresh).toBe(atStart - 4000);
    release();
    await findsSettled();
    const sent = w.outbox().slice(before).map((m) => m.text);
    expect(sent[0]).toBe(lookingNow());
    const result = sent.at(-1)!;
    expect(result).toContain('https://');
    const line = result.split('\n').at(-1)!;
    expect(line).toBe(`The cheapest, with delivery, would leave you *${withCurrency('GBP', () => money(fresh - 1898))}* for the rest of the week.`);
    expect(line).not.toContain(withCurrency('GBP', () => money(atStart - 1898)));
  });

  it('money in a model-written title never shows: amounts are taken out, and every price left is in the page text', async () => {
    useEnv(SEARCH_ENV);
    const w = await world({ llm: fakeModel({ pass2: (i, base) => (i === 0 ? { ...base, title: 'Quest Kettle, was £39.99, only £9.99 today' } : base) }) });
    const sent = await w.text('find me an electric kettle under £25');
    const result = sent[1].text;
    expect(result).toContain('Quest Kettle, today: £14.99 at Kettle Shop');
    expect(result).not.toContain('£9.99');
    expect(result).not.toContain('£39.99');
    expect(result).not.toContain('39.99');
    optionPricesInPages(result);
  });

  it('shownName: amounts in any currency or money word, price words with bare figures, phones; a price-like figure left drops it', () => {
    expect(shownName('Quest Kettle, was £39.99, only £9.99 today', 60)).toBe('Quest Kettle, today');
    expect(shownName('Kettle (£24.99)', 60)).toBe('Kettle');
    expect(shownName('Kettle €15', 60)).toBe('Kettle');
    expect(shownName('Kettle ₦5,000', 60)).toBe('Kettle');
    expect(shownName('Kettle GBP 12', 60)).toBe('Kettle');
    expect(shownName('Kettle 20 pounds off', 60)).toBe('Kettle off');
    expect(shownName('Kettle only 9.99', 60)).toBe('Kettle');
    expect(shownName('Kettle RRP 30', 60)).toBe('Kettle');
    expect(shownName('4 pack batteries 99p', 60)).toBe('4 pack batteries');
    expect(shownName('Kettle call 07700 900123', 60)).toBe('Kettle call');
    expect(shownName('Kettle 9.99', 60)).toBeNull();
    // Sizes and model numbers stay.
    expect(shownName('Swan 1.7L Kettle', 60)).toBe('Swan 1.7L Kettle');
    expect(shownName('Kettle 1.75 litre', 60)).toBe('Kettle 1.75 litre');
    expect(shownName('Tent for 4 people', 60)).toBe('Tent for 4 people');
    expect(shownName('iPhone 15 case', 60)).toBe('iPhone 15 case');
    expect(shownName('Full HD 1080p TV', 60)).toBe('Full HD 1080p TV');
  });

  it('follow-up: pence of any length, ranges, a figure left beside a cut amount, units touching only, dangling symbols', () => {
    // Pence of any length, and a decimal in pence; a screen resolution is not pence.
    expect(shownName('Kettle 999p', 60)).toBe('Kettle');
    expect(shownName('Kettle 9.99p', 60)).toBe('Kettle');
    expect(shownName('Full HD 1080p TV', 60)).toBe('Full HD 1080p TV');
    // Ranges go whole; a figure left beside a cut amount drops the option.
    expect(shownName('Kettle 10–12 quid', 60)).toBe('Kettle');
    expect(shownName('Kettle £10-£12', 60)).toBe('Kettle');
    expect(shownName('Kettle £10-12', 60)).toBe('Kettle');
    expect(shownName('Kettle 10 or 12 quid', 60)).toBeNull();
    // A short unit only counts when it touches the figure; a unit word may follow a space.
    expect(shownName('Swan 9.99 in white', 60)).toBeNull();
    expect(shownName('Kettle 9.99 m', 60)).toBeNull();
    expect(shownName('Kettle 9.99 g', 60)).toBeNull();
    expect(shownName('Kettle 1.75 L', 60)).toBeNull();
    expect(shownName('Swan 9.99in kettle', 60)).toBe('Swan 9.99in kettle');
    expect(shownName('Kettle 1.75 litre', 60)).toBe('Kettle 1.75 litre');
    expect(shownName('Kettle 3.00 kg', 60)).toBe('Kettle 3.00 kg');
    // No symbol is left hanging once its figure went.
    expect(shownName('Kettle save 20%', 60)).toBe('Kettle');
    expect(shownName('Kettle ~£10', 60)).toBe('Kettle');
  });

  it('an option whose title cannot be made safe is left out, never shown with an unchecked amount', () => {
    withCurrency('GBP', () => {
      const v = { price: 1499, shop: 'Kettle Shop', url: KETTLE_URL, seen: TODAY_REAL, delivery: 'extra' as const, total: 1898 };
      expect(findResult({ options: [{ ...v, title: 'Kettle 9.99' }], remainingWeek: 10_000 })).toBeNull();
      const one = findResult({ options: [{ ...v, title: 'Kettle 9.99' }, { ...v, title: 'Quest Kettle', url: SWAN_URL }], remainingWeek: 10_000 })!;
      expect(one).not.toContain('9.99');
      expect(findResult({ options: [{ ...v, title: 'Quest Kettle' }], remainingWeek: null })).not.toContain('would leave you');
    });
  });
});

describe('what stops a search before any fetch', () => {
  it('STOP: the stopped person gets nothing and nothing is fetched', async () => {
    useEnv(SEARCH_ENV);
    const w = await world();
    await w.text('STOP');
    const sent = await w.text('find me a kettle under £25');
    expect(sent.filter((m) => m.kind !== 'optout')).toEqual([]);
    expect(w.parallel.calls).toEqual([]);
  });

  it('paused: the paused notice at most, no fetch', async () => {
    useEnv(SEARCH_ENV);
    const w = await world();
    await w.text('pause');
    const sent = await w.text('find me a kettle under £25');
    expect(sent.some((m) => m.text === lookingNow())).toBe(false);
    expect(w.parallel.calls).toEqual([]);
  });

  it('the free week has ended: the pay link, no fetch', async () => {
    useEnv(SEARCH_ENV);
    const w = await world();
    const s = w.state();
    s.profile.country = 'GB';
    s.profile.trialEndsAt = '2026-11-01T12:00:00Z';
    w.deps.store.put(s);
    const sent = await w.text('find me a kettle under £25');
    expect(sent).toHaveLength(1);
    expect(sent[0].kind).toBe('trial');
    expect(w.parallel.calls).toEqual([]);
  });

  it('a blocked item (adult) gets one line; advice gets the usual line; neither fetches', async () => {
    useEnv(SEARCH_ENV);
    const w = await world();
    expect((await w.text('find me a vibrator under £30')).map((m) => m.text)).toEqual([findBlocked()]);
    expect((await w.text('find me the best shares to buy')).map((m) => m.text)).toEqual([cantAdvise()]);
    expect(w.parallel.calls).toEqual([]);
  });

  it('the person\'s daily count is spent: one line, no fetch', async () => {
    useEnv({ ...SEARCH_ENV, SEARCH_PER_PERSON_DAY: '1' });
    const w = await world();
    await w.text('find me a kettle under £25');
    const calls = w.parallel.calls.length;
    const sent = await w.text('find me a toaster under £30');
    expect(sent.map((m) => m.text)).toEqual([findQuotaUsed()]);
    expect(w.parallel.calls.length).toBe(calls);
  });

  it('flag on but no Parallel key, or no model that reads pages: one line, no fetch', async () => {
    vi.stubEnv('SEARCH_ENABLED', '1');
    const w = await world();
    expect((await w.text('find me a kettle under £25')).map((m) => m.text)).toEqual([findOff()]);
    useEnv(SEARCH_ENV);
    const v = await world({ llm: new FakeLlm() });
    expect((await v.text('find me a kettle under £25')).map((m) => m.text)).toEqual([findOff()]);
    expect(w.parallel.calls).toEqual([]);
    expect(v.parallel.calls).toEqual([]);
  });

  it('stopped, paused or deleted WHILE the search ran: "Looking now." only, no second message', async () => {
    useEnv(SEARCH_ENV);
    for (const change of ['stopped', 'paused', 'removed'] as const) {
      const w = await world();
      w.parallel.onCall = () => {
        if (change === 'removed') { if (w.deps.store.get(w.userId)) w.deps.store.remove(w.userId); return; }
        const s = w.deps.store.require(w.userId);
        s.profile[change] = true;
      };
      const before = w.outbox().length;
      await handleInbound(w.deps, { userId: w.userId, text: 'find me a kettle under £25', channel: 'simulator' });
      await findsSettled();
      if (change === 'removed') { expect(w.deps.store.get(w.userId)).toBeUndefined(); continue; }
      expect(w.outbox().slice(before).map((m) => m.text)).toEqual([lookingNow()]);
    }
  });
});

describe('"Want me to find some?" after a "can I afford it" that fits', () => {
  it('asked once per item; a yes searches that item kept to the asked price, which never leaves for Parallel', async () => {
    useEnv(SEARCH_ENV);
    const w = await world();
    const first = await w.text('can I afford a £20 kettle?');
    expect(first).toHaveLength(1);
    expect(first[0].text.endsWith(` ${FIND_OFFER_LINE}`)).toBe(true);
    expect((first[0].text.match(/\?/g) ?? []).length).toBe(1);
    expect(w.state().asked?.some((e) => e.key === findKey('kettle') && !e.outcome)).toBe(true);
    expect(w.parallel.calls).toEqual([]); // the offer itself fetches nothing

    const yes = await w.text('yes');
    expect(yes[0].text).toBe(lookingNow());
    expect(yes).toHaveLength(2);
    optionPricesInPages(yes[1].text);
    expect(yes[1].text).toContain('£19.49'); // both fit £20 (£18.98 and £19.49 with delivery)
    for (const b of w.parallel.bodies) expect(b).not.toMatch(/£20|20\.00|"20"/);
    expect(w.state().asked?.find((e) => e.key === findKey('kettle'))?.outcome).toBe('answered');

    // The same item again: the answer alone (asked once).
    const again = await w.text('can I afford a £20 kettle?');
    expect(again[0].text).not.toContain(FIND_OFFER_LINE);
  });

  it('a no closes it for that item, and the reply is the usual one', async () => {
    useEnv(SEARCH_ENV);
    const w = await world();
    await w.text('can I afford a £15 toaster?');
    const no = await w.text('no');
    expect(no.some((m) => m.text === lookingNow())).toBe(false);
    expect(w.state().asked?.find((e) => e.key === findKey('toaster'))?.outcome).toBe('declined');
    expect(w.parallel.calls).toEqual([]);
  });

  it('an item that does not fit never gets the offer (and never reaches a model)', async () => {
    useEnv(SEARCH_ENV);
    const w = await world();
    const sent = await w.text('can I afford a £5000 sofa?');
    expect(sent[0].text).not.toContain(FIND_OFFER_LINE);
    expect(w.llm.replyCalls).toHaveLength(0);
  });

  it('not while another question is waiting', async () => {
    useEnv(SEARCH_ENV);
    const w = await world();
    const s = w.state();
    const q = s.questions[0];
    q.status = 'asked';
    q.askedAt = w.deps.clock.now().toISOString();
    w.deps.store.put(s);
    const sent = await w.text('can I afford a £20 kettle?');
    expect(sent.map((m) => m.text).join(' ')).not.toContain(FIND_OFFER_LINE);
  });
});

describe('flag off: today\'s replies, no fetch', () => {
  for (const value of ['', '0', 'true']) {
    it(`SEARCH_ENABLED=${JSON.stringify(value)}`, async () => {
      vi.stubEnv('SEARCH_ENABLED', value);
      vi.stubEnv('PARALLEL_API_KEY', 'test-parallel-key');
      const w = await world();
      const findReply = await w.text('find me running shoes under £60');
      expect(findReply.some((m) => m.text === lookingNow())).toBe(false);
      const a = await w.text('can I afford a £20 kettle?');
      const snap = withCurrency('GBP', () => refresh(w.state(), w.deps.clock.now()));
      expect(a.map((m) => m.text)).toEqual([withCurrency('GBP', () => afford.afford({ amount: 2000, label: 'kettle', remainingWeek: snap.day.remainingWeek, daysLeft: snap.day.daysLeftIncludingToday, leftToday: Math.max(0, snap.day.allowanceToday - snap.day.spentToday) }))]); // (hardening round 4: today's figure too)
      expect(await w.text('yes')).not.toContainEqual(expect.objectContaining({ text: lookingNow() }));
      expect(w.parallel.calls).toEqual([]);
      expect(w.state().asked ?? []).toEqual([]);
      expect(w.state().searchUse).toBeUndefined();
    });
  }
});

// ---------------------------------------------------------------------------
// The result's own rules (pure)
// ---------------------------------------------------------------------------

const REQUEST: ShoppingRequestV1 = {
  v: 1, intent: 'find', query: 'kettle', mustHaves: [], quantity: 1, priceMin: null, priceMax: { minor: 2500, inclusive: false },
  currency: 'GBP', country: 'GB', condition: 'new', budgetSource: 'stated',
};

function offer(over: Partial<ShoppingOfferV1> = {}): ShoppingOfferV1 {
  return {
    id: 'o1', provider: 'parallel', url: KETTLE_URL, merchant: 'Kettle Shop', title: 'Quest Kettle', condition: 'new', quantity: 1,
    currency: 'GBP', itemPriceMinor: 1499, deliveryMinor: 399, feesMinor: 0, totalMinor: 1898, totalComplete: true, availability: 'in_stock',
    whyItFits: '', evidence: { priceText: '£14.99', sourceObservedAt: null, retrievedAt: `${TODAY_REAL}T10:00:00Z`, copyDay: TODAY_REAL },
    verification: 'price_found', affiliateUrl: null, ...over,
  };
}

describe('the result text', () => {
  it.each([
    ['bmstores.co.uk', 'B&M'],
    ['marksandspencer.com', 'Marks & Spencer'],
    ['Amazon.co.uk', 'Amazon'],
    ['example-store.co.uk', 'example store'],
  ])('shows %s as plain merchant text with only the product link', (shop, label) => {
    const url = 'https://www.bmstores.co.uk/products/women-s-under-seat-bag-cream-4177042';
    const text = withCurrency('GBP', () => findResult({ options: [{ title: "Women's Under Seat Bag - Cream", price: 550, shop, url, seen: TODAY_REAL, delivery: 'unknown', total: null }], remainingWeek: null }))!;
    expect(text).toContain(`£5.50 at ${label},`);
    expect(text.match(/https?:\/\/\S+/g)).toEqual([url]);
    expect(text.replace(url, '')).not.toMatch(/\b[a-z0-9-]+\.(?:co\.uk|com)\b/i);
  });

  it('an offer whose price is not in its own page text, in another currency, from a search excerpt, or over the cap is left out', () => {
    expect(checkedOffer(offer(), REQUEST)).toBe(true);
    expect(checkedOffer(offer({ itemPriceMinor: 999 }), REQUEST)).toBe(false);
    expect(checkedOffer(offer({ currency: 'USD' }), REQUEST)).toBe(false);
    expect(checkedOffer(offer({ evidence: { ...offer().evidence, source: 'search_excerpt' } }), REQUEST)).toBe(false);
    expect(checkedOffer(offer({ itemPriceMinor: 2499, totalMinor: 2898, evidence: { ...offer().evidence, priceText: '£24.99' } }), REQUEST)).toBe(false);
    const text = withCurrency('GBP', () => resultText({ status: 'ok', offers: [offer({ itemPriceMinor: 999 })], unconfirmedDelivery: [], request: REQUEST }, REQUEST, 10_000));
    expect(text).not.toContain('£9.99');
    expect(text).toContain('Nothing under £25');
  });

  it('at most 3 options, inside FIND_LIMIT, and the leave line only when it fits', () => {
    withCurrency('GBP', () => {
      const many = Array.from({ length: 5 }, (_, i) => offer({ id: `o${i}`, url: `${KETTLE_URL}-${i}`, title: `Kettle number ${i} with a fairly long name for the shop page` }));
      const views = many.map((o) => ({ title: o.title, price: o.itemPriceMinor, shop: o.merchant, url: o.url, seen: TODAY_REAL, delivery: 'extra' as const, total: 1898 }));
      const text = findResult({ options: views, remainingWeek: 10_000 })!;
      expect(text.split('\n').filter((l) => l.includes('https://'))).toHaveLength(3);
      expect(text.length).toBeLessThanOrEqual(FIND_LIMIT);
      expect(text).toContain('would leave you *£81*');
      expect(findResult({ options: views, remainingWeek: 1_000 })).not.toContain('would leave you');
      expect(findResult({ options: views, remainingWeek: -500 })).not.toContain('would leave you');
      const longUrl = `https://www.example.co.uk/${'p'.repeat(600)}`;
      const two = findResult({ options: [{ ...views[0], url: longUrl }, { ...views[1], url: `${longUrl}x` }], remainingWeek: 10_000 })!;
      expect(two.length).toBeLessThanOrEqual(FIND_LIMIT);
      expect(two.split('\n').filter((l) => l.includes('https://'))).toHaveLength(1);
    });
  });

  it('a link keeps no query: tracking words go, any other query word keeps that option out (one ? a message)', () => {
    expect(showableLink('https://shop.co.uk/p/kettle?utm_source=x&gclid=1')).toBe('https://shop.co.uk/p/kettle');
    expect(showableLink('https://shop.co.uk/p/kettle?variant=123')).toBeNull();
    expect(showableLink('http://shop.co.uk/p/kettle')).toBeNull();
  });
});

// Terra test (20 Nov 2026), section G: a result that lands after the person texted again says what it was for; a new search replaces one
// still running; "any cheaper?" refines the last search; "under 30" is a limit.
describe('Terra G: late results, a new ask, "any cheaper?"', () => {
  const later = (w: World, min = 1) => (w.deps.clock as unknown as { set: (iso: string) => void }).set(new Date(w.deps.clock.now().getTime() + min * 60_000).toISOString());
  const say = (w: World, text: string) => handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' });

  it('a result after another text says what it was for; one before any other text reads as before', async () => {
    useEnv(SEARCH_ENV);
    const w = await world();
    let release!: () => void;
    w.parallel.hold = new Promise<void>((r) => { release = r; });
    const before = w.outbox().length;
    await say(w, 'find me a cheap kettle under 30');
    later(w);
    await say(w, 'how much left today');
    release();
    await findsSettled();
    const result = w.outbox().slice(before).map((m) => m.text).at(-1)!;
    expect(result).toMatch(/^Your search for kettle under £30: here are 2 I found:/);
    const w2 = await world();
    const quick = await w2.text('find me a kettle under £30');
    expect(quick.at(-1)!.text).toMatch(/^Here are 2 I found:/);
  });

  it('"under 30" is the limit: the request carries £30', () => {
    expect(withLimitSign('find me a cheap kettle under 30', 'GBP')).toBe('find me a cheap kettle under £30');
    expect(withLimitSign('headphones up to 40 quid', 'GBP')).toBe('headphones up to £40');
    for (const t of ['a tv under 50 inches', 'a tent for 2 people', 'a bag under 10kg', 'find me a kettle under £30']) expect(withLimitSign(t, 'GBP')).toBe(t);
    const r = readFindSentence(withLimitSign('find me a cheap kettle under 30', 'GBP'), { names: [], currency: 'GBP', country: 'GB' });
    expect(r?.kind === 'search' && r.request.priceMax?.minor).toBe(3000);
  });

  it('a new search replaces one still running: the old result is never sent', async () => {
    useEnv(SEARCH_ENV);
    const w = await world();
    let release!: () => void;
    w.parallel.hold = new Promise<void>((r) => { release = r; });
    const before = w.outbox().length;
    await say(w, 'find me a kettle under £30');
    later(w);
    await say(w, 'find me an electric kettle under £25');
    release();
    await findsSettled();
    const sent = w.outbox().slice(before).map((m) => m.text);
    const results = sent.filter((t) => t.includes('https://'));
    expect(results).toHaveLength(1);
    expect(results[0]).toMatch(/^Your search for electric kettle under £25: |^Here are/);
  });

  it('"any cheaper?" after a result searches the same thing under its cheapest price shown', async () => {
    useEnv(SEARCH_ENV);
    const w = await world();
    await w.text('find me a kettle under £30');
    expect(w.state().findFollow).toMatchObject({ phrase: 'a kettle', cheapest: 1499, currency: 'GBP' });
    const calls = w.parallel.bodies.length;
    const sent = await w.text('any cheaper?');
    expect(sent[0].text).toBe(lookingNow());
    expect(w.parallel.bodies.slice(calls).join(' ')).toMatch(/kettle/);
    expect(sent.map((m) => m.text).join('\n')).not.toMatch(/only help with money/);
  });
});

// Terra round 2 (R4, 20 Nov 2026, live rig with the real search and SEARCH_PER_PERSON_DAY=2): "any cheaper?" while the kettle search ran
// started a second search with the £30 limit dropped ("find cheap a cheap kettle", where the £48 kettle came from); the result landed under
// two later texts with no label (the rig's clock stamped them all alike) and with the home question tacked on.
describe('Terra round 2 (R4): one search at a time, its limit kept, a late result labelled', () => {
  const say = (w: World, text: string) => handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' });
  it('"any cheaper?" during the search is no second search; the late result says what it was for, keeps the limit and asks nothing', async () => {
    useEnv({ ...SEARCH_ENV, SEARCH_PER_PERSON_DAY: '2', HOME_COUNTRY_ENABLED: '1' });
    const w = await world();
    let release!: () => void;
    w.parallel.hold = new Promise<void>((r) => { release = r; });
    const before = w.outbox().length;
    // (The clock is never moved: every text has the same time, as on the rig.)
    await say(w, 'find me a cheap kettle under 30');
    const cheaper = await say(w, 'any cheaper?');
    expect(cheaper.map((m) => m.text)).toEqual(['Your search for kettle under £30 is still running. I\'ll send you the cheapest I find, all under that.']);
    await say(w, 'how much left today');
    release();
    await findsSettled();
    const sent = w.outbox().slice(before).map((m) => m.text);
    const results = sent.filter((t) => t.includes('https://'));
    expect(results).toHaveLength(1);
    expect(results[0]).toMatch(/^Your search for kettle under £30: here are 2 I found:/);
    expect(results[0]).not.toMatch(/Is that right|which country/);
    // Every search request kept the £30 limit (no search without it was ever sent).
    const searches = w.parallel.bodies.filter((b) => b.includes('search_queries'));
    expect(searches.length).toBeGreaterThan(0);
    for (const b of searches) expect(b).toMatch(/under £30/);
    expect(w.state().findFollow).toMatchObject({ limit: '£30' });
  });

  it('"any cheaper?" after a search that showed nothing searches the same thing, cheap, under the same limit (never "cheap a cheap")', async () => {
    const { followUpFind } = await import('../src/brain/findTurn');
    const now = new Date(START);
    const state = { findFollow: { phrase: 'a cheap kettle', at: START, limit: '£30' }, outbox: [] } as unknown as UserState;
    expect(followUpFind(state, 'any cheaper?', now)).toBe('find cheap kettle under £30');
    const shown = { findFollow: { phrase: 'a cheap kettle', at: START, limit: '£30', cheapest: 1499, currency: 'GBP' }, outbox: [] } as unknown as UserState;
    expect(followUpFind(shown, 'any cheaper?', now)).toBe('find kettle under £14.99');
  });
});
