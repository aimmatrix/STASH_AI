// Production readiness (23 Nov 2026): the daily backup is written under a temporary name and renamed once checked (R6-15), is skipped
// when the volume is nearly full and keeps 7 daily copies when an off-box copy is kept (R6-4), the rekey's copy lands in backups/ where it
// is pruned (R6-4 / R6-18), and the last verified backup times survive a restart (R6-1, R6-7). Real SQLite files; no network.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { opsCounts, resetOpsCounts } from '../src/opsCounters';
import { pruneOldBackups } from '../src/store/backup';
import { createBackupStatus, BACKUP_STATUS_FILE } from '../src/store/backupStatus';
import { DAILY_KEEP_DAYS_WITH_OFFSITE, createDailyBackup } from '../src/store/dailyBackup';
import { rekeyDatabase } from '../src/store/rekey';
import { createSqliteStore } from '../src/store/sqlite';
import { newUserState } from '../src/store/store';

const KEY = { STORE_KEY: '8f1c2d3e4a5b60718293a4b5c6d7e8f9a0b1c2d3e4f5061728394a5b6c7d8e9f' };
let dir = '';
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'stash-pr-backup-')); resetOpsCounts(); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

function database(env: Record<string, string> = KEY): string {
  const file = join(dir, 'stash.sqlite');
  const s = createSqliteStore({ file, env, autoPrune: false });
  for (let i = 0; i < 5; i++) {
    s.put(newUserState({ userId: `u_${i}`, name: 'P', phone: `+44770090000${i}`, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []));
  }
  s.close();
  return file;
}
const DAY = new Date('2026-11-23T03:01:00Z');

describe('R6-15: written under a temporary name, renamed once checked', () => {
  it('a half copy left by a crash (the day\'s .tmp) no longer blocks the day: it is removed and the backup is made', () => {
    const file = database();
    const backups = join(dir, 'backups');
    mkdirSync(backups);
    writeFileSync(join(backups, 'daily-2026-11-23.sqlite.tmp'), 'half a copy');
    writeFileSync(join(backups, 'daily-2026-11-20.sqlite.tmp'), 'an older half copy');
    const made = createDailyBackup({ source: file, dir: backups }).run(DAY);
    expect(made?.users).toBe(5);
    expect(readdirSync(backups).sort()).toEqual(['daily-2026-11-23.sqlite']);
  });

  it('a copy that fails its check leaves nothing under the day\'s name, so the next start tries again', () => {
    const backups = join(dir, 'backups');
    const lines: string[] = [];
    // Not a database: the copy fails.
    writeFileSync(join(dir, 'stash.sqlite'), 'not a database');
    expect(createDailyBackup({ source: join(dir, 'stash.sqlite'), dir: backups, log: (l) => lines.push(l) }).run(DAY)).toBeNull();
    expect(existsSync(join(backups, 'daily-2026-11-23.sqlite'))).toBe(false);
    expect(readdirSync(backups)).toEqual([]);
    expect(opsCounts().backupFailures).toBe(1);
  });
});

describe('R6-4: disk space and how many copies stay on the volume', () => {
  it('free space under twice the database: no copy, one line, counted as a failed backup', () => {
    const file = database();
    const backups = join(dir, 'backups');
    const lines: string[] = [];
    const r = createDailyBackup({ source: file, dir: backups, log: (l) => lines.push(l), freeBytes: () => 100 }).run(DAY);
    expect(r).toBeNull();
    expect(existsSync(join(backups, 'daily-2026-11-23.sqlite'))).toBe(false);
    expect(lines).toEqual(['daily backup skipped: the free space on the volume is under twice the database size. Make room or grow the volume.']);
    expect(opsCounts().backupFailures).toBe(1);
    // Room again (a new process, a new day's try): made.
    expect(createDailyBackup({ source: file, dir: backups, freeBytes: () => 1e12 }).run(DAY)?.users).toBe(5);
  });

  it('with an off-box copy, daily copies stay 7 days; by-hand and pre-upgrade copies still 30', () => {
    const file = database();
    const backups = join(dir, 'backups');
    mkdirSync(backups);
    const made = createDailyBackup({ source: file, dir: join(dir, 'tmp-src') }).run(new Date('2026-11-01T04:00:00Z'))!;
    const old = (name: string, daysAgo: number) => {
      const f = join(backups, name);
      copyFileSync(made.file, f);
      const t = (DAY.getTime() - daysAgo * 86_400_000) / 1000;
      utimesSync(f, t, t);
    };
    old('daily-2026-11-15.sqlite', 8);
    old('daily-2026-11-18.sqlite', 5);
    old('2026-11-14.sqlite', 9); // a by-hand backup
    old('pre-upgrade-v2-2026-11-10.sqlite', 13);
    const r = createDailyBackup({ source: file, dir: backups, dailyKeepDays: DAILY_KEEP_DAYS_WITH_OFFSITE, onMade: () => {} }).run(DAY)!;
    expect(r.pruned).toEqual(['daily-2026-11-15.sqlite']);
    expect(readdirSync(backups).sort()).toEqual(['2026-11-14.sqlite', 'daily-2026-11-18.sqlite', 'daily-2026-11-23.sqlite', 'pre-upgrade-v2-2026-11-10.sqlite']);
    // Without it (no off-box copy), 30 days as before.
    expect(pruneOldBackups(backups, DAY, [])).toEqual([]);
  });

  it('onMade hears each verified copy (the off-box upload and the status file use it)', () => {
    const file = database();
    const seen: string[] = [];
    createDailyBackup({ source: file, dir: join(dir, 'backups'), onMade: (r, at) => seen.push(`${r.file.split('/').pop()} ${at.toISOString()}`) }).run(DAY);
    expect(seen).toEqual(['daily-2026-11-23.sqlite 2026-11-23T03:01:00.000Z']);
  });

  it('the rekey\'s copy of every record under the old key goes into backups/, where the prune deletes it like any backup', () => {
    const OLD = { STORE_KEY: 'a1'.repeat(32), BANK_TOKEN_KEY: 'b2'.repeat(32) };
    const file = database(OLD);
    const r = rekeyDatabase({ file, env: { ...OLD, STORE_KEY_NEXT: 'c3'.repeat(32), BANK_TOKEN_KEY_NEXT: 'd4'.repeat(32) }, now: () => new Date('2026-11-23T05:00:00Z') });
    expect(r.backup).toBe(join(dir, 'backups', 'stash.sqlite.pre-rekey-2026-11-23T05-00-00-000Z'));
    expect(existsSync(r.backup)).toBe(true);
    expect(readdirSync(dir).filter((n) => n.includes('pre-rekey'))).toEqual([]);
    // (The copy's age is its real file time, so "later" is counted from the real clock: a fixed date here stopped being 30 days away on 2 Dec 2026.)
    expect(pruneOldBackups(join(dir, 'backups'), new Date(Date.now() + 29 * 24 * 60 * 60 * 1000), [])).toEqual([]);
    expect(pruneOldBackups(join(dir, 'backups'), new Date(Date.now() + 31 * 24 * 60 * 60 * 1000), [])).toEqual(['stash.sqlite.pre-rekey-2026-11-23T05-00-00-000Z']);
  });
});

describe('R6-1 / R6-7: the last verified times survive a restart', () => {
  it('kept in backup-status.json; a server with older daily backups starts from the newest one', () => {
    const backups = join(dir, 'backups');
    mkdirSync(backups);
    writeFileSync(join(backups, 'daily-2026-11-21.sqlite'), 'x');
    const t = new Date('2026-11-21T03:00:05Z').getTime() / 1000;
    utimesSync(join(backups, 'daily-2026-11-21.sqlite'), t, t);
    const file = join(dir, BACKUP_STATUS_FILE);
    const a = createBackupStatus({ file, backupsDir: backups, now: () => new Date('2026-11-23T10:00:00Z') });
    expect(a.read()).toEqual({ since: '2026-11-23T10:00:00.000Z', localAt: '2026-11-21T03:00:05.000Z' });
    a.record({ offsiteAt: '2026-11-23T03:02:00.000Z', offsiteFile: 'daily-2026-11-23.sqlite', localAt: '2026-11-23T03:01:00.000Z' });
    const b = createBackupStatus({ file, backupsDir: backups, now: () => new Date('2026-11-24T10:00:00Z') });
    expect(b.read()).toEqual({ since: '2026-11-23T10:00:00.000Z', localAt: '2026-11-23T03:01:00.000Z', offsiteAt: '2026-11-23T03:02:00.000Z', offsiteFile: 'daily-2026-11-23.sqlite' });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ offsiteFile: 'daily-2026-11-23.sqlite' });
    // A damaged file reads as new, never a throw.
    writeFileSync(file, '{not json');
    expect(createBackupStatus({ file, now: () => new Date('2026-11-25T00:00:00Z') }).read()).toEqual({ since: '2026-11-25T00:00:00.000Z' });
  });
});
