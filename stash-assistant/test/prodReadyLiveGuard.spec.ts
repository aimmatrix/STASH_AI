// Production readiness (23 Nov 2026): reviews R6-8, R6-2, R3-5, R6-17, R6-9 (warn only), R3-14 and R8-8. A live server (SIMULATOR is
// not 1) refuses unsafe settings with one line naming them (never a value); the demo's settings still start.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { configuredModels } from '../src/brain/llm';
import { unpricedModels } from '../src/brain/modelPrices';
import { bankStateFrom, credentialDropped } from '../src/bank/state';
import { createVault } from '../src/bank/vault';
import type { LinkedBank } from '../src/bank/types';
import { liveConfigProblem, liveConfigProblems, liveConfigWarnings, plaidInUse, simulatorPlainStoreProblem } from '../src/server/liveGuard';

const KEY = 'ab'.repeat(32);
/** The live demo on Railway as the docs and notes describe it (values made up): no SIMULATOR, Plaid sandbox for the UK, TrueLayer
 * sandbox keys still set, Gemini chosen explicitly beside an unused xAI key, the four privacy switches the owner turned on. */
const DEMO: Record<string, string> = {
  PUBLIC_BASE_URL: 'https://stashai-production.up.railway.app', STORE_KEY: KEY, BANK_TOKEN_KEY: 'cd'.repeat(32), HEALTH_SECRET: 'f'.repeat(48),
  BANK_PROVIDER_GB: 'plaid', PLAID_CLIENT_ID: 'client', PLAID_SECRET: 'secret-plaid', PLAID_ENV: 'sandbox', PLAID_SANDBOX_TOOLS: '1',
  TRUELAYER_CLIENT_ID: 'sandbox-stash', TRUELAYER_CLIENT_SECRET: 'tl-secret', TRUELAYER_REDIRECT_URI: 'https://stashai-production.up.railway.app/link/callback', TRUELAYER_ENV: 'sandbox',
  GEMINI_API_KEY: 'gem-key', XAI_API_KEY: 'xai-key', LLM_PROVIDERS: 'gemini', PROVIDER_GUARD: '1', CONFIRMED_PROVIDERS: 'gemini,parallel',
  SECRET_GUARD_ENABLED: '1', SEAL_SIDE_FILES: '1', RECORD_RETENTION: '1', TWILIO_AUTH_TOKEN: 'tw', TWILIO_ACCOUNT_SID: 'AC1', LOOPMESSAGE_API_KEY: 'lm',
};
/** The container check (scripts/check-hosting.mjs): no bank, no model, a test address. */
const HOSTING_CHECK = { STORE_KEY: KEY, PORT: '8080', WAITLIST_MODE: '1', PUBLIC_BASE_URL: 'https://stash.example.test', HEALTH_SECRET: 'check-hosting-health-secret' };

describe('a live server refuses unsafe settings (R6-8, R6-2, R3-5)', () => {
  it('the demo\'s settings and the hosting check\'s settings start', () => {
    expect(liveConfigProblems(DEMO)).toEqual([]);
    expect(liveConfigProblems(HOSTING_CHECK)).toEqual([]);
  });

  const cases: [string, Record<string, string | undefined>, RegExp][] = [
    ['no PUBLIC_BASE_URL', { PUBLIC_BASE_URL: undefined }, /PUBLIC_BASE_URL must be an https address/],
    ['an http PUBLIC_BASE_URL', { PUBLIC_BASE_URL: 'http://localhost:8080' }, /PUBLIC_BASE_URL/],
    ['Plaid chosen for the UK with no keys', { PLAID_CLIENT_ID: undefined, PLAID_SECRET: undefined, PLAID_ENV: undefined }, /PLAID_CLIENT_ID and PLAID_SECRET must be set/],
    ['TrueLayer chosen with no keys', { BANK_PROVIDER_GB: 'truelayer', TRUELAYER_CLIENT_ID: undefined }, /TRUELAYER_CLIENT_ID, TRUELAYER_CLIENT_SECRET and TRUELAYER_REDIRECT_URI/],
    ['Mono chosen with no key', { BANK_PROVIDER_NG: 'mono' }, /MONO_SECRET_KEY must be set/],
    ['Plaid with PLAID_ENV blank (silently the sandbox)', { PLAID_ENV: '' }, /PLAID_ENV must be production or sandbox/],
    ['Plaid with PLAID_ENV "development"', { PLAID_ENV: 'development' }, /PLAID_ENV must be production or sandbox/],
    ['a bank set up and no BANK_TOKEN_KEY', { BANK_TOKEN_KEY: undefined }, /BANK_TOKEN_KEY must be 32 bytes/],
    ['a bank set up and a BANK_TOKEN_KEY of the wrong size', { BANK_TOKEN_KEY: 'short' }, /BANK_TOKEN_KEY must be 32 bytes/],
    ['two model keys and LLM_PROVIDERS unset', { LLM_PROVIDERS: undefined }, /LLM_PROVIDERS must name the provider to use \(GEMINI_API_KEY, XAI_API_KEY are all set\)/],
    ['two model keys and LLM_PROVIDERS naming nothing valid', { LLM_PROVIDERS: 'gpt' }, /LLM_PROVIDERS must name/],
    ['HEALTH_SECRET too short', { HEALTH_SECRET: 'short' }, /HEALTH_SECRET must be at least 16 characters/],
    ['ANALYTICS_KEY too short', { ANALYTICS_KEY: 'short' }, /ANALYTICS_KEY must be at least 16 characters/],
  ];
  for (const [name, change, why] of cases) {
    it(`${name}: refuses, one line, names only`, () => {
      const env = { ...DEMO, ...change } as Record<string, string | undefined>;
      const line = liveConfigProblem(env);
      expect(line).toMatch(why);
      expect(line).toMatch(/^A live server needs safe settings, so Stash did not start: /);
      expect(line!.split('\n')).toHaveLength(1);
      for (const secret of ['secret-plaid', 'tl-secret', 'gem-key', 'xai-key', KEY, 'short']) expect(line).not.toContain(secret);
    });
  }

  it('Canada and the US open (NORTH_AMERICA_BANKS_ENABLED=1) mean Plaid is in use', () => {
    const env = { ...HOSTING_CHECK, NORTH_AMERICA_BANKS_ENABLED: '1' };
    expect(plaidInUse(env)).toBe(true);
    expect(liveConfigProblems(env)).toEqual(['PLAID_CLIENT_ID and PLAID_SECRET must be set (a country uses Plaid)', 'PLAID_ENV must be production or sandbox']);
  });

  it('one model key alone, or several with LLM_PROVIDERS set, starts', () => {
    expect(liveConfigProblems({ ...HOSTING_CHECK, OPENAI_API_KEY: 'o' })).toEqual([]);
    expect(liveConfigProblems({ ...HOSTING_CHECK, OPENAI_API_KEY: 'o', ANTHROPIC_API_KEY: 'a', LLM_PROVIDERS: 'claude' })).toEqual([]);
  });

  it('SIMULATOR=1 is never checked here (its own guards apply)', () => {
    expect(liveConfigProblems({ SIMULATOR: '1' })).toEqual([]);
  });
});

describe('R6-17: SIMULATOR=1 beside real message or model keys needs STORE_KEY', () => {
  it('refuses without a key, names the settings only; with a key, or with no real key, it starts', () => {
    const line = simulatorPlainStoreProblem({ SIMULATOR: '1', TWILIO_AUTH_TOKEN: 'tok-123', GEMINI_API_KEY: 'g-456' });
    expect(line).toMatch(/SIMULATOR=1 beside TWILIO_AUTH_TOKEN, GEMINI_API_KEY needs STORE_KEY/);
    expect(line).not.toMatch(/tok-123|g-456/);
    expect(simulatorPlainStoreProblem({ SIMULATOR: '1', LOOPMESSAGE_API_KEY: 'l' })).toMatch(/LOOPMESSAGE_API_KEY/);
    expect(simulatorPlainStoreProblem({ SIMULATOR: '1', TWILIO_AUTH_TOKEN: 't', STORE_KEY: KEY })).toBeNull();
    expect(simulatorPlainStoreProblem({ SIMULATOR: '1' })).toBeNull();
    expect(simulatorPlainStoreProblem({ TWILIO_AUTH_TOKEN: 't' })).toBeNull(); // not the simulator: the store itself requires STORE_KEY
  });
});

describe('warnings, never a refusal (R6-9, R3-14)', () => {
  it('privacy switches off on a live server are named; the demo has STOP_BANK_ENABLED still off', () => {
    expect(liveConfigWarnings(DEMO)).toEqual(['Live server with privacy switches off: STOP_BANK_ENABLED (docs/hosting.md, demo-to-production checklist).']);
    expect(liveConfigWarnings({ ...DEMO, STOP_BANK_ENABLED: '1' })).toEqual([]);
    expect(liveConfigWarnings({ ...DEMO, STOP_BANK_ENABLED: '1', HEALTH_SECRET: undefined } as Record<string, string | undefined>)).toEqual(['HEALTH_SECRET is not set: the detailed health view, and why the service is degraded, are never shown.']);
    expect(liveConfigWarnings({ SIMULATOR: '1' })).toEqual([]);
  });

  it('a configured model with no price row is found; the defaults all have one except OpenAI\'s', () => {
    const day = '2026-11-23';
    expect(unpricedModels(configuredModels({ GEMINI_API_KEY: 'g' }), day)).toEqual([]);
    expect(configuredModels({ GEMINI_API_KEY: 'g', GEMINI_REPLY_MODEL: 'gemini-3.5-flash' })).toEqual(['gemini-3.1-flash-lite', 'gemini-3.5-flash']);
    expect(unpricedModels(configuredModels({ GEMINI_API_KEY: 'g', GEMINI_REPLY_MODEL: 'gemini-3.5-flash' }), day)).toEqual(['gemini-3.5-flash']);
    expect(unpricedModels(configuredModels({ OPENAI_API_KEY: 'o' }), day)).toEqual(['gpt-4o-mini']);
  });
});

describe('the entry point runs every refusal before the store opens', () => {
  it('server/index.ts: simulatorPlainStoreProblem and liveConfigProblem exit(1) before createSqliteStore', () => {
    const src = readFileSync(join(__dirname, '..', 'src', 'server', 'index.ts'), 'utf8');
    for (const call of ['simulatorPlainStoreProblem(env)', 'liveConfigProblem(env)']) {
      const at = src.indexOf(call);
      expect(at, call).toBeGreaterThan(0);
      expect(src.slice(at, at + 200)).toMatch(/process\.exit\(1\)/);
      expect(at).toBeLessThan(src.indexOf('createSqliteStore('));
    }
    // R8-8: the WhatsApp template line.
    expect(src).toContain('whatsapp templates: ${templatesSet} of ${templateIds.length} set');
  });
});

describe('R6-2, the second lock: a link whose credential could not be stored is told apart', () => {
  const linked: LinkedBank = { provider: 'plaid', institution: 'Monzo', currency: 'GBP', accounts: [], txns: [], credential: 'access-sandbox-123' } as unknown as LinkedBank;
  const at = { userId: 'u_1', today: '2026-11-23', now: new Date('2026-11-23T10:00:00Z') };
  it('no key (a live env): dropped; with a key: stored; the demo bank: never', () => {
    const lines: string[] = [];
    const dropped = bankStateFrom(linked, { ...at, vault: createVault({}), log: (l) => lines.push(l) });
    expect(credentialDropped(linked, dropped)).toBe(true);
    expect(lines.join(' ')).not.toContain('access-sandbox-123');
    const kept = bankStateFrom(linked, { ...at, vault: createVault({ BANK_TOKEN_KEY: 'cd'.repeat(32) }) });
    expect(credentialDropped(linked, kept)).toBe(false);
    expect(credentialDropped({ ...linked, provider: 'demo' } as LinkedBank, null)).toBe(false);
    expect(credentialDropped({ ...linked, credential: undefined } as LinkedBank, kept)).toBe(false);
  });
});
