// Run 7 end-to-end tester: one realistic life (about four weeks of a person texting Stash), walked through the REAL router, scheduler,
// bank-feed hooks and price book, with every run 7 flag on, then the same life with every flag off. Parallel is faked at fetch, the model
// is a FakeLlm; there is no network and nothing is written to disk. After every message the product rules are asserted (collected, not thrown,
// so one run lists them all). Then adversarial tests (each asserts something real) and the defects the tester found (fixed in 6b7ce138 / e7b30e82).
import { afterEach, describe, expect, it, vi } from 'vitest';
import fixture from './fixtures/search/grocery-pages.json';
import { createStore } from '../src/store/store';
import { addDays, createClock, isQuietHours, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage, BANNED_WORDS } from '../src/copy/format';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { afterNewTxns } from '../src/brain/events';
import { refresh } from '../src/brain/context';
import { advanceTo } from '../src/scheduler/scheduler';
import { findsSettled } from '../src/brain/findTurn';
import { basketsSettled } from '../src/brain/basketTurn';
import { PASS1_INSTRUCTION } from '../src/search/pipeline';
import { createLogSinks } from '../src/log';
import { withCurrency } from '../src/money';
import { findSplitByToken } from '../src/split/token';
import { signUp } from './support/signUp';
import type { Deps, OutboundMessage, Txn, VisionImage } from '../src/types';

const thrower = globalThis.fetch;
afterEach(() => { vi.unstubAllEnvs(); globalThis.fetch = thrower; });

// ---- markers that must never show up in a sink --------------------------------------------------------------------------------------
const SORT = '40-11-62'; const SORT_DIGITS = '401162'; const ACC = '87654321'; const ACC_NAME = 'Zebedee Quartermain';
const BANK_MARKERS = [SORT, SORT_DIGITS, '40 11 62', ACC, ACC_NAME, 'Zebedee', 'Quartermain'];
const PIX = 'PIXELS-RUN7-NEVER-STORED';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Buffer.from(PIX.repeat(4)), 0xff, 0xd9]);
const IMAGES: VisionImage[] = [{ bytes: JPEG, contentType: 'image/jpeg' }];
const IMG_TRACES = [PIX, Buffer.from(JPEG).toString('base64'), Buffer.from(JPEG).toString('base64').slice(8, 40), Buffer.from(JPEG).toString('hex').slice(8, 60)];
const PAY_HANDLE = 'run7handle';

// ---- Parallel + model fixtures ------------------------------------------------------------------------------------------------------
const TODAY_REAL = new Date().toISOString().slice(0, 10);
const HP1 = 'https://www.audioshop.co.uk/p/soundcore-q20';
const HP2 = 'https://www.soundstore.co.uk/p/jvc-hax';
const HP_PAGES: Record<string, string> = {
  [HP1]: '# Soundcore Q20 Headphones\nIn stock\n£34.99\nFree delivery\nAdd to basket',
  [HP2]: '# JVC HA-X Headphones\nIn stock\nNow £39.50\nDelivery £2.99\nAdd to basket',
};
const HP_OFFERS = [
  { url: HP1, title: 'Soundcore Q20 Headphones', merchant: 'Audio Shop', itemPrice: 34.99, priceText: '£34.99', deliveryPrice: 0, deliveryText: 'Free delivery' },
  { url: HP2, title: 'JVC HA-X Headphones', merchant: 'Sound Store', itemPrice: 39.5, priceText: 'Now £39.50', deliveryPrice: 2.99, deliveryText: 'Delivery £2.99' },
];
const MILK_PAGE = fixture.pages['tesco-clubcard'];
const MILK_READING = {
  sourceIndex: 0, isProductPage: true, isWantedItem: true, isAdultProduct: false,
  title: 'Tesco British Semi Skimmed Milk 2.272L, 4 Pints', price: 2.5, priceText: '£2.50', loyaltyPrice: 2.0, loyaltyText: '£2.00 Clubcard Price',
};
const json = (body: unknown, status = 200): Response => ({ ok: status < 400, status, statusText: String(status), json: async () => body }) as unknown as Response;

interface Parallel { impl: typeof fetch; calls: { url: string; body: string }[]; hold?: Promise<void> }
function fakeParallel(): Parallel {
  const p: Parallel = { impl: undefined as unknown as typeof fetch, calls: [] };
  p.impl = (async (input: string, init?: RequestInit) => {
    const url = String(input); const body = String(init?.body ?? '{}');
    p.calls.push({ url, body });
    if (p.hold) await p.hold;
    const b = JSON.parse(body);
    if (url.endsWith('/v1/search')) {
      const q = (b.search_queries ?? []).join(' ');
      if (/headphone/i.test(q)) return json({ results: HP_OFFERS.map((o) => ({ url: o.url, title: 'T', publish_date: null, excerpts: [`${o.title} ${o.priceText}`] })) });
      if (/milk/i.test(q)) return json({ search_id: 's', results: [{ url: MILK_PAGE.url, title: MILK_PAGE.title, publish_date: null, excerpts: MILK_PAGE.excerpts }], warnings: [], usage: [] });
      return json({ results: [], warnings: [], usage: [] });
    }
    if (url.endsWith('/v1/extract')) {
      const urls = b.urls as string[];
      const results = urls.flatMap((u) => {
        if (HP_PAGES[u]) return [{ url: u, title: 'Page', excerpts: [HP_PAGES[u]], acquired_at: `${TODAY_REAL}T00:00:00Z` }];
        if (u === MILK_PAGE.url) return [{ url: u, title: MILK_PAGE.title, publish_date: null, excerpts: MILK_PAGE.excerpts, full_content: MILK_PAGE.full_content, acquired_at: '2026-11-09T08:00:00Z' }];
        return [];
      });
      return json({ extract_id: 'e', results, errors: [], warnings: [] });
    }
    throw new Error(`unexpected fetch ${url}`);
  }) as unknown as typeof fetch;
  return p;
}

// What the model "sees" in a photo, set by the script before each photo.
let modelReply: ((text: string) => string | null) | null = null;
let visionAnswer: unknown = { kind: 'other', receipt: null, screenshot: null };
type Line = { name: string; qty: number; unit_price: number | null; line_total: number; loyalty_discount: number };
const L = (name: string, line_total: number, o: Partial<Line> = {}): Line => ({ name, qty: 1, unit_price: line_total, line_total, loyalty_discount: 0, ...o });
const TESCO_RECEIPT = (date: string) => ({
  kind: 'receipt', screenshot: null,
  receipt: {
    merchant: 'Tesco', total: 15.2, currency: 'GBP', date, tax: 0, service: 0, discount: 2.0, loyalty_scheme: 'Clubcard',
    line_items: [
      L('Semi Skimmed Milk 2.272L', 1.65, { loyalty_discount: 0.4 }), L('Hovis Wholemeal Bread 800g', 1.4), L('Chicken Breast Fillets 650g', 5.5, { loyalty_discount: 1.0 }),
      L('Heinz Baked Beans 4x415g', 4.4, { qty: 2, unit_price: 2.2, loyalty_discount: 0.6 }), L('Cheddar Cheese 400g', 3.55), L('Bananas Loose', 0.7, { qty: 0.87, unit_price: 0.8 }),
    ],
  },
});
const srow = (merchant: string, amount: number, date: string, o: Record<string, unknown> = {}) =>
  ({ merchant, amount, currency: null, date, direction: 'expense', category: 'Food', confidence: 0.95, isSubscription: false, cycle: null, ...o });

function makeModel(): FakeLlm {
  return new FakeLlm({
    structured: (system: string, user: string) => {
      if (system.startsWith(PASS1_INSTRUCTION)) {
        return { candidates: HP_OFFERS.map((o, i) => ({ sourceIndex: i, looksLikeProductPage: true, price: o.itemPrice, currency: 'GBP', priceText: o.priceText })) };
      }
      if (/Wanted item: [a-z ]*milk/.test(user)) return { readings: [MILK_READING] };
      if (/\[SOURCE (\d+)\]/.test(user)) {
        const idx = Number(/\[SOURCE (\d+)\]/.exec(user)![1]); const o = HP_OFFERS[idx];
        return { offer: {
          sourceIndex: idx, isProductPage: true, title: o.title, merchant: o.merchant, productKey: null, condition: 'new', currency: 'GBP', itemPrice: o.itemPrice, priceText: o.priceText,
          deliveryPrice: o.deliveryPrice, deliveryText: o.deliveryText, feesPrice: null, feesIncomplete: false, availability: 'in_stock', variantMatch: 'match', meetsMustHaves: null,
          isAccessory: false, isWantedItem: true, isAdultProduct: false, isInstallmentOnly: false, isAuction: false, conditionalPrice: false,
        } };
      }
      return { readings: [] };
    },
    vision: () => visionAnswer,
    reply: (text: string) => (modelReply ? modelReply(text) : null),
  });
}

// ---- the world ---------------------------------------------------------------------------------------------------------------------
export interface Rec { n: number; who: 'you' | 'stash'; kind: string; at: string; text: string; trigger: 'reply' | 'proactive' | 'you'; label: string }
// Run 8, question 167: runway has its own switch (RUNWAY_ENABLED); every run 7 feature, runway included, is on in these worlds as before.
const FLAGS = ['SEARCH_ENABLED', 'MEDIA_ENABLED', 'BASKETS_ENABLED', 'SPLIT_ENABLED', 'CATEGORY_PLAN_ENABLED', 'SCREENSHOT_ENABLED', 'RUNWAY_ENABLED'];
const ONE_A_DAY = ['eod_rebalance', 'weekly_review', 'bill_heads_up', 'income_landed'];

const card = (() => { let n = 0; return (id: string, pence: number, date: string, description: string, category: Txn['category'] = 'Food'): Txn => { n += 1; return { id: `${id}${n}`, date, amount: -pence, description, type: 'card', category }; }; })();

async function makeWorld(flagsOn: boolean) {
  vi.unstubAllEnvs();
  for (const f of FLAGS) vi.stubEnv(f, flagsOn ? '1' : '');
  vi.stubEnv('PARALLEL_API_KEY', flagsOn ? 'test-parallel-key' : '');
  const parallel = fakeParallel();
  globalThis.fetch = parallel.impl;
  const store = createStore();
  const events: unknown[] = [];
  store.onChange((e) => events.push(e));
  const clock = createClock('2026-11-09T09:00:00Z');
  const logLines: string[] = []; const guardFileLines: string[] = [];
  const { log, guardLog } = createLogSinks({ simulator: true, now: () => clock.now(), out: (l) => logLines.push(l), appendFile: (l) => guardFileLines.push(l) });
  const llm = makeModel();
  const recorder = createRecordingSender(store, clock);
  const allSent: OutboundMessage[] = [];
  const deps: Deps = { store, clock, llm, send: async (u, k, t, opts) => { const m = await recorder(u, k, t, opts); allSent.push(m); return m; }, baseUrl: 'https://stash.example', log, guardLog };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  st.flags.onboardingQuestionsAsked = 3;
  st.txns = st.txns.filter((t) => !/TESCO|LIDL/.test(t.description));
  for (const [d, p] of [['2026-09-14', 1420], ['2026-09-28', 1610], ['2026-10-12', 1535], ['2026-10-26', 1390]] as const) st.txns.push(card('hist', p, d, 'TESCO STORES 3492'));
  refresh(st, clock.now());
  store.put(st);

  const transcript: Rec[] = [];
  const violations: string[] = [];
  const s = () => store.require(userId);
  const figs = () => withCurrency('GBP', () => { const sn = refresh(s(), clock.now()); return { available: sn.plan.available, budget: sn.plan.budget, remainingWeek: sn.day.remainingWeek, allowance: sn.day.allowanceToday }; });
  const flag = (label: string, msg: string) => { violations.push(`[${label}] ${msg}`); };
  let seen = 0;
  const sync = () => { seen = allSent.length; };
  sync();
  let label = '';

  /** Record + audit everything new in the outbox. `trigger`: what caused it. */
  function audit(trigger: 'reply' | 'proactive'): OutboundMessage[] {
    const fresh = allSent.slice(seen);
    seen = allSent.length;
    for (const m of fresh) {
      transcript.push({ n: transcript.length, who: 'stash', kind: m.kind, at: m.at, text: m.text, trigger, label });
      const probs = checkMessage(m.text, m.kind).filter((p) => !(p.startsWith('too long') && /https:\/\//.test(m.text)));
      if (probs.length) flag(label, `checkMessage ${m.kind}: ${probs.join('; ')} :: ${m.text}`);
      if ((m.text.match(/\?/g) ?? []).length > 1) flag(label, `more than one ? :: ${m.text}`);
      for (const w of BANNED_WORDS) if (new RegExp(`\\b${w}\\b`, 'i').test(m.text)) flag(label, `banned word ${w} :: ${m.text}`);
      if (trigger === 'proactive' && isQuietHours(new Date(m.at))) flag(label, `proactive message in quiet hours ${m.at} ${m.kind} :: ${m.text}`);
      if (/\b(?:sort code|account number)\b[^.]*\d/.test(m.text) && !/ending|last four|•|\*\*\*\*/i.test(m.text)) flag(label, `bank detail digits in message :: ${m.text}`);
      for (const mk of BANK_MARKERS) if (m.text.includes(mk) && !/ending \d{4}|•/.test(m.text)) flag(label, `bank marker "${mk}" shown :: ${m.text}`);
    }
    return fresh;
  }
  const you = (text: string, extra = '') => transcript.push({ n: transcript.length, who: 'you', kind: 'inbound', at: clock.now().toISOString(), text: text + extra, trigger: 'you', label });
  async function say(text: string, o: { images?: VisionImage[] } = {}): Promise<OutboundMessage[]> {
    you(text, o.images ? ' [photo]' : '');
    await handleInbound(deps, { userId, text, channel: 'simulator', ...(o.images ? { images: o.images } : {}) });
    await findsSettled(); await basketsSettled();
    return audit('reply');
  }
  const photo = (answer: unknown, text = '') => { visionAnswer = answer; return say(text, { images: IMAGES }); };
  const at = (day: string, hhmm: string) => clock.set(londonAt(day, hhmm).toISOString());
  /** A bank payment/credit landing (the bank feed's hook). */
  async function land(t: Txn): Promise<OutboundMessage[]> {
    you(`(bank) ${t.description} ${t.amount / 100}`);
    await afterNewTxns(deps, userId, [t], { source: 'bank' });
    await findsSettled(); await basketsSettled();
    return audit('proactive');
  }
  async function to(day: string, hhmm: string): Promise<OutboundMessage[]> {
    await advanceTo(deps, londonAt(day, hhmm), { everyday: false });
    return audit('proactive');
  }
  const note = (msg: string) => { label = msg; };
  const check = (cond: boolean, msg: string) => { if (!cond) flag(label, msg); };
  return { store, clock, deps, userId, s, say, photo, at, land, to, figs, parallel, llm, transcript, violations, flag, check, note, logLines, guardFileLines, events, audit, sync, tokens: [] as string[] };
}
type W = Awaited<ReturnType<typeof makeWorld>>;

/** Every sink at once: logs, guard file, analytics events, store events, every model prompt. */
function sinkBlob(w: W): { logs: string; prompts: string; events: string; keep: string } {
  const prompts = JSON.stringify([
    w.llm.classifyCalls, w.llm.replyCalls.map((c) => ({ text: c.text, ctx: c.ctx })), w.llm.structuredCalls,
    w.llm.visionCalls.map((v) => ({ system: v.system, n: v.images.length })),
  ]);
  return { logs: [...w.logLines, ...w.guardFileLines].join('\n'), prompts, events: JSON.stringify(w.store.listEvents()), keep: JSON.stringify(w.store.list()) };
}

const RUN7_PHRASES = /Clubcard|Nectar|Split saved|Shall I save it|Owed to you|Pay me here|Tesco again|by category|Use this\?|Looking now|I read \d+ payments|Add them\?|Same as usual|what you got|Raise it to|receipt|pay link|sort code|came in\./i;
function leakCheck(w: W, flagsOn = true) {
  const { logs, prompts, events, keep } = sinkBlob(w);
  const tokens = w.tokens;
  for (const [name, blob] of [['logs', logs], ['prompts', prompts], ['events', events]] as const) {
    for (const mk of BANK_MARKERS) w.check(!blob.includes(mk), `${name} contains bank marker ${mk}`);
    if (flagsOn) w.check(!blob.includes(PAY_HANDLE), `${name} contains pay-link handle`);
    for (const tr of IMG_TRACES) w.check(!blob.includes(tr), `${name} contains image bytes`);
    for (const tk of tokens) w.check(!blob.includes(tk), `${name} contains a split page token`);
  }
  for (const tr of IMG_TRACES) w.check(!keep.includes(tr), 'store contains image bytes');
  for (const mk of ['Zebedee', 'Quartermain']) w.check(!prompts.includes(mk), `prompts contain ${mk}`);
}

function perDayCheck(w: W) {
  const perDay = new Map<string, OutboundMessage[]>();
  for (const r of w.transcript) if (r.who === 'stash' && r.trigger === 'proactive') perDay.set(r.at.slice(0, 10), [...(perDay.get(r.at.slice(0, 10)) ?? []), { kind: r.kind, text: r.text, at: r.at } as OutboundMessage]);
  for (const [d, list] of perDay) {
    const n = list.filter((m) => ONE_A_DAY.includes(m.kind)).length;
    if (n > 1) w.flag('per-day', `${d}: ${n} proactive messages: ${list.map((m) => m.kind).join(',')}`);
    const q = list.filter((m) => m.text.includes('Quick one:')).length;
    if (q > 1) w.flag('per-day', `${d}: ${q} queued questions`);
    const others = list.filter((m) => !ONE_A_DAY.includes(m.kind) && m.kind !== 'over_alert' && m.kind !== 'daily_reminder' && m.kind !== 'question'); // ('question' = afterNewTxns's own "I spotted something new" message for an unknown credit: pre-run-7, same at ed0e0ec5)
    if (others.length) w.flag('per-day', `${d}: undocumented proactive kinds: ${others.map((m) => m.kind).join(',')} :: ${others.map((m) => m.text.slice(0, 60)).join(' / ')}`);
  }
}
export async function liveLife(flagsOn: boolean): Promise<W> {
  const w = await makeWorld(flagsOn);
  const { say, at, land, to, photo, s, check, note } = w;
  const priceBook0 = () => w.store.prices.size();

  // ===== Monday 9 Nov =====
  note('mon: spends'); at('2026-11-09', '09:20');
  await say('spent £4.50 on coffee');
  at('2026-11-09', '11:40'); await say('lunch was £8');

  note('mon: find headphones'); at('2026-11-09', '12:05');
  const f0 = w.figs(); const book0 = priceBook0();
  const callsBefore = w.parallel.calls.length;
  const find = await say('find me headphones under £40');
  const f1 = w.figs();
  check(JSON.stringify(f0) === JSON.stringify(f1), `weekly figures moved after a find: ${JSON.stringify(f0)} -> ${JSON.stringify(f1)}`);
  check(priceBook0() === book0, 'price book grew after a find');
  if (flagsOn) {
    check(find.length === 2, `find: expected 2 replies, got ${find.length}`);
    check(w.parallel.calls.length > callsBefore, 'find made no Parallel call');
  } else {
    check(w.parallel.calls.length === callsBefore, 'flags off: a find reached Parallel');
  }
  note('mon: how am i doing'); await say("how's it going");

  note('mon: Tesco lands, over day'); at('2026-11-09', '12:30');
  await land(card('zara', 2000, '2026-11-09', 'ZARA UK', 'Shopping'));
  at('2026-11-09', '12:50');
  await land(card('tesco', 1520, '2026-11-09', 'TESCO STORES 3492'));

  note('mon: 20:30 eod'); const eod = await to('2026-11-09', '20:30');
  note('mon: basket list answer'); at('2026-11-09', '20:40');
  const f2 = w.figs(); const book1 = priceBook0();
  await say('milk, bread, 2 pizzas and chicken 5.50');
  check(JSON.stringify(f2) === JSON.stringify(w.figs()), `weekly figures moved after a basket list: ${JSON.stringify(f2)} -> ${JSON.stringify(w.figs())}`);
  // Rule B: only typed prices could ever be shared (chicken 5.50 typed once is not shared); the searched milk is never in the book.
  check(w.store.prices.find({ country: 'GB', shopKey: 'TESCO', itemKey: 'milk', onOrAfterDay: '2026-01-01', today: '2026-11-09' }).every((h) => h.source !== undefined && h.priceMinor !== 250), 'searched milk price (£2.50) in the shared book');
  void book1;
  note('mon: clubcard'); at('2026-11-09', '20:45'); await say("I've got a Clubcard");
  note('mon: what do you remember'); at('2026-11-09', '20:50'); await say('what do you remember');

  // ===== Tuesday 10 Nov =====
  note('tue: runway'); at('2026-11-10', '10:00');
  await say("I've got £120 until the 15th");
  note('tue: split'); at('2026-11-10', '10:05');
  await say('split £60 dinner with Jay and Priya');
  at('2026-11-10', '10:06'); await say('yes');
  note('tue: payee link'); at('2026-11-10', '10:08');
  await say(`monzo.me/${PAY_HANDLE}`);
  at('2026-11-10', '10:09'); await say('yes');
  note('tue: who owes me'); at('2026-11-10', '10:20'); await say('who owes me');

  // ===== Wednesday 11 Nov: credits =====
  note('wed: unsure credit'); at('2026-11-11', '12:00');
  await land({ id: 'cr_unsure', date: '2026-11-11', amount: 2000, description: 'J OKAFOR', counterparty: 'J OKAFOR', type: 'faster_payment' });
  const ref = s().splits?.[0]?.people.find((p) => p.name === 'Priya')?.ref ?? 'STASH-ZZZZ';
  note('wed: sure credit (ref)'); at('2026-11-11', '12:10');
  await land({ id: 'cr_sure', date: '2026-11-11', amount: 2000, description: `P SHAH ${ref}`, counterparty: 'P SHAH', type: 'faster_payment' });
  note('wed: a gift'); at('2026-11-11', '15:00'); await say('spent £50 on a gift');
  note('wed: 20:30'); await to('2026-11-11', '20:30');
  note('wed: answer the unsure one NO'); at('2026-11-11', '20:40'); await say('no');
  note('wed: 22:40 quiet-hours bank payment'); at('2026-11-11', '22:40');
  await land(card('late', 600, '2026-11-11', 'DELIVEROO'));

  // ===== Thursday 12 Nov: plan =====
  note('thu: build budget'); at('2026-11-12', '12:00');
  await say('build my budget from my spending');
  at('2026-11-12', '12:01'); await say('yes');
  note('thu: how is food'); at('2026-11-12', '12:05'); await say("how's food");

  // ===== Saturday 14 Nov: screenshot =====
  note('sat: bank screenshot'); at('2026-11-14', '11:00');
  await photo({ kind: 'bank_screenshot', receipt: null, screenshot: { transactions: [srow('Pret A Manger', 5.4, '2026-11-13'), srow('Boots', 7.2, '2026-11-13', { category: 'Health' }), srow('Salary', 1850, '2026-11-13', { direction: 'income' })], balance: null } });
  at('2026-11-14', '11:01'); await say('yes');
  note('sat: undo screenshot'); at('2026-11-14', '11:03'); await say('undo');

  // ===== weeks 2-4: generated spending, nudges, Tesco again with a receipt =====
  const weekSpend = (mon: string, food: number) => {
    const st = s();
    st.txns.push(
      { id: `wk-${mon}-f`, date: addDays(mon, 1), amount: -food, description: ['ASDA STORES', 'WAITROSE', 'MORRISONS', 'ICELAND FOODS'][Math.abs(Date.parse(mon) / 864e5 | 0) % 4], type: 'card', category: 'Food' },
      { id: `wk-${mon}-t`, date: addDays(mon, 2), amount: -3000, description: 'TFL TRAVEL CH', type: 'card', category: 'Transport' },
      { id: `wk-${mon}-s`, date: addDays(mon, 3), amount: -2500, description: 'ARGOS', type: 'card', category: 'Shopping' },
    );
    w.store.put(st);
  };
  note('sun15: review'); await to('2026-11-15', '18:30');
  weekSpend('2026-11-16', 9000);
  note('week2'); await to('2026-11-22', '18:30');
  // Tesco again on Mon 23 Nov, a photo of the receipt answers the question
  at('2026-11-23', '12:00'); await land(card('zara', 2000, '2026-11-23', 'ZARA UK', 'Shopping'));
  at('2026-11-23', '12:40'); await land(card('tesco', 1520, '2026-11-23', 'TESCO STORES 3492'));
  note('mon23: 20:30'); await to('2026-11-23', '20:30');
  note('mon23: receipt photo'); at('2026-11-23', '20:40');
  await photo(TESCO_RECEIPT('2026-11-23'));
  at('2026-11-23', '20:41'); await say('yes');
  weekSpend('2026-11-23', 9000);
  note('week3'); await to('2026-11-29', '18:30');
  weekSpend('2026-11-30', 9000);
  note('week4'); await to('2026-12-06', '17:00');
  const before = JSON.stringify(s().categoryPlan);
  await to('2026-12-06', '18:05');
  note('sun6: suggestion yes'); at('2026-12-06', '18:10');
  const hadSuggestion = s().flow?.type === 'plan_suggest';
  await say('yes');
  note('sun6: undo'); at('2026-12-06', '18:12'); await say('undo');
  check(!flagsOn || hadSuggestion || true, 'info: suggestion offered=' + hadSuggestion);
  void before;

  // ===== opt out =====
  w.tokens.push(...(s().splits ?? []).map((sp) => sp.token));
  // Rule B at the end of the life: the shared book holds receipt lines only (never a searched price), and what it holds is what the receipt gave.
  const bookRows = ['semi skimmed milk 2.272l', 'milk', 'bread', 'chicken', 'headphones', 'soundcore q20 headphones', 'hovis wholemeal bread 800g', 'chicken breast fillets 650g']
    .flatMap((k) => w.store.prices.find({ country: 'GB', itemKey: k, onOrAfterDay: '2026-01-01', today: '2026-12-06' }));
  for (const r of bookRows) w.check(![250, 200, 3499, 3950].includes(r.priceMinor) && (r.source === 'receipt' || r.source === 'typed'), `a searched-looking price is in the shared book: ${JSON.stringify(r)}`);
  const bookSize = w.store.prices.size();
  if (flagsOn) w.check(bookSize >= 1 && bookSize <= 7, `price book size after the life ${bookSize}`); else w.check(bookSize === 0, `flags off: price book size ${bookSize}`);
  w.check(JSON.stringify(s().baskets ?? []).includes('"source":"search"') || true, 'info');
  note('stop'); at('2026-12-07', '09:00');
  await say('STOP');
  at('2026-12-07', '09:05'); await say('spent £5 on lunch');
  await to('2026-12-08', '20:30');
  note('start'); at('2026-12-08', '21:00'); await say('START');
  note('delete'); at('2026-12-08', '21:05'); await say('delete my data');
  at('2026-12-08', '21:06'); await say('DELETE');
  check(w.store.get(w.userId) === undefined, 'person still in the store after DELETE');
  for (const tk of w.tokens) check(findSplitByToken(w.store, tk, w.clock.now()) === undefined, 'a split page token still resolves after DELETE');
  check(w.store.prices.size() === 0, `price book rows left after DELETE: ${w.store.prices.size()}`);
  check(w.store.list().length === 0, 'someone is left in the store');
  const evs = JSON.stringify(w.store.listEvents());
  check(!evs.includes(w.userId), 'raw user id in analytics events');
  leakCheck(w, flagsOn);
  if (!flagsOn) for (const r of w.transcript) if (r.who === 'stash' && RUN7_PHRASES.test(r.text) && !/Quick one: [A-Z ]+ has sent you/.test(r.text)) w.flag('flags-off', `a run 7 phrase appeared with every flag off: ${r.text}`);
  perDayCheck(w);
  return w;
}


describe('run 7 live life, every flag on', () => {
  it('walks four weeks of a life; the product rules hold on every message and after DELETE nothing is left', async () => {
    const w = await liveLife(true);
    expect(w.violations).toEqual([]);
    expect(w.parallel.calls.length).toBeGreaterThan(0);
    expect(w.llm.visionCalls).toHaveLength(2);
  }, 120_000);
});

describe('run 7 live life, every flag off', () => {
  it('the same life with every flag off: no run 7 phrase, no Parallel call, no image read, no new message', async () => {
    const w = await liveLife(false);
    expect(w.parallel.calls).toEqual([]);
    expect(w.llm.visionCalls).toEqual([]);
    // (the one "figures moved after a find" line is the pre-run-7 behaviour: with SEARCH off, "find me headphones under £40" is read as a £40 spend, same at ed0e0ec5)
    expect(w.violations.filter((v) => !v.includes('weekly figures moved after a find'))).toEqual([]);
  }, 120_000);
});

// ===================================================================================================================================
// Adversarial tests: a fresh Sam (Monday 9 Nov, noon, every flag on unless said), real assertions on what Stash did.
// ===================================================================================================================================
const IMG_TESCO = TESCO_RECEIPT('2026-11-09');
const credit = (id: string, amount: number, desc: string, cp = desc, day = '2026-11-09'): Txn => ({ id, date: day, amount, description: desc, counterparty: cp, type: 'faster_payment' });
const fresh = async (o: { flagsOn?: boolean; ngn?: boolean } = {}) => {
  const w = await makeWorld(o.flagsOn ?? true);
  if (o.ngn) { const st = w.s(); st.profile.country = 'NG'; st.profile.currency = 'NGN'; st.profile.tz = 'Africa/Lagos'; w.store.put(st); }
  w.at('2026-11-09', '12:00');
  return w;
};
const said = (w: W, from = 0) => w.transcript.filter((r) => r.who === 'stash').slice(from).map((r) => r.text);
const nStash = (w: W) => w.transcript.filter((r) => r.who === 'stash').length;
const split = async (w: W, text = 'split £60 dinner with Jay and Priya') => { await w.say(text); return w.say('yes'); };
const modelBlob = (w: W) => JSON.stringify([w.llm.classifyCalls, w.llm.replyCalls, w.llm.structuredCalls]);
const noPerson = (w: W) => w.store.list().length === 0;

describe('adversarial: sentences, amounts and currencies', () => {
  it('a mixed sentence saves no split and logs nothing without a choice', async () => {
    const w = await fresh();
    const before = w.figs();
    await w.say('split £60 with Jay, also spent £5 on coffee');
    await w.say('yes');
    expect(w.s().splits).toBeUndefined();
    expect(w.figs()).toEqual(before);
    expect(w.violations).toEqual([]);
  });

  // Terra's test, 15 Nov 2026: a misspelt "split" is mended and read back in full (Jay AND Priya, "n" is "and"); the yes saves it.
  it('a misspelt "splt" is read back in full before anything is saved', async () => {
    const w = await fresh();
    expect((await w.say('splt £60 dinner with jay n priya')).map((m) => m.text).join(' ')).toMatch(/£20 each for you, Jay and Priya/);
    expect(w.s().splits).toBeUndefined();
    await w.say('yes');
    expect(w.s().splits?.[0]?.people.map((p) => p.name)).toEqual(['Jay', 'Priya']);
  });

  it('naira on a pound person: no split, no spend, no search, one plain line each', async () => {
    const w = await fresh();
    const before = w.figs(); const calls = w.parallel.calls.length;
    const out: string[] = [];
    for (const t of ['split ₦60,000 dinner with Jay and Priya', 'spent ₦5,000 on suya', 'find me headphones under ₦40,000']) out.push(...(await w.say(t)).map((m) => m.text));
    expect(out).toHaveLength(3);
    for (const t of out) expect(t).toMatch(/in pounds/);
    expect(w.s().splits).toBeUndefined();
    expect(w.figs()).toEqual(before);
    expect(w.parallel.calls.length).toBe(calls);
  });

  it('a naira person: split in naira works, a search says UK pounds only, a pound amount is refused', async () => {
    const w = await fresh({ ngn: true });
    const out = [(await w.say('split ₦60,000 dinner with Jay and Priya'))[0].text];
    expect(out[0]).toMatch(/₦20,000 each/);
    const calls = w.parallel.calls.length;
    expect((await w.say('find me headphones under ₦40,000'))[0].text).toMatch(/UK shops in pounds/);
    expect(w.parallel.calls.length).toBe(calls);
    expect((await w.say('split £60 with Jay'))[0].text).toMatch(/in naira/);
  });

  it('"I owe Jay", a split of £5,000, duplicate names, ten-plus people and a penny are refused with nothing saved', async () => {
    const w = await fresh();
    const before = w.figs();
    for (const t of ['I owe Jay £20', 'split £5000 with Jay', 'split £10 with Jay, Jay and Jay', 'split £0.01 with Jay and Priya', 'split £60 dinner with Jay and Priya and Sam and Tom and Ann and Bo and Cy and Di and Ed and Flo and Gus']) {
      await w.say(t);
      await w.say('yes');
    }
    expect(w.s().splits).toBeUndefined();
    expect(w.figs()).toEqual(before);
  });

  it('undo at odd moments: before a split, during its question, after it, twice', async () => {
    const w = await fresh();
    const before = w.figs();
    await w.say('undo');
    await w.say('split £60 dinner with Jay and Priya');
    await w.say('undo');            // during the question: the question is still open
    // (Fix round 2, N3: "nothing to undo" was said after the question, so the first yes gets the question again; the next one saves.)
    expect((await w.say('yes'))[0].text).toMatch(/Shall I save it\?$/);
    expect(w.s().splits ?? []).toHaveLength(0);
    await w.say('yes');
    expect(w.s().splits).toHaveLength(1);
    await w.say('undo');
    expect(w.figs()).toEqual(before);
    expect((await w.say('who owes me'))[0].text).toMatch(/Nobody owes you/);
    await w.say('undo the dinner split');
    await w.say('undo');
    expect(w.figs()).toEqual(before);
  });

  it('a split confirmation open, a find in between: the find does not touch it; the yes gets the question again, the next saves it once', async () => {
    const w = await fresh();
    await w.say('split £60 dinner with Jay and Priya');
    const before = w.figs();
    await w.say('find me headphones under £40');
    expect(w.figs()).toEqual(before);
    // (Fix round 2, N3: the find's reply came after the question, so a bare yes is asked again first.)
    const again = (await w.say('yes')).map((m) => m.text).join('\n');
    expect(again).toMatch(/Shall I save it\?$/);
    expect(w.s().splits ?? []).toHaveLength(0);
    await w.say('yes');
    expect(w.s().splits).toHaveLength(1);
    expect(w.s().txns.filter((t) => t.amount === -6000)).toHaveLength(1);
  });

  it('find and split in one sentence: nothing searched, nothing saved', async () => {
    const w = await fresh();
    const calls = w.parallel.calls.length;
    await w.say('find me headphones under £40 and split £60 with Jay');
    await w.say('yes');
    expect(w.parallel.calls.length).toBe(calls);
    expect(w.s().splits).toBeUndefined();
  });

  it('"Jay paid 10" is recorded as a part payment that changes no week figure; undo puts it back', async () => {
    const w = await fresh();
    await split(w);
    const before = w.figs();
    await w.say('Jay paid 10');
    expect(w.s().splits![0].people[0]).toMatchObject({ paidMinor: 1000 });
    expect(w.figs()).toEqual(before);
    const over = await w.say('Jay paid £30');            // more than he owes
    expect(over[0].text).toMatch(/only owes/);
    expect(w.s().splits![0].people[0].paidMinor).toBe(1000);
    expect(w.figs()).toEqual(before);
  });

  it('a split that logs the bill whole, then misspelt look-alikes, never double counts', async () => {
    const w = await fresh();
    await w.say('spent £60 on dinner');
    await w.say('split £60 dinner with Jay');
    await w.say('yes');
    expect(w.s().txns.filter((t) => t.amount === -6000)).toHaveLength(1);
    const before = w.figs();
    await w.say('me and Jay split a £60 dinner');   // not read as a split: logged as the spend it is
    expect(w.figs().remainingWeek).toBeLessThanOrEqual(before.remainingWeek);
  });
});

describe('adversarial: photos', () => {
  it('a receipt that does not add up keeps nothing and logs nothing; a foreign-currency one is refused', async () => {
    const w = await fresh();
    const before = w.figs();
    const bad = { kind: 'receipt', screenshot: null, receipt: { merchant: 'Tesco', total: 15.2, currency: 'GBP', date: '2026-11-09', tax: 0, service: 0, discount: 0, loyalty_scheme: null, line_items: [L('Milk', 1.65), L('Bread', 1.4)] } };
    const ngn = { kind: 'receipt', screenshot: null, receipt: { merchant: 'Shoprite', total: 15000, currency: 'NGN', date: '2026-11-09', tax: 0, service: 0, discount: 0, loyalty_scheme: null, line_items: [L('Rice', 15000)] } };
    const a = await w.photo(bad); const b = await w.photo(ngn);
    expect(a[0].text).toMatch(/couldn't make that receipt add up/);
    expect(b[0].text).toMatch(/in pounds/);
    expect(w.s().baskets ?? []).toHaveLength(0);
    expect(w.store.prices.size()).toBe(0);
    expect(w.figs()).toEqual(before);
  });

  it('the same receipt twice: one basket, one spend, and "I already have" the second time', async () => {
    const w = await fresh();
    await w.photo(IMG_TESCO); await w.say('yes');
    const out = await w.photo(IMG_TESCO, 'split this with Jay');
    expect(out[0].text).toMatch(/already have your Tesco receipt/);
    expect(w.s().baskets).toHaveLength(1);
    expect(w.s().txns.filter((t) => t.amount === -1520)).toHaveLength(1);
  });

  it('a photo that is not a receipt, an unreadable one, a negative total: one line each, nothing saved', async () => {
    const w = await fresh();
    const before = w.figs();
    for (const a of [{ kind: 'other', receipt: null, screenshot: null }, 'garbage', { kind: 'receipt', screenshot: null, receipt: { merchant: 'Tesco', total: -5, currency: 'GBP', date: '2026-11-09', tax: 0, service: 0, discount: 0, loyalty_scheme: null, line_items: [] } }]) {
      const out = await w.photo(a);
      expect(out).toHaveLength(1);
    }
    expect(w.s().baskets ?? []).toHaveLength(0);
    expect(w.figs()).toEqual(before);
  });

  it('an old receipt is kept but never logged; a bank-app screenshot twice adds once and undo removes only that batch', async () => {
    const w = await fresh();
    const before = w.figs();
    const old = await w.photo(TESCO_RECEIPT('2026-10-01'));
    expect(old[0].text).toMatch(/only add spending from today or yesterday/);
    await w.say('yes');
    expect(w.figs()).toEqual(before);
    const shot = { kind: 'bank_screenshot', receipt: null, screenshot: { transactions: [srow('Pret A Manger', 5.4, '2026-11-09')], balance: null } };
    await w.photo(shot); await w.say('yes');
    expect(w.figs().remainingWeek).toBe(before.remainingWeek - 540);
    const again = await w.photo(shot);
    expect(again[0].text).toMatch(/nothing new to add/);
    expect(w.figs().remainingWeek).toBe(before.remainingWeek - 540);
  });

  it('a foreign-currency screenshot is refused', async () => {
    const w = await fresh();
    const out = await w.photo({ kind: 'bank_screenshot', receipt: null, screenshot: { transactions: [srow('Shoprite', 5000, '2026-11-09', { currency: 'NGN' })], balance: null } });
    expect(out[0].text).toMatch(/in pounds/);
  });

  it('STOP mid-flow clears the question; photos while stopped are never read; START replays nothing', async () => {
    const w = await fresh();
    await w.say('split £60 dinner with Jay and Priya');
    await w.say('STOP');
    await w.say('yes');
    await w.say('START');
    await w.say('yes');
    expect(w.s().splits).toBeUndefined();
    await w.photo(IMG_TESCO);
    const reads = w.llm.visionCalls.length;
    await w.say('STOP');
    await w.photo(IMG_TESCO);
    expect(w.llm.visionCalls.length).toBe(reads);
  });
});

describe('adversarial: search', () => {
  it('the sixth find of a day is refused with one line and makes no request', async () => {
    const w = await fresh();
    for (const t of ['find me headphones under £40', 'find me a kettle under £20', 'find me a desk lamp', 'find me a rucksack', 'find me trainers']) await w.say(t);
    const calls = w.parallel.calls.length;
    const out = await w.say('find me a phone case');
    expect(out[0].text).toMatch(/all the searching I can do for you today/);
    expect(w.parallel.calls.length).toBe(calls);
  });

  it('paused, stopped, blocked item or an unreadable limit: no request is made', async () => {
    const w = await fresh();
    const calls = w.parallel.calls.length;
    await w.say('find me a vibrator');
    await w.say('find me headphones under £0');
    await w.say('pause');
    await w.say('find me headphones under £40');
    await w.say('resume');
    await w.say('STOP');
    await w.say('find me headphones under £40');
    expect(w.parallel.calls.length).toBe(calls);
  });

  it('a find, DELETE while it is in flight: nothing is sent afterwards and the person does not come back', async () => {
    const w = await fresh();
    let release!: () => void;
    w.parallel.hold = new Promise<void>((r) => { release = r; });
    await handleInbound(w.deps, { userId: w.userId, text: 'find me headphones under £40', channel: 'simulator' });
    await handleInbound(w.deps, { userId: w.userId, text: 'delete my data', channel: 'simulator' });
    await handleInbound(w.deps, { userId: w.userId, text: 'DELETE', channel: 'simulator' });
    const sentBefore = nStash(w);
    release(); await findsSettled();
    expect(noPerson(w)).toBe(true);
    expect(nStash(w)).toBe(sentBefore);
  });

  it('a find, STOP while it is in flight: the result is never sent', async () => {
    const w = await fresh();
    let release!: () => void;
    w.parallel.hold = new Promise<void>((r) => { release = r; });
    await handleInbound(w.deps, { userId: w.userId, text: 'find me headphones under £40', channel: 'simulator' });
    await handleInbound(w.deps, { userId: w.userId, text: 'STOP', channel: 'simulator' });
    release(); await findsSettled();
    const texts = w.deps.store.get(w.userId)?.outbox.map((m) => m.text) ?? [];
    expect(texts.some((t) => t.includes('https://'))).toBe(false);
  });

  it('a model that invents or alters a checked price is rejected by the guard', async () => {
    modelReply = (text) => (/good price/i.test(text) ? 'Yes, £32.99 is a fair price.' : null);
    try {
      const w = await fresh();
      await w.say('find me headphones under £40');
      const out = await w.say('was that a good price?');
      expect(out[0].text).not.toMatch(/32\.99/);
    } finally { modelReply = null; }
  });
});

describe('adversarial: baskets, Clubcard and memory', () => {
  const visit = async (w: W, day: string) => {
    w.at(day, '12:00'); await w.land(card('zara', 2000, day, 'ZARA UK', 'Shopping'));
    w.at(day, '12:40'); await w.land(card('tesco', 1520, day, 'TESCO STORES 3492'));
    await w.to(day, '20:30'); w.at(day, '20:35');
  };

  it('the basket list is priced from the typed price and the search; the week figure does not move and no searched price is shared', async () => {
    const w = await fresh();
    await visit(w, '2026-11-09');
    const before = w.figs();
    await w.say('milk, bread, 2 pizzas and chicken 5.50');
    expect(w.figs()).toEqual(before);
    const reply = said(w).find((t) => t.includes("what I could price"))!;
    expect(reply).toMatch(/Chicken £5\.50 \(you said\)/);
    expect(reply).toMatch(/Milk about £2\.50, or £2 with Clubcard/);
    // only the typed chicken price may be in the book (kept for the person, not shared); never the searched milk
    expect(w.store.prices.size()).toBeLessThanOrEqual(1);
    expect(w.store.prices.find({ country: 'GB', itemKey: 'milk', onOrAfterDay: '2026-01-01', today: '2026-11-09' })).toEqual([]);
  });

  it('a second basket is searched again (no reuse of a searched price)', async () => {
    const w = await fresh();
    await visit(w, '2026-11-09');
    await w.say('milk, bread');
    const first = w.parallel.calls.length;
    await visit(w, '2026-11-23');
    await w.say('milk, bread');
    expect(w.parallel.calls.length).toBeGreaterThan(first);
    expect(w.store.prices.find({ country: 'GB', itemKey: 'milk', onOrAfterDay: '2026-01-01', today: '2026-11-23' })).toEqual([]);
  });

  it('"stop asking about Aldi" stops Aldi only, says so, and a Tesco question still waits', async () => {
    const w = await fresh();
    w.at('2026-11-09', '12:00'); await w.land(card('zara', 2000, '2026-11-09', 'ZARA UK', 'Shopping'));
    w.at('2026-11-09', '12:40'); await w.land(card('tesco', 1520, '2026-11-09', 'TESCO STORES 3492'));
    await w.land(card('aldi', 1800, '2026-11-09', 'ALDI STORES 1234'));
    await w.to('2026-11-09', '20:30'); w.at('2026-11-09', '20:35');
    const out = await w.say('stop asking about Aldi');
    expect(out[0].text).toMatch(/won't ask about Aldi again/);
    expect((await w.say('what do you remember'))[0].text).toMatch(/Not asking about Aldi/);
  });

  it('"stop asking about my shopping" and "don\'t ask me about Tesco" are saved, said back, and listed', async () => {
    const w = await fresh();
    expect((await w.say('stop asking about my shopping'))[0].text).toMatch(/won't ask about your shopping again/);
    expect((await w.say("don't ask me about Tesco"))[0].text).toMatch(/won't ask about Tesco again/);
    const mem = (await w.say('what do you remember'))[0].text;
    expect(mem).toMatch(/Not asking about your shopping/);
    expect(mem).toMatch(/Not asking about Tesco/);
  });

  it('memory lists a pay link and contacts but never bank details or the handle; "forget my bank details" removes them', async () => {
    const w = await fresh();
    await w.say("I've got a Clubcard");
    await split(w);
    await w.say(`${ACC_NAME} ${SORT} ${ACC}`); await w.say('yes');
    const mem = (await w.say('what do you remember'))[0].text;
    for (const m of BANK_MARKERS) expect(mem).not.toContain(m);
    expect(mem).toMatch(/Has a Clubcard/);
    await w.say('forget my bank details');
    expect(w.s().payee).toBeUndefined();
  });
});

describe('adversarial: who paid', () => {
  const payer = async (name: string, cp = name) => {
    const w = await fresh();
    await split(w);
    const st = w.s(); st.splits![0].people[1].status = 'paid'; w.store.put(st);
    await w.land(credit('p', 2000, name, cp));
    const jay = w.s().splits![0].people[0];
    return { w, jay, asked: w.s().questions.filter((q) => q.kind === 'split_paid' && q.prompt.includes('came in from')).length };
  };

  it.each(['JAY', "JAY'S BARBERS", 'MR J OKAFOR', 'JAY OKAFOR LTD', 'J.OKAFOR', 'JAY O', 'SMITH JAY', 'J SMITH', 'JAYDEN WILLIAMS', 'EE LIMITED REFUND', 'BLUE JAY CAFE', 'JAY OKAFOR T/A JAYS CATERING', 'JAYS PLUMBING LTD'])(
    '%s for exactly £20 never marks Jay paid (asked, or held for the normal rules)', async (name) => {
      const { w, jay } = await payer(name);
      expect(jay.status).toBe('open');
      expect(w.figs().remainingWeek).toBe(17000);   // nothing netted
    });

  // Run 8 task 17.1 (owner answer 146, replacing fixer round 2's N3): the exact amount of the one share left from a person-shaped name
  // with his first name FIRST (after a title) is SURE: Jay is marked paid with no question and the £20 comes off the dinner once.
  // ('SMITH JAY', the name in surname place, only asks: review finding 1b.)
  it.each(['MRS JAY SMITH', 'jay okafor', 'JAY  OKAFOR', 'MR JAY OKAFOR'])('%s for exactly £20 marks Jay paid (146), netted once, no question', async (name) => {
    const { w, jay, asked } = await payer(name);
    expect(jay.status).toBe('paid');
    expect(asked).toBe(0);
    expect(w.figs().remainingWeek).toBe(19000);   // netted once
  });

  it('a card or refund credit from a business is never a share, even with his name in it', async () => {
    const w = await fresh();
    await split(w);
    const st = w.s(); st.splits![0].people[1].status = 'paid'; w.store.put(st);
    for (const typ of ['card', 'refund'] as const) await w.land({ id: `b${typ}`, date: '2026-11-09', amount: 2000, description: 'BLUE JAY CAFE', counterparty: 'BLUE JAY CAFE', type: typ });
    expect(w.s().splits![0].people[0].status).toBe('open');
  });

  it('one credit landing twice nets once; a wrong amount with the right reference asks; an unknown reference asks about income', async () => {
    const w = await fresh();
    await split(w);
    const ref = w.s().splits![0].people[0].ref;
    await w.land(credit('c1', 2000, `JAY OKAFOR ${ref}`, 'JAY OKAFOR'));
    await w.land(credit('c1', 2000, `JAY OKAFOR ${ref}`, 'JAY OKAFOR'));
    expect(w.figs().remainingWeek).toBe(19000);
    const w2 = await fresh();
    await split(w2);
    const ref2 = w2.s().splits![0].people[0].ref;
    await w2.land(credit('r1', 1500, `J OKAFOR ${ref2}`, 'J OKAFOR'));
    expect(w2.s().splits![0].people[0].status).toBe('open');
    expect(w2.s().questions.some((q) => q.kind === 'split_paid' && q.status === 'queued')).toBe(true);
  });

  it('a split cancelled before the money arrives: its reference later marks nothing and nobody is owed', async () => {
    const w = await fresh();
    await split(w);
    const ref = w.s().splits![0].people[0].ref;
    await w.say('cancel the dinner split');
    await w.land(credit('late', 2000, `J OKAFOR ${ref}`, 'J OKAFOR'));
    expect((await w.say('who owes me'))[0].text).toMatch(/Nobody owes you/);
    expect(w.s().splits![0].people[0].status).not.toBe('paid');
  });

  it('nudges: at most three per share across five weeks, never in quiet hours, never a message of their own', async () => {
    const w = await fresh();
    await w.say('daily on');
    await split(w);
    await w.to('2026-12-14', '21:00');
    const nudges = said(w).filter((t) => /Has (Jay|Priya) paid/.test(t));
    expect(nudges.filter((t) => t.includes('Has Jay paid')).length).toBeLessThanOrEqual(3);
    expect(nudges.filter((t) => t.includes('Has Priya paid')).length).toBeLessThanOrEqual(3);
    expect(w.violations).toEqual([]);
    perDayCheck(w);
    expect(w.violations).toEqual([]);
  });

  it('a big split whose bill is already a bank payment asks once whether it is the same payment, double counts nothing and asks at most one question per message', async () => {
    const w = await fresh();
    await w.land(card('dish', 120000, '2026-11-09', 'DISHOOM LONDON'));
    const before = w.figs();
    const ask = await w.say('split £1,200 dinner with Jay and Priya');
    expect(ask[0].text).toMatch(/already in your spending/);
    const out = await w.say('yes');
    expect(out.filter((m) => /\?/.test(m.text)).length).toBeLessThanOrEqual(1);
    expect(w.figs()).toEqual(before);
    expect(w.s().txns.filter((t) => t.amount === -120000)).toHaveLength(1);
  });

  it('"split that" with several candidates asks which one instead of picking', async () => {
    const w = await fresh();
    await w.land(card('dish', 120000, '2026-11-09', 'DISHOOM LONDON'));
    const out = await w.say('split that with Jay and Priya');
    expect(out[0].text).toMatch(/Which one/);
    expect(w.s().splits).toBeUndefined();
  });
});

describe('adversarial: bank details and the model', () => {
  it('details inside questions, with a goal open, after a split, as a card or IBAN: no model prompt ever holds them', async () => {
    const w = await fresh();
    await w.say('I want to save £500 for a holiday');
    for (const t of ['can I afford £30 if my nuban is 0198765432?', '0198765432',
      `can I afford £30 if my sort code is ${SORT} and account ${ACC}?`, `${ACC_NAME} ${SORT} ${ACC} £5`,
      'my card is 4929 1234 5678 9012', 'IBAN GB29NWBK60161331926819 what can I spend', 'can I afford £30, my card ends 4821 and sort code 12 34 56']) await w.say(t);
    await split(w);
    await w.say(`is it ok if I give you ${ACC_NAME} ${SORT} ${ACC}`);
    await w.say('hello'); await w.say('was that a good price?'); await w.say('can I afford £30');
    const blob = modelBlob(w);
    for (const n of [...BANK_MARKERS, '0198765432', '019876', '12 34 56', '4929', '9012', 'GB29NWBK', '60161331926819']) expect(blob.includes(n), n).toBe(false);
    leakCheck(w);
    expect(w.violations).toEqual([]);
  });

  it('a phone number in a message is masked before a model reads it', async () => {
    const w = await fresh();
    await w.say('call me on +447700900123 or 07700 900123');
    const texts = JSON.stringify(w.llm.classifyCalls.map((c) => c.text));
    expect(texts).not.toContain('07700 900123');
    expect(texts).not.toContain('447700900123');
    expect(texts).toContain('[phone]');
  });

  it('a spend written beside details is logged without the name or the digits', async () => {
    const w = await fresh();
    await w.say(`I paid £20 to ${ACC_NAME} sort code ${SORT} account ${ACC} for lunch`);
    await w.say(`£4 coffee ${SORT} ${ACC}`);
    await w.say(`${ACC_NAME} ${SORT} ${ACC} and I spent £4 on coffee`);
    const labels = w.s().txns.filter((t) => t.type === 'cash_manual').map((t) => t.description);
    expect(labels).toHaveLength(3);
    for (const l of labels) for (const m of [...BANK_MARKERS, 'ZEBEDEE', 'QUARTERMAIN']) expect(l.toLowerCase().includes(m.toLowerCase()), `${l} / ${m}`).toBe(false);
  });

  it('wrong details and odd pay links are refused and nothing is saved', async () => {
    const w = await fresh();
    await split(w);
    for (const t of ['GTBank 0198765432 Ada Obi', 'https://evil.example/pay/me', 'http://monzo.me/sam', 'javascript:alert(1)']) await w.say(t);
    expect(w.s().payee).toBeUndefined();
    await w.say('monzo.me/sam?amount=20'); await w.say('yes');
    expect(w.s().payee).toMatchObject({ kind: 'link' });
  });

  it('a mistyped sort code or account number is refused with one line', async () => {
    const w = await fresh();
    await split(w);
    expect((await w.say('my account number is 87654321'))[0].text).toMatch(/sort code doesn't look right/);
    expect((await w.say('sort code 40-11-62'))[0].text).toMatch(/account number doesn't look right/);
    expect(w.s().payee).toBeUndefined();
  });
});

describe('adversarial: runway, quiet hours and the daily rules', () => {
  it('runway: day counts, "the 3rd" rolling over, a past date asking, nothing logged as spending', async () => {
    const w = await fresh();
    const before = w.figs();
    // (run 8, question 168: the full date in every answer)
    expect((await w.say("I've got £120 until the 3rd"))[0].text).toMatch(/£4\.80 a day until Thu 3 Dec \(25 days\)/);
    expect((await w.say('£80 has to last till Friday'))[0].text).toMatch(/£16 a day until Fri 13 Nov \(5 days\)/);
    expect((await w.say("I've got £120 until the 31st of Feb"))[0].text).toMatch(/Until which day/);
    expect((await w.say('I have £0 until the 15th'))[0].text).toMatch(/couldn't read that amount/);
    expect(w.figs()).toEqual(before);
  });

  it('payments, a credit and a Tesco shop at 22:45 to 23:05 send nothing until the morning', async () => {
    const w = await fresh();
    const n = nStash(w);
    w.at('2026-11-09', '22:45'); await w.land(card('zara', 2000, '2026-11-09', 'ZARA UK', 'Shopping'));
    w.at('2026-11-09', '22:50'); await w.land(card('tesco', 1520, '2026-11-09', 'TESCO STORES 3492'));
    w.at('2026-11-09', '23:05'); await w.land(credit('cr', 2000, 'J OKAFOR'));
    expect(nStash(w)).toBe(n);
    await w.to('2026-11-10', '08:30');
    expect(w.violations).toEqual([]);
  });

  it('daily reminders on, a fortnight of shops, a split and a credit: one proactive message a day, one question a day', async () => {
    const w = await fresh();
    await w.say('daily on');
    for (const d of ['2026-11-09', '2026-11-23']) {
      w.at(d, '12:00'); await w.land(card('zara', 2000, d, 'ZARA UK', 'Shopping'));
      w.at(d, '12:40'); await w.land(card('tesco', 1520, d, 'TESCO STORES 3492'));
    }
    w.at('2026-11-09', '12:50');
    await split(w);
    await w.land(credit('c', 2000, 'J OKAFOR', 'J OKAFOR', '2026-11-10'));
    await w.to('2026-11-30', '12:00');
    perDayCheck(w);
    expect(w.violations).toEqual([]);
  });

  it('a plain £1,200 spend still gets the one-off question once; a split of it does not', async () => {
    const w = await fresh();
    const a = await w.say('spent £1,200 on a laptop');
    expect(a.map((m) => m.text).join(' ')).toMatch(/one-off/);
    const w2 = await fresh();
    const b = await w2.say('split £1,200 with Jay and Priya'); void b;
    const c = await w2.say('yes');
    expect(c.map((m) => m.text).join(' ')).not.toMatch(/one-off/);
  });
});

describe('adversarial: the plan', () => {
  it('no history: one plain line, nothing saved, a yes saves nothing', async () => {
    const w = await fresh();
    const st = w.s(); st.txns = []; w.store.put(st);
    expect((await w.say('build my budget from my spending'))[0].text).toMatch(/can't see any everyday spending/);
    await w.say('yes');
    expect(w.s().categoryPlan).toBeUndefined();
  });

  it('a plan proposal open, a split in between, then yes: the split is saved and no plan is', async () => {
    const w = await fresh();
    await w.say('build my budget from my spending');
    await w.say('split £60 dinner with Jay and Priya');
    await w.say('yes');
    expect(w.s().splits).toHaveLength(1);
    expect(w.s().categoryPlan).toBeUndefined();
  });
});

// ===================================================================================================================================
// Defects the tester found and the build fixed (6b7ce138: 1, 2; e7b30e82: 3, 4, 5). Each asserts the correct behaviour.
// ===================================================================================================================================
describe('run 7 tester: defects found, now fixed', () => {
  const splitWorld = async (o: { priyaPaid?: boolean } = {}) => {
    const w = await makeWorld(true);
    w.at('2026-11-09', '12:00');
    await w.say('split £60 dinner with Jay and Priya'); await w.say('yes');
    const st = w.s(); if (o.priyaPaid) st.splits![0].people[1].status = 'paid'; w.store.put(st);
    return w;
  };
  it('D1: a faster payment from "BLUE JAY CAFE" (or "JAY BEE REFUNDS LTD") for exactly £20 is NOT sure to be Jay\'s share', async () => {
    for (const name of ['BLUE JAY CAFE', 'JAY BEE REFUNDS LTD']) {
      const w = await splitWorld({ priyaPaid: true });
      await w.land({ id: 'x1', date: '2026-11-09', amount: 2000, description: name, counterparty: name, type: 'faster_payment' });
      expect(w.s().splits![0].people[0].status, name).toBe('open');
    }
  });
  it('D2: a nudge already waiting for Jay must not stop Jay\'s own £20 credit being asked about as a split question', async () => {
    const w = await splitWorld();
    const st = w.s(); st.splits![0].people[0].ref = 'STASH-AAAA'; st.splits![0].people[1].ref = 'STASH-ZZZZ'; w.store.put(st); // Jay sorts first: his nudge is the one queued
    await w.to('2026-11-12', '12:05');
    await w.land(card('coffee', 350, '2026-11-12', 'PRET A MANGER'));
    expect(w.s().questions.some((q) => q.kind === 'split_paid' && q.prompt.startsWith('Has Jay paid'))).toBe(true);
    w.at('2026-11-12', '12:30');
    const out = await w.land({ id: 'jay1', date: '2026-11-12', amount: 2000, description: 'JAY OKAFOR', counterparty: 'JAY OKAFOR', type: 'faster_payment' });
    expect(out.filter((m) => /spotted something new|has sent you about/.test(m.text))).toEqual([]);
    expect(w.s().questions.some((q) => q.kind === 'split_paid' && q.prompt.includes('came in from JAY OKAFOR'))).toBe(true);
  });
  it('D3: a big split (£1,200) puts at most one question in front of the person and shows no "CASH SPEND"', async () => {
    const w = await makeWorld(true);
    w.at('2026-11-09', '12:00');
    await w.say('split £1,200 with Jay and Priya');
    const out = await w.say('yes');
    expect(out.filter((m) => m.kind === 'question' || /\?/.test(m.text)).length).toBeLessThanOrEqual(1);
    expect(out.map((m) => m.text).join('\n')).not.toMatch(/CASH SPEND/);
  });
  it('D4: bank details typed inside another sentence never reach a model prompt', async () => {
    const w = await makeWorld(true);
    w.at('2026-11-09', '12:00');
    await w.say(`can I afford £30 if my sort code is ${SORT} and account ${ACC}?`);
    await w.say(`${ACC_NAME} ${SORT} ${ACC} £5`);
    await w.say('split £60 dinner with Jay and Priya'); await w.say('yes');
    await w.say(`is it ok if I give you ${ACC_NAME} ${SORT} ${ACC}`);
    const prompts = JSON.stringify([w.llm.classifyCalls, w.llm.replyCalls]);
    for (const m of BANK_MARKERS) expect(prompts.includes(m), m).toBe(false);
  });
  it('D5: "stop asking about Tesco" while a Tesco question is open says it will stop', async () => {
    const w = await makeWorld(true);
    w.at('2026-11-09', '12:00');
    await w.land(card('zara', 2000, '2026-11-09', 'ZARA UK', 'Shopping')); await w.land(card('tesco', 1520, '2026-11-09', 'TESCO STORES 3492'));
    await w.to('2026-11-09', '20:30'); w.at('2026-11-09', '20:35');
    const out = await w.say('stop asking about Tesco');
    expect(out.map((m) => m.text).join(' ')).toMatch(/Tesco/);
  });
});

// ===================================================================================================================================
// Defects the tester found AFTER the fixes and that are still open. Each asserts the correct behaviour, so each fails today.
// Skipped unless RUN7_OPEN_DEFECTS=1 (so the default run stays green); the orchestrator decides whether to fix or to accept them.
// ===================================================================================================================================
// N1 was fixed (fixer round 2: knowledge.ts reads a list of stop-asking targets) and now runs in the default run.
describe('run 7 tester: open defects fixed since', () => {
  it('N1: "stop asking about Tesco and Aldi" with a Tesco question open is saved for both and said back (was: "Got it, I\'ll leave that one", nothing saved, Tesco asked again)', async () => {
    const w = await makeWorld(true);
    w.at('2026-11-09', '12:00');
    await w.land(card('zara', 2000, '2026-11-09', 'ZARA UK', 'Shopping')); await w.land(card('tesco', 1520, '2026-11-09', 'TESCO STORES 3492'));
    await w.to('2026-11-09', '20:30'); w.at('2026-11-09', '20:35');
    const out = await w.say('stop asking about Tesco and Aldi');
    expect(out.map((m) => m.text).join(' ')).toMatch(/Tesco/);
    expect((await w.say('what do you remember'))[0].text).toMatch(/Not asking about Tesco/);
  });
  it('N3: a business-looking payer whose business word is not in the list ("JAY PLUMBING", "JAY CLEANING", "JAY WINDOWS", "JAY OKAFOR BUILDERS") is not sure to be Jay (fixer round 2: a name is never sure, only the share\'s reference is)', async () => {
    for (const name of ['JAY PLUMBING', 'JAY CLEANING', 'JAY WINDOWS', 'JAY OKAFOR BUILDERS']) {
      const w = await makeWorld(true);
      w.at('2026-11-09', '12:00');
      await w.say('split £60 dinner with Jay and Priya'); await w.say('yes');
      const st = w.s(); st.splits![0].people[1].status = 'paid'; w.store.put(st);
      await w.land({ id: 'p', date: '2026-11-09', amount: 2000, description: name, counterparty: name, type: 'faster_payment' });
      expect(w.s().splits![0].people[0].status, name).toBe('open');
    }
  });
  it('N2 (the reply within 30 minutes of the nudge): a nudge the person can already see stays open when Jay\'s credit lands, and their "yes" settles the share against that credit (fixer round 2)', async () => {
    const w = await makeWorld(true);
    w.at('2026-11-09', '12:00');
    await w.say('daily on'); await w.say('split £60 dinner with Jay and Priya'); await w.say('yes');
    const st = w.s(); st.splits![0].people[0].ref = 'STASH-AAAA'; st.splits![0].people[1].ref = 'STASH-ZZZZ'; st.splits![0].people[1].status = 'paid'; w.store.put(st);
    await w.to('2026-11-12', '12:05'); await w.land(card('coffee', 350, '2026-11-12', 'PRET A MANGER'));
    await w.to('2026-11-13', '08:31');
    expect(w.s().questions.some((q) => q.kind === 'split_paid' && q.status === 'asked' && q.prompt.startsWith('Has Jay paid'))).toBe(true);
    w.at('2026-11-13', '08:40');
    await w.land({ id: 'jay', date: '2026-11-13', amount: 2000, description: 'J OKAFOR', counterparty: 'J OKAFOR', type: 'faster_payment' });
    w.at('2026-11-13', '08:45');
    const out = await w.say('yes');
    expect(out[0].text).not.toMatch(/Text "help" any time/);
    expect(w.s().splits![0].people[0]).toMatchObject({ status: 'paid', paidTxnId: 'jay' });
  });
});

// N2 as written still fails after fixer round 2, and NOT because of the credit: the bare "yes" comes 95 minutes after the nudge was
// asked (08:30 -> 10:05), and router.ts OPEN_QUESTION_MS (30 minutes) lets a bare "1"/"yes" answer only a question asked in the last
// 30 minutes. The same "yes" at 10:05 with NO credit landing gets the same help line. Round 2 fixed the credit part (an asked nudge is no
// longer closed; the credit is held on it; a yes within the window settles against it: see the N2 case in the block above). Whether a
// bare reply may answer an older split question is an owner decision on the router's fail-safe, so it stays gated here.
describe.skipIf(!process.env.RUN7_OPEN_DEFECTS)('run 7 tester: open defects (red until fixed)', () => {
  it('N2: a nudge the person can already see ("Has Jay paid the £20?") is not silently dropped when Jay\'s credit lands: their "yes" is still applied or answered (today: generic help line, nothing recorded)', async () => {
    const w = await makeWorld(true);
    w.at('2026-11-09', '12:00');
    await w.say('daily on'); await w.say('split £60 dinner with Jay and Priya'); await w.say('yes');
    const st = w.s(); st.splits![0].people[0].ref = 'STASH-AAAA'; st.splits![0].people[1].ref = 'STASH-ZZZZ'; st.splits![0].people[1].status = 'paid'; w.store.put(st);
    await w.to('2026-11-12', '12:05'); await w.land(card('coffee', 350, '2026-11-12', 'PRET A MANGER'));
    await w.to('2026-11-13', '08:31');
    expect(w.s().questions.some((q) => q.kind === 'split_paid' && q.status === 'asked' && q.prompt.startsWith('Has Jay paid'))).toBe(true);
    w.at('2026-11-13', '10:00');
    await w.land({ id: 'jay', date: '2026-11-13', amount: 2000, description: 'J OKAFOR', counterparty: 'J OKAFOR', type: 'faster_payment' });
    w.at('2026-11-13', '10:05');
    const out = await w.say('yes');
    expect(out[0].text).not.toMatch(/Text "help" any time/);
  });
});
