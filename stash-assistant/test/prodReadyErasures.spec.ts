// Production readiness (23 Nov 2026): review R6-5 (a restored backup must not bring back people who were deleted) and R6-6 / R6-16
// (`npm run restore`: the live file and its -wal / -shm are moved aside, never replayed onto the backup). Real SQLite files in a temp
// folder; no network.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { removeUser } from '../src/brain/identity';
import { backupDatabase } from '../src/store/backup';
import { ERASURES_FILE } from '../src/store/erasures';
import { restoreDatabase } from '../src/store/restore';
import { createSqliteStore, loadSqlite, StoreError, type SqliteStore } from '../src/store/sqlite';
import { newUserState } from '../src/store/store';
import type { UserState } from '../src/types';

const KEY = { STORE_KEY: '8f1c2d3e4a5b60718293a4b5c6d7e8f9a0b1c2d3e4f5061728394a5b6c7d8e9f' };
const OTHER_KEY = { STORE_KEY: '22'.repeat(32) };
const ROOT = fileURLToPath(new URL('../', import.meta.url));
let dir = '';
let db = '';
let erasureFile = '';
const open: SqliteStore[] = [];
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'stash-erase-'));
  db = join(dir, 'stash.sqlite');
  erasureFile = join(dir, ERASURES_FILE);
});
afterEach(() => {
  for (const s of open.splice(0)) { try { s.close(); } catch { /* closed */ } }
  rmSync(dir, { recursive: true, force: true });
});

const store = (o: { erasures?: boolean; env?: Record<string, string> } = {}): SqliteStore => {
  const s = createSqliteStore({ file: db, env: o.env ?? KEY, autoPrune: false, ...(o.erasures === false ? {} : { erasureFile }) });
  open.push(s);
  return s;
};
const close = (s: SqliteStore) => { s.close(); open.splice(open.indexOf(s), 1); };

function person(userId: string, phone: string): UserState {
  return newUserState({
    userId, name: 'Sam', phone, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false,
    consentAt: '2026-11-01T09:00:00.000Z', joinedAt: '2026-11-01T09:00:00.000Z',
  }, []);
}

describe('R6-5: the erasure list', () => {
  it('delete, restore an older backup, start: the deleted person is gone again, everyone else stays', () => {
    const s = store();
    s.put(person('u_jay', '+447700900001'));
    s.put(person('u_ana', '+447700900002'));
    const old = join(dir, 'daily-2026-11-20.sqlite');
    backupDatabase(db, old);
    removeUser({ store: s }, 'u_jay'); // "delete my data" ends in removeUser -> store.remove
    close(s);
    // The line holds no id, number or name: a sealed keyed hash only.
    const text = readFileSync(erasureFile, 'utf8');
    expect(text.trim().split('\n')).toHaveLength(1);
    expect(text).toMatch(/^s1\./);
    expect(text).not.toMatch(/u_jay|447700900001|Sam/);

    restoreDatabase({ backup: old, file: db, env: KEY });
    const warns: string[] = [];
    const again = createSqliteStore({ file: db, env: KEY, autoPrune: false, erasureFile, onWarn: (m) => warns.push(m) });
    open.push(again);
    expect(again.get('u_jay')).toBeUndefined();
    expect(again.findByPhone('+447700900001')).toBeUndefined();
    expect(again.get('u_ana')).toBeDefined();
    expect(again.erasedOnOpen).toBe(1);
    expect(warns).toContain('1 record(s) deleted earlier were in the database again (a restored backup) and were removed again.');
    close(again);
    // Removed from the file too, not just from memory.
    const reopened = store({ erasures: false });
    expect(reopened.get('u_jay')).toBeUndefined();
    expect(reopened.list().map((u) => u.profile.userId)).toEqual(['u_ana']);
  });

  it('delete, sign up again with the same number, restart: the new record stays', () => {
    const s = store();
    s.put(person('u_old', '+447700900003'));
    removeUser({ store: s }, 'u_old');
    s.put(person('u_new', '+447700900003')); // a new sign-up gets a new random id (brain/identity.ts newUserId)
    close(s);
    const again = store();
    expect(again.get('u_new')).toBeDefined();
    expect(again.findByPhone('+447700900003')?.profile.userId).toBe('u_new');
    expect(again.erasedOnOpen).toBe(0);
  });

  it('the same id saved again on purpose (the demo\'s Welcome replay) is marked revived and stays after a restart', () => {
    const s = store();
    s.put(person('u_sam', '+447700900004'));
    removeUser({ store: s }, 'u_sam');
    s.put(person('u_sam', '+447700900004'));
    close(s);
    expect(readFileSync(erasureFile, 'utf8').trim().split('\n')).toHaveLength(2);
    const again = store();
    expect(again.get('u_sam')).toBeDefined();
    // ... and a later delete of it holds again.
    removeUser({ store: again }, 'u_sam');
    again.put(person('u_x', '+447700900005'));
    close(again);
    expect(store().get('u_sam')).toBeUndefined();
  });

  it('their price-book keys go with them when a restore brought them back', () => {
    const s = store();
    s.put(person('u_p', '+447700900006'));
    const today = new Date().toISOString().slice(0, 10);
    expect(s.prices!.add({ country: 'GB', currency: 'GBP', shopKey: 'TESCO', label: 'Semi Skimmed Milk 1.13L', amountMinor: 145, seenDay: today, source: 'receipt', reconciled: true, today }, 'u_p')).toMatchObject({ ok: true });
    expect(s.prices!.size()).toBe(1);
    const old = join(dir, 'old.sqlite');
    backupDatabase(db, old);
    removeUser({ store: s }, 'u_p');
    close(s);
    restoreDatabase({ backup: old, file: db, env: KEY });
    const again = store();
    expect(again.get('u_p')).toBeUndefined();
    expect(again.prices!.size()).toBe(0);
  });

  it('without the list (tests, scripts) nothing changes; a line made with another key is skipped with one warning', () => {
    const s = store({ erasures: false });
    s.put(person('u_a', '+447700900007'));
    s.remove('u_a');
    close(s);
    expect(existsSync(erasureFile)).toBe(false);

    writeFileSync(erasureFile, 's1.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA\n');
    const warns: string[] = [];
    const t = createSqliteStore({ file: db, env: KEY, autoPrune: false, erasureFile, onWarn: (m) => warns.push(m) });
    open.push(t);
    expect(warns).toContain('1 line(s) of the erasure list could not be read (made with another STORE_KEY, or damaged) and were skipped.');
  });
});

describe('R6-6 / R6-16: npm run restore', () => {
  function liveWithWal(): { backup: string } {
    const s = store({ erasures: false });
    s.put(person('u_1', '+447700900011'));
    const backup = join(dir, 'good.sqlite');
    backupDatabase(db, backup);
    // Changes after the backup sit in the write-ahead log of the live file (as after a crash).
    for (let i = 2; i < 30; i++) s.put(person(`u_${i}`, `+4477009000${String(i).padStart(2, '0')}`));
    return { backup };
  }

  it('refuses while another process (a running server) holds the database, and changes nothing', async () => {
    const { backup } = liveWithWal();
    close(open[0]);
    const child = spawn(process.execPath, ['--import', 'tsx', join(ROOT, 'test', 'support', 'sqliteWriter.ts'), db, 'lock', 'forever'], {
      cwd: ROOT, env: { PATH: process.env.PATH, ...KEY }, stdio: ['pipe', 'pipe', 'inherit'],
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
      const before = readdirSync(dir).sort();
      expect(() => restoreDatabase({ backup, file: db, env: KEY })).toThrow(/Stop the server first/);
      expect(readdirSync(dir).sort()).toEqual(before);
    } finally {
      child.kill('SIGKILL');
      await new Promise((r) => child.on('close', r));
    }
  }, 30_000);

  it('refuses a backup that does not open with the current STORE_KEY, before touching anything', () => {
    const { backup } = liveWithWal();
    close(open[0]);
    const before = readdirSync(dir).sort();
    expect(() => restoreDatabase({ backup, file: db, env: OTHER_KEY })).toThrow(/Use the STORE_KEY the backup was made with/);
    expect(readdirSync(dir).sort()).toEqual(before);
    expect(() => restoreDatabase({ backup: join(dir, 'nope.sqlite'), file: db, env: KEY })).toThrow(StoreError);
    writeFileSync(join(dir, 'junk.sqlite'), 'not a database');
    expect(() => restoreDatabase({ backup: join(dir, 'junk.sqlite'), file: db, env: KEY })).toThrow(/nothing was changed/);
  });

  it('moves the live file, -wal and -shm aside (never deleted), copies the backup in, and it opens as the backup', () => {
    const { backup } = liveWithWal();
    // Simulate a crash: the live -wal and -shm are left behind (a copy of them taken while the store is open).
    const wal = readFileSync(`${db}-wal`);
    const shm = existsSync(`${db}-shm`) ? readFileSync(`${db}-shm`) : null;
    close(open[0]);
    writeFileSync(`${db}-wal`, wal);
    if (shm) writeFileSync(`${db}-shm`, shm);
    const r = restoreDatabase({ backup, file: db, env: KEY, now: () => new Date('2026-11-23T10:00:00Z') });
    expect(r.users).toBe(1);
    expect(r.movedAside).toContain(`${db}.before-restore-2026-11-23T10-00-00-000Z`);
    expect(r.movedAside).toContain(`${db}.before-restore-2026-11-23T10-00-00-000Z-wal`);
    for (const f of r.movedAside) expect(existsSync(f)).toBe(true);
    expect(existsSync(`${db}-wal`)).toBe(false);
    const s = store({ erasures: false });
    expect(s.list().map((u) => u.profile.userId)).toEqual(['u_1']);
  });

  it('a plain copy over the live file WITH the old -wal beside it is what the tool prevents (the reviewer\'s scenario)', () => {
    const { backup } = liveWithWal();
    const wal = readFileSync(`${db}-wal`);
    close(open[0]);
    // The old by-hand way: copy the backup over stash.sqlite and leave the crash's -wal in place.
    writeFileSync(db, readFileSync(backup));
    writeFileSync(`${db}-wal`, wal);
    let users: string[] | null = null;
    let failed = false;
    try {
      const s = store({ erasures: false });
      users = s.list().map((u) => u.profile.userId);
    } catch { failed = true; }
    // Either the start refuses, or what loads is NOT the backup (the old log was replayed onto it): never the clean one-person backup.
    expect(failed || (users !== null && users.length !== 1)).toBe(true);
    const { DatabaseSync } = loadSqlite();
    expect(DatabaseSync).toBeTypeOf('function');
  });
});
