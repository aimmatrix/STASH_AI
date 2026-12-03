// One-shot operator script: write the held (never sent) welcome of everyone who has not texted Stash yet again, with today's words
// (brain/heldIntro.ts). Owner, 3 Dec 2026: team testers signed up before TRIAL_DAYS=30 and the beta line about bank transfers.
//
//   [REFRESH_CONFIRM=1] bash scripts/run.sh scripts/refresh-held-intro.ts
//
// Without REFRESH_CONFIRM=1 it is a DRY RUN: nothing is written. With it, the server must be stopped (the database lock refuses
// otherwise), so run it as RUN_BEFORE_START. A backup copy of the database is made beside it first.
// It prints counts and masked user ids only (never a number, name or the words).
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { refreshHeldIntro } from '../src/brain/heldIntro';
import { maskUserId } from '../src/log';
import { backupDatabase } from '../src/store/backup';
import { createSqliteStore, DATA_DB_ENV, readRecordsFromFile, StoreError } from '../src/store/sqlite';

const env = process.env as Record<string, string | undefined>;
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const file = env[DATA_DB_ENV]?.trim() || join(ROOT, 'data', 'stash.sqlite');
const confirm = env.REFRESH_CONFIRM === '1';

function stop(message: string): never { console.error(message); process.exit(1); }

try {
  if (!existsSync(file)) stop('Refused: there is no database at DATA_DB. Nothing was written.');
  const { users } = readRecordsFromFile(file, env);
  const todo = users.filter((u) => refreshHeldIntro(structuredClone(u), env) > 0).map((u) => u.profile.userId);
  console.log(`${users.length} user(s); ${todo.length} with a held welcome to write again.`);
  if (todo.length === 0) { console.log('Nothing to do. Nothing was written.'); process.exit(0); }
  if (!confirm) { console.log('DRY RUN: set REFRESH_CONFIRM=1 to write them.'); process.exit(0); }
  const backup = join(dirname(file), `refresh-intro-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`);
  const b = backupDatabase(file, backup);
  console.log(`Backed up ${b.users} user(s) first to ${backup} (integrity: ok).`);
  const store = createSqliteStore({ file, env, autoPrune: false });
  try {
    for (const id of todo) {
      const st = store.require(id);
      const n = refreshHeldIntro(st, env);
      store.put(st);
      console.log(`User ${maskUserId(id)}: ${n} held welcome written again.`);
    }
  } finally {
    store.close();
  }
} catch (e) {
  stop(e instanceof StoreError ? e.message : `Stopped with an error (${(e as Error)?.name ?? 'unknown'}). Nothing was changed unless it says otherwise above.`);
}
