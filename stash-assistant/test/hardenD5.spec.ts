// Hardening D5 (OPS-4): one backup a day off the ticker, beside the database, old ones pruned, never long on the event loop; and a backup
// before any schema upgrade at start-up.
import { existsSync, mkdtempSync, readdirSync, rmSync, utimesSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSqliteStore, loadSqlite } from '../src/store/sqlite';
import { newUserState } from '../src/store/store';
import { DAILY_BACKUP_HOUR_UTC, createDailyBackup } from '../src/store/dailyBackup';
import { BACKUP_KEEP_DAYS } from '../src/store/retention';
import { opsCounts, resetOpsCounts } from '../src/opsCounters';
import { createTicker } from '../src/scheduler/ticker';
import { createClock } from '../src/clock';
import type { Deps } from '../src/types';

const KEY = { STORE_KEY: '8f1c2d3e4a5b60718293a4b5c6d7e8f9a0b1c2d3e4f5061728394a5b6c7d8e9f' };
let dir = '';
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'stash-d5-')); resetOpsCounts(); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

function person(i: number) {
  return newUserState({
    userId: `u_${i}`, name: `P${i}`, phone: `+4477009${String(i).padStart(5, '0')}`, personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
  }, []);
}

function database(people = 50) {
  const file = join(dir, 'stash.sqlite');
  const s = createSqliteStore({ file, env: KEY, autoPrune: false });
  for (let i = 0; i < people; i++) s.put(person(i));
  return { file, store: s };
}

describe('D5 (OPS-4): the daily backup', () => {
  it('makes one checked copy a day after 03:00 UTC, beside the database, in a few milliseconds for a small one', () => {
    const { file, store } = database();
    const backups = join(dir, 'backups');
    const lines: string[] = [];
    const daily = createDailyBackup({ source: file, dir: backups, log: (l) => lines.push(l) });
    expect(daily.run(new Date(`2026-11-17T0${DAILY_BACKUP_HOUR_UTC - 1}:59:00Z`))).toBeNull(); // before the hour: nothing
    const made = daily.run(new Date('2026-11-17T03:00:30Z'));
    expect(made).toMatchObject({ users: 50, file: join(backups, 'daily-2026-11-17.sqlite') });
    expect(existsSync(made!.file)).toBe(true);
    // Measured: the event loop is held only while the copy is made. A 50-person database takes a few milliseconds.
    expect(made!.ms).toBeLessThan(500);
    // The rest of the day: nothing more, even from a second process (the file is named by the day).
    expect(daily.run(new Date('2026-11-17T23:59:00Z'))).toBeNull();
    expect(createDailyBackup({ source: file, dir: backups }).run(new Date('2026-11-17T12:00:00Z'))).toBeNull();
    expect(readdirSync(backups)).toEqual(['daily-2026-11-17.sqlite']);
    expect(opsCounts()).toMatchObject({ backups: 1, backupFailures: 0 });
    expect(lines[0]).toMatch(/^daily backup made in \d+ ms \(50 user\(s\)\)$/);
    // The copy is a full, readable Stash database (the same encrypted values: STORE_KEY opens it).
    store.close();
    const copy = createSqliteStore({ file: made!.file, env: KEY, autoPrune: false });
    expect(copy.list()).toHaveLength(50);
    copy.close();
  });

  it(`deletes backups older than ${BACKUP_KEEP_DAYS} days, keeps newer ones and anything that is not a Stash backup`, () => {
    const { file } = database(3);
    const backups = join(dir, 'backups');
    const daily = createDailyBackup({ source: file, dir: backups });
    daily.run(new Date('2026-10-01T04:00:00Z'));
    const old = join(backups, 'daily-2026-10-01.sqlite');
    utimesSync(old, new Date('2026-10-01T04:00:00Z'), new Date('2026-10-01T04:00:00Z'));
    copyFileSync(old, join(backups, 'daily-2026-11-10.sqlite'));
    const later = createDailyBackup({ source: file, dir: backups });
    const r = later.run(new Date('2026-11-17T04:00:00Z'));
    expect(r!.pruned).toEqual(['daily-2026-10-01.sqlite']);
    expect(readdirSync(backups).sort()).toEqual(['daily-2026-11-10.sqlite', 'daily-2026-11-17.sqlite']);
  });

  it('a failure is logged and counted once a day, never thrown and never retried every minute', () => {
    const lines: string[] = [];
    const daily = createDailyBackup({ source: join(dir, 'missing.sqlite'), dir: join(dir, 'backups'), log: (l) => lines.push(l) });
    expect(daily.run(new Date('2026-11-17T03:01:00Z'))).toBeNull();
    expect(daily.run(new Date('2026-11-17T03:02:00Z'))).toBeNull();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^daily backup failed: /);
    expect(opsCounts()).toMatchObject({ backups: 0, backupFailures: 1 });
  });

  it('runs off the real-time ticker, after the tick', async () => {
    const { file } = database(2);
    const ran: string[] = [];
    const daily = createDailyBackup({ source: file, dir: join(dir, 'backups') });
    const clock = createClock('2026-11-17T03:05:00Z');
    const deps = { store: createSqliteStore({ file: null, env: { SIMULATOR: '1' } }), clock, llm: null, send: (async () => ({})) as never } as unknown as Deps;
    const ticker = createTicker({ deps, afterTick: (at) => { ran.push(at.toISOString()); daily.run(at); } });
    await ticker.tick();
    expect(ran).toEqual(['2026-11-17T03:05:00.000Z']);
    expect(existsSync(join(dir, 'backups', 'daily-2026-11-17.sqlite'))).toBe(true);
  });
});

describe('D5 (OPS-4): a backup before a schema upgrade at start-up', () => {
  it('an older file is copied as it was before it is upgraded; a current file is not copied', () => {
    const { file, store } = database(4);
    store.close();
    const w = new (loadSqlite().DatabaseSync)(file);
    w.exec('DROP TABLE searched_prices');
    w.exec('PRAGMA user_version = 2');
    w.close();
    const warnings: string[] = [];
    const s = createSqliteStore({ file, env: KEY, autoPrune: false, onWarn: (m) => warnings.push(m), wallClock: () => new Date('2026-11-17T09:00:00Z') });
    expect(s.list()).toHaveLength(4);
    s.close();
    const copies = readdirSync(join(dir, 'backups'));
    expect(copies).toEqual(['pre-upgrade-v2-2026-11-17T09-00-00-000Z.sqlite']);
    const copy = new (loadSqlite().DatabaseSync)(join(dir, 'backups', copies[0]), { readOnly: true });
    expect((copy.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(2);
    expect((copy.prepare('SELECT count(*) AS n FROM users').get() as { n: number }).n).toBe(4);
    copy.close();
    expect(warnings.some((m) => m.startsWith('The database is being upgraded from version 2; a copy was saved first'))).toBe(true);
    // Opened again (now version 3): no second copy.
    createSqliteStore({ file, env: KEY, autoPrune: false }).close();
    expect(readdirSync(join(dir, 'backups'))).toHaveLength(1);
  });

  it('when the copy cannot be made, the database is not opened and not upgraded', () => {
    const { file, store } = database(1);
    store.close();
    const w = new (loadSqlite().DatabaseSync)(file);
    w.exec('DROP TABLE searched_prices');
    w.exec('PRAGMA user_version = 2');
    w.close();
    // The backup folder is a file: nothing can be written there.
    const blocked = join(dir, 'not-a-folder');
    copyFileSync(file, blocked);
    expect(() => createSqliteStore({ file, env: KEY, autoPrune: false, upgradeBackupDir: blocked })).toThrow(/backup could not be taken before upgrading/);
    const r = new (loadSqlite().DatabaseSync)(file, { readOnly: true });
    expect((r.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(2);
    r.close();
  });
});
