// npm run lockdown -- <db> [--yes] [--notify]
// Security run S5.2: the emergency stop for a suspected break-in (src/server/lockdown.ts).
//
// Without --yes: reads the database READ-ONLY (no lock, nothing written, no provider called) and prints what it would do.
// With --yes: stop the server first (the database lock makes this refuse while the server holds it). Ends every bank link at its
// provider and clears its credential, ends every link, pay, split and verify token, and prints counts and the next steps.
// It sends no message. --notify (only with --yes; off by default) queues the usual "link your bank once more" text for the scheduler.
// Needs STORE_KEY and BANK_TOKEN_KEY (from .env) and the bank providers' settings, like the server.
import { existsSync } from 'node:fs';
import { createProviders } from '../src/bank';
import { createVault } from '../src/bank/vault';
import { LOCKDOWN_NEXT_STEPS, planLockdown, runLockdown, type LockdownCounts } from '../src/server/lockdown';
import { createSqliteStore, readRecordsFromFile, StoreError } from '../src/store/sqlite';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const yes = args.includes('--yes');
const notify = args.includes('--notify');
const unknown = args.filter((a) => a.startsWith('--') && a !== '--yes' && a !== '--notify');
if (!file || unknown.length > 0 || (notify && !yes)) {
  console.error('Usage: npm run lockdown -- <db> [--yes] [--notify]   (without --yes it only says what it would do; --notify needs --yes)');
  process.exit(2);
}
if (!existsSync(file)) {
  console.error('There is no database at that path.');
  process.exit(1);
}
const env = process.env as Record<string, string | undefined>;

const tokenLine = (c: LockdownCounts) =>
  `link ${c.tokens.link}, add-a-bank ${c.tokens.addBank}, re-link ${c.tokens.relink}, pay ${c.tokens.pay}, split ${c.tokens.split}, verify ${c.tokens.verify}`;
/** Send money (security audit 16 Nov): said only when there was any, so a store without send money prints exactly as before. */
const sendLine = (c: LockdownCounts, done: boolean): string | null => (c.sendPayees + c.sendFlows > 0
  ? `${done ? 'Send money cleared' : 'Would clear send money'}: saved payees ${c.sendPayees}, sends waiting for a YES ${c.sendFlows} (each person adds their payees again).`
  : null);

try {
  if (!yes) {
    const { users } = readRecordsFromFile(file, env);
    const plan = planLockdown(users);
    console.log('DRY RUN: nothing was changed, no provider was called, nothing was sent. Add --yes to do it.');
    console.log(`Would end ${plan.banks} bank link(s) at their providers for ${plan.people} people and clear every credential.`);
    console.log(`Would end tokens: ${tokenLine(plan)}.`);
    const planSend = sendLine(plan, false);
    if (planSend) console.log(planSend);
    process.exit(0);
  }
  const store = createSqliteStore({ file, env, autoPrune: false });
  try {
    const c = await runLockdown({ store, providers: createProviders(env), vault: createVault(env), notify });
    const failed = Object.entries(c.failedBy).map(([p, n]) => `${p} ${n}`).join(', ');
    console.log(`Lockdown done for ${c.people} people.`);
    console.log(`Bank links ended: ${c.ended} of ${c.banks}; failed: ${c.failed}${failed ? ` (${failed})` : ''}. Every credential was cleared.`);
    console.log(`Tokens ended: ${tokenLine(c)}.`);
    const send = sendLine(c, true);
    if (send) console.log(send);
    console.log(notify ? `Re-link texts queued for the next start: ${c.queued}. Nothing was sent.` : 'No message was sent or queued.');
    for (const line of LOCKDOWN_NEXT_STEPS) console.log(line);
  } finally {
    store.close();
  }
} catch (e) {
  console.error(e instanceof StoreError ? e.message : 'The lockdown stopped with an error. Run it again: it is safe to repeat.');
  process.exit(1);
}
