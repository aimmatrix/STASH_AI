// SQLite store (Phase 6, task 6.1): the same `Store` as the JSON file store, kept in one SQLite file with Node's built-in
// `node:sqlite` (no dependency). The JSON store (store.ts) stays for tests and the demo; the SERVER uses this one.
//
// HOW IT KEEPS EVERY BEHAVIOUR
//  - Like the JSON store it loads every user into memory when it opens and `get` returns THAT object. The identity checks
//    (brain/stop.ts `stillThere`, the scheduler's `saveUnlessGone`, bank/sync.ts, the router) compare `store.get(id) !== state`
//    and rely on it: a deleted or replaced record is a different object. Writes go through to the file; reads never hit it.
//  - `put(state)` is ONE transaction (BEGIN IMMEDIATE ... COMMIT) that stores that one user. `remove` is one transaction (the
//    record and its phone index are the same row). `clear` is one transaction. `synchronous=FULL` + WAL: once `put` has
//    returned, the write survives a kill -9 and a power cut.
//  - ONE writer: an OS-held exclusive lock (<db>.lock, a SQLite file held for the store's life) stops a second process opening
//    the same database and dies with its holder, so a crashed process never leaves a stale lock. Inside the process the API
//    is synchronous, so writes never interleave.
//  - Slot keys (scheduler/slots.ts) are saved by a `put` that COMMITS before anything is sent, so after a crash a slot is
//    never sent again (at most once, by design). The key and the queued message are not one transaction: the message does
//    not exist yet when the key is saved. This ordering is the guarantee (test/sqliteStore.spec.ts proves it across a restart).
//
// ENCRYPTED AT REST: each user's whole record (name, phone, email, every message body, memories, transactions, the already
// sealed bank credential) is one AES-256-GCM value with the key STORE_KEY (32 bytes, 64 hex or base64; `openssl rand -hex 32`)
// and the row's identity bound in as authenticated data (a value cannot be moved to another row). The only things in the
// clear are keyed hashes: the user id and the normalised phone are stored as HMAC-SHA256 values, so `findByPhone` looks a
// number up by its hash and the file holds no number, no name, no email, no text. With no key the store refuses to start,
// except in the simulator (SIMULATOR=1) or a test, where it keeps clearly marked plain values (the same rule as bank/vault.ts).
// Three tables are in the clear on purpose and hold nothing about a person: `events` (analytics, keyed user hashes), from schema
// version 2 `price_book` (src/prices/book.ts: shop, item label, prices, day, and contributors as keyed hashes made per item), and from
// version 3 `searched_prices` (task 16.1: item key, main shop, price, loyalty flag, page address, day seen, offer end; no person at all)
// and `searched_finds` (task 16.2: a find's key made from cleaned product words, cap and scope, the time checked, and per option the
// title, shop, price, page address without a query string, day read, delivery and total; no person at all).
//
// FAIL-SAFE: a database that cannot be opened, fails its integrity check, or holds a row that cannot be read (wrong key,
// damaged) is NEVER treated as empty: the store refuses to start with one plain line and touches nothing, so the owner
// restores a backup. (The JSON store set a bad file aside and started empty; for a database that would lose everyone.)
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { DatabaseSync, StatementSync } from 'node:sqlite';
import { syncTimeZone } from '../bank/countries';
import { mayStorePlain, readKey } from '../bank/vault';
import { ANALYTICS_KEY_ENV, analyticsKeyFrom, onceKey, pseudonym } from '../analytics';
import { contributorHashOf, createPriceBook, rowLoyalty, type PriceBookBackend, type SearchedPriceRow, type StoredPriceRow } from '../prices/book';
import { copyKeptFind, keptFindOk, type FindMemory, type KeptFind } from './finds';
import type { AnalyticsEvent, AnalyticsEventName, CountryCode, CurrencyCode, LoyaltyScheme, NewAnalyticsEvent, Store, StoreEvent, StoreMeta, UserState } from '../types';
import { normalisePhone } from './store';
import { PRUNE_EVERY_MS, retentionCutoffs, retentionNow, type PruneResult } from './retention';
import { openErasureList } from './erasures';

/** The environment variable that holds the key for the saved data. */
export const STORE_KEY_ENV = 'STORE_KEY';
/** The environment variable that holds the database path (the server's default is data/stash.sqlite). */
export const DATA_DB_ENV = 'DATA_DB';

/** Anything that stops the store opening or a migration running. The message is one plain line, safe to print (never a value). */
export class StoreError extends Error {}

export interface SqliteStoreOptions {
  /** Path to the database file. null or undefined keeps it in memory (tests). */
  file?: string | null;
  /** Where STORE_KEY and SIMULATOR come from. Default process.env. */
  env?: Record<string, string | undefined>;
  /** Called with a plain sentence when something unexpected but harmless happens. */
  onWarn?: (message: string) => void;
  /** The wall clock for the store's own pruning (store/retention.ts). Default: the real time. Tests pass their own. */
  wallClock?: () => Date;
  /**
   * Run 9 task 24.1: prune by itself (on open, then at most once every PRUNE_EVERY_MS after a save). Default: on, except under a test
   * runner (VITEST or NODE_ENV=test in process.env), where fixed-date fixtures would otherwise be pruned as the real date moves on.
   */
  autoPrune?: boolean;
  /**
   * Hardening D5 (OPS-4): where the copy taken before a schema upgrade goes. Default: a `backups` folder beside the database file. A copy is
   * taken only when an existing file is about to be upgraded (version 1 or 2 opened by this version-3 code), never for a new file or one
   * already current. If the copy cannot be made, the database is not opened and not changed.
   */
  upgradeBackupDir?: string;
  /**
   * Production readiness (R6-5, store/erasures.ts): the erasure list beside the database. Set (the server passes data/erasures.log), every
   * removed record is added to it and, when the store opens, a record on it that a restored backup brought back is removed again.
   * Unset (tests, scripts): no list, as before.
   */
  erasureFile?: string;
}

export interface SqliteStore extends Store {
  /** Writes every user whose in-memory record differs from what was last saved, in one transaction. Returns how many. */
  flush(): number;
  /** Flushes, checkpoints and releases the database and its lock. */
  close(): void;
  /** True when there is no user and no saved meta (a fresh database). */
  isEmpty(): boolean;
  /** The digest of the JSON file this database was migrated from, when it was. */
  migratedFrom(): string | undefined;
  /** Puts the contents of an old JSON state file into an EMPTY database in one transaction, then loads it. */
  importAll(data: { meta?: StoreMeta; users: Record<string, UserState> }, sourceDigest: string): void;
  readonly file: string | null;
  readonly keyed: boolean;
  /** Task 16.2: finds answered from memory (table searched_finds), read and written only while sharing is on. */
  readonly finds: FindMemory;
  /**
   * Run 9 task 24.1: deletes searched price rows and stored finds older than PRICE_ROW_DAYS and usage events older than
   * USAGE_EVENT_MONTHS (store/retention.ts). Runs by itself when the store opens and then at most once every PRUNE_EVERY_MS.
   */
  pruneOld(now: Date): PruneResult;
  /** R6-5: how many records on the erasure list were found again when the store opened (a restored backup) and removed. */
  readonly erasedOnOpen: number;
}

// ---- node:sqlite (experimental in Node 22) ------------------------------------------------------------------------
type SqliteModule = typeof import('node:sqlite');
let sqliteModule: SqliteModule | undefined;

/**
 * Loads node:sqlite without its "experimental" warning (it is a documented, stable-enough API for one file; the warning is
 * printed once at load and would fill every log). Fails with ONE clear line when this Node has no node:sqlite.
 */
export function loadSqlite(): SqliteModule {
  if (sqliteModule) return sqliteModule;
  const orig = process.emitWarning;
  process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
    const text = typeof warning === 'string' ? warning : String(warning?.message ?? '');
    if (/SQLite is an experimental/i.test(text)) return;
    return (orig as (...a: unknown[]) => void).call(process, warning, ...rest);
  }) as typeof process.emitWarning;
  try {
    const mod = createRequire(import.meta.url)('node:sqlite') as SqliteModule;
    if (typeof mod?.DatabaseSync !== 'function') throw new Error('no DatabaseSync');
    sqliteModule = mod;
    return mod;
  } catch {
    throw new StoreError('Stash needs Node 22.5 or newer: this Node has no node:sqlite, so the database cannot be opened.');
  } finally {
    process.emitWarning = orig;
  }
}

// ---- sealing ----------------------------------------------------------------------------------------------------------
const SEALED = 's1.';
const PLAIN = 'p1.';
const IV_BYTES = 12;
const TAG_BYTES = 16;
/** The index key of a store with no STORE_KEY (simulator, tests): the hashes are then only labels, and are remade when a key is set. */
const PLAIN_INDEX_KEY = Buffer.from('stash-store-plain-index');
const plainMac = (label: string, value: string): string => createHmac('sha256', PLAIN_INDEX_KEY).update(`${label}:${value}`).digest('hex');
/** What a price-book contributor hash is made from: the person and the row's item (so one person's rows cannot be joined). */
export const priceContributorInput = (userId: string, country: string, shopKey: string, itemKey: string): string => JSON.stringify([userId, country, shopKey, itemKey]);
/** The authenticated data a user row is sealed with (its hashed id), so a value cannot be moved to another row. */
export const userRowAad = (idKey: string): string => `stash-store/user/${idKey}`;

export interface Sealer {
  readonly keyed: boolean;
  seal(text: string, aad: string): string;
  open(stored: string, aad: string): string;
  /** A keyed hash of a value (the user id, the normalised phone, a price-book contributor). Same input, same output; useless without the key. */
  mac(label: 'id' | 'phone' | 'price' | 'replay', value: string): string;
  /** The key the analytics user pseudonyms are made with: ANALYTICS_KEY when set (long enough), else derived from STORE_KEY. */
  readonly analyticsKey: Buffer;
}

function createSealer(env: Record<string, string | undefined>, onWarn?: (message: string) => void): Sealer {
  const raw = env[STORE_KEY_ENV]?.trim();
  const key = readKey(raw);
  if (raw && !key) throw new StoreError(`${STORE_KEY_ENV} is not 32 bytes (64 hex characters or base64), so the database was not opened.`);
  const plainOk = mayStorePlain(env);
  if (!key && !plainOk) {
    throw new StoreError(`${STORE_KEY_ENV} is not set, so Stash will not store people's data unencrypted. Set it to 32 random bytes (openssl rand -hex 32).`);
  }
  const indexKey = key ? createHmac('sha256', key).update('stash-store/index/v1').digest() : PLAIN_INDEX_KEY;
  const fromEnv = analyticsKeyFrom(env[ANALYTICS_KEY_ENV]);
  if (env[ANALYTICS_KEY_ENV]?.trim() && !fromEnv) onWarn?.(`${ANALYTICS_KEY_ENV} is too short to use, so the analytics user keys are made from ${STORE_KEY_ENV} instead.`);
  return {
    keyed: key !== null,
    analyticsKey: fromEnv ?? createHmac('sha256', indexKey).update('stash-store/analytics/v1').digest(),
    seal(text, aad) {
      if (!key) return `${PLAIN}${text}`;
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(Buffer.from(aad, 'utf8'));
      const body = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
      return `${SEALED}${Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')}`;
    },
    open(stored, aad) {
      if (stored.startsWith(PLAIN)) {
        // Read a plain value when plain is allowed here, or when a key is set (an old simulator database being upgraded: it is re-sealed right after).
        if (!plainOk && !key) throw new StoreError('A saved value is unencrypted and cannot be read here.');
        return stored.slice(PLAIN.length);
      }
      if (!stored.startsWith(SEALED)) throw new StoreError('A saved value is not in a known format.');
      if (!key) throw new StoreError(`${STORE_KEY_ENV} is not set, so the saved data cannot be read.`);
      const buf = Buffer.from(stored.slice(SEALED.length), 'base64url');
      if (buf.length <= IV_BYTES + TAG_BYTES) throw new StoreError('A saved value is damaged.');
      try {
        const decipher = createDecipheriv('aes-256-gcm', key, buf.subarray(0, IV_BYTES));
        decipher.setAAD(Buffer.from(aad, 'utf8'));
        decipher.setAuthTag(buf.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
        return Buffer.concat([decipher.update(buf.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString('utf8');
      } catch {
        throw new StoreError(`A saved value could not be read (${STORE_KEY_ENV} is wrong, or the value is damaged).`);
      }
    },
    mac: (label, value) => createHmac('sha256', indexKey).update(`${label}:${value}`).digest('hex'),
  };
}

/**
 * Security run S5.1 (store/rekey.ts, `npm run rekey`): the store's whole sealer for one set of keys (sealing, the keyed hashes and the
 * analytics key), so the rekey can open every value with the old keys and make it again with the new. Throws StoreError as opening the
 * store does (no key outside the simulator or a test, or a key that is not 32 bytes).
 */
export function storeSealerFor(env: Record<string, string | undefined>): Sealer {
  return createSealer(env);
}

/** Security run S5.1: the store's one-writer lock (<file>.lock), so the rekey refuses while a server holds the database. Returns the release. */
export function takeStoreLock(file: string): () => void {
  return takeLock(file);
}

/**
 * Security run S3.4: the store's own AES-256-GCM sealing (the same helper every record goes through), for the side files beside the
 * database (store/sealedFile.ts). Null when STORE_KEY is not set or is not 32 bytes: there is then nothing to seal with, and the caller
 * leaves the file as it is (FAIL-SAFE: never a "sealed" file that holds plain text, never a file nobody can read back).
 */
export function storeSealer(env: Record<string, string | undefined>): { seal(text: string, aad: string): string; open(stored: string, aad: string): string } | null {
  if (!readKey(env[STORE_KEY_ENV]?.trim())) return null;
  const s = createSealer(env);
  return { seal: (text, aad) => s.seal(text, aad), open: (stored, aad) => s.open(stored, aad) };
}

// ---- one writer: an OS-held lock --------------------------------------------------------------------------------------
// The lock is a small SQLite file of its own (<db>.lock) opened with locking_mode=EXCLUSIVE and held inside a BEGIN EXCLUSIVE
// for as long as the store is open. The operating system owns it: whichever process asks first gets it, a second one is told
// "busy" at once, and it is released the instant the holder dies (kill -9 included), so there is no stale lock to take over,
// no pid to compare and no window where two openers both think they won. It is a separate file so that the live backup
// (`VACUUM INTO` on the main database, scripts/backup.ts) is never blocked by it.
const heldLocks = new Map<string, { conn: DatabaseSync; count: number }>();

const isBusy = (e: unknown): boolean => /locked|busy/i.test(String((e as Error)?.message ?? '')) || (e as { errcode?: number })?.errcode === 5;

/** Takes <file>.lock, or throws StoreError when another process holds it. Returns the release. Stores in one process share one hold. */
function takeLock(file: string): () => void {
  const lock = `${file}.lock`;
  const mine = heldLocks.get(lock);
  if (mine) {
    mine.count += 1;
  } else {
    const { DatabaseSync: Db } = loadSqlite();
    let conn: DatabaseSync | undefined;
    try {
      conn = new Db(lock);
      conn.exec('PRAGMA busy_timeout = 0');
      conn.exec('PRAGMA locking_mode = EXCLUSIVE');
      conn.exec('BEGIN EXCLUSIVE');
    } catch (e) {
      try { conn?.close(); } catch { /* not open */ }
      if (isBusy(e)) throw new StoreError('Another Stash process is using this database, so it was not opened. Only one process may write to it.');
      // (Never delete or replace a lock file to "take over": that is the race this design removes. A file that is not a lock is the owner's to look at.)
      throw new StoreError(`The database lock (${lock}) could not be taken, so the database was not opened. If that file is not a Stash lock, move it away.`);
    }
    heldLocks.set(lock, { conn, count: 1 });
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const h = heldLocks.get(lock);
    if (!h) return;
    h.count -= 1;
    if (h.count > 0) return;
    heldLocks.delete(lock);
    try { h.conn.close(); } catch { /* already closed */ }
  };
}

// ---- the store ---------------------------------------------------------------------------------------------------------
// SCHEMA VERSIONS (PRAGMA user_version). 1: kv, users, events (tasks 6.1, 6.2). 2: adds price_book (run 7, task 9.2). 3: adds
// searched_prices (run 8, task 16.1) and searched_finds (run 8, task 16.2: added to version 3 because no version-3 file has left this
// branch; a version-3 file made by the 16.1 build alone gains the table, empty, when it is opened).
// Opening a version-1 file adds price_book and sets version 2 in ONE transaction, and only after the key check and every row have been
// read (a refusal leaves a version-1 file exactly as it was). A version-2 file (or one just made version 2) then gains searched_prices
// and version 3 in a second transaction. A kill at any point leaves version 1, 2 or 3, never between; each opens and finishes the
// upgrade. A version-3 file opens as it is. A newer file is refused. NOTE: the code before run 7 (Railway, d52e688c) refuses a
// version-2 or -3 file, and run 7's code refuses a version-3 file ("made by a newer Stash"), so going back to either after this code
// has opened the database needs the backup taken before the upgrade.
export const SCHEMA_VERSION = 3;
/** The version-1 schema, unchanged since task 6.2 (it is still run, as before, on every open of a version-1 file). */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS users (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id_key TEXT NOT NULL UNIQUE,
  phone_hash TEXT NOT NULL,
  body TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS users_phone ON users (phone_hash);
-- Analytics events (src/analytics.ts). Kept in the clear on purpose: they hold no name, number, text or amount, only a keyed hash of the
-- user id, so the metrics script can read them without STORE_KEY. \`dedupe\` is a keyed hash that makes an event once-only (NULL: no key).
CREATE TABLE IF NOT EXISTS events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  dedupe TEXT UNIQUE,
  name TEXT NOT NULL,
  at TEXT NOT NULL,
  user_key TEXT NOT NULL,
  country TEXT NOT NULL,
  channel TEXT NOT NULL,
  props TEXT NOT NULL
) STRICT;
`;
/**
 * Version 2: the shared price book (src/prices/book.ts). Kept in the clear like events: it holds no user id, phone, name or free text
 * beyond the item label; `contributors` is a JSON array of keyed hashes ('r.<hex>' a receipt, 'r.<hex>.<minor>.<scheme>' a receipt
 * that printed that loyalty price, 't.<hex>' typed), never a user id. loyalty_minor / loyalty_scheme are made from those entries.
 */
const PRICE_BOOK_SCHEMA = `
CREATE TABLE IF NOT EXISTS price_book (
  country TEXT NOT NULL,
  shop_key TEXT NOT NULL,
  item_key TEXT NOT NULL,
  label TEXT NOT NULL,
  size TEXT,
  price_minor INTEGER NOT NULL CHECK (price_minor > 0),
  currency TEXT NOT NULL,
  loyalty_minor INTEGER CHECK (loyalty_minor IS NULL OR loyalty_minor > 0),
  loyalty_scheme TEXT,
  seen_day TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('receipt', 'typed')),
  contributors TEXT NOT NULL,
  PRIMARY KEY (country, shop_key, item_key, seen_day, price_minor)
) STRICT;
CREATE INDEX IF NOT EXISTS price_book_item ON price_book (country, item_key);
`;

/**
 * Version 3 (run 8, task 16.1): searched grocery prices, reused for everyone while sharing is on (prices/book.ts shareSearchPrices).
 * In the clear like price_book, and it holds less: no user key, no contributor, no label, no query text. One row per country, main
 * shop, item key and loyalty flag ('regular' or a scheme, never both in one row); a new search replaces it.
 */
const SEARCHED_PRICES_SCHEMA = `
CREATE TABLE IF NOT EXISTS searched_prices (
  country TEXT NOT NULL,
  shop_key TEXT NOT NULL,
  item_key TEXT NOT NULL,
  loyalty TEXT NOT NULL,
  price_minor INTEGER NOT NULL CHECK (price_minor > 0),
  currency TEXT NOT NULL,
  url TEXT NOT NULL,
  seen_day TEXT NOT NULL,
  ends_day TEXT,
  PRIMARY KEY (country, shop_key, item_key, loyalty)
) STRICT;
`;

/**
 * Version 3 (run 8, task 16.2): finds answered from memory (store/finds.ts). In the clear like searched_prices, and like it holds
 * nothing about a person: the key is cleaned product words, must-haves, cap, condition, quantity, shop lists, country and currency;
 * `options` is a JSON array of {title, shop, priceMinor, url (no query string), seenDay, deliveryMinor, totalMinor}. A row older than
 * FIND_REUSE_HOURS is never used, and is deleted by the next write.
 */
const SEARCHED_FINDS_SCHEMA = `
CREATE TABLE IF NOT EXISTS searched_finds (
  key TEXT PRIMARY KEY,
  checked_at TEXT NOT NULL,
  options TEXT NOT NULL
) STRICT;
`;

const hasTable = (db: DatabaseSync, name: string): boolean => !!db.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);

/**
 * Opens the file and checks it. Any failure releases the lock first and refuses with one plain line; the file is never changed on a refusal.
 * Returns the version the file had: a new file is made at SCHEMA_VERSION in one transaction; a version-1 file is upgraded later (upgradeToV2).
 */
/**
 * Hardening D5 (OPS-4): a checked copy of the database as it is, taken before an upgrade changes it (VACUUM INTO from this connection, then
 * an integrity check of the copy). Returns the copy's path; throws StoreError (and leaves no half copy) when it cannot be made.
 */
function backupBeforeUpgrade(Db: SqliteModule['DatabaseSync'], db: DatabaseSync, dir: string, version: number, now: Date): string {
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  const dest = join(dir, `pre-upgrade-v${version}-${stamp}.sqlite`);
  try {
    mkdirSync(dir, { recursive: true });
    if (existsSync(dest)) throw new Error('exists');
    db.prepare('VACUUM INTO ?').run(dest);
    try { chmodSync(dest, 0o600); } catch { /* best effort */ }
    const copy = new Db(dest, { readOnly: true });
    try {
      const check = copy.prepare('PRAGMA integrity_check').all() as { integrity_check: string }[];
      if (check.length !== 1 || check[0].integrity_check !== 'ok') throw new Error('integrity');
    } finally {
      copy.close();
    }
    return dest;
  } catch {
    try { unlinkSync(dest); } catch { /* none was made */ }
    throw new StoreError('A backup could not be taken before upgrading the database (is the disk full?), so it was not opened and was not changed.');
  }
}

function openDatabase(
  Db: SqliteModule['DatabaseSync'], file: string | null, release: () => void, o: { upgradeBackupDir?: string; now?: () => Date; onWarn?: (m: string) => void } = {},
): { db: DatabaseSync; version: number } {
  let db: DatabaseSync | undefined;
  try {
    db = new Db(file ?? ':memory:');
    if (file) {
      try { chmodSync(file, 0o600); } catch { /* best effort */ }
    }
    db.exec('PRAGMA busy_timeout = 5000');
    if (file) db.exec('PRAGMA journal_mode = WAL');
    db.exec('PRAGMA synchronous = FULL');
    db.exec('PRAGMA secure_delete = ON'); // "delete my data": a removed record is overwritten with zeros, not left in a free page
    const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
    if (version > SCHEMA_VERSION) throw new StoreError('This database was made by a newer Stash than this one, so it was not opened.');
    const check = db.prepare('PRAGMA quick_check').all() as { quick_check: string }[];
    if (check.length !== 1 || check[0].quick_check !== 'ok') throw new StoreError('The database failed its integrity check, so it was not opened and was not changed. Restore a backup.');
    // Hardening D5 (OPS-4): an existing file that this code is about to upgrade is copied first (nothing has been written to it yet).
    if (file && version >= 1 && version < SCHEMA_VERSION) {
      const copy = backupBeforeUpgrade(Db, db, o.upgradeBackupDir ?? join(dirname(file), 'backups'), version, o.now?.() ?? new Date());
      o.onWarn?.(`The database is being upgraded from version ${version}; a copy was saved first (${copy}).`);
    }
    if (version === 0) {
      // A new database: every table and the version in one transaction.
      const d = db;
      d.exec('BEGIN IMMEDIATE');
      try {
        d.exec(SCHEMA);
        d.exec(PRICE_BOOK_SCHEMA);
        d.exec(SEARCHED_PRICES_SCHEMA);
        d.exec(SEARCHED_FINDS_SCHEMA);
        d.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
        d.exec('COMMIT');
      } catch (e) {
        try { d.exec('ROLLBACK'); } catch { /* the first failure is the one that matters */ }
        throw e;
      }
    } else if (version === 1) {
      db.exec(SCHEMA); // as every open of a version-1 file did (IF NOT EXISTS: a file from before the events table gains it)
    } else if (!hasTable(db, 'price_book')) {
      throw new StoreError(`The database says it is version ${version} but has no price book, so it was not opened and was not changed. Restore a backup.`);
    } else if (version >= 3 && !hasTable(db, 'searched_prices')) {
      throw new StoreError('The database says it is version 3 but has no searched prices, so it was not opened and was not changed. Restore a backup.');
    }
    return { db, version };
  } catch (e) {
    release();
    try { db?.close(); } catch { /* not open */ }
    if (e instanceof StoreError) throw e;
    throw new StoreError('The database could not be opened (it is not a Stash database, or the disk is not readable), so it was not opened and was not changed.');
  }
}

export function createSqliteStore(opts: SqliteStoreOptions = {}): SqliteStore {
  const file = opts.file ?? null;
  const env = opts.env ?? (process.env as Record<string, string | undefined>);
  const sealer = createSealer(env, opts.onWarn);
  const { DatabaseSync: Db } = loadSqlite();

  if (file) mkdirSync(dirname(file), { recursive: true });
  const release = file ? takeLock(file) : () => {};
  const { db, version: openedVersion } = openDatabase(Db, file, release, { upgradeBackupDir: opts.upgradeBackupDir, now: opts.wallClock, onWarn: opts.onWarn });

  let meta: StoreMeta = {};
  let users = new Map<string, UserState>();
  /** What was last saved for each user (their JSON), so flush() writes only what changed. */
  let written = new Map<string, string>();
  /** The hashed row key -> user id, so findByPhone confirms a hash match without hashing every user. */
  let userOfKey = new Map<string, string>();
  const idKeyOf = (userId: string): string => sealer.mac('id', userId);
  const phoneHashOf = (phone: unknown): string => sealer.mac('phone', normalisePhone(String(phone ?? '')));
  const rowAad = userRowAad;
  const listeners = new Set<(e: StoreEvent) => void>();
  let closed = false;

  const stmt = {
    upsertUser: db.prepare(
      'INSERT INTO users (id_key, phone_hash, body) VALUES (?, ?, ?) ON CONFLICT(id_key) DO UPDATE SET phone_hash = excluded.phone_hash, body = excluded.body',
    ),
    deleteUser: db.prepare('DELETE FROM users WHERE id_key = ?'),
    deleteAll: db.prepare('DELETE FROM users'),
    byPhone: db.prepare('SELECT id_key FROM users WHERE phone_hash = ? ORDER BY seq'),
    setKv: db.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v'),
    getKv: db.prepare('SELECT v FROM kv WHERE k = ?'),
    count: db.prepare('SELECT count(*) AS n FROM users'),
    addEvent: db.prepare('INSERT OR IGNORE INTO events (dedupe, name, at, user_key, country, channel, props) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    allEvents: db.prepare('SELECT name, at, user_key, country, channel, props FROM events ORDER BY seq'),
    ping: db.prepare('SELECT 1 AS ok'),
  };
  // Hardening D10 (OPS-12): the replay ids (server/replayGuard.ts) in their own table, as keyed hashes (the provider's id is never stored).
  // Made the first time one is recorded (never on open, so a refused open still leaves the file exactly as it was), with IF NOT EXISTS
  // and NO schema version change: an older build opening this file ignores the extra table.
  let seen: { insert: StatementSync; get: StatementSync; touch: StatementSync; prune: StatementSync } | null = null;
  const seenStmts = () => {
    if (!seen) {
      db.exec('CREATE TABLE IF NOT EXISTS seen_ids (k TEXT PRIMARY KEY, at INTEGER NOT NULL) STRICT');
      seen = {
        insert: db.prepare('INSERT OR IGNORE INTO seen_ids (k, at) VALUES (?, ?)'),
        get: db.prepare('SELECT at FROM seen_ids WHERE k = ?'),
        touch: db.prepare('UPDATE seen_ids SET at = ? WHERE k = ?'),
        prune: db.prepare('DELETE FROM seen_ids WHERE at < ?'),
      };
    }
    return seen;
  };
  /** When the replay table was last cleared of ids past their keeping time (at most once an hour, on a write). */
  let seenPrunedAt = -Infinity;

  /** One transaction: all of `fn` is saved, or none of it. BEGIN IMMEDIATE takes the write lock up front. */
  function tx<T>(fn: () => T): T {
    db.exec('BEGIN IMMEDIATE');
    try {
      const out = fn();
      db.exec('COMMIT');
      return out;
    } catch (e) {
      try { db.exec('ROLLBACK'); } catch { /* the failure that matters is the first one */ }
      throw e;
    }
  }

  const kvGet = (k: string): string | undefined => (stmt.getKv.get(k) as { v: string } | undefined)?.v;
  const writeUser = (state: UserState, json: string): void => {
    const id = state.profile.userId;
    const idKey = idKeyOf(id);
    stmt.upsertUser.run(idKey, phoneHashOf(state.profile.phone), sealer.seal(json, rowAad(idKey)));
  };
  const writeMeta = (): void => { stmt.setKv.run('meta', sealer.seal(JSON.stringify(meta), 'stash-store/meta')); };

  /**
   * Reads everything into memory. A row that cannot be read stops the start: never skipped, never an empty store.
   * `sealedDb` (production readiness, review R6-11): the key check is already sealed, so every row was sealed too; a plain row then is
   * one someone wrote into the file by hand, and is refused as damaged rather than loaded and re-sealed.
   */
  function loadAll(sealedDb = false): { upgrade: boolean } {
    users = new Map();
    written = new Map();
    userOfKey = new Map();
    let upgrade = false;
    const rows = db.prepare('SELECT seq, id_key, body FROM users ORDER BY seq').all() as { seq: number; id_key: string; body: string }[];
    for (const row of rows) {
      let json: string;
      let state: UserState;
      try {
        json = sealer.open(row.body, rowAad(row.id_key));
        state = JSON.parse(json) as UserState;
        // (A plain row read with a key set is an old simulator database: its hashes were made without the key and are remade below.)
        const upgrading = row.body.startsWith(PLAIN) && sealer.keyed;
        if (upgrading && sealedDb) throw new Error('a plain row in an encrypted database');
        if (!state?.profile || typeof state.profile.userId !== 'string' || (!upgrading && idKeyOf(state.profile.userId) !== row.id_key)) throw new Error('row does not match its key');
      } catch (e) {
        const why = e instanceof StoreError ? e.message : 'The saved record is damaged.';
        throw new StoreError(`Saved record ${row.seq} could not be read, so nothing was loaded and nothing was changed. ${why} Restore a backup or fix ${STORE_KEY_ENV}.`);
      }
      if (row.body.startsWith(PLAIN) && sealer.keyed) upgrade = true;
      written.set(state.profile.userId, json);
      userOfKey.set(row.id_key, state.profile.userId);
      // Older records all say Europe/London: re-derive the zone (Nigerian users become Africa/Lagos). Same as the JSON store.
      syncTimeZone(state.profile);
      users.set(state.profile.userId, state);
    }
    const rawMeta = kvGet('meta');
    if (rawMeta !== undefined) {
      try {
        if (rawMeta.startsWith(PLAIN) && sealer.keyed && sealedDb) throw new StoreError('The saved meta is unencrypted in an encrypted database.');
        if (rawMeta.startsWith(PLAIN) && sealer.keyed) upgrade = true;
        meta = JSON.parse(sealer.open(rawMeta, 'stash-store/meta')) as StoreMeta;
      } catch (e) {
        throw new StoreError(`The saved meta could not be read, so nothing was loaded and nothing was changed. ${e instanceof StoreError ? e.message : ''} Restore a backup or fix ${STORE_KEY_ENV}.`.trim());
      }
    } else {
      meta = {};
    }
    return { upgrade };
  }

  // The key check: a sealed constant. A wrong key on an EMPTY database is caught too (not only on rows).
  try {
    const KC_AAD = 'stash-store/keycheck';
    const kc = kvGet('keycheck');
    let upgrade = false;
    if (kc === undefined) {
      stmt.setKv.run('keycheck', sealer.seal('ok', KC_AAD));
    } else {
      try {
        if (sealer.open(kc, KC_AAD) !== 'ok') throw new StoreError('bad check value');
        if (kc.startsWith(PLAIN) && sealer.keyed) upgrade = true;
      } catch (e) {
        throw new StoreError(`The database could not be opened with this ${STORE_KEY_ENV} (${e instanceof StoreError ? e.message : 'unreadable'}), so it was not opened and was not changed.`);
      }
    }
    upgrade = loadAll(sealer.keyed && kc !== undefined && kc.startsWith(SEALED)).upgrade || upgrade;
    if (upgrade) {
      // A simulator database being opened with a key: seal everything now, in one transaction.
      // The key check is sealed LAST: until the old copies are cleared below it stays plain, so a crash or a refusal in between makes the
      // next start do the upgrade again instead of believing the database is already encrypted.
      tx(() => {
        stmt.deleteAll.run(); // the row keys and phone hashes change with the key, so the rows are made again, in the same order
        for (const [, u] of users) writeUser(u, written.get(u.profile.userId) as string);
        if (kvGet('meta') !== undefined) writeMeta();
        if (openedVersion >= 2) rekeyPriceContributors(); // the contributor hashes change with the key too (or a delete would miss them)
      });
      userOfKey = new Map([...users.keys()].map((id) => [idKeyOf(id), id]));
      // The new (sealed) pages are only in the write-ahead log so far: the main file and any crash-left log still hold every
      // plaintext phone, name and message. Rebuild the file (so freed pages are not kept) and fold the log into it and empty it.
      // If that cannot complete, refuse to start: never say "encrypted" while plaintext is still on disk.
      try {
        db.exec('PRAGMA busy_timeout = 250'); // another connection reading the file would stop the checkpoint: do not wait long for it
        db.exec('VACUUM');
        const cp = db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get() as { busy: number } | undefined;
        if (!cp || cp.busy !== 0) throw new Error('checkpoint busy');
      } catch {
        throw new StoreError('The unencrypted records were re-sealed but the old copies could not be cleared from the database file, so it was not opened. Close anything else using it and start again.');
      }
      db.exec('PRAGMA busy_timeout = 5000');
      tx(() => { stmt.setKv.run('keycheck', sealer.seal('ok', KC_AAD)); });
      try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch { /* the key check holds nothing private */ }
      opts.onWarn?.('The database held unencrypted records and they were encrypted with STORE_KEY.');
    }
    if (openedVersion === 1) {
      // Version 1 -> 2, only now that the key and every row have been read: the price book and the version, in one transaction.
      try {
        tx(() => {
          db.exec(PRICE_BOOK_SCHEMA);
          db.exec('PRAGMA user_version = 2');
        });
      } catch {
        throw new StoreError('The database could not be upgraded to this version of Stash (is the disk full?), so it was not opened and was not changed.');
      }
    }
    if (openedVersion >= 1 && openedVersion < 3) {
      // Version 2 -> 3 (task 16.1): the searched prices table and the version, in one transaction of its own.
      try {
        tx(() => {
          db.exec(SEARCHED_PRICES_SCHEMA);
          db.exec(SEARCHED_FINDS_SCHEMA);
          db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
        });
      } catch {
        throw new StoreError('The database could not be upgraded to this version of Stash (is the disk full?), so it was not opened. It is still a whole earlier version.');
      }
    } else if (openedVersion === 3 && !hasTable(db, 'searched_finds')) {
      // A version-3 file made by the 16.1 build alone (local only, never deployed): the find memory table, empty, nothing else changed.
      try {
        tx(() => { db.exec(SEARCHED_FINDS_SCHEMA); });
      } catch {
        throw new StoreError('The database could not be upgraded to this version of Stash (is the disk full?), so it was not opened. It is still a whole earlier version.');
      }
    }
  } catch (e) {
    release();
    try { db.close(); } catch { /* already closed */ }
    throw e;
  }

  // ---- the price book (version 2) ------------------------------------------------------------------------------------------------
  const priceStmt = {
    get: db.prepare('SELECT * FROM price_book WHERE country = ? AND shop_key = ? AND item_key = ? AND seen_day = ? AND price_minor = ?'),
    put: db.prepare(
      'INSERT INTO price_book (country, shop_key, item_key, label, size, price_minor, currency, loyalty_minor, loyalty_scheme, seen_day, source, contributors) '
      + 'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(country, shop_key, item_key, seen_day, price_minor) DO UPDATE SET '
      + 'label = excluded.label, size = excluded.size, currency = excluded.currency, loyalty_minor = excluded.loyalty_minor, '
      + 'loyalty_scheme = excluded.loyalty_scheme, source = excluded.source, contributors = excluded.contributors',
    ),
    del: db.prepare('DELETE FROM price_book WHERE country = ? AND shop_key = ? AND item_key = ? AND seen_day = ? AND price_minor = ?'),
    byItem: db.prepare('SELECT * FROM price_book WHERE country = ? AND item_key = ?'),
    byItemShop: db.prepare('SELECT * FROM price_book WHERE country = ? AND item_key = ? AND shop_key = ?'),
    groups: db.prepare('SELECT DISTINCT country, shop_key, item_key FROM price_book'),
    group: db.prepare('SELECT * FROM price_book WHERE country = ? AND shop_key = ? AND item_key = ?'),
    count: db.prepare('SELECT count(*) AS n FROM price_book'),
    searchedGroup: db.prepare('SELECT * FROM searched_prices WHERE country = ? AND shop_key = ? AND item_key = ?'),
    searchedPut: db.prepare(
      'INSERT INTO searched_prices (country, shop_key, item_key, loyalty, price_minor, currency, url, seen_day, ends_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) '
      + 'ON CONFLICT(country, shop_key, item_key, loyalty) DO UPDATE SET price_minor = excluded.price_minor, currency = excluded.currency, '
      + 'url = excluded.url, seen_day = excluded.seen_day, ends_day = excluded.ends_day',
    ),
    searchedDelete: db.prepare('DELETE FROM searched_prices WHERE country = ? AND shop_key = ? AND item_key = ? AND loyalty = ?'),
    searchedCount: db.prepare('SELECT count(*) AS n FROM searched_prices'),
    searchedDeleteBefore: db.prepare('DELETE FROM searched_prices WHERE seen_day < ?'),
  };
  const priceBackend: PriceBookBackend = {
    tx,
    get: (k) => { const r = priceStmt.get.get(k.country, k.shopKey, k.itemKey, k.seenDay, k.priceMinor) as PriceRowDb | undefined; return r ? priceRowFromDb(r) : undefined; },
    put: (r) => {
      priceStmt.put.run(r.country, r.shopKey, r.itemKey, r.label, r.size, r.priceMinor, r.currency, r.loyaltyMinor, r.loyaltyScheme, r.seenDay, r.source, JSON.stringify(r.contributors));
    },
    delete: (k) => { priceStmt.del.run(k.country, k.shopKey, k.itemKey, k.seenDay, k.priceMinor); },
    byItem: (country, itemKey, shopKey) => ((shopKey === undefined ? priceStmt.byItem.all(country, itemKey) : priceStmt.byItemShop.all(country, itemKey, shopKey)) as unknown as PriceRowDb[]).map(priceRowFromDb),
    itemGroups: () => (priceStmt.groups.all() as { country: string; shop_key: string; item_key: string }[])
      .map((g) => ({ country: g.country as CountryCode, shopKey: g.shop_key, itemKey: g.item_key })),
    group: (country, shopKey, itemKey) => (priceStmt.group.all(country, shopKey, itemKey) as unknown as PriceRowDb[]).map(priceRowFromDb),
    count: () => (priceStmt.count.get() as { n: number }).n,
    searchedGroup: (country, shopKey, itemKey) => (priceStmt.searchedGroup.all(country, shopKey, itemKey) as unknown as SearchedRowDb[]).map(searchedRowFromDb),
    searchedPut: (r) => { priceStmt.searchedPut.run(r.country, r.shopKey, r.itemKey, r.loyalty, r.priceMinor, r.currency, r.url, r.seenDay, r.endsDay); },
    searchedDelete: (k) => { priceStmt.searchedDelete.run(k.country, k.shopKey, k.itemKey, k.loyalty); },
    searchedCount: () => (priceStmt.searchedCount.get() as { n: number }).n,
    searchedDeleteBefore: (day) => Number(priceStmt.searchedDeleteBefore.run(day).changes),
  };
  const prices = createPriceBook(priceBackend, (userId, country, shopKey, itemKey) => sealer.mac('price', priceContributorInput(userId, country, shopKey, itemKey)));

  // ---- finds answered from memory (version 3, task 16.2) -------------------------------------------------------------------------
  const findStmt = {
    get: db.prepare('SELECT key, checked_at, options FROM searched_finds WHERE key = ?'),
    put: db.prepare('INSERT INTO searched_finds (key, checked_at, options) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET checked_at = excluded.checked_at, options = excluded.options'),
    dropBefore: db.prepare('DELETE FROM searched_finds WHERE checked_at < ?'),
    count: db.prepare('SELECT count(*) AS n FROM searched_finds'),
    all: db.prepare('SELECT key, checked_at, options FROM searched_finds ORDER BY key'),
  };
  /** A row as kept, or undefined when it cannot be read back exactly (FAIL-SAFE: never used, the find searches). */
  const findFromDb = (r: { key: string; checked_at: string; options: string } | undefined): KeptFind | undefined => {
    if (!r) return undefined;
    let row: KeptFind;
    try { row = { key: r.key, checkedAt: r.checked_at, options: JSON.parse(r.options) as KeptFind['options'] }; } catch { return undefined; }
    return keptFindOk(row) ? copyKeptFind(row) : undefined;
  };
  const finds: FindMemory = {
    get: (key) => findFromDb(findStmt.get.get(key) as { key: string; checked_at: string; options: string } | undefined),
    put(row, dropBefore) {
      if (!keptFindOk(row)) return;
      const kept = copyKeptFind(row);
      tx(() => {
        findStmt.dropBefore.run(dropBefore);
        findStmt.put.run(kept.key, kept.checkedAt, JSON.stringify(kept.options));
      });
    },
    size: () => (findStmt.count.get() as { n: number }).n,
    all: () => (findStmt.all.all() as unknown as { key: string; checked_at: string; options: string }[])
      .map(findFromDb).filter((r): r is KeptFind => r !== undefined),
    pruneBefore: (before) => Number(findStmt.dropBefore.run(before).changes),
  };

  /**
   * A simulator database opened with a key (inside the upgrade transaction above): every contributor hash was made with the plain index
   * key. Each is remade with the real one for the person it belongs to (found by trying every known user). A hash that belongs to no
   * one still here (a person removed without their prices being forgotten) is dropped, and a row left with no contributor is deleted.
   */
  function rekeyPriceContributors(): void {
    const ids = [...users.keys()];
    const rows = db.prepare('SELECT * FROM price_book').all() as unknown as PriceRowDb[];
    const put = db.prepare('UPDATE price_book SET contributors = ?, source = ?, loyalty_minor = ?, loyalty_scheme = ? WHERE country = ? AND shop_key = ? AND item_key = ? AND seen_day = ? AND price_minor = ?');
    const del = db.prepare('DELETE FROM price_book WHERE country = ? AND shop_key = ? AND item_key = ? AND seen_day = ? AND price_minor = ?');
    for (const raw of rows) {
      const r = priceRowFromDb(raw);
      const remade: string[] = [];
      for (const c of r.contributors) {
        const hash = contributorHashOf(c);
        const owner = ids.find((id) => plainMac('price', priceContributorInput(id, r.country, r.shopKey, r.itemKey)) === hash);
        // The new hash replaces the old one; the kind and any loyalty price printed on that person's receipt stay with them.
        if (owner !== undefined) remade.push(`${c.slice(0, 2)}${sealer.mac('price', priceContributorInput(owner, r.country, r.shopKey, r.itemKey))}${c.slice(2 + hash.length)}`);
      }
      const keyArgs = [r.country, r.shopKey, r.itemKey, r.seenDay, r.priceMinor] as const;
      if (remade.length === 0) del.run(...keyArgs);
      else {
        const loyalty = rowLoyalty(remade, r.priceMinor);
        put.run(JSON.stringify(remade), remade.some((c) => c.startsWith('r.')) ? 'receipt' : 'typed', loyalty.loyaltyMinor, loyalty.loyaltyScheme, ...keyArgs);
      }
    }
  }

  function emit(e: StoreEvent) {
    for (const cb of listeners) {
      try { cb(e); } catch { /* a bad listener never breaks a write */ }
    }
  }

  // ---- retention (run 9 task 24.1, store/retention.ts) -------------------------------------------------------------------------
  const pruneEvents = db.prepare('DELETE FROM events WHERE at < ?');
  /** One transaction: the searched price rows, stored finds and usage events past their keeping time. */
  function pruneOld(now: Date): PruneResult {
    if (closed || !Number.isFinite(now.getTime())) return { searchedPrices: 0, finds: 0, events: 0 };
    const cut = retentionCutoffs(now);
    return tx(() => ({
      searchedPrices: prices.pruneSearched(cut.today),
      finds: finds.pruneBefore?.(cut.findsBefore) ?? 0,
      events: Number(pruneEvents.run(cut.eventsBefore).changes),
    }));
  }
  const wallClock = opts.wallClock ?? (() => new Date());
  let lastPruneWall = -Infinity;
  /** Prunes when PRUNE_EVERY_MS of wall time has passed since the last one. FAIL-SAFE: a failed prune never fails the save around it. */
  const autoPrune = opts.autoPrune ?? !(process.env.VITEST || process.env.NODE_ENV === 'test');
  function pruneIfDue(): void {
    if (!autoPrune) return;
    const wall = wallClock();
    if (!(wall.getTime() - lastPruneWall >= PRUNE_EVERY_MS)) return;
    lastPruneWall = wall.getTime();
    const at = retentionNow(meta, wall);
    if (!at) return;
    try { pruneOld(at); } catch { opts.onWarn?.('Old searched prices and usage events could not be cleared this time; they will be tried again later.'); }
  }
  pruneIfDue();

  // ---- the erasure list (production readiness, R6-5, store/erasures.ts) -----------------------------------------------------------
  let erasures: ReturnType<typeof openErasureList> | null = null;
  let erasedOnOpen = 0;
  try {
    erasures = opts.erasureFile ? openErasureList(opts.erasureFile, sealer) : null;
  } catch {
    // FAIL-SAFE: never start without knowing who asked to be deleted (they could be messaged again).
    release();
    try { db.close(); } catch { /* already closed */ }
    throw new StoreError('The erasure list (erasures.log beside the database) could not be read, so the database was not opened. Check its owner and permissions.');
  }
  if (erasures) {
    // Before anyone can read a record (the scheduler included): a record a restored backup brought back after its delete goes again.
    for (const [id] of [...users]) {
      const idKey = idKeyOf(id);
      if (erasures.last(idKey) !== 'erased') continue;
      prices.forgetUser(id);
      tx(() => { stmt.deleteUser.run(idKey); });
      users.delete(id);
      written.delete(id);
      userOfKey.delete(idKey);
      erasedOnOpen += 1;
    }
    if (erasedOnOpen > 0) opts.onWarn?.(`${erasedOnOpen} record(s) deleted earlier were in the database again (a restored backup) and were removed again.`);
    if (erasures.unreadable > 0) opts.onWarn?.(`${erasures.unreadable} line(s) of the erasure list could not be read (made with another ${STORE_KEY_ENV}, or damaged) and were skipped.`);
  }

  // ---- R6-18: the health ping also proves the database can still be written (a full or read-only disk), at most every PING_WRITE_MS --
  const PING_WRITE_MS = 30_000;
  let pingWrittenAt = -Infinity;
  let pingWriteOk = true;
  function ping(): boolean {
    if (closed) return false;
    if ((stmt.ping.get() as { ok: number } | undefined)?.ok !== 1) return false;
    const t = Date.now();
    if (t - pingWrittenAt >= PING_WRITE_MS) {
      pingWrittenAt = t;
      try { tx(() => { stmt.setKv.run('health_ping', String(t)); }); pingWriteOk = true; } catch { pingWriteOk = false; }
    }
    return pingWriteOk;
  }

  function flush(): number {
    if (closed) return 0;
    const changed: [UserState, string][] = [];
    for (const u of users.values()) {
      const json = JSON.stringify(u);
      if (written.get(u.profile.userId) !== json) changed.push([u, json]);
    }
    if (changed.length === 0) return 0;
    tx(() => { for (const [u, json] of changed) writeUser(u, json); });
    for (const [u, json] of changed) written.set(u.profile.userId, json);
    return changed.length;
  }

  return {
    file,
    keyed: sealer.keyed,
    get: (id) => users.get(id),
    require(id) {
      const u = users.get(id);
      if (!u) throw new Error(`Unknown user ${id}`);
      return u;
    },
    put(state) {
      const id = state.profile.userId;
      const json = JSON.stringify(state);
      // Saved first, remembered second: when the write fails (disk full) the caller sees the error and the old record stays the stored one.
      tx(() => writeUser(state, json));
      // R6-5: an id saved again after its record was removed (a deliberate re-use) is no longer one to remove at the next start.
      erasures?.revive(idKeyOf(id), wallClock());
      users.set(id, state);
      written.set(id, json);
      userOfKey.set(idKeyOf(id), id);
      emit({ type: 'state', userId: id });
      pruneIfDue();
    },
    list: () => [...users.values()],
    findByPhone(phone) {
      const want = normalisePhone(phone);
      const rows = stmt.byPhone.all(sealer.mac('phone', want)) as { id_key: string }[];
      for (const { id_key } of rows) {
        // The hash finds the row; the record itself confirms it (a hash match that is not this number is never returned).
        const u = users.get(userOfKey.get(id_key) ?? '');
        if (u && normalisePhone(String(u.profile.phone ?? '')) === want) return u;
      }
      return undefined;
    },
    remove(id) {
      // R6-5: on the erasure list first, so a crash between the two still ends with the record gone (the next start removes it).
      if (erasures && users.has(id)) {
        try { erasures.erased(idKeyOf(id), wallClock()); } catch { opts.onWarn?.('The erasure list could not be written; the record is still removed.'); }
      }
      tx(() => { stmt.deleteUser.run(idKeyOf(id)); });
      users.delete(id);
      written.delete(id);
      userOfKey.delete(idKeyOf(id));
      emit({ type: 'reset', userId: id });
    },
    clear() {
      tx(() => { stmt.deleteAll.run(); });
      users.clear();
      written.clear();
      userOfKey.clear();
      emit({ type: 'reset' });
    },
    seenOnce(key, at, ttlMs) {
      const k = sealer.mac('replay', key);
      const q = seenStmts();
      if (at - seenPrunedAt >= 60 * 60 * 1000) { seenPrunedAt = at; q.prune.run(at - ttlMs); }
      if (Number(q.insert.run(k, at).changes) === 1) return true;
      const was = (q.get.get(k) as { at: number } | undefined)?.at;
      if (was !== undefined && at - was < ttlMs) return false;
      q.touch.run(at, k); // seen before, but long enough ago to count as new
      return true;
    },
    getMeta: () => ({ ...meta }),
    setMeta(patch) {
      const next = { ...meta, ...patch };
      const before = meta;
      meta = next;
      try { tx(writeMeta); } catch (e) { meta = before; throw e; }
    },
    emit,
    onChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    recordEvent(e: NewAnalyticsEvent) {
      const user = pseudonym(sealer.analyticsKey, e.userId);
      const dedupe = e.once !== undefined ? onceKey(sealer.analyticsKey, e.name, e.userId, e.once) : null;
      // One statement: the event is saved on its own, whatever else the caller has or has not saved yet. A once-only key already used changes nothing.
      const r = stmt.addEvent.run(dedupe, e.name, e.at, user, e.country, e.channel, JSON.stringify(e.props));
      return Number(r.changes) > 0;
    },
    listEvents: () => (stmt.allEvents.all() as unknown as EventRow[]).map(eventFromRow),
    userKey: (userId: string) => pseudonym(sealer.analyticsKey, userId),
    prices,
    finds,
    ping,
    flush,
    pruneOld,
    erasedOnOpen,
    close() {
      if (closed) return;
      try { flush(); } catch { /* closing must finish */ }
      closed = true;
      try { if (file) db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch { /* a reader holds it: the next open recovers */ }
      try { db.close(); } catch { /* already closed */ }
      release();
    },
    isEmpty: () => (stmt.count.get() as { n: number }).n === 0 && kvGet('meta') === undefined,
    migratedFrom: () => kvGet('migrated_from'),
    importAll(data, sourceDigest) {
      if ((stmt.count.get() as { n: number }).n !== 0 || kvGet('meta') !== undefined) throw new StoreError('The database already holds data, so nothing was imported.');
      const before = meta;
      try { tx(() => {
        for (const [key, u] of Object.entries(data.users)) {
          if (!u?.profile || typeof u.profile.userId !== 'string' || u.profile.userId !== key) {
            throw new StoreError(`The state file has a record (${key.length > 0 ? 'one id' : 'no id'}) that does not match its own id, so nothing was imported.`);
          }
          writeUser(u, JSON.stringify(u));
        }
        meta = data.meta ?? {};
        writeMeta();
        stmt.setKv.run('migrated_from', sourceDigest);
      }); } catch (e) { meta = before; throw e; }
      loadAll();
    },
  };
}

/** A row of the price_book table as SQLite returns it. */
interface PriceRowDb {
  country: string; shop_key: string; item_key: string; label: string; size: string | null; price_minor: number; currency: string;
  loyalty_minor: number | null; loyalty_scheme: string | null; seen_day: string; source: string; contributors: string;
}

/** A price_book row as the book's row. Contributors that cannot be read count as none (the row is then shared with no one). */
function priceRowFromDb(r: PriceRowDb): StoredPriceRow {
  let contributors: string[] = [];
  try {
    const c = JSON.parse(r.contributors) as unknown;
    if (Array.isArray(c)) contributors = c.filter((x): x is string => typeof x === 'string' && /^[rt]\./.test(x));
  } catch { /* none */ }
  return {
    country: r.country as CountryCode, shopKey: r.shop_key, itemKey: r.item_key, label: r.label, size: r.size ?? null,
    priceMinor: Number(r.price_minor), currency: r.currency as CurrencyCode, loyaltyMinor: r.loyalty_minor === null ? null : Number(r.loyalty_minor),
    loyaltyScheme: (r.loyalty_scheme ?? null) as LoyaltyScheme | null, seenDay: r.seen_day, source: r.source === 'receipt' ? 'receipt' : 'typed', contributors,
  };
}

/** A row of the searched_prices table as SQLite returns it (task 16.1). */
interface SearchedRowDb {
  country: string; shop_key: string; item_key: string; loyalty: string; price_minor: number; currency: string; url: string; seen_day: string; ends_day: string | null;
}

function searchedRowFromDb(r: SearchedRowDb): SearchedPriceRow {
  return {
    country: r.country as CountryCode, shopKey: r.shop_key, itemKey: r.item_key, loyalty: r.loyalty as SearchedPriceRow['loyalty'],
    priceMinor: Number(r.price_minor), currency: r.currency as CurrencyCode, url: r.url, seenDay: r.seen_day, endsDay: r.ends_day ?? null,
  };
}

/** A row of the events table. */
export interface EventRow { name: string; at: string; user_key: string; country: string; channel: string; props: string }

/** An events row as an event. A row with props that are not a plain object reads as having none (never a throw: a metrics run must finish). */
export function eventFromRow(r: EventRow): AnalyticsEvent {
  let props: AnalyticsEvent['props'] = {};
  try {
    const p = JSON.parse(r.props) as unknown;
    if (p && typeof p === 'object' && !Array.isArray(p)) props = p as AnalyticsEvent['props'];
  } catch { /* none */ }
  return { name: r.name as AnalyticsEventName, at: r.at, user: r.user_key, country: r.country as AnalyticsEvent['country'], channel: r.channel as AnalyticsEvent['channel'], props };
}

/**
 * The events in a database file, read-only: no key, no lock (the server's lock is a separate file), safe while the server runs.
 * An older database without the table has none. Used by the metrics script.
 */
export function readEventsFromFile(file: string): AnalyticsEvent[] {
  const { DatabaseSync: Db } = loadSqlite();
  let db: DatabaseSync;
  try {
    db = new Db(file, { readOnly: true });
  } catch {
    throw new StoreError('The database could not be opened for reading (is the path right, and is it a Stash database?).');
  }
  try {
    db.exec('PRAGMA busy_timeout = 5000');
    const has = db.prepare("SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = 'events'").get();
    if (!has) return [];
    return (db.prepare('SELECT name, at, user_key, country, channel, props FROM events ORDER BY seq').all() as unknown as EventRow[]).map(eventFromRow);
  } catch {
    throw new StoreError('The events could not be read from the database.');
  } finally {
    try { db.close(); } catch { /* closed */ }
  }
}

/**
 * Security run S3.0 (`npm run retention:report`): every record and the meta in a database file, READ-ONLY: opened with SQLite's
 * readOnly flag, no lock taken (the server's lock is a separate file), nothing written, nothing upgraded, safe while the server runs.
 * Needs STORE_KEY like the server (a sealed record cannot be read without it). FAIL-SAFE: a key that does not open the key check, or a
 * record that cannot be read, stops the read with one plain line (never a partial count presented as the whole).
 */
export function readRecordsFromFile(file: string, env: Record<string, string | undefined> = process.env as Record<string, string | undefined>): { users: UserState[]; meta: StoreMeta } {
  const sealer = createSealer(env);
  const { DatabaseSync: Db } = loadSqlite();
  let db: DatabaseSync;
  try {
    db = new Db(file, { readOnly: true });
  } catch {
    throw new StoreError('The database could not be opened for reading (is the path right, and is it a Stash database?).');
  }
  try {
    db.exec('PRAGMA busy_timeout = 5000');
    const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
    if (version < 1 || version > SCHEMA_VERSION) throw new StoreError('This is not a database this Stash can read, so nothing was counted.');
    const kv = (k: string): string | undefined => (db.prepare('SELECT v FROM kv WHERE k = ?').get(k) as { v: string } | undefined)?.v;
    const kc = kv('keycheck');
    if (kc !== undefined) {
      let ok = false;
      try { ok = sealer.open(kc, 'stash-store/keycheck') === 'ok'; } catch { ok = false; }
      if (!ok) throw new StoreError(`The database could not be read with this ${STORE_KEY_ENV}, so nothing was counted.`);
    }
    const rows = db.prepare('SELECT seq, id_key, body FROM users ORDER BY seq').all() as { seq: number; id_key: string; body: string }[];
    const users: UserState[] = [];
    for (const row of rows) {
      try {
        const state = JSON.parse(sealer.open(row.body, `stash-store/user/${row.id_key}`)) as UserState;
        if (!state?.profile || typeof state.profile.userId !== 'string') throw new Error('not a record');
        users.push(state);
      } catch {
        throw new StoreError(`Saved record ${row.seq} could not be read, so nothing was counted.`);
      }
    }
    const rawMeta = kv('meta');
    let meta: StoreMeta = {};
    if (rawMeta !== undefined) {
      try { meta = JSON.parse(sealer.open(rawMeta, 'stash-store/meta')) as StoreMeta; } catch { throw new StoreError('The saved meta could not be read, so nothing was counted.'); }
    }
    return { users, meta };
  } catch (e) {
    throw e instanceof StoreError ? e : new StoreError('The records could not be read from the database.');
  } finally {
    try { db.close(); } catch { /* closed */ }
  }
}
