// Task 2.1, rework round 1: a hung bank, pending payments that settle differently, a cash log made after the bank payment,
// provider errors in logs, how ambiguity is counted, and a lost key. Every bank call goes through the fake fetch.
import fastify from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, localAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { spendToday } from '../src/copy/messages';
import { advanceTo } from '../src/scheduler/scheduler';
import { createProviders } from '../src/bank';
import { describeFailure, LinkError, PROVIDER_TIMEOUT_MS } from '../src/bank/types';
import { createMono, monoDate } from '../src/bank/mono';
import { createTrueLayer, trueLayerTo } from '../src/bank/truelayer';
import { createVault } from '../src/bank/vault';
import { consentEnded, mergeFetched, ON_DEMAND_WAIT_MS, SYNC_DEADLINE_MS, syncBank } from '../src/bank/sync';
import { ConsentError } from '../src/bank/types';
import { checkMessage } from '../src/copy/format';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import type { Deps, Txn } from '../src/types';
import { addBankUser, bankWorld, fakeBank, MONO_ACCOUNT, TEST_KEY, TL_REFRESH, TL_ROTATED, type BankItem, type BankWorld } from './support/fakeBank';

const MON = '2026-11-09';
const at = (day: string, hhmm: string) => localAt(day, hhmm).toISOString();
const D = (n: number) => addDays(MON, n);
const spy = vi.fn();
let realFetch: typeof fetch;
beforeEach(() => { realFetch = globalThis.fetch; globalThis.fetch = spy as unknown as typeof fetch; spy.mockReset(); });
afterEach(() => { vi.useRealTimers(); globalThis.fetch = realFetch; expect(spy).not.toHaveBeenCalled(); });

const buy = (id: string, day: string, desc: string, pounds: number, extra: Partial<BankItem> = {}): BankItem => ({
  id, at: `${day}T10:00:00Z`, desc, amount: pounds, type: 'DEBIT', category: 'PURCHASE', ...extra,
});
const state = (w: BankWorld) => w.store.require(w.userId);
const spentToday = (w: BankWorld) => refresh(state(w), w.clock.now()).day.spentToday;
const say = (w: BankWorld, text: string) => handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' });
const recent = (pence: number) => (t: Txn) => t.amount === -pence && t.date >= MON;

// ---------------------------------------------------------------------------
describe('a bank that never answers', () => {
  it('"what did I spend today" answers within the bound with the figure Stash already has, and the next daily sync is ok', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('n1', MON, 'PRET A MANGER', 6)] });
    w.bank.mode = 'hang';
    w.setNow(at(MON, '10:00'));
    let answered = false;
    const reply = say(w, 'what did I spend today?').then((r) => { answered = true; return r; });
    await vi.advanceTimersByTimeAsync(ON_DEMAND_WAIT_MS - 1);
    expect(answered).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const out = await reply;
    expect(answered).toBe(true);
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe(spendToday({ day: refresh(state(w), w.clock.now()).day })); // the old figure: nothing was spent yet
    expect(spentToday(w)).toBe(0);

    // The hung call is given up on by itself, and the user is not stuck behind it.
    await vi.advanceTimersByTimeAsync(PROVIDER_TIMEOUT_MS);
    expect(state(w).bank!.status).toBe('ok');
    w.bank.mode = 'ok';
    await advanceTo(w.deps, localAt(MON, '13:30'));
    expect(state(w).txns.some((t) => t.id === 'tl_n1')).toBe(true);
    expect(spentToday(w)).toBe(600);
  });

  it('a sync stuck for good (past the per-call limit) is given up on at the deadline, and the next one runs instead of being "skipped" forever', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('n1', MON, 'PRET', 6)] });
    const real = w.deps.bank!.providers.truelayer.sync;
    w.deps.bank!.providers.truelayer.sync = () => new Promise(() => {}); // hangs outside any fetch
    const first = syncBank(w.deps, w.userId, new Date(at(MON, '13:00')));
    await vi.advanceTimersByTimeAsync(SYNC_DEADLINE_MS);
    expect((await first).status).toBe('failed');
    w.deps.bank!.providers.truelayer.sync = real;
    // Three days later it still works (the probe saw "skipped" three times).
    const statuses: string[] = [];
    for (const day of [D(1), D(2), D(3)]) statuses.push((await syncBank(w.deps, w.userId, new Date(at(day, '13:00')))).status);
    expect(statuses).toEqual(['ok', 'ok', 'ok']);
    expect(state(w).txns.some((t) => t.id === 'tl_n1')).toBe(true);
  });

  it('a thrown sync in the on-demand path never breaks the reply', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    w.deps.bank!.providers.truelayer.sync = async () => { throw new Error('boom'); };
    w.setNow(at(MON, '11:00'));
    const out = await say(w, 'what did I spend today?');
    expect(out).toHaveLength(1);
    expect(state(w).bank!.status).toBe('ok');
  });
});

// ---------------------------------------------------------------------------
const tx = (id: string, date: string, amount: number, description: string, extra: Partial<Txn> = {}): Txn => ({ id, date, amount, description, type: 'card', ...extra });
const cash = (id: string, date: string, pence: number): Txn => tx(id, date, -pence, 'LUNCH', { type: 'cash_manual' });
const opts = { pendingComplete: true, mergeCash: true };
const sum = (ts: readonly Txn[]) => ts.reduce((n, t) => n + t.amount, 0);

describe('pending payments that settle in another way', () => {
  it('a fuel pre-authorisation (£24 hold) booked as £12 under a new id and new wording, hold still listed: counts £12', () => {
    const hold = tx('tlp_f', MON, -2400, 'SHELL FUEL', { pending: true });
    const r = mergeFetched([hold], [tx('tl_g', D(1), -1200, 'SHELL 1234'), { ...hold }], opts);
    expect(sum([...r.kept, ...r.added])).toBe(-1200);
    expect([...r.kept, ...r.added].map((t) => t.id)).toEqual(['tl_g']);
    // The next sync, with the bank still listing the hold: it does not come back.
    const again = mergeFetched(r.kept, [tx('tl_g', D(1), -1200, 'SHELL 1234'), { ...hold }], opts);
    expect(sum([...again.kept, ...again.added])).toBe(-1200);
    // ...and not when the pending list was incomplete either.
    const partial = mergeFetched(r.kept, [{ ...hold }], { ...opts, pendingComplete: false });
    expect(sum([...partial.kept, ...partial.added])).toBe(-1200);
  });

  it('never hides a second purchase: a pending payment still listed beside a booked one is TWO payments', () => {
    const pend = (id: string, date: string, pence: number, desc: string) => tx(id, date, -pence, desc, { pending: true });
    const rows: [string, Txn, Txn, number][] = [
      ['Costa £5 pending, Pret £5 booked', pend('tlp_1', MON, 500, 'COSTA'), tx('tl_b', D(1), -500, 'PRET A MANGER'), -1000],
      ['same bank wording, £5 and £4.50 at two shops', pend('tlp_1', MON, 500, 'CARD PAYMENT TO COSTA LONDON'), tx('tl_b', D(1), -450, 'CARD PAYMENT TO PRET LONDON'), -950],
      ['two £3.20 coffees at the same shop', pend('tlp_1', MON, 320, 'COSTA COFFEE'), tx('tl_b', D(1), -320, 'COSTA COFFEE'), -640],
      ['a fuel hold and a hotel payment (both hold kinds, not the same merchant)', pend('tlp_1', MON, 2400, 'SHELL FUEL'), tx('tl_b', D(1), -1200, 'HILTON HOTEL LONDON'), -3600],
      ['Amazon £20 pending and £18 booked', pend('tlp_1', MON, 2000, 'AMAZON.CO.UK*2K4LM'), tx('tl_b', D(1), -1800, 'AMAZON.CO.UK*9XQ77'), -3800],
    ];
    for (const [name, hold, booked, total] of rows) {
      const r = mergeFetched([hold], [booked, { ...hold }], opts);
      expect(sum([...r.kept, ...r.added]), name).toBe(total);
      // The same when the hold was already stored and the booked one comes a day later (the bank still lists the hold).
      const later = mergeFetched([hold, tx('x', D(-20), -1, 'OLD')], [booked, { ...hold }], opts);
      expect(sum([...later.kept, ...later.added]) + 1, name).toBe(total);
    }
  });

  it('a hold that has gone from the bank\'s list and a booked payment of the same amount at the same merchant: one payment', () => {
    const hold = tx('tlp_1', MON, -320, 'COSTA COFFEE 4821', { pending: true });
    const r = mergeFetched([hold], [tx('tl_b', D(1), -320, 'CARD PAYMENT TO COSTA LONDON')], opts);
    expect(sum([...r.kept, ...r.added])).toBe(-320);
    expect(r.kept.map((t) => t.id)).toEqual(['tl_b']);
    // With the bank\'s pending list incomplete nothing is guessed: both stay until the hold is a week old.
    const partial = mergeFetched([hold], [tx('tl_b', D(1), -320, 'COSTA COFFEE')], { ...opts, pendingComplete: false, today: D(1) });
    expect(sum([...partial.kept, ...partial.added])).toBe(-640);
    const week = mergeFetched([hold], [], { ...opts, pendingComplete: false, today: D(9) });
    expect(week.kept).toEqual([]);
    // The bank's own reference always links them, listed or not.
    const byRef = mergeFetched([tx('tlp_2', MON, -500, 'COSTA', { pending: true, ref: 'r-9' })], [tx('tl_c', D(1), -500, 'PRET', { ref: 'r-9' })], { ...opts, pendingComplete: false });
    expect(sum([...byRef.kept, ...byRef.added])).toBe(-500);
  });

  it('two fuel brands are two merchants: a Shell £60 hold still listed and a BP £45 payment count £105', () => {
    const hold = tx('tlp_s', MON, -6000, 'SHELL FUEL 4412', { pending: true });
    const bp = tx('tl_bp', D(1), -4500, 'BP CONNECT 1234');
    const r = mergeFetched([hold], [bp, { ...hold }], opts);
    expect(sum([...r.kept, ...r.added])).toBe(-10500);
    // Arriving together for the first time is the same: two payments.
    const first = mergeFetched([], [bp, { ...hold }], opts);
    expect(sum([...first.kept, ...first.added])).toBe(-10500);
    // Esso and Texaco, a hold settled for less: still two.
    const esso = mergeFetched([tx('tlp_e', MON, -5000, 'ESSO 9911', { pending: true })], [tx('tl_t', D(1), -3000, 'TEXACO 22'), tx('tlp_e', MON, -5000, 'ESSO 9911', { pending: true })], opts);
    expect(sum([...esso.kept, ...esso.added])).toBe(-8000);
  });

  it('a hold gone from the full list is not "settled" by the same amount at ANOTHER merchant: Costa £5 relisted beside a booked Pret £5 is £10', () => {
    const costa = tx('tlp_c', MON, -500, 'COSTA COFFEE', { pending: true });
    const pret = tx('tl_p', D(1), -500, 'PRET A MANGER');
    const gone = mergeFetched([costa], [pret], opts); // the hold is missing from this (complete) list
    expect(gone.kept.map((t) => t.id)).toEqual([]);
    expect(gone.added.map((t) => [t.id, t.supersedes])).toEqual([['tl_p', undefined]]); // Pret is its own payment, not Costa's
    // The bank lists the Costa hold again beside the booked Pret: two payments.
    const back = mergeFetched([...gone.kept, ...gone.added], [pret, { ...costa }], opts);
    expect(sum([...back.kept, ...back.added])).toBe(-1000);
    // Two fuel brands the same way.
    const shell = tx('tlp_s', MON, -4500, 'SHELL FUEL', { pending: true });
    const bp = tx('tl_bp', D(1), -4500, 'BP 1234');
    const g2 = mergeFetched([shell], [bp], opts);
    const b2 = mergeFetched([...g2.kept, ...g2.added], [bp, { ...shell }], opts);
    expect(sum([...b2.kept, ...b2.added])).toBe(-9000);
  });

  it('a pending payment a cash log was merged into stays merged once it is booked (same id or another id)', () => {
    const log = cash('c1', MON, 1200);
    const first = mergeFetched([log], [tx('tlp_p', MON, -1200, 'PRET A MANGER', { pending: true })], opts);
    expect(first.merged).toBe(1);
    const held = [...first.kept, ...first.added];
    expect(held.map((t) => [t.id, t.cashMatched])).toEqual([['tlp_p', true]]);
    // Booked under the same id, and under a new id (the hold gone from the full list).
    for (const booked of [tx('tlp_p', D(1), -1200, 'PRET A MANGER'), tx('tl_p', D(1), -1200, 'PRET A MANGER 4821')]) {
      const r = mergeFetched(held, [booked], opts);
      const all = [...r.kept, ...r.added];
      expect(all.map((t) => [t.id, t.pending, t.cashMatched])).toEqual([[booked.id, undefined, true]]);
      expect(sum(all)).toBe(-1200);
    }
  });

  it('booked and pending arriving in the same batch for the first time: counts the booked one only', () => {
    const r = mergeFetched([], [tx('tl_g', D(1), -1200, 'SHELL 1234'), tx('tlp_f', MON, -2400, 'SHELL FUEL', { pending: true })], opts);
    expect(r.added.map((t) => t.id)).toEqual(['tl_g']);
  });

  it('what does not look like it stays: another direction, another merchant and amount, or too many days later', () => {
    const hold = tx('tlp_f', MON, -2400, 'SHELL FUEL', { pending: true });
    expect(mergeFetched([hold], [tx('tl_x', D(1), 1200, 'SHELL REFUND')], { ...opts, pendingComplete: false }).kept).toHaveLength(1);
    expect(mergeFetched([hold], [tx('tl_x', D(1), -1000, 'TESCO')], { ...opts, pendingComplete: false }).added).toHaveLength(1);
    expect(mergeFetched([hold], [tx('tl_x', D(12), -2400, 'SHELL FUEL')], { ...opts, pendingComplete: false }).added).toHaveLength(1);
  });

  it('a pending payment the bank no longer lists is dropped; with an incomplete list only once it is older than a week', () => {
    const old = tx('tlp_o', D(-9), -500, 'OLD HOLD', { pending: true });
    const fresh = tx('tlp_n', D(0), -500, 'NEW HOLD', { pending: true });
    const kept = mergeFetched([old, fresh], [], { pendingComplete: false, mergeCash: true, today: D(1) }).kept;
    expect(kept.map((t) => t.id)).toEqual(['tlp_n']);
    expect(mergeFetched([old, fresh], [], { ...opts, today: D(1) }).kept).toEqual([]);
  });

  it('through the adapter and the 13:00 sync: £24 hold, then £12 booked with the hold still listed, counts -£12 the whole time', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    w.bank.items.push(buy('f1', MON, 'SHELL FUEL', 24, { pending: true }));
    await advanceTo(w.deps, localAt(MON, '13:30'));
    expect(spentToday(w)).toBe(2400);
    w.bank.items.push(buy('g1', D(1), 'SHELL 1234', 12)); // booked; f1 still listed as pending
    await advanceTo(w.deps, localAt(D(1), '13:30'));
    const fuel = state(w).txns.filter((t) => /SHELL/.test(t.description));
    expect(fuel.map((t) => [t.id, t.amount])).toEqual([['tl_g1', -1200]]);
    await advanceTo(w.deps, localAt(D(3), '13:30')); // days on, the bank keeps listing the hold: still £12
    expect(state(w).txns.filter((t) => /SHELL/.test(t.description)).reduce((n, t) => n + t.amount, 0)).toBe(-1200);
  });
});

// ---------------------------------------------------------------------------
describe('a cash log made AFTER the bank payment is already in: Stash asks, never assumes', () => {
  async function world(extra: BankItem[]) {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra });
    await advanceTo(w.deps, localAt(MON, '13:30'));
    w.setNow(at(MON, '14:00'));
    return w;
  }

  it('asks one short yes/no after the log; yes keeps one payment', async () => {
    const w = await world([buy('p1', MON, 'PRET A MANGER 4821', 12)]);
    expect(spentToday(w)).toBe(1200);
    const out = await say(w, 'I spent £12 on lunch');
    expect(out.map((m) => m.kind)).toEqual(['question']); // ONE message: the short log reply and the one question
    expect(out[0].text).toBe('Got it, £12 on lunch. Is that the £12 Pret A Manger from your bank?');
    expect(checkMessage(out[0].text, 'question')).toEqual([]);
    expect(state(w).flow).toMatchObject({ type: 'same_payment', bankId: 'tl_p1', day: MON });
    expect(spentToday(w)).toBe(2400); // until they answer, both count: Stash does not assume

    const yes = await say(w, 'yes');
    expect(yes.map((m) => m.kind)).toEqual(['reply']);
    expect(state(w).flow).toBeUndefined();
    expect(state(w).txns.filter(recent(1200)).map((t) => t.id)).toEqual(['tl_p1']);
    expect(spentToday(w)).toBe(1200);
    expect(state(w).txns.some((t) => t.type === 'cash_manual')).toBe(false);
  });

  it('no keeps both, and is never asked about that payment again', async () => {
    const w = await world([buy('p1', MON, 'PRET A MANGER', 12)]);
    await say(w, 'I spent £12 on lunch');
    const no = await say(w, 'no');
    expect(no).toHaveLength(1);
    expect(state(w).txns.filter(recent(1200))).toHaveLength(2);
    expect(spentToday(w)).toBe(2400);
    w.setNow(at(MON, '15:00'));
    const again = await say(w, 'I spent £12 on a taxi');
    expect(again.map((m) => m.kind)).toEqual(['reply']);
    expect(state(w).flow).toBeUndefined();
  });

  it('an answer that is neither yes nor no is a fresh message: nothing merged, nothing left waiting', async () => {
    const w = await world([buy('p1', MON, 'PRET A MANGER', 12)]);
    await say(w, 'I spent £12 on lunch');
    const out = await say(w, 'what can I spend today?');
    expect(out.length).toBeGreaterThan(0);
    expect(state(w).flow).toBeUndefined();
    expect(state(w).txns.filter(recent(1200))).toHaveLength(2);
  });

  it('hardening C3 (MON-3): a same-day card payment close to the typed amount is asked about; yes counts the bank\'s amount once', async () => {
    const w = await world([buy('p1', MON, 'PRET', 12.5)]);
    expect((await say(w, 'I spent £12 on lunch')).map((m) => m.text)).toEqual(['Got it, £12 on lunch. Is the £12.50 Pret payment your £12 lunch?']);
    expect(state(w).flow?.type).toBe('same_payment');
    await say(w, 'yes');
    expect(state(w).txns.filter((t) => t.date === MON && (t.amount === -1200 || t.amount === -1250)).map((t) => t.amount)).toEqual([-1250]);
  });

  it('does not ask when there is nothing to ask about: another amount, outside the window, two candidates, or no bank linked', async () => {
    // (Hardening C3 changed this line: £12.50 against a typed £12 is now close enough to ask about; £14 is another amount.)
    const other = await world([buy('p1', MON, 'PRET', 14)]);
    expect((await say(other, 'I spent £12 on lunch')).map((m) => m.kind)).toEqual(['reply']);

    const far = await world([buy('p1', D(-5), 'PRET', 12)]);
    expect((await say(far, 'I spent £12 on lunch')).map((m) => m.kind)).toEqual(['reply']);

    const two = await world([buy('p1', MON, 'PRET', 12), buy('p2', MON, 'LEON', 12)]);
    expect((await say(two, 'I spent £12 on lunch')).map((m) => m.kind)).toEqual(['reply']);

    // A demo-persona user has no bank to ask about.
    const store = createStore();
    const clock = createClock(at(MON, '09:00'));
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900199', personaId: 'sam', consent: true });
    const out = await handleInbound(deps, { userId, text: 'I spent £12 on lunch', channel: 'simulator' });
    expect(out.map((m) => m.kind)).not.toContain('question');
  });

  it('a payment already merged with a log by the sync is not offered to a second log', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('p1', MON, 'PRET', 12)] });
    await say(w, 'I spent £12 on lunch'); // before the bank shows it: the sync merges them
    await advanceTo(w.deps, localAt(MON, '13:30'));
    expect(state(w).txns.find((t) => t.id === 'tl_p1')!.cashMatched).toBe(true);
    w.setNow(at(MON, '15:00'));
    expect((await say(w, 'I spent £12 on a taxi')).map((m) => m.kind)).toEqual(['reply']);
  });

  it('does not talk over a yes/no that is already waiting', async () => {
    const w = await world([buy('p1', MON, 'PRET', 12)]);
    state(w).flow = { type: 'leftover', amount: 2000, goalId: 'g1' }; // a yes/no already waiting is not talked over
    const out = await say(w, 'I spent £12 on lunch');
    // (Merge M4, MR2b F12, the owner's decision, expectation changed: the leftover offer is no longer kept waiting under a text of its
    // own. It is let go with its amount-free line FIRST, so a newer question never talks over one still waiting.)
    expect(out[0].text).toBe("I've let the earlier question go, so nothing was saved from it.");
    expect(state(w).flow?.type).not.toBe('leftover');
  });
});

// ---------------------------------------------------------------------------
describe('provider errors in logs carry a provider and a status, never an account id', () => {
  it('describeFailure', () => {
    const err = Object.assign(new Error(`GET /v2/accounts/${MONO_ACCOUNT}/transactions answered 500`), { status: 500 });
    expect(describeFailure('mono', err)).toBe('mono: answered 500');
    expect(describeFailure('mono', new Error('socket hang up'))).toBe('mono: no answer');
    expect(describeFailure('mono', new LinkError('You cancelled at your bank.'))).toBe('mono: LinkError');
  });

  it('a Mono 500 during the re-link leaves the logs without the account id', async () => {
    const store = createStore();
    const clock = createClock(at(MON, '09:00'));
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    const f = (async (input: RequestInfo | URL) => {
      const u = new URL(String(input));
      if (u.pathname === '/v2/accounts') return json({ data: [{ id: MONO_ACCOUNT, customer: { id: 'c1' } }] });
      return json({ message: 'server error' }, 500); // the details call, whose path holds the account id
    }) as typeof fetch;
    const env = { MONO_SECRET_KEY: 'test_sk_x', BANK_TOKEN_KEY: TEST_KEY };
    const logs: string[] = [];
    const deps: Deps = {
      store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test', log: (l) => { logs.push(l); },
      bank: { providers: createProviders(env, f, () => clock.now()), vault: createVault(env) },
    };
    const { userId } = await onboardUser(deps, { name: 'Ada', phone: '+2348012345678', personaId: 'bank', consent: true, email: 'ada@example.com' });
    await completeLink(deps, store.require(userId), {
      provider: 'mono', institution: 'GTBank', currency: 'NGN', txns: [],
      accounts: [{ id: MONO_ACCOUNT, name: 'ADA', type: 'ACCOUNT', currency: 'NGN', balance: 0, used: true }], credential: MONO_ACCOUNT,
    });
    const s = store.require(userId);
    s.onboarding!.step = 'done';
    consentEnded(s, clock.now());
    s.bank!.relinkMeta = { customer: 'c1' };
    const server = fastify();
    await server.register(formbody);
    registerLinkRoutes(server, { deps, providers: deps.bank!.providers, env, baseUrl: 'https://stash.test', log: (l) => { logs.push(l); } });
    const token = s.bank!.relinkToken!;
    const back = await server.inject({ method: 'GET', url: `/link/${token}/back?status=linked&reason=account_linked` });
    expect(back.statusCode).toBe(200);
    expect(back.body).not.toContain(MONO_ACCOUNT);
    expect(logs.some((l) => l.includes('relink finish failed, mono: answered 500'))).toBe(true);
    expect(logs.join('\n')).not.toContain(MONO_ACCOUNT);
    // The same for the first link (the existing path logged the raw message too).
    expect(JSON.stringify(store.require(userId))).not.toContain(MONO_ACCOUNT);
  });
});

// ---------------------------------------------------------------------------
describe('when it is unclear which payment a cash log is', () => {
  it('nothing is merged and everything is kept, however many logs and payments could be each other', () => {
    // One payment, two logs.
    const onePaymentTwoLogs = mergeFetched([cash('c1', D(1), 1200), cash('c2', D(1), 1200)], [tx('b1', D(1), -1200, 'A')], opts);
    expect([onePaymentTwoLogs.merged, onePaymentTwoLogs.kept.length, onePaymentTwoLogs.added.length]).toEqual([0, 2, 1]);
    // One log, two payments.
    const oneLogTwoPayments = mergeFetched([cash('c1', D(1), 1200)], [tx('b1', D(1), -1200, 'A'), tx('b2', D(2), -1200, 'B')], opts);
    expect([oneLogTwoPayments.merged, oneLogTwoPayments.kept.length, oneLogTwoPayments.added.length]).toEqual([0, 1, 2]);
    // Two separate situations (different amounts) are two.
    const two = mergeFetched(
      [cash('c1', D(1), 1200), cash('c2', D(1), 1200), cash('c3', D(1), 700), cash('c4', D(1), 700)],
      [tx('b1', D(1), -1200, 'A'), tx('b2', D(1), -700, 'B')], opts,
    );
    expect(two.merged).toBe(0);
    expect([two.kept.length, two.added.length]).toEqual([4, 2]);
  });

  it('linking again keeps both cash logs when one payment could be either', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    await advanceTo(w.deps, localAt(MON, '13:30'));
    await say(w, 'I spent £12 on lunch');
    await say(w, 'I spent £12 on coffee beans');
    expect(state(w).bank).not.toHaveProperty('ambiguousMerges');
    w.bank.mode = 'revoked';
    await advanceTo(w.deps, localAt(D(1), '13:30'));
    w.bank.mode = 'ok';
    w.bank.items.push(buy('x1', MON, 'LEON', 12)); // one payment that two logs could be, found while the link was down
    const server = fastify();
    await server.register(formbody);
    registerLinkRoutes(server, { deps: w.deps, providers: w.deps.bank!.providers, env: w.env, baseUrl: 'https://stash.test' });
    const token = state(w).bank!.relinkToken!;
    await server.inject({ method: 'GET', url: `/link/${token}` });
    await server.inject({ method: 'GET', url: `/link/${token}/back?code=fresh&state=${token}` });
    expect(state(w).bank!.status).toBe('ok');
    expect(state(w).txns.filter((t) => t.type === 'cash_manual')).toHaveLength(2);
    expect(state(w).bank).not.toHaveProperty('ambiguousMerges');
  });
});

// ---------------------------------------------------------------------------
describe('a lost or changed BANK_TOKEN_KEY', () => {
  it('logs ONE operator error for the process (not per user per day), texts nobody, stops asking the bank, and resumes when the key works', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('k1', MON, 'PRET', 5)] });
    const other = await addBankUser(w, '+447700900124');
    const rightVault = w.deps.bank!.vault;
    const changed = createVault({ BANK_TOKEN_KEY: 'ff'.repeat(32) }); // the key changed
    let opens = 0;
    const open = changed.open;
    changed.open = (stored, id) => { opens += 1; return open(stored, id); };
    w.deps.bank = { ...w.deps.bank!, vault: changed };
    const sent = [state(w).outbox.length, w.store.require(other).outbox.length];
    const asked = w.bank.calls.length;

    await advanceTo(w.deps, localAt(D(4), '23:00'));

    const operator = w.logs.filter((l) => l.startsWith('OPERATOR'));
    expect(operator).toHaveLength(1);
    expect(operator[0]).toContain('BANK_TOKEN_KEY');
    expect(w.logs.join('\n')).not.toContain(TL_REFRESH);
    expect(opens).toBe(2); // one try for each of the two users, then they are left alone (not every day)
    expect(w.bank.calls.length).toBe(asked); // not one more request: nothing could be opened, and nobody is retried daily
    expect(state(w).bank!.status).toBe('ok'); // not "consent ended"
    expect(state(w).outbox.slice(sent[0]).map((m) => m.kind)).not.toContain('link');
    expect(w.store.require(other).outbox.slice(sent[1]).map((m) => m.kind)).not.toContain('link');
    expect(state(w).outbox.some((m) => /bank link has ended/.test(m.text))).toBe(false);
    expect(w.store.require(other).outbox.some((m) => /bank link has ended/.test(m.text))).toBe(false);
    expect(state(w).txns.some((t) => t.id === 'tl_k1')).toBe(false);

    // With the right key again (a restart with it), the next sync catches everything up.
    w.deps.bank = { ...w.deps.bank!, vault: rightVault };
    await advanceTo(w.deps, localAt(D(5), '13:30'));
    expect(state(w).txns.some((t) => t.id === 'tl_k1')).toBe(true);
    expect(w.logs.filter((l) => l.startsWith('OPERATOR'))).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
describe('provider date formats (unverified against the live APIs; one named function each)', () => {
  it('Mono takes DD-MM-YYYY, TrueLayer is asked up to the start of the next day, never later than now', () => {
    expect(monoDate('2026-11-09')).toBe('09-11-2026');
    expect(trueLayerTo('2026-11-30', new Date('2026-12-05T10:00:00Z'))).toBe('2026-12-01T00:00:00Z');
    // Today: the window ends now, never in the future (the demo sandbox refused every account with to=tomorrow, 15 Nov 2026).
    expect(trueLayerTo('2026-11-15', new Date('2026-11-15T22:28:25.913Z'))).toBe('2026-11-15T22:28:25Z');
  });

  it('the adapters use them', async () => {
    const bank = fakeBank(() => new Date(at(D(2), '12:00')));
    const input = { credential: TL_REFRESH, accounts: [{ id: 'cur', type: 'TRANSACTION', name: 'CURRENT' }], ownNames: [], from: MON, to: D(2), tz: 'Europe/London' as const };
    await createTrueLayer({ clientId: 'c', clientSecret: 's', redirectUri: 'r', live: false }, bank.fetch, () => new Date(at(D(2), '12:00'))).sync(input);
    await createMono({ secretKey: 'test_sk_x', live: false }, bank.fetch).sync({ ...input, credential: MONO_ACCOUNT, accounts: [] });
    expect(bank.urls.some((u) => u.includes(`/transactions?from=${MON}&to=${D(2)}T`))).toBe(true);
    expect(bank.urls.filter((u) => u.includes('truelayer') && u.includes('/transactions?')).every((u) => Date.parse(decodeURIComponent(u.split('to=')[1])) <= Date.parse(at(D(2), '12:00')))).toBe(true);
    expect(bank.urls.some((u) => u.includes('start=09-11-2026&end=11-11-2026'))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
describe('a rotated refresh token is never lost', () => {
  it('token refreshed (and rotated), then the data call fails: the new token is kept and the next healthy day ends ok, with no re-link text', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('n1', MON, 'PRET', 6)] });
    w.bank.rotateTo = TL_ROTATED;
    w.bank.mode = 'datadown'; // the refresh works, the data calls answer 500
    const sent = state(w).outbox.length;
    await advanceTo(w.deps, localAt(MON, '13:30'));
    expect(state(w).bank!.status).toBe('ok');
    expect(w.deps.bank!.vault.open(state(w).bank!.credential!, w.userId)).toBe(TL_ROTATED); // kept although the sync failed
    expect(state(w).txns.some((t) => t.id === 'tl_n1')).toBe(false);

    w.bank.mode = 'ok';
    await advanceTo(w.deps, localAt(D(1), '13:30'));
    expect(state(w).bank!.status).toBe('ok');
    expect(state(w).txns.some((t) => t.id === 'tl_n1')).toBe(true);
    expect(state(w).outbox.slice(sent).map((m) => m.kind)).not.toContain('link');
  });

  it('a bank that rotates the token on EVERY refresh and then refuses the data (401): consent ended, one re-link text over four days, no more calls', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    w.bank.rotateEvery = true;
    w.bank.mode = 'expired'; // the refresh works (and rotates), every data call answers 401
    state(w).flags.lastProactiveDay = MON; // the day's message has gone: the text waits for the next allowed day
    w.store.put(state(w));
    const before = state(w).outbox.length;
    const first = await syncBank(w.deps, w.userId, new Date(at(MON, '13:00')));
    expect(first.status).toBe('needs_relink');
    expect(state(w).bank!.status).toBe('needs_relink');
    expect(w.deps.bank!.vault.open(state(w).bank!.credential!, w.userId)).toBe(w.bank.refreshToken); // its own rotated token was kept
    const asked = w.bank.calls.length;
    await advanceTo(w.deps, localAt(D(3), '23:00'));
    const relinks = state(w).outbox.slice(before).filter((m) => m.text.includes('/link/'));
    expect(relinks.map((m) => m.kind)).toEqual(['link']);
    expect(relinks[0].text).toContain(`/link/${state(w).bank!.relinkToken}`);
    expect(state(w).bank!.relinkOwed).toBe(false);
    expect(w.bank.calls.length).toBe(asked); // syncing stopped
    for (let d = 1; d <= 3; d += 1) expect((await syncBank(w.deps, w.userId, new Date(at(D(d), '13:00')))).status).toBe('skipped');
  });

  it('a bank that rotates on every refresh keeps working day after day (each sync keeps its own new token)', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('r1', D(2), 'PRET', 6)] });
    w.bank.rotateEvery = true;
    await advanceTo(w.deps, localAt(D(3), '13:30'));
    expect(state(w).bank!.status).toBe('ok');
    expect(w.deps.bank!.vault.open(state(w).bank!.credential!, w.userId)).toBe(w.bank.refreshToken);
    expect(w.bank.refreshes()).toBe(4);
    expect(state(w).txns.some((t) => t.id === 'tl_r1')).toBe(true);
  });

  it('a sync that was given up on cannot overwrite a newer token or send the user to link again when it finally hears back', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    const providers = w.deps.bank!.providers;
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    let calls = 0;
    const done = { txns: [] as Txn[], pendingComplete: true, currency: 'GBP' as const };
    providers.truelayer.sync = async (i) => {
      calls += 1;
      if (calls === 1) { // the first sync: stuck, then late
        await gate;
        await i.onCredential?.('rt-A-stale');
        throw new ConsentError(); // the bank refuses its replaced token
      }
      await i.onCredential?.('rt-B-new');
      return done;
    };
    const a = syncBank(w.deps, w.userId, new Date(at(MON, '13:00')));
    await vi.advanceTimersByTimeAsync(SYNC_DEADLINE_MS);
    expect((await a).status).toBe('failed');
    const b = await syncBank(w.deps, w.userId, new Date(at(MON, '13:05')));
    expect(b.status).toBe('ok');
    expect(w.deps.bank!.vault.open(state(w).bank!.credential!, w.userId)).toBe('rt-B-new');

    release(); // the first sync finally hears back
    await vi.advanceTimersByTimeAsync(10);
    expect(w.deps.bank!.vault.open(state(w).bank!.credential!, w.userId)).toBe('rt-B-new');
    expect(state(w).bank!.status).toBe('ok');
    expect(state(w).bank!.relinkToken).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
describe('the same-payment question: answering, expiring', () => {
  async function asked(extra: Partial<Parameters<typeof bankWorld>[0]> = {}) {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00'), extra: [buy('p1', MON, 'PRET A MANGER', 12)], ...extra });
    await advanceTo(w.deps, localAt(MON, '13:30'));
    w.setNow(at(MON, '14:00'));
    const out = await say(w, 'I spent £12 on lunch');
    expect(out.map((m) => m.kind)).toEqual(['question']);
    return w;
  }

  it('"yes, and I also spent 5 on coffee": the yes is answered (£12 kept once) and the £5 is logged cleanly', async () => {
    const w = await asked();
    const out = await say(w, 'yes, and I also spent 5 on coffee');
    expect(out.length).toBeGreaterThanOrEqual(2);
    expect(state(w).flow).toBeUndefined();
    expect(state(w).txns.filter(recent(1200)).map((t) => t.id)).toEqual(['tl_p1']);
    const coffee = state(w).txns.filter((t) => t.type === 'cash_manual');
    expect(coffee.map((t) => [t.amount, t.description])).toEqual([[-500, 'COFFEE']]);
    expect(out.map((m) => m.text).join(' ')).not.toMatch(/yes|also/i);
    expect(out.map((m) => m.text).join(' ')).toContain('£5 on coffee');
  });

  it('"no, and I also spent 5 on coffee" keeps both £12 and logs the £5', async () => {
    const w = await asked();
    await say(w, 'no, and I also spent 5 on coffee');
    expect(state(w).txns.filter(recent(1200))).toHaveLength(2);
    expect(state(w).txns.filter((t) => t.description === 'COFFEE')).toHaveLength(1);
  });

  it('a question asked since takes the next "yes", not this one', async () => {
    const w = await asked({ keepQuestions: true });
    const q = state(w).questions.find((x) => x.kind === 'amount_changed')!;
    q.status = 'asked'; // what the scheduler does when it asks one
    q.askedAt = at(MON, '18:00');
    w.setNow(at(MON, '18:05'));
    const out = await say(w, 'yes');
    expect(out.some((m) => m.text.startsWith("Got it, I'll count it once."))).toBe(false);
    expect(state(w).questions.find((x) => x.id === q.id)!.status).toBe('answered'); // the newer question had the yes
    expect(state(w).txns.filter(recent(1200))).toHaveLength(2); // nothing merged
    expect(state(w).flow).toBeUndefined();
  });

  it('is gone at the end of the user\'s local day: a "yes" the next morning merges nothing', async () => {
    const w = await asked();
    w.setNow(at(D(1), '09:30'));
    const out = await say(w, 'yes');
    expect(out.some((m) => m.text.startsWith("Got it, I'll count it once."))).toBe(false);
    expect(state(w).txns.filter(recent(1200))).toHaveLength(2);
    expect(state(w).flow).toBeUndefined();
  });

  it('the yes and the no reply carry the figure the question held back, as it stands after the answer', async () => {
    const yes = await asked();
    expect((await say(yes, 'yes')).map((m) => m.text)).toEqual(["Got it, I'll count it once. £20 left for today."]); // £12 of £32
    const no = await asked();
    expect((await say(no, 'no')).map((m) => m.text)).toEqual(["OK, I've kept both. £8 left for today."]); // £24 of £32
  });

  describe('over budget', () => {
    // £20 at Tesco and £12 at Pret from the bank: exactly today's £32. The £12 cash log, if it is another payment, puts them £12 over.
    const overWorld = () => asked({ extra: [buy('t1', MON, 'TESCO STORES', 20), buy('p1', MON, 'PRET A MANGER', 12)] });

    it('the question itself says no figure and is not counted as the over alert', async () => {
      const w = await overWorld();
      expect(state(w).outbox.at(-1)!.text).toBe('Got it, £12 on lunch. Is that the £12 Pret A Manger from your bank?');
      expect(state(w).flags.overAlertDay).toBeUndefined();
    });

    it('"no": both count, the reply says they are over, and that counts as the day\'s over alert', async () => {
      const w = await overWorld();
      const out = await say(w, 'no');
      expect(out).toHaveLength(1);
      expect(out[0].text).toMatch(/^OK, I've kept both\. That's £12 over today's £32\./);
      expect(checkMessage(out[0].text, 'reply')).toEqual([]);
      expect(spentToday(w)).toBe(4400);
      expect(state(w).flags.overAlertDay).toBe(MON);
    });

    it('"yes": counted once, back within today, the reply says so, and no over alert is recorded', async () => {
      const w = await overWorld();
      const out = await say(w, 'yes');
      expect(out.map((m) => m.text)).toEqual(["Got it, I'll count it once. £0 left for today."]);
      expect(spentToday(w)).toBe(3200);
      expect(state(w).flags.overAlertDay).toBeUndefined();
    });

    it('a week gone over: the no reply says the week line and records the week\'s alert', async () => {
      const w = await asked({ extra: [buy('t1', MON, 'TESCO STORES', 218), buy('p1', MON, 'PRET A MANGER', 12)] });
      expect(state(w).flags.overWeekAlertWeek).toBeUndefined(); // the bank's £230 was the week exactly: not over yet
      const out = await say(w, 'no');
      expect(out[0].text).toMatch(/^OK, I've kept both\. That puts you £12 past this week's amount\./);
      expect(state(w).flags.overWeekAlertWeek).toBe(refresh(state(w), w.clock.now()).plan.weekStart);
    });
  });

  it('still answers later the same day', async () => {
    const w = await asked();
    w.setNow(at(MON, '20:00'));
    const out = await say(w, 'yes');
    expect(out.map((m) => m.text)).toEqual(["Got it, I'll count it once. £20 left for today."]);
    expect(state(w).txns.filter(recent(1200))).toHaveLength(1);
  });
});
