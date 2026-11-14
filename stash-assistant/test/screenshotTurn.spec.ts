// Task 13.1: a bank-app screenshot from a person with no linked bank. The photo goes through the real router (brain/router.ts →
// receiptTurn.ts → screenshotTurn.ts), the image read mocked at the vision boundary (FakeLlm's `vision` returns the model's JSON). The
// answer to "Add them?" is screenshotFlowTurn, called here directly with the flow the photo opened (test/screenshotRouter.spec.ts
// covers the same answer through the router's case 'screenshot'). MEDIA_ENABLED=1 and SCREENSHOT_ENABLED=1 unless a test
// says otherwise.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { FakeLlm } from '../src/brain/llm';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { withCurrency } from '../src/money';
import {
  describeScreenshotBatch, screenshotFlowTurn, screenshotsOn, screenshotYes, undoScreenshotBatch, type ScreenshotBatchChange, type ScreenshotFlowCtx,
} from '../src/brain/screenshotTurn';
import * as rc from '../src/copy/receipt';
import * as sc from '../src/copy/screenshot';
import { signUp } from './support/signUp';
import type { Deps, FlowState, OutboundMessage, Txn, UserState, VisionImage } from '../src/types';

const MON = '2026-11-09';
const TUE = '2026-11-10';
const WED = '2026-11-11';
/** A marker no other part of Stash would ever write: it must never appear in anything Stash keeps. */
const MARKER = 'SCREEN-PIXELS-7c1d0e-NEVER-STORED';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Buffer.from(MARKER.repeat(4))]);
const IMAGES: VisionImage[] = [{ bytes: PNG, contentType: 'image/png' }];
const TRACES = [MARKER, Buffer.from(PNG).toString('base64').slice(8, 40), Buffer.from(PNG).toString('hex').slice(16, 60)];

const on = () => { vi.stubEnv('MEDIA_ENABLED', '1'); vi.stubEnv('SCREENSHOT_ENABLED', '1'); };
afterEach(() => vi.unstubAllEnvs());

type Row = { merchant: string; amount: number; currency?: string | null; date?: string | null; direction?: string; category?: string; confidence?: number; isSubscription?: boolean };
const row = (merchant: string, amount: number, o: Partial<Row> = {}): Row => ({ merchant, amount, currency: null, date: WED, direction: 'expense', category: 'Food', confidence: 0.95, isSubscription: false, ...o });
const screen = (rows: Row[], balance: { amount: number; currency: string | null } | null = null) => ({
  kind: 'bank_screenshot', receipt: null,
  screenshot: { transactions: rows.map((r) => ({ cycle: null, ...r })), balance },
});

/** A Monzo-style list, Tue and Wed: £5.40 + £12.80 + £3.20 out on the days Stash adds to, plus money in, a bill and an older payment. */
const MONZO = screen([
  row('Pret A Manger', 5.4),
  row('Tesco', 12.8),
  row('Costa Coffee', 3.2, { date: TUE }),
  row('Salary ACME LTD', 1850, { direction: 'income', category: 'Other' }),
  row('Netflix', 10.99, { category: 'Subscriptions', isSubscription: true }),
  row('Boots', 7.5, { date: MON }),
], { amount: 412.33, currency: 'GBP' });

// ---- a demo person (no linked bank), on Wednesday ------------------------------------------------------------------------------------

async function world(o: { vision?: unknown; currency?: 'GBP' | 'NGN' } = {}) {
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  let answer: unknown = o.vision ?? MONZO;
  const llm = new FakeLlm({ vision: () => answer });
  const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const state = store.require(userId);
  for (const q of state.questions) q.status = 'answered';
  // Only this test's payments near these days: the persona's history is older than the join day anyway.
  state.txns = state.txns.filter((t) => t.date < addDays(MON, -7));
  refresh(state, clock.now());
  store.put(state);
  clock.set(londonAt(WED, '12:00').toISOString());
  const s = () => store.require(userId);
  const photo = (vision: unknown = answer, text = '') => { answer = vision; return handleInbound(deps, { userId, text, channel: 'simulator', images: IMAGES }); };
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  /** Spent this week so far (yesterday's spends count here too). */
  const week = () => { const d = refresh(s(), clock.now()).day; return d.spentBeforeToday + d.spentToday; };
  /** The answer to "Add them?", as the router will call it (its case 'screenshot'): the flow closed, yes or no read. */
  const answerFlow = async (yes: boolean): Promise<OutboundMessage[]> => {
    const st = s();
    const flow = st.flow as Extract<FlowState, { type: 'screenshot' }>;
    expect(flow?.type).toBe('screenshot');
    st.flow = undefined;
    const sent: OutboundMessage[] = [];
    const now = clock.now();
    const snap = refresh(st, now);
    const ctx: ScreenshotFlowCtx = {
      deps, userId, state: st, now,
      say: async (kind, text) => { sent.push(await deps.send(userId, kind, text)); },
      canLogOn: (day) => day === snap.today || (day === addDays(snap.today, -1) && day >= snap.plan.countFrom && day >= snap.plan.weekStart),
      remember: (change) => { (st.undo ??= []).push({ at: now.toISOString(), change: change as never }); },
    };
    await withCurrency(st.profile.currency, () => screenshotFlowTurn(ctx, flow, yes));
    store.put(st);
    return sent;
  };
  const batch = () => (s().undo ?? []).map((r) => r.change as unknown as ScreenshotBatchChange).find((c) => c.kind === 'screenshot_batch');
  return { store, clock, deps, llm, userId, s, photo, say, week, answerFlow, batch };
}

function clean(messages: OutboundMessage[]) {
  for (const m of messages) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
  }
}
const texts = (ms: OutboundMessage[]) => ms.map((m) => m.text);
const cashLog = (state: UserState, id: string, day: string, pence: number, description: string): Txn => {
  const t: Txn = { id, date: day, amount: -pence, description, type: 'cash_manual', category: 'Food' };
  state.txns.push(t);
  return t;
};

describe('the photo: one line, nothing added without the yes', () => {
  it('reads the money out on the days Stash adds to, and names everything left out, in one question', async () => {
    on();
    const w = await world();
    const before = w.week();
    const out = await w.photo();
    expect(texts(out)).toEqual(['I read 3 payments, £21.40, yesterday and today. I left out 1 from another day, 1 bill and money coming in. Add them?']);
    expect(out[0].kind).toBe('question');
    clean(out);
    expect(w.llm.visionCalls).toHaveLength(1);
    expect(w.week()).toBe(before);
    expect(w.s().flow).toMatchObject({
      type: 'screenshot', currency: 'GBP', skipped: 0,
      rows: [{ day: WED, amountMinor: 540, label: 'Pret A Manger' }, { day: WED, amountMinor: 1280, label: 'Tesco' }, { day: TUE, amountMinor: 320, label: 'Costa Coffee' }],
    });
  });

  it('a yes adds the money-out rows as the person\'s own spends, and one undo record holds the whole batch', async () => {
    on();
    const w = await world();
    const before = w.week();
    const beforeTxns = w.s().txns.length;
    await w.photo();
    const yes = await w.answerFlow(true);
    expect(yes).toHaveLength(1);
    expect(yes[0].text).toMatch(/^Added 3 payments, £21\.40\. /);
    clean(yes);
    expect(w.week()).toBe(before + 2140);
    const added = w.s().txns.slice(beforeTxns);
    expect(added.map((t) => [t.date, t.amount, t.description, t.type])).toEqual([
      [WED, -540, 'PRET A MANGER', 'cash_manual'], [WED, -1280, 'TESCO', 'cash_manual'], [TUE, -320, 'COSTA COFFEE', 'cash_manual'],
    ]);
    // The router's own-entry shape (cash_<time>_<n>, no account): each can be corrected like any typed spend.
    for (const t of added) { expect(t.id).toMatch(/^cash_[0-9a-z]+_\d+$/); expect(t.account).toBeUndefined(); }
    expect(new Set(added.map((t) => t.id)).size).toBe(3);
    // Money in, the bill and Monday's payment were not added.
    expect(w.s().txns.some((t) => t.date >= MON && (t.amount === 185_000 || t.amount === -1099 || t.amount === -750))).toBe(false);
    expect(w.s().undo).toHaveLength(1);
    expect(w.batch()).toEqual({ kind: 'screenshot_batch', txns: added, totalMinor: 2140 });
  });

  it('no adds nothing; anything other than the yes adds nothing', async () => {
    on();
    const w = await world();
    const before = w.week();
    await w.photo();
    expect(texts(await w.answerFlow(false))).toEqual([sc.SCREENSHOT_NOT_ADDED_LINE]);
    expect(w.week()).toBe(before);
    expect(w.s().undo ?? []).toEqual([]);
  });
});

describe('undo removes the batch exactly', () => {
  it('every spend the yes added goes, and nothing else: a log typed before it and the persona history stay', async () => {
    on();
    const w = await world();
    const lunch = cashLog(w.s(), 'cash_old_1', WED, 900, 'SANDWICH');
    const before = w.week();
    const kept = structuredClone(w.s().txns);
    await w.photo();
    await w.answerFlow(true);
    expect(w.week()).toBe(before + 2140);
    const ch = w.batch()!;
    const line = withCurrency('GBP', () => undoScreenshotBatch(w.s(), ch, w.clock.now()));
    expect(line).toMatch(/^Removed the 3 payments from your screenshot, £21\.40\. /);
    expect(checkMessage(line!, 'reply')).toEqual([]);
    expect(w.s().txns).toEqual(kept);
    expect(w.s().txns).toContainEqual(lunch);
    expect(w.week()).toBe(before);
    // A second time: nothing there to remove.
    expect(undoScreenshotBatch(w.s(), ch, w.clock.now())).toBeNull();
  });

  it('a row of the batch already removed: undo takes the rest, and says the right count and total', async () => {
    on();
    const w = await world();
    const before = w.week();
    await w.photo();
    await w.answerFlow(true);
    const ch = w.batch()!;
    w.s().txns = w.s().txns.filter((t) => t.id !== ch.txns[1].id); // the £12.80
    const line = withCurrency('GBP', () => undoScreenshotBatch(w.s(), ch, w.clock.now()));
    expect(line).toMatch(/^Removed the 2 payments from your screenshot, £8\.60\. /);
    expect(w.week()).toBe(before);
  });

  it('the batch is named for "Do you mean…?" and a named undo ("undo the £8.60")', () => {
    const ch: ScreenshotBatchChange = { kind: 'screenshot_batch', totalMinor: 860, txns: [
      { id: 'cash_a_1', date: WED, amount: -540, description: 'PRET A MANGER', type: 'cash_manual' },
      { id: 'cash_a_2', date: TUE, amount: -320, description: 'COSTA COFFEE', type: 'cash_manual' }] };
    expect(withCurrency('GBP', () => describeScreenshotBatch(ch))).toEqual({
      what: 'the 2 payments from your screenshot', say: 'undo the £8.60', amount: 860, text: 'screenshot payments pret a manger costa coffee',
    });
  });
});

describe('no double count against what is already counted', () => {
  it('rows matching a log (same shop and amount within 3 days) are left out and counted in the line', async () => {
    on();
    const w = await world();
    cashLog(w.s(), 'cash_x_1', TUE, 1280, 'TESCO'); // a day apart
    cashLog(w.s(), 'cash_x_2', WED, 540, 'PRET A MANGER');
    const before = w.week();
    const out = await w.photo();
    expect(texts(out)).toEqual(['I read 1 payment, £3.20, yesterday. I left out 2 already counted, 1 from another day, 1 bill and money coming in. Add it?']);
    expect(w.s().flow).toMatchObject({ type: 'screenshot', skipped: 2, rows: [{ day: TUE, amountMinor: 320, label: 'Costa Coffee' }] });
    await w.answerFlow(true);
    expect(w.week()).toBe(before + 320);
  });

  it('a log of the same amount that names no shop ("spent £12.80"): left out as maybe counted, never added on top', async () => {
    on();
    const w = await world();
    cashLog(w.s(), 'cash_y_1', WED, 1280, 'CASH SPEND');
    const out = await w.photo();
    expect(out[0].text).toMatch(/^I read 2 payments, £8\.60, yesterday and today\. I left out 1 that may already be counted, /);
  });

  it('the same screenshot sent twice: the second adds nothing', async () => {
    on();
    const w = await world();
    await w.photo();
    await w.answerFlow(true);
    const once = w.week();
    const again = await w.photo();
    expect(texts(again)).toEqual(['There\'s nothing new to add from that screen. I left out 3 already counted, 1 from another day, 1 bill and money coming in.']);
    clean(again);
    expect(w.s().flow).toBeUndefined();
    expect(w.week()).toBe(once);
  });

  it('a spend typed between the question and the yes is not counted twice', async () => {
    on();
    const w = await world();
    const before = w.week();
    await w.photo();
    const flow = w.s().flow;
    await w.say('spent £12.80 at tesco');
    expect(w.week()).toBe(before + 1280);
    w.s().flow = flow; // (the router keeps the newest question; put the screenshot's back to answer it)
    const yes = await w.answerFlow(true);
    expect(yes[0].text).toMatch(/^Added 2 payments, £8\.60\. 1 was counted since, so I left it out\. /);
    expect(w.week()).toBe(before + 2140);
  });
});

describe('the day turns between the question and the yes (rework finding 1)', () => {
  it('photo Wed 23:50, yes Thu 00:05: Tuesday\'s row is named as another day, never as counted, and the rest are added', async () => {
    on();
    const w = await world();
    w.clock.set(londonAt(WED, '23:50').toISOString());
    const before = w.week();
    expect(texts(await w.photo())).toEqual(['I read 3 payments, £21.40, yesterday and today. I left out 1 from another day, 1 bill and money coming in. Add them?']);
    w.clock.set(londonAt('2026-11-12', '00:05').toISOString());
    const yes = await w.answerFlow(true);
    expect(yes[0].text).toMatch(/^Added 2 payments, £18\.20\. 1 is from another day now, so I left it out\. /);
    expect(yes[0].text).not.toMatch(/counted since/);
    clean(yes);
    expect(w.week()).toBe(before + 1820);
  });

  it('photo Wed 23:50 of Tuesday\'s row alone, yes Thu 00:05: nothing added, and it says why (another day, not "already counted")', async () => {
    on();
    const w = await world({ vision: screen([row('Costa Coffee', 3.2, { date: TUE })]) });
    w.clock.set(londonAt(WED, '23:50').toISOString());
    const before = w.week();
    expect(texts(await w.photo())).toEqual(['I read 1 payment, £3.20, yesterday. Add it?']);
    w.clock.set(londonAt('2026-11-12', '00:05').toISOString());
    const yes = await w.answerFlow(true);
    expect(texts(yes)).toEqual(["That one's from another day now, so I haven't added it. I only add today's and yesterday's spending."]);
    expect(w.week()).toBe(before);
  });

  it('one counted since and one from another day: both said, each as what it is', async () => {
    on();
    const w = await world({ vision: screen([row('Costa Coffee', 3.2, { date: TUE }), row('Pret A Manger', 5.4)]) });
    w.clock.set(londonAt(WED, '23:50').toISOString());
    await w.photo();
    cashLog(w.s(), 'cash_z_1', WED, 540, 'PRET A MANGER');
    w.clock.set(londonAt('2026-11-12', '00:05').toISOString());
    expect(texts(await w.answerFlow(true))).toEqual(["1 was counted since and 1 is from another day now, so I haven't added anything."]);
  });
});

describe('the yes words', () => {
  it('"add them", "add them all", "go on then", "go on", "yes add them", "ok add them" are a yes; more words are not', () => {
    for (const t of ['add them', 'Add them all', 'go on then', 'go on', 'yes add them', 'ok add them', 'Add them!', 'yes, add them please', 'add it'])
      expect(screenshotYes(t), t).toBe(true);
    for (const t of ['add them but not the tesco one', 'go on holiday', "don't add them", 'add', 'yes', 'no'])
      expect(screenshotYes(t), t).toBe(false);
  });
});

describe('money in is never added', () => {
  it('a screen of only money in: nothing to add, one line, no question', async () => {
    on();
    const w = await world({ vision: screen([row('Salary', 1850, { direction: 'income' }), row('Refund Amazon', 25, { direction: 'income' })]) });
    const before = w.week();
    const out = await w.photo();
    expect(texts(out)).toEqual(['There\'s nothing new to add from that screen. I left out money coming in.']);
    expect(w.s().flow).toBeUndefined();
    expect(w.week()).toBe(before);
    expect(w.s().txns.some((t) => t.amount > 0 && t.date >= MON)).toBe(false);
  });

  it('a row the model could not place as in or out is never added', async () => {
    on();
    const w = await world({ vision: screen([row('Transfer J Smith', 40, { direction: 'unknown' }), row('Pret A Manger', 5.4)]) });
    const out = await w.photo();
    expect(texts(out)).toEqual(['I read 1 payment, £5.40, today. I left out 1 I couldn\'t read clearly. Add it?']);
    await w.answerFlow(true);
    expect(w.s().txns.some((t) => t.date >= MON && Math.abs(t.amount) === 4000)).toBe(false);
  });
});

describe('a linked person', () => {
  it('gets one line saying their bank already sends these; nothing read further, nothing added, no question', async () => {
    on();
    const w = await world();
    w.s().bank = { provider: 'truelayer', accounts: [], ownNames: [], status: 'ok' };
    const before = w.s().txns.length;
    const out = await w.photo();
    expect(texts(out)).toEqual([sc.SCREENSHOT_LINKED_LINE]);
    clean(out);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().txns).toHaveLength(before);
    w.s().bank!.status = 'needs_relink';
    expect(texts(await w.photo())).toEqual([sc.SCREENSHOT_RELINK_LINE]);
  });

  it('a bank linked between the question and the yes: nothing added', async () => {
    on();
    const w = await world();
    const before = w.week();
    await w.photo();
    w.s().bank = { provider: 'truelayer', accounts: [], ownNames: [], status: 'ok' };
    expect(texts(await w.answerFlow(true))).toEqual([sc.SCREENSHOT_LINKED_LINE]);
    expect(w.week()).toBe(before);
  });
});

describe('another currency, or a screen that cannot be read', () => {
  it('naira on a pound Stash gets the existing currency line; nothing kept or asked', async () => {
    on();
    const w = await world({ vision: screen([row('Shoprite', 8400, { currency: 'NGN' }), row('Bolt', 3000, { currency: 'NGN' })]) });
    const out = await w.photo();
    expect(texts(out)).toEqual(["Your Stash is in pounds, so I can't add ₦11,400. Send it in £?"]);
    expect(w.s().flow).toBeUndefined();
  });

  it('a currency Stash does not keep (USD) gets one line', async () => {
    on();
    const w = await world({ vision: screen([row('Target', 20, { currency: 'USD' })]) });
    expect(texts(await w.photo())).toEqual(["That screen is in USD and your Stash is in pounds, so I haven't added anything."]);
    expect(w.s().flow).toBeUndefined();
  });

  it('a screen with no payments read, or only unclear rows: one line, nothing added', async () => {
    on();
    const w = await world({ vision: screen([]) });
    const before = w.week();
    expect(texts(await w.photo())).toEqual([sc.SCREENSHOT_EMPTY_LINE]);
    expect(texts(await w.photo(screen([row('Blurry', 9.99, { confidence: 0.2 }), row('No date', 4, { date: null })]))))
      .toEqual(["There's nothing new to add from that screen. I left out 2 I couldn't read clearly."]);
    // An answer that does not fit the schema is the existing unread line.
    expect(texts(await w.photo({ kind: 'bank_screenshot', screenshot: { transactions: 'lots' } }))).toEqual(["I couldn't read that photo. Could you send a clearer one, or type what it says?"]);
    expect(w.s().flow).toBeUndefined();
    expect(w.week()).toBe(before);
  });
});

describe('words beside the screenshot', () => {
  it('are not read for a spend; an amount that is not on the screen is named back before the question', async () => {
    on();
    const w = await world();
    const before = w.week();
    const out = await w.photo(MONZO, 'also spent £4 on a coffee');
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe('I read 3 payments, £21.40, yesterday and today. I left out 1 from another day, 1 bill and money coming in. I\'ve only read the screen. Send the £4 on its own and I\'ll add it. Add them?');
    clean(out);
    expect(w.week()).toBe(before);
    // An amount that IS on the screen is the screen itself: no extra line.
    const same = await (await world()).photo(MONZO, 'spent £12.80 at tesco');
    expect(same[0].text).toBe('I read 3 payments, £21.40, yesterday and today. I left out 1 from another day, 1 bill and money coming in. Add them?');
  });
});

describe('words beside the screenshot: only a money-out row of the screen hides an amount (rework finding 2)', () => {
  it('"spent £20 on dinner" beside a £20 refund coming in and a £5 Pret: the £20 is named back before "Add it?"', async () => {
    on();
    const w = await world({ vision: screen([row('Amazon refund', 20, { direction: 'income', category: 'Shopping' }), row('Pret A Manger', 5)]) });
    const before = w.week();
    const out = await w.photo(undefined, 'spent £20 on dinner');
    expect(texts(out)).toEqual(["I read 1 payment, £5, today. I left out money coming in. I've only read the screen. Send the £20 on its own and I'll add it. Add it?"]);
    clean(out);
    expect(w.week()).toBe(before);
  });

  it('a bill, an older or an unclear row of the same amount does not hide it either; a row already counted does', async () => {
    on();
    const bill = await world({ vision: screen([row('Netflix', 20, { category: 'Subscriptions', isSubscription: true }), row('Old', 20, { date: MON }), row('Blur', 20, { confidence: 0.1 })]) });
    expect((await bill.photo(undefined, 'spent £20 on dinner'))[0].text).toMatch(/Send the £20 on its own and I'll add it\.$/);
    const counted = await world({ vision: screen([row('Tesco', 20)]) });
    cashLog(counted.s(), 'cash_c_1', WED, 2000, 'TESCO');
    expect(texts(await counted.photo(undefined, 'spent £20 at tesco'))).toEqual(["There's nothing new to add from that screen. I left out 1 already counted."]);
  });
});

describe('privacy', () => {
  it('the image bytes are never kept: not in the state, the flow, the thread or the undo list', async () => {
    on();
    const w = await world();
    await w.photo();
    await w.answerFlow(true);
    const kept = JSON.stringify(w.store.list());
    for (const t of TRACES) expect(kept.includes(t), t).toBe(false);
  });
});

describe('flags off: exactly as before the task', () => {
  it('SCREENSHOT_ENABLED unset (photos on): the one "not yet" line, nothing read into a flow, nothing added', async () => {
    vi.stubEnv('MEDIA_ENABLED', '1');
    expect(screenshotsOn()).toBe(false);
    const w = await world();
    const before = w.week();
    expect(texts(await w.photo())).toEqual([rc.SCREENSHOT_NOT_YET_LINE]);
    expect(w.s().flow).toBeUndefined();
    expect(w.week()).toBe(before);
    // With words: the words get their usual reply, as before.
    const withWords = await w.photo(MONZO, 'help');
    const plain = await (await world()).say('help');
    expect(texts(withWords)).toEqual(texts(plain));
  });

  it("SCREENSHOT_ENABLED=1 but MEDIA_ENABLED unset: pictures never reach the brain; '0' or 'true' is off", async () => {
    vi.stubEnv('SCREENSHOT_ENABLED', '1');
    expect(screenshotsOn()).toBe(false);
    const w = await world();
    const out = await w.photo();
    expect(out).toEqual([]);
    expect(w.llm.visionCalls).toHaveLength(0);
    expect(screenshotsOn({ MEDIA_ENABLED: '1', SCREENSHOT_ENABLED: 'true' })).toBe(false);
    expect(screenshotsOn({ MEDIA_ENABLED: '1', SCREENSHOT_ENABLED: '0' })).toBe(false);
    expect(screenshotsOn({ MEDIA_ENABLED: '1', SCREENSHOT_ENABLED: '1' })).toBe(true);
  });
});
