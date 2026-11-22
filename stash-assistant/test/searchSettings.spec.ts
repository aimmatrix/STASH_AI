// Task 15.2 (run 8): search settings, under SEARCH_ENABLED=1 only.
//   130  more items are never searched: weapons, vapes and tobacco, alcohol, gambling products (same line as adult items); kitchen
//        knives, "wine glass" and other near-misses are still found; a basket line for beer or a vape is shown, never searched.
//        Review of 15.2: drinks by brand, grape and style are blocked too (receipt lines name them so); "gin and tonic glasses",
//        "pistol grip drill" and the like are found; a money question naming a drink, a vape or a bet goes to the router as before.
//   136  a find's page read may take FIND_PAGE_READ_TIMEOUT_MS (25 s) and the whole find FIND_DEADLINE_MS (40 s); a grocery lookup
//        keeps its 6 s read and 15 s deadline.
//   127  a cap the person typed ("around £50", "under £50") goes to Parallel as "under £50" (SEND_CAP_TO_SEARCH); never a plan figure,
//        an afford price, a name or a phone; still enforced on the results.
// No network: test/setup.ts makes the global fetch throw; each test that needs Parallel passes or installs a fake.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from './fixtures/search/grocery-pages.json';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { BLOCKED_FIND_RE as FIND_TURN_RE, findsSettled, readFindSentence } from '../src/brain/findTurn';
import { basketsSettled } from '../src/brain/basketTurn';
import { afterNewTxns } from '../src/brain/events';
import { refresh } from '../src/brain/context';
import { setContact } from '../src/brain/knowledge';
import { fireDue } from '../src/scheduler/scheduler';
import { createClock, londonAt } from '../src/clock';
import { FIND_OFFER_LINE, findBlocked, lookingNow } from '../src/copy/find';
import { BLOCKED_FIND_RE, isBlockedFind } from '../src/search/blocked';
import { capPhrase } from '../src/search/parallel';
import {
  FIND_DEADLINE_MS, FIND_OPTIONS_RESPONSE_MS, FIND_PAGE_READ_TIMEOUT_MS, FRESH_READ_TIMEOUT_MS, GROCERY_DEADLINE_MS, GROCERY_PAGE_READ_TIMEOUT_MS, OVERALL_DEADLINE_MS, PASS1_INSTRUCTION,
  SEND_CAP_TO_SEARCH, capsForSearch,
} from '../src/search/pipeline';
import { findOptions, lookupGroceryPrice, type SearchDeps } from '../src/search/service';
import { createStore, newUserState } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import type { ShoppingRequestV1 } from '../src/search/contract';
import type { Deps, LlmClient, Question, Store, Txn, UserState } from '../src/types';

const SEARCH_ENV = { SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'test-parallel-key', SHARE_SEARCH_PRICES: '1' };
const thrower = globalThis.fetch;
const DAY = '2026-11-12';

function json(body: unknown, status = 200): Response {
  return { ok: status < 400, status, statusText: String(status), json: async () => body } as unknown as Response;
}

// ---------------------------------------------------------------------------
// 130: the blocked table, both sides
// ---------------------------------------------------------------------------

const BLOCKED: string[] = [
  // knives sold as weapons, and other weapons
  'find me a hunting knife', 'find me a zombie knife under £30', 'find me a flick knife', 'find me a butterfly knife', 'find me a combat knife',
  'find me a machete', 'find me knuckle dusters', 'find me a katana', 'find me a samurai sword',
  // guns, airsoft, crossbows, pepper spray
  'find me an air rifle', 'find me a bb gun', 'find me a gun', 'find me a pistol', 'find me a shotgun', 'find me ammo',
  'find me an airsoft rifle', 'find me airsoft pellets', 'find me a crossbow', 'find me pepper spray', 'find me a taser', 'find me a stun gun',
  // vapes and tobacco
  'find me a vape', 'find me vape juice under £10', 'find me an e-cigarette', 'find me elf bars', 'find me cigarettes',
  'find me rolling tobacco', 'find me cigars', 'find me a shisha pipe', 'find me nicotine pouches',
  // alcohol
  'find me a bottle of wine', 'find me red wine under £10', 'find me beer', 'find me whisky under £40', 'find me vodka', 'find me gin',
  'find me champagne', 'find me prosecco', 'find me lager', 'find me cider', 'find me rum', 'find me tequila',
  "where's cheapest for a crate of lager", 'any good bourbon whiskey', 'find me a home brew kit', 'find me some alcohol',
  // gambling products
  'find me lottery tickets', 'find me scratch cards', 'find me poker chips', 'find me a slot machine', 'find me a roulette wheel',
  // review of 15.2: alcohol by brand (a receipt line names the brand, not the drink)
  'find me stella artois', 'find me budweiser', 'find me heineken', 'find me guinness', 'find me carling', "find me foster's",
  'find me peroni', 'find me corona extra', 'find me birra moretti', 'find me strongbow', 'find me magners', 'find me kopparberg',
  'find me thatchers gold', 'find me smirnoff', 'find me smirnoff ice', "find me gordon's pink", 'find me bombay sapphire',
  "find me jack daniel's", 'find me jack daniels', 'find me jameson', 'find me bacardi', 'find me captain morgan', 'find me baileys',
  'find me wkd', 'find me white claw', "find me jacob's creek",
  // by grape or style
  'find me merlot', 'find me pinot grigio', 'find me pinot noir', 'find me malbec', 'find me sauvignon blanc', 'find me chardonnay',
  'find me shiraz', 'find me rioja', 'find me cava', 'find me rosé wine', 'find me a bottle of rosé', 'find me champagne under £30',
  // by kind
  'find me an ipa', 'find me ipa 4 pack', 'find me camden ipa 6 x 330ml', 'find me ipa 500ml',
  // the find's item reader stops at "99.9%" (a long figure), so this would search "ipa" alone: a beer, blocked (the basket line is not)
  'find me ipa 99.9% 1l', 'find me a stout', 'find me some lager', 'find me pale ale', 'find me bourbon', 'find me sake', 'find me mead',
  // and the rest of the review's list
  'find me a dry herb vaporiser', 'find me bear spray',
  // a drink beside a near-miss word that is not one: still the drink
  'find me beer and red bull', 'find me wine and glasses', 'find me a wine gift set',
];

const ALLOWED: [string, string][] = [
  // kitchen knives and other knives that are tools
  ['find me kitchen knives under £40', 'kitchen knives'], ['find me a kitchen knife set', 'kitchen knife set'], ["find me a chef's knife", 'knife'],
  ['find me a bread knife', 'bread knife'], ['find me a knife block', 'knife block'], ['find me a knife sharpener', 'knife sharpener'],
  ['find me steak knives', 'steak knives'], ['find me a swiss army knife', 'swiss army knife'], ['find me a pocket knife', 'pocket knife'],
  // glasses and things beside a drink's name
  ['find me a wine glass', 'wine glass'], ['find me wine glasses under £20', 'wine glasses'], ['find me a wine rack', 'wine rack'],
  ['find me whisky glasses', 'whisky glasses'], ['find me champagne flutes', 'champagne flutes'], ['find me a wine cooler', 'wine cooler'],
  ['find me a beer glass set', 'beer glass set'], ['find me ginger beer', 'ginger beer'], ['find me alcohol free beer', 'alcohol free beer'],
  ['find me wine gums', 'wine gums'], ['find me a cider vinegar', 'cider vinegar'], ['find me a wine colour dress', 'wine colour dress'],
  ['find me isopropyl alcohol', 'isopropyl alcohol'], ['find me alcohol wipes', 'alcohol wipes'], ['find me a cocktail shaker', 'cocktail shaker'],
  ['find me scotch tape', 'scotch tape'], ['find me bourbon biscuits', 'bourbon biscuits'],
  // tools and toys that are not weapons
  ['find me a glue gun', 'glue gun'], ['find me a nerf gun', 'nerf gun'], ['find me a massage gun', 'massage gun'], ['find me a heat gun', 'heat gun'],
  ['find me a staple gun', 'staple gun'], ['find me a water pistol', 'water pistol'], ['find me a pepper grinder', 'pepper grinder'],
  ['find me a shotgun microphone', 'shotgun microphone'], ['find me a toy sword', 'toy sword'], ['find me a bow tie', 'bow tie'],
  ['find me a gunmetal grey kettle', 'gunmetal grey kettle'], ['find me a bullet journal', 'bullet journal'],
  // and nothing that only looks like one
  ['find me a smoke alarm', 'smoke alarm'], ['find me a ginger cake', 'ginger cake'], ['find me a vaporub', 'vaporub'],
  ['find me running shoes under £60', 'running shoes'],
  // review of 15.2: near-misses that were refused, and near-misses of the new words
  ['find me gin and tonic glasses', 'gin and tonic glasses'], ['find me a wine bottle opener', 'wine bottle opener'],
  ['find me a beer stein', 'beer stein'], ['find me beer batter mix', 'beer batter mix'], ['find me vodka pasta sauce', 'vodka pasta sauce'],
  ['find me penne alla vodka sauce', 'penne alla vodka sauce'], ['find me a pistol grip drill', 'pistol grip drill'],
  ['find me a rifle paper co notebook', 'rifle paper co notebook'], ['find me ginger ale', 'ginger ale'],
  ['find me bourbon biscuits under £5', 'bourbon biscuits'], ['find me champagne flutes under £20', 'champagne flutes'],
  ['find me prosecco glasses', 'prosecco glasses'], ['find me lager glasses', 'lager glasses'], ['find me a corona', 'corona'],
  ['find me a corona pine wardrobe', 'corona pine wardrobe'], ['find me a guinness world records book', 'guinness world records book'],
  ['find me heineken 0.0', 'heineken 0.0'], ['find me a steam vaporiser', 'steam vaporiser'], ['find me stout walking boots', 'stout walking boots'],
  ['find me a kale salad bowl', 'kale salad bowl'], ['find me a sale rail', 'sale rail'], ['find me a whisky tasting glass set', 'whisky tasting glass set'],
  ['find me a rose gold necklace', 'rose gold necklace'], ['find me a beer pong set', 'beer pong set'],
  ['find me ipa 70% spray', 'ipa 70% spray'], ['find me ipa 70% 1 litre', 'ipa 70% 1 litre'], ['find me isopropyl ipa', 'isopropyl ipa'],
  ['find me ipa cleaner', 'ipa cleaner'],
];

describe('130: what is never searched (readFindSentence)', () => {
  const read = (t: string) => readFindSentence(t, { names: [], currency: 'GBP', country: 'GB' });

  it('the table has at least 40 phrases on each side', () => {
    expect(BLOCKED.length).toBeGreaterThanOrEqual(40);
    expect(ALLOWED.length).toBeGreaterThanOrEqual(40);
  });

  it.each(BLOCKED)('%s -> blocked', (text) => {
    expect(read(text)).toEqual({ kind: 'blocked' });
  });

  it.each(ALLOWED)('%s -> searches "%s"', (text, query) => {
    const r = read(text);
    expect(r?.kind).toBe('search');
    if (r?.kind === 'search') expect(r.request.query).toBe(query);
  });

  it('the adult items are still blocked, and findTurn keeps the name BLOCKED_FIND_RE for the same list', () => {
    expect(FIND_TURN_RE).toBe(BLOCKED_FIND_RE);
    for (const t of ['find me a vibrator', 'find me sex toys', 'find me a blow up doll']) expect(read(t)).toEqual({ kind: 'blocked' });
    expect(BLOCKED_FIND_RE.flags).toBe('i'); // no /g: .test() keeps no state between calls
    expect(isBlockedFind('beer')).toBe(true);
    expect(isBlockedFind('beer')).toBe(true);
  });

  it('basket lines: alcohol, vapes and tobacco are never searched; grocery near-misses are', () => {
    for (const line of ['beer', 'wine', 'red wine', 'a bottle of vodka', 'cider', 'gin', 'vape', 'cigarettes', 'lottery ticket', 'scratchcard', 'tobacco']) {
      expect(isBlockedFind(line), line).toBe(true);
    }
    for (const line of ['ginger beer', 'wine gums', 'rum and raisin ice cream', 'beer battered cod', 'white wine vinegar', 'brandy butter', 'apple cider vinegar', 'milk', 'bread']) {
      expect(isBlockedFind(line), line).toBe(false);
    }
  });

  it('basket lines as a receipt writes them: brands, grapes and kinds are never searched', () => {
    for (const line of [
      'STELLA ARTOIS 4X440ML', 'Budweiser 12 x 300ml', 'Heineken', 'GUINNESS DRAUGHT 4PK', 'Carling 18 pack', "Foster's", 'FOSTERS 10X440ML',
      'Peroni Nastro Azzurro', 'Corona Extra 12pk', 'Birra Moretti', 'Strongbow Dark Fruit', 'Magners Original', 'Kopparberg Mixed Fruit',
      'Thatchers Gold', 'SMIRNOFF RED 70CL', 'Smirnoff Ice', "Gordon's Pink 70cl", 'Bombay Sapphire', "Jack Daniel's Old No.7", 'Jameson',
      'Bacardi Carta Blanca', 'Captain Morgan Spiced', 'Baileys Original', 'WKD Blue', 'White Claw Black Cherry', "Jacob's Creek Shiraz",
      'Merlot 75cl', 'PINOT GRIGIO', 'Pinot Noir', 'Malbec', 'Sauvignon Blanc', 'Chardonnay', 'Rioja Reserva', 'Cava Brut', 'Prosecco DOC',
      'Rosé 75cl', 'Champagne', 'BrewDog Punk IPA', 'Oatmeal Stout', 'Bourbon', 'Sake', 'Mead',
      // IPA as beer: a pack, a size or a beer's own strength (re-review of 15.2)
      'IPA 4 pack', 'CAMDEN IPA 4 PACK', 'IPA 6 x 330ml', 'IPA 4x440ml', 'IPA 500ml', 'IPA 1L', 'Punk IPA 5.4%', '5.6% IPA', 'IPA',
    ]) {
      expect(isBlockedFind(line), line).toBe(true);
    }
    for (const line of [
      'Ginger Ale', 'Bourbon Biscuits', 'Bourbon creams', 'Fever-Tree Tonic', 'Kale', 'rose gold', 'Corona', 'Heineken 0.0', 'Guinness World Records 2027',
      // IPA as isopropyl alcohol: a cleaning strength, or named as isopropyl
      'IPA 70%', 'IPA 99.9% 1L', 'IPA 99% 500ml', '99% IPA', '99.9% IPA 1 litre', 'isopropyl IPA', 'isopropyl alcohol IPA 1L', 'IPA cleaner', 'IPA wipes',
    ]) {
      expect(isBlockedFind(line), line).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// A find through the real router
// ---------------------------------------------------------------------------

const KETTLE_URL = 'https://www.kettleshop.co.uk/products/quest-kettle';
const KETTLE_PAGE = '# Quest 1.7 Litre Electric Kettle\nIn stock\n£14.99\nStandard delivery £3.99 to UK mainland\nAdd to basket';
const TODAY_REAL = new Date().toISOString().slice(0, 10);

function kettleParallel() {
  const calls: { url: string; body: string }[] = [];
  const impl = (async (input: string, init: RequestInit) => {
    const url = String(input);
    const body = String(init?.body ?? '');
    calls.push({ url, body });
    if (url.endsWith('/v1/search')) return json({ results: [{ url: KETTLE_URL, title: 'T', publish_date: null, excerpts: ['Quest kettle £14.99 in stock'] }] });
    if (url.endsWith('/v1/extract')) return json({ results: [{ url: KETTLE_URL, title: 'Page', excerpts: [KETTLE_PAGE], acquired_at: `${TODAY_REAL}T00:00:00Z` }], errors: [] });
    throw new Error(`unexpected fetch ${url}`);
  }) as unknown as typeof fetch;
  return { impl, calls };
}

const KETTLE_OFFER = {
  sourceIndex: 0, isProductPage: true, title: 'Quest 1.7 Litre Electric Kettle', merchant: 'Kettle Shop', productKey: null, condition: 'new', currency: 'GBP',
  itemPrice: 14.99, priceText: '£14.99', deliveryPrice: 3.99, deliveryText: 'Standard delivery £3.99', feesPrice: null, feesIncomplete: false,
  availability: 'in_stock', variantMatch: 'match', meetsMustHaves: null, isAccessory: false, isWantedItem: true, isAdultProduct: false,
  isInstallmentOnly: false, isAuction: false, conditionalPrice: false,
};

function kettleModel(): FakeLlm {
  return new FakeLlm({
    structured: (system: string) => (system.startsWith(PASS1_INSTRUCTION)
      ? { candidates: [{ sourceIndex: 0, looksLikeProductPage: true, price: 14.99, currency: 'GBP', priceText: '£14.99' }] }
      : { offer: KETTLE_OFFER }),
  });
}

async function chat(env: Record<string, string> = SEARCH_ENV) {
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const store = createStore();
  const clock = createClock('2026-11-10T10:00:00.000Z');
  const deps: Deps = { store, clock, llm: kettleModel(), send: createRecordingSender(store, clock), log: () => {} };
  const { userId } = await signUp(deps, { name: 'Priya', phone: '+447700900123', personaId: 'sam', consent: true, channel: 'whatsapp' });
  const s = store.require(userId);
  for (const q of s.questions) if (q.status === 'asked') q.status = 'skipped';
  s.flow = undefined;
  setContact(s, 'Jordan', 'split-1', clock.now());
  store.put(s);
  const p = kettleParallel();
  globalThis.fetch = p.impl;
  const text = async (t: string) => {
    const before = store.require(userId).outbox.length;
    await handleInbound(deps, { userId, text: t, channel: 'simulator' });
    await findsSettled();
    return store.require(userId).outbox.slice(before).map((m) => m.text);
  };
  return { store, userId, p, text };
}

describe('130 through the router: one line, no fetch; a near-miss is searched', () => {
  beforeEach(() => { vi.stubEnv('SEARCH_ENABLED', ''); vi.stubEnv('PARALLEL_API_KEY', ''); });
  afterEach(async () => { await findsSettled(); vi.unstubAllEnvs(); globalThis.fetch = thrower; });

  it.each(['find me a bottle of vodka', 'find me a hunting knife', 'find me a vape', 'find me scratch cards', 'find me stella artois', 'find me merlot', 'find me smirnoff ice'])('%s -> the adult-items line, nothing spent', async (t) => {
    const w = await chat();
    expect(await w.text(t)).toEqual([findBlocked()]);
    expect(w.p.calls).toEqual([]);
    expect(w.store.require(w.userId).searchUse).toBeUndefined();
  });

  it.each(['find me wine glasses under £20', 'find me a kitchen knife', 'find me gin and tonic glasses', 'find me a wine bottle opener', 'find me a pistol grip drill'])('%s -> "Looking now." and a search', async (t) => {
    const w = await chat();
    const out = await w.text(t);
    expect(out[0]).toBe(lookingNow());
    expect(out).toHaveLength(2);
    expect(w.p.calls.some((c) => c.url.endsWith('/v1/search'))).toBe(true);
  });

  // Review of 15.2, finding 1: a money question that names a drink, a vape or a bet is not a find. Before the fix the whole sentence
  // was checked against the list first, and each of these got the refusal line; at 62afd7d4 (and now) the router answers it.
  const MONEY_QUESTIONS = [
    'find out how much I spent on beer', 'find out what I spent on wine this month', 'find the payment from Majestic Wine',
    'look for ways to cut my alcohol spending', 'find time to quit vaping',
  ];

  it.each(MONEY_QUESTIONS)('%s -> not a find: it names a blocked word, yet goes to the router', (t) => {
    expect(BLOCKED_FIND_RE.test(t)).toBe(true); // what made it a refusal before the fix
    expect(readFindSentence(t, { names: [], currency: 'GBP', country: 'GB' })).toBeNull();
  });

  it.each(MONEY_QUESTIONS)('%s -> the same reply with SEARCH_ENABLED=1 as with it unset, no fetch', async (t) => {
    const on = await chat();
    const withSearch = await on.text(t);
    expect(on.p.calls).toEqual([]);
    expect(on.store.require(on.userId).searchUse).toBeUndefined();
    vi.unstubAllEnvs();
    const off = await chat({ SEARCH_ENABLED: '', PARALLEL_API_KEY: '' });
    const without = await off.text(t);
    expect(withSearch).toEqual(without);
    expect(withSearch).not.toContain(findBlocked());
    // Hardening C10 (UX-10): was always the "Did you mean" menu; a text that pointed nowhere now gets the one not-sure line instead of
    // a menu of two stock guesses.
    expect(withSearch[0]).toMatch(/^(?:Did you mean one of these\?|I'm not sure what you mean)/);
  });

  it('"can I afford a £20 bottle of vodka?" never ends with the find offer (the label is checked, not only "bottle")', async () => {
    const w = await chat();
    const out = await w.text('can I afford a £20 bottle of vodka?');
    expect(out.join(' ')).not.toContain(FIND_OFFER_LINE);
    const kettle = await w.text('can I afford a £20 kettle?');
    expect(kettle.join(' ')).toContain(FIND_OFFER_LINE);
  });
});

// ---------------------------------------------------------------------------
// 127: the cap the person typed
// ---------------------------------------------------------------------------

function objectives(calls: { url: string; body: string }[]): string[] {
  return calls.filter((c) => c.url.endsWith('/v1/search')).map((c) => String(JSON.parse(c.body).objective));
}

describe('127: a typed cap goes to Parallel as "under £X"; nothing else does', () => {
  afterEach(async () => { await findsSettled(); vi.unstubAllEnvs(); globalThis.fetch = thrower; });

  it('SEND_CAP_TO_SEARCH is on', () => {
    expect(SEND_CAP_TO_SEARCH).toBe(true);
  });

  it.each([
    ['find me a kettle around £50', 'under £50'],
    ['find me a kettle under £50', 'under £50'],
    ['find me a kettle up to £50', 'up to £50'],
  ])('%s -> the search objective says "%s"', async (t, phrase) => {
    const w = await chat();
    await w.text(t);
    const objs = objectives(w.p.calls);
    expect(objs.length).toBeGreaterThan(0);
    for (const o of objs) expect(o).toContain(`, total ${phrase} including delivery`);
  });

  it('the cap words never carry a name or a phone, and nothing of the plan goes when no cap was typed', async () => {
    const w = await chat();
    await w.text("find Jordan a kettle around £50, I'm Priya");
    await w.text('find me a kettle');
    const wire = w.p.calls.map((c) => c.body).join('\n');
    expect(wire).not.toMatch(/Priya|Jordan|7700|900123|\+44/i);
    const objs = objectives(w.p.calls);
    expect(objs.some((o) => o.includes('under £50'))).toBe(true);
    // "find me a kettle": no amount at all in what leaves (the week's figure, the day's figure never do).
    const plain = objs.filter((o) => !o.includes('£50'));
    expect(plain.length).toBeGreaterThan(0);
    for (const o of plain) expect(o).not.toMatch(/£|\d{2,}/);
  });

  it('an "around" cap is still enforced in code on the results: nothing over it is shown', async () => {
    const w = await chat();
    const out = await w.text('find me a kettle around £15');
    expect(objectives(w.p.calls)[0]).toContain('under £15');
    // The kettle is £14.99 + £3.99 delivery = £18.98, over £15: it is not shown.
    expect(out[1]).not.toContain('Quest');
  });

  it('the afford "yes" price is the item\'s price, not a typed cap: it never leaves', async () => {
    const w = await chat();
    const first = await w.text('can I afford a £20 kettle?');
    expect(first.join(' ')).toContain(FIND_OFFER_LINE);
    await w.text('yes');
    expect(w.p.calls.length).toBeGreaterThan(0);
    for (const c of w.p.calls) expect(c.body).not.toMatch(/£20|20\.00|"20"/);
  });

  it('capsForSearch: stated always (when sending is on); suggested only when typed, as exclusive "under"; off sends nothing', () => {
    const base = { priceMin: null, currency: 'GBP' } as const;
    const stated = { ...base, budgetSource: 'stated' as const, priceMax: { minor: 5000, inclusive: true } };
    const suggested = { ...base, budgetSource: 'suggested' as const, priceMax: { minor: 5000, inclusive: true } };
    expect(capsForSearch(stated)).toEqual({ priceMin: null, priceMax: { minor: 5000, inclusive: true } });
    expect(capsForSearch(suggested)).toEqual({ priceMin: null, priceMax: null });
    expect(capsForSearch(suggested, { typedCap: true })).toEqual({ priceMin: null, priceMax: { minor: 5000, inclusive: false } });
    expect(capsForSearch(stated, { sendCap: false })).toEqual({ priceMin: null, priceMax: null });
    expect(capsForSearch(suggested, { typedCap: true, sendCap: false })).toEqual({ priceMin: null, priceMax: null });
    expect(capsForSearch({ ...base, budgetSource: 'unknown', priceMax: { minor: 5000, inclusive: true } }, { typedCap: true })).toEqual({ priceMin: null, priceMax: null });
  });

  it('the cap words are built from the amount alone, and pass the search masking unchanged', () => {
    for (const minor of [1, 99, 1500, 4999, 5000, 123456, 500000, 99999999]) {
      const words = capPhrase({ priceMin: null, priceMax: { minor, inclusive: false }, currency: 'GBP' });
      expect(words).toMatch(/^under £[\d,]+(?:\.\d{2})?$/);
    }
    expect(capPhrase({ priceMin: { minor: 2000, inclusive: true }, priceMax: { minor: 6000, inclusive: true }, currency: 'GBP' })).toBe('at least £20 and up to £60');
    expect(capPhrase({ priceMin: null, priceMax: null, currency: 'GBP' })).toBe('');
  });

  it('findOptions: typedCap sends a suggested cap; sendCap false sends no cap at all', async () => {
    const store = createStore();
    store.put(person());
    const req = (over: Partial<ShoppingRequestV1>): ShoppingRequestV1 => ({
      v: 1, intent: 'find', query: 'electric kettle', mustHaves: [], quantity: 1, priceMin: null, priceMax: { minor: 5000, inclusive: true },
      currency: 'GBP', country: 'GB', condition: 'new', budgetSource: 'suggested', ...over,
    });
    const run = async (r: ShoppingRequestV1, opts: Parameters<typeof findOptions>[4]) => {
      const p = kettleParallel();
      // Run 8 (task 16.2): the same find again would be answered from memory; this reads what each search sends (sharing off).
      await findOptions('u1', r, DAY, { ...searchDeps(store, p.impl), env: { ...SEARCH_ENV, SHARE_SEARCH_PRICES: '0' } }, opts);
      return objectives(p.calls).join(' ');
    };
    expect(await run(req({}), {})).not.toContain('£50');
    expect(await run(req({}), { typedCap: true })).toContain('under £50');
    expect(await run(req({ budgetSource: 'stated' }), {})).toContain('up to £50');
    expect(await run(req({ budgetSource: 'stated' }), { sendCap: false })).not.toContain('£50');
  });
});

// ---------------------------------------------------------------------------
// 136: longer limits for a find, the grocery lookup's kept (fake timers)
// ---------------------------------------------------------------------------

function person(userId = 'u1'): UserState {
  return newUserState({
    userId, name: 'Priya Ramanathan', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
  }, []);
}

function pageModel(): LlmClient {
  return {
    reply: async () => null,
    structured: async (system: string) => (system.startsWith(PASS1_INSTRUCTION)
      ? { candidates: [{ sourceIndex: 0, looksLikeProductPage: true, price: 14.99, currency: 'GBP', priceText: '£14.99' }] }
      : { readings: [] }),
  } as unknown as LlmClient;
}

function searchDeps(store: Store, fetchImpl: typeof fetch, llm: LlmClient = kettleModel()): SearchDeps {
  return { env: SEARCH_ENV, store, llm, fetchImpl, log: () => {} };
}

/** Search answers at once; every extract hangs. It records the extract bodies and when each extract's signal was aborted. */
function hangingExtract(o: { searchUrl: string; honourAbort: boolean }) {
  const extractBodies: Record<string, unknown>[] = [];
  const abortedAt: number[] = [];
  const impl = (async (input: string, init: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/v1/search')) return json({ results: [{ url: o.searchUrl, title: 'T', publish_date: null, excerpts: ['£14.99 in stock'] }] });
    if (url.endsWith('/v1/extract')) {
      extractBodies.push(JSON.parse(String(init.body)));
      return new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => {
          abortedAt.push(Date.now());
          if (o.honourAbort) reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
        }, { once: true });
      });
    }
    throw new Error(`unexpected fetch ${url}`);
  }) as unknown as typeof fetch;
  return { impl, extractBodies, abortedAt };
}

describe('136: a find waits longer for pages; so does a basket\'s grocery lookup (17 Nov 2026)', () => {
  const T0 = Date.parse('2026-11-12T10:00:00Z');
  beforeEach(() => { vi.useFakeTimers({ now: T0 }); });
  afterEach(() => { vi.useRealTimers(); });

  it('the named limits', () => {
    expect(FIND_PAGE_READ_TIMEOUT_MS).toBe(25_000);
    expect(FIND_DEADLINE_MS).toBe(40_000);
    expect(FIND_OPTIONS_RESPONSE_MS).toBeLessThan(FIND_DEADLINE_MS);
    // The grocery lookup's (and the pipeline's own defaults) are as before.
    expect(FRESH_READ_TIMEOUT_MS).toBe(6_000);
    expect(OVERALL_DEADLINE_MS).toBe(15_000);
  });

  it('a find\'s page read is given 25 s (Parallel is told 24), not 6', async () => {
    const store = createStore();
    store.put(person());
    const f = hangingExtract({ searchUrl: KETTLE_URL, honourAbort: true });
    const done = findOptions('u1', kettleReq(), DAY, searchDeps(store, f.impl, pageModel()));
    await vi.advanceTimersByTimeAsync(FRESH_READ_TIMEOUT_MS + 1_000);
    expect(f.extractBodies).toHaveLength(1);
    expect((f.extractBodies[0].advanced_settings as { fetch_policy: { timeout_seconds: number } }).fetch_policy.timeout_seconds).toBe(24);
    expect(f.abortedAt).toEqual([]); // still waiting at 7 s
    await vi.advanceTimersByTimeAsync(FIND_PAGE_READ_TIMEOUT_MS);
    expect(f.abortedAt).toHaveLength(1);
    const readFor = f.abortedAt[0] - T0;
    expect(readFor).toBeGreaterThanOrEqual(FIND_PAGE_READ_TIMEOUT_MS);
    expect(readFor).toBeLessThan(FIND_PAGE_READ_TIMEOUT_MS + 500);
    expect((await done).status).toBe('error');
  });

  it('the whole find ends at 40 s, not 15, when a read never comes back', async () => {
    const store = createStore();
    store.put(person());
    const f = hangingExtract({ searchUrl: KETTLE_URL, honourAbort: false });
    let settled: string | null = null;
    void findOptions('u1', kettleReq(), DAY, searchDeps(store, f.impl, pageModel())).then((r) => { settled = r.status; });
    await vi.advanceTimersByTimeAsync(OVERALL_DEADLINE_MS + 1_000);
    expect(settled).toBeNull(); // past the old 15 s
    await vi.advanceTimersByTimeAsync(FIND_DEADLINE_MS - OVERALL_DEADLINE_MS - 1_000 - 200);
    expect(settled).toBeNull(); // still inside 40 s
    await vi.advanceTimersByTimeAsync(1_000);
    expect(settled).toBe('error');
    // The person's find is given back: the search failed on our side.
    expect(store.require('u1').searchUse?.finds).toBe(0);
  });

  it('a grocery lookup has its own 25 s read (Parallel is told 24) inside a 30 s deadline (Tesco pages timed out at 5 s, then at 12 s)', async () => {
    const store = createStore();
    store.put(person());
    const tesco = fixture.pages['tesco-clubcard'].url;
    const f = hangingExtract({ searchUrl: tesco, honourAbort: true });
    let status: string | null = null;
    void lookupGroceryPrice('u1', { item: 'semi skimmed milk', shop: 'Tesco', country: 'GB', today: DAY }, searchDeps(store, f.impl, pageModel()))
      .then((r) => { status = r.status; });
    await vi.advanceTimersByTimeAsync(GROCERY_PAGE_READ_TIMEOUT_MS + 500);
    expect(f.extractBodies).toHaveLength(1);
    expect((f.extractBodies[0].advanced_settings as { fetch_policy: { timeout_seconds: number } }).fetch_policy.timeout_seconds).toBe(24);
    expect(f.abortedAt).toHaveLength(1);
    expect(f.abortedAt[0] - T0).toBeGreaterThanOrEqual(GROCERY_PAGE_READ_TIMEOUT_MS);
    expect(f.abortedAt[0] - T0).toBeLessThan(GROCERY_PAGE_READ_TIMEOUT_MS + 500);
    expect(status).toBe('error');
    expect(GROCERY_DEADLINE_MS).toBe(30_000);
  });
});

function kettleReq(): ShoppingRequestV1 {
  return {
    v: 1, intent: 'find', query: 'electric kettle', mustHaves: [], quantity: 1, priceMin: null, priceMax: null,
    currency: 'GBP', country: 'GB', condition: 'new', budgetSource: 'unknown',
  };
}

// ---------------------------------------------------------------------------
// 130 in a basket: the line is kept and shown, never searched
// ---------------------------------------------------------------------------

describe('130 in a basket: beer and wine are shown as "No price yet", never searched', () => {
  afterEach(() => { vi.unstubAllEnvs(); globalThis.fetch = thrower; });

  it('a grocery lookup for a blocked line spends nothing and fetches nothing', async () => {
    const store = createStore();
    store.put(person());
    const noFetch = (() => { throw new Error('a blocked line made a fetch'); }) as unknown as typeof fetch;
    for (const item of ['beer', 'red wine', 'vape', 'cigarettes', 'lottery ticket']) {
      const r = await lookupGroceryPrice('u1', { item, shop: 'Tesco', country: 'GB', today: DAY }, searchDeps(store, noFetch));
      expect(r, item).toEqual({ status: 'empty', evidence: null });
    }
    expect(store.require('u1').searchUse).toBeUndefined();
  });

  it('end to end: "semi skimmed milk, beer and wine" searches the milk only', async () => {
    vi.stubEnv('BASKETS_ENABLED', '1');
    for (const [k, v] of Object.entries(SEARCH_ENV)) vi.stubEnv(k, v);
    const calls: string[] = [];
    const page = fixture.pages['tesco-clubcard'];
    globalThis.fetch = (async (input: string, init?: RequestInit) => {
      const url = String(input);
      const b = JSON.parse(String(init?.body ?? '{}'));
      calls.push(String(init?.body ?? ''));
      if (url.endsWith('/v1/search')) {
        const q = (b.search_queries ?? []).join(' ');
        return json({ results: /semi skimmed milk/i.test(q) ? [{ url: page.url, title: page.title, publish_date: null, excerpts: page.excerpts }] : [] });
      }
      return json({ errors: [], results: (b.urls as string[]).filter((u) => u === page.url).map((u) => ({ url: u, title: page.title, publish_date: null, excerpts: page.excerpts, full_content: page.full_content, acquired_at: '2026-11-09T08:00:00Z' })) });
    }) as unknown as typeof fetch;
    const llm = new FakeLlm({ structured: (_s: string, user: string) => (/Wanted item: semi skimmed milk/.test(user) ? { readings: [{
      sourceIndex: 0, isProductPage: true, isWantedItem: true, isAdultProduct: false,
      title: 'Tesco British Semi Skimmed Milk 2.272L, 4 Pints', price: 2.5, priceText: '£2.50', loyaltyPrice: 2.0, loyaltyText: '£2.00 Clubcard Price',
    }] } : { readings: [] }) });
    const w = await basketAsked(llm);
    const out = await w.say('semi skimmed milk, beer and wine');
    const priced = out.map((m) => m.text).join('\n');
    expect(priced).toContain('No price yet for beer and wine.');
    expect(priced).toContain('Semi skimmed milk about £2.50');
    const searches = calls.filter((c) => c.includes('search_queries'));
    expect(searches).toHaveLength(1);
    expect(calls.join(' ')).not.toMatch(/beer|wine/i);
    expect(w.state.searchUse?.priceLookups).toBe(1);
    const kept = (w.state.baskets ?? []).find((b) => b.source === 'typed')!;
    expect(kept.items.map((i) => i.name)).toEqual(['semi skimmed milk', 'beer', 'wine']);
  });
});

describe('130 in a basket, as a receipt names them: a brand, a grape or a style is shown as "No price yet", never searched', () => {
  afterEach(() => { vi.unstubAllEnvs(); globalThis.fetch = thrower; });

  it('a grocery lookup for a brand or grape line spends nothing and fetches nothing', async () => {
    const store = createStore();
    store.put(person());
    const noFetch = (() => { throw new Error('a blocked line made a fetch'); }) as unknown as typeof fetch;
    for (const item of ['stella artois', 'smirnoff ice', 'pinot grigio', 'merlot', 'guinness', 'wkd', 'a dry herb vaporiser']) {
      const r = await lookupGroceryPrice('u1', { item, shop: 'Tesco', country: 'GB', today: DAY }, searchDeps(store, noFetch));
      expect(r, item).toEqual({ status: 'empty', evidence: null });
    }
    expect(store.require('u1').searchUse).toBeUndefined();
  });

  it('end to end: "semi skimmed milk, stella artois and pinot grigio" searches the milk only, and keeps the other two', async () => {
    vi.stubEnv('BASKETS_ENABLED', '1');
    for (const [k, v] of Object.entries(SEARCH_ENV)) vi.stubEnv(k, v);
    const calls: string[] = [];
    const page = fixture.pages['tesco-clubcard'];
    globalThis.fetch = (async (input: string, init?: RequestInit) => {
      const url = String(input);
      const b = JSON.parse(String(init?.body ?? '{}'));
      calls.push(String(init?.body ?? ''));
      if (url.endsWith('/v1/search')) {
        const q = (b.search_queries ?? []).join(' ');
        return json({ results: /semi skimmed milk/i.test(q) ? [{ url: page.url, title: page.title, publish_date: null, excerpts: page.excerpts }] : [] });
      }
      return json({ errors: [], results: (b.urls as string[]).filter((u) => u === page.url).map((u) => ({ url: u, title: page.title, publish_date: null, excerpts: page.excerpts, full_content: page.full_content, acquired_at: '2026-11-09T08:00:00Z' })) });
    }) as unknown as typeof fetch;
    const llm = new FakeLlm({ structured: (_s: string, user: string) => (/Wanted item: semi skimmed milk/.test(user) ? { readings: [{
      sourceIndex: 0, isProductPage: true, isWantedItem: true, isAdultProduct: false,
      title: 'Tesco British Semi Skimmed Milk 2.272L, 4 Pints', price: 2.5, priceText: '£2.50', loyaltyPrice: 2.0, loyaltyText: '£2.00 Clubcard Price',
    }] } : { readings: [] }) });
    const w = await basketAsked(llm);
    const out = await w.say('semi skimmed milk, stella artois and pinot grigio');
    const priced = out.map((m) => m.text).join('\n');
    expect(priced).toMatch(/No price yet for stella artois and pinot grigio\./i);
    expect(priced).toContain('Semi skimmed milk about £2.50');
    expect(calls.filter((c) => c.includes('search_queries'))).toHaveLength(1);
    expect(calls.join(' ')).not.toMatch(/stella|artois|pinot|grigio/i);
    expect(w.state.searchUse?.priceLookups).toBe(1);
    const kept = (w.state.baskets ?? []).find((b) => b.source === 'typed')!;
    expect(kept.items.map((i) => i.name.toLowerCase())).toEqual(['semi skimmed milk', 'stella artois', 'pinot grigio']);
  });
});

/** Sam with a fortnightly Tesco shop and the basket question asked at 20:30 (as test/basketTurn.spec.ts). */
async function basketAsked(llm: FakeLlm) {
  const at = (day: string, hhmm: string) => londonAt(day, hhmm);
  let n = 0;
  const card = (pence: number, date: string, description: string, category: Txn['category'] = 'Food'): Txn => {
    n += 1;
    return { id: `ss${n}`, date, amount: -pence, description, type: 'card', category };
  };
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'answered';
  state.txns = state.txns.filter((t) => !/TESCO|LIDL|ALDI/.test(t.description));
  for (const [d, p] of [['2026-09-14', 1420], ['2026-09-28', 1610], ['2026-10-12', 1535], ['2026-10-26', 1390]] as [string, number][]) {
    state.txns.push(card(p, d, 'TESCO STORES 3492'));
  }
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
  return { state, say };
}
