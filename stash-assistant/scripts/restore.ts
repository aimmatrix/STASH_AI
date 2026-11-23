// npm run restore -- <backup file>
// Puts a backup in place of the database (store/restore.ts): checks it opens with the current STORE_KEY, refuses while the server holds
// the database, moves the live file and its -wal, -shm and -journal aside (never deletes them), copies the backup in and checks it.
// DATA_DB (from .env) is the database; the default is data/stash.sqlite. Stop the server first (docs/security-runbook.md, restore).
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { restoreDatabase } from '../src/store/restore';
import { StoreError } from '../src/store/sqlite';

const backup = process.argv[2];
if (!backup) {
  console.error('Usage: npm run restore -- <backup file>   (stop the server first)');
  process.exit(2);
}
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const file = process.env.DATA_DB?.trim() || join(ROOT, 'data', 'stash.sqlite');
try {
  const r = restoreDatabase({ backup, file, env: process.env as Record<string, string | undefined> });
  console.log(`Restored ${r.users} user(s) into ${r.restored} (integrity: ok).`);
  if (r.movedAside.length) console.log(`The files it replaced were moved aside, not deleted: ${r.movedAside.join(', ')}`);
  console.log('Next: start the server. Anyone deleted since this backup was made is removed again before anything is sent (erasures.log).');
} catch (e) {
  console.error(e instanceof StoreError ? e.message : 'The restore failed; nothing was changed.');
  process.exit(1);
}
