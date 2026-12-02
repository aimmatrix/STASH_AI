// One-shot operator script: delete the past payments of banks a person has REMOVED, so their totals count only the banks still linked.
//
//   FORGET_PHONES=+44...[,+44...] [FORGET_CONFIRM=1] bash scripts/run.sh scripts/forget-removed-payments.ts
//
// Removing a bank keeps its payments on purpose ("Your past payments stay"). This is for a test account whose removed banks were sample
// or sandbox banks, so their made-up history should not count. It never touches a payment from a bank that is still linked, or a cash log.
//
// Without FORGET_CONFIRM=1 it is a DRY RUN: the database is opened read-only and nothing is written.
// With it: the server must be stopped (the database lock makes this refuse while the server holds it), so run it as RUN_BEFORE_START.
// A backup copy of the database is made beside it first. Only the users found by those full numbers are changed (a number with no
// user, or with more than one, is skipped and said).
// It prints counts, a masked user id and bank names only (never a number, name, amount or key).
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { banksOf } from '../src/bank/banks';
import { maskUserId } from '../src/log';
import { backupDatabase } from '../src/store/backup';
import { createSqliteStore, DATA_DB_ENV, readRecordsFromFile, StoreError } from '../src/store/sqlite';
import { normalisePhone } from '../src/store/store';
import type { UserState } from '../src/types';

const env = process.env as Record<string, string | undefined>;
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const file = env[DATA_DB_ENV]?.trim() || join(ROOT, 'data', 'stash.sqlite');
const phones = (env.FORGET_PHONES ?? '').split(',').map((x) => normalisePhone(x.trim())).filter(Boolean);
const confirm = env.FORGET_CONFIRM === '1';

function stop(message: string): never { console.error(message); process.exit(1); }

/** The removed banks' ids that no linked bank shares, and how many payments each holds. */
export function plan(state: UserState): { ids: Set<string>; lines: string[]; count: number } {
  const linked = new Set(banksOf(state).map((b) => b.id).filter((id): id is string => !!id));
  const removed = (state.removedBanks ?? []).filter((r) => !linked.has(r.id));
  const ids = new Set(removed.map((r) => r.id));
  const lines = removed.map((r) => {
    const n = state.txns.filter((t) => t.bankId === r.id).length;
    return `  removed bank ${r.institution ?? '(no name)'} (${r.provider}): ${n} payment(s)`;
  });
  const count = state.txns.filter((t) => t.bankId !== undefined && ids.has(t.bankId)).length;
  return { ids, lines, count };
}

/** Takes the removed banks' payments out, and forgets those banks, so linking one again brings its history in fresh. */
export function forget(state: UserState, ids: Set<string>): void {
  state.txns = state.txns.filter((t) => t.bankId === undefined || !ids.has(t.bankId));
  state.removedBanks = (state.removedBanks ?? []).filter((r) => !ids.has(r.id));
  if (state.removedBanks.length === 0) delete state.removedBanks;
  delete state.analysis;
}

try {
  if (phones.length === 0) stop('Refused: set FORGET_PHONES to the full number(s). Nothing was written.');
  if (!existsSync(file)) stop('Refused: there is no database at DATA_DB. Nothing was written.');
  const { users } = readRecordsFromFile(file, env);
  const todo: string[] = [];
  phones.forEach((phone, k) => {
    const hits = users.filter((u) => normalisePhone(u.profile.phone ?? '') === phone);
    if (hits.length !== 1) { console.log(`Number ${k + 1}: ${hits.length} users have it, skipped.`); return; }
    const one = hits[0];
    const p = plan(one);
    console.log(`Number ${k + 1}, user ${maskUserId(one.profile.userId)}: ${one.txns.length} payment(s), ${banksOf(one).length} linked bank(s).`);
    for (const l of p.lines) console.log(l);
    if (p.count > 0) todo.push(one.profile.userId);
  });
  if (todo.length === 0) { console.log('Nothing to forget. Nothing was written.'); process.exit(0); }
  if (!confirm) { console.log(`DRY RUN: would delete removed banks' payments for ${todo.length} user(s). Set FORGET_CONFIRM=1 to do it.`); process.exit(0); }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backup = join(dirname(file), `forget-removed-backup-${stamp}.sqlite`);
  const b = backupDatabase(file, backup);
  console.log(`Backed up ${b.users} user(s) first to ${backup} (integrity: ok).`);
  const store = createSqliteStore({ file, env, autoPrune: false });
  try {
    for (const id of todo) {
      const st = store.require(id);
      const q = plan(st);
      forget(st, q.ids);
      store.put(st);
      console.log(`User ${maskUserId(id)}: deleted ${q.count} payment(s) from removed banks; ${st.txns.length} left.`);
    }
  } finally {
    store.close();
  }
} catch (e) {
  stop(e instanceof StoreError ? e.message : `Stopped with an error (${(e as Error)?.name ?? 'unknown'}). Nothing was changed unless it says otherwise above.`);
}
