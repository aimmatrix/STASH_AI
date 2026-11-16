// Security run S5.1: changing the keys (`npm run rekey -- <db>`, src/store/rekey.ts). Real SQLite files in a temp folder; no network.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PERSONA_LIST } from '../src/fixtures/personas';
import { createVault, looksVaultSealed, type Vault } from '../src/bank/vault';
import { pseudonym } from '../src/analytics';
import { createSqliteStore, loadSqlite, StoreError, storeSealerFor } from '../src/store/sqlite';
import { newUserState } from '../src/store/store';
import { readSideFile, SealedFileError, writeSideFile } from '../src/store/sealedFile';
import { rekeyDatabase, RekeyError, SIDE_REKEY_SUFFIX } from '../src/store/rekey';
import type { UserState } from '../src/types';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OLD = { STORE_KEY: 'a1'.repeat(32), BANK_TOKEN_KEY: 'b2'.repeat(32) };
const NEXT = { STORE_KEY_NEXT: 'c3'.repeat(32), BANK_TOKEN_KEY_NEXT: 'd4'.repeat(32) };
const NEW = { STORE_KEY: NEXT.STORE_KEY_NEXT, BANK_TOKEN_KEY: NEXT.BANK_TOKEN_KEY_NEXT };
const oldVault = createVault({ BANK_TOKEN_KEY: OLD.BANK_TOKEN_KEY });
const newVault = createVault({ BANK_TOKEN_KEY: NEW.BANK_TOKEN_KEY });

let dir: string;
let db: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'stash-rekey-')); db = join(dir, 'stash.sqlite'); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

/** Every persona, each with a sealed bank credential and payee offer; one with a second bank; meta, events and price book rows. */
function seed(): void {
  const store = createSqliteStore({ file: db, env: OLD, autoPrune: false });
  PERSONA_LIST.forEach((p, i) => {
    const userId = `u_${p.id}`;
    const u = newUserState({
      userId, name: p.name, phone: `+4477009001${i}0`, personaId: p.id, tz: 'Europe/London', dailyReminders: false, paused: false,
      consentAt: '2026-11-01T09:00:00.000Z', joinedAt: '2026-11-01T09:00:00.000Z', email: `${p.id}@example.net`,
    }, p.history('2026-11-01'));
    u.bank = {
      provider: 'plaid', credential: oldVault.seal(`access-sandbox-${p.id}`, userId), accounts: [], ownNames: [], status: 'ok',
      payeeOffer: { kind: 'gb_bank', label: 'Monzo', last4: '4821', sealed: oldVault.seal(JSON.stringify({ sortCode: '040004', accountNumber: `1234482${i}` }), userId) },
    };
    if (i === 0) u.moreBanks = [{ provider: 'truelayer', credential: oldVault.seal('refresh-second', userId), accounts: [], ownNames: [], status: 'ok' }];
    u.outbox.push({ id: `m${i}`, userId, kind: 'reply', text: `Hello ${p.name}`, at: '2026-11-01T09:00:00.000Z' });
    store.put(u);
    store.recordEvent({ name: 'signup', at: '2026-11-01T09:00:00.000Z', userId, country: 'GB', channel: 'whatsapp', props: {}, once: 'signup' } as never);
    const added = store.prices.add({ country: 'GB', currency: 'GBP', shopKey: 'TESCO', label: 'Bread', amountMinor: 125 + i, seenDay: '2026-11-01', today: '2026-11-01', source: 'receipt', reconciled: true }, userId);
    expect(added.ok).toBe(true);
  });
  store.setMeta({ clockIso: '2026-11-01T09:00:00.000Z' });
  store.close();
}

/** A record with every vault-sealed value replaced by what it holds, so records under different bank keys compare. */
function opened(u: UserState, vault: Vault): unknown {
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string' && looksVaultSealed(v)) return `OPENED:${vault.open(v, u.profile.userId)}`;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(JSON.parse(JSON.stringify(u)));
}

function snapshot(env: Record<string, string>, vault: Vault) {
  const s = createSqliteStore({ file: db, env, autoPrune: false });
  try {
    return {
      users: Object.fromEntries(s.list().map((u) => [u.profile.userId, opened(u, vault)])),
      meta: s.getMeta(),
      events: s.listEvents().length,
      prices: priceRows(),
    };
  } finally { s.close(); }
}

/** The price book's rows as stored (contributor hashes left out: they are keyed, and change with the key). */
function priceRows(): unknown[] {
  const { DatabaseSync } = loadSqlite();
  const d = new DatabaseSync(db, { readOnly: true });
  try {
    return (d.prepare('SELECT * FROM price_book ORDER BY price_minor').all() as Record<string, unknown>[]).map(({ contributors, ...rest }) => ({ ...rest, n: JSON.parse(String(contributors)).length }));
  } finally { d.close(); }
}

const opensWith = (env: Record<string, string>): boolean => {
  try { createSqliteStore({ file: db, env, autoPrune: false }).close(); return true; } catch (e) { if (e instanceof StoreError) return false; throw e; }
};

describe('S5.1 rekey', () => {
  it('after a rekey the store opens with the new keys, refuses the old, and every persona\'s data is identical', () => {
    seed();
    const before = snapshot(OLD, oldVault);
    const sealedCount = Object.values(before.users).length * 2 + 1; // a credential and a payee offer each, and the second bank
    const r = rekeyDatabase({ file: db, env: { ...OLD, ...NEXT }, backupTo: join(dir, 'before.sqlite') });
    expect(r.users).toBe(PERSONA_LIST.length);
    expect(r.bankSealed).toBe(sealedCount);
    expect(r.bankUnreadable).toBe(0);
    expect(r.priceContributors).toBe(PERSONA_LIST.length);
    expect(r.analyticsKeyChanged).toBe(true); // ANALYTICS_KEY unset: derived from STORE_KEY
    expect(r.eventsRemapped).toBe(PERSONA_LIST.length);

    expect(opensWith(OLD)).toBe(false);
    expect(opensWith(NEW)).toBe(true);
    expect(snapshot(NEW, newVault)).toEqual(before);

    const s = createSqliteStore({ file: db, env: NEW, autoPrune: false });
    try {
      // The phone hash was remade: the number still finds its person.
      expect(s.findByPhone('+447700900100')?.profile.userId).toBe(`u_${PERSONA_LIST[0].id}`);
      // No bank value opens with the old key any more.
      for (const u of s.list()) expect(() => oldVault.open(u.bank!.credential!, u.profile.userId)).toThrow();
      // The analytics keys were moved: a new event for a person joins their old ones.
      const key = pseudonym(storeSealerFor(NEW).analyticsKey, 'u_sam');
      expect(s.listEvents().filter((e) => e.user === key)).toHaveLength(1);
      // The contributor hashes were remade with the new key: forgetting a person still finds their price row.
      expect(s.prices.forgetUser('u_sam')).toBe(1);
    } finally { s.close(); }

    // The backup holds the old data under the old keys.
    expect(existsSync(r.backup)).toBe(true);
    const b = createSqliteStore({ file: r.backup, env: OLD, autoPrune: false });
    try { expect(b.list()).toHaveLength(PERSONA_LIST.length); } finally { b.close(); }
  });

  it('a kill mid-way (a throw inside the transaction) leaves the old file readable with the old keys, unchanged', () => {
    seed();
    const sideFile = join(dir, 'waitlist.json');
    writeSideFile(sideFile, '{"entries":[]}', { ...OLD, SEAL_SIDE_FILES: '1' });
    const sideBefore = readFileSync(sideFile, 'utf8');
    const before = snapshot(OLD, oldVault);
    expect(() => rekeyDatabase({ file: db, env: { ...OLD, ...NEXT }, backupTo: join(dir, 'b1.sqlite'), sideFiles: [sideFile], failAfterRows: 2 }))
      .toThrow(RekeyError);
    expect(opensWith(NEW)).toBe(false);
    expect(snapshot(OLD, oldVault)).toEqual(before);
    expect(readFileSync(sideFile, 'utf8')).toBe(sideBefore);
    expect(existsSync(`${sideFile}${SIDE_REKEY_SUFFIX}`)).toBe(false);
  });

  it('a backup that cannot be made refuses the rekey and changes nothing', () => {
    seed();
    const before = snapshot(OLD, oldVault);
    const taken = join(dir, 'taken.sqlite');
    writeFileSync(taken, 'already here');
    expect(() => rekeyDatabase({ file: db, env: { ...OLD, ...NEXT }, backupTo: taken })).toThrow(/backup could not be made/);
    expect(snapshot(OLD, oldVault)).toEqual(before);
    expect(readFileSync(taken, 'utf8')).toBe('already here');
  });

  it('sealed side files are re-sealed with the new STORE_KEY; plain ones are left alone', () => {
    seed();
    const sealed = join(dir, 'waitlist.json');
    const plain = join(dir, 'waitlist-unreached.csv');
    writeSideFile(sealed, '{"entries":[{"phone":"+447700900999"}]}', { ...OLD, SEAL_SIDE_FILES: '1' });
    writeFileSync(plain, 'email\nx@example.net\n');
    const r = rekeyDatabase({ file: db, env: { ...OLD, ...NEXT }, backupTo: join(dir, 'b2.sqlite'), sideFiles: [sealed, plain, join(dir, 'missing.csv')] });
    expect(r.sideFilesResealed).toBe(1);
    expect(r.sideFilesLeft).toEqual([]);
    expect(readSideFile(sealed, NEW)).toBe('{"entries":[{"phone":"+447700900999"}]}');
    expect(() => readSideFile(sealed, OLD)).toThrow(SealedFileError);
    expect(readFileSync(plain, 'utf8')).toBe('email\nx@example.net\n');
  });

  it('a side file that does not open with the old key stops the rekey before anything changes', () => {
    seed();
    const sealed = join(dir, 'waitlist.json');
    writeSideFile(sealed, '{}', { STORE_KEY: 'ee'.repeat(32), SEAL_SIDE_FILES: '1' });
    expect(() => rekeyDatabase({ file: db, env: { ...OLD, ...NEXT }, backupTo: join(dir, 'b3.sqlite'), sideFiles: [sealed] })).toThrow(/side file waitlist.json/);
    expect(opensWith(OLD)).toBe(true);
  });

  it('the bank key alone: rows keep their store key; only the vault values change', () => {
    seed();
    const before = snapshot(OLD, oldVault);
    const r = rekeyDatabase({ file: db, env: { ...OLD, BANK_TOKEN_KEY_NEXT: NEXT.BANK_TOKEN_KEY_NEXT }, backupTo: join(dir, 'b4.sqlite') });
    expect(r.storeKeyChanged).toBe(false);
    expect(r.analyticsKeyChanged).toBe(false);
    expect(snapshot({ STORE_KEY: OLD.STORE_KEY, BANK_TOKEN_KEY: NEW.BANK_TOKEN_KEY }, newVault)).toEqual(before);
  });

  it('the analytics key, only when asked with ANALYTICS_KEY_NEXT: events move, records stay under their keys', () => {
    const A = { ...OLD, ANALYTICS_KEY: 'analytics-key-old-0123456789' };
    const store = createSqliteStore({ file: db, env: A, autoPrune: false });
    store.put(newUserState({ userId: 'u_a', name: 'A', phone: '+447700900555', personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []));
    store.recordEvent({ name: 'signup', at: '2026-11-01T09:00:00.000Z', userId: 'u_a', country: 'GB', channel: 'whatsapp', props: {} } as never);
    store.recordEvent({ name: 'signup', at: '2026-11-01T09:00:00.000Z', userId: 'u_gone', country: 'GB', channel: 'whatsapp', props: {} } as never);
    store.close();
    const r = rekeyDatabase({ file: db, env: { ...A, ANALYTICS_KEY_NEXT: 'analytics-key-new-0123456789' }, backupTo: join(dir, 'b5.sqlite') });
    expect(r).toMatchObject({ storeKeyChanged: false, bankKeyChanged: false, analyticsKeyChanged: true, eventsRemapped: 1, eventsKept: 1 });
    const s = createSqliteStore({ file: db, env: { ...OLD, ANALYTICS_KEY: 'analytics-key-new-0123456789' }, autoPrune: false });
    try {
      expect(s.listEvents().map((e) => e.user)).toContain(pseudonym(Buffer.from('analytics-key-new-0123456789'), 'u_a'));
    } finally { s.close(); }
  });

  it('refuses with one plain line: no new key, a bad key, the same key, no old key', () => {
    seed();
    expect(() => rekeyDatabase({ file: db, env: OLD })).toThrow(/nothing to change/);
    expect(() => rekeyDatabase({ file: db, env: { ...OLD, STORE_KEY_NEXT: 'short' } })).toThrow(/STORE_KEY_NEXT is not 32 bytes/);
    expect(() => rekeyDatabase({ file: db, env: { ...OLD, STORE_KEY_NEXT: OLD.STORE_KEY } })).toThrow(/same key/);
    expect(() => rekeyDatabase({ file: db, env: { STORE_KEY_NEXT: NEXT.STORE_KEY_NEXT } })).toThrow(/STORE_KEY is not set/);
    expect(() => rekeyDatabase({ file: db, env: { ...OLD, STORE_KEY: 'ee'.repeat(32), ...NEXT }, backupTo: join(dir, 'b6.sqlite') })).toThrow(/does not open with STORE_KEY/);
    expect(opensWith(OLD)).toBe(true);
  });

  it('refuses while another process (a running server) holds the database', async () => {
    seed();
    const child = spawn(process.execPath, ['--import', 'tsx', join(ROOT, 'test', 'support', 'sqliteWriter.ts'), db, 'lock', 'forever'], {
      cwd: ROOT, env: { PATH: process.env.PATH, ...OLD }, stdio: ['pipe', 'pipe', 'inherit'],
    });
    try {
      let out = '';
      const saw = (word: string) => new Promise<void>((resolve) => {
        const on = (d: Buffer) => { out += d.toString(); if (out.includes(word)) { child.stdout!.off('data', on); resolve(); } };
        child.stdout!.on('data', on);
        if (out.includes(word)) resolve();
      });
      await saw('ready');
      child.stdin!.write('go\n');
      await saw('opened');
      expect(() => rekeyDatabase({ file: db, env: { ...OLD, ...NEXT }, backupTo: join(dir, 'b7.sqlite') })).toThrow(/Stop the server first/);
      expect(existsSync(join(dir, 'b7.sqlite'))).toBe(false);
    } finally {
      child.kill('SIGKILL');
      await new Promise((r) => child.on('close', r));
    }
    expect(opensWith(OLD)).toBe(true);
  }, 20_000);

  it('the command prints counts only: never a key, a name, a number or a token', () => {
    seed();
    const r = spawnSync(process.execPath, ['--import', 'tsx', join(ROOT, 'scripts', 'rekey.ts'), db, '--backup', join(dir, 'cli.sqlite')], {
      cwd: ROOT, env: { PATH: process.env.PATH, ...OLD, BANK_TOKEN_KEY_NEXT: NEXT.BANK_TOKEN_KEY_NEXT }, encoding: 'utf8',
    });
    expect(r.status).toBe(0);
    const out = `${r.stdout}${r.stderr}`;
    expect(out).toContain(`Rekeyed ${PERSONA_LIST.length} record(s)`);
    for (const secret of [OLD.STORE_KEY, OLD.BANK_TOKEN_KEY, NEXT.BANK_TOKEN_KEY_NEXT, 'access-sandbox', '+44770090', ...PERSONA_LIST.map((p) => p.name)]) {
      expect(out).not.toContain(secret);
    }
  }, 30_000);
});
