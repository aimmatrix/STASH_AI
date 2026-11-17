// Run 9, task 23.2 (question 190): affiliate links on search results, AFFILIATE_ENABLED=1 with SKIMLINKS_ID. End to end through the
// real router with Parallel faked at fetch and the model faked (as test/findTurn.spec.ts does), plus the pure helpers. No network.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { buildChatContext, refresh } from '../src/brain/context';
import { findsSettled, resultLinks, resultText } from '../src/brain/findTurn';
import { createClock } from '../src/clock';
import { PASS1_INSTRUCTION } from '../src/search/pipeline';
import { AFFILIATE_DISCLOSURE, affiliateOn, isAmazonHost, wrapFindReply, wrapLink } from '../src/search/affiliate';
import { compareOffers, rankOffers } from '../src/search/offers';
import { createStore, type JsonStore } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import type { ShoppingOfferV1, ShoppingRequestV1 } from '../src/search/contract';
import type { FindResult } from '../src/search/service';
import type { Deps, OutboundKind, SendOptions, UserState } from '../src/types';

const ID = 'TESTSKIM123X456';
const ON = { AFFILIATE_ENABLED: '1', SKIMLINKS_ID: ID };
const PHONE = '+447700900123';
const START = '2026-11-10T10:00:00.000Z';
const TODAY_REAL = new Date().toISOString().slice(0, 10);

const KETTLE_URL = 'https://www.kettleshop.co.uk/products/quest-kettle';
const AMAZON_URL = 'https://www.amazon.co.uk/dp/B000KETTLE';
const KETTLE_PAGE = '# Quest 1.7 Litre Electric Kettle\nIn stock\n£14.99\nStandard delivery £3.99 to UK mainland\nAdd to basket';
// The live search never returns Amazon pages (search/parallel.ts), so the chat fixture's second shop is an ordinary one; Amazon is
// covered on the reply itself below (wrapFindReply over resultText).
const SWAN_URL = 'https://www.homeware.co.uk/p/swan-kettle';
const SWAN_PAGE = '# Swan 1.7L Kettle\nIn stock\nNow £19.49\nFree delivery\nAdd to basket';
const PAGES: Record<string, string> = { [KETTLE_URL]: KETTLE_PAGE, [SWAN_URL]: SWAN_PAGE };
const OFFERS = [
  { url: KETTLE_URL, title: 'Quest 1.7 Litre Electric Kettle', merchant: 'Kettle Shop', itemPrice: 14.99, priceText: '£14.99', deliveryPrice: 3.99, deliveryText: 'Standard delivery £3.99' },
  { url: SWAN_URL, title: 'Swan 1.7L Kettle', merchant: 'Homeware', itemPrice: 19.49, priceText: 'Now £19.49', deliveryPrice: 0, deliveryText: 'Free delivery' },
];

const wrapped = (u: string) => `https://go.skimresources.com/?id=${ID}&url=${encodeURIComponent(u)}`;

function json(body: unknown, status = 200): Response {
  return { ok: status < 400, status, statusText: String(status), json: async () => body } as unknown as Response;
}

function fakeParallel(): typeof fetch {
  return (async (input: string, init: RequestInit) => {
    const url = String(input);
    const body = JSON.parse(String(init.body ?? '{}'));
    if (url.endsWith('/v1/search')) {
      return json({ results: [
        { url: KETTLE_URL, title: 'T', publish_date: null, excerpts: ['Quest 1.7 Litre Electric Kettle now £14.99 in stock'] },
        { url: SWAN_URL, title: 'T', publish_date: null, excerpts: ['Swan 1.7L kettle, Now £19.49, free delivery'] },
      ] });
    }
    if (url.endsWith('/v1/extract')) {
      const target = body.urls[0] as string;
      return json({ results: [{ url: target, title: 'Page', excerpts: [PAGES[target]], acquired_at: `${TODAY_REAL}T00:00:00Z` }], errors: [] });
    }
    throw new Error(`unexpected fetch ${url}`);
  }) as unknown as typeof fetch;
}

function fakeModel(): FakeLlm {
  return new FakeLlm({
    structured: (system: string, user: string) => {
      if (system.startsWith(PASS1_INSTRUCTION)) {
        return { candidates: OFFERS.map((o, i) => ({ sourceIndex: i, looksLikeProductPage: true, price: o.itemPrice, currency: 'GBP', priceText: o.priceText })) };
      }
      const idx = Number(/\[SOURCE (\d+)\]/.exec(user)?.[1] ?? 0);
      const o = OFFERS[idx];
      return { offer: {
        sourceIndex: idx, isProductPage: true, title: o.title, merchant: o.merchant, productKey: null, condition: 'new', currency: 'GBP',
        itemPrice: o.itemPrice, priceText: o.priceText, deliveryPrice: o.deliveryPrice, deliveryText: o.deliveryText, feesPrice: null,
        feesIncomplete: false, availability: 'in_stock', variantMatch: 'match', meetsMustHaves: null, isAccessory: false, isWantedItem: true,
        isAdultProduct: false, isInstallmentOnly: false, isAuction: false, conditionalPrice: false,
      } };
    },
  });
}

const thrower = globalThis.fetch;
const ALL_KEYS = ['SEARCH_ENABLED', 'PARALLEL_API_KEY', 'AFFILIATE_ENABLED', 'SKIMLINKS_ID', 'SHARE_SEARCH_PRICES'];

beforeEach(() => { for (const k of ALL_KEYS) vi.stubEnv(k, ''); });
afterEach(async () => {
  await findsSettled();
  vi.unstubAllEnvs();
  globalThis.fetch = thrower;
});

function useEnv(env: Record<string, string>): void {
  for (const [k, v] of Object.entries({ SEARCH_ENABLED: '1', PARALLEL_API_KEY: 'test-parallel-key', ...env })) vi.stubEnv(k, v);
}

interface World {
  deps: Deps;
  store: JsonStore;
  clock: ReturnType<typeof createClock>;
  userId: string;
  llm: FakeLlm;
  logs: string[];
  /** Every text as SENT (what the person gets). */
  sent: string[];
  state: () => UserState;
  /** The texts the thread recorded for this turn. */
  text: (t: string) => Promise<string[]>;
}

async function world(): Promise<World> {
  const store = createStore();
  const clock = createClock(START);
  const llm = fakeModel();
  const logs: string[] = [];
  const sent: string[] = [];
  const rec = createRecordingSender(store, clock);
  const send = async (userId: string, kind: OutboundKind, text: string, opts?: SendOptions) => { const m = await rec(userId, kind, text, opts); sent.push(m.text); return m; };
  const deps: Deps = { store, clock, llm, send, log: (l) => logs.push(l), baseUrl: 'https://demo.stashai.co.uk' };
  const { userId } = await signUp(deps, { name: 'Sam', phone: PHONE, personaId: 'sam', consent: true, channel: 'whatsapp' });
  const s = store.require(userId);
  for (const q of s.questions) if (q.status === 'asked') q.status = 'skipped';
  s.flow = undefined;
  store.put(s);
  globalThis.fetch = fakeParallel();
  return {
    deps, store, clock, userId, llm, logs, sent,
    state: () => store.require(userId),
    text: async (t) => {
      const before = store.require(userId).outbox.length;
      await handleInbound(deps, { userId, text: t, channel: 'simulator' });
      await findsSettled();
      return store.require(userId).outbox.slice(before).map((m) => m.text);
    },
  };
}

const lastSent = (w: World) => w.sent[w.sent.length - 1];

// ---------------------------------------------------------------------------
// The pure helpers
// ---------------------------------------------------------------------------

describe('wrapLink: Skimlinks for every shop except Amazon', () => {
  it('wraps a non-Amazon product link in the app\'s Skimlinks redirect', () => {
    expect(wrapLink(KETTLE_URL, ON)).toBe(wrapped(KETTLE_URL));
    expect(wrapLink('http://shop.example.co.uk/p/1', ON)).toBe(wrapped('http://shop.example.co.uk/p/1'));
  });

  it('never wraps or tags Amazon, in any form', () => {
    for (const u of [AMAZON_URL, 'https://amazon.com/dp/X', 'https://smile.amazon.de/dp/X', 'https://www.amazon.com.tr/x', 'https://amzn.to/abc',
      'https://amzn.eu/d/abc', 'https://a.co/d/abc', 'https://WWW.AMAZON.CO.UK/dp/X', 'https://m.media-amazon.com/x']) {
      expect(wrapLink(u, ON), u).toBeNull();
    }
    expect(isAmazonHost('www.amazon.co.uk')).toBe(true);
    expect(isAmazonHost('amazonbasics-review.example.com')).toBe(false);
    expect(isAmazonHost('kettleshop.co.uk')).toBe(false);
  });

  it('off when the switch is not exactly 1, or no plain ID is set', () => {
    for (const v of ['', '0', 'true', 'yes', ' 1', '1 ', 'on']) expect(wrapLink(KETTLE_URL, { ...ON, AFFILIATE_ENABLED: v }), v).toBeNull();
    for (const id of ['', '   ', 'abc&url=x', 'a b']) expect(wrapLink(KETTLE_URL, { ...ON, SKIMLINKS_ID: id }), id).toBeNull();
    expect(wrapLink(KETTLE_URL, { AFFILIATE_ENABLED: '1' })).toBeNull();
    expect(affiliateOn({ SKIMLINKS_ID: ID })).toBe(false);
    expect(affiliateOn(ON)).toBe(true);
  });

  it('only http(s); never Stash\'s own pages or an existing redirect', () => {
    expect(wrapLink('mailto:a@b.com', ON)).toBeNull();
    expect(wrapLink('not a url', ON)).toBeNull();
    expect(wrapLink('https://stashai.co.uk/s/abc', ON)).toBeNull();
    expect(wrapLink('https://demo.stashai.co.uk/split/abc', ON)).toBeNull();
    expect(wrapLink('https://my-demo.up.railway.app/split/abc', ON, 'https://my-demo.up.railway.app')).toBeNull();
    expect(wrapLink(wrapped(KETTLE_URL), ON)).toBeNull();
  });
});

describe('wrapFindReply: only the reply\'s own product links', () => {
  const SPLIT = 'https://my-demo.up.railway.app/split/tok123';
  const BANK = 'https://auth.truelayer.com/?response_type=code&client_id=x';
  const text = ['Here is one I found:', `Quest Kettle: £14.99 at Kettle Shop, plus delivery (seen 10 Nov) ${KETTLE_URL}`, `Pay here ${SPLIT}`, `Link ${BANK}`].join('\n');

  it('split pages and bank links are left exactly as they are, even when passed in as links', () => {
    const w = wrapFindReply(text, [KETTLE_URL, SPLIT, BANK], { env: ON, baseUrl: 'https://my-demo.up.railway.app', disclosedToday: true });
    expect(w.sent).toContain(wrapped(KETTLE_URL));
    expect(w.sent).toContain(`Pay here ${SPLIT}`);
    // The bank link is not one of Stash's hosts, so it is only safe because it is not a find option line: pass it NOT as a link.
    const w2 = wrapFindReply(text, [KETTLE_URL], { env: ON, disclosedToday: true });
    expect(w2.sent).toContain(`Link ${BANK}`);
    expect(w2.sent).toContain(`Pay here ${SPLIT}`);
    expect(w2.kept).toBe(text);
  });

  it('the switch off: the text unchanged, nothing wrapped, no disclosure', () => {
    for (const env of [{}, { SKIMLINKS_ID: ID }, { AFFILIATE_ENABLED: '1' }, { ...ON, AFFILIATE_ENABLED: 'true' }]) {
      expect(wrapFindReply(text, [KETTLE_URL], { env, disclosedToday: false })).toEqual({ sent: text, kept: text, wrapped: false, disclosed: false });
    }
  });

  it('the disclosure ends the reply only when not yet given today, and only when a link was wrapped', () => {
    const first = wrapFindReply(text, [KETTLE_URL], { env: ON, disclosedToday: false });
    expect(first.sent.endsWith(`\n${AFFILIATE_DISCLOSURE}`)).toBe(true);
    expect(first.disclosed).toBe(true);
    const later = wrapFindReply(text, [KETTLE_URL], { env: ON, disclosedToday: true });
    expect(later.sent).not.toContain(AFFILIATE_DISCLOSURE);
    const amazonOnly = `Here is one I found:\nSwan: £19.49 at Amazon, free delivery (seen 10 Nov) ${AMAZON_URL}`;
    expect(wrapFindReply(amazonOnly, [AMAZON_URL], { env: ON, disclosedToday: false })).toEqual({ sent: amazonOnly, kept: amazonOnly, wrapped: false, disclosed: false });
  });
});

// ---------------------------------------------------------------------------
// Order, price and selection never depend on it
// ---------------------------------------------------------------------------

function offer(over: Partial<ShoppingOfferV1>): ShoppingOfferV1 {
  return {
    id: '', provider: 'parallel', url: KETTLE_URL, merchant: 'Kettle Shop', title: 'Quest Kettle', condition: 'new', quantity: 1, currency: 'GBP',
    itemPriceMinor: 1499, deliveryMinor: 399, feesMinor: 0, totalMinor: 1898, totalComplete: true, availability: 'in_stock', whyItFits: '',
    evidence: { priceText: '£14.99', sourceObservedAt: null, retrievedAt: `${TODAY_REAL}T00:00:00Z` },
    verification: 'price_found', affiliateUrl: null, ...over,
  } as ShoppingOfferV1;
}

describe('order, price and which options show are identical with and without the switch', () => {
  const request = { query: 'kettle', currency: 'GBP', country: 'GB', quantity: 1, priceMax: null, priceMin: null, budgetSource: 'unknown', mustHaves: [] } as unknown as ShoppingRequestV1;
  const offers = rankOffers([
    offer({ url: 'https://www.b-shop.co.uk/p/kettle', merchant: 'B Shop', title: 'Swan Kettle', itemPriceMinor: 1949, totalMinor: 1949, deliveryMinor: 0, evidence: { priceText: '£19.49', sourceObservedAt: null, retrievedAt: `${TODAY_REAL}T00:00:00Z` } }),
    offer({}),
    offer({ url: AMAZON_URL, merchant: 'Amazon', title: 'Russell Kettle', itemPriceMinor: 2500, totalMinor: 2500, deliveryMinor: 0, evidence: { priceText: '£25.00', sourceObservedAt: null, retrievedAt: `${TODAY_REAL}T00:00:00Z` } }),
  ]);
  const result = { status: 'ok', offers, unconfirmedDelivery: [] } as unknown as FindResult;

  it('the reply with links put back is the reply with the switch off, line for line, plus only the disclosure', () => {
    const off = resultText(result, request, 10_000);
    const w = wrapFindReply(off, resultLinks(result, request), { env: ON, disclosedToday: false });
    expect(w.wrapped).toBe(true);
    const unwrapped = w.sent.replace(/https:\/\/go\.skimresources\.com\/\?id=[^&]+&url=(\S+)/g, (_m, u: string) => decodeURIComponent(u));
    expect(unwrapped).toBe(`${off}\n${AFFILIATE_DISCLOSURE}`);
    // Same options, same order, same prices: only the link tokens differ.
    const strip = (s: string) => s.split('\n').map((l) => l.replace(/\shttps:\/\/\S+$/, ''));
    expect(strip(w.sent).slice(0, -1)).toEqual(strip(off));
    expect(w.sent).toContain(AMAZON_URL); // Amazon goes raw
    expect(w.kept).toBe(`${off}\n${AFFILIATE_DISCLOSURE}`);
  });

  it('ranking reads no affiliate field (offers.ts compareOffers rule kept)', () => {
    const a = offer({ affiliateUrl: wrapped(KETTLE_URL) });
    const b = offer({ affiliateUrl: null });
    expect(compareOffers(a, b)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// End to end
// ---------------------------------------------------------------------------

describe('a find in the chat with AFFILIATE_ENABLED=1', () => {
  it('sends every shop\'s product link wrapped, with the disclosure at the end', async () => {
    useEnv(ON);
    const w = await world();
    await w.text('find me a kettle');
    const reply = lastSent(w);
    expect(reply).toContain(wrapped(KETTLE_URL));
    expect(reply).toContain(wrapped(SWAN_URL));
    expect(reply).not.toMatch(/ https:\/\/www\.(?:kettleshop|homeware)/);
    expect(reply.endsWith(`\n${AFFILIATE_DISCLOSURE}`)).toBe(true);
    expect(reply.split(AFFILIATE_DISCLOSURE).length).toBe(2);
  });

  it('the disclosure is given once per local day, and again the next day', async () => {
    useEnv(ON);
    const w = await world();
    await w.text('find me a kettle');
    expect(lastSent(w)).toContain(AFFILIATE_DISCLOSURE);
    expect(w.state().flags.affiliateNoteDay).toBe('2026-11-10');
    w.clock.set('2026-11-10T23:30:00.000Z'); // still 10 Nov in London
    await w.text('find me a toaster');
    expect(lastSent(w)).toContain('skimresources');
    expect(lastSent(w)).not.toContain(AFFILIATE_DISCLOSURE);
    w.clock.set('2026-11-11T09:00:00.000Z');
    await w.text('find me a kettle');
    expect(lastSent(w).endsWith(AFFILIATE_DISCLOSURE)).toBe(true);
    expect(w.state().flags.affiliateNoteDay).toBe('2026-11-11');
  });

  it('the day is the person\'s local day, not UTC (London in summer time)', async () => {
    useEnv(ON);
    const w = await world();
    const s = w.state();
    s.flags.affiliateNoteDay = '2027-03-29';
    w.store.put(s);
    w.clock.set('2027-03-29T23:30:00.000Z'); // 30 Mar 00:30 in London (BST); still 29 Mar in UTC
    await w.text('find me a kettle');
    expect(lastSent(w).endsWith(AFFILIATE_DISCLOSURE)).toBe(true);
    expect(w.state().flags.affiliateNoteDay).toBe('2027-03-30');
  });

  it('stored records and model payloads hold the raw URL; the ID is never logged', async () => {
    useEnv({ ...ON, SHARE_SEARCH_PRICES: '1' });
    const w = await world();
    const thread = await w.text('find me a kettle');
    expect(lastSent(w)).toContain(wrapped(KETTLE_URL));
    // The thread (outbox, disk, the thread a model reads) keeps the raw link, and the disclosure as it was said.
    const recorded = thread[thread.length - 1];
    expect(recorded).toContain(KETTLE_URL);
    expect(recorded).not.toContain('skimresources');
    expect(recorded.endsWith(AFFILIATE_DISCLOSURE)).toBe(true);
    // Kept finds: raw links only.
    const kept = w.store.finds.all();
    expect(kept.length).toBe(1);
    expect(kept[0].options.map((o) => o.url)).toContain(KETTLE_URL);
    // A model's context for the next turn, every model call so far, the whole saved person and the logs: no redirect, no ID.
    const ctx = buildChatContext(w.state(), refresh(w.state(), w.clock.now()));
    const everything = JSON.stringify({ ctx, state: w.state(), kept, structured: w.llm.structuredCalls, reply: w.llm.replyCalls, classify: w.llm.classifyCalls, logs: w.logs });
    expect(everything).toContain(KETTLE_URL);
    expect(everything).not.toContain('skimresources');
    expect(everything).not.toContain(ID);
    // A second find answered from the kept rows is wrapped on the way out too, and still kept raw.
    await w.text('find me a kettle');
    expect(lastSent(w)).toContain(wrapped(KETTLE_URL));
    expect(JSON.stringify(w.store.finds.all())).not.toContain('skimresources');
    expect(JSON.stringify(w.state().outbox)).not.toContain('skimresources');
  });

  it('switch off (or no ID): the same replies and the same thread as with nothing set', async () => {
    const run = async (env: Record<string, string>) => {
      vi.unstubAllEnvs();
      for (const k of ALL_KEYS) vi.stubEnv(k, '');
      useEnv(env);
      const w = await world();
      await w.text('find me a kettle');
      await w.text('find me a toaster');
      return { sent: w.sent, thread: w.state().outbox.map((m) => m.text), flag: w.state().flags.affiliateNoteDay };
    };
    const base = await run({});
    expect(base.sent.join('\n')).toContain(KETTLE_URL);
    const envs: Record<string, string>[] = [{ SKIMLINKS_ID: ID }, { AFFILIATE_ENABLED: '1' }, { AFFILIATE_ENABLED: 'true', SKIMLINKS_ID: ID }, { AFFILIATE_ENABLED: '0', SKIMLINKS_ID: ID }];
    for (const env of envs) {
      const r = await run(env);
      expect(r.sent, JSON.stringify(env)).toEqual(base.sent);
      expect(r.thread, JSON.stringify(env)).toEqual(base.thread);
      expect(r.flag).toBeUndefined();
    }
  });
});
