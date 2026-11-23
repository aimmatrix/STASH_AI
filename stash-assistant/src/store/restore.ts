// Production readiness (23 Nov 2026, reviews R6-6 and R6-16): `npm run restore -- <backup file>` puts a backup in place of the live
// database without the mistakes a by-hand copy invites.
//
// The live database runs in WAL mode: after a crash its `-wal` and `-shm` files are not empty, and copying a backup over `stash.sqlite`
// alone lets SQLite replay that old log onto a different file (pages mixed up, "database disk image is malformed", or quietly wrong data).
// So, in order, and stopping at the first problem with one plain line:
//   1. the backup exists and is a Stash database this version can open (not newer), and passes SQLite's integrity check;
//   2. every record and the meta in it open with the CURRENT STORE_KEY (a backup made before a rekey needs the old key);
//   3. the database lock is free (the server is stopped): otherwise nothing is touched;
//   4. the live file and its -wal, -shm and -journal are MOVED aside as <name>.before-restore-<time> (never deleted);
//   5. the backup is copied in (to a temporary name, then renamed), mode 600;
//   6. the copy passes an integrity check and opens with the key; if not, it is moved aside too and the old files are put back.
// The next server start then removes anyone on the erasure list again (store/erasures.ts), before the scheduler runs.
import { chmodSync, copyFileSync, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadSqlite, readRecordsFromFile, SCHEMA_VERSION, StoreError, takeStoreLock } from './sqlite';

type Env = Record<string, string | undefined>;

export interface RestoreResult { users: number; movedAside: string[]; restored: string }

const stamp = (d: Date): string => d.toISOString().replace(/[:.]/g, '-');

/** SQLite's full integrity check and the schema version, read-only. Throws StoreError with one plain line. */
function checkDatabase(file: string, what: string): void {
  const { DatabaseSync } = loadSqlite();
  let db: InstanceType<typeof DatabaseSync>;
  try { db = new DatabaseSync(file, { readOnly: true }); } catch { throw new StoreError(`The ${what} could not be opened as a database, so nothing was changed.`); }
  try {
    const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
    if (version < 1 || version > SCHEMA_VERSION) throw new StoreError(`The ${what} is not a database this Stash can open (version ${version}), so nothing was changed.`);
    const check = db.prepare('PRAGMA integrity_check').all() as { integrity_check: string }[];
    if (check.length !== 1 || check[0].integrity_check !== 'ok') throw new StoreError(`The ${what} failed its integrity check, so nothing was changed.`);
  } catch (e) {
    throw e instanceof StoreError ? e : new StoreError(`The ${what} could not be checked, so nothing was changed.`);
  } finally {
    try { db.close(); } catch { /* closed */ }
  }
}

export function restoreDatabase(o: { backup: string; file: string; env: Env; now?: () => Date }): RestoreResult {
  const now = (o.now ?? (() => new Date()))();
  try {
    if (!statSync(o.backup).isFile()) throw new Error('not a file');
  } catch {
    throw new StoreError('There is no backup file at that path, so nothing was changed.');
  }
  checkDatabase(o.backup, 'backup');
  let users: number;
  try {
    users = readRecordsFromFile(o.backup, o.env).users.length;
  } catch (e) {
    throw new StoreError(`${e instanceof StoreError ? e.message : 'The backup could not be read.'} Use the STORE_KEY the backup was made with. Nothing was changed.`);
  }

  let release: () => void;
  try {
    mkdirSync(dirname(o.file), { recursive: true }); // a new volume has no data folder yet
    release = takeStoreLock(o.file);
  } catch (e) {
    throw new StoreError(`${e instanceof StoreError ? e.message : 'The database lock could not be taken.'} Stop the server first, then run the restore again. Nothing was changed.`);
  }
  const moved: { from: string; to: string }[] = [];
  const temp = `${o.file}.restoring-${stamp(now)}`;
  try {
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
      const from = `${o.file}${suffix}`;
      if (!existsSync(from)) continue;
      const to = `${o.file}.before-restore-${stamp(now)}${suffix}`;
      if (existsSync(to)) throw new StoreError('A file from an earlier restore has the same name, so nothing was changed. Wait a second and run it again.');
      renameSync(from, to);
      moved.push({ from, to });
    }
    copyFileSync(o.backup, temp);
    try { chmodSync(temp, 0o600); } catch { /* best effort */ }
    renameSync(temp, o.file);
    try {
      checkDatabase(o.file, 'restored copy');
      readRecordsFromFile(o.file, o.env);
    } catch (e) {
      // The copy is not good: keep it for a look, and put the old files back as they were.
      try { renameSync(o.file, `${o.file}.failed-restore-${stamp(now)}`); } catch { /* left in place */ }
      throw e;
    }
    return { users, movedAside: moved.map((m) => m.to), restored: o.file };
  } catch (e) {
    try { rmSync(temp, { force: true }); } catch { /* none */ }
    for (const m of [...moved].reverse()) { try { if (!existsSync(m.from)) renameSync(m.to, m.from); } catch { /* the owner puts it back by hand */ } }
    throw e instanceof StoreError ? e : new StoreError('The restore could not finish; the database files were put back as they were.');
  } finally {
    release();
  }
}
