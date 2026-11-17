// Security run S1.3: the server refuses to start when SIMULATOR=1 (the control panel, which can read and change anyone) sits beside a
// live setting. Sandbox settings start as before; without SIMULATOR=1 nothing here applies. The refusal names settings, never values.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { liveSettings, simulatorLiveProblem } from '../src/server/liveGuard';

const SIM = { SIMULATOR: '1', ADMIN_SECRET: 'a-long-enough-admin-secret-0001' };

describe('S1.3 SIMULATOR=1 beside a live setting refuses to start', () => {
  const LIVE: [string, Record<string, string>][] = [
    ['Plaid production', { PLAID_ENV: 'production' }],
    ['Plaid production, any case and spaces', { PLAID_ENV: ' Production ' }],
    ['Plaid, unknown value (treated as live)', { PLAID_ENV: 'development' }],
    ['Stripe sk_live_', { STRIPE_SECRET_KEY: 'sk_live_51AbCdEfGhIjKlMn' }],
    ['Stripe rk_live_', { STRIPE_SECRET_KEY: 'rk_live_51AbCdEfGhIjKlMn' }],
    ['Stripe, unknown key shape (treated as live)', { STRIPE_SECRET_KEY: 'pk_whatever_123' }],
    ['TrueLayer live', { TRUELAYER_ENV: 'live' }],
    ['TrueLayer, unknown value (treated as live)', { TRUELAYER_ENV: 'LIVE' }],
    ['Mono live key', { MONO_SECRET_KEY: 'live_sk_abcdef123456' }],
    ['Mono, unknown key shape (treated as live)', { MONO_SECRET_KEY: 'sk_abcdef123456' }],
  ];

  for (const [name, env] of LIVE) {
    it(`${name}: refuses with one plain line naming the setting, never its value`, () => {
      const problem = simulatorLiveProblem({ ...SIM, ...env });
      expect(problem).toMatch(/will not start/);
      expect(problem!.split('\n')).toHaveLength(1);
      for (const [k, v] of Object.entries(env)) {
        expect(problem).toContain(k);
        if (/KEY/.test(k)) expect(problem).not.toContain(v.trim()); // a key's value is never echoed
      }
      expect(problem).not.toContain(SIM.ADMIN_SECRET);
    });

    it(`${name}: without SIMULATOR=1 the server starts as before`, () => {
      for (const sim of [undefined, '', '0', 'true', ' 1']) expect(simulatorLiveProblem({ ...env, SIMULATOR: sim }), String(sim)).toBeNull();
    });
  }

  it('several live settings are all named', () => {
    const problem = simulatorLiveProblem({ ...SIM, PLAID_ENV: 'production', STRIPE_SECRET_KEY: 'sk_live_x', TRUELAYER_ENV: 'live', MONO_SECRET_KEY: 'live_x' });
    expect(liveSettings({ PLAID_ENV: 'production', STRIPE_SECRET_KEY: 'sk_live_x', TRUELAYER_ENV: 'live', MONO_SECRET_KEY: 'live_x' }))
      .toEqual(['PLAID_ENV', 'STRIPE_SECRET_KEY', 'TRUELAYER_ENV', 'MONO_SECRET_KEY']);
    for (const k of ['PLAID_ENV', 'STRIPE_SECRET_KEY', 'TRUELAYER_ENV', 'MONO_SECRET_KEY']) expect(problem).toContain(k);
  });
});

describe('S1.3 sandbox settings start as before', () => {
  it('every sandbox or test value, or nothing set, starts with SIMULATOR=1', () => {
    for (const env of [
      {},
      { PLAID_ENV: 'sandbox' }, { PLAID_ENV: ' Sandbox ' }, { PLAID_ENV: '' },
      { STRIPE_SECRET_KEY: 'sk_test_51AbC' }, { STRIPE_SECRET_KEY: 'rk_test_51AbC' }, { STRIPE_SECRET_KEY: '' },
      { TRUELAYER_ENV: 'sandbox' }, { TRUELAYER_ENV: '' },
      { MONO_SECRET_KEY: 'test_sk_x' }, { MONO_SECRET_KEY: '' },
    ]) expect(simulatorLiveProblem({ ...SIM, ...env }), JSON.stringify(env)).toBeNull();
  });

  it("the demo's current settings (Plaid sandbox, SIMULATOR=1, splits and the run's switches on) still start", () => {
    expect(simulatorLiveProblem({
      ...SIM, BANK_PROVIDER_GB: 'plaid', PLAID_ENV: 'sandbox', PLAID_CLIENT_ID: 'client', PLAID_SECRET: 'secret', PLAID_SANDBOX_TOOLS: '1',
      SPLIT_ENABLED: '1', MEDIA_ENABLED: '1', MULTI_BANK_ENABLED: '1', TRUELAYER_CLIENT_ID: 'sandbox-x', TRUELAYER_CLIENT_SECRET: 's',
      TRUELAYER_REDIRECT_URI: 'https://example.test/callback', STRIPE_SECRET_KEY: 'sk_test_x', MONO_SECRET_KEY: 'test_sk_x',
    })).toBeNull();
  });
});

describe('S1.3 the entry point runs the check before anything opens', () => {
  it('server/index.ts calls simulatorLiveProblem and exits before the store is created', () => {
    const src = readFileSync(join(__dirname, '..', 'src', 'server', 'index.ts'), 'utf8');
    const check = src.indexOf('simulatorLiveProblem(env)');
    expect(check).toBeGreaterThan(0);
    expect(src.slice(check, check + 200)).toMatch(/process\.exit\(1\)/);
    expect(check).toBeLessThan(src.indexOf('createSqliteStore('));
  });
});
