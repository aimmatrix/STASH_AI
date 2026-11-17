// Security run S5.2: the emergency stop (`npm run lockdown -- <db>`, src/server/lockdown.ts). Providers are mocked; no network.
// (test/lockdown.spec.ts is Phase 3's route lock-down, a different thing.)
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import fastify from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createClock } from '../src/clock';
import { createVault } from '../src/bank/vault';
import { createProviders, type Providers } from '../src/bank';
import { newToken } from '../src/brain/identity';
import { findByLinkToken, findByPayToken, findByRelinkToken } from '../src/brain/linking';
import { findSplitByToken } from '../src/split/token';
import { createVerifyLink, findByVerifyToken } from '../src/lock/verifyLink';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { LOCKDOWN_NEXT_STEPS, planLockdown, runLockdown } from '../src/server/lockdown';
import { createSqliteStore, readRecordsFromFile } from '../src/store/sqlite';
import { createStore, newUserState } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import type { BankSync, Deps, SplitBill, Store, UserState } from '../src/types';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const KEYS = { STORE_KEY: 'a1'.repeat(32), BANK_TOKEN_KEY: 'b2'.repeat(32) };
const ENV = { ...KEYS, PASSKEY_ENABLED: '1', PASSKEY_ALLOW_TEMP_DOMAIN: '1', SPLIT_ENABLED: '1', MULTI_BANK_ENABLED: '1' };
const BASE = 'https://stash.test';
const vault = createVault(KEYS);
const clock = createClock('2026-11-16T10:00:00Z');
const NOW = clock.now().toISOString();

/** Mocked providers: Plaid ends links; TrueLayer fails; Mono never answers. Each call is recorded (the clear credential, for the check). */
function mockProviders() {
  const calls: { provider: string; credential: string }[] = [];
  const p = (id: string, revoke: (c: string) => Promise<void>) => ({ id, label: id, configured: true, start: async () => ({ url: '' }), finish: async () => { throw new Error('x'); }, revoke: async (c: string) => { calls.push({ provider: id, credential: c }); return revoke(c); } });
  const providers = {
    plaid: p('plaid', async () => {}),
    truelayer: p('truelayer', async () => { throw new Error('provider down'); }),
    mono: p('mono', () => new Promise<void>(() => {})),
    demo: { id: 'demo', label: 'Demo', configured: true },
  } as unknown as Providers;
  return { providers, calls };
}

const bank = (userId: string, provider: BankSync['provider'], secret: string, extra: Partial<BankSync> = {}): BankSync => ({
  provider, credential: vault.seal(secret, userId), accounts: [], ownNames: [], status: 'ok', ...extra,
});

function person(userId: string, phone: string): UserState {
  return newUserState({
    userId, name: `Name ${userId}`, phone, personaId: 'bank', tz: 'Europe/London', dailyReminders: false, paused: false,
    consentAt: NOW, joinedAt: NOW,
  }, []);
}

/** Three people: A (Plaid, pay link, a split, a verify link), B (TrueLayer needing a re-link, and a Mono bank), C (still linking, no bank). */
function seed(store: Store) {
  const deps = { clock, baseUrl: BASE } as Pick<Deps, 'clock' | 'baseUrl'>;
  const a = person('u_a', '+447700900101');
  a.bank = bank('u_a', 'plaid', 'access-a', {
    payeeOffer: { kind: 'gb_bank', label: 'Monzo', last4: '4821', sealed: vault.seal('{"sortCode":"040004","accountNumber":"12344821"}', 'u_a') },
  });
  a.profile.payToken = newToken();
  a.profile.payTokenAt = NOW;
  const split: SplitBill = {
    id: 'sp1', label: 'dinner', currency: 'GBP', totalMinor: 6000, ownShareMinor: 2000, token: newToken(), tokenAt: NOW,
    createdDay: '2026-11-16', createdAt: NOW, people: [{ name: 'Jay', owedMinor: 2000, status: 'open', ref: 'STASH-ABCD' }],
  } as SplitBill;
  a.splits = [split];
  createVerifyLink(deps, a, 'enrol', undefined, ENV);
  a.passkey = { ...(a.passkey ?? {}), creds: [], challenge: { value: 'c', ceremony: 'create', at: NOW, token: a.verifyLinks![0].token } } as UserState['passkey'];
  const b = person('u_b', '+447700900102');
  b.bank = bank('u_b', 'truelayer', 'refresh-b', { status: 'needs_relink', relinkToken: newToken(), relinkTokenAt: NOW });
  b.moreBanks = [bank('u_b', 'mono', 'account-b')];
  const c = person('u_c', '+447700900103');
  c.onboarding = { step: 'link', linkToken: newToken(), linkTokenAt: NOW, linkAttempts: 0, country: 'GB' };
  for (const s of [a, b, c]) store.put(s);
  return {
    pay: a.profile.payToken, split: split.token, verify: a.verifyLinks![0].token, relink: b.bank.relinkToken!, link: c.onboarding.linkToken,
  };
}

const json = (store: Store) => JSON.stringify(store.list());

describe('S5.2 lockdown', () => {
  it('every credential is revoked at its provider and cleared; a provider failure or a hang is counted and does not stop the rest', async () => {
    const store = createStore();
    seed(store);
    const { providers, calls } = mockProviders();
    const c = await runLockdown({ store, providers, vault, now: () => clock.now(), revokeTimeoutMs: 50 });
    expect(calls.map((x) => [x.provider, x.credential]).sort()).toEqual([['mono', 'account-b'], ['plaid', 'access-a'], ['truelayer', 'refresh-b']]);
    expect(c).toMatchObject({ people: 3, banks: 3, ended: 1, failed: 2, failedBy: { truelayer: 1, mono: 1 }, queued: 0 });
    for (const s of store.list()) {
      for (const b of [...(s.bank ? [s.bank] : []), ...(s.moreBanks ?? [])]) {
        expect(b.credential).toBeUndefined();
        expect(b.payeeOffer).toBeUndefined();
        expect(b.status).toBe('needs_relink');
        expect(b.relinkOwed).toBe(false);
        expect(b.relinkToken).toBeUndefined();
      }
    }
    // Nothing sealed by the bank vault is left anywhere in the store.
    expect(json(store)).not.toMatch(/"v1\./);
  });

  it('tokens no longer open their pages: link, re-link, pay, split and verify', async () => {
    const store = createStore();
    const t = seed(store);
    const deps = { store, clock } as unknown as Deps;
    const now = clock.now();
    const live = () => ({
      link: !!findByLinkToken(deps, t.link), relink: !!findByRelinkToken(deps, t.relink), pay: !!findByPayToken(deps, t.pay),
      split: !!findSplitByToken(store, t.split, now), verify: !!findByVerifyToken(deps, t.verify),
    });
    expect(live()).toEqual({ link: true, relink: true, pay: true, split: true, verify: true });
    const c = await runLockdown({ store, providers: mockProviders().providers, vault, now: () => clock.now(), revokeTimeoutMs: 50 });
    expect(c.tokens).toEqual({ link: 1, addBank: 0, relink: 1, pay: 1, split: 1, verify: 1 });
    expect(live()).toEqual({ link: false, relink: false, pay: false, split: false, verify: false });
    expect(store.get('u_a')!.passkey?.challenge).toBeUndefined();
    // The pages themselves (as production wires them) answer their dead page.
    const app = fastify();
    await app.register(formbody);
    const pageDeps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: BASE };
    registerLinkRoutes(app, { deps: pageDeps, providers: createProviders({}, globalThis.fetch, () => clock.now()), env: { SPLIT_ENABLED: '1', PASSKEY_ENABLED: '1', PASSKEY_ALLOW_TEMP_DOMAIN: '1' }, baseUrl: BASE });
    for (const url of [`/link/${t.link}`, `/link/${t.relink}`, `/pay/${t.pay}`, `/billing/${t.pay}`, `/s/${t.split}`, `/verify/${t.verify}`]) {
      expect((await app.inject({ method: 'GET', url })).statusCode, url).toBe(404);
    }
    await app.close();
  });

  it('the dry run changes nothing and calls no provider', () => {
    const store = createStore();
    seed(store);
    const before = json(store);
    const plan = planLockdown(store.list());
    expect(plan).toMatchObject({ people: 3, banks: 3, ended: 0, failed: 0, tokens: { link: 1, relink: 1, pay: 1, split: 1, verify: 1 } });
    expect(json(store)).toBe(before);
  });

  it('sends no message; --notify only queues the usual re-link text for the scheduler, with a fresh token', async () => {
    const store = createStore();
    const t = seed(store);
    const outboxes = () => store.list().map((s) => s.outbox.length);
    const before = outboxes();
    await runLockdown({ store, providers: mockProviders().providers, vault, now: () => clock.now(), revokeTimeoutMs: 50 });
    expect(outboxes()).toEqual(before);

    const store2 = createStore();
    seed(store2);
    const c = await runLockdown({ store: store2, providers: mockProviders().providers, vault, now: () => clock.now(), revokeTimeoutMs: 50, notify: true });
    expect(c.queued).toBe(3);
    expect(store2.list().map((s) => s.outbox.length)).toEqual(before);
    const b = store2.get('u_b')!.bank!;
    expect(b.relinkOwed).toBe(true);
    expect(b.relinkToken).toBeTruthy();
    expect(b.relinkToken).not.toBe(t.relink);
  });

  describe('the command', () => {
    let dir: string;
    beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'stash-lockdown-')); });
    afterEach(() => { rmSync(dir, { recursive: true, force: true }); });
    const run = (args: string[]) => spawnSync(process.execPath, ['--import', 'tsx', join(ROOT, 'scripts', 'lockdown.ts'), ...args], {
      cwd: ROOT, env: { PATH: process.env.PATH, ...KEYS }, encoding: 'utf8',
    });

    /** A database with tokens but no credential (so the command never reaches a real provider from a child process). */
    function db(): { file: string; tokens: ReturnType<typeof seed> } {
      const file = join(dir, 'stash.sqlite');
      const s = createSqliteStore({ file, env: KEYS, autoPrune: false });
      const tokens = seed(s);
      for (const u of s.list()) { delete u.moreBanks; delete u.bank; s.put(u); }
      s.close();
      return { file, tokens };
    }

    it('without --yes: a dry run, nothing changed, counts only', () => {
      const { file, tokens } = db();
      const before = JSON.stringify(readRecordsFromFile(file, KEYS));
      const r = run([file]);
      expect(r.status).toBe(0);
      expect(r.stdout).toContain('DRY RUN');
      expect(JSON.stringify(readRecordsFromFile(file, KEYS))).toBe(before);
      for (const secret of [...Object.values(tokens), 'Name u_', '+44770090']) expect(`${r.stdout}${r.stderr}`).not.toContain(secret);
    }, 30_000);

    it('--yes: tokens ended, counts and next steps printed, nothing sent; --notify without --yes is refused', () => {
      const { file, tokens } = db();
      expect(run([file, '--notify']).status).toBe(2);
      const r = run([file, '--yes']);
      expect(r.status).toBe(0);
      expect(r.stdout).toContain('Tokens ended: link 1, add-a-bank 0, re-link 0, pay 1, split 1, verify 1.');
      expect(r.stdout).toContain('No message was sent or queued.');
      for (const line of LOCKDOWN_NEXT_STEPS) expect(r.stdout).toContain(line);
      for (const secret of [...Object.values(tokens), 'Name u_', '+44770090']) expect(`${r.stdout}${r.stderr}`).not.toContain(secret);
      const { users } = readRecordsFromFile(file, KEYS);
      expect(JSON.stringify(users)).not.toContain(tokens.pay);
      expect(JSON.stringify(users)).not.toContain(tokens.split);
      expect(users.every((u) => u.outbox.length === 0)).toBe(true);
    }, 30_000);
  });
});
