// Task 2.1, rework round 2: the date a settled payment keeps, a user record replaced mid-sync, one failing account,
// Mono's 200 "reauthorisation required", users linked before live sync existed, and Mono rows without an id.
// Every bank call goes through the fake fetch (test/support/fakeBank.ts).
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
import { advanceTo } from '../src/scheduler/scheduler';
import { createProviders } from '../src/bank';
import { mapMonoTxn } from '../src/bank/mono';
import { createVault } from '../src/bank/vault';
import { ACCOUNTS_GONE_DAYS, completeRelink, MAX_SYNC_WINDOW_DAYS, mergeFetched, SYNC_OVERLAP_DAYS, syncBank } from '../src/bank/sync';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import type { Deps, Txn } from '../src/types';
import { bankWorld, fakeBank, MONO_ACCOUNT, TEST_KEY, TL_REFRESH, type BankItem, type BankWorld } from './support/fakeBank';

const MON = '2026-11-09';
const SUN = addDays(MON, -1);
const at = (day: string, hhmm: string) => localAt(day, hhmm).toISOString();
const D = (n: number) => addDays(MON, n);
const spy = vi.fn();
let realFetch: typeof fetch;
beforeEach(() => { realFetch = globalThis.fetch; globalThis.fetch = spy as unknown as typeof fetch; spy.mockReset(); });
afterEach(() => { globalThis.fetch = realFetch; expect(spy).not.toHaveBeenCalled(); });

const buy = (id: string, day: string, desc: string, pounds: number, extra: Partial<BankItem> = {}): BankItem => ({
  id, at: `${day}T10:00:00Z`, desc, amount: pounds, type: 'DEBIT', category: 'PURCHASE', ...extra,
});
const state = (w: BankWorld) => w.store.require(w.userId);
const links = (w: BankWorld, from: number) => state(w).outbox.slice(from).filter((m) => m.text.includes('/link/'));
async function app(w: BankWorld) {
  const server = fastify();
  await server.register(formbody);
  registerLinkRoutes(server, { deps: w.deps, providers: w.deps.bank!.providers, env: w.env, baseUrl: 'https://stash.test' });
  return server;
}

// ---------------------------------------------------------------------------
describe('a payment keeps the day it was spent when it settles', () => {
  it('a £400 hold on Sunday booked on Monday (same id, and another id linked by reference) is Sunday\'s, not Monday\'s', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(SUN, '09:00') });
    w.bank.items.push(buy('hold1', SUN, 'CURRYS PC WORLD', 400, { pending: true }), buy('hold2', SUN, 'ARGOS', 30, { pending: true, ref: 'r-2' }));
    await advanceTo(w.deps, localAt(SUN, '13:30'));
    expect(refresh(state(w), w.clock.now()).day.spentToday).toBe(43000);
    // Monday: both book. h1 under its own id, h2 under a new id with the bank's reference.
    const h1 = w.bank.items.find((i) => i.id === 'hold1')!;
    Object.assign(h1, { pending: false, at: `${MON}T06:00:00Z` });
    w.bank.items = w.bank.items.filter((i) => i.id !== 'hold2');
    w.bank.items.push(buy('book2', MON, 'ARGOS LTD', 30, { ref: 'r-2', at: `${MON}T06:00:00Z` }));
    await advanceTo(w.deps, localAt(MON, '13:30'));
    const settled = state(w).txns.filter((t) => t.id === 'tl_hold1' || t.id === 'tl_book2');
    expect(settled.map((t) => [t.id, t.date, t.pending])).toEqual([['tl_hold1', SUN, undefined], ['tl_book2', SUN, undefined]]);
    const day = refresh(state(w), w.clock.now()).day;
    expect(day.spentToday).toBe(0);
    expect(day.overToday).toBe(false);
    expect(day.overWeek).toBe(false);
  });

  it('linking again with new ids still knows the settled payment by the day it was booked', () => {
    const stored: Txn = { id: 'tl_b', date: SUN, bookedOn: MON, amount: -40000, description: 'CURRYS PC WORLD', type: 'card' };
    const again = mergeFetched([stored], [{ ...stored, id: 'tl_new', date: MON, bookedOn: undefined }], { pendingComplete: false, mergeCash: true, contentDedupe: true, today: D(1) });
    expect(again.added).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
describe('a user record removed or replaced while a sync is out at the bank', () => {
  async function stalled(w: BankWorld) {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    w.deps.bank!.providers.truelayer.sync = async (i) => {
      await gate;
      await i.onCredential?.('rt-late');
      return { txns: [{ id: 'tl_late', date: MON, amount: -999, description: 'LATE', type: 'card' }], pendingComplete: true, currency: 'GBP' };
    };
    const run = syncBank(w.deps, w.userId, new Date(at(MON, '13:00')));
    await Promise.resolve();
    return { release, run };
  }

  it('a panel reset (store.remove) mid-sync: the user stays removed', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    const { release, run } = await stalled(w);
    w.store.remove(w.userId);
    release();
    expect((await run).status).toBe('failed');
    expect(w.store.get(w.userId)).toBeUndefined();
  });

  it('a fresh sign-up for the same id mid-sync is not overwritten', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    const { release, run } = await stalled(w);
    w.store.remove(w.userId);
    // The same id again is only possible from code (the control panel's Welcome replay): a sign-up form gets a new random id.
    const { userId } = await onboardUser(w.deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' }, { userId: w.userId });
    expect(userId).toBe(w.userId);
    const fresh = w.store.require(userId);
    release();
    expect((await run).status).toBe('failed');
    expect(w.store.require(userId)).toBe(fresh);
    expect(fresh.bank).toBeUndefined();
    expect(fresh.txns.some((t) => t.id === 'tl_late')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
describe('one account the bank cannot read does not stop the others', () => {
  const withCard = (extra: BankItem[] = []) => bankWorld({
    clock: 'virtual', start: at(MON, '09:00'), extra,
    beforeLink: async (_d, _u, bank) => { bank.cards.push('crd'); },
  });

  it('the card answers 404: the current account\'s payments land, one operator line with no id, the card catches up when it is back', async () => {
    const w = await withCard([buy('a1', MON, 'PRET', 6), buy('c1', MON, 'AMAZON', 20, { account: 'crd' })]);
    expect(state(w).bank!.accounts.map((a) => a.id)).toEqual(['cur', 'crd']);
    w.bank.accountStatus.crd = 404;
    const out = await syncBank(w.deps, w.userId, new Date(at(MON, '13:00')));
    expect(out.status).toBe('ok');
    expect(state(w).txns.some((t) => t.id === 'tl_a1')).toBe(true);
    expect(state(w).txns.some((t) => t.id === 'tl_c1')).toBe(false);
    const op = w.logs.filter((l) => /OPERATOR/.test(l));
    expect(op).toHaveLength(1);
    expect(op[0]).toMatch(/1 of 2 accounts/);
    expect(op[0]).not.toMatch(/crd|cur|rt-secret/);
    // The card stays unreadable for longer than the sync's overlap; when it is back its Monday payment is still read (the last
    // good day did not move on while an account was failing).
    for (let d = 1; d <= SYNC_OVERLAP_DAYS + 2; d += 1) await syncBank(w.deps, w.userId, new Date(at(D(d), '13:00')));
    expect(state(w).bank!.lastSyncDay).toBe(MON);
    delete w.bank.accountStatus.crd;
    await syncBank(w.deps, w.userId, new Date(at(D(SYNC_OVERLAP_DAYS + 3), '13:00')));
    expect(state(w).txns.some((t) => t.id === 'tl_c1')).toBe(true);
    expect(state(w).bank!.lastSyncDay).toBe(D(SYNC_OVERLAP_DAYS + 3));
  });

  it('a refused account: the operator line names TrueLayer\'s error code, never an id or a token', async () => {
    const w = await withCard([buy('a1', MON, 'PRET', 6)]);
    w.bank.accountStatus.cur = 400;
    w.bank.accountStatus.crd = 400;
    await syncBank(w.deps, w.userId, new Date(at(MON, '13:00')));
    const op = w.logs.filter((l) => /OPERATOR/.test(l));
    expect(op).toHaveLength(1);
    expect(op[0]).toMatch(/2 of 2 accounts could not be read \(400: invalid_date_range\)/);
    expect(op[0]).not.toMatch(/crd|cur|rt-secret/);
  });

  it(`never reads further back than MAX_SYNC_WINDOW_DAYS, however old the last good day is`, async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    state(w).bank!.lastSyncDay = D(-200);
    w.store.put(state(w));
    const asked = w.bank.urls.length;
    expect((await syncBank(w.deps, w.userId, new Date(at(MON, '13:00')))).status).toBe('ok');
    const reads = w.bank.urls.slice(asked).filter((u) => /\/transactions\?/.test(u));
    expect(reads.length).toBeGreaterThan(0);
    for (const u of reads) expect(u).toContain(`from=${D(-MAX_SYNC_WINDOW_DAYS)}&`);
  });

  it(`every account 404 for ${ACCOUNTS_GONE_DAYS} days is a consent that has ended: one re-link text through the daily rule`, async () => {
    const w = await withCard();
    w.bank.accountStatus.cur = 404;
    w.bank.accountStatus.crd = 404;
    const before = state(w).outbox.length;
    for (let d = 0; d < ACCOUNTS_GONE_DAYS; d += 1) {
      await advanceTo(w.deps, localAt(D(d), '23:00'));
      expect(state(w).bank!.status, `day ${d}`).toBe('ok');
      expect(links(w, before)).toHaveLength(0);
    }
    await advanceTo(w.deps, localAt(D(ACCOUNTS_GONE_DAYS + 3), '23:00'));
    expect(state(w).bank!.status).toBe('needs_relink');
    expect(links(w, before).map((m) => m.kind)).toEqual(['link']);
  });

  it('a 404 that clears before then starts the count again', async () => {
    const w = await withCard();
    w.bank.accountStatus.cur = 404;
    w.bank.accountStatus.crd = 404;
    await advanceTo(w.deps, localAt(D(ACCOUNTS_GONE_DAYS - 1), '23:00'));
    w.bank.accountStatus = {};
    await advanceTo(w.deps, localAt(D(ACCOUNTS_GONE_DAYS), '23:00'));
    w.bank.accountStatus = { cur: 404, crd: 404 };
    await advanceTo(w.deps, localAt(D(2 * ACCOUNTS_GONE_DAYS), '23:00'));
    expect(state(w).bank!.status).toBe('ok');
  });

  it('a 500 on every account is only a failed try, never a re-link', async () => {
    const w = await withCard();
    w.bank.accountStatus = { cur: 500, crd: 500 };
    await advanceTo(w.deps, localAt(D(ACCOUNTS_GONE_DAYS + 3), '23:00'));
    expect(state(w).bank!.status).toBe('ok');
  });
});

// ---------------------------------------------------------------------------
async function monoWorld() {
  const store = createStore();
  const clock = createClock(at(MON, '09:00'));
  const bank = fakeBank(() => clock.now());
  const env = { MONO_SECRET_KEY: 'test_sk_x', BANK_TOKEN_KEY: TEST_KEY };
  const logs: string[] = [];
  const deps: Deps = {
    store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test', log: (l) => { logs.push(l); },
    bank: { providers: createProviders(env, bank.fetch, () => clock.now()), vault: createVault(env) },
  };
  const { userId } = await onboardUser(deps, { name: 'Ada', phone: '+2348012345678', personaId: 'bank', consent: true, email: 'ada@example.com' });
  await completeLink(deps, store.require(userId), {
    provider: 'mono', institution: 'GTBank', currency: 'NGN', txns: [],
    accounts: [{ id: MONO_ACCOUNT, name: 'ADA', type: 'ACCOUNT', currency: 'NGN', balance: 0, used: true }], credential: MONO_ACCOUNT,
  });
  const s = store.require(userId);
  s.onboarding!.step = 'done';
  s.profile.paidAt = clock.now().toISOString();
  store.put(s);
  return { store, deps, bank, userId, logs, lagos: (day: string, hhmm: string) => localAt(day, hhmm, 'Africa/Lagos') };
}

describe('Mono', () => {
  it('a 200 whose body says "reauthorisation required" is a consent that has ended (UNVERIFIED shape)', async () => {
    const m = await monoWorld();
    m.bank.mode = 'reauth200';
    const out = await syncBank(m.deps, m.userId, new Date(at(MON, '13:00')));
    expect(out.status).toBe('needs_relink');
    expect(m.store.require(m.userId).bank!.status).toBe('needs_relink');
  });

  it(`an account unlinked at Mono (404) for ${ACCOUNTS_GONE_DAYS} days is a consent that has ended; the logs never carry the account id`, async () => {
    const m = await monoWorld();
    m.bank.mode = 'monogone';
    await advanceTo(m.deps, m.lagos(D(ACCOUNTS_GONE_DAYS - 1), '23:00'));
    expect(m.store.require(m.userId).bank!.status).toBe('ok');
    await advanceTo(m.deps, m.lagos(D(ACCOUNTS_GONE_DAYS + 2), '23:00'));
    expect(m.store.require(m.userId).bank!.status).toBe('needs_relink');
    expect(m.logs.join('\n')).not.toContain(MONO_ACCOUNT);
  });

  it('rows with neither id nor _id get a stable id from what they say: two such rows both land, and once only', async () => {
    const m = await monoWorld();
    m.bank.monoItems.push(
      { narration: 'POS PURCHASE SHOPRITE LEKKI', amount: 250000, type: 'debit', date: `${MON}T11:00:00Z`, balance: 1000000 },
      { narration: 'POS PURCHASE SPAR', amount: 90000, type: 'debit', date: `${MON}T12:00:00Z`, balance: 910000 },
    );
    await syncBank(m.deps, m.userId, new Date(at(MON, '13:00')));
    await syncBank(m.deps, m.userId, new Date(at(D(1), '13:00')));
    const txns = m.store.require(m.userId).txns;
    expect(txns.map((t) => t.amount).sort()).toEqual([-250000, -90000]);
    expect(new Set(txns.map((t) => t.id)).size).toBe(2);
    expect(txns.every((t) => /^mono_[0-9a-f]{16}$/.test(t.id))).toBe(true);
    const row = { narration: 'X', amount: 1, type: 'debit', date: `${MON}T11:00:00Z` };
    expect(mapMonoTxn(row).id).toBe(mapMonoTxn({ ...row }).id);
    expect(mapMonoTxn({ ...row, id: 'abc' }).id).toBe('mono_abc');
  });
});

// ---------------------------------------------------------------------------
describe('users who linked before live sync existed', () => {
  /** A user linked the old way: the onboarding says which provider, but there is no live bank state. */
  async function legacy() {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    const s = state(w);
    delete s.bank;
    expect(s.onboarding!.provider).toBe('truelayer');
    w.store.put(s);
    return w;
  }

  it('get ONE re-link text through the daily rule, never repeated; linking again starts a working sync', async () => {
    const w = await legacy();
    const before = state(w).outbox.length;
    await advanceTo(w.deps, localAt(MON, '13:30'));
    const sent = links(w, before);
    expect(sent.map((m) => m.kind)).toEqual(['link']);
    expect(state(w).flags.lastProactiveDay).toBe(MON);
    const token = state(w).bank!.relinkToken!;
    expect(sent[0].text).toContain(`/link/${token}`);
    await advanceTo(w.deps, localAt(D(4), '23:00'));
    expect(links(w, before)).toHaveLength(1);

    const server = await app(w);
    expect((await server.inject({ method: 'GET', url: `/link/${token}` })).statusCode).toBe(302);
    const back = await server.inject({ method: 'GET', url: `/link/${token}/back?code=fresh&state=${token}` });
    expect(back.body).toContain('Bank linked again');
    expect(state(w).bank!.status).toBe('ok');
    expect(w.deps.bank!.vault.open(state(w).bank!.credential!, w.userId)).toBe(TL_REFRESH);
    w.bank.items.push(buy('n1', D(5), 'PRET', 6));
    await advanceTo(w.deps, localAt(D(5), '13:30'));
    expect(state(w).txns.some((t) => t.id === 'tl_n1')).toBe(true);
  });

  it('"link" in the chat sends the re-link link (not the clarify menu), and the unprompted text is then not owed', async () => {
    const w = await legacy();
    w.setNow(at(MON, '10:00'));
    const out = await handleInbound(w.deps, { userId: w.userId, text: 'link', channel: 'simulator' });
    expect(out.map((m) => m.kind)).toEqual(['link']);
    expect(out[0].text).toContain(`/link/${state(w).bank!.relinkToken}`);
    const before = state(w).outbox.length;
    await advanceTo(w.deps, localAt(D(2), '23:00'));
    expect(links(w, before)).toHaveLength(0);
  });

  it('completeRelink accepts a user with no live bank state', async () => {
    const w = await legacy();
    const linked = await w.deps.bank!.providers.truelayer.finish({ token: 't', callbackUrl: '', query: { code: 'c' } });
    await completeRelink(w.deps, state(w), linked);
    expect(state(w).bank!.status).toBe('ok');
    expect(state(w).bank!.credential).toBeDefined();
  });

  it('demo-bank users are left alone', async () => {
    const w = await legacy();
    state(w).onboarding!.provider = 'demo';
    const before = state(w).outbox.length;
    await advanceTo(w.deps, localAt(D(2), '23:00'));
    expect(links(w, before)).toHaveLength(0);
    expect(state(w).bank).toBeUndefined();
  });
});
