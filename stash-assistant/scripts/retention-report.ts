// npm run retention:report [-- <database>]
// Security run S3.0: what the record retention (RECORD_RETENTION=1, src/store/recordRetention.ts) WOULD remove, as counts only: how many
// records have message text older than the limit, bank rows older than the limit, and how many are lapsed, by reason, and why the rest
// are kept. No name, number, email or id is printed. It works with the switch off (it never deletes anything).
//
// The database is opened READ-ONLY (no lock, nothing written: safe while the server runs) and needs STORE_KEY, like the server.
// DATA_DB (from .env) is the database; the default is data/stash.sqlite. The time counted from is the earlier of now and the
// simulator clock saved in the database (the same rule as the server's pruning).
//
// RUNBOOK (S7.1): run this report and take a backup (npm run backup) before the first deploy with RECORD_RETENTION=1.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readRecordsFromFile } from '../src/store/sqlite';
import { retentionNow } from '../src/store/retention';
import { formatRetentionReport, retentionReport } from '../src/store/recordRetention';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const env = process.env as Record<string, string | undefined>;
const source = process.argv[2] || env.DATA_DB?.trim() || join(ROOT, 'data', 'stash.sqlite');
if (!existsSync(source)) {
  console.error(`There is no database at ${source}.`);
  process.exit(1);
}
try {
  const { users, meta } = readRecordsFromFile(source, env);
  const now = retentionNow(meta, new Date());
  if (!now) throw new Error('The time could not be read, so nothing was counted.');
  console.log(formatRetentionReport(retentionReport(users, now, env)));
} catch (e) {
  console.error(e instanceof Error ? e.message : 'The report could not be made.');
  process.exit(1);
}
