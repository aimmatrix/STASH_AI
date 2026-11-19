// One-shot operator script: reset the DEMO server's one account to a synthetic persona with two made-up banks.
//
//   DEMO_SEED_PHONE=+44... [DEMO_SEED_PERSONA=sam] [DEMO_SEED_CONFIRM=1] bash scripts/run.sh scripts/seed-demo-persona.ts
//
// Without DEMO_SEED_CONFIRM=1 it is a DRY RUN: the database is opened read-only, nothing is written, and it prints what it would do.
// With it: the server must be stopped (the database lock makes this refuse while the server holds it), as for RUN_BEFORE_START.
// A backup copy of the database is made beside it first (still encrypted with the same STORE_KEY).
// DATA_DB and STORE_KEY are read exactly as the server and scripts/backup.ts read them (default data/stash.sqlite).
//
// WHY THIS IS SAFE (the full reasoning is in src/fixtures/demoSeed.ts):
//  - it refuses, writing nothing, unless every bank provider setting is a sandbox one (PLAID_ENV and TRUELAYER_ENV unset or "sandbox",
//    MONO_SECRET_KEY unset or a test key): made-up money can then never sit beside a real bank account, the same rule as
//    src/server/liveGuard.ts and the "made-up money can never reach a real account" rule of src/bank/index.ts;
//  - the persona's banks are provider 'demo' with no credential, so no provider is ever called and send money cannot start;
//  - exactly one user, found by their full number, is changed; none or more than one is a refusal; no other user is touched;
//  - running it again on an account it already seeded writes nothing and says so;
//  - it prints counts, a masked user id and the fixture's bank names only (never a number, name, token or key). It sends no message:
//    the welcome waits for the person's next text.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRealClock } from '../src/clock';
import { planDemoSeed, seedDemoPersona, checkDemoSeedInput, type DemoSeedInput } from '../src/fixtures/demoSeed';
import { backupDatabase } from '../src/store/backup';
import { createSqliteStore, DATA_DB_ENV, readRecordsFromFile, StoreError } from '../src/store/sqlite';

const env = process.env as Record<string, string | undefined>;
const input: DemoSeedInput = { phone: env.DEMO_SEED_PHONE, persona: env.DEMO_SEED_PERSONA, confirm: env.DEMO_SEED_CONFIRM, env };
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const file = env[DATA_DB_ENV]?.trim() || join(ROOT, 'data', 'stash.sqlite');

function finish(r: Awaited<ReturnType<typeof seedDemoPersona>>): never {
  if (!r.ok) { console.error(r.message); process.exit(1); }
  for (const line of r.lines) console.log(line);
  process.exit(0);
}

try {
  // The settings, number and persona first: a refusal there never opens the database.
  const pre = checkDemoSeedInput(input);
  if ('ok' in pre) finish(pre);
  if (!existsSync(file)) { console.error('Refused: there is no database at DATA_DB. Nothing was written.'); process.exit(1); }
  if (input.confirm !== '1') {
    const { users } = readRecordsFromFile(file, env);
    finish(planDemoSeed(users, input));
  }
  // Check against a read-only copy first, so a refusal or an "already seeded" makes no backup and takes no lock.
  const { users } = readRecordsFromFile(file, env);
  const plan = planDemoSeed(users, { ...input, confirm: undefined });
  if (!plan.ok || plan.done === 'already') finish(plan);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backup = join(dirname(file), `demo-seed-backup-${stamp}.sqlite`);
  const b = backupDatabase(file, backup);
  console.log(`Backed up ${b.users} user(s) first to ${backup} (integrity: ok).`);
  const store = createSqliteStore({ file, env, autoPrune: false });
  try {
    const r = await seedDemoPersona({ store, clock: createRealClock() }, input);
    store.close();
    finish(r);
  } catch (e) {
    store.close();
    throw e;
  }
} catch (e) {
  console.error(e instanceof StoreError ? e.message : 'The seed stopped with an error. Nothing was changed unless it says otherwise above; the backup is beside the database.');
  process.exit(1);
}
