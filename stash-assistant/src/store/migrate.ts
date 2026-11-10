// Moves the old JSON state file (data/state.json) into the SQLite database (task 6.1).
//
// SAFE BY CONSTRUCTION: the JSON file is only READ until the database holds every record (one transaction), and is then
// RENAMED to `<file>.migrated`, never deleted. Run twice it changes nothing: a database that already came from this exact
// file says so (a digest of the file is saved with it). A database that already holds OTHER data refuses (nothing is merged:
// two sources of truth for one person is how a deleted user comes back). A file that cannot be parsed is an error, never
// "empty": the person's data is in it.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync } from 'node:fs';
import type { StoreMeta, UserState } from '../types';
import { StoreError, type SqliteStore } from './sqlite';

export type MigrationResult =
  | { status: 'nothing'; users: 0 }                       // no JSON file (and no earlier `.migrated` one to report)
  | { status: 'migrated'; users: number; renamedTo?: string }
  | { status: 'already'; users: number; renamedTo?: string };

/** Where the JSON file is moved to once it is safely in the database. */
export const MIGRATED_SUFFIX = '.migrated';

function parseState(bytes: Buffer): { meta: StoreMeta; users: Record<string, UserState> } {
  let parsed: unknown;
  try { parsed = JSON.parse(bytes.toString('utf8')); } catch { throw new StoreError('The state file is not valid JSON, so nothing was migrated and the file was left as it is.'); }
  const p = parsed as { meta?: StoreMeta; users?: Record<string, UserState> } | null;
  if (!p || typeof p !== 'object' || (p.users !== undefined && (typeof p.users !== 'object' || p.users === null || Array.isArray(p.users)))) {
    throw new StoreError('The state file is not in the Stash format, so nothing was migrated and the file was left as it is.');
  }
  return { meta: p.meta && typeof p.meta === 'object' ? p.meta : {}, users: p.users ?? {} };
}

function moveAside(jsonFile: string): string | undefined {
  let target = `${jsonFile}${MIGRATED_SUFFIX}`;
  for (let n = 1; existsSync(target); n += 1) target = `${jsonFile}${MIGRATED_SUFFIX}.${n}`;
  try { renameSync(jsonFile, target); return target; } catch { return undefined; }
}

export function migrateJsonToSqlite(jsonFile: string, store: SqliteStore): MigrationResult {
  if (!existsSync(jsonFile)) return { status: 'nothing', users: 0 };
  const bytes = readFileSync(jsonFile);
  const digest = createHash('sha256').update(bytes).digest('hex');
  const { meta, users } = parseState(bytes);
  const count = Object.keys(users).length;
  if (store.migratedFrom() === digest) return { status: 'already', users: count, renamedTo: moveAside(jsonFile) };
  if (!store.isEmpty()) throw new StoreError('The database already holds data, so the state file was not migrated and was left as it is.');
  store.importAll({ meta, users }, digest);
  return { status: 'migrated', users: count, renamedTo: moveAside(jsonFile) };
}
