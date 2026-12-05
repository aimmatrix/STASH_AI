// One-shot operator script (owner, 5 Dec 2026): give named people a set number of free days from now (brain/trialByHand.ts).
//
//   TRIAL_SET="+447700900001=14,+447700900002=14" [TRIAL_SET_CONFIRM=1] bash scripts/run.sh scripts/set-trial.ts
//
// Without TRIAL_SET_CONFIRM=1 it is a DRY RUN: nothing is written. With it, the server must be stopped (the database lock refuses
// otherwise), so run it as RUN_BEFORE_START. A backup copy of the database is made beside it first.
// It prints masked user ids and end dates only (never a number or name).
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTrialSet, setTrialByHand } from '../src/brain/trialByHand';
import { maskUserId } from '../src/log';
import { backupDatabase } from '../src/store/backup';
import { normalisePhone } from '../src/store/store';
import { createSqliteStore, DATA_DB_ENV, readRecordsFromFile, StoreError } from '../src/store/sqlite';

const env = process.env as Record<string, string | undefined>;
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const file = env[DATA_DB_ENV]?.trim() || join(ROOT, 'data', 'stash.sqlite');
const confirm = env.TRIAL_SET_CONFIRM === '1';

function stop(message: string): never { console.error(message); process.exit(1); }

try {
  if (!existsSync(file)) stop('Refused: there is no database at DATA_DB. Nothing was written.');
  const wanted = parseTrialSet(env.TRIAL_SET);
  const { users } = readRecordsFromFile(file, env);
  const plan = wanted.map(([phone, days]) => {
    const u = users.find((x) => x.profile.phone && normalisePhone(x.profile.phone) === normalisePhone(phone));
    if (!u) stop(`Refused: a number in TRIAL_SET has no account (${phone.slice(0, 5)}…). Nothing was written.`);
    return { id: u.profile.userId, days };
  });
  for (const x of plan) console.log(`User ${maskUserId(x.id)}: ${x.days} days from now.`);
  if (!confirm) { console.log('DRY RUN: set TRIAL_SET_CONFIRM=1 to write them.'); process.exit(0); }
  const backup = join(dirname(file), `set-trial-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`);
  const b = backupDatabase(file, backup);
  console.log(`Backed up ${b.users} user(s) first to ${backup} (integrity: ok).`);
  const store = createSqliteStore({ file, env, autoPrune: false });
  try {
    const now = new Date();
    for (const x of plan) {
      const st = store.require(x.id);
      const done = setTrialByHand(st, x.days, now, env);
      if (done) store.put(st);
      console.log(done ? `User ${maskUserId(x.id)}: free until ${st.profile.trialEndsAt}.` : `User ${maskUserId(x.id)}: left alone (has paid or is a founder).`);
    }
  } finally {
    store.close();
  }
} catch (e) {
  stop(e instanceof StoreError ? e.message : `Stopped: ${(e as Error)?.message ?? 'unknown error'}. Nothing was changed unless it says otherwise above.`);
}
