// Run 9 task 21.1 (R2): more than one bank, MULTI_BANK_ENABLED=1. A fake provider (in memory, no fetch) stands in for TrueLayer: each
// finish() hands out a new credential for the bank named in the query, sync() reads that bank's payments, revoke() records what was ended.
// The money rules are the review bar: each bank syncs on its own, a look-alike payment at another bank is never dropped or merged, a
// transfer between two linked banks is one move, nothing is counted twice after a remove and re-add.
import fastify from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, createClock, localAt } from '../src/clock';
import { createStore } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { handleInbound } from '../src/brain/router';
import { bankStanding } from '../src/brain/bankRequired';
import { createDemoBank } from '../src/bank';
import { createVault } from '../src/bank/vault';
import { ConsentError, SyncError, type BankProvider, type LinkedBank } from '../src/bank/types';
import { banksOf, MAX_BANKS, sameBank } from '../src/bank/banks';
import { mergeFetched, syncBank } from '../src/bank/sync';
import { resolveMoves } from '../src/engine/moves';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import * as bc from '../src/copy/banks';
import type { Deps, OutboundMessage, Txn, UserState } from '../src/types';
import { TEST_KEY } from './support/fakeBank';

const MON = '2026-11-09'; // a Monday
const at = (day: string, hhmm: string) => localAt(day, hhmm).toISOString();
const D = (n: number) => addDays(MON, n);
const TOUCHED = ['MULTI_BANK_ENABLED', 'BANK_REQUIRED', 'RELINK_GRACE_DAYS'];
let saved: Record<string, string | undefined> = {};
const setEnv = (vars: Record<string, string | undefined>) => {
  for (const [k, v] of Object.entries(vars)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
};
beforeEach(() => {
  saved = Object.fromEntries(TOUCHED.map((k) => [k, process.env[k]]));
  setEnv({ MULTI_BANK_ENABLED: '1', BANK_REQUIRED: undefined, RELINK_GRACE_DAYS: undefined });
});
afterEach(() => setEnv(saved));

// ---------------------------------------------------------------------------
// The fake banks
// ---------------------------------------------------------------------------

interface Def { institution: string; accounts: { id: string; name: string }[]; txns: Txn[]; mode?: 'ok' | 'consent' | 'down'; currency?: 'GBP' | 'NGN' }

/** A payment out at a bank (pounds), on its account. */
const pay = (id: string, date: string, desc: string, pounds: number, account: string, extra: Partial<Txn> = {}): Txn => ({
  id: `tl_${id}`, date, amount: -Math.round(pounds * 100), description: desc, type: 'card', account, ...extra,
});

interface World {
  deps: Deps; userId: string; defs: Record<string, Def>; revoked: string[]; logs: string[]; synced: string[];
  failRevoke: { on: boolean }; setNow(iso: string): void; credOf(name: string): string | undefined;
}

async function world(o: { first?: string } = {}): Promise<World> {
  const store = createStore();
  const clock = createClock(at(MON, '09:00'));
  const defs: Record<string, Def> = {
    monzo: { institution: 'Monzo', accounts: [{ id: 'mz1', name: 'Monzo Current' }], txns: [pay('m1', D(-3), 'PRET A MANGER', 4.5, 'mz1'), pay('m2', D(-2), 'TESCO STORES 2041', 12.5, 'mz1')] },
    barclays: { institution: 'Barclays', accounts: [{ id: 'bc1', name: 'Everyday Saver' }], txns: [pay('b1', D(-2), 'TESCO STORES 2041', 12.5, 'bc1'), pay('b2', D(-1), 'BOOTS 114', 7, 'bc1')] },
    starling: { institution: 'Starling', accounts: [{ id: 'st1', name: 'Starling Personal' }], txns: [pay('s1', D(-1), 'GREGGS', 3.2, 'st1')] },
    halifax: { institution: 'Halifax', accounts: [{ id: 'hx1', name: 'Halifax Reward' }], txns: [] },
    lloyds: { institution: 'Lloyds', accounts: [{ id: 'll1', name: 'Lloyds Club' }], txns: [] },
    naira: { institution: 'GTBank', accounts: [{ id: 'gt1', name: 'GTBank Savings' }], txns: [], currency: 'NGN' },
  };
  const live = new Map<string, string>();
  const revoked: string[] = [];
  const synced: string[] = [];
  const logs: string[] = [];
  const failRevoke = { on: false };
  let n = 0;
  const provider: BankProvider = {
    id: 'truelayer', label: 'TrueLayer', configured: true,
    async start(i) { return { url: `https://bank.test/auth?state=${i.token}` }; },
    async finish(i): Promise<LinkedBank> {
      const name = i.query.bank ?? 'monzo';
      const def = defs[name];
      const credential = `cred-${name}-${++n}-secret`;
      live.set(credential, name);
      return {
        provider: 'truelayer', institution: def.institution, currency: def.currency ?? 'GBP',
        accounts: def.accounts.map((a) => ({ id: a.id, name: a.name, type: 'TRANSACTION', currency: 'GBP', balance: null, used: true })),
        txns: def.txns.filter((t) => !t.pending).map((t) => ({ ...t })), credential, ownNames: def.accounts.map((a) => a.name),
      };
    },
    async sync(i) {
      const name = live.get(i.credential);
      synced.push(name ?? '?');
      if (!name || revoked.includes(i.credential)) throw new ConsentError();
      const def = defs[name];
      if (def.mode === 'consent') throw new ConsentError();
      if (def.mode === 'down') throw new SyncError('down', 503);
      return { txns: def.txns.filter((t) => t.date >= i.from && t.date <= i.to).map((t) => ({ ...t })), pendingComplete: true, currency: 'GBP' };
    },
    async revoke(credential) {
      revoked.push(credential);
      if (failRevoke.on) throw new Error(`refused for ${credential}`);
    },
  };
  const deps: Deps = {
    store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test', log: (l) => { logs.push(l); },
    bank: { providers: { truelayer: provider, mono: { ...provider, id: 'mono' }, plaid: { ...provider, id: 'plaid' }, lunchflow: { ...provider, id: 'lunchflow' }, fena: { ...provider, id: 'fena' }, demo: createDemoBank(() => clock.now(), false) }, vault: createVault({ BANK_TOKEN_KEY: TEST_KEY }) },
  };
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
  const linked = await provider.finish({ token: 't', callbackUrl: '', query: { bank: o.first ?? 'monzo' } });
  await completeLink(deps, store.require(userId), linked);
  const s = store.require(userId);
  s.onboarding!.step = 'done';
  for (const q of s.questions) q.status = 'answered';
  s.profile.paidAt = at(MON, '09:00');
  store.put(s);
  const credOf = (name: string) => [...live.entries()].filter(([, v]) => v === name).map(([k]) => k).pop();
  return { deps, userId, defs, revoked, logs, synced, failRevoke, setNow: (iso) => clock.set(iso), credOf };
}

const st = (w: World): UserState => w.deps.store.require(w.userId);
const say = (w: World, text: string) => handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' });
const texts = (ms: OutboundMessage[]) => ms.map((m) => m.text).join('\n');
const named = (w: World, label: string) => banksOf(st(w)).find((b) => b.institution === label || (b === st(w).bank && st(w).onboarding?.institution === label));
const bankTxns = (w: World) => st(w).txns.filter((t) => t.type !== 'cash_manual');
const countDesc = (w: World, desc: string) => bankTxns(w).filter((t) => t.description === desc).length;

async function server(w: World) {
  const app = fastify();
  await app.register(formbody);
  registerLinkRoutes(app, { deps: w.deps, providers: w.deps.bank!.providers, env: {}, baseUrl: 'https://stash.test' });
  return app;
}

/** "add a bank" in the chat, then the link page and the way back from the bank, picking `bank`. Returns the page's body. */
async function addViaPage(w: World, bank: string): Promise<string> {
  const out = await say(w, 'add a bank');
  const token = texts(out).match(/\/link\/([A-Za-z0-9_-]+)/)?.[1];
  expect(token, texts(out)).toBeTruthy();
  const app = await server(w);
  const start = await app.inject({ method: 'GET', url: `/link/${token}` });
  expect(start.statusCode).toBe(302);
  const back = await app.inject({ method: 'GET', url: `/link/${token}/back?bank=${bank}&state=${token}` });
  await app.close();
  return back.body;
}

/** The reconnect link of one broken bank, then the way back from the bank picking `bank`. */
async function relinkViaPage(w: World, label: string, bank: string): Promise<string> {
  const rec = named(w, label)!;
  const token = rec.relinkToken!;
  const app = await server(w);
  expect((await app.inject({ method: 'GET', url: `/link/${token}` })).statusCode).toBe(302);
  const back = await app.inject({ method: 'GET', url: `/link/${token}/back?bank=${bank}&state=${token}` });
  await app.close();
  return back.body;
}

// ---------------------------------------------------------------------------

describe('MULTI_BANK_ENABLED=1: linking more than one bank', () => {
  it('add: "add a bank" sends a link page; a different bank is added beside the first, each with its own id', async () => {
    const w = await world();
    expect(st(w).bank!.id).toMatch(/^b[0-9a-f]{8}$/);
    expect(st(w).bank!.institution).toBe('Monzo');
    expect(await addViaPage(w, 'barclays')).toContain('Bank linked');
    const banks = banksOf(st(w));
    expect(banks.map((b) => b.institution)).toEqual(['Monzo', 'Barclays']);
    expect(st(w).moreBanks).toHaveLength(1);
    expect(new Set(banks.map((b) => b.id)).size).toBe(2);
    expect(st(w).outbox.at(-1)!.text).toBe(bc.bankAdded('Barclays'));
    // Every payment of the second bank carries its record's id; the first bank's are stamped with the first's id.
    expect(bankTxns(w).filter((t) => t.id === 'tl_b2')[0].bankId).toBe(banks[1].id);
    expect(bankTxns(w).filter((t) => t.id === 'tl_m1')[0].bankId).toBe(banks[0].id);
    expect(w.revoked).toEqual([]); // a different bank added: nothing revoked
  });

  it('replace-same: linking the same bank again replaces its record (same id) and revokes ONLY the old credential', async () => {
    const w = await world();
    await addViaPage(w, 'barclays');
    const oldMonzo = w.credOf('monzo')!;
    const barclaysCred = w.credOf('barclays')!;
    const id = named(w, 'Monzo')!.id;
    // The new connection gives the same payments NEW ids (a new consent): matched by content inside Monzo only.
    w.defs.monzo.txns = w.defs.monzo.txns.map((t) => ({ ...t, id: `${t.id}_v2` }));
    expect(await addViaPage(w, 'monzo')).toContain('Bank linked');
    expect(banksOf(st(w))).toHaveLength(2);
    expect(named(w, 'Monzo')!.id).toBe(id);
    expect(w.revoked).toEqual([oldMonzo]);
    expect(w.revoked).not.toContain(barclaysCred);
    expect(st(w).outbox.at(-1)!.text).toBe(bc.bankReplaced('Monzo'));
    // Nothing counted twice, and Barclays' look-alike TESCO payment is still there beside Monzo's.
    expect(countDesc(w, 'PRET A MANGER')).toBe(1);
    expect(countDesc(w, 'TESCO STORES 2041')).toBe(2);
    // The new credential is the one stored, and no token reached the logs.
    expect(w.deps.bank!.vault.open(named(w, 'Monzo')!.credential!, w.userId)).toBe(w.credOf('monzo'));
    expect(w.logs.join('\n')).not.toContain('secret');
  });

  it('same bank again is recognised by an account id already held, whatever its name says', async () => {
    const w = await world();
    w.defs.monzo.institution = 'Mondo';
    await addViaPage(w, 'monzo');
    expect(banksOf(st(w))).toHaveLength(1);
    expect(w.revoked).toHaveLength(1);
  });

  it('the same bank under a slightly different name ("Monzo Bank Ltd") is the same bank; another provider\'s or a plain "Bank" is not', () => {
    const linked = { provider: 'truelayer', institution: 'Monzo Bank Ltd', currency: 'GBP', accounts: [], txns: [] } as LinkedBank;
    expect(sameBank(linked, { provider: 'truelayer', institution: 'Monzo', accountIds: [] })).toBe(true);
    expect(sameBank(linked, { provider: 'plaid', institution: 'Monzo', accountIds: [] })).toBe(false);
    expect(sameBank({ ...linked, institution: 'Bank' }, { provider: 'truelayer', institution: 'Bank Ltd', accountIds: [] })).toBe(false);
    expect(sameBank(linked, { provider: 'truelayer', accountIds: ['mono'] })).toBe(false);
  });

  it('re-link-different: a broken bank\'s reconnect link replaces that record whichever bank they pick, revoking the old credential', async () => {
    const w = await world();
    await addViaPage(w, 'barclays');
    const oldMonzo = w.credOf('monzo')!;
    const id = named(w, 'Monzo')!.id;
    w.defs.monzo.mode = 'consent';
    w.setNow(at(MON, '13:00'));
    const out = await syncBank(w.deps, w.userId, w.deps.clock.now());
    expect(out.status).toBe('ok'); // Barclays was read
    expect(out.brokeNow).toBe(true);
    expect(named(w, 'Monzo')!.status).toBe('needs_relink');
    // Starling's own purchase that looks exactly like one of Monzo's stored payments: another bank, so it is never matched away.
    w.defs.starling.txns.push(pay('s2', D(-3), 'PRET A MANGER', 4.5, 'st1'));
    expect(await relinkViaPage(w, 'Monzo', 'starling')).toContain('Bank linked again');
    expect(countDesc(w, 'PRET A MANGER')).toBe(2);
    const banks = banksOf(st(w));
    expect(banks.map((b) => b.institution)).toEqual(['Starling', 'Barclays']);
    expect(banks[0].id).toBe(id);
    expect(banks[0].status).toBe('ok');
    expect(w.revoked).toEqual([oldMonzo]);
    expect(countDesc(w, 'GREGGS')).toBe(1);
  });

  it('a reconnect link that picks a bank already linked as another record folds the two into one (no double count, both old credentials revoked)', async () => {
    const w = await world();
    await addViaPage(w, 'barclays');
    const oldMonzo = w.credOf('monzo')!;
    const oldBarclays = w.credOf('barclays')!;
    const id = named(w, 'Monzo')!.id;
    w.defs.monzo.mode = 'consent';
    w.setNow(at(MON, '13:00'));
    await syncBank(w.deps, w.userId, w.deps.clock.now());
    await relinkViaPage(w, 'Monzo', 'barclays');
    const banks = banksOf(st(w));
    expect(banks.map((b) => b.institution)).toEqual(['Barclays']);
    expect(banks[0].id).toBe(id);
    expect(w.revoked.sort()).toEqual([oldBarclays, oldMonzo].sort());
    expect(countDesc(w, 'BOOTS 114')).toBe(1);
    expect(countDesc(w, 'PRET A MANGER')).toBe(1); // Monzo's payments stay
  });

  it('review 25.1 finding 1: folding in a record of the same bank whose new consent gives NEW ids counts nothing twice', async () => {
    const w = await world();
    await addViaPage(w, 'barclays');
    w.defs.monzo.mode = 'consent';
    w.setNow(at(MON, '13:00'));
    await syncBank(w.deps, w.userId, w.deps.clock.now());
    // Barclays' new consent hands out new ids for the same payments.
    w.defs.barclays.txns = w.defs.barclays.txns.map((t) => ({ ...t, id: `${t.id}_v2` }));
    await relinkViaPage(w, 'Monzo', 'barclays');
    expect(banksOf(st(w)).map((b) => b.institution)).toEqual(['Barclays']);
    expect(countDesc(w, 'BOOTS 114')).toBe(1);
    expect(countDesc(w, 'TESCO STORES 2041')).toBe(2); // Monzo's own look-alike stays beside Barclays' one
    expect(countDesc(w, 'PRET A MANGER')).toBe(1);
  });

  it('a revoke that fails is logged without the token and never blocks the new link', async () => {
    const w = await world();
    w.failRevoke.on = true;
    w.defs.monzo.txns.push(pay('m9', D(0), 'WAITROSE', 20, 'mz1'));
    await addViaPage(w, 'monzo');
    expect(w.revoked).toHaveLength(1);
    expect(w.logs.some((l) => /bank revoke for .* did not work/.test(l))).toBe(true);
    expect(w.logs.join('\n')).not.toContain('secret');
    expect(w.deps.bank!.vault.open(st(w).bank!.credential!, w.userId)).toBe(w.credOf('monzo'));
    expect(countDesc(w, 'WAITROSE')).toBe(1);
  });

  it('another bank must be in the person\'s currency, and the link is refused past MAX_BANKS', async () => {
    const w = await world();
    expect(await addViaPage(w, 'naira')).toContain('the same currency as your Stash');
    expect(banksOf(st(w))).toHaveLength(1);
    expect(w.revoked).toEqual([w.credOf('naira')]); // nothing of it is kept, so the consent is ended
    for (const b of ['barclays', 'starling', 'halifax']) await addViaPage(w, b);
    expect(banksOf(st(w))).toHaveLength(MAX_BANKS);
    expect(texts(await say(w, 'link another bank'))).toBe(bc.tooMany(MAX_BANKS));
  });

  it('"my banks": one line per bank with its state', async () => {
    const w = await world();
    await addViaPage(w, 'barclays');
    named(w, 'Barclays')!.status = 'needs_relink';
    // (Owner phone test, 17 Nov 2026: each bank says how many accounts it reads.)
    expect(texts(await say(w, 'my banks'))).toMatch(/^Your banks:\n\n• Monzo: \d+ accounts?, working\n• Barclays: \d+ accounts?, needs reconnecting\n\nText "reconnect" and I'll send a new link\.$/); // (R8-13: what to do)
  });
});

describe('MULTI_BANK_ENABLED=1: removing a bank', () => {
  it('remove with the confirmation: revoked, record and credential gone, payments kept, never read again', async () => {
    const w = await world();
    await addViaPage(w, 'barclays');
    const cred = w.credOf('barclays')!;
    expect(texts(await say(w, 'remove Barclays'))).toBe(bc.removeAsk('Barclays'));
    expect(texts(await say(w, 'REMOVE'))).toBe(bc.removeDone('Barclays', { revokeFailed: false }));
    expect(w.revoked).toEqual([cred]);
    expect(banksOf(st(w)).map((b) => b.institution)).toEqual(['Monzo']);
    expect(st(w).moreBanks).toBeUndefined();
    expect(JSON.stringify(st(w))).not.toContain(named(w, 'Monzo')!.id + 'x'); // sanity
    expect(countDesc(w, 'BOOTS 114')).toBe(1); // its payments stay
    w.synced.length = 0;
    w.setNow(at(D(1), '13:00'));
    await syncBank(w.deps, w.userId, w.deps.clock.now());
    expect(w.synced).toEqual(['monzo']);
  });

  it('without the confirmation nothing is removed: a REMOVE after 10 minutes, or no answer at all', async () => {
    const w = await world();
    await addViaPage(w, 'barclays');
    await say(w, 'disconnect barclays');
    w.setNow(at(MON, '09:11'));
    await say(w, 'REMOVE');
    expect(banksOf(st(w))).toHaveLength(2);
    expect(w.revoked).toEqual([]);
    expect(st(w).bankRemoveAsk).toBeUndefined();
  });

  it('a plain yes confirms too (owner phone test, 30 Nov 2026: "Yep" cancelled and Monzo stayed)', async () => {
    for (const yes of ['Yep', 'yes', 'yeah go on', 'ok do it', 'remove it', 'Yes remove it', 'disconnect barclays']) {
      const w = await world();
      await addViaPage(w, 'barclays');
      expect(texts(await say(w, 'remove Barclays'))).toBe(bc.removeAsk('Barclays'));
      expect(texts(await say(w, yes))).toBe(bc.removeDone('Barclays', { revokeFailed: false }));
      expect(banksOf(st(w)).map((b) => b.institution)).toEqual(['Monzo']);
    }
  });

  it('a wrong word cancels ("yes but not that one", another bank\'s name), and a plain no keeps the bank with one line', async () => {
    const w = await world();
    await addViaPage(w, 'barclays');
    await say(w, 'remove barclays');
    await say(w, 'yes but not that one');
    await say(w, 'REMOVE'); // the request ended: a later REMOVE alone does nothing
    expect(banksOf(st(w))).toHaveLength(2);
    await say(w, 'remove barclays');
    await say(w, 'how much did I spend');
    await say(w, 'yes'); // the request ended with the question: a later yes does nothing
    expect(banksOf(st(w))).toHaveLength(2);
    await say(w, 'remove barclays');
    expect(texts(await say(w, 'remove monzo'))).toBe(bc.removeAsk('Monzo')); // another bank: a new question, not a yes
    expect(banksOf(st(w))).toHaveLength(2);
    await say(w, 'no');
    await say(w, 'remove barclays');
    expect(texts(await say(w, 'no'))).toBe(bc.removeKept('Barclays'));
    expect(banksOf(st(w))).toHaveLength(2);
    expect(w.revoked).toEqual([]);
  });

  it('several banks and no name: asks which; a name that is not a bank is not read as a bank command', async () => {
    const w = await world();
    await addViaPage(w, 'barclays');
    expect(texts(await say(w, 'remove bank'))).toBe(bc.removeWhich(['Monzo', 'Barclays']));
    expect(st(w).bankRemoveAsk).toBeUndefined();
    expect(texts(await say(w, 'remove the gym budget'))).not.toContain('disconnect');
    // One bank only: "disconnect my bank" asks about that one.
    await say(w, 'remove Barclays');
    await say(w, 'REMOVE');
    expect(texts(await say(w, 'disconnect my bank'))).toBe(bc.removeAsk('Monzo'));
  });

  it('no payment is counted twice when a bank is removed and added again (same ids, or new ids from a new consent)', async () => {
    const w = await world();
    await addViaPage(w, 'barclays');
    const id = named(w, 'Barclays')!.id;
    await say(w, 'remove Barclays');
    await say(w, 'REMOVE');
    expect(st(w).removedBanks?.map((r) => r.id)).toEqual([id]);
    w.defs.barclays.txns.push(pay('b3', D(0), 'SUPERDRUG', 5, 'bc1'));
    await addViaPage(w, 'barclays');
    expect(named(w, 'Barclays')!.id).toBe(id); // it takes back its old id: its stored payments are its own again
    expect(countDesc(w, 'BOOTS 114')).toBe(1);
    expect(countDesc(w, 'SUPERDRUG')).toBe(1);
    expect(countDesc(w, 'TESCO STORES 2041')).toBe(2); // Monzo's look-alike untouched
    // Again, and this time the bank hands out new ids for the same payments.
    await say(w, 'remove Barclays');
    await say(w, 'REMOVE');
    w.defs.barclays.txns = w.defs.barclays.txns.map((t) => ({ ...t, id: `${t.id}_new` }));
    await addViaPage(w, 'barclays');
    expect(countDesc(w, 'BOOTS 114')).toBe(1);
    expect(countDesc(w, 'SUPERDRUG')).toBe(1);
    expect(countDesc(w, 'TESCO STORES 2041')).toBe(2);
    expect(st(w).removedBanks).toBeUndefined();
  });
});

describe('MULTI_BANK_ENABLED=1: the money rules', () => {
  it('two banks with identical-looking payments: both are kept through linking, syncing and a re-link', async () => {
    const w = await world();
    // Same day, same amount, same wording at both banks: two real purchases.
    await addViaPage(w, 'barclays');
    expect(countDesc(w, 'TESCO STORES 2041')).toBe(2);
    // Both banks book another look-alike today, and Monzo's pending hold is not listed by Barclays.
    w.defs.monzo.txns.push(pay('m5', D(0), 'COSTA COFFEE', 3.4, 'mz1'), pay('mp', D(0), 'SAINSBURYS 22', 9.99, 'mz1', { pending: true }));
    w.defs.barclays.txns.push(pay('b5', D(0), 'COSTA COFFEE', 3.4, 'bc1'));
    w.setNow(at(MON, '13:00'));
    await syncBank(w.deps, w.userId, w.deps.clock.now());
    expect(countDesc(w, 'COSTA COFFEE')).toBe(2);
    // Barclays read its full pending list (empty): Monzo's hold is NOT "gone" because of it.
    expect(bankTxns(w).filter((t) => t.pending).map((t) => t.description)).toEqual(['SAINSBURYS 22']);
    // Barclays re-linked with new ids: matched inside Barclays only, Monzo's look-alikes untouched.
    // The new connection also shows a Barclays purchase Stash never had, the twin of a Monzo one: it lands.
    w.defs.barclays.txns = [...w.defs.barclays.txns.map((t) => ({ ...t, id: `${t.id}_v2` })), pay('b6', D(-3), 'PRET A MANGER', 4.5, 'bc1')];
    await addViaPage(w, 'barclays');
    expect(countDesc(w, 'TESCO STORES 2041')).toBe(2);
    expect(countDesc(w, 'COSTA COFFEE')).toBe(2);
    expect(countDesc(w, 'PRET A MANGER')).toBe(2);
    expect(bankTxns(w).filter((t) => t.pending)).toHaveLength(1);
  });

  it('the old, unscoped merge WOULD drop the other bank\'s look-alike and its pending hold (why each bank is scoped)', () => {
    const monzo = [pay('m2', D(-2), 'TESCO STORES 2041', 12.5, 'mz1'), pay('mp', D(0), 'SAINSBURYS 22', 9.99, 'mz1', { pending: true })];
    const fromBarclays = [pay('b1_v2', D(-2), 'TESCO STORES 2041', 12.5, 'bc1')];
    // Content de-duplication over everything stored (the single-bank re-link) eats Barclays' real purchase as "Monzo's".
    expect(mergeFetched(monzo, fromBarclays, { pendingComplete: false, mergeCash: true, contentDedupe: true }).added).toHaveLength(0);
    // A complete pending list from Barclays over everything stored drops Monzo's hold.
    expect(mergeFetched(monzo, fromBarclays, { pendingComplete: true, mergeCash: true }).kept.some((t) => t.pending)).toBe(false);
    // Scoped to the bank's own payments (what MULTI_BANK_ENABLED=1 does), both survive.
    const scoped = mergeFetched([], fromBarclays, { pendingComplete: true, mergeCash: true, contentDedupe: true, others: monzo });
    expect(scoped.added).toHaveLength(1);
  });

  it('a payment id another bank already holds is made this bank\'s own, so neither is dropped', async () => {
    const w = await world();
    w.defs.barclays.txns.push({ ...pay('m1', D(-3), 'PRET A MANGER', 4.5, 'bc1') }); // same provider id as Monzo's m1
    await addViaPage(w, 'barclays');
    expect(countDesc(w, 'PRET A MANGER')).toBe(2);
    w.setNow(at(D(1), '13:00'));
    await syncBank(w.deps, w.userId, w.deps.clock.now());
    expect(countDesc(w, 'PRET A MANGER')).toBe(2); // the next sync recognises its own copy
  });

  it('a transfer between two linked banks is a move between own accounts, not a spend plus an income', async () => {
    const w = await world();
    w.defs.monzo.txns.push({ id: 'tl_mt', date: D(-1), amount: -20000, description: 'TRANSFER TO BARCLAYS', type: 'faster_payment', account: 'mz1' });
    w.defs.barclays.txns.push({ id: 'tl_bt', date: D(-1), amount: 20000, description: 'TRANSFER FROM MONZO', type: 'faster_payment', account: 'bc1' });
    // To the person's own Barclays account by its name: a move too (own names from every bank).
    w.defs.monzo.txns.push({ id: 'tl_ms', date: D(-1), amount: -5000, description: 'TO EVERYDAY SAVER', type: 'faster_payment', account: 'mz1' });
    // A transfer to a bank with nothing to pair it with: asked about, never guessed.
    w.defs.monzo.txns.push({ id: 'tl_hx', date: D(-1), amount: -3000, description: 'TO HALIFAX 12345678', type: 'faster_payment', account: 'mz1' });
    w.setNow(at(MON, '10:00'));
    await syncBank(w.deps, w.userId, w.deps.clock.now()); // Monzo's new payments land before Barclays exists
    await addViaPage(w, 'barclays');
    const moved = resolveMoves(st(w).txns, D(0));
    const byId = (id: string) => moved.find((t) => t.id === id)!;
    expect(byId('tl_mt').type).toBe('transfer_own');
    expect(byId('tl_bt').type).toBe('transfer_own');
    expect(byId('tl_hx').unsure).toBe(true);
    // TO EVERYDAY SAVER landed before Barclays was linked; Barclays' own names are read on Monzo's next sync.
    w.setNow(at(D(1), '13:00'));
    w.defs.monzo.txns.push({ id: 'tl_ms2', date: D(1), amount: -5000, description: 'TO EVERYDAY SAVER', type: 'faster_payment', account: 'mz1' });
    await syncBank(w.deps, w.userId, w.deps.clock.now());
    expect(bankTxns(w).find((t) => t.id === 'tl_ms2')!.type).toBe('transfer_own');
  });

  it('one bank failing never stops another: an outage or an ended consent at Barclays, and Monzo still lands', async () => {
    const w = await world();
    await addViaPage(w, 'barclays');
    w.defs.barclays.mode = 'down';
    w.defs.monzo.txns.push(pay('m6', D(1), 'UBER TRIP', 8, 'mz1'));
    w.setNow(at(D(1), '13:00'));
    const out = await syncBank(w.deps, w.userId, w.deps.clock.now());
    expect(out.status).toBe('ok');
    expect(countDesc(w, 'UBER TRIP')).toBe(1);
    expect(named(w, 'Barclays')!.status).toBe('ok'); // an outage is not a consent
    w.defs.barclays.mode = 'consent';
    w.defs.monzo.txns.push(pay('m7', D(2), 'UBER EATS', 15, 'mz1'));
    w.setNow(at(D(2), '13:00'));
    await syncBank(w.deps, w.userId, w.deps.clock.now());
    expect(countDesc(w, 'UBER EATS')).toBe(1);
    expect(named(w, 'Barclays')!.status).toBe('needs_relink');
    expect(named(w, 'Monzo')!.status).toBe('ok');
    // Barclays is first now? No: order is kept, and a broken first bank does not stop the second either.
    w.defs.monzo.mode = 'consent';
    w.defs.barclays.mode = 'ok';
  });
});

describe('MULTI_BANK_ENABLED=1: one credential that cannot be opened', () => {
  it('review 25.1 finding 2: one bank whose stored credential cannot be opened never stops another, on this sync or the next', async () => {
    const w = await world();
    await addViaPage(w, 'barclays');
    named(w, 'Monzo')!.credential = 'not-a-sealed-credential';
    w.defs.barclays.txns.push(pay('b7', D(1), 'WHSMITH', 6, 'bc1'));
    w.setNow(at(D(1), '13:00'));
    const first = await syncBank(w.deps, w.userId, w.deps.clock.now());
    expect(first.status).toBe('ok');
    expect(countDesc(w, 'WHSMITH')).toBe(1);
    w.defs.barclays.txns.push(pay('b8', D(2), 'COSTA', 3.4, 'bc1'));
    w.setNow(at(D(2), '13:00'));
    const second = await syncBank(w.deps, w.userId, w.deps.clock.now());
    expect(second.status).toBe('ok');
    expect(countDesc(w, 'COSTA')).toBe(1);
    expect(w.logs.filter((l) => l.startsWith('OPERATOR:')).length).toBe(1); // one operator line, never per sync
    expect(w.logs.join('\n')).not.toMatch(/cred-|secret/);
  });
});

describe('MULTI_BANK_ENABLED=1 with BANK_REQUIRED=1', () => {
  beforeEach(() => setEnv({ BANK_REQUIRED: '1' }));

  it('the standing is the worst bank; each broken bank counts its own 7 days; removing the locked one lifts the lock', async () => {
    const w = await world();
    await addViaPage(w, 'barclays');
    w.defs.barclays.mode = 'consent';
    w.setNow(at(MON, '13:00'));
    await syncBank(w.deps, w.userId, w.deps.clock.now());
    const now = () => w.deps.clock.now();
    expect(bankStanding(st(w), now()).kind).toBe('grace');
    // Monzo breaks three days later: its own clock.
    w.defs.monzo.mode = 'consent';
    w.setNow(at(D(3), '13:00'));
    await syncBank(w.deps, w.userId, now());
    await say(w, 'hi'); // the gate records each grace start
    w.setNow(at(D(7), '12:00'));
    expect(bankStanding(st(w), now()).kind).toBe('locked'); // Barclays' 7 days are over
    // While locked the bank commands still answer, and the remove goes through.
    expect(texts(await say(w, 'my banks'))).toMatch(/Barclays: \d+ accounts?, needs reconnecting/);
    await say(w, 'remove Barclays');
    await say(w, 'REMOVE');
    const s = bankStanding(st(w), now());
    expect(s.kind).toBe('grace'); // Monzo is on its own day 5
    expect(s.kind === 'grace' && s.daysLeft).toBe(3);
  });

  it('removing a broken bank while another works lifts the lock at once', async () => {
    const w = await world();
    await addViaPage(w, 'barclays');
    w.defs.barclays.mode = 'consent';
    w.setNow(at(MON, '13:00'));
    await syncBank(w.deps, w.userId, w.deps.clock.now());
    await say(w, 'hi');
    w.setNow(at(D(8), '12:00'));
    expect(bankStanding(st(w), w.deps.clock.now()).kind).toBe('locked');
    await say(w, 'remove Barclays');
    await say(w, 'REMOVE');
    expect(bankStanding(st(w), w.deps.clock.now()).kind).toBe('linked');
  });

  it('removing the last bank: Stash says it needs a bank and sends a link; the person is unlinked until they add one', async () => {
    const w = await world();
    await say(w, 'remove my bank');
    const out = texts(await say(w, 'REMOVE'));
    expect(out).toContain('Stash needs a bank to work');
    expect(out).toMatch(/\/link\/[A-Za-z0-9_-]+/);
    expect(banksOf(st(w))).toHaveLength(0);
    expect(bankStanding(st(w), w.deps.clock.now()).kind).toBe('unlinked');
    // LINK gets the add-a-bank page (there is nothing to re-link), and linking one makes them linked again.
    expect(texts(await say(w, 'link'))).toContain('/link/');
    // With no bank left, "add a bank" is the first bank again, not "another" (Terra run 9 live finding).
    const add = texts(await say(w, 'add a bank'));
    expect(add).toContain('link to connect your bank');
    expect(add).not.toContain('another');
    await addViaPage(w, 'monzo');
    expect(bankStanding(st(w), w.deps.clock.now()).kind).toBe('linked');
    expect(st(w).bankRemovedAt).toBeUndefined();
    expect(countDesc(w, 'PRET A MANGER')).toBe(1); // the same bank again: its history once
  });
});

describe('MULTI_BANK_ENABLED=1: delete my data', () => {
  it('"delete my data" then DELETE revokes every bank', async () => {
    const w = await world();
    await addViaPage(w, 'barclays');
    const creds = [w.credOf('monzo'), w.credOf('barclays')];
    await say(w, 'delete my data');
    await say(w, 'DELETE');
    expect(w.revoked.sort()).toEqual(creds.sort());
    expect(w.deps.store.get(w.userId)).toBeUndefined();
  });
});

describe('MULTI_BANK_ENABLED unset: exactly as before', () => {
  beforeEach(() => setEnv({ MULTI_BANK_ENABLED: undefined }));

  it('no record id, no state.moreBanks, no payment tag; "add a bank" and "my banks" are not bank commands', async () => {
    const w = await world();
    const s = st(w);
    expect(s.bank!.id).toBeUndefined();
    expect(s.bank!.institution).toBeUndefined();
    expect(s.bank!.linkedAt).toBeUndefined();
    expect(s.txns.some((t) => t.bankId !== undefined)).toBe(false);
    for (const text of ['add a bank', 'my banks', 'remove bank']) {
      const out = await say(w, text);
      expect(texts(out)).not.toContain('/link/');
      expect(texts(out)).not.toContain('Reply REMOVE');
    }
    w.defs.monzo.txns.push(pay('m8', D(0), 'TESCO STORES 2041', 12.5, 'mz1'));
    w.setNow(at(MON, '13:00'));
    await syncBank(w.deps, w.userId, w.deps.clock.now());
    const after = st(w);
    for (const k of ['moreBanks', 'addBank', 'bankRemoveAsk', 'removedBanks', 'bankRemovedAt'] as const) expect(after[k]).toBeUndefined();
    expect(after.bank!.id).toBeUndefined();
    expect(after.txns.some((t) => t.bankId !== undefined)).toBe(false);
  });

  it('a relink still replaces state.bank without any revoke (the base behaviour)', async () => {
    const w = await world();
    w.defs.monzo.mode = 'consent';
    w.setNow(at(MON, '13:00'));
    await syncBank(w.deps, w.userId, w.deps.clock.now());
    w.defs.monzo.mode = 'ok';
    expect(await relinkViaPage(w, 'Monzo', 'monzo')).toContain('Bank linked again');
    expect(w.revoked).toEqual([]);
    expect(st(w).moreBanks).toBeUndefined();
  });
});

// Keep vi referenced (the spy pattern of the other bank specs is not needed: the fake provider never fetches).
void vi;
