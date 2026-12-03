// Own-name follow-up, 3 Dec 2026 (the owner's Chase through Lunch Flow, nicknamed "Ammad", and Monzo through Fena, which names the
// account after its holder: "Muhammad Tukur Musa Usman"). A transfer to their own other account reads "To Muhammad Usman" (Chase) or
// the bare "Muhammad Usman" (Monzo). Neither holds an account's name whole, so it was counted as money sent to a person; before the
// new-user review it was hidden only by the accident of "Ammad" sitting inside "Muhammad", which also hid every "Mohammad ..." paid.
// Here: the person's own name, once a linked bank gives it, is their own account (new payments and the ones already stored), and a
// stored payment to someone else that the old accident hid is a payment to that person again.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createClock, localAt } from '../src/clock';
import { createStore } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { createDemoBank } from '../src/bank';
import { createVault, KEY_ENV } from '../src/bank/vault';
import type { BankProvider, LinkedBank } from '../src/bank/types';
import { asHolderMoves, holderNames, rereadOwn } from '../src/bank/banks';
import { holderNamed, isHolder, partyNamesOwn } from '../src/bank/own';
import { landBank, syncBank } from '../src/bank/sync';
import { mapLunchFlowTxn } from '../src/bank/lunchflow';
import { mapFenaTxn } from '../src/bank/fena';
import { FakeLlm } from '../src/brain/llm';
import { refresh } from '../src/brain/context';
import { personInRecords } from '../src/brain/openChat';
import { chat } from './support/chat';
import type { Deps, Txn, UserState } from '../src/types';
import { TEST_KEY } from './support/fakeBank';

const HOLDER = 'Muhammad Tukur Musa Usman';
const CH = { id: '53594', card: false, name: 'Ammad' };
const MZ = { id: 'mz1', card: false, name: HOLDER };
let n = 0;
const lf = (date: string, amount: number, merchant: string, description: string, own: string[] = ['Ammad']): Txn => mapLunchFlowTxn({ id: `t${++n}`, amount, date, merchant, description }, CH, own);
const fn = (date: string, amount: number, cd: 'Credit' | 'Debit', description: string, own: string[] = [HOLDER]): Txn =>
  mapFenaTxn({ externalId: `f${++n}`, bookingDateTime: `${date}T12:00:00Z`, amount: String(amount), creditDebit: cd, status: 'Booked', description } as never, MZ, own);

let saved: string | undefined;
beforeEach(() => { saved = process.env.MULTI_BANK_ENABLED; process.env.MULTI_BANK_ENABLED = '1'; });
afterEach(() => { if (saved === undefined) delete process.env.MULTI_BANK_ENABLED; else process.env.MULTI_BANK_ENABLED = saved; });

describe('whose name is the person\'s own', () => {
  it('a holder-named account is a person\'s name; a product name is not', () => {
    expect(holderNamed(HOLDER)).toBe(true);
    expect(holderNamed('Sam Taylor')).toBe(true);
    for (const no of ['Ammad', 'Easy Access Saver', 'Current Account', 'Monzo Flex', 'Joint Bills', 'Amex Gold Card', '']) expect(holderNamed(no), no).toBe(false);
  });
  it('first and last name, whole words, any order; an initial, another name or a first name alone is someone else', () => {
    for (const yes of ['Muhammad Usman', 'MUHAMMAD USMAN', 'Usman Muhammad', 'Mr Muhammad Usman', 'Muhammad Tukur Usman', HOLDER]) expect(isHolder(yes, [HOLDER, 'Ammad']), yes).toBe(true);
    for (const no of ['Abba Usman', 'A Usman', 'M Usman', 'Muhammad', 'Usman', 'Muhammad Musa', 'Mohammad Usman', 'Muhammad Usman Ali', 'Muhammad Usman 123', 'Tesco']) expect(isHolder(no, [HOLDER, 'Ammad']), no).toBe(false);
    // A letter typed twice or more in a saved payee's name is the same name; any other difference is not.
    for (const yes of ['Muhammmad Usman', 'MUHAMAD USMAN', 'Muhammad Ussman']) expect(isHolder(yes, [HOLDER]), yes).toBe(true);
    for (const no of ['Mohammed Usman', 'Muhammed Usman', 'Muhammad Usmani', 'Muhammmad Ali']) expect(isHolder(no, [HOLDER]), no).toBe(false);
    expect(isHolder('Daniela Smith', ['Daniel Smith'])).toBe(false);
    expect(isHolder('Ana Smith', ['Anna Smith'])).toBe(true);
    // An account's nickname or product name never makes anyone the holder.
    expect(isHolder('Muhammad Usman', ['Ammad', 'Easy Access Saver'])).toBe(false);
  });
  it('the names of a state: holder-named accounts of every linked bank, and a full sign-up name', async () => {
    const w = await chat({ switches: ['MULTI_BANK_ENABLED'] });
    const st = w.s();
    st.profile.name = 'Ammad';
    st.bank = { id: 'b1', provider: 'lunchflow', accounts: [{ id: '53594', name: 'Ammad', type: 'TRANSACTION' }], ownNames: ['Ammad'], status: 'ok' } as never;
    expect(holderNames(st)).toEqual([]);
    expect(holderNames(st, [HOLDER])).toEqual([HOLDER]);
    st.moreBanks = [{ id: 'b2', provider: 'fena', accounts: [{ id: 'mz1', name: HOLDER, type: 'TRANSACTION' }], ownNames: [HOLDER], status: 'ok' }] as never;
    expect(holderNames(st)).toEqual([HOLDER]);
    st.profile.name = 'Sam Taylor';
    expect(holderNames(st)).toEqual(['Sam Taylor', HOLDER]);
  });
});

describe('at the door', () => {
  it('the bank that knows the name: a transfer to it, worded "To ..." or as the bare name, is their own account', () => {
    expect(partyNamesOwn('Muhammad Usman', [HOLDER])).toBe(true);
    expect(fn('2026-11-26', 3.21, 'Debit', 'Muhammad Usman').type).toBe('transfer_own');
    expect(fn('2026-11-26', 3.21, 'Debit', 'To Muhammad Usman').type).toBe('transfer_own');
    expect(fn('2026-11-26', 40, 'Credit', 'From Muhammad Usman').type).toBe('transfer_own');
    // Someone else, and a shop, as before.
    expect(fn('2026-11-26', 20, 'Debit', 'Abba Usman').type).not.toBe('transfer_own');
    expect(fn('2026-11-26', 20, 'Debit', 'To Abba Usman').type).toBe('faster_payment');
    expect(fn('2026-11-29', 3.8, 'Debit', 'Transport for London').type).not.toBe('transfer_own');
  });
  it('a bank that only knows a nickname cannot tell (new-user review): counted, until the name is known', () => {
    expect(lf('2026-10-01', -74, 'Chase', 'To Muhammad Usman').type).toBe('faster_payment');
    expect(lf('2026-10-02', -30, 'Chase', 'To Mohammad Ali').type).toBe('faster_payment');
  });
  it('new payments of any bank, once the name is known: only a transfer (or an unproven card with the bare name), never a card account', () => {
    const out = asHolderMoves([
      lf('2026-12-02', -74, 'Chase', 'To Muhammad Usman'), lf('2026-12-02', -50, 'Chase', 'To Junaid Dikko'), lf('2026-12-02', 400, 'Part P Money', 'From Abba Usman'),
      fn('2026-12-02', 3.21, 'Debit', 'Muhammad Usman', []), lf('2026-12-01', -13.15, 'Tesco', 'Tesco'),
      { id: 'c1', date: '2026-12-02', amount: -900, description: 'MUHAMMAD USMAN', type: 'card', account: 'cc', onCard: true },
      { id: 'c2', date: '2026-12-02', amount: -900, description: 'MUHAMMAD USMAN', type: 'card', account: 'x' },
    ], [HOLDER]);
    expect(out.map((t) => t.type)).toEqual(['transfer_own', 'faster_payment', 'faster_payment', 'transfer_own', 'card', 'card', 'card']);
    expect(out[3]).not.toHaveProperty('cardProven');
    expect(asHolderMoves([lf('2026-12-02', -74, 'Chase', 'To Muhammad Usman')], [])[0]!.type).toBe('faster_payment');
  });
});

// ---------------------------------------------------------------------------
// The stored payments, read again
// ---------------------------------------------------------------------------

function ownerState(st: UserState, o: { monzo: boolean }): void {
  const stored = (t: Txn, bankId: string, type?: Txn['type']): Txn => ({ ...t, bankId, ...(type ? { type } : {}) });
  st.txns = [
    // Stored before the new-user review: the nickname "Ammad" inside "Muhammad" / "Mohammad" made both their own.
    stored(lf('2026-10-01', -74, 'Chase', 'To Muhammad Usman'), 'b1', 'transfer_own'),
    stored(lf('2026-10-05', -30, 'Chase', 'To Mohammad Ali'), 'b1', 'transfer_own'),
    // Stored after it: counted as sent to a person.
    stored(lf('2026-12-02', -20, 'Chase', 'To Muhammad Usman'), 'b1'),
    // A payee saved with a slip in their own name, which the first re-read (before the slip was forgiven) made a person.
    stored(lf('2026-11-22', -29.05, 'Chase', 'To Muhammmad Usman'), 'b1'),
    stored(lf('2026-11-28', -50, 'Chase', 'To Junaid Dikko'), 'b1'),
    stored(lf('2026-11-27', 400, 'Part P Money', 'From Abba Usman'), 'b1'),
    stored(lf('2026-12-01', -13.15, 'Tesco', 'Tesco'), 'b1'),
    // Monzo, stored before its own name was read at the door: an unproven card with the bare name.
    ...(o.monzo ? [stored(fn('2026-11-26', 3.21, 'Debit', 'Muhammad Usman', []), 'b2'), stored(fn('2026-11-29', 3.8, 'Debit', 'Transport for London', []), 'b2')] : []),
  ];
  st.bank = { id: 'b1', provider: 'lunchflow', institution: 'Chase Bank', accounts: [{ id: '53594', name: 'Ammad', type: 'TRANSACTION', balance: 4452, currency: 'GBP' }], ownNames: ['Ammad'], status: 'ok', lastSyncDay: '2026-12-03' } as never;
  if (o.monzo) st.moreBanks = [{ id: 'b2', provider: 'fena', institution: 'Monzo', accounts: [{ id: 'mz1', name: HOLDER, type: 'TRANSACTION', balance: -669, currency: 'GBP' }], ownNames: [HOLDER], status: 'ok', lastSyncDay: '2026-12-03' }] as never;
  else delete st.moreBanks;
  st.profile.name = 'Ammad';
}
const kinds = (st: UserState) => Object.fromEntries(st.txns.map((t) => [`${t.description}|${t.date}`, t.type]));

describe('the payments already stored are read again', () => {
  it('with the name known: their own name is a move, someone the old accident hid is a person again, the rest is untouched', async () => {
    const w = await chat({ switches: ['MULTI_BANK_ENABLED'] });
    const st = w.s();
    ownerState(st, { monzo: true });
    st.txns.push({ id: 'cash1', date: '2026-12-01', amount: -500, description: 'Muhammad Usman', type: 'cash_manual' });
    const before = kinds(st);
    expect(rereadOwn(st)).toBe(4);
    expect(kinds(st)).toEqual({
      ...before,
      'To Muhammad Usman|2026-12-02': 'transfer_own',
      'To Muhammmad Usman|2026-11-22': 'transfer_own',
      'To Mohammad Ali|2026-10-05': 'faster_payment',
      'Muhammad Usman|2026-11-26': 'transfer_own',
    });
    expect(kinds(st)['To Muhammad Usman|2026-10-01']).toBe('transfer_own');
    expect(kinds(st)['Muhammad Usman|2026-12-01']).toBe('cash_manual');
    // Again: nothing more to change.
    expect(rereadOwn(st)).toBe(0);
  });
  it('with no name known nothing changes: a nickname inside a name may be their own formal name', async () => {
    const w = await chat({ switches: ['MULTI_BANK_ENABLED'] });
    const st = w.s();
    ownerState(st, { monzo: false });
    const before = kinds(st);
    expect(rereadOwn(st)).toBe(0);
    expect(kinds(st)).toEqual(before);
  });
  it('a stored own move that says so, or names an account whole, stays one', async () => {
    const w = await chat({ switches: ['MULTI_BANK_ENABLED'] });
    const st = w.s();
    ownerState(st, { monzo: true });
    st.bank!.ownNames = ['Ammad', 'Saver'];
    st.txns.push({ ...lf('2026-10-07', -25, 'Chase', 'To Ammad', ['Ammad']), bankId: 'b1' }, { ...lf('2026-10-08', -25, 'Chase', 'To EASYSAVER', ['Ammad', 'Saver']), bankId: 'b1' });
    expect(st.txns.slice(-2).map((t) => t.type)).toEqual(['transfer_own', 'transfer_own']);
    rereadOwn(st);
    expect(st.txns.slice(-2).map((t) => t.type)).toEqual(['transfer_own', 'transfer_own']);
  });
});

// ---------------------------------------------------------------------------
// Through the real landing and sync
// ---------------------------------------------------------------------------

async function world() {
  const store = createStore();
  const clock = createClock(localAt('2026-12-03', '09:00').toISOString());
  const chase: Txn[] = [lf('2026-10-01', -74, 'Chase', 'To Muhammad Usman'), lf('2026-10-05', -30, 'Chase', 'To Mohammad Ali'), lf('2026-11-28', -50, 'Chase', 'To Junaid Dikko'), lf('2026-12-01', -13.15, 'Tesco', 'Tesco')];
  const monzo: Txn[] = [fn('2026-11-26', 3.21, 'Debit', 'Muhammad Usman'), fn('2026-11-29', 3.8, 'Debit', 'Transport for London')];
  const linkedOf = (which: 'chase' | 'monzo'): LinkedBank => (which === 'chase'
    ? { provider: 'lunchflow', institution: 'Chase Bank', currency: 'GBP', accounts: [{ id: '53594', name: 'Ammad', type: 'TRANSACTION', currency: 'GBP', balance: null, used: true }], txns: chase.map((t) => ({ ...t })), credential: 'cred-chase', ownNames: ['Ammad'] }
    : { provider: 'fena', institution: 'Monzo', currency: 'GBP', accounts: [{ id: 'mz1', name: HOLDER, type: 'TRANSACTION', currency: 'GBP', balance: null, used: true }], txns: monzo.map((t) => ({ ...t })), credential: 'cred-monzo', ownNames: [HOLDER] }) as LinkedBank;
  const provider = (id: 'lunchflow' | 'fena'): BankProvider => ({
    id, label: id, configured: true,
    async start(i) { return { url: `https://bank.test/auth?state=${i.token}` }; },
    async finish() { return linkedOf(id === 'lunchflow' ? 'chase' : 'monzo'); },
    async sync(i) { return { txns: (i.credential === 'cred-chase' ? chase : monzo).filter((t) => t.date >= i.from && t.date <= i.to).map((t) => ({ ...t })), pendingComplete: true, currency: 'GBP' }; },
    async revoke() { /* nothing to end */ },
  } as BankProvider);
  const any = provider('lunchflow');
  const deps: Deps = {
    store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.test', log: () => {},
    bank: { providers: { truelayer: { ...any, id: 'truelayer' }, mono: { ...any, id: 'mono' }, plaid: { ...any, id: 'plaid' }, lunchflow: any, fena: provider('fena'), demo: createDemoBank(() => clock.now(), false) }, vault: createVault({ [KEY_ENV]: TEST_KEY }) },
  } as Deps;
  const { userId } = await onboardUser(deps, { name: 'Ammad', phone: '+447700900123', personaId: 'bank', consent: true, email: 'a@example.com' });
  await completeLink(deps, store.require(userId), linkedOf('chase'));
  const s = store.require(userId);
  s.onboarding!.step = 'done';
  for (const q of s.questions) q.status = 'answered';
  store.put(s);
  return { deps, userId, chase, clock, st: () => store.require(userId), linkedOf };
}
const typeOf = (st: UserState, description: string, date?: string) => st.txns.find((t) => t.description === description && (!date || t.date === date))?.type;

describe('landing a bank and syncing', () => {
  it('the bank that knows the name is linked second: what the first bank stored is read again, and its next sync lands as a move', async () => {
    const w = await world();
    // Chase alone cannot tell, and what was stored before the new-user review said "own" for both.
    expect(typeOf(w.st(), 'To Muhammad Usman')).toBe('faster_payment');
    const s = w.st();
    s.txns = s.txns.map((t) => (t.description === 'To Mohammad Ali' ? { ...t, type: 'transfer_own' as const } : t));
    w.deps.store.put(s);

    const landed = await landBank(w.deps, w.st(), w.linkedOf('monzo'), { kind: 'add' });
    expect(landed.outcome).toBe('added');
    expect(typeOf(w.st(), 'To Muhammad Usman')).toBe('transfer_own');
    expect(typeOf(w.st(), 'To Mohammad Ali')).toBe('faster_payment');
    expect(typeOf(w.st(), 'To Junaid Dikko')).toBe('faster_payment');
    expect(typeOf(w.st(), 'Muhammad Usman')).toBe('transfer_own');
    expect(typeOf(w.st(), 'Tesco')).toBe('card');

    // A new transfer to their own name at the bank that only knows the nickname.
    w.chase.push(lf('2026-12-03', -20, 'Chase', 'To Muhammad Usman'), lf('2026-12-03', -15, 'Chase', 'To Mohammad Ali'));
    w.clock.set(localAt('2026-12-03', '18:00').toISOString());
    const out = await syncBank(w.deps, w.userId, w.clock.now());
    expect(out.status).toBe('ok');
    expect(typeOf(w.st(), 'To Muhammad Usman', '2026-12-03')).toBe('transfer_own');
    expect(typeOf(w.st(), 'To Mohammad Ali', '2026-12-03')).toBe('faster_payment');
  });
});

// ---------------------------------------------------------------------------
// What the person is told
// ---------------------------------------------------------------------------

const FLAGS = ['BALANCE_ENABLED', 'CONVO_MEMORY_ENABLED', 'CORE_THREE_ENABLED', 'DATA_VIEW_ENABLED', 'MULTI_BANK_ENABLED', 'OPEN_CHAT_ENABLED', 'REQUESTS_ENABLED', 'SEND_MONEY_ENABLED'];
async function says(...texts: string[]): Promise<string[]> {
  const llm = new FakeLlm({ classify: null, reply: null, structured: null });
  const w = await chat({ switches: FLAGS, llm });
  const st = w.s();
  ownerState(st, { monzo: true });
  rereadOwn(st);
  w.clock.set(localAt('2026-12-03', '09:00').toISOString());
  refresh(st, w.clock.now());
  w.store.put(st);
  const out: string[] = [];
  for (const t of texts) out.push((await w.say(t)).join('\n'));
  expect(llm.classifyCalls.length + llm.replyCalls.length, texts.join(' / ')).toBe(0);
  return out;
}

describe('answers', () => {
  it('a question about their own name: moves between their accounts, for the time and bank asked', async () => {
    const [nov, all, dec] = await says('How much did I send Muhammad Usman on Monzo in November', 'how much have i sent muhammad usman', 'did i pay muhammad usman this month');
    expect(nov).toBe("That name is on moves between your own accounts, which I don't count as spending or as money sent to someone. £3.21 moved out in November on Monzo in 1 payment. The latest: £3.21 out on Thu 26 Nov.");
    expect(all).toMatch(/^That name is on moves between your own accounts.* £126\.26 moved out in 4 payments\. The latest: £20 out on Wed 2 Dec \(Chase Bank\); £3\.21 out on Thu 26 Nov \(Monzo\); £29\.05 out on Sun 22 Nov \(Chase Bank\)\.$/);
    expect(dec).toMatch(/^That name is on moves between your own accounts/);
  });
  it('their own name is in the records (so the bank answer wins over "Through me you\'ve sent ..."); an account\'s product name is not', async () => {
    const w = await chat({ switches: FLAGS });
    const st = w.s();
    ownerState(st, { monzo: true });
    rereadOwn(st);
    st.txns.push({ ...lf('2026-10-08', -25, 'Chase', 'To EASYSAVER', ['Ammad', 'Saver']), bankId: 'b1' });
    expect(st.txns.at(-1)!.type).toBe('transfer_own');
    for (const yes of ['muhammad usman', 'Muhammad', 'usman', 'junaid', 'mohammad ali']) expect(personInRecords(st, yes), yes).toBe(true);
    for (const no of ['easysaver', 'saver', 'tesco', 'jay']) expect(personInRecords(st, no), no).toBe(false);
  });
  it('someone the old accident hid is a person in the records again; their own name is not in who they sent money to', async () => {
    const [ali, who] = await says('how much have i sent mohammad ali', 'who did i send money to this year');
    expect(ali).toMatch(/^You sent Mohammad Ali £30/);
    expect(who).toMatch(/Mohammad Ali/);
    expect(who).toMatch(/Junaid Dikko/);
    expect(who).not.toMatch(/Muhammad Usman/);
  });
});
