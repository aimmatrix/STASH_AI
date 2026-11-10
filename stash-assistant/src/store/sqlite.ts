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
//
// FAIL-SAFE: a database that cannot be opened, fails its integrity check, or holds a row that cannot be read (wrong key,
// damaged) is NEVER treated as empty: the store refuses to start with one plain line and touches nothing, so the owner
// restores a backup. (The JSON store set a bad file aside and started empty; for a database that would lose everyone.)
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { chmodSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { syncTimeZone } from '../bank/countries';
import { mayStorePlain, readKey } from '../bank/vault';
import { ANALYTICS_KEY_ENV, analyticsKeyFrom, onceKey, pseudonym } from '../analytics';
import type { AnalyticsEvent, AnalyticsEventName, NewAnalyticsEvent, Store, StoreEvent, StoreMeta, UserState } from '../types';
import { normalisePhone } from './store';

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

interface Sealer {
  readonly keyed: boolean;
  seal(text: string, aad: string): string;
  open(stored: string, aad: string): string;
  /** A keyed hash of a value (the user id, the normalised phone). Same input, same output; useless without the key. */
  mac(label: 'id' | 'phone', value: string): string;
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
  const indexKey = key ? createHmac('sha256', key).update('stash-store/index/v1').digest() : Buffer.from('stash-store-plain-index');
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
const SCHEMA_VERSION = 1;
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

/** Opens the file and checks it. Any failure releases the lock first and refuses with one plain line; the file is never changed on a refusal. */
function openDatabase(Db: SqliteModule['DatabaseSync'], file: string | null, release: () => void): DatabaseSync {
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
    db.exec(SCHEMA);
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    return db;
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
  const db = openDatabase(Db, file, release);

  let meta: StoreMeta = {};
  let users = new Map<string, UserState>();
  /** What was last saved for each user (their JSON), so flush() writes only what changed. */
  let written = new Map<string, string>();
  /** The hashed row key -> user id, so findByPhone confirms a hash match without hashing every user. */
  let userOfKey = new Map<string, string>();
  const idKeyOf = (userId: string): string => sealer.mac('id', userId);
  const phoneHashOf = (phone: unknown): string => sealer.mac('phone', normalisePhone(String(phone ?? '')));
  const rowAad = (idKey: string): string => `stash-store/user/${idKey}`;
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

  /** Reads everything into memory. A row that cannot be read stops the start: never skipped, never an empty store. */
  function loadAll(): { upgrade: boolean } {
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
    upgrade = loadAll().upgrade || upgrade;
    if (upgrade) {
      // A simulator database being opened with a key: seal everything now, in one transaction.
      // The key check is sealed LAST: until the old copies are cleared below it stays plain, so a crash or a refusal in between makes the
      // next start do the upgrade again instead of believing the database is already encrypted.
      tx(() => {
        stmt.deleteAll.run(); // the row keys and phone hashes change with the key, so the rows are made again, in the same order
        for (const [, u] of users) writeUser(u, written.get(u.profile.userId) as string);
        if (kvGet('meta') !== undefined) writeMeta();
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
  } catch (e) {
    release();
    try { db.close(); } catch { /* already closed */ }
    throw e;
  }

  function emit(e: StoreEvent) {
    for (const cb of listeners) {
      try { cb(e); } catch { /* a bad listener never breaks a write */ }
    }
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
      users.set(id, state);
      written.set(id, json);
      userOfKey.set(idKeyOf(id), id);
      emit({ type: 'state', userId: id });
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
    ping: () => (stmt.ping.get() as { ok: number } | undefined)?.ok === 1,
    flush,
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
