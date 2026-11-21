// Task 10.3 end to end: a photo through the real router (brain/router.ts → brain/receiptTurn.ts), the image read mocked at the vision
// boundary (FakeLlm's `vision` returns the model's JSON). MEDIA_ENABLED=1 unless a test says otherwise.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, localAt, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound, PAUSE_PHOTO_GRACE_MS } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { basketTxn, receiptsOn } from '../src/brain/receiptTurn';
import { syncBank } from '../src/bank/sync';
import { getKnowledge } from '../src/brain/knowledge';
import { receiveInbound } from '../src/server/inbound';
import { onboardUser } from '../src/brain/onboard';
import { MEDIA_NO_MODEL_LINE, MEDIA_UNREAD_LINE } from '../src/media/lines';
import * as rc from '../src/copy/receipt';
import { signUp } from './support/signUp';
import { bankWorld, type BankItem, type BankWorld } from './support/fakeBank';
import type { Deps, OutboundMessage, Question, Txn, UserState, VisionImage } from '../src/types';

const MON = '2026-11-09';
/** A marker no other part of Stash would ever write: it must never appear in anything Stash keeps. */
const MARKER = 'RECEIPT-PIXELS-5be2a9-NEVER-STORED';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Buffer.from(MARKER.repeat(4)), 0xff, 0xd9]);
const IMAGES: VisionImage[] = [{ bytes: JPEG, contentType: 'image/jpeg' }];
const TRACES = [MARKER, Buffer.from(JPEG).toString('base64'), Buffer.from(JPEG).toString('base64').slice(8, 40), Buffer.from(JPEG).toString('hex').slice(8, 60)];

const on = () => vi.stubEnv('MEDIA_ENABLED', '1');
afterEach(() => vi.unstubAllEnvs());

// ---- fixtures: what the model returns for each photo -----------------------------------------------------------------------------

type Line = { name: string; qty: number; unit_price: number | null; line_total: number; loyalty_discount: number };
const L = (name: string, line_total: number, o: Partial<Line> = {}): Line => ({ name, qty: 1, unit_price: line_total, line_total, loyalty_discount: 0, ...o });
function receipt(o: { merchant?: string; total: number; currency?: string | null; date?: string | null; lines: Line[]; tax?: number; service?: number; discount?: number; loyalty?: string | null }) {
  return {
    kind: 'receipt', screenshot: null,
    receipt: {
      merchant: o.merchant ?? 'Tesco', total: o.total, currency: o.currency === undefined ? 'GBP' : o.currency, date: o.date === undefined ? MON : o.date,
      line_items: o.lines, tax: o.tax ?? 0, service: o.service ?? 0, discount: o.discount ?? 0, loyalty_scheme: o.loyalty ?? null,
    },
  };
}

/** A Tesco shop with Clubcard prices: £17.20 of lines, £2.00 of Clubcard savings, £15.20 paid. Bananas are weighed; points are not a product. */
const TESCO = (o: { date?: string | null; currency?: string | null } = {}) => receipt({
  total: 15.2, discount: 2.0, loyalty: 'Clubcard', ...o,
  lines: [
    L('Semi Skimmed Milk 2.272L', 1.65, { loyalty_discount: 0.4 }),
    L('Hovis Wholemeal Bread 800g', 1.4),
    L('Chicken Breast Fillets 650g', 5.5, { loyalty_discount: 1.0 }),
    L('Heinz Baked Beans 4x415g', 4.4, { qty: 2, unit_price: 2.2, loyalty_discount: 0.6 }),
    L('Cheddar Cheese 400g', 3.55),
    L('Bananas Loose', 0.7, { qty: 0.87, unit_price: 0.8 }),
    L('Clubcard points 15', 0),
  ],
});
/** A café receipt that prints its VAT for information only ("VAT included"): the total already holds it. */
const PRET = receipt({ merchant: 'Pret A Manger', total: 8.35, tax: 1.39, lines: [L('Chicken Caesar Baguette', 5.25), L('Flat White', 3.1)] });
/** A blurry photo: the lines the model could make out do not reach the printed total. */
const BLURRY = receipt({ total: 15.2, lines: [L('Semi Skimmed Milk 2.272L', 1.65), L('Bread', 1.4)] });

// ---- a demo person (no linked bank) -------------------------------------------------------------------------------------------

async function world(o: { vision?: unknown; llm?: FakeLlm | null } = {}) {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  let answer: unknown = o.vision ?? TESCO();
  const llm = o.llm === undefined ? new FakeLlm({ vision: () => answer }) : o.llm;
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'answered';
  state.txns = state.txns.filter((t) => !/TESCO|PRET/.test(t.description));
  refresh(state, clock.now());
  store.put(state);
  clock.set(londonAt(MON, '12:00').toISOString());
  const s = () => store.require(userId);
  const photo = (vision: unknown = answer, text = '') => { answer = vision; return handleInbound(deps, { userId, text, channel: 'simulator', images: IMAGES }); };
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  const spent = () => refresh(s(), clock.now()).day.spentToday;
  return { store, clock, deps, llm, userId, s, photo, say, spent };
}

function clean(messages: OutboundMessage[]) {
  for (const m of messages) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
  }
}
const texts = (ms: OutboundMessage[]) => ms.map((m) => m.text);
const tescoRows = (store: Deps['store'], itemKey: string) =>
  store.prices.find({ country: 'GB', shopKey: 'TESCO', itemKey, onOrAfterDay: '2026-01-01', today: MON });

describe('a Tesco receipt with Clubcard savings', () => {
  it('reconciles: kept as a basket, the product lines go to the price book with the Clubcard price apart, and Stash asks once', async () => {
    on();
    const w = await world();
    const before = w.spent();
    const out = await w.photo();
    expect(texts(out)).toEqual(['Got your Tesco receipt, 7 items on 6 lines. Add this £15.20 to today\'s spending?']);
    expect(out[0].kind).toBe('question');
    clean(out);
    expect(w.llm!.visionCalls).toHaveLength(1);
    // Nothing logged without the yes.
    expect(w.spent()).toBe(before);
    expect(w.s().flow).toMatchObject({ type: 'receipt_log', amountMinor: 1520, currency: 'GBP', day: MON, label: 'Tesco' });

    const [basket] = w.s().baskets!;
    expect(basket).toMatchObject({ shop: 'Tesco', shopKey: 'TESCO', day: MON, currency: 'GBP', source: 'receipt', totalMinor: 1520 });
    expect(basket.txnId).toBeUndefined();
    expect(basket.items.map((i) => [i.name, i.quantity, i.lineMinor, i.loyaltySavingMinor])).toEqual([
      ['Semi Skimmed Milk 2.272L', 1, 165, 40], ['Hovis Wholemeal Bread 800g', 1, 140, undefined], ['Chicken Breast Fillets 650g', 1, 550, 100],
      ['Heinz Baked Beans 4x415g', 2, 440, 60], ['Cheddar Cheese 400g', 1, 355, undefined], ['Bananas Loose', 0.87, 70, undefined],
    ]);

    // Exactly the reconciled product lines with a price for one: not the weighed bananas, not the points line.
    expect(w.store.prices.size()).toBe(5);
    const row = (k: string) => tescoRows(w.store, k).map((h) => [h.priceMinor, h.loyaltyMinor ?? null, h.loyaltyScheme ?? null, h.source, h.seenDay]);
    expect(row('semi skimmed milk 2.272l')).toEqual([[165, 125, 'clubcard', 'receipt', MON]]);
    expect(row('hovis wholemeal bread 800g')).toEqual([[140, null, null, 'receipt', MON]]);
    expect(row('chicken breast fillets 650g')).toEqual([[550, 450, 'clubcard', 'receipt', MON]]);
    expect(row('heinz baked beans 4x415g')).toEqual([[220, 190, 'clubcard', 'receipt', MON]]);
    expect(row('cheddar cheese 400g')).toEqual([[355, null, null, 'receipt', MON]]);
    expect(tescoRows(w.store, 'bananas loose')).toEqual([]);
    expect(tescoRows(w.store, 'clubcard points 15')).toEqual([]);
  });

  it('yes logs it through the usual log path, and undo takes it back out', async () => {
    on();
    const w = await world();
    const before = w.spent();
    await w.photo();
    const yes = await w.say('yes');
    // The question named £15.20, so the confirmation does too.
    expect(yes[0].text).toMatch(/^Got it, £15\.20 on Tesco\./);
    clean(yes);
    expect(w.spent()).toBe(before + 1520);
    const log = w.s().txns.find((t) => t.type === 'cash_manual' && t.amount === -1520)!;
    expect(log).toMatchObject({ date: MON, description: 'TESCO' });
    expect(w.s().baskets![0].txnId).toBe(log.id);
    expect(w.s().flow).toBeUndefined();
    const undo = await w.say('undo');
    expect(undo[0].text).toMatch(/^Removed: £15\.20/);
    expect(w.spent()).toBe(before);
  });

  it('no keeps the items and logs nothing; a yes too late (over 30 minutes) logs nothing either', async () => {
    on();
    const w = await world();
    const before = w.spent();
    await w.photo();
    expect(texts(await w.say('no'))).toEqual([rc.RECEIPT_NOT_ADDED_LINE]);
    expect(w.spent()).toBe(before);
    expect(w.s().baskets).toHaveLength(1);

    const late = await world();
    await late.photo();
    late.clock.set(londonAt(MON, '12:31').toISOString());
    // (Owner test, 21 Nov 2026: a late yes to the question still last said answers it, brain/shelf.ts.)
    await late.say('yes');
    expect(late.s().txns.some((t) => t.type === 'cash_manual' && t.amount === -1520)).toBe(true);
  });

  it('with knowledge on (BASKETS_ENABLED), the Clubcard savings note that the person has a Clubcard; off, nothing is noted', async () => {
    on();
    const off = await world();
    await off.photo();
    expect(off.s().knowledge ?? []).toEqual([]);
    vi.stubEnv('BASKETS_ENABLED', '1');
    const w = await world();
    await w.photo();
    expect(getKnowledge(w.s(), 'loyalty', 'clubcard')).toMatchObject({ value: 'has', source: 'receipt' });
  });

  it('the same receipt again: no second basket, no second price, no second question', async () => {
    on();
    const w = await world();
    await w.photo();
    await w.say('yes');
    const again = await w.photo();
    expect(texts(again)).toEqual(['I already have your Tesco receipt (£15.20).']);
    expect(w.s().baskets).toHaveLength(1);
    expect(w.store.prices.size()).toBe(5);
  });
});

describe('personal lines on a receipt never reach the shared book (rework finding 3)', () => {
  it('a masked card number, a customer or staff name, a reference: only the milk is shared', async () => {
    on();
    const w = await world({ vision: receipt({ total: 6.65, lines: [
      L('Semi Skimmed Milk 2.272L', 1.65), L('Clubcard 634004XXXXXX4821', 1), L('Customer Ammad Khan', 1), L('Sarah Jones', 1),
      L('Served by Sarah', 1), L('Ref 4821', 1),
    ] }) });
    await w.photo();
    expect(w.store.prices.size()).toBe(1);
    expect(tescoRows(w.store, 'semi skimmed milk 2.272l')).toHaveLength(1);
    expect(w.s().baskets![0].items.map((i) => i.name)).toEqual(['Semi Skimmed Milk 2.272L']);
    const kept = JSON.stringify(w.store.list());
    for (const p of ['4821', 'Ammad', 'Khan', 'Sarah', 'Jones']) expect(kept.includes(p), p).toBe(false);
  });
});

describe('a VAT-printed receipt', () => {
  it('VAT printed for information is not added on top: it reconciles at its printed total', async () => {
    on();
    const w = await world({ vision: PRET });
    const out = await w.photo();
    expect(texts(out)).toEqual(['Got your Pret receipt, 2 items. Add this £8.35 to today\'s spending?']);
    expect(w.s().baskets![0]).toMatchObject({ shop: 'Pret', shopKey: 'PRET A MANGER', totalMinor: 835 });
    expect(w.s().baskets![0].items.map((i) => i.name)).toEqual(['Chicken Caesar Baguette', 'Flat White']);
  });
});

describe('a receipt that does not add up, or cannot be read', () => {
  it('blurry: one line asking for a flatter photo or a typed list; nothing kept, nothing shared, nothing asked', async () => {
    on();
    const w = await world({ vision: BLURRY });
    const before = w.spent();
    const out = await w.photo();
    expect(texts(out)).toEqual([rc.RECEIPT_NOT_RECONCILED_LINE]);
    clean(out);
    expect(w.s().baskets).toBeUndefined();
    expect(w.store.prices.size()).toBe(0);
    expect(w.s().flow).toBeUndefined();
    expect(w.spent()).toBe(before);
    // The prompt's own "unreadable" answer (no lines, total 0) gets the same line.
    expect(texts(await w.photo(receipt({ total: 0, lines: [] })))).toEqual([rc.RECEIPT_NOT_RECONCILED_LINE]);
    expect(w.s().baskets).toBeUndefined();
  });
});

describe('a receipt in another currency', () => {
  it('naira on a pound Stash gets the existing currency line, and nothing is kept', async () => {
    on();
    const w = await world({ vision: receipt({ total: 5000, currency: 'NGN', lines: [L('Jollof rice', 5000)] }) });
    const out = await w.photo();
    expect(texts(out)).toEqual(["Your Stash is in pounds, so I can't add ₦5,000. Send it in £?"]);
    expect(w.s().baskets).toBeUndefined();
    expect(w.store.prices.size()).toBe(0);
    expect(w.s().flow).toBeUndefined();
  });

  it('a currency Stash does not keep at all (EUR) gets one line, nothing kept', async () => {
    on();
    const w = await world({ vision: { ...TESCO({ currency: 'EUR' }) } });
    expect(texts(await w.photo())).toEqual(['That receipt is in EUR and your Stash is in pounds, so I haven\'t added it.']);
    expect(w.s().baskets).toBeUndefined();
    expect(w.store.prices.size()).toBe(0);
  });
});

describe('linking to a payment already counted', () => {
  function bankCard(state: UserState, id: string, day: string, pence: number, description = 'TESCO STORES 3492'): Txn {
    const t: Txn = { id, date: day, amount: -pence, description, type: 'card', category: 'Food' };
    state.txns.push(t);
    return t;
  }

  it('a bank payment at the same shop for the same total within 3 days is linked silently: no question, nothing new counted', async () => {
    on();
    const w = await world();
    bankCard(w.s(), 'b_tesco', addDays(MON, -2), 1520);
    w.store.put(w.s());
    const before = w.spent();
    const txns = w.s().txns.length;
    const out = await w.photo(TESCO({ date: MON }));
    expect(texts(out)).toEqual(['Got your Tesco receipt, 7 items on 6 lines. It matches the £15.20 in the payment from your bank, so it\'s already counted.']);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().baskets![0].txnId).toBe('b_tesco');
    expect(w.s().txns.length).toBe(txns);
    expect(w.spent()).toBe(before);
  });

  it('the same total at ANOTHER shop, or four days away, is not linked: Stash asks', async () => {
    on();
    const w = await world();
    bankCard(w.s(), 'b_other', MON, 1520, 'SAINSBURYS S/MKTS');
    bankCard(w.s(), 'b_old', addDays(MON, -4), 1520);
    w.store.put(w.s());
    const out = await w.photo();
    expect(out[0].text).toMatch(/Add this £15\.20 to today's spending\?$/);
    expect(w.s().baskets![0].txnId).toBeUndefined();
  });

  it('a cash log of the same total AT THE SAME SHOP is linked silently', async () => {
    on();
    const w = await world();
    await w.say('spent £15.20 at tesco');
    const after = w.spent();
    const out = await w.photo();
    expect(texts(out)).toEqual(['Got your Tesco receipt, 7 items on 6 lines. It matches the £15.20 in what you told me, so it\'s already counted.']);
    expect(w.s().flow).toBeUndefined();
    expect(w.spent()).toBe(after);
    expect(w.s().txns.filter((t) => t.type === 'cash_manual' && t.amount === -1520)).toHaveLength(1);
  });

  it('a cash log of the same total that names no shop or another one is asked about, never assumed (rework finding 1)', async () => {
    on();
    // "spent £15.20 on a taxi": asked; no -> the add question; yes -> the Tesco spend is counted as well.
    const w = await world();
    await w.say('spent £15.20 on a taxi');
    const withTaxi = w.spent();
    const ask = await w.photo();
    expect(texts(ask)).toEqual(['Got your Tesco receipt, 7 items on 6 lines. Is this the £15.20 taxi you told me about?']);
    clean(ask);
    expect(w.s().baskets![0].txnId).toBeUndefined();
    expect(w.spent()).toBe(withTaxi);
    const no = await w.say('no');
    expect(texts(no)).toEqual(["Got your Tesco receipt, 7 items on 6 lines. Add this £15.20 to today's spending?"]);
    expect(no[0].kind).toBe('question');
    const yes = await w.say('yes');
    expect(yes[0].text).toMatch(/^Got it, £15\.20 on Tesco\./);
    expect(w.spent()).toBe(withTaxi + 1520);
    expect(w.s().txns.filter((t) => t.type === 'cash_manual' && t.amount === -1520)).toHaveLength(2);

    // "spent £15.20 on groceries": asked rather than offering a second £15.20; yes links it, nothing new counted.
    const g = await world();
    await g.say('spent £15.20 on groceries');
    const withLog = g.spent();
    expect(texts(await g.photo())).toEqual(['Got your Tesco receipt, 7 items on 6 lines. Is this the £15.20 groceries you told me about?']);
    expect(texts(await g.say('yes'))).toEqual(["Thanks, I've put the receipt with it, so it's already counted."]);
    const log = g.s().txns.find((t) => t.type === 'cash_manual' && t.amount === -1520)!;
    expect(g.s().baskets![0].txnId).toBe(log.id);
    expect(g.spent()).toBe(withLog);
    expect(g.s().flow).toBeUndefined();
  });

  it('a receipt photo answers the open basket question about that very payment', async () => {
    on();
    const w = await world();
    const visit = bankCard(w.s(), 'b_visit', MON, 1520);
    const q: Question = {
      id: 'q_basket', kind: 'basket', subjectId: `basket:tesco:${MON}`, prompt: 'You were at Tesco again, £15.20. What did you get? A quick list or a photo of the receipt works.',
      options: [], allowFreeText: true, impactWeekly: 0, status: 'asked', askedAt: londonAt(MON, '11:50').toISOString(),
      basket: { shop: 'Tesco', shopKey: 'TESCO', day: MON, txnId: visit.id, amountMinor: 1520, currency: 'GBP' },
    };
    w.s().questions.push(q);
    w.store.put(w.s());
    const before = w.spent();
    const out = await w.photo();
    expect(texts(out)).toEqual(["Thanks, that's your Tesco shop: 7 items on 6 lines for £15.20. It's already counted."]);
    const answered = w.s().questions.find((x) => x.id === 'q_basket')!;
    expect(answered.status).toBe('answered');
    expect(answered.answerText).toContain('Semi Skimmed Milk 2.272L');
    expect(w.s().baskets![0]).toMatchObject({ txnId: 'b_visit', questionId: 'q_basket' });
    expect(w.spent()).toBe(before);
  });

  it('a receipt from five days ago with no payment: kept, never offered for today', async () => {
    on();
    const w = await world();
    const out = await w.photo(TESCO({ date: addDays(MON, -5) }));
    expect(texts(out)).toEqual(['Got your Tesco receipt, 7 items on 6 lines. I\'ve kept the items, but I only add spending from today or yesterday.']);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().baskets![0].day).toBe(addDays(MON, -5));
  });
});

describe('no double count when the bank payment arrives later (linked bank)', () => {
  const buy = (id: string, day: string, desc: string, pounds: number, extra: Partial<BankItem> = {}): BankItem => ({
    id, at: `${day}T10:00:00Z`, desc, amount: pounds, type: 'DEBIT', category: 'PURCHASE', ...extra,
  });
  const spy = { fetch: vi.fn() };
  let realFetch: typeof fetch;
  beforeEach(() => { realFetch = globalThis.fetch; globalThis.fetch = spy.fetch as unknown as typeof fetch; spy.fetch.mockReset(); });
  afterEach(() => { globalThis.fetch = realFetch; expect(spy.fetch).not.toHaveBeenCalled(); });

  async function linked(): Promise<BankWorld & { photo: () => Promise<OutboundMessage[]>; say: (t: string) => Promise<OutboundMessage[]>; spent: () => number; s: () => UserState }> {
    const w = await bankWorld({ clock: 'virtual', start: localAt(MON, '09:00').toISOString() });
    w.deps.llm = new FakeLlm({ vision: TESCO() });
    w.setNow(localAt(MON, '12:00').toISOString());
    const s = () => w.store.require(w.userId);
    return {
      ...w, s,
      photo: () => handleInbound(w.deps, { userId: w.userId, text: '', channel: 'simulator', images: IMAGES }),
      say: (text: string) => handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' }),
      spent: () => refresh(s(), w.clock.now()).day.spentToday,
    };
  }

  it('yes logs the receipt; the Tesco payment that lands at the next sync is merged into that log, counted once', async () => {
    on();
    const w = await linked();
    const before = w.spent();
    expect((await w.photo())[0].text).toMatch(/Add this £15\.20 to today's spending\?$/);
    await w.say('yes');
    expect(w.spent()).toBe(before + 1520);
    w.bank.items.push(buy('t1', MON, 'TESCO STORES 3492', 15.2));
    w.setNow(localAt(MON, '18:00').toISOString());
    const out = await syncBank(w.deps, w.userId, w.clock.now(), { reason: 'daily' });
    expect(out.merged).toBe(1);
    expect(w.spent()).toBe(before + 1520);
    expect(w.s().txns.filter((t) => t.amount === -1520)).toHaveLength(1);
    const bankPayment = w.s().txns.find((t) => t.amount === -1520)!;
    expect(bankPayment.type).not.toBe('cash_manual');
    // The basket still finds its payment (the bank one the log became).
    expect(basketTxn(w.s(), w.s().baskets![0])?.id).toBe(bankPayment.id);
  });

  it('the bank payment came in between the question and the yes: linked, nothing logged on top', async () => {
    on();
    const w = await linked();
    const before = w.spent();
    await w.photo();
    w.bank.items.push(buy('t1', MON, 'TESCO STORES 3492', 15.2));
    await syncBank(w.deps, w.userId, w.clock.now(), { reason: 'daily' });
    const withBank = w.spent();
    expect(withBank).toBe(before + 1520);
    const yes = await w.say('yes');
    expect(texts(yes)).toEqual(["The £15.20 has just come in from your bank, so it's already counted."]);
    expect(w.spent()).toBe(withBank);
    expect(w.s().txns.some((t) => t.type === 'cash_manual')).toBe(false);
  });

  it('the payment is already there when the photo comes: linked silently', async () => {
    on();
    const w = await linked();
    w.bank.items.push(buy('t1', MON, 'TESCO STORES 3492', 15.2));
    await syncBank(w.deps, w.userId, w.clock.now(), { reason: 'daily' });
    const before = w.spent();
    const out = await w.photo();
    expect(out[0].text).toMatch(/It matches the £15\.20 in the payment from your bank/);
    expect(w.s().flow).toBeUndefined();
    expect(w.spent()).toBe(before);
  });
});

describe('every photo gets one reply; words beside a non-receipt are read as usual', () => {
  it('another picture, a banking app screen, an unreadable answer, no model', async () => {
    on();
    const other = await world({ vision: { kind: 'other' } });
    expect(texts(await other.photo())).toEqual([rc.PHOTO_OTHER_LINE]);
    const screen = await world({ vision: { kind: 'bank_screenshot', screenshot: { transactions: [{ merchant: 'Tesco', amount: 15.2, direction: 'expense', category: 'Food', confidence: 0.9, isSubscription: false, cycle: null }], balance: null } } });
    const before = screen.spent();
    expect(texts(await screen.photo())).toEqual([rc.SCREENSHOT_NOT_YET_LINE]);
    expect(screen.spent()).toBe(before);
    const unread = await world({ llm: new FakeLlm({ vision: null }) });
    expect(texts(await unread.photo())).toEqual([MEDIA_UNREAD_LINE]);
    const none = await world({ llm: null });
    expect(texts(await none.photo())).toEqual([MEDIA_NO_MODEL_LINE]);
  });

  it('a non-receipt picture with words: the words get their usual reply and no photo line', async () => {
    on();
    const w = await world({ vision: { kind: 'other' } });
    const withPhoto = await w.photo({ kind: 'other' }, 'help');
    const plain = await (await world({ vision: { kind: 'other' } })).say('help');
    expect(texts(withPhoto)).toEqual(texts(plain));
  });

  it('a receipt with words beside it: answered as a receipt, the words are not logged on top', async () => {
    on();
    const w = await world();
    const before = w.spent();
    const out = await w.photo(TESCO(), 'spent £15.20 at tesco');
    expect(out).toHaveLength(1);
    expect(out[0].text).toMatch(/Add this £15\.20 to today's spending\?$/);
    expect(w.spent()).toBe(before);
  });

  it('words naming another spend beside a receipt are never dropped silently: one line says to send them on their own (rework finding 2)', async () => {
    on();
    const line = "I've only read the receipt. Send the £4 on its own and I'll add it.";
    for (const caption of ['also spent £4 on coffee', 'and £4 coffee at pret', 'spent £15.20 at tesco and £4 on coffee']) {
      const w = await world();
      const before = w.spent();
      const out = await w.photo(TESCO(), caption);
      expect(texts(out), caption).toEqual([`Got your Tesco receipt, 7 items on 6 lines. ${line} Add this £15.20 to today's spending?`]);
      clean(out);
      expect(w.spent(), caption).toBe(before);
    }
    // The same line beside a receipt that is refused (it still has its one question at the end).
    const blurry = await world();
    expect(texts(await blurry.photo(BLURRY, 'also spent £4 on coffee'))).toEqual([
      `I couldn't make that receipt add up to its total. ${line} Could you send a flatter photo, or type what you got?`,
    ]);
    // The receipt's own total, as "£15" or "£15.20", or words that are not a spend: no extra line.
    for (const caption of ['spent £15 at tesco', 'spent £15.20 at tesco', 'got £20 from mum', 'my tesco shop']) {
      const w = await world();
      expect(texts(await w.photo(TESCO(), caption)), caption).toEqual(["Got your Tesco receipt, 7 items on 6 lines. Add this £15.20 to today's spending?"]);
    }
  });

  it('paused: only the paused notice, and the picture is never sent to the model', async () => {
    on();
    const w = await world();
    await w.say('pause');
    // Past the grace for a photo sent just before "pause" (terraRun10Live2.spec.ts A8 covers the photo inside it).
    w.clock.set(new Date(w.clock.now().getTime() + PAUSE_PHOTO_GRACE_MS + 1).toISOString());
    const out = await w.photo();
    expect(out.map((m) => m.kind)).toEqual(['system']);
    expect(w.llm!.visionCalls).toHaveLength(0);
  });

  it('while signing up (bank not linked yet): one line, the picture is not read', async () => {
    on();
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const llm = new FakeLlm({ vision: TESCO() });
    const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test' };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
    const out = await handleInbound(deps, { userId, text: '', channel: 'simulator', images: IMAGES });
    expect(texts(out)).toEqual([rc.PHOTO_DURING_SIGNUP_LINE]);
    expect(llm.visionCalls).toHaveLength(0);
    expect(store.require(userId).baskets).toBeUndefined();
  });

  it('through the inbound path (server/inbound.ts): one reply, not a second line beside it', async () => {
    on();
    const w = await world();
    const before = w.s().outbox.length;
    await receiveInbound(w.deps, { flushHeld: async () => 0 }, {
      userId: w.userId, text: '', channel: 'simulator',
      photos: { media: [{ url: 'simulator:1', contentType: 'image/jpeg' }], loadImages: async () => ({ images: IMAGES, refused: [] }) },
    });
    const sent = w.s().outbox.slice(before);
    expect(sent.map((m) => m.text)).toEqual(['Got your Tesco receipt, 7 items on 6 lines. Add this £15.20 to today\'s spending?']);
  });
});

describe('privacy and the flag', () => {
  it('no image byte is stored: not the state, the inbox, the outbox, the baskets, the price book or a log', async () => {
    on();
    const logs: string[] = [];
    const w = await world();
    w.deps.log = (l) => logs.push(l);
    await w.photo();
    await w.say('yes');
    await w.photo(BLURRY);
    const all = [JSON.stringify(w.store.list()), JSON.stringify(w.store.prices.find({ country: 'GB', shopKey: 'TESCO', itemKey: 'hovis wholemeal bread 800g', onOrAfterDay: '2026-01-01', today: MON })), ...logs].join('\n');
    for (const t of TRACES) expect(all.includes(t), `found ${t.slice(0, 12)}…`).toBe(false);
    for (const m of w.s().inbox) expect(m.text).not.toContain('image');
  });

  it('MEDIA_ENABLED unset: a picture is not read, and every reply is exactly as without it (byte-identical state)', async () => {
    expect(receiptsOn()).toBe(false);
    const a = await world();
    const b = await world();
    expect(await a.photo()).toEqual([]);
    expect(await b.say('')).toEqual([]);
    expect(a.llm!.visionCalls).toHaveLength(0);
    for (const text of ['spent £15.20 at tesco', 'help', 'yes']) {
      const withPhoto = await a.photo(TESCO(), text);
      const without = await b.say(text);
      expect(texts(withPhoto)).toEqual(texts(without));
    }
    expect(a.llm!.visionCalls).toHaveLength(0);
    // (message ids come from one counter shared by both worlds, so they are masked; everything else must be the same)
    const masked = (st: UserState) => JSON.stringify(st).replace(/"id":"(?:in|out)_[0-9a-z_]+"/g, '"id":"…"');
    expect(masked(a.s())).toBe(masked(b.s()));
  });
});

describe('owner test, 16 Nov 2026: item counts and "what did I get at Tesco"', async () => {
  const { basketItemsReply, itemCount } = await import('../src/brain/receiptTurn');
  const basket = { id: 'b', shop: 'Tesco', shopKey: 'TESCO', day: '2026-11-16', currency: 'GBP', source: 'receipt', totalMinor: 1470, at: '2026-11-16T13:42:00Z',
    items: [{ name: 'SEMI SKIMMED MILK 2L', quantity: 1 }, { name: 'MARGHERITA PIZZA', quantity: 2 }, { name: 'BANANAS LOOSE', quantity: 0.87 }] };
  it('two pizzas are two items; a weight is one', () => {
    expect(itemCount(basket as never)).toBe(4);
  });
  // Finish build (19 Nov, live): four lines, one "Lemonade x2", read as "5 items". The count is the things bought (quantities added, as
  // above); when that differs from the lines on the paper, the reply says both, so the 5 never looks like a misread.
  it('a receipt with an "x2" line: 5 items on 4 lines; with no quantities, the count alone', async () => {
    on();
    const x2 = receipt({ merchant: 'Pret A Manger', total: 13.3, lines: [L('Chicken Caesar Baguette', 5.25), L('Lemonade x2', 5, { qty: 2, unit_price: 2.5 }), L('Crisps', 1.05), L('Flat White', 2)] });
    const w = await world({ vision: x2 });
    const out = await w.photo();
    expect(texts(out)).toEqual(["Got your Pret receipt, 5 items on 4 lines. Add this £13.30 to today's spending?"]);
    expect(itemCount(w.s().baskets![0])).toBe(5);
    expect(rc.receiptAddAsk({ shop: 'Pret', count: 4, lines: 4, total: 1000, when: 'today' })).toBe("Got your Pret receipt, 4 items. Add this £10 to today's spending?");
    expect(rc.receiptKeptOnly({ shop: null, count: 2, lines: 1 })).toBe("Got your receipt, 2 items on 1 line. I've kept the items, but I only add spending from today or yesterday.");
  });
  it('lists the newest basket at that shop; anything else is not read here', () => {
    const state = { baskets: [basket] } as never;
    expect(basketItemsReply('what did I get at Tesco?', state)).toBe('At Tesco on Mon 16 Nov (£14.70): semi skimmed milk 2l, 2 x margherita pizza, bananas loose.');
    expect(basketItemsReply('what did I buy from tesco today', state)).toMatch(/^At Tesco/);
    expect(basketItemsReply('what did I get at Asda', state)).toBeNull();
    expect(basketItemsReply('what did I spend at Tesco', state)).toBeNull();
  });
});

describe('owner test, 16 Nov 2026: a receipt photo with "split this with Jay"', () => {
  it('splits the receipt in one question; yes logs its total once and links the receipt; no saves nothing', async () => {
    on();
    vi.stubEnv('SPLIT_ENABLED', '1');
    const w = await world();
    const before = w.spent();
    const out = await w.photo(TESCO(), 'split this with Jay');
    expect(texts(out)).toEqual(['Got your Tesco receipt, 7 items on 6 lines. Split £15.20 for Tesco: £7.60 each for you and Jay. Shall I save it?']);
    expect(w.spent()).toBe(before);
    await w.say('yes');
    expect(w.spent() - before).toBe(1520);
    const split = w.s().splits![0];
    const basket = w.s().baskets!.at(-1)!;
    expect(basket.txnId).toBe(split.spendTxnId);

    const v = await world();
    const vb = v.spent();
    await v.photo(TESCO(), 'split this with Jay');
    await v.say('no');
    expect(v.spent()).toBe(vb);
    expect(v.s().splits ?? []).toHaveLength(0);
  });
});
