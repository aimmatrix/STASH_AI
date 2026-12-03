// Fena AIS Data API (bank/fena.ts): config, mapping, the link (bank list -> consent -> back), the sync, revoke, the webhook.
// Every call goes to a fake Fena; nothing reaches the network.
import fastify, { type FastifyInstance } from 'fastify';
import formbody from '@fastify/formbody';
import { describe, expect, it } from 'vitest';
import {
  createFena, fenaBalance, fenaBanksFrom, fenaConfig, fenaCounts, fenaIsCard, fenaIsUsed, fenaOwnDetails, fenaReference,
  fenaHolderNamed, fenaWebhookConsentId, mapFenaTxn, type FenaConfig,
} from '../src/bank/fena';
import { createProviders, providerForUser } from '../src/bank';
import { providerFor } from '../src/bank/countries';
import { ConsentError, LinkError, SyncError } from '../src/bank/types';
import { liveConfigProblems } from '../src/server/liveGuard';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { createVault } from '../src/bank/vault';
import type { Deps } from '../src/types';
import { ADMIN_ENV, asAdmin } from './support/admin';

const ID = '6a2f00000000000000000001';
const SECRET = '00000000-0000-4000-8000-000000000000';
const CFG: FenaConfig = { terminalId: ID, terminalSecret: SECRET, base: 'https://fena.test', phones: [] };
const CONSENT = 'c0ffee000000000000000001';

const PROVIDERS = {
  data: [
    { externalId: 'ob-monzo', name: 'Monzo', dataApi: true, enabled: true, isSandbox: false, deletedAt: null, popularityScore: 1000 },
    { externalId: 'ob-barclays-personal', name: 'Barclays Personal', dataApi: true, enabled: true, isSandbox: false, deletedAt: null, popularityScore: 1000 },
    { externalId: 'ob-natwest', name: 'NatWest', dataApi: true, enabled: true, isSandbox: false, deletedAt: null, popularityScore: 1000 },
    { externalId: 'ob-starling', name: 'Starling', dataApi: true, enabled: true, isSandbox: false, deletedAt: null, popularityScore: 800 },
    { externalId: 'ob-coutts', name: 'Coutts', dataApi: true, enabled: true, isSandbox: false, deletedAt: null, popularityScore: 400 },
    { externalId: 'ob-old', name: 'Old Bank', dataApi: true, enabled: false, isSandbox: false, deletedAt: null, popularityScore: 900 },
    { externalId: 'ob-pay-only', name: 'Pay Only', dataApi: false, enabled: true, isSandbox: false, deletedAt: null, popularityScore: 900 },
    { externalId: 'other', name: 'Other bank', dataApi: true, enabled: true, isSandbox: false, deletedAt: null, popularityScore: 0 },
  ],
};

const ACCOUNTS = [
  { accountId: 'acc-cur', name: 'Personal Account', identification: '04000372708403', currency: 'GBP', accountType: 'Personal', accountSubType: 'CurrentAccount', lastBalance: { amount: '812.40', currency: 'GBP', type: 'Credit' } },
  { accountId: 'acc-sav', name: 'Savings Pot', identification: '04000399999999', currency: 'GBP', accountType: 'Personal', accountSubType: 'Savings', lastBalance: { amount: '2000.00', currency: 'GBP', type: 'Credit' } },
];
const TXNS = [
  { externalId: 'tx1', bookingDateTime: '2026-11-28T12:00:00.000Z', amount: '12.50', currency: 'GBP', creditDebit: 'Debit', status: 'Booked', description: 'TESCO STORES 1234', merchantName: 'Tesco' },
  { externalId: 'tx2', bookingDateTime: '2026-11-25T08:00:00.000Z', amount: '2100.00', currency: 'GBP', creditDebit: 'Credit', status: 'Booked', description: 'ACME LTD SALARY', merchantName: null },
  { externalId: 'tx3', bookingDateTime: '2026-11-29T23:30:00.000Z', amount: '9.99', currency: 'GBP', creditDebit: 'Debit', status: 'Pending', description: 'NETFLIX.COM', merchantName: 'Netflix' },
  { externalId: 'tx4', bookingDateTime: '2026-11-27T10:00:00.000Z', amount: '30.00', currency: 'GBP', creditDebit: 'Debit', status: 'Rejected', description: 'DECLINED CARD', merchantName: null },
  { externalId: 'tx5', bookingDateTime: '2026-11-20T10:00:00.000Z', amount: '20.00', currency: 'GBP', creditDebit: 'Debit', status: 'Booked', description: 'To Jay Smith', merchantName: null },
];

interface Call { method: string; path: string; query: URLSearchParams; id: string | null; secret: string | null; body: unknown }

/** A fake Fena. `status` is what the consent says; `consentStatuses` is read one per GET when given (then the last repeats). */
function fakeFena(o: { status?: string; consentStatuses?: string[]; failTxns?: number; failConsent?: number; pages?: number } = {}) {
  const calls: Call[] = [];
  const statuses = [...(o.consentStatuses ?? [])];
  const consentBody = (status: string) => ({ id: CONSENT, status, institution: { externalId: 'ob-monzo', name: 'Monzo' }, accounts: ACCOUNTS, consentExpiresAt: '2027-03-02T10:00:00.000Z' });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input));
    const h = new Headers(init?.headers);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method: init?.method ?? 'GET', path: u.pathname, query: u.searchParams, id: h.get('integration-id'), secret: h.get('secret-key'), body });
    if (u.pathname === '/public/providers/list') return json(PROVIDERS);
    if (h.get('integration-id') !== ID || h.get('secret-key') !== SECRET) return json({ statusCode: 401, message: 'Integration with this id not found' }, 401);
    if (u.pathname === '/open/data-api/consents' && init?.method === 'POST') {
      return json({ created: true, result: { id: CONSENT, status: 'AWAITING_AUTH', authUrl: 'https://bank.example/auth?x=1' } }, 201);
    }
    if (u.pathname === `/open/data-api/consents/${CONSENT}`) {
      if (o.failConsent) return json({ message: 'nope' }, o.failConsent);
      const status = statuses.length > 1 ? statuses.shift()! : statuses[0] ?? o.status ?? 'ACTIVE';
      return json({ data: consentBody(status) });
    }
    if (u.pathname === `/open/data-api/consents/${CONSENT}/refresh-balances`) {
      return json({ data: { ...consentBody('ACTIVE'), accounts: [{ ...ACCOUNTS[0], lastBalance: { amount: '799.00', currency: 'GBP', type: 'Credit' } }, ACCOUNTS[1]] } });
    }
    if (u.pathname === `/open/data-api/consents/${CONSENT}/transactions`) {
      if (o.failTxns) return json({ message: 'bank down', error: 'BankError' }, o.failTxns);
      const page = Number(u.searchParams.get('page') ?? '1');
      const pages = o.pages ?? 1;
      const docs = u.searchParams.get('accountId') === 'acc-cur' ? (page === 1 ? TXNS : [{ ...TXNS[0], externalId: `tx-p${page}` }]) : [];
      return json({ data: { page, docs, hasNextPage: page < pages, readQuota: { used: 1, limit: 4 } } });
    }
    if (u.pathname === `/open/data-api/consents/${CONSENT}/cancel`) return json({ data: consentBody('CANCELLED') });
    return json({ message: 'not found' }, 404);
  }) as typeof fetch;
  return { f, calls };
}

const instant = { sleep: async () => {}, waitMs: 0 };

describe('Fena config and routing', () => {
  it('needs both the terminal id and secret; FENA_PHONES is normalised', () => {
    expect(fenaConfig({ FENA_TERMINAL_ID: ID })).toBeNull();
    expect(fenaConfig({ FENA_TERMINAL_SECRET: SECRET })).toBeNull();
    expect(fenaConfig({ FENA_TERMINAL_ID: ID, FENA_TERMINAL_SECRET: SECRET, FENA_PHONES: '07700 900485, +447700900222' }))
      .toEqual({ terminalId: ID, terminalSecret: SECRET, base: 'https://epos.api.fena.co', phones: ['+447700900485', '+447700900222'] });
  });

  it('only FENA_PHONES numbers go to Fena; everyone else keeps their country\'s provider', () => {
    const env = { FENA_TERMINAL_ID: ID, FENA_TERMINAL_SECRET: SECRET, FENA_PHONES: '+447700900485', BANK_PROVIDER_GB: 'plaid', LUNCHFLOW_PHONES: '+447700900485', LUNCHFLOW_API_KEY: 'k' };
    const providers = createProviders(env);
    expect(providerForUser(providers, { phone: '+447700900485', country: 'GB' }, env).id).toBe('fena');
    expect(providerForUser(providers, { phone: '+447700900999', country: 'GB' }, env).id).toBe('plaid');
    // Keys alone, no FENA_PHONES and the UK not on Fena: nobody is sent to it.
    const quiet = { FENA_TERMINAL_ID: ID, FENA_TERMINAL_SECRET: SECRET, BANK_PROVIDER_GB: 'plaid' };
    expect(providerForUser(createProviders(quiet), { phone: '+447700900485', country: 'GB' }, quiet).id).toBe('plaid');
    // The whole UK on Fena.
    expect(providerFor('GB', { BANK_PROVIDER_GB: 'fena' })).toBe('fena');
  });

  it('a live server refuses BANK_PROVIDER_GB=fena without keys, and Fena for any country but the UK', () => {
    const base = { PUBLIC_BASE_URL: 'https://stash.example' };
    expect(liveConfigProblems({ ...base, BANK_PROVIDER_GB: 'fena' }).some((p) => p.includes('FENA_TERMINAL_ID'))).toBe(true);
    expect(liveConfigProblems({ ...base, BANK_PROVIDER_GB: 'fena', FENA_TERMINAL_ID: ID, FENA_TERMINAL_SECRET: SECRET }).some((p) => p.includes('FENA'))).toBe(false);
    expect(liveConfigProblems({ ...base, BANK_PROVIDER_NG: 'fena', FENA_TERMINAL_ID: ID, FENA_TERMINAL_SECRET: SECRET }).some((p) => p.includes('UK only'))).toBe(true);
    // With a bank provider set up, the sealing key is required (R6-2), as for every other provider.
    expect(liveConfigProblems({ ...base, FENA_TERMINAL_ID: ID, FENA_TERMINAL_SECRET: SECRET }).some((p) => p.includes('32 bytes'))).toBe(true);
  });
});

describe('Fena mapping', () => {
  it('signs money by creditDebit, keeps the local day, and gives pending payments their own id', () => {
    const acc = { id: 'acc-cur', card: false, name: 'Personal Account' };
    expect(mapFenaTxn(TXNS[0]!, acc)).toMatchObject({ id: 'fn_tx1', date: '2026-11-28', amount: -1250, counterparty: 'Tesco', account: 'acc-cur' });
    expect(mapFenaTxn(TXNS[1]!, acc)).toMatchObject({ amount: 210000, type: 'bacs' });
    // 23:30 UTC on 29 Nov is still 29 Nov in London (GMT), but 30 Nov in Lagos.
    expect(mapFenaTxn(TXNS[2]!, acc)).toMatchObject({ id: 'fnp_tx3', date: '2026-11-29', pending: true, amount: -999 });
    expect(mapFenaTxn(TXNS[2]!, acc, [], 'Africa/Lagos').date).toBe('2026-11-30');
    expect(mapFenaTxn(TXNS[4]!, acc)).toMatchObject({ type: 'faster_payment', counterparty: 'Jay Smith', amount: -2000 });
    expect(mapFenaTxn(TXNS[4]!, acc, ['Jay Smith']).type).toBe('transfer_own');
    expect(mapFenaTxn({ ...TXNS[0]!, externalId: null }, acc).id).toBe('fn_acc-cur|2026-11-28|-1250|TESCO STORES 1234');
  });

  it('only booked and pending payments count', () => {
    expect(TXNS.filter(fenaCounts).map((t) => t.externalId)).toEqual(['tx1', 'tx2', 'tx3', 'tx5']);
  });

  it('balances: Debit is owed, a card is never in credit, no number is null', () => {
    expect(fenaBalance({ amount: '812.40', type: 'Credit' }, false).balance).toBe(81240);
    expect(fenaBalance({ amount: '50.00', type: 'Debit' }, false).balance).toBe(-5000);
    expect(fenaBalance({ amount: '120.00', type: 'Debit' }, true).balance).toBe(-12000);
    expect(fenaBalance({ amount: '120.00', type: 'InterimAvailable' }, true).balance).toBe(-12000);
    expect(fenaBalance({ amount: '-3.10', type: 'InterimAvailable' }, false).balance).toBe(-310);
    expect(fenaBalance({ amount: null }, false).balance).toBeNull();
    expect(fenaBalance(null, false).balance).toBeNull();
  });

  it('account kinds and own details', () => {
    expect(fenaIsCard({ accountSubType: 'CreditCard' })).toBe(true);
    expect(fenaIsUsed({ accountSubType: 'Savings' })).toBe(false);
    expect(fenaIsUsed({ accountSubType: 'CurrentAccount' })).toBe(true);
    expect(fenaIsUsed({ accountSubType: null, name: 'Easy Saver' })).toBe(false);
    expect(fenaOwnDetails('04000372708403')).toEqual({ sortCode: '040003', accountNumber: '72708403' });
    expect(fenaOwnDetails('72708403')).toBeUndefined();
  });

  it('an account named after its holder reads as an account, never as their name', () => {
    expect(fenaHolderNamed('Muhammad Tukur Musa Usman')).toBe(true);
    expect(fenaHolderNamed("Jane O'Neil")).toBe(true);
    expect(fenaHolderNamed('Personal Account')).toBe(false);
    expect(fenaHolderNamed('Bills Pot')).toBe(false);
    expect(fenaHolderNamed('Current Account')).toBe(false);
    expect(fenaHolderNamed('Ammad')).toBe(false); // one word: the old first-name rule in bank/balances.ts handles it
    expect(fenaHolderNamed('Reward Current Account 1234')).toBe(false);
    expect(fenaHolderNamed(null)).toBe(false);
  });

  it('the bank list: AIS banks that are switched on, most used first, no catch-all', () => {
    expect(fenaBanksFrom(PROVIDERS).map((b) => b.id)).toEqual(['ob-barclays-personal', 'ob-monzo', 'ob-natwest', 'ob-starling', 'ob-coutts']);
    expect(fenaBanksFrom({})).toEqual([]);
  });

  it('the consent reference is short and never the link token', () => {
    const r = fenaReference('secret-link-token-abc');
    expect(r.length).toBeLessThanOrEqual(50);
    expect(r).not.toContain('secret-link-token');
  });
});

describe('Fena provider (fake Fena)', () => {
  it('start: creates a FULL_ACCESS consent back to the link page, with our key, and keeps the consent id', async () => {
    const { f, calls } = fakeFena();
    const p = createFena(CFG, f, instant);
    await expect(p.start({ token: 't1', callbackUrl: 'https://stash.test/link/t1/back', userId: 'u', name: 'A', country: 'GB' })).rejects.toBeInstanceOf(LinkError);
    const s = await p.start({ token: 't1', callbackUrl: 'https://stash.test/link/t1/back', userId: 'u', name: 'A', country: 'GB', bank: 'ob-monzo', phone: '+447700900485', email: 'a@b.c' });
    expect(s).toEqual({ url: 'https://bank.example/auth?x=1', meta: { consentId: CONSENT, bank: 'ob-monzo' } });
    const post = calls.find((c) => c.method === 'POST')!;
    expect(post.path).toBe('/open/data-api/consents');
    expect(post.id).toBe(ID);
    expect(post.secret).toBe(SECRET);
    expect(post.body).toEqual({ providerExternalId: 'ob-monzo', scopeMode: 'FULL_ACCESS', redirectUrl: 'https://stash.test/link/t1/back?via=fena', reference: fenaReference('t1') });
    // Nothing about the person (phone, email, name) is sent to Fena.
    expect(JSON.stringify(post.body)).not.toMatch(/447700900485|a@b\.c/);
  });

  it('finish: waits for ACTIVE, then accounts, fresh balances and 89 days of the spending accounts\' payments', async () => {
    const { f, calls } = fakeFena({ consentStatuses: ['AWAITING_AUTH', 'AWAITING_AUTH', 'ACTIVE'] });
    const p = createFena(CFG, f, { sleep: async () => {}, waitMs: 60_000, now: () => new Date('2026-11-30T12:00:00Z') });
    const linked = await p.finish({ token: 't1', callbackUrl: '', query: {}, meta: { consentId: CONSENT } });
    expect(calls.filter((c) => c.path === `/open/data-api/consents/${CONSENT}`)).toHaveLength(3);
    expect(linked).toMatchObject({ provider: 'fena', institution: 'Monzo', credential: CONSENT, consentExpiresAt: '2027-03-02T10:00:00.000Z' });
    expect(linked.accounts).toEqual([
      { id: 'acc-cur', name: 'Personal Account', type: 'TRANSACTION', currency: 'GBP', balance: 79900, used: true, own: { sortCode: '040003', accountNumber: '72708403' } },
      { id: 'acc-sav', name: 'Savings Pot', type: 'SAVINGS', currency: 'GBP', balance: 200000, used: false, own: { sortCode: '040003', accountNumber: '99999999' } },
    ]);
    expect(linked.txns.map((t) => t.id)).toEqual(['fn_tx1', 'fn_tx2', 'fnp_tx3', 'fn_tx5']);
    const txnCalls = calls.filter((c) => c.path.endsWith('/transactions'));
    expect(txnCalls).toHaveLength(1); // savings are not read
    expect(txnCalls[0]!.query.get('from')).toBe('2026-09-02');
    expect(txnCalls[0]!.query.get('to')).toBe('2026-11-30');
    expect(JSON.stringify(linked)).not.toContain(SECRET);
  });

  it('finish: a no at the bank, an ended consent, a consent never ACTIVE in time, no consent id', async () => {
    const no = createFena(CFG, fakeFena({ status: 'REJECTED' }).f, instant);
    await expect(no.finish({ token: 't', callbackUrl: '', query: {}, meta: { consentId: CONSENT } })).rejects.toThrow(/said no/);
    const failed = createFena(CFG, fakeFena({ status: 'FAILED' }).f, instant);
    await expect(failed.finish({ token: 't', callbackUrl: '', query: {}, meta: { consentId: CONSENT } })).rejects.toThrow(/didn't finish/);
    const slow = createFena(CFG, fakeFena({ status: 'AWAITING_AUTH' }).f, instant);
    await expect(slow.finish({ token: 't', callbackUrl: '', query: {}, meta: { consentId: CONSENT } })).rejects.toThrow(/hasn't confirmed/);
    await expect(slow.finish({ token: 't', callbackUrl: '', query: {} })).rejects.toThrow(/never opened/);
  });

  it('sync: reads every page, balances when asked, and passes the consent end on', async () => {
    const { f, calls } = fakeFena({ pages: 3 });
    const p = createFena(CFG, f, instant);
    const r = await p.sync({
      credential: CONSENT, ownNames: [], from: '2026-11-01', to: '2026-11-30', tz: 'Europe/London', balances: true,
      accounts: [{ id: 'acc-cur', type: 'TRANSACTION', name: 'Personal Account' }, { id: 'acc-sav', type: 'SAVINGS', name: 'Savings Pot' }],
    });
    expect(r.txns.map((t) => t.id)).toEqual(['fn_tx1', 'fn_tx2', 'fnp_tx3', 'fn_tx5', 'fn_tx-p2', 'fn_tx-p3']);
    expect(calls.filter((c) => c.path.endsWith('/transactions')).map((c) => c.query.get('page'))).toEqual(['1', '2', '3']);
    expect(r.balances).toEqual([{ id: 'acc-cur', balance: 79900, currency: 'GBP' }, { id: 'acc-sav', balance: 200000, currency: 'GBP' }]);
    expect(r.consentExpiresAt).toBe('2027-03-02T10:00:00.000Z');
    expect(r.pendingComplete).toBe(true);
  });

  it('sync: an ended consent means link again; a bank or key problem never does', async () => {
    const ended = createFena(CFG, fakeFena({ status: 'EXPIRED' }).f, instant);
    const input = { credential: CONSENT, ownNames: [], from: '2026-11-01', to: '2026-11-30', tz: 'Europe/London', accounts: [{ id: 'acc-cur', type: 'TRANSACTION', name: 'x' }] };
    await expect(ended.sync(input)).rejects.toBeInstanceOf(ConsentError);
    const gone = createFena(CFG, fakeFena({ failConsent: 404 }).f, instant);
    await expect(gone.sync(input)).rejects.toBeInstanceOf(ConsentError);
    // Our key refused (401) is OUR problem: try later, never "link again".
    const badKey = createFena({ ...CFG, terminalSecret: 'wrong' }, fakeFena().f, instant);
    await expect(badKey.sync(input)).rejects.toBeInstanceOf(SyncError);
    // One account failing is noted, not fatal.
    const down = await createFena(CFG, fakeFena({ failTxns: 502 }).f, instant).sync(input);
    expect(down).toMatchObject({ txns: [], pendingComplete: false, failedAccounts: [502], failedCodes: ['BankError'] });
  });

  it('revoke cancels the consent at Fena', async () => {
    const { f, calls } = fakeFena();
    await createFena(CFG, f, instant).revoke!(CONSENT);
    expect(calls.at(-1)).toMatchObject({ method: 'POST', path: `/open/data-api/consents/${CONSENT}/cancel` });
  });

  it('the bank list is read once and kept', async () => {
    const { f, calls } = fakeFena();
    const p = createFena(CFG, f, instant);
    expect((await p.banks()).length).toBe(5);
    await p.banks();
    expect(calls.filter((c) => c.path === '/public/providers/list')).toHaveLength(1);
  });

  it('the webhook body gives only a consent id', () => {
    expect(fenaWebhookConsentId({ eventName: 'consent-authorized', id: CONSENT, status: 'ACTIVE' })).toBe(CONSENT);
    expect(fenaWebhookConsentId({ id: '../../x' })).toBeNull();
    expect(fenaWebhookConsentId(null)).toBeNull();
  });
});

describe('Fena through the link pages', () => {
  const OWNER = '+447700900485';
  async function boot(fetchImpl: typeof fetch) {
    const env = { ...ADMIN_ENV, FENA_TERMINAL_ID: ID, FENA_TERMINAL_SECRET: SECRET, FENA_API_BASE: 'https://fena.test', FENA_PHONES: OWNER };
    const store = createStore();
    const clock = createClock('2026-11-30T12:00:00Z');
    const providers = createProviders(env, fetchImpl, () => clock.now());
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: 'https://stash.test', bank: { providers, vault: createVault({ VITEST: '1' }) } };
    const pending: Promise<void>[] = [];
    const app: FastifyInstance = asAdmin(fastify());
    await app.register(formbody);
    registerLinkRoutes(app, { deps, providers, env, baseUrl: 'https://stash.test', onBackground: (p) => { pending.push(p); } });
    return { store, deps, app, pending };
  }

  it('lists the banks, sends the picked bank to Fena, and lands the bank on the way back', async () => {
    const { f, calls } = fakeFena();
    const { store, deps, app, pending } = await boot(f);
    const { userId } = await onboardUser(deps, { name: 'Ammad', phone: OWNER, personaId: 'bank', consent: true, email: 'owner@example.com' });
    const token = store.require(userId).onboarding!.linkToken;

    const list = await app.inject({ method: 'GET', url: `/link/${token}` });
    expect(list.statusCode).toBe(200);
    expect(list.body).toContain('Pick your');
    expect(list.body).toContain(`/link/${token}?bank=ob-monzo`);
    expect(list.body).toContain('More banks'); // Coutts sits under the fold
    expect(calls.some((c) => c.path === '/open/data-api/consents')).toBe(false); // nothing made at Fena until a bank is picked

    // Owner, 3 Dec 2026: a search box (a plain GET form, no script) filters the list on the server.
    expect(list.body).toContain(`<form class="find" method="get" action="/link/${token}" role="search">`);
    expect(list.body).not.toMatch(/<script/i);
    const found = await app.inject({ method: 'GET', url: `/link/${token}?q=${encodeURIComponent('coutts')}` });
    expect(found.statusCode).toBe(200);
    expect(found.body).toContain(`/link/${token}?bank=ob-coutts`); // under the fold before, found straight away now
    expect(found.body).not.toContain('?bank=ob-monzo');
    expect(found.body).not.toContain('?bank=ob-pay-only'); // only Fena's data banks are ever searched
    expect(found.body).toContain('See all banks');
    const none = await app.inject({ method: 'GET', url: `/link/${token}?q=${encodeURIComponent('<b>zz</b>')}` });
    expect(none.body).toContain('No bank matches');
    expect(none.body).not.toContain('<b>zz</b>'); // printed escaped
    expect(calls.some((c) => c.path === '/open/data-api/consents')).toBe(false); // searching never starts a link

    // A bank that is not on Fena's list is never sent on: the list again.
    const odd = await app.inject({ method: 'GET', url: `/link/${token}?bank=ob-evil` });
    expect(odd.statusCode).toBe(200);
    expect(odd.body).toContain('Pick your');

    const go = await app.inject({ method: 'GET', url: `/link/${token}?bank=ob-monzo` });
    expect(go.statusCode).toBe(302);
    expect(go.headers.location).toBe('https://bank.example/auth?x=1');
    expect(store.require(userId).onboarding!.linkMeta).toEqual({ consentId: CONSENT, bank: 'ob-monzo' });
    expect(calls.find((c) => c.path === '/open/data-api/consents')!.body).toMatchObject({ redirectUrl: `https://stash.test/link/${token}/back?via=fena` });

    // Fena may add query words of its own (a `state` of its own among them): the link still lands.
    const back = await app.inject({ method: 'GET', url: `/link/${token}/back?via=fena&state=fena-own-state&consentId=${CONSENT}` });
    expect(back.body).toContain('Bank linked');
    await Promise.all(pending);
    const state = store.require(userId);
    expect(state.bank?.provider).toBe('fena');
    expect(state.txns.some((t) => t.id === 'fn_tx1')).toBe(true);
    expect(state.txns.some((t) => t.id === 'fn_tx4')).toBe(false); // the rejected one never lands
  });

  it('someone not on FENA_PHONES never sees the bank list', async () => {
    const { f } = fakeFena();
    const { store, deps, app } = await boot(f);
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
    const token = store.require(userId).onboarding!.linkToken;
    const r = await app.inject({ method: 'GET', url: `/link/${token}` });
    expect(r.body).not.toContain('Pick your');
  });
});

describe('Fena account names in the balance answer', () => {
  it('a Fena account named after its holder shows as "Current account"; a real nickname and other providers are untouched', async () => {
    const { balancesOf } = await import('../src/bank/balances');
    const rec = (provider: 'fena' | 'plaid', name: string) => ({
      provider, institution: 'Monzo', currency: 'GBP', linkedAt: '2026-12-02T23:09:00Z', balanceAt: '2026-12-02T23:09:00Z',
      accounts: [{ id: 'a', type: 'TRANSACTION', name, balance: -669, currency: 'GBP', used: true }],
    });
    const state = (r: ReturnType<typeof rec>) => ({ profile: { userId: 'u1', name: 'Ammad', phone: '+447700900485', currency: 'GBP', country: 'GB' }, txns: [], goals: [], questions: [], outbox: [], bank: r }) as unknown as import('../src/types').UserState;
    expect(balancesOf(state(rec('fena', 'Muhammad Tukur Musa Usman'))).rows[0]!.account).toBe('Current account');
    expect(balancesOf(state(rec('fena', 'Bills Pot'))).rows[0]!.account).toBe('Bills Pot');
    expect(balancesOf(state(rec('plaid', 'Jane Smith'))).rows[0]!.account).toBe('Jane Smith');
  });
});
