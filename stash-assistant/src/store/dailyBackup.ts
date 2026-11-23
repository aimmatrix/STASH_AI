// Hardening D5 (OPS-4): one checked backup of the database a day, made in-process off the real-time ticker, beside the database (the same
// `backups` folder the by-hand `npm run backup` uses), and backups older than BACKUP_KEEP_DAYS are deleted (store/backup.ts).
//
// When: the first tick at or after DAILY_BACKUP_HOUR_UTC each UTC day (03:00 UTC: night in the UK, few texts). The file is named by the day,
// so a restart the same day does not make a second one. One try a day per process: a failure is logged and counted, never retried every
// minute.
//
// Cost: VACUUM INTO is synchronous in node:sqlite, so it holds the event loop for as long as the copy takes. That is milliseconds for a
// small database (test/hardenD5.spec.ts measures one); a database of a few hundred MB could take a second or more, during which a webhook
// waits (it is not lost: the provider's request is simply answered a little later). If the database grows that big, move the copy to a
// worker thread.
//
// Production readiness (23 Nov 2026):
//  - R6-15: the copy is written as daily-<day>.sqlite.tmp, checked, then renamed, so a crash mid-copy never leaves a half file under the
//    day's name (which would have blocked that day's backup for good). A .tmp left by a crash is removed before the next try.
//  - R6-4: no copy is made when the free space on the volume is under twice the database (one line, counted as a failed backup; the health
//    view degrades on the same rule), and `dailyKeepDays` (7 when an off-box copy is kept) shortens how long daily copies stay on the volume.
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { errorName } from '../log';
import { countOp } from '../opsCounters';
import { backupDatabase, pruneOldBackups } from './backup';
import { StoreError } from './sqlite';
import { BACKUP_KEEP_DAYS } from './retention';

export const DAILY_BACKUP_HOUR_UTC = 3;
/** The daily copies kept on the volume when an off-box copy is kept (R6-4); the 30-day history then lives off the volume. */
export const DAILY_KEEP_DAYS_WITH_OFFSITE = 7;

export interface DailyBackupResult { file: string; users: number; ms: number; pruned: string[] }

export interface DailyBackup {
  /** Makes today's backup if it is due and not made yet. Never throws. Null when nothing was made. */
  run(now: Date): DailyBackupResult | null;
}

/** Free bytes on the disk that holds `dir` (null when it cannot be read). */
export function freeBytesAt(dir: string): number | null {
  try {
    const s = statfsSync(dir);
    return Number(s.bavail) * Number(s.bsize);
  } catch {
    return null;
  }
}

/** The database's size on disk: the file and its write-ahead log. */
export function databaseBytes(file: string): number {
  let n = 0;
  for (const f of [file, `${file}-wal`]) { try { n += statSync(f).size; } catch { /* none */ } }
  return n;
}

export function createDailyBackup(o: {
  source: string | null; dir: string; log?: (line: string) => void; wallNow?: () => number;
  /** How long daily copies are kept on the volume (default BACKUP_KEEP_DAYS). */
  dailyKeepDays?: number;
  /** Told each verified copy (the off-box upload and the backup status use it). */
  onMade?: (r: DailyBackupResult, at: Date) => void;
  /** Free bytes where the copy goes (tests pass their own). Default: statfs of `dir`. */
  freeBytes?: (dir: string) => number | null;
}): DailyBackup {
  const wall = o.wallNow ?? Date.now;
  const free = o.freeBytes ?? freeBytesAt;
  let triedDay: string | null = null;
  return {
    run(now) {
      if (!o.source || now.getUTCHours() < DAILY_BACKUP_HOUR_UTC) return null;
      const day = now.toISOString().slice(0, 10); // the UTC day
      if (triedDay === day) return null;
      const dest = join(o.dir, `daily-${day}.sqlite`);
      if (existsSync(dest)) { triedDay = day; return null; }
      triedDay = day;
      const started = wall();
      const tmp = `${dest}.tmp`;
      try {
        mkdirSync(o.dir, { recursive: true });
        // A copy left half made by a crash (this day's or an earlier one): only this process writes these names.
        for (const name of readdirSync(o.dir)) if (/^daily-\d{4}-\d{2}-\d{2}\.sqlite\.tmp$/.test(name)) rmSync(join(o.dir, name), { force: true });
        const need = 2 * databaseBytes(o.source);
        const left = free(o.dir);
        if (left !== null && left < need) {
          countOp('backupFailures');
          o.log?.('daily backup skipped: the free space on the volume is under twice the database size. Make room or grow the volume.');
          return null;
        }
        const { users } = backupDatabase(o.source, tmp);
        renameSync(tmp, dest);
        const pruned = pruneOldBackups(o.dir, now, [dest, o.source], o.dailyKeepDays ?? BACKUP_KEEP_DAYS);
        const ms = wall() - started;
        countOp('backups');
        o.log?.(`daily backup made in ${ms} ms (${users} user(s))${pruned.length ? `; ${pruned.length} old backup(s) deleted` : ''}`);
        const result = { file: dest, users, ms, pruned };
        try { o.onMade?.(result, now); } catch { /* a listener never undoes a backup */ }
        return result;
      } catch (err) {
        try { rmSync(tmp, { force: true }); } catch { /* none was made */ }
        countOp('backupFailures');
        o.log?.(`daily backup failed: ${err instanceof StoreError ? err.message : errorName(err)}`);
        return null;
      }
    },
  };
}
