// npm run rekey -- <db> [--backup <path>]
// Security run S5.1: replaces STORE_KEY and/or BANK_TOKEN_KEY (and ANALYTICS_KEY when asked) without losing the data (src/store/rekey.ts).
//
// 1. Stop the server (the rekey takes the database lock and refuses while the server holds it).
// 2. Keep the current keys in STORE_KEY / BANK_TOKEN_KEY / ANALYTICS_KEY and put the new ones in STORE_KEY_NEXT / BANK_TOKEN_KEY_NEXT /
//    ANALYTICS_KEY_NEXT (any one or more; `openssl rand -hex 32` for the first two).
// 3. Run this. It backs the database up first (refuses if it cannot), re-seals everything in one transaction, checks it opens with the
//    new keys, and prints counts only.
// 4. Move the new keys into STORE_KEY / BANK_TOKEN_KEY / ANALYTICS_KEY, remove the *_NEXT values, and start the server.
// The backup is sealed with the OLD keys: keep them with it until the new start is confirmed, then delete both.
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buyersFile } from '../src/server/foundersRefresh';
import { rekeyDatabase, RekeyError } from '../src/store/rekey';
import { StoreError } from '../src/store/sqlite';

const args = process.argv.slice(2);
const file = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--backup');
const bi = args.indexOf('--backup');
const backupTo = bi >= 0 ? args[bi + 1] : undefined;
if (!file || (bi >= 0 && !backupTo)) {
  console.error('Usage: npm run rekey -- <db> [--backup <path>]   (stop the server first; the new keys go in STORE_KEY_NEXT / BANK_TOKEN_KEY_NEXT / ANALYTICS_KEY_NEXT)');
  process.exit(2);
}
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const env = process.env as Record<string, string | undefined>;
// The side files the server seals with STORE_KEY (server/index.ts, security run S3.4): keep this list in step with it.
const sideFiles = [join(ROOT, 'data', 'waitlist.json'), buyersFile(env), join(ROOT, 'data', 'waitlist-unreached.csv')];

try {
  const r = rekeyDatabase({ file, env, sideFiles, ...(backupTo ? { backupTo } : {}) });
  console.log(`Backup (sealed with the OLD keys): ${r.backup}`);
  console.log(`Rekeyed ${r.users} record(s) in one transaction and opened them again with the new keys.`);
  if (r.storeKeyChanged) console.log(`STORE_KEY: every record, the key check and the meta re-sealed; ${r.priceContributors} price book contributor key(s) remade (${r.priceContributorsKept} of people no longer here kept as they were).`);
  if (r.bankKeyChanged) console.log(`BANK_TOKEN_KEY: ${r.bankSealed} sealed bank value(s) re-sealed${r.bankUnreadable ? `; ${r.bankUnreadable} did not open with the old key and were left as they were (the server could not read them either)` : ''}.`);
  if (r.analyticsKeyChanged) {
    console.log(`Analytics user keys: ${r.eventsRemapped} event(s) moved to the new key; ${r.eventsKept} event(s) of people no longer here keep the old one and no longer join to new events.`);
    console.log('Once-only event keys could not be remade: an action already counted once may be counted once more.');
  }
  if (r.storeKeyChanged) console.log(`Side files re-sealed: ${r.sideFilesResealed}.`);
  if (r.sideFilesLeft.length) console.log(`Side files still sealed with the OLD key (their new copy is beside them as *.rekey-tmp; rename it over the file): ${r.sideFilesLeft.join(', ')}`);
  if (!r.vacuumed) console.log('The database could not be rebuilt after the rekey, or another program was reading it: pages sealed with the OLD keys may remain in the file until the server next opens and closes it cleanly. The data itself is rekeyed.');
  console.log('Next: put the new keys in STORE_KEY / BANK_TOKEN_KEY / ANALYTICS_KEY, remove the *_NEXT values, start the server, then delete the backup and the old keys.');
} catch (e) {
  console.error(e instanceof RekeyError || e instanceof StoreError ? e.message : 'The rekey failed unexpectedly. Check the database still opens with the old keys; the backup is beside it.');
  process.exit(1);
}
