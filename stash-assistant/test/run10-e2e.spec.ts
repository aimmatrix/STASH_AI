// Run 10 Phase 29: the combined journeys, with every run 10 switch on (PHOTO_SPLIT_ENABLED, PHOTO_WAIT_ENABLED, CONVO_TOPIC_ENABLED, plus
// MEDIA_ENABLED, SPLIT_ENABLED and MULTI_BANK_ENABLED), through the real paths: server/inbound.ts receiveInbound (the lane and the photo
// wait, with fake timers: no test sleeps), the image read mocked at the vision boundary (FakeLlm `vision`), and a Plaid bank linked through
// the real link path (createProviders with a fake fetch -> finish -> completeLink) and read by syncBank -> refresh, as
// test/plaidTransfers.spec.ts does. Nothing reaches the network. Journey 4 runs the same messages with every switch off.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, localAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { refresh } from '../src/brain/context';
import { createProviders } from '../src/bank';
import { createVault, KEY_ENV } from '../src/bank/vault';
import { syncBank } from '../src/bank/sync';
import type { PlaidAccount, PlaidTxn } from '../src/bank/plaid';
import { receiveInbound, type InboundPhotos } from '../src/server/inbound';
import * as topicCopy from '../src/copy/topic';
import { TEST_KEY } from './support/fakeBank';
import type { Deps, IsoDay, UserState, VisionImage, WaitTimers } from '../src/types';

const TODAY = '2026-11-16'; // a Monday
const D = (n: number): IsoDay => addDays(TODAY, n);
const fx = (name: string): Record<string, unknown> => JSON.parse(readFileSync(new URL(`./fixtures/plaid/${name}.json`, import.meta.url), 'utf8'));
const KEYS = { PLAID_CLIENT_ID: 'plaid-client-0001', PLAID_SECRET: 'plaid-secret-zzzz-0002' };
const SWITCHES = { MEDIA_ENABLED: '1', SPLIT_ENABLED: '1', MULTI_BANK_ENABLED: '1', PHOTO_SPLIT_ENABLED: '1', PHOTO_WAIT_ENABLED: '1', CONVO_TOPIC_ENABLED: '1' };

afterEach(() => { vi.unstubAllEnvs(); });

// ---- pictures ------------------------------------------------------------------------------------------------------------------------
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
const IMG: VisionImage = { bytes: JPEG, contentType: 'image/jpeg' };
type Line = { name: string; qty: number; unit_price: number | null; line_total: number; loyalty_discount: number };
const L = (name: string, line_total: number): Line => ({ name, qty: 1, unit_price: line_total, line_total, loyalty_discount: 0 });
const TESCO = { kind: 'receipt', screenshot: null, receipt: { merchant: 'Tesco', total: 15.2, currency: 'GBP', date: TODAY, line_items: [L('Milk', 1.65), L('Bread', 1.4), L('Chicken', 12.15)], tax: 0, service: 0, discount: 0, loyalty_scheme: null } };
const NANDOS_SCREEN = { kind: 'bank_screenshot', receipt: null, screenshot: { transactions: [
  { merchant: "Nando's", amount: 42, currency: null, date: TODAY, direction: 'expense', category: 'Food', confidence: 0.95, isSubscription: false, cycle: null },
  { merchant: 'Uber', amount: 12.4, currency: null, date: TODAY, direction: 'expense', category: 'Transport', confidence: 0.95, isSubscription: false, cycle: null },
], balance: null } };
const RECEIPT_SPLIT = 'Got your Tesco receipt, 3 items. Split £15.20 for Tesco: £7.60 each for you and Jay. Shall I save it?';
const ADD_ASK = "Got your Tesco receipt, 3 items. Add this £15.20 to today's spending?";

/** A picture message as a route hands it over; `loads` counts each fetch. */
function photos() {
  const p = { loads: 0, value: undefined as unknown as InboundPhotos };
  p.value = { media: [{ url: 'simulator:1', contentType: 'image/jpeg' }], loadImages: async () => { p.loads += 1; return { images: [IMG], refused: [] }; } };
  return p;
}

/** Fake timers (Deps.timers): nothing fires until `advance`. */
function fakeTimers(): WaitTimers & { advance(ms: number): void; pending(): number } {
  let now = 0;
  let id = 0;
  const list = new Map<number, { at: number; fn: () => void }>();
  return {
    set: (fn, ms) => { id += 1; list.set(id, { at: now + ms, fn }); return id; },
    clear: (h) => { list.delete(h as number); },
    now: () => now,
    advance(ms) { now += ms; for (const [h, t] of [...list.entries()].sort((a, b) => a[1].at - b[1].at)) if (t.at <= now) { list.delete(h); t.fn(); } },
    pending: () => list.size,
  };
}

// ---- Plaid rows ----------------------------------------------------------------------------------------------------------------------
const PRIMARIES = ['TRANSFER_OUT', 'TRANSFER_IN', 'INCOME', 'FOOD_AND_DRINK', 'GENERAL_MERCHANDISE'];
/** One Plaid row in the sandbox shape (no transaction_code). `pounds` > 0 is money OUT (Plaid's sign). */
function row(id: string, day: IsoDay, name: string, pounds: number, detailed: string, merchant: string | null = null): PlaidTxn {
  return {
    transaction_id: id, account_id: 'chk', amount: pounds, iso_currency_code: 'GBP', date: day, authorized_date: day, name, merchant_name: merchant,
    transaction_code: null, personal_finance_category: { primary: PRIMARIES.find((p) => detailed.startsWith(`${p}_`)) ?? detailed, detailed },
    counterparties: [], payment_meta: { payee: null, payer: null, reference_number: null, by_order_of: null }, pending: false, pending_transaction_id: null,
  };
}
const CHECKING: PlaidAccount = { account_id: 'chk', name: 'Current Account', official_name: 'Plaid Gold Standard 0% Interest Checking', mask: '0000', type: 'depository', subtype: 'checking', balances: { current: 1000, iso_currency_code: 'GBP' } };
const PAY = [D(-80), D(-49), D(-19)].map((d, n) => row(`pay${n}`, d, 'ACME LTD SALARY', -2000, 'INCOME_SALARY'));

// ---- the world -----------------------------------------------------------------------------------------------------------------------

/**
 * Sam. With `plaid`: a Plaid current account linked through the real link path (pay history only; the rows under test are pushed later,
 * so only a sync brings them in). Without: the demo persona with no bank. `switches`: every run 10 switch on, or none.
 */
async function world(o: { plaid: boolean; switches: boolean; vision?: unknown }) {
  if (o.switches) for (const [k, v] of Object.entries(SWITCHES)) vi.stubEnv(k, v);
  else { vi.stubEnv('MEDIA_ENABLED', '1'); vi.stubEnv('SPLIT_ENABLED', '1'); }
  const store = createStore();
  const clock = createClock(localAt(TODAY, '09:00').toISOString());
  const rows: PlaidTxn[] = [...PAY];
  const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
  const f = (async (input: RequestInfo | URL) => {
    switch (new URL(String(input)).pathname) {
      case '/link/token/get': return json(fx('link_token_get'));
      case '/item/public_token/exchange': return json(fx('item_public_token_exchange'));
      case '/accounts/balance/get': case '/accounts/get': return json({ accounts: [CHECKING], item: { institution_name: 'Royal Bank of Plaid' } });
      case '/auth/get': return json({ numbers: { bacs: [] } });
      case '/transactions/sync': return json({ added: rows.map((r) => ({ ...r })), modified: [], removed: [], has_more: false, next_cursor: 'c1', transactions_update_status: 'HISTORICAL_UPDATE_COMPLETE' });
      default: return new Response('{}', { status: 404 });
    }
  }) as typeof fetch;
  let vision: unknown = o.vision ?? TESCO;
  const llm = new FakeLlm({ classify: null, vision: () => vision });
  const timers = fakeTimers();
  const env = { ...KEYS, BANK_PROVIDER_GB: 'plaid', [KEY_ENV]: TEST_KEY };
  const deps: Deps = {
    store, clock, llm, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test', timers,
    bank: { providers: createProviders(env, f, () => clock.now()), vault: createVault({ [KEY_ENV]: TEST_KEY }) },
  };
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: o.plaid ? 'bank' : 'sam', consent: true, email: 'sam@example.com' });
  if (o.plaid) {
    const linked = await deps.bank!.providers.plaid.finish({ token: 't', callbackUrl: 'https://stash.test/link/t/back', query: {}, meta: { link_token: String(fx('link_token_get').link_token) } });
    await completeLink(deps, store.require(userId), linked);
  }
  const st = store.require(userId);
  if (st.onboarding) st.onboarding.step = 'done';
  for (const q of st.questions) q.status = 'answered';
  st.profile.paidAt = localAt(TODAY, '09:00').toISOString();
  store.put(st);
  clock.set(localAt(TODAY, '13:00').toISOString());
  const s = (): UserState => store.require(userId);
  const start = s().outbox.length;
  const send = { flushHeld: async () => 0 };
  const w = {
    deps, store, clock, llm, timers, rows, userId, s,
    /** Everything Stash sent from the start of the journey. */
    replies: (): string[] => s().outbox.slice(start).map((m) => m.text),
    photo: (p = photos(), text = '', read?: unknown) => { if (read !== undefined) vision = read; return receiveInbound(deps, send, { userId, text, channel: 'imessage', photos: p.value }); },
    text: (t: string) => receiveInbound(deps, send, { userId, text: t, channel: 'imessage' }),
    later: (ms: number) => { clock.set(new Date(clock.now().getTime() + ms).toISOString()); timers.advance(ms); },
    sync: () => syncBank(deps, userId, clock.now()),
    snap: () => { const x = s(); const snap = refresh(x, clock.now()); store.put(x); return snap; },
    spentToday: () => w.snap().day.spentToday,
  };
  return w;
}

// ===========================================================================
// 1. Receipt photo, 5 s later "split this with Jay", yes; Jay pays back through Plaid
// ===========================================================================
describe('journey 1: a receipt photo, "split this with Jay" 5 s later, yes, then Jay pays back through Plaid', () => {
  it('one message, one read-back; the spend is counted once (the bank\'s Tesco payment merges into it); Jay\'s transfer is matched to the split, never income', async () => {
    const w = await world({ plaid: true, switches: true });
    const before = w.spentToday();
    const p = photos();
    const held = w.photo(p);
    w.later(5_000);
    await w.text('split this with Jay');
    await held;
    // One merged message: the receipt with its caption, one read, one reply.
    expect(w.replies()).toEqual([RECEIPT_SPLIT]);
    expect(p.loads).toBe(1);
    expect(w.llm.visionCalls).toHaveLength(1);
    expect(w.timers.pending()).toBe(0);
    expect(w.spentToday()).toBe(before);

    await w.text('yes');
    expect(w.s().splits).toHaveLength(1);
    const split = w.s().splits![0];
    expect(split.people).toMatchObject([{ name: 'Jay', owedMinor: 760, status: 'open' }]);
    expect(w.spentToday() - before).toBe(1520);
    const basket = w.s().baskets!.at(-1)!;
    expect(basket.txnId).toBe(split.spendTxnId);

    // The card payment for the same shop lands from the bank: merged into the log, so the £15.20 is counted once.
    w.rows.push(row('tesco1', TODAY, 'TESCO STORES 3317', 15.2, 'GENERAL_MERCHANDISE_SUPERSTORES', 'Tesco'));
    await w.sync();
    expect(w.s().txns.filter((t) => t.amount === -1520)).toHaveLength(1);
    expect(w.spentToday() - before).toBe(1520);

    // Jay's £7.60 arrives through Plaid: matched to his share (or asked "has Jay paid?"), never counted as income.
    w.later(60 * 60 * 1000);
    const incomeBefore = w.snap().plan.incomeWeekly;
    w.rows.push(row('jay1', TODAY, 'FASTER PAYMENT FROM JAY SMITH', -7.6, 'TRANSFER_IN_ACCOUNT_TRANSFER'));
    await w.sync();
    w.snap();
    const jay = w.s().splits![0].people[0];
    const asked = w.s().questions.some((q) => q.kind === 'split_paid' && q.status !== 'answered' && q.status !== 'skipped');
    expect(jay.status === 'paid' ? jay.paidTxnId : asked).toBeTruthy();
    expect(w.snap().plan.incomeWeekly).toBe(incomeBefore);
    expect(w.snap().analysis.incomes.some((i) => i.counted && i.txnIds.some((x) => x.startsWith('plaid_jay1')))).toBe(false);
    // Still one spend for the receipt.
    expect(w.s().txns.filter((t) => t.amount === -1520)).toHaveLength(1);
  });
});

// ===========================================================================
// 2. A bank screenshot with "split the Nando's with Sam" on a Plaid-linked account
// ===========================================================================
describe('journey 2: a bank screenshot with "split the Nando\'s with Sam", Plaid linked', () => {
  it('the stored Nando\'s payment is the split\'s: nothing logged on the yes, spending unchanged', async () => {
    const w = await world({ plaid: true, switches: true, vision: NANDOS_SCREEN });
    w.rows.push(row('nandos1', TODAY, 'NANDOS 1234 LONDON', 42, 'FOOD_AND_DRINK_RESTAURANT', "Nando's"));
    await w.sync();
    const stored = w.s().txns.find((t) => t.id.startsWith('plaid_nandos1'))!;
    expect(stored).toBeDefined();
    const before = w.spentToday();
    const count = w.s().txns.length;
    // Pictures with words are never held: handled at once.
    await w.photo(photos(), "split the Nando's with Sam");
    expect(w.timers.pending()).toBe(0);
    expect(w.replies().at(-1)).toBe("Split £42 for Nando's: £21 each for you and Sam. Shall I save it?");
    expect(w.s().flow).toMatchObject({ type: 'split', draft: { spendTxnId: stored.id } });
    await w.text('yes');
    expect(w.s().splits![0].spendTxnId).toBe(stored.id);
    expect(w.s().txns.length).toBe(count);
    expect(w.s().txns.filter((t) => t.amount === -4200)).toHaveLength(1);
    expect(w.spentToday()).toBe(before);
  });
});

// ===========================================================================
// 3. The Dubai subject across a receipt photo
// ===========================================================================
/** Dubai, the when, then a receipt photo held and answered as a receipt ("Add this £15.20…?" left waiting). */
async function dubaiThenReceipt(w: Awaited<ReturnType<typeof world>>): Promise<void> {
  await w.text('I want to go to Dubai');
  w.later(30_000);
  await w.text('in March');
  w.later(30_000);
  const held = w.photo();
  w.later(8_000);
  await held;
  w.later(30_000);
}

describe('journey 3: the Dubai subject with a receipt photo in the middle', () => {
  // Fixed (run 10, after review): while the receipt's "Add this £15.20…?" waits (flow receipt_log), a pure price or time that answers the
  // subject's own question (asked just before the photo) fills the subject, and the receipt question is asked again (never dropped). A
  // yes or no still answers the receipt; a spend sentence still logs. Before the fix the reply was the "Did you mean … 1 Log £1,000 you
  // spent" menu (one tap logged the trip's price as spending) and the receipt question was dropped.
  it('"I want to go to Dubai" -> "in March" -> a receipt photo (answered as a receipt) -> "about £1000" still fills the cost; nothing logged from it', async () => {
    const w = await world({ plaid: false, switches: true });
    await w.text('I want to go to Dubai');
    expect(w.replies().at(-1)).toBe(topicCopy.opening({ kind: 'trip', label: 'Dubai trip' }));
    w.later(30_000);
    await w.text('in March');
    expect(w.replies().at(-1)).toBe(topicCopy.ASK_COST);
    w.later(30_000);
    const held = w.photo();
    w.later(8_000);
    await held;
    expect(w.replies().at(-1)).toBe(ADD_ASK);
    expect(w.s().topic).toMatchObject({ label: 'Dubai trip' });
    w.later(30_000);
    const txns = w.s().txns.length;
    await w.text('about £1000');
    expect(w.s().topic).toMatchObject({ label: 'Dubai trip', costMinor: 100000 });
    expect(w.replies().at(-2)).toMatch(/Dubai trip/);
    expect(w.replies().join('\n')).not.toMatch(/haven't counted|Did you mean|Log £1,000/);
    expect(w.s().txns.length).toBe(txns);
    expect(w.s().txns.some((t) => t.amount === -100000)).toBe(false);
  });
});

describe('journey 3: the receipt question is kept, and still answered by yes / no', () => {
  it('after the subject\'s answer the receipt question is asked again and stays open; "yes" then adds the £15.20', async () => {
    const w = await world({ plaid: false, switches: true });
    await dubaiThenReceipt(w);
    await w.text('about £1000');
    expect(w.replies().at(-1)).toBe("Add this £15.20 to today's spending?");
    expect(w.s().flow?.type).toBe('receipt_log');
    expect(w.replies().at(-2)).not.toContain(topicCopy.GOAL_OFFER); // a "yes" next must be the receipt's, not the goal offer's
    const txns = w.s().txns.length;
    await w.text('yes');
    expect(w.s().txns.length).toBe(txns + 1);
    expect(w.s().txns.some((t) => t.amount === -1520)).toBe(true);
  });

  it('"yes" straight to the receipt question still adds the receipt (the subject is left as it was)', async () => {
    const w = await world({ plaid: false, switches: true });
    await dubaiThenReceipt(w);
    const txns = w.s().txns.length;
    await w.text('yes');
    expect(w.s().txns.length).toBe(txns + 1);
    expect(w.s().topic?.costMinor).toBeUndefined();
  });

  it('"no" straight to the receipt question adds nothing', async () => {
    const w = await world({ plaid: false, switches: true });
    await dubaiThenReceipt(w);
    const txns = w.s().txns.length;
    await w.text('no');
    expect(w.s().txns.length).toBe(txns);
    expect(w.s().flow).toBeUndefined();
  });

  it('"spent £20 on lunch" while the receipt question waits still logs one spend, not the trip', async () => {
    const w = await world({ plaid: false, switches: true });
    await dubaiThenReceipt(w);
    const txns = w.s().txns.length;
    await w.text('spent £20 on lunch');
    expect(w.s().txns.length).toBe(txns + 1);
    expect(w.s().topic?.costMinor).toBeUndefined();
  });

  it('the when slot: "in March" while the receipt question waits (Stash asked when) fills the when, asks the cost, keeps the receipt question', async () => {
    const w = await world({ plaid: false, switches: true });
    await w.text('I want to go to Dubai');
    expect(w.replies().at(-1)).toBe(topicCopy.opening({ kind: 'trip', label: 'Dubai trip' }));
    w.later(30_000);
    const held = w.photo();
    w.later(8_000);
    await held;
    expect(w.replies().at(-1)).toBe(ADD_ASK);
    w.later(30_000);
    const txns = w.s().txns.length;
    await w.text('in March');
    expect(w.s().topic?.when).toMatchObject({ text: 'in March' });
    expect(w.replies().at(-2)).toBe(topicCopy.ASK_COST);
    expect(w.replies().at(-1)).toBe("Add this £15.20 to today's spending?");
    expect(w.s().flow?.type).toBe('receipt_log');
    expect(w.s().txns.length).toBe(txns);
  });
});

describe('journey 3b: the same, with the receipt question answered before the cost', () => {
  it('"no" to the receipt, then "about £1000": the cost fills the subject; nothing logged', async () => {
    const w = await world({ plaid: false, switches: true });
    await w.text('I want to go to Dubai');
    w.later(30_000);
    await w.text('in March');
    w.later(30_000);
    const held = w.photo();
    w.later(8_000);
    await held;
    await w.text('no');
    w.later(30_000);
    const txns = w.s().txns.length;
    await w.text('about £1000');
    expect(w.s().topic).toMatchObject({ label: 'Dubai trip', costMinor: 100000 });
    expect(w.s().txns.length).toBe(txns);
  });
});

// ===========================================================================
// 4. Every run 10 switch off: the same messages, the base behaviour
// ===========================================================================
describe('journey 4: every run 10 switch off', () => {
  it('journey 1\'s messages: no hold (the photo is answered at once, the words read on their own), no topic', async () => {
    const w = await world({ plaid: true, switches: false });
    await w.photo();
    expect(w.timers.pending()).toBe(0);
    expect(w.replies()).toEqual([ADD_ASK]);
    w.later(5_000);
    await w.text('split this with Jay');
    // The base reply: the receipt sent alone is not "this" (finding A1, fixed only behind PHOTO_SPLIT_ENABLED).
    expect(w.replies()).toEqual([ADD_ASK, 'Which one do you want to split with Jay? Just say the amount, like "£60".']);
    expect(w.s().splits ?? []).toHaveLength(0);
    expect(w.s().topic).toBeUndefined();
  });

  it('journey 2\'s messages: the screenshot\'s split words are routed with no knowledge of the picture', async () => {
    const w = await world({ plaid: true, switches: false, vision: NANDOS_SCREEN });
    w.rows.push(row('nandos1', TODAY, 'NANDOS 1234 LONDON', 42, 'FOOD_AND_DRINK_RESTAURANT', "Nando's"));
    await w.sync();
    const count = w.s().txns.length;
    await w.photo(photos(), "split the Nando's with Sam");
    expect(w.timers.pending()).toBe(0);
    // The base reading of the words alone: "the Nando's" names the one Nando's payment today.
    expect(w.replies().at(-1)).toBe("Split £42 for the nando's: £21 each for you and Sam. Shall I save it?");
    // The vision prompt has no detail-screen line with the switch off.
    expect(w.llm.visionCalls[0].system).not.toMatch(/ONE payment/);
    expect(w.s().txns.length).toBe(count);
  });

  it('journey 3\'s messages: no subject is kept; the photo is answered at once', async () => {
    const w = await world({ plaid: false, switches: false });
    await w.text('I want to go to Dubai');
    await w.text('in March');
    expect(w.replies()).not.toContain(topicCopy.ASK_WHEN);
    expect(w.replies()).not.toContain(topicCopy.ASK_COST);
    await w.photo();
    expect(w.timers.pending()).toBe(0);
    expect(w.replies().at(-1)).toBe(ADD_ASK);
    await w.text('about £1000');
    expect(w.s().topic).toBeUndefined();
  });
});
