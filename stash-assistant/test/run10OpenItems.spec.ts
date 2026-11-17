// Run 10 open items (docs/stash-assistant/RUN10-OPEN-ITEMS.md, 16 Nov 2026), each with its failing test first:
//  A1. A receipt Stash could not name showed the person "Shop" (the read-back, the spend log, the pay-link line).
//  A2. A resent screenshot of a payment already split asked "Is this the £36 you logged for basil table?", and needed two "no"s.
//  A3. A receipt with "spent £4 on coffee" beside it: the £4 was not logged ("Send the £4 on its own"); now one reply does both.
//  A4. Words alone get only a question; the late photo then gets just its read-back (no third message).
//  A5. "split this with Alex" right after "no" to a receipt's split offered that receipt again.
//  A6. "save £500 for it" named a goal after a subject the person had dropped with "never mind".
//  B1. "£20 lunch" straight after "Roughly how much will it cost?" became the trip's cost.
//  B2. "split £60 dinner with Jay tonight" was logged as a £60 spend.
//  B3. Two cash logs could share an id when the clock stood still.
//  A4 (harder case): the photo's read-back now lets go of the payment the words alone pointed at.
// Through the real router (and server/inbound.ts receiveInbound with fake timers for A4), the image read mocked at the vision boundary.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { basketItemsReply } from '../src/brain/receiptTurn';
import { goalNameFromBefore } from '../src/brain/topicTurn';
import { receiveInbound, type InboundPhotos } from '../src/server/inbound';
import { cashId } from '../src/brain/router';
import { signUp } from './support/signUp';
import type { Deps, OutboundMessage, VisionImage, WaitTimers } from '../src/types';

const MON = '2026-11-09';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
const IMAGES: VisionImage[] = [{ bytes: JPEG, contentType: 'image/jpeg' }];

const on = () => { vi.stubEnv('MEDIA_ENABLED', '1'); vi.stubEnv('SPLIT_ENABLED', '1'); vi.stubEnv('PHOTO_SPLIT_ENABLED', '1'); };
afterEach(() => vi.unstubAllEnvs());

type Line = { name: string; qty: number; unit_price: number | null; line_total: number; loyalty_discount: number };
const L = (name: string, line_total: number): Line => ({ name, qty: 1, unit_price: line_total, line_total, loyalty_discount: 0 });
const receipt = (merchant: string | null, total: number, lines: Line[]) => ({
  kind: 'receipt', screenshot: null,
  receipt: { merchant, total, currency: 'GBP', date: MON, line_items: lines, tax: 0, service: 0, discount: 0, loyalty_scheme: null },
});
/** £14.60 with no shop name the reader could see. */
const UNNAMED = receipt(null, 14.6, [L('Milk', 4.6), L('Bread', 5), L('Ham', 5)]);
const TESCO = receipt('Tesco', 15.2, [L('Milk', 1.65), L('Bread', 1.4), L('Chicken', 12.15)]);
const BOOTS = receipt('Boots', 8.75, [L('Soap', 3.75), L('Gel', 5)]);
const row = (merchant: string, amount: number) => ({ cycle: null, merchant, amount, currency: null, date: MON, direction: 'expense', category: 'Food', confidence: 0.95, isSubscription: false });
const BASIL = { kind: 'bank_screenshot', receipt: null, screenshot: { transactions: [row('Basil Table', 36)], balance: null } };

/** Fake timers: nothing fires until `advance`. */
function fakeTimers(): WaitTimers & { advance(ms: number): void } {
  let now = 0;
  let id = 0;
  const list = new Map<number, { at: number; fn: () => void }>();
  return {
    set: (fn, ms) => { id += 1; list.set(id, { at: now + ms, fn }); return id; },
    clear: (h) => { list.delete(h as number); },
    now: () => now,
    advance(ms) {
      now += ms;
      for (const [h, t] of [...list.entries()].sort((a, b) => a[1].at - b[1].at)) if (t.at <= now) { list.delete(h); t.fn(); }
    },
  };
}

async function world() {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  let answer: unknown = TESCO;
  const llm = new FakeLlm({ vision: () => answer });
  const timers = fakeTimers();
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), timers };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'answered';
  state.txns = state.txns.filter((t) => t.date < addDays(MON, -7));
  refresh(state, clock.now());
  store.put(state);
  clock.set(londonAt(MON, '12:00').toISOString());
  const s = () => store.require(userId);
  const texts = (ms: OutboundMessage[]) => ms.map((m) => m.text);
  const photo = async (vision: unknown, text = '') => { answer = vision; return texts(await handleInbound(deps, { userId, text, channel: 'simulator', images: IMAGES })); };
  const say = async (text: string) => texts(await handleInbound(deps, { userId, text, channel: 'simulator' }));
  const spent = () => refresh(s(), clock.now()).day.spentToday;
  const later = (minutes: number) => clock.set(new Date(clock.now().getTime() + minutes * 60_000).toISOString());
  // The inbound path (the photo wait), for A4.
  const start = s().outbox.length;
  const replies = () => s().outbox.slice(start).map((m) => m.text);
  const send = { flushHeld: async () => 0 };
  const inPhoto = (vision: unknown) => {
    answer = vision;
    const p: InboundPhotos = { media: [{ url: 'simulator:1', contentType: 'image/jpeg' }], loadImages: async () => ({ images: IMAGES, refused: [] }) };
    return receiveInbound(deps, send, { userId, text: '', channel: 'simulator', photos: p });
  };
  const inText = (t: string) => receiveInbound(deps, send, { userId, text: t, channel: 'simulator' });
  return { s, photo, say, spent, later, timers, replies, inPhoto, inText, clock };
}
const settle = async () => { for (let k = 0; k < 20; k += 1) await Promise.resolve(); await new Promise((r) => setImmediate(r)); };
const noShop = (lines: string[]) => { for (const l of lines) expect(l, l).not.toMatch(/\bShop\b/); };

describe('A1. a receipt with no shop name never shows "Shop"', () => {
  it('caption "split this with Jay": the read-back, the spend log and the pay-link line leave the name out', async () => {
    on();
    const w = await world();
    const ask = await w.photo(UNNAMED, 'split this with Jay');
    expect(ask).toEqual(['Got your receipt, 3 items. Split £14.60: £7.30 each for you and Jay. Shall I save it?']);
    const saved = await w.say('yes');
    noShop(saved);
    expect(saved[0]).toMatch(/^Got it, £14\.60 on shopping\./);
    expect(saved[1]).toMatch(/^£7\.30\. Pay me here: /);
    const logged = w.s().txns.filter((t) => t.amount === -1460);
    expect(logged).toHaveLength(1);
    expect(logged[0].description).toBe('SHOPPING');
  });
  it('live test 16 Nov: the reader\'s "Unknown" (or "N/A") is no name, never shown', async () => {
    on();
    for (const placeholder of ['Unknown', 'N/A', 'unknown store']) {
      const w = await world();
      const r = receipt(placeholder, 14.6, [L('Milk', 4.6), L('Bread', 5), L('Ham', 5)]);
      expect(await w.photo(r, 'split this with Jay')).toEqual(['Got your receipt, 3 items. Split £14.60: £7.30 each for you and Jay. Shall I save it?']);
      const saved = await w.say('yes');
      for (const l of saved) expect(l, l).not.toMatch(/unknown|N\/A/i);
    }
  });
  it('the receipt alone, then "split this with Jay" (and the yes): no "Shop"', async () => {
    on();
    const w = await world();
    expect(await w.photo(UNNAMED)).toEqual(["Got your receipt, 3 items. Add this £14.60 to today's spending?"]);
    const ask = await w.say('split this with Jay');
    expect(ask).toEqual(['Split £14.60: £7.30 each for you and Jay. Shall I save it?']);
    const saved = await w.say('yes');
    noShop(saved);
    expect(w.s().txns.find((t) => t.amount === -1460)?.description).toBe('SHOPPING');
  });
  it('the receipt added on "yes", then split: the label is the log\'s, never "Shop"', async () => {
    on();
    const w = await world();
    await w.photo(UNNAMED);
    await w.say('yes');
    const ask = await w.say('split this with Jay');
    noShop(ask);
    expect(ask[0]).toMatch(/^Split £14\.60/);
    noShop(await w.say('yes'));
  });
  it('"what did I get at the shop" lists it without the word "Shop"', async () => {
    on();
    const w = await world();
    await w.photo(UNNAMED);
    const out = basketItemsReply('what did I get at the shop', w.s());
    expect(out).toMatch(/^On Mon 9 Nov \(£14\.60\): milk, bread, ham\.$/);
  });
});

describe('A2. a resent screenshot of a payment already split', () => {
  it('says "That one\'s already split" straight away; nothing saved or logged again', async () => {
    on();
    const w = await world();
    await w.photo(BASIL, 'split this with Jay');
    await w.say('yes');
    const before = w.spent();
    for (const gap of [0, 40]) {
      w.later(gap);
      expect(await w.photo(BASIL, 'split this with Jay')).toEqual(['That one\'s already split. Say "who owes me" to see it.']);
      expect(w.s().flow).toBeUndefined();
    }
    expect(w.s().splits).toHaveLength(1);
    expect(w.spent()).toBe(before);
    expect(w.s().txns.filter((t) => t.amount === -3600)).toHaveLength(1);
  });
  it('a typed "spent £36 at basil table" already split, then the screenshot with Alex: already split', async () => {
    on();
    const w = await world();
    await w.say('spent £36 at basil table');
    await w.photo(BASIL, 'split this with Jay');
    await w.say('yes');
    expect(await w.photo(BASIL, 'split this with Alex')).toEqual(['That one\'s already split. Say "who owes me" to see it.']);
  });
  it('a £36 split for something else is still asked about (it may be another bill)', async () => {
    on();
    const w = await world();
    await w.say('spent £36 on dinner');
    await w.say('split it with Jay');
    await w.say('yes');
    const ask = await w.photo(BASIL, 'split this with Alex');
    expect(ask[0]).toMatch(/Is this the £36 you logged for dinner\?$/);
  });
  it('the person\'s own words are asked about in the bill\'s capitals ("Basil Table", not "basil table")', async () => {
    on();
    const w = await world();
    await w.say('spent £36 on dinner');
    await w.say('spent £36 at basil table');
    w.later(31);
    const ask = await w.photo(BASIL, 'split this with Jay');
    expect(ask[0]).toMatch(/Is this the £36 you logged for Basil Table\?$/);
  });
});

describe('A3. a receipt with "spent £4 on coffee" beside it', () => {
  it('ONE reply logs the £4 and asks about the receipt; the yes then adds the receipt', async () => {
    on();
    const w = await world();
    const before = w.spent();
    const out = await w.photo(TESCO, 'spent £4 on coffee');
    expect(out).toHaveLength(1);
    // (Live recheck K3: no figure or over-budget line between the two: one short message.)
    expect(out[0]).toBe("Got it, £4 on coffee. Also got your Tesco receipt, 3 items. Add this £15.20 to today's spending?");
    expect(w.spent() - before).toBe(400);
    await w.say('yes');
    expect(w.spent() - before).toBe(400 + 1520);
    expect(w.s().txns.filter((t) => t.amount === -400)).toHaveLength(1);
  });
  it('the receipt\'s own total in the words is the receipt (nothing else logged)', async () => {
    on();
    const w = await world();
    const before = w.spent();
    const out = await w.photo(TESCO, 'spent £15.20 at tesco');
    expect(out).toHaveLength(1);
    expect(w.spent()).toBe(before);
  });
  it('PHOTO_SPLIT_ENABLED unset: the one line, nothing logged from the words (as before)', async () => {
    vi.stubEnv('MEDIA_ENABLED', '1'); vi.stubEnv('SPLIT_ENABLED', '1');
    const w = await world();
    const before = w.spent();
    const out = await w.photo(TESCO, 'spent £4 on coffee');
    expect(out[0]).toMatch(/Send the £4 on its own/);
    expect(w.spent()).toBe(before);
  });
});

describe('A4. words alone get a question, the late photo gets only its read-back', () => {
  it('"split this with Jay", nothing to point at; the photo 9 s later: the question, then the read-back, nothing more', async () => {
    on(); vi.stubEnv('PHOTO_WAIT_ENABLED', '1');
    const w = await world();
    const t = w.inText('split this with Jay');
    await settle();
    w.timers.advance(8_001);
    await t;
    await settle();
    expect(w.replies()).toHaveLength(1);
    expect(w.replies()[0]).toMatch(/^Which one do you want to split with Jay\?/);
    w.clock.set(new Date(w.clock.now().getTime() + 9_000).toISOString());
    const p = w.inPhoto(TESCO);
    await settle();
    w.timers.advance(9_000);
    await p;
    await settle();
    expect(w.replies()).toHaveLength(2);
    expect(w.replies()[1]).toMatch(/Split £15\.20 for Tesco: £7\.60 each for you and Jay\. Shall I save it\?$/);
  });
});

describe('A5. "split this" right after declining a receipt\'s split', () => {
  it('does not offer the declined receipt again; naming its amount still splits it', async () => {
    on();
    const w = await world();
    expect((await w.photo(BOOTS, 'split this with Sam'))[0]).toMatch(/Split £8\.75 for Boots/);
    expect((await w.say('no'))[0]).toMatch(/haven't split/);
    const out = await w.say('split this with Alex');
    expect(out.join(' ')).not.toMatch(/Boots|£8\.75/);
    const named = await w.say('split the £8.75 with Alex');
    expect(named[0]).toMatch(/Split £8\.75 for Boots: .* Alex/);
  });
  it('live test O5: a spend logged BEFORE the declined receipt is not "this" either (the amount is asked)', async () => {
    on();
    const w = await world();
    await w.say('spent £3 on tea');
    w.later(2);
    await w.photo(BOOTS, 'split this with Sam');
    await w.say('no');
    const out = await w.say('split this with Alex');
    expect(out.join(' ')).not.toMatch(/tea|£3\b|Boots|£8\.75/);
  });
  it('a spend logged AFTER the declined receipt is still "this"', async () => {
    on();
    const w = await world();
    await w.photo(BOOTS, 'split this with Sam');
    await w.say('no');
    await w.say('spent £6 on lunch');
    expect((await w.say('split this with Alex'))[0]).toMatch(/^Split £6 for lunch/);
  });
  it('after DECLINED_SKIP_MS the receipt is "this" again', async () => {
    on();
    const w = await world();
    await w.photo(BOOTS, 'split this with Sam');
    await w.say('no');
    w.later(6);
    expect((await w.say('split this with Alex'))[0]).toMatch(/Split £8\.75 for Boots/);
  });
});

describe('A6. "for it" never names a subject the person dropped', () => {
  const now = new Date('2026-11-09T12:00:00Z');
  it('"I want to go to Rome", "never mind", "save £500 for it": no name (the goal asks it)', () => {
    const inbox = (closing: string) => ({ inbox: [
      { text: 'I want to go to Rome', at: '2026-11-09T11:50:00Z' },
      { text: closing, at: '2026-11-09T11:55:00Z' },
    ] }) as never;
    for (const closing of ['never mind', 'nevermind', 'forget it', 'forget the rome trip', 'ok never mind then']) {
      expect(goalNameFromBefore(inbox(closing), 'save £500 for it', now, MON), closing).toBeUndefined();
    }
    expect(goalNameFromBefore(inbox('it would be nice'), 'save £500 for it', now, MON)).toMatch(/rome/i);
  });
  it('a new subject named after the "never mind" still names the goal', () => {
    const state = { inbox: [
      { text: 'I want to go to Rome', at: '2026-11-09T11:50:00Z' },
      { text: 'never mind', at: '2026-11-09T11:52:00Z' },
      { text: 'I want to buy a new phone', at: '2026-11-09T11:55:00Z' },
    ] } as never;
    expect(goalNameFromBefore(state, 'save £500 for it', now, MON)).toMatch(/new phone/i);
  });
  it('through the router: the goal flow asks the name', async () => {
    vi.stubEnv('CONVO_TOPIC_ENABLED', '1');
    const w = await world();
    await w.say('I want to go to Rome');
    w.later(1);
    await w.say('never mind');
    w.later(1);
    const out = await w.say('save £500 for it by March');
    expect((w.s().flow as { draft?: { name?: string } } | undefined)?.draft?.name ?? '').not.toMatch(/rome/i);
    expect(out.join(' ')).toMatch(/What's it for/);
  });
});

describe('B2. "split £60 dinner with Jay tonight"', () => {
  it('is read as the split (asked before anything is saved), never logged as a spend "on split dinner jay"', async () => {
    on();
    const w = await world();
    const before = w.spent();
    for (const t of ['split £60 dinner with Jay tonight', 'split £60 dinner with Jay today', 'split £60 dinner with Jay this evening']) {
      expect(await w.say(t), t).toEqual(['Split £60 for dinner: £30 each for you and Jay. Shall I save it?']);
      await w.say('no');
    }
    expect(w.spent()).toBe(before);
  });
});

describe('A4 (harder case). the words first pointed at another payment', () => {
  // (Round 5, rig R4-T5 EDGE-10: the one line is now "Using the photo you just sent instead.")
  it('the late photo\'s read-back starts "Using the photo you just sent instead."', async () => {
    on(); vi.stubEnv('PHOTO_WAIT_ENABLED', '1');
    const w = await world();
    await w.inText('spent £4 on coffee');
    w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString());
    const t = w.inText('split this with Jay');
    await settle();
    w.timers.advance(8_001);
    await t;
    await settle();
    expect(w.replies().at(-1)).toMatch(/^Split £4 for coffee/);
    w.clock.set(new Date(w.clock.now().getTime() + 9_000).toISOString());
    const p = w.inPhoto(TESCO);
    await settle();
    w.timers.advance(9_000);
    await p;
    await settle();
    expect(w.replies().at(-1)).toBe('Using the photo you just sent instead. Got your Tesco receipt, 3 items. Split £15.20 for Tesco: £7.60 each for you and Jay. Shall I save it?');
  });
});

describe('B1. an everyday buy right after a trip\'s cost was asked', () => {
  it('"£20 lunch" is logged as lunch; the trip keeps no cost', async () => {
    on(); vi.stubEnv('CONVO_TOPIC_ENABLED', '1');
    for (const seq of [['I want to go to Dubai', 'June'], ['I want to go to Dubai', 'can I afford it']]) {
      const w = await world();
      const before = w.spent();
      for (const t of seq) await w.say(t);
      expect(await w.say('£20 lunch')).toEqual(['Got it, £20 on lunch. £12 left for today.']);
      expect(w.spent() - before).toBe(2000);
      expect(w.s().topic?.costMinor).toBeUndefined();
    }
  });
  it('a trip\'s own parts are still its cost ("hotel £600")', async () => {
    on(); vi.stubEnv('CONVO_TOPIC_ENABLED', '1');
    const w = await world();
    const before = w.spent();
    await w.say('I want to go to Dubai');
    await w.say('June');
    await w.say('flights and hotel £600');
    expect(w.s().topic?.costMinor).toBe(60000);
    expect(w.spent()).toBe(before);
  });
});

describe('B3. cash ids', () => {
  it('a new log never takes an id already used, even with the clock standing still', () => {
    const now = new Date('2026-11-09T12:00:00Z');
    const base = `cash_${now.getTime().toString(36)}_1`;
    const state = { txns: [{ id: base }], undo: [{ change: { kind: 'spend', txn: { id: `${base}_1` } } }] } as never;
    expect(cashId(state, now)).toBe(`${base}_2`);
    expect(cashId({ txns: [], undo: [] } as never, now)).toBe(`cash_${now.getTime().toString(36)}_0`);
  });
});

describe('live recheck (16 Nov, fe323930)', () => {
  it('R2: a question beside a receipt ("can I afford a £60 jacket?") is answered on its own, never logged; the receipt asks after', async () => {
    on();
    const w = await world();
    const before = w.spent();
    const out = await w.photo(TESCO, 'can I afford a £60 jacket?');
    expect(out).toHaveLength(2);
    expect(out[0]).toMatch(/£60 jacket/);
    expect(out[1]).toBe("Got your Tesco receipt, 3 items. Add this £15.20 to today's spending?");
    expect(w.spent()).toBe(before);
    await w.say('yes');
    expect(w.spent() - before).toBe(1520);
  });
  it('R2: a spend offered only as a second reading is not logged from a caption', async () => {
    on();
    const w = await world();
    const before = w.spent();
    await w.photo(TESCO, 'is £60 a lot for a jacket');
    expect(w.spent()).toBe(before);
  });
  it('R1: after a declined receipt split, "split this with Alex" asks the AMOUNT (not who), even with an older spend logged', async () => {
    on();
    const w = await world();
    await w.say('spent £2 on gum');
    w.later(1);
    await w.photo(BOOTS, 'split this with Sam');
    await w.say('no');
    const out = await w.say('split this with Alex');
    expect(out[0]).toMatch(/Alex/);
    expect(out[0]).toMatch(/amount/i);
    expect(out[0]).not.toMatch(/Who are you splitting/);
  });
});
