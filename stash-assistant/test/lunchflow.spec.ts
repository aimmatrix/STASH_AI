import { describe, expect, it } from 'vitest';
import { createLunchFlow, lunchFlowBalance, lunchFlowConfig, mapLunchFlowTxn, LUNCHFLOW_CREDENTIAL } from '../src/bank/lunchflow';
import { liveConfigProblems } from '../src/server/liveGuard';
import { providerFor } from '../src/bank/countries';
import { ConsentError } from '../src/bank/types';

const KEY = 'test-key-not-real';

function fakeFetch(routes: Record<string, unknown>, calls: { url: string; method: string; key: string | null }[] = [], status = 200): typeof fetch {
  return (async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    const h = new Headers(init?.headers);
    calls.push({ url: u, method: init?.method ?? 'GET', key: h.get('x-api-key') });
    const path = u.replace('https://www.lunchflow.app/api/v1', '').replace(/\?.*$/, '');
    const body = routes[path];
    if (status !== 200) return new Response(JSON.stringify({ error: 'nope' }), { status });
    if (body === undefined) return new Response('{}', { status: 404 });
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
}

const ROUTES = {
  '/accounts': { accounts: [
    { id: 11, name: 'Chase Current Account', institution_name: 'Chase', currency: 'GBP' },
    { id: 12, name: 'Chase Saver', institution_name: 'Chase', currency: 'GBP' },
  ] },
  '/accounts/11/balance': { balance: { amount: 1234.56, currency: 'GBP' } },
  '/accounts/12/balance': { balance: { amount: 500, currency: 'GBP' } },
  '/accounts/11/transactions': { transactions: [
    { id: 'tx1', accountId: 11, amount: -12.5, currency: 'GBP', date: '2026-11-28', merchant: 'Tesco', description: 'TESCO STORES 1234', isPending: false },
    { id: 'tx2', accountId: 11, amount: 2100, currency: 'GBP', date: '2026-11-25', merchant: null, description: 'ACME LTD SALARY', isPending: false },
    { id: 'tx3', accountId: 11, amount: -9.99, currency: 'GBP', date: '2026-11-29', merchant: 'Netflix', description: 'NETFLIX.COM', isPending: true },
    { id: 'tx4', accountId: 11, amount: -45, currency: 'GBP', date: '2026-11-20', merchant: null, description: 'BRITISH GAS DIRECT DEBIT', isPending: false },
  ], total: 4 },
  '/accounts/12/transactions': { transactions: [], total: 0 },
};

describe('Lunch Flow (owner test provider)', () => {
  it('is never configured without SIMULATOR=1', () => {
    expect(lunchFlowConfig({ LUNCHFLOW_API_KEY: KEY })).toBeNull();
    expect(lunchFlowConfig({ LUNCHFLOW_API_KEY: KEY, SIMULATOR: '1' })).toEqual({ apiKey: KEY, phones: [] });
    expect(lunchFlowConfig({ SIMULATOR: '1' })).toBeNull();
  });

  it('a live server refuses to start with a country sent to Lunch Flow', () => {
    const problems = liveConfigProblems({ BANK_PROVIDER_GB: 'lunchflow', LUNCHFLOW_API_KEY: KEY });
    expect(problems.some((p) => p.includes('lunchflow'))).toBe(true);
    expect(providerFor('GB', { BANK_PROVIDER_GB: 'lunchflow' })).toBe('lunchflow');
  });

  it('links: accounts, balances, transactions; GET only, key in the header, no key in the credential', async () => {
    const calls: { url: string; method: string; key: string | null }[] = [];
    const p = createLunchFlow({ apiKey: KEY, phones: [] }, fakeFetch(ROUTES, calls));
    const start = await p.start({ token: 't', callbackUrl: 'https://stash.test/link/back/t', userId: 'u', name: 'A', country: 'GB' });
    expect(start.url).toBe('https://stash.test/link/back/t?lunchflow=1');
    const linked = await p.finish({ token: 't', callbackUrl: '', query: {} });
    expect(linked.provider).toBe('lunchflow');
    expect(linked.institution).toBe('Chase');
    expect(linked.credential).toBe(LUNCHFLOW_CREDENTIAL);
    expect(JSON.stringify(linked)).not.toContain(KEY);
    expect(linked.accounts.map((a) => [a.name, a.type, a.balance, a.used])).toEqual([
      ['Chase Current Account', 'TRANSACTION', 123456, true],
      ['Chase Saver', 'SAVINGS', 50000, false],
    ]);
    const byId = Object.fromEntries(linked.txns.map((t) => [t.id, t]));
    expect(byId.lf_tx1).toMatchObject({ amount: -1250, type: 'card', counterparty: 'Tesco', date: '2026-11-28', account: '11' });
    expect(byId.lf_tx2).toMatchObject({ amount: 210000, type: 'bacs' });
    expect(byId.lfp_tx3).toMatchObject({ amount: -999, pending: true });
    expect(byId.lf_tx4).toMatchObject({ amount: -4500, type: 'direct_debit' });
    expect(calls.every((c) => c.method === 'GET' && c.key === KEY)).toBe(true);
    // The saver is not spending: its transactions are never read.
    expect(calls.some((c) => c.url.includes('/accounts/12/transactions'))).toBe(false);
  });

  it('syncs only the asked days, with balances', async () => {
    const p = createLunchFlow({ apiKey: KEY, phones: [] }, fakeFetch(ROUTES));
    const r = await p.sync({ credential: LUNCHFLOW_CREDENTIAL, accounts: [{ id: '11', type: 'TRANSACTION', name: 'Chase Current Account' }], ownNames: [], from: '2026-11-26', to: '2026-11-30', tz: 'Europe/London', balances: true });
    expect(r.txns.map((t) => t.id).sort()).toEqual(['lf_tx1', 'lfp_tx3']);
    expect(r.balances).toEqual([{ id: '11', balance: 123456, currency: 'GBP' }]);
  });

  it('a key Lunch Flow refuses ends the link like an ended consent', async () => {
    const p = createLunchFlow({ apiKey: KEY, phones: [] }, fakeFetch(ROUTES, [], 401));
    await expect(p.sync({ credential: LUNCHFLOW_CREDENTIAL, accounts: [{ id: '11', type: 'TRANSACTION', name: 'x' }], ownNames: [], from: '2026-11-01', to: '2026-11-30', tz: 'Europe/London' })).rejects.toBeInstanceOf(ConsentError);
  });

  it('reads a card balance as owed and a person credit as a transfer', () => {
    expect(lunchFlowBalance({ balance: { amount: 80, currency: 'GBP' } }, true).balance).toBe(-8000);
    expect(lunchFlowBalance({ amount: '-3.2' }, false).balance).toBe(-320);
    expect(lunchFlowBalance({}, false).balance).toBeNull();
    const t = mapLunchFlowTxn({ id: 'p1', amount: 20, date: '2026-11-28', description: 'JOHN SMITH', merchant: null }, { id: '11', card: false });
    expect(t.type).toBe('faster_payment');
  });
});

describe('Lunch Flow: Chase transfers', () => {
  it('reads "To <name>" with merchant Chase as a payment to that person, not card spending', () => {
    const out = mapLunchFlowTxn({ id: 'c1', amount: -50, date: '2026-11-20', merchant: 'Chase', description: 'To Junaid Dikko' }, { id: '11', card: false });
    expect(out).toMatchObject({ type: 'faster_payment', counterparty: 'Junaid Dikko', amount: -5000 });
    const inn = mapLunchFlowTxn({ id: 'c2', amount: 400, date: '2026-11-20', merchant: 'Part P Money', description: 'From Abba Usman' }, { id: '11', card: false });
    expect(inn).toMatchObject({ type: 'faster_payment', counterparty: 'Abba Usman', amount: 40000 });
    const own = mapLunchFlowTxn({ id: 'c3', amount: -20, date: '2026-11-20', merchant: 'Chase', description: 'To Ammad Saver' }, { id: '11', card: false }, ['Ammad Saver']);
    expect(own.type).toBe('transfer_own');
    expect(mapLunchFlowTxn({ id: 'c4', amount: -9, date: '2026-11-20', merchant: 'Tesco', description: 'Tesco' }, { id: '11', card: false }).counterparty).toBe('Tesco');
  });
});

describe('Lunch Flow on a live server: the owner only', () => {
  const OWNER = '+447700900485';
  const env = { LUNCHFLOW_API_KEY: KEY, LUNCHFLOW_PHONES: `${OWNER}, +447700900222` };
  it('a key alone does nothing; with LUNCHFLOW_PHONES only those numbers are routed to it', async () => {
    const { createProviders, providerForUser } = await import('../src/bank');
    expect(lunchFlowConfig({ LUNCHFLOW_API_KEY: KEY })).toBeNull();
    const providers = createProviders({ ...env, BANK_PROVIDER_GB: 'plaid' });
    expect(providers.lunchflow.configured).toBe(true);
    expect(providerForUser(providers, { phone: OWNER, country: 'GB' }, env).id).toBe('lunchflow');
    expect(providerForUser(providers, { phone: '+447700900999', country: 'GB' }, { ...env, BANK_PROVIDER_GB: 'plaid' }).id).toBe('plaid');
    // Unset: exactly the country's provider.
    expect(providerForUser(providers, { phone: OWNER, country: 'GB' }, { BANK_PROVIDER_GB: 'plaid' }).id).toBe('plaid');
    // The server still starts (no country is sent to Lunch Flow).
    expect(liveConfigProblems({ ...env }).some((p) => p.includes('lunchflow'))).toBe(false);
  });
  it('start() refuses any other number', async () => {
    const p = createLunchFlow(lunchFlowConfig(env), fakeFetch(ROUTES));
    await expect(p.start({ token: 't', callbackUrl: 'https://x/link/t/back', userId: 'u', name: 'A', country: 'GB', phone: '+447700900999' })).rejects.toThrow(/not switched on/);
    await expect(p.start({ token: 't', callbackUrl: 'https://x/link/t/back', userId: 'u', name: 'A', country: 'GB' })).rejects.toThrow(/not switched on/);
    expect((await p.start({ token: 't', callbackUrl: 'https://x/link/t/back', userId: 'u', name: 'A', country: 'GB', phone: OWNER })).url).toContain('lunchflow=1');
  });
});
