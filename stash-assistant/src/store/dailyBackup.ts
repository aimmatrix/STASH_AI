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
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { errorName } from '../log';
import { countOp } from '../opsCounters';
import { backupDatabase, pruneOldBackups } from './backup';
import { StoreError } from './sqlite';

export const DAILY_BACKUP_HOUR_UTC = 3;

export interface DailyBackupResult { file: string; users: number; ms: number; pruned: string[] }

export interface DailyBackup {
  /** Makes today's backup if it is due and not made yet. Never throws. Null when nothing was made. */
  run(now: Date): DailyBackupResult | null;
}

export function createDailyBackup(o: { source: string | null; dir: string; log?: (line: string) => void; wallNow?: () => number }): DailyBackup {
  const wall = o.wallNow ?? Date.now;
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
      try {
        mkdirSync(o.dir, { recursive: true });
        const { users } = backupDatabase(o.source, dest);
        const pruned = pruneOldBackups(o.dir, now, [dest, o.source]);
        const ms = wall() - started;
        countOp('backups');
        o.log?.(`daily backup made in ${ms} ms (${users} user(s))${pruned.length ? `; ${pruned.length} old backup(s) deleted` : ''}`);
        return { file: dest, users, ms, pruned };
      } catch (err) {
        countOp('backupFailures');
        o.log?.(`daily backup failed: ${err instanceof StoreError ? err.message : errorName(err)}`);
        return null;
      }
    },
  };
}
