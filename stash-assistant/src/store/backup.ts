// The backup command's work (scripts/backup.ts): SQLite's own VACUUM INTO writes a consistent snapshot of the database,
// including anything still in the WAL, while the server keeps running. No key is needed: the copy holds the same encrypted values.
// Every table is in the copy: users, kv, events and (schema version 2, task 9.2) the shared price book.
import { chmodSync, closeSync, existsSync, lstatSync, openSync, readdirSync, readSync, realpathSync, unlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadSqlite, StoreError } from './sqlite';
import { BACKUP_KEEP_DAYS } from './retention';

export function backupDatabase(source: string, dest: string): { users: number } {
  if (existsSync(dest)) throw new StoreError(`${dest} already exists, so nothing was backed up. Choose a new file name.`);
  const { DatabaseSync } = loadSqlite();
  const src = new DatabaseSync(source);
  try {
    src.exec('PRAGMA busy_timeout = 5000');
    src.prepare('VACUUM INTO ?').run(dest);
  } catch {
    try { unlinkSync(dest); } catch { /* none was made */ }
    throw new StoreError('The backup could not be made (is the source a Stash database?), so no copy was kept.');
  } finally {
    src.close();
  }
  chmodSync(dest, 0o600);
  // Check the copy opens and holds the same people before saying it worked.
  const copy = new DatabaseSync(dest, { readOnly: true });
  try {
    const check = copy.prepare('PRAGMA integrity_check').all() as { integrity_check: string }[];
    if (check.length !== 1 || check[0].integrity_check !== 'ok') throw new StoreError('The backup copy failed its integrity check, so it was removed.');
    const users = (copy.prepare('SELECT count(*) AS n FROM users').get() as { n: number }).n;
    // From schema version 2 the copy must hold the shared price book too (VACUUM INTO copies every table; this checks it is readable).
    const version = (copy.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
    if (version >= 2) copy.prepare('SELECT count(*) AS n FROM price_book').get();
    return { users };
  } catch (e) {
    copy.close();
    try { unlinkSync(dest); } catch { /* best effort */ }
    throw e instanceof StoreError ? e : new StoreError('The backup copy could not be checked, so it was removed.');
  } finally {
    try { copy.close(); } catch { /* closed above */ }
  }
}

// ---- run 9 task 24.1: old backups are deleted (privacy policy sections 3 and 6) -------------------------------------------------

const SQLITE_MAGIC = 'SQLite format 3\u0000';

/** True when the file is a Stash database (a backup): SQLite's header, and the users, kv and events tables. Never throws. */
function isStashBackup(file: string): boolean {
  try {
    const fd = openSync(file, 'r');
    const head = Buffer.alloc(16);
    try { readSync(fd, head, 0, 16, 0); } finally { closeSync(fd); }
    if (head.toString('latin1') !== SQLITE_MAGIC) return false;
    const { DatabaseSync } = loadSqlite();
    const db = new DatabaseSync(file, { readOnly: true });
    try {
      const names = new Set((db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((r) => r.name));
      return names.has('users') && names.has('kv') && names.has('events');
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

/**
 * Deletes the Stash backups in `dir` last changed more than BACKUP_KEEP_DAYS before `now`. The backup command runs it after each
 * backup, on the folder it wrote to. FAIL-SAFE: only a plain file that opens as a Stash database (SQLite header plus the users, kv and
 * events tables) is ever deleted; anything else in the folder, any file it cannot read, a link, a database with a lock file or a
 * write-ahead log beside it (a live one), and the paths in `keep` (the new backup, the live database) are left alone. A file that cannot be deleted is skipped. Returns the names deleted.
 */
/** The daily backups the server makes (store/dailyBackup.ts). */
export const DAILY_BACKUP_NAME = /^daily-\d{4}-\d{2}-\d{2}\.sqlite$/;

/**
 * `dailyKeepDays` (production readiness, R6-4): the daily copies are kept this many days instead (7 when an off-box copy is kept,
 * store/offsite.ts); every other backup in the folder still keeps BACKUP_KEEP_DAYS. It can only shorten the keeping time of a daily copy.
 */
export function pruneOldBackups(dir: string, now: Date, keep: readonly string[] = [], dailyKeepDays: number = BACKUP_KEEP_DAYS): string[] {
  if (!Number.isFinite(now.getTime())) return [];
  const cutoff = now.getTime() - BACKUP_KEEP_DAYS * 24 * 60 * 60 * 1000;
  const dailyDays = Number.isFinite(dailyKeepDays) && dailyKeepDays >= 1 ? Math.min(dailyKeepDays, BACKUP_KEEP_DAYS) : BACKUP_KEEP_DAYS;
  const dailyCutoff = now.getTime() - dailyDays * 24 * 60 * 60 * 1000;
  const real = (p: string): string => { try { return realpathSync(p); } catch { return resolve(p); } };
  const kept = new Set(keep.flatMap((p) => [resolve(p), real(p)]));
  let names: string[];
  try { names = readdirSync(dir); } catch { return []; }
  const gone: string[] = [];
  for (const name of names) {
    const file = resolve(join(dir, name));
    if (kept.has(file) || kept.has(real(file)) || /-(?:wal|shm|journal)$/.test(name) || name.endsWith('.lock')) continue;
    // A database with a lock or a write-ahead log beside it is a live one, never a backup (VACUUM INTO leaves neither).
    if (existsSync(`${file}.lock`) || existsSync(`${file}-wal`)) continue;
    try {
      const st = lstatSync(file);
      if (!st.isFile() || st.mtimeMs >= (DAILY_BACKUP_NAME.test(name) ? dailyCutoff : cutoff)) continue;
    } catch { continue; }
    if (!isStashBackup(file)) continue;
    try { unlinkSync(file); gone.push(name); } catch { /* left for the next run */ }
  }
  return gone;
}
