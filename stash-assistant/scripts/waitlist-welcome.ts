// npm run waitlist:welcome            a DRY RUN: prints who would get what (numbers masked), sends nothing, saves nothing
// npm run waitlist:welcome -- --send  sends the ONE welcome to each paid-waitlist buyer not yet welcomed (task 8.9)
//
// Buyers come from Stripe (src/server/earlyAccessBuyers.ts, STRIPE_SECRET_KEY, read-only). Refunded buyers, buyers with no number and
// opted-out numbers are skipped. WhatsApp needs the approved template's SID (WA_TEMPLATE_WAITLIST_WELCOME_EN_GB / _EN), else no_template;
// iMessage needs LOOPMESSAGE_CAN_INITIATE=1, else cannot_initiate, and goes 2 minutes apart. Each send is claimed in the store first, so a
// re-run only sends to buyers not yet welcomed; one that timed out is never sent again (it may have arrived). Nothing goes in quiet hours.
//
// The ledger lives in the server's database (DATA_DB, default data/stash.sqlite, STORE_KEY), which only one process may open: stop the
// server first. The buyers NOT reached (email and reason, never a number) are written to data/waitlist-unreached.csv (gitignored).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRealClock } from '../src/clock';
import { listBuyers } from '../src/server/earlyAccessBuyers';
import { createSqliteStore, DATA_DB_ENV, StoreError, type SqliteStore } from '../src/store/sqlite';
import { runWelcome, unreachedCsv, welcomeReport } from '../src/waitlist/holding';
import { sealsWrites, writeSideFile } from '../src/store/sealedFile';

const env = process.env as Record<string, string | undefined>;
const args = process.argv.slice(2);
const unknown = args.filter((a) => a !== '--send');
if (unknown.length > 0) {
  console.error('Usage: npm run waitlist:welcome [-- --send]');
  process.exit(2);
}
const send = args.includes('--send');

const key = env.STRIPE_SECRET_KEY?.trim();
if (!key) {
  console.error('Add STRIPE_SECRET_KEY to stash-assistant/.env (a restricted read-only key is enough).');
  process.exit(1);
}

const ROOT = fileURLToPath(new URL('../', import.meta.url));
let store: SqliteStore;
try {
  store = createSqliteStore({ file: env[DATA_DB_ENV]?.trim() || join(ROOT, 'data', 'stash.sqlite'), env });
} catch (e) {
  console.error(e instanceof StoreError ? `${e.message} (Is the server running? Stop it first.)` : 'The database could not be opened.');
  process.exit(1);
}

let code = 0;
try {
  const buyers = await listBuyers(key);
  const run = await runWelcome({ buyers, store, clock: createRealClock(), env, send });
  console.log(welcomeReport(run));
  const out = join(ROOT, 'data', 'waitlist-unreached.csv');
  if (sealsWrites(env)) {
    // Security run S3.4 (SEAL_SIDE_FILES=1): the list holds emails, so it is sealed with STORE_KEY (store/sealedFile.ts), mode 600.
    writeSideFile(out, unreachedCsv(run), env);
    console.log(`Buyers not reached (email only, to email them instead): ${out} (sealed with STORE_KEY)`);
  } else {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, unreachedCsv(run));
    console.log(`Buyers not reached (email only, to email them instead): ${out}`);
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : 'The welcome run stopped.');
  code = 1;
} finally {
  store.close();
}
process.exit(code);
