// The backup command's work (scripts/backup.ts): SQLite's own VACUUM INTO writes a consistent snapshot of the database,
// including anything still in the WAL, while the server keeps running. No key is needed: the copy holds the same encrypted values.
// Every table is in the copy: users, kv, events and (schema version 2, task 9.2) the shared price book.
import { chmodSync, existsSync, unlinkSync } from 'node:fs';
import { loadSqlite, StoreError } from './sqlite';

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
