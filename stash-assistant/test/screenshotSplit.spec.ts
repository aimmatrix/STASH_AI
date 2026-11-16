// Run 10 task 26.2 (PHOTO_SPLIT_ENABLED=1, with MEDIA_ENABLED=1 and SPLIT_ENABLED=1): a bank-app screenshot with "split this with Jay".
// Finding A2: with a linked bank the words were routed with no knowledge of the picture; with none, Stash offered every row ("I read 3
// payments… Add them?") and ignored the split. The rows the model read are now used: one row is picked (an amount in the words, a word of
// its name, or the only payment out), or Stash asks which, naming the newest two. Through the real router, the image read mocked at the
// vision boundary. SCREENSHOT_ENABLED is NOT needed for the split (the live demo has it off): see the "SCREENSHOT_ENABLED unset" block.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { pickSplitRow, SCREEN_SPLIT_MIN_CONFIDENCE } from '../src/receipts/screenshot';
import { parseImageRead } from '../src/media/read';
import * as sc from '../src/copy/screenshot';
import { signUp } from './support/signUp';
import type { Deps, OutboundMessage, Txn, VisionImage } from '../src/types';

const MON = '2026-11-09';
const TUE = '2026-11-10';
const WED = '2026-11-11';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const IMAGES: VisionImage[] = [{ bytes: PNG, contentType: 'image/png' }];

const base = (screens = true) => { vi.stubEnv('MEDIA_ENABLED', '1'); vi.stubEnv('SPLIT_ENABLED', '1'); if (screens) vi.stubEnv('SCREENSHOT_ENABLED', '1'); };
const on = (screens = true) => { base(screens); vi.stubEnv('PHOTO_SPLIT_ENABLED', '1'); };
afterEach(() => vi.unstubAllEnvs());

type Row = { merchant: string; amount: number; currency?: string | null; date?: string | null; direction?: string; category?: string; confidence?: number; isSubscription?: boolean };
const row = (merchant: string, amount: number, o: Partial<Row> = {}): Row => ({ merchant, amount, currency: null, date: WED, direction: 'expense', category: 'Food', confidence: 0.95, isSubscription: false, ...o });
const screen = (rows: Row[]) => ({ kind: 'bank_screenshot', receipt: null, screenshot: { transactions: rows.map((r) => ({ cycle: null, ...r })), balance: null } });

/** One payment: the detail screen of a tapped transaction. */
const ONE = screen([row("Nando's", 42)]);
/** Pret and Tesco today, Costa yesterday, money in. */
const LIST = screen([row('Pret A Manger', 5.4), row('Tesco', 12.8), row('Costa Coffee', 3.2, { date: TUE }), row('Salary ACME LTD', 1850, { direction: 'income', category: 'Other' })]);

async function world(o: { bank?: boolean } = {}) {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  let answer: unknown = ONE;
  const llm = new FakeLlm({ vision: () => answer });
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'answered';
  state.txns = state.txns.filter((t) => t.date < addDays(MON, -7));
  if (o.bank) state.bank = { provider: 'truelayer', accounts: [], ownNames: [], status: 'ok' };
  refresh(state, clock.now());
  store.put(state);
  clock.set(londonAt(WED, '12:00').toISOString());
  const s = () => store.require(userId);
  const photo = (vision: unknown = answer, text = '') => { answer = vision; return handleInbound(deps, { userId, text, channel: 'simulator', images: IMAGES }); };
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  const week = () => { const d = refresh(s(), clock.now()).day; return d.spentBeforeToday + d.spentToday; };
  return { store, clock, deps, llm, userId, s, photo, say, week };
}

const texts = (ms: OutboundMessage[]) => ms.map((m) => m.text);
function clean(ms: OutboundMessage[]) {
  for (const m of ms) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
  }
}

describe('pickSplitRow (pure)', () => {
  const read = (v: unknown) => { const r = parseImageRead(v); if (r?.kind !== 'bank_screenshot') throw new Error('not a screen'); return r.screenshot; };
  const o = { today: WED, currency: 'GBP' as const };
  it('one row; an amount in the words; a word of the name; else the newest two', () => {
    expect(pickSplitRow(read(ONE), {}, o)).toMatchObject({ kind: 'one', row: { amountMinor: 4200, day: WED } });
    expect(pickSplitRow(read(LIST), { totalMinor: 1280 }, o)).toMatchObject({ kind: 'one', row: { amountMinor: 1280 } });
    expect(pickSplitRow(read(LIST), { label: 'costa' }, o)).toMatchObject({ kind: 'one', row: { amountMinor: 320, day: TUE } });
    expect(pickSplitRow(read(LIST), {}, o)).toMatchObject({ kind: 'ask', options: [{ amountMinor: 540 }, { amountMinor: 1280 }] });
    // An amount that is on no row: not this screen's payment (the words are read as before).
    expect(pickSplitRow(read(LIST), { totalMinor: 9900 }, o)).toEqual({ kind: 'no_match' });
  });
  it('money in only, another currency, or too unsure: nothing to split', () => {
    expect(pickSplitRow(read(screen([row('Salary', 1850, { direction: 'income' })])), {}, o)).toMatchObject({ kind: 'none', why: 'no_expense' });
    expect(pickSplitRow(read(screen([row('Nandos', 42, { currency: 'EUR' })])), {}, o)).toMatchObject({ kind: 'none', why: 'currency', code: 'EUR' });
    expect(SCREEN_SPLIT_MIN_CONFIDENCE).toBe(0.6);
    expect(pickSplitRow(read(screen([row('Nandos', 42, { confidence: 0.55 })])), {}, o)).toMatchObject({ kind: 'none', why: 'no_expense' });
  });
});

describe('no linked bank', () => {
  it('one row: the split of it, nothing logged before the yes; yes logs it once', async () => {
    on();
    const w = await world();
    const before = w.week();
    const out = await w.photo(ONE, 'split this with Jay');
    expect(texts(out)).toEqual(["Split £42 for Nando's: £21 each for you and Jay. Shall I save it?"]);
    clean(out);
    expect(w.week()).toBe(before);
    // The one vision call was asked to read a one-payment detail screen as a bank screenshot (media/read.ts, detailScreens).
    expect(w.llm.visionCalls[0].system).toMatch(/ONE payment/);
    await w.say('yes');
    expect(w.week() - before).toBe(4200);
    expect(w.s().splits![0].spendTxnId).toBeDefined();
  });

  it('review fix: a spend already logged ("spent £42 at Nando\'s") is the split\'s payment, never logged a second time', async () => {
    on();
    const w = await world();
    const before = w.week();
    await w.say("spent £42 at Nando's");
    expect(w.week() - before).toBe(4200);
    await w.photo(ONE, 'split this with Jay');
    await w.say('yes');
    expect(w.s().splits).toHaveLength(1);
    expect(w.week() - before).toBe(4200);
    expect(w.s().txns.filter((t) => t.amount === -4200)).toHaveLength(1);
  });

  it('review fix: the same screenshot added on "Add it?" and then sent again with split words is not counted twice', async () => {
    on();
    const w = await world();
    const before = w.week();
    expect(texts(await w.photo(ONE))[0]).toMatch(/\?$/);
    await w.say('yes');
    expect(w.week() - before).toBe(4200);
    await w.photo(ONE, 'split this with Jay');
    await w.say('yes');
    expect(w.s().splits).toHaveLength(1);
    expect(w.week() - before).toBe(4200);
    expect(w.s().txns.filter((t) => t.amount === -4200)).toHaveLength(1);
  });

  it('an amount in the words picks that row; the other payments are not added and one line says so', async () => {
    on();
    const w = await world();
    const out = await w.photo(LIST, 'split the £12.80 with Jay');
    expect(texts(out)).toEqual([`Split £12.80 for Tesco: £6.40 each for you and Jay. ${sc.SCREENSHOT_SPLIT_OTHERS_LINE} Shall I save it?`]);
    clean(out);
    expect(w.s().flow).toMatchObject({ type: 'split', draft: { logOnYes: true, totalMinor: 1280 } });
  });

  it('a word of the name picks that row; yesterday\'s row is logged on its own day', async () => {
    on();
    const w = await world();
    const out = await w.photo(LIST, 'split the costa with Jay');
    expect(texts(out)[0]).toMatch(/^Split £3\.20 for Costa Coffee: £1\.60 each for you and Jay\./);
    await w.say('yes');
    const logged = w.s().txns.find((t) => t.amount === -320)!;
    expect(logged.date).toBe(TUE);
  });

  it('several and nothing picks one: asks which, naming the newest two; "£5.40", "Tesco" or "the second one" finishes it', async () => {
    for (const [answer, amount] of [['£5.40', 540], ['Tesco', 1280], ['the second one', 1280], ['the first one', 540]] as const) {
      on();
      const w = await world();
      const ask = await w.photo(LIST, 'split this with Jay');
      expect(texts(ask)).toEqual(['Which one do you want to split with Jay: Pret A Manger £5.40 or Tesco £12.80?']);
      clean(ask);
      expect(w.s().splitAsk?.options).toEqual([{ amountMinor: 540, label: 'Pret A Manger', day: WED }, { amountMinor: 1280, label: 'Tesco', day: WED }]);
      const out = await w.say(answer);
      expect(w.s().flow, answer).toMatchObject({ type: 'split', draft: { totalMinor: amount, logOnYes: true } });
      clean(out);
      vi.unstubAllEnvs();
    }
  });

  it('an older day is saved as a split that stands alone, and the read-back says so', async () => {
    on();
    const w = await world();
    const before = w.week();
    const out = await w.photo(screen([row('Boots', 7.5, { date: MON })]), 'split this with Jay');
    expect(texts(out)).toEqual(["Split £7.50 for Boots: £3.75 each for you and Jay. That payment is from Mon 9 Nov, so I won't add it to your spending. Shall I save it?"]);
    await w.say('yes');
    expect(w.s().splits![0].spendTxnId).toBeUndefined();
    expect(w.week()).toBe(before);
  });

  it('money in only, another currency, or too unsure: one line, nothing saved', async () => {
    on();
    const w = await world();
    expect(texts(await w.photo(screen([row('Salary', 1850, { direction: 'income' })]), 'split this with Jay'))).toEqual([sc.SCREENSHOT_SPLIT_NONE_LINE]);
    expect(texts(await w.photo(screen([row('Nandos', 42, { currency: 'EUR' })]), 'split this with Jay'))[0]).toMatch(/EUR/);
    expect(texts(await w.photo(screen([row('Nandos', 42, { confidence: 0.5 })]), 'split this with Jay'))).toEqual([sc.SCREENSHOT_SPLIT_NONE_LINE]);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().splits ?? []).toHaveLength(0);
  });

  it('late context: after "I read 3 payments… Add them?", "split the tesco with Jay" picks from those rows', async () => {
    on();
    const w = await world();
    const first = await w.photo(LIST);
    expect(texts(first)[0]).toMatch(/Add them\?$/);
    const out = await w.say('split the tesco with Jay');
    expect(texts(out)).toEqual([`Split £12.80 for Tesco: £6.40 each for you and Jay. ${sc.SCREENSHOT_SPLIT_OTHERS_LINE} Shall I save it?`]);
  });
});

describe('a linked bank', () => {
  it('the stored payment is used: nothing logged on the yes', async () => {
    on();
    const w = await world({ bank: true });
    const card: Txn = { id: 'tl_tesco', date: WED, amount: -1280, description: 'TESCO STORES 3317', type: 'card' };
    w.s().txns.push(card);
    const before = w.week();
    const out = await w.photo(LIST, 'split the £12.80 with Jay');
    expect(texts(out)).toEqual(['Split £12.80 for Tesco: £6.40 each for you and Jay. Shall I save it?']);
    expect(w.s().flow).toMatchObject({ type: 'split', draft: { spendTxnId: 'tl_tesco' } });
    await w.say('yes');
    expect(w.week()).toBe(before);
    expect(w.s().splits![0].spendTxnId).toBe('tl_tesco');
  });

  it('no stored payment: linkFor as for a typed split (logs on the yes)', async () => {
    on();
    const w = await world({ bank: true });
    const out = await w.photo(ONE, 'split this with Jay');
    expect(texts(out)).toEqual(["Split £42 for Nando's: £21 each for you and Jay. Shall I save it?"]);
    expect(w.s().flow).toMatchObject({ type: 'split', draft: { logOnYes: true } });
  });

  it('a stored move to their own savings of the same amount is never the split\'s payment', async () => {
    on();
    const w = await world({ bank: true });
    w.s().txns.push({ id: 'tl_pot', date: WED, amount: -4200, description: 'TO SAVINGS POT NANDOS FUND', type: 'faster_payment' });
    await w.photo(ONE, 'split this with Jay');
    expect(w.s().flow).toMatchObject({ type: 'split', draft: { logOnYes: true } });
  });
});

describe('SCREENSHOT_ENABLED unset, PHOTO_SPLIT_ENABLED=1 (the live demo)', () => {
  it('the split still reads the screen (linked bank: the stored payment; no bank: logged on the yes); a screenshot with no split words is as before', async () => {
    on(false);
    const w = await world({ bank: true });
    w.s().txns.push({ id: 'tl_nandos', date: WED, amount: -4200, description: 'NANDOS 1234 LONDON', type: 'card' });
    expect(texts(await w.photo(ONE, 'split this with Jay'))).toEqual(["Split £42 for Nando's: £21 each for you and Jay. Shall I save it?"]);
    expect(w.s().flow).toMatchObject({ type: 'split', draft: { spendTxnId: 'tl_nandos' } });
    const v = await world();
    expect(texts(await v.photo(ONE, 'split this with Jay'))).toEqual(["Split £42 for Nando's: £21 each for you and Jay. Shall I save it?"]);
    expect(v.s().flow).toMatchObject({ type: 'split', draft: { logOnYes: true } });
    // No split words: the one "not yet" line, as before.
    const u = await world();
    expect(texts(await u.photo(ONE))).toEqual(texts(await (async () => { vi.stubEnv('PHOTO_SPLIT_ENABLED', ''); return u.photo(ONE); })()));
  });
});

describe('a photo the model cannot read, with split words', () => {
  it('the photo line rides on the split\'s question', async () => {
    on();
    const w = await world();
    const out = await w.photo({ nonsense: true }, 'split this with Jay');
    expect(out).toHaveLength(1);
    expect(out[0].text).toMatch(/photo/i);
    expect(out[0].text).toMatch(/How much was it, to split with Jay\?/); // the unreadable photo is "this" (live check 16 Nov)
    clean(out);
  });
});

describe('PHOTO_SPLIT_ENABLED unset: exactly as before', () => {
  it('no bank: the screen is offered as before and the split words are ignored', async () => {
    base();
    const w = await world();
    const withWords = texts(await w.photo(LIST, 'split this with Jay'));
    expect(w.llm.visionCalls[0].system).not.toMatch(/ONE payment/);
    const v = await world();
    expect(withWords).toEqual(texts(await v.photo(LIST)));
    expect(w.s().flow?.type).toBe('screenshot');
  });
  it('linked bank: the words are routed with no knowledge of the picture', async () => {
    base();
    const w = await world({ bank: true });
    expect(texts(await w.photo(LIST, 'split this with Jay'))).toEqual(['Which one do you want to split with Jay? Just say the amount, like "£60".']);
  });
});
