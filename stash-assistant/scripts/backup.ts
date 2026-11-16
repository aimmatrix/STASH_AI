// npm run backup -- <dest>
// A consistent copy of the live database (SQLite's VACUUM INTO: safe while the server runs, WAL included), checked after
// it is made. The copy is still encrypted: restoring it needs the same STORE_KEY. Refuses to overwrite an existing file.
// Then deletes the Stash backups in the same folder that are older than BACKUP_KEEP_DAYS (store/backup.ts pruneOldBackups).
// DATA_DB (from .env) is the database; the default is data/stash.sqlite.
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { backupDatabase, pruneOldBackups } from '../src/store/backup';
import { BACKUP_KEEP_DAYS } from '../src/store/retention';

const dest = process.argv[2];
if (!dest) {
  console.error('Usage: npm run backup -- <dest>');
  process.exit(2);
}
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const source = process.env.DATA_DB?.trim() || join(ROOT, 'data', 'stash.sqlite');
if (!existsSync(source)) {
  console.error(`There is no database at ${source}.`);
  process.exit(1);
}
try {
  mkdirSync(dirname(dest), { recursive: true });
  const r = backupDatabase(source, dest);
  console.log(`Backed up ${r.users} user(s) to ${dest} (integrity: ok).`);
  // Run 9 task 24.1: Stash backups in the same folder older than BACKUP_KEEP_DAYS are deleted (never the new one or the live database).
  const gone = pruneOldBackups(dirname(dest), new Date(), [dest, source]);
  if (gone.length) console.log(`Deleted ${gone.length} backup(s) older than ${BACKUP_KEEP_DAYS} days.`);
} catch (e) {
  console.error(e instanceof Error ? e.message : 'The backup failed.');
  process.exit(1);
}
