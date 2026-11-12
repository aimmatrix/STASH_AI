// Child process for the kill-mid-migration test (test/priceBook.spec.ts): opens a version-1 database with the real store and SIGKILLs
// itself at one exact point inside the version 1 -> 2 upgrade transaction (the store's own statements are watched, nothing is changed).
// Usage: node --import tsx priceBookUpgrader.ts <db> <create | version | commit | after-commit | none>
//   create:       right after the price_book table and index are made
//   version:      right after user_version is set to 2
//   commit:       just before COMMIT runs
//   after-commit: just after COMMIT returned
//   none:         open, print "opened", close
import { writeSync } from 'node:fs';
import { createSqliteStore, loadSqlite } from '../../src/store/sqlite';

const [file, killAt] = process.argv.slice(2);
const die = (): never => {
  writeSync(1, 'dying\n');
  process.kill(process.pid, 'SIGKILL');
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0); // never returns: the signal ends the process here
  throw new Error('unreachable');
};
const proto = loadSqlite().DatabaseSync.prototype as { exec(sql: string): void };
const exec = proto.exec;
let upgrading = false;
proto.exec = function watched(this: unknown, sql: string) {
  if (/CREATE TABLE IF NOT EXISTS price_book/.test(sql)) {
    upgrading = true;
    exec.call(this, sql);
    if (killAt === 'create') die();
    return;
  }
  if (upgrading && /^PRAGMA user_version = 2$/.test(sql.trim())) {
    exec.call(this, sql);
    if (killAt === 'version') die();
    return;
  }
  if (upgrading && sql === 'COMMIT') {
    if (killAt === 'commit') die();
    exec.call(this, sql);
    upgrading = false;
    if (killAt === 'after-commit') die();
    return;
  }
  exec.call(this, sql);
};
const store = createSqliteStore({ file, env: process.env as Record<string, string | undefined> });
writeSync(1, 'opened\n');
store.close();
