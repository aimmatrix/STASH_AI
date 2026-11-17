// "sandbox transfers" (brain/sandboxTransfers.ts): Plaid sandbox only, PLAID_SANDBOX_TOOLS=1 only. Plaid is a fake fetch here.
import { describe, expect, it } from 'vitest';
import { sandboxPayments, sandboxToolsOn, sandboxTransfersTurn } from '../src/brain/sandboxTransfers';
import { createVault, KEY_ENV } from '../src/bank/vault';
import { createClock } from '../src/clock';
import { createStore } from '../src/store/store';
import type { Deps, UserState } from '../src/types';
import { TEST_KEY } from './support/fakeBank';

const KEYS = { PLAID_CLIENT_ID: 'id', PLAID_SECRET: 'secret-xyz', PLAID_SANDBOX_TOOLS: '1' };

function setup(bank?: Partial<NonNullable<UserState['bank']>>, answer: (path: string) => Response = () => new Response('{}', { status: 200 })) {
  const vault = createVault({ [KEY_ENV]: TEST_KEY });
  const clock = createClock('2026-11-16T12:00:00Z');
  const logs: string[] = [];
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const deps = { store: createStore(), clock, log: (l: string) => { logs.push(l); }, bank: { providers: {} as never, vault } } as unknown as Deps;
  const state = { profile: { userId: 'u1', phone: '+447700900123', name: 'Sam' }, txns: [] } as unknown as UserState;
  if (bank) state.bank = { provider: 'plaid', credential: vault.seal('access-sandbox-1', 'u1'), accounts: [{ id: 'a', type: 'TRANSACTION', name: 'Checking' }], ownNames: ['Checking', 'Plaid Saving'], status: 'ok', institution: 'Royal Bank of Plaid', ...bank } as never;
  const f = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(url)).pathname;
    calls.push({ path, body: JSON.parse(String(init?.body ?? '{}')) });
    return answer(path);
  }) as typeof fetch;
  const said: string[] = [];
  const opts = { deps, userId: 'u1', now: clock.now(), say: async (t: string) => { said.push(t); }, env: KEYS, fetch: f, onBackground: () => {} };
  return { state, opts, calls, said, logs };
}

describe('sandbox transfers', () => {
  it('off unless PLAID_SANDBOX_TOOLS=1 with Plaid keys, and never against production', async () => {
    expect(sandboxToolsOn({ ...KEYS, PLAID_SANDBOX_TOOLS: '' })).toBe(false);
    expect(sandboxToolsOn({ ...KEYS, PLAID_ENV: 'production' })).toBe(false);
    expect(sandboxToolsOn({ PLAID_SANDBOX_TOOLS: '1' })).toBe(false);
    expect(sandboxToolsOn(KEYS)).toBe(true);
    const w = setup({});
    expect(await sandboxTransfersTurn(w.state, 'sandbox transfers', { ...w.opts, env: { ...KEYS, PLAID_ENV: 'production' } })).toBe(false);
    expect(w.calls).toHaveLength(0);
  });

  it('only the exact ask is taken', async () => {
    const w = setup({});
    expect(await sandboxTransfersTurn(w.state, 'I made some transfers today', w.opts)).toBe(false);
    expect(w.calls).toHaveLength(0);
  });

  it('adds the six payments to the Plaid bank with its access token, refreshes, and says what was added', async () => {
    const w = setup({});
    expect(await sandboxTransfersTurn(w.state, 'Sandbox transfers', w.opts)).toBe(true);
    expect(w.calls.map((c) => c.path)).toEqual(['/sandbox/transactions/create', '/transactions/refresh']);
    expect(w.calls[0].body.access_token).toBe('access-sandbox-1');
    const rows = w.calls[0].body.transactions as { description: string; date_posted: string }[];
    expect(rows.map((r) => r.description)).toContain('TRANSFER TO Plaid Saving');
    expect(rows.every((r) => r.date_posted === '2026-11-16')).toBe(true);
    expect(w.said[0]).toMatch(/^Added 6 test payments dated today to Royal Bank of Plaid/);
  });

  it('no Plaid bank, or Plaid refuses (not the dynamic user): one plain line, no token or secret logged', async () => {
    const none = setup();
    expect(await sandboxTransfersTurn(none.state, 'sandbox transfers', none.opts)).toBe(true);
    expect(none.said[0]).toMatch(/no Plaid test bank linked/);
    const w = setup({}, () => new Response(JSON.stringify({ error_type: 'INVALID_REQUEST', error_code: 'INVALID_FIELD' }), { status: 400 }));
    await sandboxTransfersTurn(w.state, 'sandbox transfers', w.opts);
    expect(w.said[0]).toMatch(/user_transactions_dynamic/);
    expect(w.logs.join('\n')).not.toMatch(/access-sandbox-1|secret-xyz/);
  });

  it('the six payments: own account out and back, to and from a person, an unlinked own top-up, one card buy', () => {
    const rows = sandboxPayments('2026-11-16', 'Savings');
    expect(rows.map((r) => r.amount)).toEqual([50, -50, 25, -30, 40, 12.5]);
  });
  it('open item C1: with an own mask, a seventh: £15 to an 8-digit number ending with it, read as their own move', () => {
    const rows = sandboxPayments('2026-11-16', 'Savings', '1111');
    expect(rows).toHaveLength(7);
    expect(rows[6]).toMatchObject({ amount: 15, description: 'FASTER PAYMENT TO 87651111' });
    expect(sandboxPayments('2026-11-16', 'Savings', '042').at(-1)?.description).toBe('FASTER PAYMENT TO 87650042');
  });
});
