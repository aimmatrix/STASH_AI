// Run 10 task 26.1 (PHOTO_SPLIT_ENABLED=1, with MEDIA_ENABLED=1 and SPLIT_ENABLED=1): a receipt photo sent ALONE, then "split this with
// Jay" as the next text (late context). Finding A1: the receipt waiting on "Add this £15.20…?" was not found by "this" (only a LINKED
// receipt was), so the split went to another payment or asked "which one". Through the real router, the image read mocked at the
// vision boundary (FakeLlm's `vision` returns the model's JSON). Nothing is logged before the yes; the yes logs once.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { parseSplitWords, photoSplitOn } from '../src/brain/splitTurn';
import { signUp } from './support/signUp';
import type { Deps, OutboundMessage, Txn, VisionImage } from '../src/types';

const MON = '2026-11-09';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
const IMAGES: VisionImage[] = [{ bytes: JPEG, contentType: 'image/jpeg' }];

const base = () => { vi.stubEnv('MEDIA_ENABLED', '1'); vi.stubEnv('SPLIT_ENABLED', '1'); };
const on = () => { base(); vi.stubEnv('PHOTO_SPLIT_ENABLED', '1'); };
afterEach(() => vi.unstubAllEnvs());

type Line = { name: string; qty: number; unit_price: number | null; line_total: number; loyalty_discount: number };
const L = (name: string, line_total: number): Line => ({ name, qty: 1, unit_price: line_total, line_total, loyalty_discount: 0 });
const receipt = (o: { merchant?: string; total: number; date?: string; lines: Line[]; tax?: number }) => ({
  kind: 'receipt', screenshot: null,
  receipt: { merchant: o.merchant ?? 'Tesco', total: o.total, currency: 'GBP', date: o.date ?? MON, line_items: o.lines, tax: o.tax ?? 0, service: 0, discount: 0, loyalty_scheme: null },
});
/** £15.20 at Tesco, three lines. */
const TESCO = (date = MON) => receipt({ total: 15.2, date, lines: [L('Milk', 1.65), L('Bread', 1.4), L('Chicken', 12.15)] });
/** Lines £13.20, printed total £15.20: "Add the £2.00 as tax?". */
const TAXED = receipt({ merchant: 'Diner', total: 15.2, lines: [L('Burger', 9.0), L('Chips', 4.2)] });

async function world() {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  let answer: unknown = TESCO();
  const llm = new FakeLlm({ vision: () => answer });
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'answered';
  state.txns = state.txns.filter((t) => t.date < addDays(MON, -7));
  refresh(state, clock.now());
  store.put(state);
  clock.set(londonAt(MON, '12:00').toISOString());
  const s = () => store.require(userId);
  const photo = (vision: unknown = answer, text = '') => { answer = vision; return handleInbound(deps, { userId, text, channel: 'simulator', images: IMAGES }); };
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  const spent = () => refresh(s(), clock.now()).day.spentToday;
  const later = (minutes: number) => clock.set(new Date(clock.now().getTime() + minutes * 60_000).toISOString());
  return { store, clock, deps, llm, userId, s, photo, say, spent, later };
}

const texts = (ms: OutboundMessage[]) => ms.map((m) => m.text);
function clean(ms: OutboundMessage[]) {
  for (const m of ms) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
  }
}
const ADD_ASK = "Got your Tesco receipt, 3 items. Add this £15.20 to today's spending?";
const READ_BACK = 'Split £15.20 for Tesco: £7.60 each for you and Jay. Shall I save it?';

describe('switch', () => {
  it('PHOTO_SPLIT_ENABLED is on only when exactly "1", with MEDIA_ENABLED and SPLIT_ENABLED', () => {
    expect(photoSplitOn({ PHOTO_SPLIT_ENABLED: '1', MEDIA_ENABLED: '1', SPLIT_ENABLED: '1' })).toBe(true);
    for (const v of ['0', 'true', ' 1', '', undefined]) expect(photoSplitOn({ PHOTO_SPLIT_ENABLED: v, MEDIA_ENABLED: '1', SPLIT_ENABLED: '1' })).toBe(false);
    expect(photoSplitOn({ PHOTO_SPLIT_ENABLED: '1', SPLIT_ENABLED: '1' })).toBe(false);
    expect(photoSplitOn({ PHOTO_SPLIT_ENABLED: '1', MEDIA_ENABLED: '1' })).toBe(false);
  });
});

describe('case 1: "Add this £15.20…?" is waiting, then "split this with Jay"', () => {
  it('replaces the question with the split read-back; nothing logged before the yes; yes logs once and links the receipt', async () => {
    on();
    const w = await world();
    const before = w.spent();
    expect(texts(await w.photo())).toEqual([ADD_ASK]);
    const out = await w.say('split this with Jay');
    expect(texts(out)).toEqual([READ_BACK]);
    clean(out);
    expect(w.spent()).toBe(before);
    expect(w.s().splits ?? []).toHaveLength(0);
    await w.say('yes');
    expect(w.spent() - before).toBe(1520);
    expect(w.s().txns.filter((t) => t.amount === -1520)).toHaveLength(1);
    const split = w.s().splits![0];
    expect(w.s().baskets!.at(-1)!.txnId).toBe(split.spendTxnId);
    // One undo takes back the split and the spend its yes logged.
    await w.say('undo');
    expect(w.s().splits ?? []).toHaveLength(0);
    expect(w.spent()).toBe(before);
  });

  it('A1 regression: a card payment today AND a receipt just read: the receipt wins', async () => {
    on();
    const w = await world();
    const card: Txn = { id: 'tl_nandos', date: MON, amount: -1800, description: 'NANDOS 1234 LONDON', type: 'card' };
    w.s().txns.push(card);
    expect(texts(await w.photo())).toEqual([ADD_ASK]);
    expect(texts(await w.say('split this with Jay'))).toEqual([READ_BACK]);
  });

  it('a spend typed BEFORE the photo does not take "this": the newer receipt wins', async () => {
    on();
    const w = await world();
    await w.say('spent £8 on lunch');
    w.later(1);
    expect(texts(await w.photo())).toEqual([ADD_ASK]);
    expect(texts(await w.say('split this with Jay'))).toEqual([READ_BACK]);
  });

  it('"split the £15.20 with Jay" (the receipt\'s own total) links to the receipt, never "already in your spending?"', async () => {
    on();
    const w = await world();
    await w.photo();
    expect(texts(await w.say('split the £15.20 with Jay'))).toEqual([READ_BACK]);
    expect(w.s().flow).toMatchObject({ type: 'split', draft: { logOnYes: true, basketId: w.s().baskets!.at(-1)!.id } });
  });

  it('a caption with the receipt\'s own total ("split the £15.20 with Jay") is split the same way; another amount leaves the receipt\'s question', async () => {
    on();
    const w = await world();
    expect(texts(await w.photo(TESCO(), 'split the £15.20 with Jay'))).toEqual([`Got your Tesco receipt, 3 items. ${READ_BACK}`]);
    const v = await world();
    expect(texts(await v.photo(TESCO(), 'split the £20 with Jay'))[0]).toMatch(/Add this £15\.20 to today's spending\?$/);
    expect(v.s().flow?.type).toBe('receipt_log');
    base();
    vi.stubEnv('PHOTO_SPLIT_ENABLED', '');
    const u = await world();
    expect(texts(await u.photo(TESCO(), 'split the £15.20 with Jay'))).toEqual([ADD_ASK]);
  });

  for (const words of ['split it with Jay', 'split this one with Jay', 'split the receipt with Jay', 'half this with Jay', 'go halves with Jay on this']) {
    it(`"${words}" reads the same`, async () => {
      on();
      const w = await world();
      await w.photo();
      expect(texts(await w.say(words))).toEqual([READ_BACK]);
    });
  }
});

describe('case 2: "Is this the £15.20 taxi you told me about?" is waiting', () => {
  it('splits that cash log, asked about in the read-back; yes uses it (nothing new counted) and links the receipt', async () => {
    on();
    const w = await world();
    await w.say('spent £15.20 on a taxi');
    const withTaxi = w.spent();
    w.later(1);
    expect(texts(await w.photo())).toEqual(['Got your Tesco receipt, 3 items. Is this the £15.20 taxi you told me about?']);
    const out = await w.say('split this with Jay');
    expect(texts(out)).toEqual(['Split £15.20 for Tesco: £7.60 each for you and Jay. Is this the £15.20 you logged for taxi?']);
    clean(out);
    await w.say('yes');
    const taxi = w.s().txns.find((t) => t.type === 'cash_manual' && t.amount === -1520)!;
    expect(w.s().splits![0].spendTxnId).toBe(taxi.id);
    expect(w.s().baskets!.at(-1)!.txnId).toBe(taxi.id);
    expect(w.spent()).toBe(withTaxi);
    expect(w.s().txns.filter((t) => t.amount === -1520)).toHaveLength(1);
  });
});

describe('case 3: a kept-only receipt (older than yesterday, no question waiting)', () => {
  it('is split as a split that stands alone: no spend logged, and the read-back says the day is not added', async () => {
    on();
    const w = await world();
    const before = w.spent();
    expect(texts(await w.photo(TESCO('2026-11-04')))).toEqual(["Got your Tesco receipt, 3 items. I've kept the items, but I only add spending from today or yesterday."]);
    const out = await w.say('split this with Jay');
    expect(texts(out)).toEqual(["Split £15.20 for Tesco: £7.60 each for you and Jay. That receipt is from Wed 4 Nov, so I won't add it to your spending. Shall I save it?"]);
    clean(out);
    await w.say('yes');
    expect(w.s().splits).toHaveLength(1);
    expect(w.s().splits![0].spendTxnId).toBeUndefined();
    expect(w.spent()).toBe(before);
  });
});

describe('left as today', () => {
  it('a receipt waiting on its tax question: the split words are routed as before', async () => {
    on();
    const w = await world();
    const ask = await w.photo(TAXED);
    expect(texts(ask)[0]).toMatch(/Add the £2\.00 as tax\?$/);
    const out = await w.say('split this with Jay');
    expect(texts(out)).toEqual(['Which one do you want to split with Jay? Just say the amount, like "£60".']);
  });

  it('31 minutes later "this" no longer points at the receipt', async () => {
    on();
    const w = await world();
    await w.photo();
    w.later(31);
    const out = await w.say('split this with Jay');
    expect(texts(out)).toEqual(['Which one do you want to split with Jay? Just say the amount, like "£60".']);
  });
});

describe('PHOTO_SPLIT_ENABLED unset: exactly as before', () => {
  it('the receipt sent alone, then "split this with Jay", asks which one (the base reply); "half this with Jay" is not a split', async () => {
    base();
    const w = await world();
    await w.photo();
    const out = await w.say('split this with Jay');
    expect(texts(out)).toEqual(['Which one do you want to split with Jay? Just say the amount, like "£60".']);
    expect(parseSplitWords('half this with Jay')).toBeNull();
    vi.stubEnv('PHOTO_SPLIT_ENABLED', '1');
    expect(parseSplitWords('half this with Jay')).toEqual({ kind: 'new', names: ['Jay'], ref: 'that' });
  });
});
